import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  SLOT_CONSUMING_STATUSES,
  type CampaignAudienceMode,
  type CampaignCategory,
  type CampaignSubType,
  type InfluencerCampaignCard,
  type InfluencerCampaignDetail,
  type RewardType,
} from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";
import { UploadsService } from "../uploads/uploads.service";
import { campaignHeadcount } from "../campaigns/campaign-headcount";
import { isCampaignFull, optionKey } from "../campaigns/campaign-fullness";
import {
  EMPTY_OCCUPANCY,
  loadSlotOccupancy,
  type SlotOccupancy,
} from "../campaigns/slot-occupancy";
import {
  optionCapacitySlots,
  subTypesWithAllOptionsFull,
} from "../campaigns/option-capacity";
import { VISIBLE_PUBLISHED_CAMPAIGN_WHERE } from "../campaigns/published-campaign";
import { audienceVisibleWhere } from "../campaigns/campaign-audience";
import {
  excludedSubTypes,
  priorSelectionsOnExcluded,
} from "../campaigns/campaign-exclusion";
import { parseCampaignProductOptions } from "../common/product-options";

const NEW_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

type CampaignRow = {
  id: string;
  category: CampaignCategory;
  audienceMode: CampaignAudienceMode;
  title: string;
  productSummary: string;
  rewardType: RewardType;
  rewardJpy: number;
  thumbnailUrl: string | null;
  recruitStartAt: Date;
  recruitEndAt: Date;
  postingPeriodDays: number;
  createdAt: Date;
  closedAt: Date | null;
  recruits: {
    subType: CampaignSubType;
    minFollowers: number;
    recruitCount: number;
    rewardJpy: number | null;
    subTypeOptions: string[];
    insightRequired: boolean;
    isRequired: boolean;
    productPriceJpy: number | null;
    productUrl: string | null;
    options: {
      option: string;
      recruitCount: number | null;
      rewardJpy: number | null;
    }[];
  }[];
};

function isNew(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() <= NEW_WINDOW_MS;
}

function toCard(
  row: CampaignRow,
  approvedCount: number,
  closedAt: Date | null,
  now: Date,
  occupancy: SlotOccupancy,
): InfluencerCampaignCard {
  const isEnded = closedAt !== null || row.recruitEndAt.getTime() < now.getTime();
  const isUpcoming = !isEnded && row.recruitStartAt.getTime() > now.getTime();
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    productSummary: row.productSummary,
    thumbnailUrl: row.thumbnailUrl,
    rewardType: row.rewardType,
    rewardJpy: row.rewardJpy,
    recruits: row.recruits,
    recruitCount: campaignHeadcount(row.category, row.recruits),
    approvedCount,
    recruitStartAt: row.recruitStartAt.toISOString(),
    recruitEndAt: row.recruitEndAt.toISOString(),
    postingPeriodDays: row.postingPeriodDays,
    isNew: !isEnded && !isUpcoming && isNew(row.createdAt, now),
    isEnded,
    isUpcoming,
    // 이 카드가 보인다는 건 이미 대상자라는 뜻 — "일부 공개" 뱃지는 특별 초대 표기다.
    isRestricted: row.audienceMode === "RESTRICTED",
    // 모집 완료 판정은 서브타입·옵션별 마감 기준 — 헤드카운트 비교는
    // 전부-선택 캠페인에서 남은 슬롯이 있어도 조기 완료로 오판한다.
    isFull: isCampaignFull({
      category: row.category,
      recruits: row.recruits,
      subTypeApproved: occupancy.subTypeApproved,
      optionApproved: occupancy.optionApproved,
    }),
  };
}

// 목록 정렬 순위. 모집 완료(정원 충족)·종료는 모집중보다 뒤로 보낸다.
// full 판정은 카드의 isFull(서브타입·옵션별 마감)로, "모집 완료" 표기와 동일 기준.
function listSortRank(card: InfluencerCampaignCard): number {
  if (card.isEnded) return 3;
  if (card.isUpcoming) return 1;
  if (card.isFull) return 2;
  return 0;
}

@Injectable()
export class InfluencerCampaignsService {
  private readonly logger = new Logger(InfluencerCampaignsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
  ) {}

