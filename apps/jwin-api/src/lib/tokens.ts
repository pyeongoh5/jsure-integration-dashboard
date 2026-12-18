import { getPrisma, BrandXAccount, User } from '@jsure/jwin-db';
import { decrypt, encrypt } from './crypto';
import { EXTERNAL_TIMEOUT_MS } from './http';
import { refreshTokens, XApiError } from './x-api';

/**
 * 토큰 수명 관리.
 * X OAuth2 access token은 2시간 만료 → 만료 임박 시 refresh token으로 갱신.
 * 브랜드 refresh 실패는 "조용한 포스팅 실패"로 이어지므로 실패 카운트를 기록하고
 * 어드민 대시보드에 재연동 필요 알림으로 노출한다.
 */

const REFRESH_MARGIN_MS = 5 * 60 * 1000;

/** 갱신 왕복을 기다리는 쪽이 먼저 포기하지 않도록 토큰 요청 타임아웃보다 넉넉히 둔다. */
const REFRESH_LOCK_TIMEOUT_MS = EXTERNAL_TIMEOUT_MS + 15_000;

function isExpiring(expiresAt: Date): boolean {
  return expiresAt.getTime() - Date.now() <= REFRESH_MARGIN_MS;
}

/**
 * 토큰 갱신 실패가 재연동을 요구하는가.
 *
 * 4xx 는 X 가 요청 자체를 거절한 것이라 다시 시도해도 같다 — 재연동 전까지 영구 실패다.
 * 5xx·타임아웃·네트워크 오류는 일시적이므로 재연동 대상이 아니다.
 *
 * 401/403 만 보던 때는 가장 흔한 실패를 놓쳤다. OAuth2 토큰 엔드포인트는 만료·회전된
 * refresh token 을 RFC 6749 대로 400 invalid_grant 로 돌려주는데, 그게 기록되지 않아
 * 브랜드 계정 배지가 "연동됨"으로 남은 채 게시만 조용히 실패했다.
 */
export function requiresReconnect(error: unknown): boolean {
  return error instanceof XApiError && error.status >= 400 && error.status < 500;
}

/**
 * 브랜드 access token. 만료가 임박했을 때만 갱신한다.
 *
 * 갱신 횟수가 곧 사고 확률이다 — 한 번이라도 어긋나면 토큰 체인이 끊어져 재연결이
 * 필요해진다. 상태를 미리 알겠다고 갱신을 늘렸다가 토큰을 죽인 적이 있어(2026-12-07),
 * 필요한 순간에만 갱신한다.
 *
 * ── 갱신 직렬화 ──
 * X 의 refresh token 은 1회용이라, 같은 토큰으로 갱신을 두 번 보내면 X 가 재사용으로
 * 보고 토큰 체인 전체를 무효화한다. 그 뒤로는 재연동 외에 복구가 없다.
 *
 * 전에는 updatedAt 조건부 UPDATE 로 점유를 표시했는데, 그건 **같은 스냅샷을 읽은**
 * 호출자끼리만 막았다. 점유 직후 — 갱신 HTTP 왕복이 끝나기 전 — 행을 새로 읽은
 * 호출자는 바뀐 updatedAt 으로 다시 점유에 성공하고, 아직 DB 에 그대로인 같은
 * refresh token 을 또 보냈다. 매분 도는 게시와 매시 :30 토큰 점검이 같은 분에 출발해
 * 실제로 이 경로를 탔다(2026-12-10).
 *
 * 그래서 행 잠금을 갱신 왕복 전체에 걸고, 잠금을 잡은 뒤 다시 읽어 이미 갱신됐으면
 * 그 토큰을 그대로 쓴다. 인스턴스가 여러 개여도 같은 보장이 선다.
 */
export async function getBrandAccessToken(account: BrandXAccount): Promise<string> {
  if (!account.encryptedAccessToken || !account.encryptedRefreshToken || !account.accessTokenExpiresAt) {
    throw new Error('브랜드 계정이 연동되지 않았습니다');
  }
  if (!isExpiring(account.accessTokenExpiresAt)) return decrypt(account.encryptedAccessToken);

  const prisma = getPrisma();
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "BrandXAccount" WHERE id = ${account.id} FOR UPDATE`;
        // 잠금을 기다리는 동안 다른 쪽이 갱신을 마쳤을 수 있다 — 반드시 다시 읽는다.
        const locked = await tx.brandXAccount.findUnique({ where: { id: account.id } });
        if (!locked?.encryptedAccessToken || !locked.encryptedRefreshToken || !locked.accessTokenExpiresAt) {
          throw new Error('브랜드 계정이 연동되지 않았습니다');
        }
        if (!isExpiring(locked.accessTokenExpiresAt)) return decrypt(locked.encryptedAccessToken);

        const next = await refreshTokens(decrypt(locked.encryptedRefreshToken), 'brand');
        await tx.brandXAccount.update({
          where: { id: account.id },
          data: {
            encryptedAccessToken: encrypt(next.accessToken),
            encryptedRefreshToken: encrypt(
              next.refreshToken || decrypt(locked.encryptedRefreshToken),
            ),
            accessTokenExpiresAt: next.expiresAt,
            refreshFailedAt: null,
            refreshFailCount: 0,
          },
        });
        return next.accessToken;
      },
      { timeout: REFRESH_LOCK_TIMEOUT_MS, maxWait: REFRESH_LOCK_TIMEOUT_MS },
    );
  } catch (error) {
    // 기록은 트랜잭션 **밖**에서 한다 — 안에서 쓰면 롤백돼 재연동 표시가 사라진다.
    if (requiresReconnect(error)) {
      await prisma.brandXAccount
        .update({
          where: { id: account.id },
          data: { refreshFailedAt: new Date(), refreshFailCount: { increment: 1 } },
        })
        .catch(() => {});
    }
    throw error;
  }
}

export async function getUserAccessToken(user: User): Promise<string | null> {
  if (!user.encryptedAccessToken || !user.accessTokenExpiresAt) return null;
  if (!isExpiring(user.accessTokenExpiresAt)) return decrypt(user.encryptedAccessToken);
  if (!user.encryptedRefreshToken) return null;
  try {
    const next = await refreshTokens(decrypt(user.encryptedRefreshToken), 'user');
    await getPrisma().user.update({
      where: { id: user.id },
      data: {
        encryptedAccessToken: encrypt(next.accessToken),
        encryptedRefreshToken: encrypt(
          next.refreshToken || decrypt(user.encryptedRefreshToken),
        ),
        accessTokenExpiresAt: next.expiresAt,
      },
    });
    return next.accessToken;
  } catch {
    return null; // 유저는 재로그인 유도
  }
}
