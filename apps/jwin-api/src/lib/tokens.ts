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
 * @param force 만료가 멀어도 갱신을 시도한다.
 *
 * 주기 점검에서 쓴다. refresh token 이 죽었는지는 갱신을 해 봐야만 알 수 있어서,
 * "만료 임박일 때만 갱신" 규칙을 그대로 두면 게시 시각이 되어서야 드러난다 —
 * 실제로 두 달간 죽은 토큰이 "연동됨"으로 남아 있었다.
 */
export async function getBrandAccessToken(
  account: BrandXAccount,
  force = false,
): Promise<string> {
  if (!account.encryptedAccessToken || !account.encryptedRefreshToken || !account.accessTokenExpiresAt) {
    throw new Error('브랜드 계정이 연동되지 않았습니다');
  }
  if (!force && account.accessTokenExpiresAt.getTime() - Date.now() > REFRESH_MARGIN_MS) {
    return decrypt(account.encryptedAccessToken);
  }
  const prisma = getPrisma();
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