  /**
   * 캠페인 상세 열람 기록. (캠페인, 인플루언서) 복합 PK 라 재조회는 무시되고
   * 조회 인원(UV)만 남는다. 기록 실패가 상세 조회를 막아서는 안 되므로 삼킨다.
   */
  private async recordView(
    campaignId: string,
    influencerId: string,
  ): Promise<void> {
    try {
      await this.prisma.campaignView.createMany({
        data: [{ campaignId, influencerId }],
        skipDuplicates: true,
      });
    } catch (error) {
      this.logger.warn(
        `캠페인 조회 기록 실패 (campaignId=${campaignId}, influencerId=${influencerId}): ${String(error)}`,
      );
    }
  }

  private async resolveCard(card: InfluencerCampaignCard): Promise<InfluencerCampaignCard> {
    const [thumbnailUrl, productSummary] = await Promise.all([
      this.uploads.resolveCampaignThumbnailUrl(card.thumbnailUrl),
      this.uploads.resolveR2ImagesInHtml(card.productSummary),
    ]);
    card.thumbnailUrl = thumbnailUrl;
    card.productSummary = productSummary;
    return card;
  }

  async list(args: {
    influencerId: string;
    category?: CampaignCategory;
  }): Promise<InfluencerCampaignCard[]> {
    const now = new Date();
    const rows = await this.prisma.campaign.findMany({
      where: {
        ...VISIBLE_PUBLISHED_CAMPAIGN_WHERE,
        ...audienceVisibleWhere(args.influencerId),
        ...(args.category ? { category: args.category } : {}),
      },
      // 끌어올리기(bump)를 반영한 정렬. bumpedAt 은 생성 시 createdAt 과 같아
      // 끌어올린 적 없는 캠페인은 기존 최신순 그대로다.
      orderBy: [{ bumpedAt: "desc" }],
      include: {
        recruits: {
          select: {
            subType: true,
            minFollowers: true,
            recruitCount: true,
            rewardJpy: true,
            subTypeOptions: true,
            insightRequired: true,
            isRequired: true,
            productPriceJpy: true,
            productUrl: true,
            options: {
              select: { option: true, recruitCount: true, rewardJpy: true },
              orderBy: { option: "asc" },
            },
          },
          orderBy: { subType: "asc" },
        },
      },
    });

    const [counts, occupancies] = await Promise.all([
      Promise.all(
        rows.map((r) =>
          this.prisma.campaignApplication.count({
            where: {
              campaignId: r.id,
              status: { in: SLOT_CONSUMING_STATUSES },
            },
          }),
        ),
      ),
      loadSlotOccupancy(
        this.prisma,
        rows.map((r) => r.id),
      ),
    ]);

    const cards = await Promise.all(
      rows.map((r, i) =>
        this.resolveCard(
          toCard(
            r,
            counts[i] ?? 0,
            r.closedAt,
            now,
            occupancies.get(r.id) ?? EMPTY_OCCUPANCY,
          ),
        ),
      ),
    );
    // DB orderBy 가 createdAt desc → stable sort 로 그룹 순서만 분리.
    // 우선순위: 모집중 → 개시전 → 모집 완료(정원 충족) → 모집 종료.
    // 정렬은 API 에서 수행하므로, 페이지네이션 도입 시에도 이 정렬 뒤 slice 하면 순서가 유지된다.
    return cards.sort((first, second) => listSortRank(first) - listSortRank(second));
  }

