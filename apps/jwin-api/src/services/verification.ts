import { getPrisma } from '@jsure/jwin-db';
import { dateJst } from '@jsure/jwin-shared';
import { getUserAccessToken } from '../lib/tokens';
import { checkFollows, checkReposted } from '../lib/x-api';
import { assignCodeAndSendDm } from './fulfillment';

/**
 * D-2(개정) lazy 검증: 당첨 후보(WIN_PENDING)에 대해서만 팔로우+리포스트를 확인한다.
 * 유저 본인의 OAuth 토큰으로 조회 → owned read 단가 + 유저별 레이트리밋.
 *
 * - 재시도는 응모 당일(JST)에만 가능 (F-5.3). 당일 포스트 리포스트만 인정하므로(D-1)
 *   다음 날 이후의 검증은 의미가 없다.
 * - 당일 내 미완료여도 몰수·재고 회수는 하지 않는다 (F-5.4). 그대로 미이행 종료.
 */

export type VerifyResult =
  | { ok: true; prizeType: 'PHYSICAL' | 'CODE' }
  | {
      ok: false;
      reason: 'follow' | 'repost' | 'expired' | 'token' | 'not_found' | 'x_error';
    };

export async function verifyWinner(winnerId: string, userId: string): Promise<VerifyResult> {
  const prisma = getPrisma();
  const winner = await prisma.winner.findFirst({
    where: { id: winnerId, entry: { userId } },
    include: {
      prize: true,
      entry: { include: { user: true, post: true, campaign: { include: { brandAccount: true } } } },
    },
  });
  if (!winner) return { ok: false, reason: 'not_found' };
  if (winner.verification === 'PASSED') return { ok: true, prizeType: winner.prize.type };
  // 당일 응모 건만 검증 가능 (F-5.3)
  if (winner.entry.dateJst !== dateJst()) return { ok: false, reason: 'expired' };

  const { user, post, campaign } = winner.entry;
  const token = await getUserAccessToken(user);
  if (!token) return { ok: false, reason: 'token' };
  const brandXUserId = campaign.brandAccount?.xUserId;
  if (!brandXUserId || !post.xPostId) return { ok: false, reason: 'not_found' };

  /**
   * 판정 근거를 남긴다. 이게 없으면 "리포스트 안 했는데 당첨됐다" 는 제보가 들어와도
   * X 가 그때 뭐라고 답했는지 확인할 방법이 전혀 없다(2026-12-09 사례).
   */
  const log = (verdict: string, evidence: Record<string, unknown> = {}) =>
    console.log(
      '[verify]',
      JSON.stringify({
        verdict,
        winnerId: winner.id,
        entryDateJst: winner.entry.dateJst,
        xUsername: user.xUsername,
        userXId: user.xUserId,
        brandXUserId,
        targetPostId: post.xPostId,
        ...evidence,
      }),
    );

  // X API 장애·레이트리밋이 그대로 500 이 되면 화면이 죽는다(운영 실측) —
  // 실패로 취급해 유저가 재시도할 수 있게 한다
  let follows: boolean;
  try {
    follows = await checkFollows(token, brandXUserId);
  } catch {
    return { ok: false, reason: 'x_error' };
  }
  if (!follows) {
    log('follow_failed');
    await prisma.winner.update({
      where: { id: winner.id },
      data: { verification: 'FOLLOW_FAILED' },
    });
    return { ok: false, reason: 'follow' };
  }

  let repostId: string | null;
  try {
    repostId = await checkReposted(token, user.xUserId, post.xPostId);
  } catch {
    return { ok: false, reason: 'x_error' };
  }
  if (!repostId) {
    log('repost_failed');
    await prisma.winner.update({
      where: { id: winner.id },
      data: { verification: 'REPOST_FAILED' },
    });
    return { ok: false, reason: 'repost' };
  }
  // 통과 근거: 유저 타임라인에서 대상 포스트를 리포스트한 포스트의 id
  log('passed', { repostId, repostUrl: `https://x.com/${user.xUsername}/status/${repostId}` });

  // 통과 → 당첨 확정
  await prisma.$transaction([
    prisma.winner.update({
      where: { id: winner.id },
      data: {
        verification: 'PASSED',
        verifiedAt: new Date(),
        fulfillment: winner.prize.type === 'PHYSICAL' ? 'AWAITING_INFO' : 'READY',
      },
    }),
    prisma.entry.update({ where: { id: winner.entryId }, data: { result: 'WIN_CONFIRMED' } }),
  ]);

  if (winner.prize.type === 'CODE') {
    // 코드 할당 + DM 발송 (실패 시 스케줄러가 재시도)
    assignCodeAndSendDm(winner.id).catch(() => {});
  }
  return { ok: true, prizeType: winner.prize.type };
}
