import { SLOT_CONSUMING_STATUSES, type CampaignSubType } from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";

/**
 * 참여 제외 판정 — 응모 차단·상세 표시·승인 가드가 **모두** 이 조각을 쓴다.
 * 조건을 각자 적으면 "화면엔 선택 가능한데 응모하면 거절" 같은 드리프트가 생긴다.
 *
 * 기준 시점은 **선정 확정(승인)**이다. 투고 완료(제출물 승인)를 기준으로 삼으면
 * 선정 후 배송·투고를 진행 중인 인플루언서가 후속 차수에 중복 선정된다.
 * SLOT_CONSUMING_STATUSES 가 곧 "선정됐고 아직 취소되지 않았다"이므로 그대로 쓴다
 * (APPLIED 는 미선정, REJECTED/CANCELLED 는 슬롯 해제).
 */
type ExclusionTx = Pick<PrismaService, "campaignExclusion" | "campaignApplication">;

export type PriorSelection = {
  /** 이미 선정된 상대 캠페인 */
  campaignId: string;
  /** 어드민 승인 거절 메시지용 — 어느 캠페인과 충돌하는지 바로 보여야 한다. */
  campaignTitle: string;
  subTypes: CampaignSubType[];
};

/**
 * 이 인플루언서가 "제외 관계에 있는 캠페인"에 이미 선정된 이력.
 *
 * bidirectional 은 **승인 시점 전용**이다. 제외 관계는 단방향(B→A: A 이력이 있으면
 * B 응모 불가)이라, A·B 양쪽에 응모해 둔 사람을 어드민이 B→A 순으로 승인하면
 * A 쪽에는 막을 행이 없어 중복이 그대로 통과한다. 둘 다 심사 중인 구간은 승인
 * 시점에만 존재하므로, 그때만 역방향까지 본다. 응모·표시 경로는 단방향 그대로다
 * (앞 차수 모집이 이미 끝난 정상 흐름에서는 역방향이 성립하지 않는다).
 */
export async function priorSelectionsOnExcluded(
  tx: ExclusionTx,
  args: { campaignId: string; influencerId: string; bidirectional: boolean },
): Promise<PriorSelection[]> {
  const exclusions = await tx.campaignExclusion.findMany({
    where: args.bidirectional
      ? {
          OR: [
            { campaignId: args.campaignId },
            { excludedCampaignId: args.campaignId },
          ],
        }
      : { campaignId: args.campaignId },
    select: { campaignId: true, excludedCampaignId: true },
  });
  const counterpartIds = Array.from(
    new Set(
      exclusions.map((exclusion) =>
        exclusion.campaignId === args.campaignId
          ? exclusion.excludedCampaignId
          : exclusion.campaignId,
      ),
    ),
  );
  if (counterpartIds.length === 0) return [];

  const applications = await tx.campaignApplication.findMany({
    where: {
      influencerId: args.influencerId,
      campaignId: { in: counterpartIds },
      status: { in: SLOT_CONSUMING_STATUSES },
    },
    select: {
      campaignId: true,
      subTypes: true,
      campaign: { select: { title: true } },
    },
  });
  return applications.map((application) => ({
    campaignId: application.campaignId,
    campaignTitle: application.campaign.title,
    subTypes: application.subTypes as CampaignSubType[],
  }));
}

/** 선정 이력이 막는 서브타입 집합. 차단은 "같은 SNS"끼리만 걸린다. */
export function excludedSubTypes(
  priorSelections: PriorSelection[],
): Set<CampaignSubType> {
  return new Set(priorSelections.flatMap((prior) => prior.subTypes));
}