  async detail(args: {
    influencerId: string;
    campaignId: string;
  }): Promise<InfluencerCampaignDetail> {
    const now = new Date();
    const row = await this.prisma.campaign.findFirst({
      where: {
        id: args.campaignId,
        ...VISIBLE_PUBLISHED_CAMPAIGN_WHERE,
        ...audienceVisibleWhere(args.influencerId),
      },
      include: {
        recruits: {
          select: {
            subType: true,
            minFollowers: true,
            recruitCount: true,
            rewardJpy: true,
            subTypeOptions: true,
            insightRequired: true,
            isRequired: true,
            productPriceJpy: true,
            productUrl: true,
            options: {
              select: { option: true, recruitCount: true, rewardJpy: true },
              orderBy: { option: "asc" },
            },
          },
          orderBy: { subType: "asc" },
        },
      },
    });
    if (!row) throw new NotFoundException("Campaign not found");

    await this.recordView(row.id, args.influencerId);

    const approvedCount = await this.prisma.campaignApplication.count({
      where: {
        campaignId: row.id,
        status: { in: SLOT_CONSUMING_STATUSES },
      },
    });

    const [existing, priorSelections] = await Promise.all([
      // 취소 후 재응모가 열려 있어 한 캠페인에 여러 행이 쌓인다 — 현재 상태를
      // 말해주는 건 가장 최근 1건이다.
      this.prisma.campaignApplication.findFirst({
        where: { campaignId: row.id, influencerId: args.influencerId },
        orderBy: { appliedAt: "desc" },
        select: { status: true, cancelReasonCategory: true },
      }),
      // 선정된 이력만 제외 대상 — 응모·반려·취소 이력은 차단하지 않는다.
      priorSelectionsOnExcluded(this.prisma, {
        campaignId: row.id,
        influencerId: args.influencerId,
        bidirectional: false,
      }),
    ]);
    const recruitedCampaignSubTypes = new Set(
      row.recruits.map((recruit) => recruit.subType),
    );
    const excludedCampaignSubTypes = Array.from(
      excludedSubTypes(priorSelections),
    ).filter((subType) => recruitedCampaignSubTypes.has(subType));

    // 서브타입·옵션별 슬롯 점유를 집계해, 각자 정원이 찬 서브타입/옵션을 모은다.
    // 선택 서브타입은 여기서 "선택 마감"으로 표시된다.
    const occupancy =
      (await loadSlotOccupancy(this.prisma, [row.id])).get(row.id) ??
      EMPTY_OCCUPANCY;
    // 옵션별 정원 분리(FEED/REELS 등)를 쓰는 recruit 은 서브타입 정원과 별개로
    // 옵션마다 마감이 온다.
    const splitOptions = optionCapacitySlots(row.recruits);
    const fullOptions = splitOptions
      .filter(
        (entry) =>
          (occupancy.optionApproved.get(optionKey(entry.subType, entry.option)) ??
            0) >= entry.recruitCount,
      )
      .map((entry) => ({ subType: entry.subType, option: entry.option }));

    const allOptionsFullSubTypes = subTypesWithAllOptionsFull(
      row.recruits,
      fullOptions,
    );

    const fullSubTypes = row.recruits
      .filter(
        (recruit) =>
          (occupancy.subTypeApproved.get(recruit.subType) ?? 0) >=
            recruit.recruitCount ||
          allOptionsFullSubTypes.includes(recruit.subType),
      )
      .map((recruit) => recruit.subType);

    const card = await this.resolveCard(
      toCard(row, approvedCount, row.closedAt, now, occupancy),
    );
    const [guideline, cautions] = await Promise.all([
      this.uploads.resolveR2ImagesInHtml(row.guideline),
      this.uploads.resolveR2ImagesInHtml(row.cautions),
    ]);
    return {
      ...card,
      productDetailUrls: row.productDetailUrls,
      productOptions: parseCampaignProductOptions(row.productOptions),
      guideline,
      referenceMediaUrls: row.referenceMediaUrls,
      cautions,
      // 재응모가 막혀 있으면 "응모함"이다 — create 의 중복 검사와 같은 기준이라
      // 버튼이 보이는데 눌렀더니 거절당하는 일이 없다. 본인이 승인 전에 취소한
      // 건(사유 없는 취소)만 false 가 되어 응모 버튼이 다시 열린다.
      hasApplied:
        existing !== null &&
        (existing.status !== "CANCELLED" ||
          existing.cancelReasonCategory !== null),
      hasCancelled: existing?.status === "CANCELLED",
      excludedSubTypes: excludedCampaignSubTypes,
      fullSubTypes,
      fullOptions,
      publishStartAt: row.publishStartAt ? row.publishStartAt.toISOString() : null,
      publishEndAt: row.publishEndAt ? row.publishEndAt.toISOString() : null,
    };
  }
}
