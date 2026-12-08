import { getPrisma, BrandXAccount, User } from '@jsure/jwin-db';
import { decrypt, encrypt } from './crypto';
import { refreshTokens, XApiError } from './x-api';

/**
 * 토큰 수명 관리.
 * X OAuth2 access token은 2시간 만료 → 만료 임박 시 refresh token으로 갱신.
 * 브랜드 refresh 실패는 "조용한 포스팅 실패"로 이어지므로 실패 카운트를 기록하고
 * 어드민 대시보드에 재연동 필요 알림으로 노출한다.
 */

const REFRESH_MARGIN_MS = 5 * 60 * 1000;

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
 * 갱신 점유.
 *
 * X 의 refresh token 은 1회용이고, 이미 쓴 토큰을 또 보내면 X 가 토큰 체인 전체를
 * 무효화한다(재사용 감지). 재배포로 구·신 컨테이너가 겹친 몇 초 동안 양쪽이 같은
 * 토큰으로 갱신을 시도해 실제로 토큰이 죽었다 — 그 뒤로는 재연결 외에 복구가 없다.
 *
 * updatedAt 을 조건으로 건 조건부 UPDATE 라, 먼저 도착한 쪽만 참을 받는다.
 * 전용 잠금 컬럼을 두지 않은 것은 갱신이 하루 몇 번뿐이라 경합 자체가 드물기 때문이다.
 */
async function claimRefresh(account: BrandXAccount): Promise<boolean> {
  const claimed = await getPrisma().brandXAccount.updateMany({
    where: { id: account.id, updatedAt: account.updatedAt },
    // 값은 그대로 두고 updatedAt 만 민다 — 이 UPDATE 자체가 점유 표시다.
    data: { refreshFailCount: account.refreshFailCount },
  });
  return claimed.count === 1;
}

/**
 * 브랜드 access token. 만료가 임박했을 때만 갱신한다.
 *
 * 갱신 횟수가 곧 사고 확률이다 — 한 번이라도 어긋나면 토큰 체인이 끊어져 재연결이
 * 필요해진다. 상태를 미리 알겠다고 갱신을 늘렸다가 토큰을 죽인 적이 있어(2026-12-07),
 * 필요한 순간에만 갱신한다.
 */
export async function getBrandAccessToken(account: BrandXAccount): Promise<string> {
  if (!account.encryptedAccessToken || !account.encryptedRefreshToken || !account.accessTokenExpiresAt) {
    throw new Error('브랜드 계정이 연동되지 않았습니다');
  }
  if (account.accessTokenExpiresAt.getTime() - Date.now() > REFRESH_MARGIN_MS) {
    return decrypt(account.encryptedAccessToken);
  }
  const prisma = getPrisma();
  if (!(await claimRefresh(account))) {
    // 다른 쪽이 갱신 중 — 같은 토큰을 또 보내면 체인이 끊어진다. 그 결과를 읽어 쓴다.
    const fresh = await prisma.brandXAccount.findUnique({ where: { id: account.id } });
    if (fresh?.encryptedAccessToken) return decrypt(fresh.encryptedAccessToken);
    throw new Error('브랜드 계정이 연동되지 않았습니다');
  }
  try {
    const next = await refreshTokens(decrypt(account.encryptedRefreshToken));
    await prisma.brandXAccount.update({
      where: { id: account.id },
      data: {
        encryptedAccessToken: encrypt(next.accessToken),
        encryptedRefreshToken: encrypt(
          next.refreshToken || decrypt(account.encryptedRefreshToken),
        ),
        accessTokenExpiresAt: next.expiresAt,
        refreshFailedAt: null,
        refreshFailCount: 0,
      },
    });
    return next.accessToken;
  } catch (e) {
    if (requiresReconnect(e)) {
      await prisma.brandXAccount.update({
        where: { id: account.id },
        data: { refreshFailedAt: new Date(), refreshFailCount: { increment: 1 } },
      });
    }
    throw e;
  }
}

export async function getUserAccessToken(user: User): Promise<string | null> {
  if (!user.encryptedAccessToken || !user.accessTokenExpiresAt) return null;
  if (user.accessTokenExpiresAt.getTime() - Date.now() > REFRESH_MARGIN_MS) {
    return decrypt(user.encryptedAccessToken);
  }
  if (!user.encryptedRefreshToken) return null;
  try {
    const next = await refreshTokens(decrypt(user.encryptedRefreshToken));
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
