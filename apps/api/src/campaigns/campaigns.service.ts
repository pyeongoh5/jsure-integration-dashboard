import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DEFAULT_INSIGHT_PERIOD_DAYS,
  OPTION_SELECTABLE_SUB_TYPES,
  SLOT_CONSUMING_STATUSES,
  SUB_TYPE_LABEL,
  audienceExclusionConflicts,
  audiencePatchToInput,
  type ApplicationStatus,
  type BulkAssignCampaignManagersRequest,
  type BulkAssignCampaignManagersResponse,
  type CampaignAudienceMode,
  type CampaignCategory,
  type CampaignDraftRequest,
  type CampaignManager,
  type CampaignPublishState,
  type CampaignResponse,
  type CreateCampaignRequest,
  type CampaignRecruit,
  type RewardType,
  type UpdateCampaignRequest,
} from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import type { AuditActor } from "../audit/audit.service";
import { UploadsService } from "../uploads/uploads.service";
import { parseCampaignProductOptions } from "../common/product-options";
import { PUBLISHED_CAMPAIGN_WHERE } from "./published-campaign";
import {
  CAMPAIGN_STATUS_ORDER,
  canHideCampaignStatus,
  deriveCampaignStatus,
} from "./campaign-headcount";
import { isCampaignFull } from "./campaign-fullness";
import {
  CampaignAudienceService,
  hasAudienceInput,
} from "./campaign-audience.service";
import {
  EMPTY_OCCUPANCY,
  loadSlotOccupancy,
  type SlotOccupancy,
} from "./slot-occupancy";

export function jstDayStartUtc(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00+09:00`);
}

export function jstDayEndUtc(dateStr: string): Date {
  return new Date(`${dateStr}T23:59:59+09:00`);
}

export function utcToJstDateStr(d: Date): string {
  const shifted = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** 어드민 폼의 JST 로컬 문자열("2026-09-01T10:00") → UTC Date. */
export function jstDateTimeToUtc(dateTimeStr: string): Date {
  return new Date(`${dateTimeStr}:00+09:00`);
}

/** UTC Date → 어드민 폼용 JST 로컬 문자열("2026-09-01T10:00"). */
export function utcToJstDateTimeStr(date: Date): string {
  const shifted = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

const SNS_SUB_TYPES = ["INSTAGRAM", "TIKTOK", "X", "YOUTUBE"] as const;
const FAKE_PURCHASE_SUB_TYPES = ["QOO10"] as const;
const SIMPLE_REVIEW_SUB_TYPES = ["LIPS", "ATCOSME"] as const;

const INSTAGRAM_POST_TYPES = ["FEED", "REELS"] as const;
const QOO10_REVIEW_CHANNELS = ["LIPS", "ATCOSME"] as const;

export function validateRecruitsForCategory(
  category: CampaignCategory,
  recruits: {
    subType: string;
    minFollowers?: number | null;
    insightRequired?: boolean;
    productPriceJpy: number | null;
    productUrl: string | null;
    subTypeOptions?: string[];
  }[],
): void {
  if (category === "FAKE_PURCHASE") {
    if (recruits.length !== 1) {
      throw new BadRequestException(
        "가구매 리뷰 캠페인에서는 QOO10 모집을 1건만 등록할 수 있습니다",
      );
    }
  }
  if (category === "SURVEY" && recruits.length !== 1) {
    throw new BadRequestException(
      "앙케이트 캠페인에서는 모집을 1건만 등록할 수 있습니다",
    );
  }
  for (const recruit of recruits) {
    const rawOptions = recruit.subTypeOptions ?? [];
    if (category === "SNS") {
      if (
        !SNS_SUB_TYPES.includes(
          recruit.subType as (typeof SNS_SUB_TYPES)[number],
        )
      ) {
        throw new BadRequestException(
          `SNS 캠페인에서는 ${recruit.subType} 서브타입을 모집할 수 없습니다`,
        );
      }
      if (recruit.productPriceJpy !== null || recruit.productUrl !== null) {
        throw new BadRequestException(
          "SNS 캠페인에서는 상품 가격/상품 URL 을 지정할 수 없습니다",
        );
      }
      if (recruit.subType === "INSTAGRAM") {
        if (rawOptions.length === 0) {
          throw new BadRequestException(
            "INSTAGRAM 모집에서는 게시물 타입(FEED/REELS) 을 하나 이상 선택해야 합니다",
          );
        }
        for (const option of rawOptions) {
          if (
            !INSTAGRAM_POST_TYPES.includes(
              option as (typeof INSTAGRAM_POST_TYPES)[number],
            )
          ) {
            throw new BadRequestException(
              `INSTAGRAM 의 게시물 타입 값이 올바르지 않습니다: ${option}`,
            );
          }
        }
      } else if (rawOptions.length !== 0) {
        throw new BadRequestException(
          `${recruit.subType} 모집에서는 게시물 타입을 지정할 수 없습니다`,
        );
      }
    } else if (category === "FAKE_PURCHASE") {
      if (
        !FAKE_PURCHASE_SUB_TYPES.includes(
          recruit.subType as (typeof FAKE_PURCHASE_SUB_TYPES)[number],
        )
      ) {
        throw new BadRequestException(
          `가구매 리뷰 캠페인에서는 ${recruit.subType} 서브타입을 모집할 수 없습니다`,
        );
      }
      if (recruit.productPriceJpy == null || recruit.productPriceJpy <= 0) {
        throw new BadRequestException(
          "상품 가격은 0보다 큰 정수를 입력해야 합니다",
        );
      }
      if (!recruit.productUrl || recruit.productUrl.trim().length === 0) {
        throw new BadRequestException("상품 URL 을 입력해주세요");
      }
      if (!/^https:\/\//i.test(recruit.productUrl)) {
        throw new BadRequestException("상품 URL 은 https:// 로 시작해야 합니다");
      }
      if ((recruit.minFollowers ?? 0) !== 0) {
        throw new BadRequestException(
          "가구매 리뷰 캠페인의 최소 팔로워는 0 이어야 합니다",
        );
      }
      if (recruit.insightRequired === true) {
        throw new BadRequestException(
          "가구매 리뷰 캠페인에서는 인사이트 필수 여부를 활성화할 수 없습니다",
        );
      }
      for (const option of rawOptions) {
        if (
          !QOO10_REVIEW_CHANNELS.includes(
            option as (typeof QOO10_REVIEW_CHANNELS)[number],
          )
        ) {
          throw new BadRequestException(
            `QOO10 의 리뷰 채널 값이 올바르지 않습니다: ${option}`,
          );
        }
      }
    } else if (category === "SURVEY") {
      if (recruit.subType !== "SURVEY") {
        throw new BadRequestException(
          `앙케이트 캠페인에서는 ${recruit.subType} 서브타입을 모집할 수 없습니다`,
        );
      }
      if (recruit.productPriceJpy !== null || recruit.productUrl !== null) {
        throw new BadRequestException(
          "앙케이트 캠페인에서는 상품 가격/상품 URL 을 지정할 수 없습니다",
        );
      }
      if ((recruit.minFollowers ?? 0) !== 0) {
        throw new BadRequestException(
          "앙케이트 캠페인의 최소 팔로워는 0 이어야 합니다",
        );
      }
      if (recruit.insightRequired === true) {
        throw new BadRequestException(
          "앙케이트 캠페인에서는 인사이트 필수 여부를 활성화할 수 없습니다",
        );
      }
      if (rawOptions.length !== 0) {
        throw new BadRequestException(
          "앙케이트 캠페인에서는 서브 옵션을 지정할 수 없습니다",
        );
      }
    } else {
      if (
        !SIMPLE_REVIEW_SUB_TYPES.includes(
          recruit.subType as (typeof SIMPLE_REVIEW_SUB_TYPES)[number],
        )
      ) {
        throw new BadRequestException(
          `단순 리뷰 캠페인에서는 ${recruit.subType} 서브타입을 모집할 수 없습니다`,
        );
      }
      if (recruit.productPriceJpy !== null || recruit.productUrl !== null) {
        throw new BadRequestException(
          "단순 리뷰 캠페인에서는 상품 가격/상품 URL 을 지정할 수 없습니다",
        );
      }
      if ((recruit.minFollowers ?? 0) !== 0) {
        throw new BadRequestException(
          "단순 리뷰 캠페인의 최소 팔로워는 0 이어야 합니다",
        );
      }
      if (recruit.insightRequired === true) {
        throw new BadRequestException(
          "단순 리뷰 캠페인에서는 인사이트 필수 여부를 활성화할 수 없습니다",
        );
      }
      if (rawOptions.length !== 0) {
        throw new BadRequestException(
          "단순 리뷰 캠페인에서는 서브 옵션을 지정할 수 없습니다",
        );
      }
    }
  }
}

/** 앙케이트 캠페인은 설문 작성이 참여 종료 조건이라 설문 연결 없이는 성립하지 않는다. */
export function assertSurveyLinked(
  category: CampaignCategory,
  surveyId: string | null,
): void {
  if (category === "SURVEY" && !surveyId) {
    throw new BadRequestException("앙케이트 캠페인은 앙케이트를 연결해야 합니다");
  }
}

type RecruitOptionConfigInput = {
  option: string;
  recruitCount: number | null;
  rewardJpy: number | null;
};

type NormalizedRecruitInput = {
  subType: CampaignRecruit["subType"];
  minFollowers: number;
  recruitCount: number;
  rewardJpy: number | null;
  subTypeOptions: string[];
  insightRequired: boolean;
  isRequired: boolean;
  productPriceJpy: number | null;
  productUrl: string | null;
  options: RecruitOptionConfigInput[];
};

/** normalize 결과를 prisma nested create 형태로 변환. */
function toRecruitCreateData(recruit: NormalizedRecruitInput) {
  const { options, ...scalar } = recruit;
  return {
    ...scalar,
    options: options.length > 0 ? { create: options } : undefined,
  };
}

/** recruit 가 옵션별 보수 분리를 사용하는지 (모든 옵션 행에 rewardJpy 존재). */
export function usesOptionRewardSplit(recruit: {
  options: { rewardJpy: number | null }[];
}): boolean {
  return (
    recruit.options.length > 0 &&
    recruit.options.every((option) => option.rewardJpy !== null)
  );
}

/** 서브타입별 보수 금액이 보수 체계와 일치하는지 서버 측 검증. */
export function validateRecruitsForRewardType(
  rewardType: RewardType,
  recruits: {
    subType: string;
    rewardJpy: number | null;
    options: RecruitOptionConfigInput[];
  }[],
): void {
  for (const recruit of recruits) {
    const optionRewardSplit = usesOptionRewardSplit(recruit);
    if (rewardType === "PER_SUBTYPE") {
      if (recruit.rewardJpy === null && !optionRewardSplit) {
        throw new BadRequestException(
          `개별 보수 캠페인에서는 ${recruit.subType} 모집의 보수 금액을 입력해야 합니다`,
        );
      }
      // 보수 분리 시 부모 보수는 null 강제 — 응모는 옵션 1개만 고르므로
      // 서브타입 보수에 어떤 대표값을 남겨도 거짓이 된다.
      if (recruit.rewardJpy !== null && optionRewardSplit) {
        throw new BadRequestException(
          "옵션별 보수 사용 시 서브타입 보수는 비워야 합니다",
        );
      }
    } else {
      if (recruit.rewardJpy !== null) {
        throw new BadRequestException(
          "통합 보수 캠페인에서는 서브타입별 보수를 지정할 수 없습니다",
        );
      }
      if (recruit.options.some((option) => option.rewardJpy !== null)) {
        throw new BadRequestException(
          "통합 보수 캠페인에서는 옵션별 보수를 지정할 수 없습니다",
        );
      }
    }
  }
}

/**
 * 옵션별 정원·보수 설정 검증 — 옵션 행 집합은 subTypeOptions 전체와 1:1,
 * recruitCount/rewardJpy 는 속성별 all-or-nothing.
 */
export function validateRecruitOptionConfigs(
  recruits: {
    subType: string;
    subTypeOptions: string[];
    options: RecruitOptionConfigInput[];
  }[],
): void {
  for (const recruit of recruits) {
    if (recruit.options.length === 0) continue;
    if (!OPTION_SELECTABLE_SUB_TYPES.includes(recruit.subType as never)) {
      throw new BadRequestException(
        `${recruit.subType} 모집에서는 옵션별 설정을 사용할 수 없습니다`,
      );
    }
    const names = recruit.options.map((option) => option.option);
    const nameSet = new Set(names);
    const allowedSet = new Set(recruit.subTypeOptions);
    const sameAsAllowed =
      nameSet.size === names.length &&
      nameSet.size === allowedSet.size &&
      names.every((name) => allowedSet.has(name));
    if (!sameAsAllowed) {
      throw new BadRequestException(
        "옵션별 설정은 모집하는 모든 옵션과 정확히 일치해야 합니다",
      );
    }
    const withCount = recruit.options.filter(
      (option) => option.recruitCount !== null,
    );
    if (withCount.length !== 0 && withCount.length !== recruit.options.length) {
      throw new BadRequestException(
        "옵션별 정원은 전부 입력하거나 전부 비워야 합니다",
      );
    }
    if (withCount.some((option) => (option.recruitCount ?? 0) < 1)) {
      throw new BadRequestException("옵션별 정원은 1 이상이어야 합니다");
    }
    const withReward = recruit.options.filter(
      (option) => option.rewardJpy !== null,
    );
    if (
      withReward.length !== 0 &&
      withReward.length !== recruit.options.length
    ) {
      throw new BadRequestException(
        "옵션별 보수는 전부 입력하거나 전부 비워야 합니다",
      );
    }
    if (withCount.length === 0 && withReward.length === 0) {
      throw new BadRequestException(
        "옵션별 설정에는 정원 또는 보수를 입력해야 합니다",
      );
    }
  }
}

type CampaignRecruitRow = {
  subType: string;
  minFollowers: number;
  recruitCount: number;
  rewardJpy: number | null;
  subTypeOptions: string[];
  insightRequired: boolean;
  isRequired: boolean;
  productPriceJpy: number | null;
  productUrl: string | null;
  options: RecruitOptionConfigInput[];
};

type CampaignRow = {
  id: string;
  category: CampaignCategory;
  title: string;
  tags: string[];
  publishState: CampaignPublishState;
  audienceMode: CampaignAudienceMode;
  rewardType: RewardType;
  rewardJpy: number;
  /** 연결된 앙케이트(builder_surveys.id). FK 가 아니다(1차 §7 격리 규칙). */
  surveyId: string | null;
  recruitStartAt: Date;
  recruitEndAt: Date;
  closedAt: Date | null;
  hiddenAt: Date | null;
  postingPeriodDays: number;
  insightPeriodDays: number;
  publishStartAt: Date | null;
  publishEndAt: Date | null;
  orderPeriodDays: number | null;
  videoSubmissionEnabled: boolean;
  metaAdCodeEnabled: boolean;
  productSummary: string;
  productOptions: unknown;
  productDetailUrls: string[];
  guideline: string;
  referenceMediaUrls: string[];
  cautions: string;
  thumbnailUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  recruits: CampaignRecruitRow[];
  exclusionsAsExcluding: { excludedCampaignId: string }[];
  managerIds: string[];
};

type CampaignCounts = {
  approvedCount: number;
  appliedCount: number;
  viewerCount: number;
  audienceCount: number;
  occupancy: SlotOccupancy;
};

const EMPTY_COUNTS: CampaignCounts = {
  approvedCount: 0,
  appliedCount: 0,
  viewerCount: 0,
  audienceCount: 0,
  occupancy: EMPTY_OCCUPANCY,
};

// "응모한 인원"은 아직 검토 전(APPLIED)만 카운트.
// "모집된 인원" 계산은 shared 의 SLOT_CONSUMING_STATUSES 를 사용
// (승인 이후 흐름 전체: 승인/배송/주문제출/리뷰제출/완료).

/** row.managerIds 순서대로 담당자 정보를 풀어낸다. 조회에 없는(탈퇴 등) id는 건너뛴다. */
export function pickManagers(
  managerIds: string[],
  byId: Map<string, CampaignManager>,
): CampaignManager[] {
  const managers: CampaignManager[] = [];
  for (const managerId of managerIds) {
    const manager = byId.get(managerId);
    if (manager) managers.push(manager);
  }
  return managers;
}

/** 전 행의 managerIds 를 합집합으로 모아 adminUser.findMany 를 한 번만 호출한다. */
export async function loadManagers(
  prisma: PrismaService,
  rows: { managerIds: string[] }[],
): Promise<Map<string, CampaignManager>> {
  const uniqueManagerIds = Array.from(
    new Set(rows.flatMap((row) => row.managerIds)),
  );
  const map = new Map<string, CampaignManager>();
  if (uniqueManagerIds.length === 0) return map;
  const adminUsers = await prisma.adminUser.findMany({
    where: { id: { in: uniqueManagerIds } },
    select: { id: true, name: true, email: true, status: true },
  });
  for (const adminUser of adminUsers) {
    map.set(adminUser.id, {
      id: adminUser.id,
      name: adminUser.name,
      email: adminUser.email,
      // 퇴사 처리(SUSPENDED)된 담당자도 이력으로 계속 보여주되 표시만 구분한다.
      // PENDING(가입 승인 대기)은 퇴사가 아니므로 여기 들어가지 않는다.
      inactive: adminUser.status === "SUSPENDED",
    });
  }
  return map;
}

function toResponse(
  row: CampaignRow,
  counts: CampaignCounts,
  surveyTitle: string | null,
  managers: CampaignManager[] = [],
): CampaignResponse {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    tags: row.tags,
    publishState: row.publishState,
    status: deriveCampaignStatus({
      publishState: row.publishState,
      closedAt: row.closedAt,
      hiddenAt: row.hiddenAt,
      recruitEndAt: row.recruitEndAt,
      isFull: isCampaignFull({
        category: row.category,
        recruits: row.recruits,
        subTypeApproved: counts.occupancy.subTypeApproved,
        optionApproved: counts.occupancy.optionApproved,
      }),
      now: new Date(),
    }),
    rewardType: row.rewardType,
    rewardJpy: row.rewardJpy,
    recruits: row.recruits.map((recruit) => ({
      subType: recruit.subType as CampaignRecruit["subType"],
      minFollowers: recruit.minFollowers,
      recruitCount: recruit.recruitCount,
      rewardJpy: recruit.rewardJpy,
      subTypeOptions: recruit.subTypeOptions,
      insightRequired: recruit.insightRequired,
      isRequired: recruit.isRequired,
      productPriceJpy: recruit.productPriceJpy,
      productUrl: recruit.productUrl,
      options: recruit.options.map((option) => ({
        option: option.option,
        recruitCount: option.recruitCount,
        rewardJpy: option.rewardJpy,
      })),
    })),
    recruitStartDate: utcToJstDateStr(row.recruitStartAt),
    recruitEndDate: utcToJstDateStr(row.recruitEndAt),
    recruitStartAt: row.recruitStartAt.toISOString(),
    recruitEndAt: row.recruitEndAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    hiddenAt: row.hiddenAt ? row.hiddenAt.toISOString() : null,
    postingPeriodDays: row.postingPeriodDays,
    insightPeriodDays: row.insightPeriodDays,
    publishStartDateTime: row.publishStartAt
      ? utcToJstDateTimeStr(row.publishStartAt)
      : null,
    publishEndDateTime: row.publishEndAt
      ? utcToJstDateTimeStr(row.publishEndAt)
      : null,
    orderPeriodDays: row.orderPeriodDays,
    videoSubmissionEnabled: row.videoSubmissionEnabled,
    metaAdCodeEnabled: row.metaAdCodeEnabled,
    productSummary: row.productSummary,
    productOptions: parseCampaignProductOptions(row.productOptions),
    productDetailUrls: row.productDetailUrls,
    guideline: row.guideline,
    referenceMediaUrls: row.referenceMediaUrls,
    cautions: row.cautions,
    thumbnailUrl: row.thumbnailUrl,
    thumbnailObjectKey: row.thumbnailUrl,
    approvedCount: counts.approvedCount,
    appliedCount: counts.appliedCount,
    viewerCount: counts.viewerCount,
    excludedCampaignIds: row.exclusionsAsExcluding.map((e) => e.excludedCampaignId),
    surveyId: row.surveyId,
    surveyTitle,
    audienceMode: row.audienceMode,
    audienceCount: counts.audienceCount,
    managers,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type DraftRecruitInput = NonNullable<CampaignDraftRequest["recruits"]>[number];

const DEFAULT_POSTING_PERIOD_DAYS = 14;

/**
 * 임시저장 모집 입력 → prisma nested create 형태.
 * 작성 중이라 비어 있는 정원·팔로워는 0 으로 채운다. 발행 시 엄격 검증을 다시 통과해야 한다.
 */
function toDraftRecruitCreateData(recruit: DraftRecruitInput) {
  const options = (recruit.options ?? []).map((option) => ({
    option: option.option,
    recruitCount: option.recruitCount ?? null,
    rewardJpy: option.rewardJpy ?? null,
  }));
  return {
    subType: recruit.subType,
    minFollowers: recruit.minFollowers ?? 0,
    recruitCount: recruit.recruitCount ?? 0,
    rewardJpy: recruit.rewardJpy ?? null,
    subTypeOptions: recruit.subTypeOptions ?? [],
    insightRequired: recruit.insightRequired ?? true,
    isRequired: recruit.isRequired ?? false,
    productPriceJpy: recruit.productPriceJpy ?? null,
    productUrl: recruit.productUrl ?? null,
    options: options.length > 0 ? { create: options } : undefined,
  };
}

/**
 * 추가 제출 항목(동영상 · META 광고코드)은 SNS 투고 제출 단계에만 존재한다.
 * 다른 카테고리로 저장되는 캠페인에서는 켜 둬도 쓰이지 않으므로, 설정이 남아
 * "켰는데 왜 안 들어오지" 가 되지 않도록 저장 시점에 끈다.
 */
export function submissionOptionsFor(
  category: CampaignCategory,
  video: boolean | undefined,
  metaAdCode: boolean | undefined,
): { videoSubmissionEnabled: boolean; metaAdCodeEnabled: boolean } {
  if (category !== "SNS") {
    return { videoSubmissionEnabled: false, metaAdCodeEnabled: false };
  }
  return {
    videoSubmissionEnabled: video ?? false,
    metaAdCodeEnabled: metaAdCode ?? false,
  };
}

/**
 * 임시저장 캠페인의 스칼라 필드 → DB 저장 형태.
 * 미입력 모집기간은 저장 시각, 게시기간은 기본값으로 채운다 — DRAFT 동안 아무도 읽지 않는다.
 */
function toDraftCampaignData(input: CampaignDraftRequest, now: Date) {
  return {
    category: input.category ?? "SNS",
    title: input.title,
    tags: input.tags ?? [],
    audienceMode: input.audienceMode ?? "PUBLIC",
    rewardType: input.rewardType ?? "UNIFIED",
    rewardJpy: input.rewardJpy ?? 0,
    recruitStartAt: input.recruitStartDate
      ? jstDayStartUtc(input.recruitStartDate)
      : now,
    recruitEndAt: input.recruitEndDate
      ? jstDayEndUtc(input.recruitEndDate)
      : now,
    postingPeriodDays: input.postingPeriodDays || DEFAULT_POSTING_PERIOD_DAYS,
    insightPeriodDays: input.insightPeriodDays ?? DEFAULT_INSIGHT_PERIOD_DAYS,
    publishStartAt: input.publishStartDateTime
      ? jstDateTimeToUtc(input.publishStartDateTime)
      : null,
    publishEndAt: input.publishEndDateTime
      ? jstDateTimeToUtc(input.publishEndDateTime)
      : null,
    orderPeriodDays: input.orderPeriodDays ?? null,
    ...submissionOptionsFor(
      input.category ?? "SNS",
      input.videoSubmissionEnabled,
      input.metaAdCodeEnabled,
    ),
    productSummary: input.productSummary ?? "",
    productOptions: input.productOptions ?? [],
    productDetailUrls: input.productDetailUrls ?? [],
    guideline: input.guideline ?? "",
    referenceMediaUrls: input.referenceMediaUrls ?? [],
    cautions: input.cautions ?? "",
    // 썸네일은 미지정(undefined)이면 기존 값 유지 — 어드민 폼이 변경 없을 때 필드를 보내지 않는다.
    ...(input.thumbnailUrl !== undefined
      ? { thumbnailUrl: input.thumbnailUrl }
      : {}),
    // surveyId 도 동일 — 미지정이면 기존 연결을 유지한다.
    ...(input.surveyId !== undefined ? { surveyId: input.surveyId } : {}),
    // managerIds 도 동일 — 미지정이면 기존 담당자를 건드리지 않는다.
    ...(input.managerIds !== undefined
      ? { managerIds: input.managerIds }
      : {}),
  };
}

const RECRUITS_INCLUDE = {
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
        orderBy: { option: "asc" as const },
      },
    },
    orderBy: { subType: "asc" as const },
  },
  exclusionsAsExcluding: {
    select: { excludedCampaignId: true },
  },
} as const;

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
    private readonly audit: AuditService,
    private readonly audience: CampaignAudienceService,
  ) {}

  private async withResolvedThumbnail(
    response: CampaignResponse,
  ): Promise<CampaignResponse> {
    response.thumbnailUrl = await this.uploads.resolveCampaignThumbnailUrl(
      response.thumbnailUrl,
    );
    return response;
  }

  /**
   * 본문 (productSummary/guideline/cautions) 안의 r2: 이미지 키를
   * presigned URL 로 치환하고 data-r2-key 속성으로 보존.
   * 어드민 폼 재편집 시 round-trip 가능.
   */
  private async withResolved(
    response: CampaignResponse,
  ): Promise<CampaignResponse> {
    await this.withResolvedThumbnail(response);
    await this.withResolvedRich(response);
    return response;
  }

  private async withResolvedRich(
    response: CampaignResponse,
  ): Promise<CampaignResponse> {
    const [productSummary, guideline, cautions] = await Promise.all([
      this.uploads.resolveR2ImagesInHtml(response.productSummary),
      this.uploads.resolveR2ImagesInHtml(response.guideline),
      this.uploads.resolveR2ImagesInHtml(response.cautions),
    ]);
    response.productSummary = productSummary;
    response.guideline = guideline;
    response.cautions = cautions;
    return response;
  }

  private async loadCounts(
    campaignIds: string[],
  ): Promise<Map<string, CampaignCounts>> {
    const map = new Map<string, CampaignCounts>();
    if (campaignIds.length === 0) return map;
    const [grouped, viewGrouped, audienceGrouped, occupancyMap] =
      await Promise.all([
        this.prisma.campaignApplication.groupBy({
          by: ["campaignId", "status"],
          where: { campaignId: { in: campaignIds } },
          _count: { _all: true },
        }),
        this.prisma.campaignView.groupBy({
          by: ["campaignId"],
          where: { campaignId: { in: campaignIds } },
          _count: { _all: true },
        }),
        this.prisma.campaignAudience.groupBy({
          by: ["campaignId"],
          where: { campaignId: { in: campaignIds } },
          _count: { _all: true },
        }),
        loadSlotOccupancy(this.prisma, campaignIds),
      ]);
    for (const id of campaignIds) {
      map.set(id, {
        approvedCount: 0,
        appliedCount: 0,
        viewerCount: 0,
        audienceCount: 0,
        occupancy: occupancyMap.get(id) ?? EMPTY_OCCUPANCY,
      });
    }
    for (const view of viewGrouped) {
      const entry = map.get(view.campaignId);
      if (!entry) continue;
      entry.viewerCount = view._count._all;
    }
    for (const audience of audienceGrouped) {
      const entry = map.get(audience.campaignId);
      if (!entry) continue;
      entry.audienceCount = audience._count._all;
    }
    for (const g of grouped) {
      const entry = map.get(g.campaignId);
      if (!entry) continue;
      const status = g.status as ApplicationStatus;
      if (SLOT_CONSUMING_STATUSES.includes(status)) {
        entry.approvedCount += g._count._all;
      } else if (status === "APPLIED") {
        entry.appliedCount += g._count._all;
      }
    }
    return map;
  }

  private async countsFor(id: string): Promise<CampaignCounts> {
    const map = await this.loadCounts([id]);
    return map.get(id) ?? EMPTY_COUNTS;
  }

  /**
   * surveyId 로 설문 제목을 조회한다. relation 이 없으므로(1차 §7 격리 규칙) 별도 조회다.
   * 설문이 삭제(soft delete)됐어도 행은 남아 있으므로 deletedAt 필터를 걸지 않는다 —
   * 제목은 캠페인에 연결된 이력 그대로 보여준다.
   */
  private async surveyTitleById(surveyId: string | null): Promise<string | null> {
    if (surveyId === null) return null;
    const survey = await this.prisma.builderSurvey.findUnique({
      where: { id: surveyId },
      select: { title: true },
    });
    return survey?.title ?? null;
  }

  /** 목록용 설문 제목 일괄 조회 — 캠페인마다 조회하면 N+1 이라 한 번에 모아 읽는다. */
  private async surveyTitlesByIds(surveyIds: string[]): Promise<Map<string, string>> {
    const titleBySurveyId = new Map<string, string>();
    const uniqueSurveyIds = [...new Set(surveyIds)];
    if (uniqueSurveyIds.length === 0) return titleBySurveyId;
    const surveys = await this.prisma.builderSurvey.findMany({
      where: { id: { in: uniqueSurveyIds } },
      select: { id: true, title: true },
    });
    for (const survey of surveys) {
      titleBySurveyId.set(survey.id, survey.title);
    }
    return titleBySurveyId;
  }

  /** 단건 응답용 — 한 캠페인의 managerIds 를 담당자 정보로 풀어낸다. */
  private async managersFor(managerIds: string[]): Promise<CampaignManager[]> {
    const managersById = await loadManagers(this.prisma, [{ managerIds }]);
    return pickManagers(managerIds, managersById);
  }

  /** managerIds 에 존재하지 않는 어드민 id 가 섞여 있으면 거부한다. */
  private async assertManagersExist(managerIds: string[]): Promise<void> {
    const uniqueManagerIds = Array.from(new Set(managerIds));
    if (uniqueManagerIds.length === 0) return;
    const count = await this.prisma.adminUser.count({
      where: { id: { in: uniqueManagerIds } },
    });
    if (count !== uniqueManagerIds.length) {
      throw new BadRequestException("존재하지 않는 담당자가 포함돼 있습니다");
    }
  }

  /** 단건 응답용 — 설문 제목과 담당자를 둘 다 풀어 toResponse 에 넘긴다. */
  private async toResponseResolved(
    row: CampaignRow,
    counts: CampaignCounts,
  ): Promise<CampaignResponse> {
    const [surveyTitle, managers] = await Promise.all([
      this.surveyTitleById(row.surveyId),
      this.managersFor(row.managerIds),
    ]);
    return toResponse(row, counts, surveyTitle, managers);
  }

  async create(
    input: CreateCampaignRequest,
    actor: AuditActor,
  ): Promise<CampaignResponse> {
    await this.assertNoAudienceExclusionConflict(input);
    const excludedCampaignIds = await this.validateExcludedCampaignIds(
      input.excludedCampaignIds,
    );
    const recruits = this.normalizeCampaignRecruitsInput(input.recruits);
    validateRecruitsForCategory(input.category, recruits);
    // 응모당 채널 중복 참여를 막는 정책(2026-12) 이후로는 신규 SNS 캠페인에
    // 필수 서브타입을 2개 이상 걸 수 없다. 기존에 걸려 있던 캠페인은 수정 시
    // 이 검증을 받지 않는다 — 걸려 있으면 응모자가 전부 필수로 응모하므로
    // 서비스에 영향이 없고, 수정 API 를 막으면 멀쩡한 캠페인 편집이 막힌다.
    if (input.category === "SNS") {
      const requiredCount = recruits.filter(
        (recruit) => recruit.isRequired,
      ).length;
      if (requiredCount > 1) {
        throw new BadRequestException(
          "SNS 캠페인에서는 필수 서브타입을 1개까지만 설정할 수 있습니다",
        );
      }
    }
    validateRecruitsForRewardType(input.rewardType, recruits);
    validateRecruitOptionConfigs(recruits);
    assertSurveyLinked(input.category, input.surveyId);
    if (input.managerIds !== undefined) {
      await this.assertManagersExist(input.managerIds);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.campaign.create({
        data: {
          category: input.category,
          title: input.title,
          tags: input.tags,
          audienceMode: input.audienceMode,
          rewardType: input.rewardType,
          rewardJpy: input.rewardJpy,
          surveyId: input.surveyId,
          recruitStartAt: jstDayStartUtc(input.recruitStartDate),
          recruitEndAt: jstDayEndUtc(input.recruitEndDate),
          postingPeriodDays: input.postingPeriodDays,
          insightPeriodDays: input.insightPeriodDays,
          publishStartAt: input.publishStartDateTime
            ? jstDateTimeToUtc(input.publishStartDateTime)
            : null,
          publishEndAt: input.publishEndDateTime
            ? jstDateTimeToUtc(input.publishEndDateTime)
            : null,
          orderPeriodDays: input.orderPeriodDays ?? null,
          ...submissionOptionsFor(
            input.category,
            input.videoSubmissionEnabled,
            input.metaAdCodeEnabled,
          ),
          productSummary: input.productSummary,
          productOptions: input.productOptions,
          productDetailUrls: input.productDetailUrls,
          guideline: input.guideline,
          referenceMediaUrls: input.referenceMediaUrls,
          cautions: input.cautions,
          thumbnailUrl: input.thumbnailUrl ?? null,
          ...(input.managerIds !== undefined
            ? { managerIds: input.managerIds }
            : {}),
          recruits: {
            create: recruits.map((recruit) => toRecruitCreateData(recruit)),
          },
          exclusionsAsExcluding: {
            create: excludedCampaignIds.map((excludedCampaignId) => ({
              excludedCampaignId,
            })),
          },
        },
        include: RECRUITS_INCLUDE,
      });
      await this.audience.applyInput(tx, created.id, input);
      return created;
    });
    await this.audit.record({
      action: "CAMPAIGN_CREATE",
      actor,
      campaignId: row.id,
      metadata: { title: row.title, category: row.category },
    });
    // 응모는 0 이지만 대상자는 방금 등록됐을 수 있어 그때만 다시 센다.
    const counts = hasAudienceInput(input)
      ? await this.countsFor(row.id)
      : EMPTY_COUNTS;
    return this.withResolved(await this.toResponseResolved(row, counts));
  }

  /**
   * 모집 입력을 DB 저장 형식으로 정규화한다.
   * - INSTAGRAM 모집은 subTypeOptions(FEED/REELS) 가 1개 이상이어야 한다.
   * - 그 외 SNS 서브타입은 subTypeOptions 를 빈 배열로 강제.
   * - QOO10 은 리뷰 채널(LIPS/ATCOSME) 을 0-2개 허용.
   */
  private normalizeCampaignRecruitsInput(
    recruits: CreateCampaignRequest["recruits"],
  ): NormalizedRecruitInput[] {
    return recruits.map((recruit) => {
      const options: RecruitOptionConfigInput[] = (recruit.options ?? []).map(
        (option) => ({
          option: option.option,
          recruitCount: option.recruitCount ?? null,
          rewardJpy: option.rewardJpy ?? null,
        }),
      );
      // 정원 분리 시 부모 recruitCount 는 옵션 정원 합계로 저장 —
      // 카드 합산·전체 마감 판정 등 기존 참조가 그대로 동작한다.
      const countSplit =
        options.length > 0 &&
        options.every((option) => option.recruitCount !== null);
      const recruitCount = countSplit
        ? options.reduce((sum, option) => sum + (option.recruitCount ?? 0), 0)
        : recruit.recruitCount;
      const base = {
        subType: recruit.subType,
        minFollowers: recruit.minFollowers,
        recruitCount,
        rewardJpy: recruit.rewardJpy ?? null,
        insightRequired: recruit.insightRequired ?? true,
        isRequired: recruit.isRequired ?? false,
        productPriceJpy: recruit.productPriceJpy ?? null,
        productUrl: recruit.productUrl ?? null,
        options,
      };
      const unique = Array.from(new Set(recruit.subTypeOptions ?? []));
      if (recruit.subType === "INSTAGRAM") {
        if (unique.length === 0) {
          throw new BadRequestException(
            "Instagram 모집은 FEED/REELS 중 1개 이상을 선택해야 합니다",
          );
        }
        return { ...base, subTypeOptions: unique };
      }
      if (recruit.subType === "QOO10") {
        return { ...base, subTypeOptions: unique };
      }
      return { ...base, subTypeOptions: [] };
    });
  }

  /**
   * 옵션별 보수 분리 활성화 불변식: 해당 서브타입으로 참여한 기존 유효 응모
   * 전부에 옵션 선택이 있어야 한다. 없으면 정산 시 금액 미정 응모가 생기므로
   * 캠페인 저장 시점에 차단한다.
   */
  private async assertOptionRewardSplitAllowed(
    tx: {
      campaignApplication: {
        count: (args: {
          where: Record<string, unknown>;
        }) => Promise<number>;
      };
    },
    campaignId: string,
    recruits: NormalizedRecruitInput[],
  ): Promise<void> {
    for (const recruit of recruits) {
      if (!usesOptionRewardSplit(recruit)) continue;
      const missingOption = await tx.campaignApplication.count({
        where: {
          campaignId,
          subTypes: { has: recruit.subType },
          status: { not: "CANCELLED" },
          options: { none: { subType: recruit.subType } },
        },
      });
      if (missingOption > 0) {
        throw new BadRequestException(
          `${SUB_TYPE_LABEL[recruit.subType]} 옵션별 보수를 사용하려면 기존 응모 전체에 옵션 선택이 있어야 합니다 (미선택 응모 ${missingOption}건)`,
        );
      }
    }
  }

  /**
   * 공개 대상과 참여 제외에 같은 캠페인이 동시에 지정됐는지 검사.
   * 판정은 shared 의 audienceExclusionConflicts 하나로 — 화면도 같은 함수를 쓴다.
   */
  private async assertNoAudienceExclusionConflict(input: {
    audienceCampaignIds?: string[];
    excludedCampaignIds?: string[];
  }): Promise<void> {
    const conflicts = audienceExclusionConflicts(input);
    if (conflicts.length === 0) return;
    const campaigns = await this.prisma.campaign.findMany({
      where: { id: { in: conflicts } },
      select: { title: true },
    });
    const names =
      campaigns.length > 0
        ? campaigns.map((campaign) => campaign.title).join(", ")
        : conflicts.join(", ");
    throw new BadRequestException({
      code: "AUDIENCE_EXCLUSION_CONFLICT",
      message: `같은 캠페인을 공개 대상과 참여 제외에 동시에 지정할 수 없습니다: ${names}`,
    });
  }

  /**
   * 입력된 제외 캠페인 id 의 중복 제거 + 실제 존재 여부 검증.
   * 빈 배열이면 그대로 빈 배열 반환.
   */
  private async validateExcludedCampaignIds(
    ids: string[] | undefined,
    selfId?: string,
  ): Promise<string[]> {
    const unique = Array.from(new Set(ids ?? [])).filter(
      (id) => id !== selfId,
    );
    if (unique.length === 0) return [];
    // 임시저장 캠페인은 응모 이력이 없으므로 제외 기준이 될 수 없다.
    const found = await this.prisma.campaign.findMany({
      where: { id: { in: unique }, ...PUBLISHED_CAMPAIGN_WHERE },
      select: { id: true },
    });
    const foundIds = new Set(found.map((c) => c.id));
    const invalid = unique.filter((id) => !foundIds.has(id));
    if (invalid.length > 0) {
      throw new NotFoundException(
        `제외 대상 캠페인을 찾을 수 없습니다: ${invalid.join(", ")}`,
      );
    }
    return unique;
  }

  /** 어드민 캠페인 목록. includeDrafts 를 켠 캠페인 관리 화면만 임시저장을 함께 받는다. */
  async findAll(includeDrafts = false): Promise<CampaignResponse[]> {
    const rows = await this.prisma.campaign.findMany({
      where: includeDrafts ? { deletedAt: null } : PUBLISHED_CAMPAIGN_WHERE,
      orderBy: { createdAt: "desc" },
      include: RECRUITS_INCLUDE,
    });
    const counts = await this.loadCounts(rows.map((r) => r.id));
    const surveyIds = rows
      .map((row) => row.surveyId)
      .filter((surveyId): surveyId is string => surveyId !== null);
    const [titleBySurveyId, managersById] = await Promise.all([
      this.surveyTitlesByIds(surveyIds),
      loadManagers(this.prisma, rows),
    ]);
    const responses = await Promise.all(
      rows.map((row) => {
        const surveyTitle =
          row.surveyId === null ? null : (titleBySurveyId.get(row.surveyId) ?? null);
        return this.withResolved(
          toResponse(
            row,
            counts.get(row.id) ?? EMPTY_COUNTS,
            surveyTitle,
            pickManagers(row.managerIds, managersById),
          ),
        );
      }),
    );
    // 모집중 → 임시저장 → 모집 완료 → 모집 종료 순. 동일 상태는 DB 정렬(createdAt desc) 유지.
    // 클라이언트가 아닌 서버에서 정렬해야 향후 페이지네이션과 정합.
    return responses.sort(
      (a, b) => CAMPAIGN_STATUS_ORDER[a.status] - CAMPAIGN_STATUS_ORDER[b.status],
    );
  }

  async findById(id: string): Promise<CampaignResponse> {
    const row = await this.prisma.campaign.findFirst({
      where: { id, deletedAt: null },
      include: RECRUITS_INCLUDE,
    });
    if (!row) throw new NotFoundException("Campaign not found");
    return this.withResolved(
      await this.toResponseResolved(row, await this.countsFor(id)),
    );
  }

  async update(
    id: string,
    input: UpdateCampaignRequest,
    actor: AuditActor,
  ): Promise<CampaignResponse> {
    const { response, changedFields } = await this.applyCampaignUpdate(
      id,
      input,
    );
    await this.audit.record({
      action: "CAMPAIGN_UPDATE",
      actor,
      campaignId: id,
      metadata: { changedFields },
    });
    return response;
  }

  /**
   * 캠페인 필드 반영. 감사 로그를 남기지 않는다 — 발행(publishDraft)도 이 경로를
   * 재사용하는데, 그때 남길 액션은 CAMPAIGN_UPDATE 가 아니라 DRAFT_PUBLISH 다.
   */
  private async applyCampaignUpdate(
    id: string,
    input: UpdateCampaignRequest,
  ): Promise<{ response: CampaignResponse; changedFields: string[] }> {
    const existing = await this.prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Campaign not found");
    await this.assertNoAudienceExclusionConflict(input);

    const data: Record<string, unknown> = {};
    if (input.category !== undefined) data.category = input.category;
    if (input.title !== undefined) data.title = input.title;
    if (input.tags !== undefined) data.tags = input.tags;
    if (input.rewardType !== undefined) data.rewardType = input.rewardType;
    if (input.rewardJpy !== undefined) data.rewardJpy = input.rewardJpy;
    if (input.recruitStartDate !== undefined) {
      data.recruitStartAt = jstDayStartUtc(input.recruitStartDate);
    }
    if (input.recruitEndDate !== undefined) {
      data.recruitEndAt = jstDayEndUtc(input.recruitEndDate);
    }
    if (input.postingPeriodDays !== undefined) {
      data.postingPeriodDays = input.postingPeriodDays;
    }
    if (input.insightPeriodDays !== undefined) {
      data.insightPeriodDays = input.insightPeriodDays;
    }
    // 카테고리를 SNS 에서 다른 값으로 바꾸는 수정이면 묵은 설정이 남지 않게 함께 끈다.
    const finalCategory = input.category ?? existing.category;
    if (
      input.videoSubmissionEnabled !== undefined ||
      input.metaAdCodeEnabled !== undefined ||
      finalCategory !== existing.category
    ) {
      Object.assign(
        data,
        submissionOptionsFor(
          finalCategory,
          input.videoSubmissionEnabled ?? existing.videoSubmissionEnabled,
          input.metaAdCodeEnabled ?? existing.metaAdCodeEnabled,
        ),
      );
    }
    if (input.publishStartDateTime !== undefined) {
      data.publishStartAt = input.publishStartDateTime
        ? jstDateTimeToUtc(input.publishStartDateTime)
        : null;
    }
    if (input.publishEndDateTime !== undefined) {
      data.publishEndAt = input.publishEndDateTime
        ? jstDateTimeToUtc(input.publishEndDateTime)
        : null;
    }
    if (input.orderPeriodDays !== undefined) {
      data.orderPeriodDays = input.orderPeriodDays;
    }
    if (input.productSummary !== undefined) data.productSummary = input.productSummary;
    if (input.productOptions !== undefined) data.productOptions = input.productOptions;
    if (input.productDetailUrls !== undefined) data.productDetailUrls = input.productDetailUrls;
    if (input.guideline !== undefined) data.guideline = input.guideline;
    if (input.referenceMediaUrls !== undefined) data.referenceMediaUrls = input.referenceMediaUrls;
    if (input.cautions !== undefined) data.cautions = input.cautions;
    if (input.thumbnailUrl !== undefined) data.thumbnailUrl = input.thumbnailUrl;
    if (input.audienceMode !== undefined) data.audienceMode = input.audienceMode;
    if (input.surveyId !== undefined) data.surveyId = input.surveyId;
    assertSurveyLinked(
      input.category ?? existing.category,
      input.surveyId !== undefined ? input.surveyId : existing.surveyId,
    );
    if (input.managerIds !== undefined) {
      await this.assertManagersExist(input.managerIds);
      data.managerIds = input.managerIds;
    }

    const validatedExcluded =
      input.excludedCampaignIds !== undefined
        ? await this.validateExcludedCampaignIds(input.excludedCampaignIds, id)
        : null;

    // recruits / exclusions 는 전체 교체.
    const row = await this.prisma.$transaction(async (tx) => {
      if (input.recruits !== undefined) {
        const normalized = this.normalizeCampaignRecruitsInput(input.recruits);
        validateRecruitsForCategory(existing.category, normalized);
        validateRecruitsForRewardType(
          input.rewardType ?? existing.rewardType,
          normalized,
        );
        validateRecruitOptionConfigs(normalized);
        await this.assertOptionRewardSplitAllowed(tx, id, normalized);
        await tx.campaignRecruit.deleteMany({ where: { campaignId: id } });
        for (const recruit of normalized) {
          await tx.campaignRecruit.create({
            data: { campaignId: id, ...toRecruitCreateData(recruit) },
          });
        }
      }
      if (validatedExcluded !== null) {
        await tx.campaignExclusion.deleteMany({ where: { campaignId: id } });
        if (validatedExcluded.length > 0) {
          await tx.campaignExclusion.createMany({
            data: validatedExcluded.map((excludedCampaignId) => ({
              campaignId: id,
              excludedCampaignId,
            })),
          });
        }
      }
      // 대상자 규칙 반영. 세 필드를 모두 보내지 않은 요청은 대상자를 건드리지 않는다.
      await this.audience.applyInput(tx, id, audiencePatchToInput(input));
      return tx.campaign.update({
        where: { id },
        data,
        include: RECRUITS_INCLUDE,
      });
    });
    return {
      response: await this.withResolved(
        await this.toResponseResolved(row, await this.countsFor(id)),
      ),
      changedFields: Object.keys(data),
    };
  }

  /** 임시저장 캠페인 생성 — 제목만 있으면 저장되고 나머지는 기본값으로 채워진다. */
  async createDraft(
    input: CampaignDraftRequest,
    actor: AuditActor,
  ): Promise<CampaignResponse> {
    await this.assertNoAudienceExclusionConflict(input);
    const excludedCampaignIds = await this.validateExcludedCampaignIds(
      input.excludedCampaignIds,
    );
    if (input.managerIds !== undefined) {
      await this.assertManagersExist(input.managerIds);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.campaign.create({
        data: {
          ...toDraftCampaignData(input, new Date()),
          publishState: "DRAFT",
          recruits: {
            create: (input.recruits ?? []).map(toDraftRecruitCreateData),
          },
          exclusionsAsExcluding: {
            create: excludedCampaignIds.map((excludedCampaignId) => ({
              excludedCampaignId,
            })),
          },
        },
        include: RECRUITS_INCLUDE,
      });
      await this.audience.applyInput(tx, created.id, audiencePatchToInput(input));
      return created;
    });
    await this.audit.record({
      action: "CAMPAIGN_DRAFT_CREATE",
      actor,
      campaignId: row.id,
      metadata: { title: row.title },
    });
    const draftAudience = audiencePatchToInput(input);
    const counts =
      draftAudience !== null && hasAudienceInput(draftAudience)
        ? await this.countsFor(row.id)
        : EMPTY_COUNTS;
    return this.withResolved(await this.toResponseResolved(row, counts));
  }

  /** 임시저장 갱신 — 모집/제외 관계는 전체 교체. 응모가 없으므로 카운트는 항상 0. */
  async updateDraft(
    id: string,
    input: CampaignDraftRequest,
    actor: AuditActor,
  ): Promise<CampaignResponse> {
    await this.assertDraft(id);
    await this.assertNoAudienceExclusionConflict(input);
    const excludedCampaignIds = await this.validateExcludedCampaignIds(
      input.excludedCampaignIds,
      id,
    );
    if (input.managerIds !== undefined) {
      await this.assertManagersExist(input.managerIds);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.campaignRecruit.deleteMany({ where: { campaignId: id } });
      for (const recruit of input.recruits ?? []) {
        await tx.campaignRecruit.create({
          data: { campaignId: id, ...toDraftRecruitCreateData(recruit) },
        });
      }
      await tx.campaignExclusion.deleteMany({ where: { campaignId: id } });
      if (excludedCampaignIds.length > 0) {
        await tx.campaignExclusion.createMany({
          data: excludedCampaignIds.map((excludedCampaignId) => ({
            campaignId: id,
            excludedCampaignId,
          })),
        });
      }
      await this.audience.applyInput(tx, id, audiencePatchToInput(input));
      return tx.campaign.update({
        where: { id },
        data: toDraftCampaignData(input, new Date()),
        include: RECRUITS_INCLUDE,
      });
    });
    await this.audit.record({
      action: "CAMPAIGN_DRAFT_UPDATE",
      actor,
      campaignId: id,
    });
    return this.withResolved(
      await this.toResponseResolved(row, await this.countsFor(id)),
    );
  }

  /**
   * 임시저장 발행 — 완성된 폼을 기존 생성 경로와 동일한 엄격 검증으로 반영한 뒤
   * PUBLISHED 로 전환한다. 검증 실패 시 아무것도 저장되지 않고 DRAFT 로 남는다.
   */
  async publishDraft(
    id: string,
    input: CreateCampaignRequest,
    actor: AuditActor,
  ): Promise<CampaignResponse> {
    await this.assertDraft(id);
    // CAMPAIGN_UPDATE 로그를 남기지 않는 내부 경로 — 발행은 DRAFT_PUBLISH 1행이다.
    await this.applyCampaignUpdate(id, input);
    const row = await this.prisma.campaign.update({
      where: { id },
      data: { publishState: "PUBLISHED" },
      include: RECRUITS_INCLUDE,
    });
    await this.audit.record({
      action: "CAMPAIGN_DRAFT_PUBLISH",
      actor,
      campaignId: id,
      metadata: { title: row.title, category: row.category },
    });
    return this.withResolved(
      await this.toResponseResolved(row, EMPTY_COUNTS),
    );
  }

  private async assertDraft(id: string): Promise<void> {
    const existing = await this.prisma.campaign.findUnique({
      where: { id },
      select: { publishState: true },
    });
    if (!existing) throw new NotFoundException("Campaign not found");
    if (existing.publishState !== "DRAFT") {
      throw new BadRequestException("이미 발행된 캠페인입니다");
    }
  }

  /**
   * 끌어올리기 — bumpedAt 만 갱신해 인플루언서 목록에서 같은 상태 그룹 내
   * 최상단으로 올린다. updatedAt(일반 수정)과 분리된 별도 기준값이다.
   */
  async bump(id: string, actor: AuditActor): Promise<CampaignResponse> {
    const existing = await this.prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Campaign not found");
    if (existing.publishState === "DRAFT") {
      throw new BadRequestException("임시저장 캠페인은 끌어올릴 수 없습니다");
    }
    const row = await this.prisma.campaign.update({
      where: { id },
      data: { bumpedAt: new Date() },
      include: RECRUITS_INCLUDE,
    });
    await this.audit.record({
      action: "CAMPAIGN_BUMP",
      actor,
      campaignId: id,
    });
    return this.withResolved(
      await this.toResponseResolved(row, await this.countsFor(id)),
    );
  }

  async close(id: string, actor: AuditActor): Promise<CampaignResponse> {
    const existing = await this.prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("Campaign not found");
    if (existing.publishState === "DRAFT") {
      throw new BadRequestException("임시저장 캠페인은 종료할 수 없습니다");
    }
    if (existing.closedAt) {
      throw new ConflictException("Campaign already closed");
    }
    const row = await this.prisma.campaign.update({
      where: { id },
      data: { closedAt: new Date() },
      include: RECRUITS_INCLUDE,
    });
    await this.audit.record({
      action: "CAMPAIGN_CLOSE",
      actor,
      campaignId: id,
    });
    return this.withResolved(
      await this.toResponseResolved(row, await this.countsFor(id)),
    );
  }

  /**
   * 비공개 전환 — 모집이 종결된 캠페인(모집 완료·모집 종료)만 가능하다.
   * 인플루언서 조회에서만 사라지고 어드민·정산에는 그대로 남는다.
   */
  async hide(id: string, actor: AuditActor): Promise<CampaignResponse> {
    const current = await this.findById(id);
    if (current.hiddenAt !== null) {
      throw new ConflictException("이미 비공개 캠페인입니다");
    }
    if (!canHideCampaignStatus(current.status)) {
      throw new BadRequestException(
        "모집이 종결된 캠페인만 비공개로 전환할 수 있습니다",
      );
    }
    const response = await this.setHiddenAt(id, new Date());
    await this.audit.record({
      action: "CAMPAIGN_HIDE",
      actor,
      campaignId: id,
    });
    return response;
  }

  async unhide(id: string, actor: AuditActor): Promise<CampaignResponse> {
    const current = await this.findById(id);
    if (current.hiddenAt === null) {
      throw new ConflictException("이미 공개 캠페인입니다");
    }
    const response = await this.setHiddenAt(id, null);
    await this.audit.record({
      action: "CAMPAIGN_UNHIDE",
      actor,
      campaignId: id,
    });
    return response;
  }

  private async setHiddenAt(
    id: string,
    hiddenAt: Date | null,
  ): Promise<CampaignResponse> {
    const row = await this.prisma.campaign.update({
      where: { id },
      data: { hiddenAt },
      include: RECRUITS_INCLUDE,
    });
    return this.withResolved(
      await this.toResponseResolved(row, await this.countsFor(id)),
    );
  }

  /**
   * 선택한 캠페인의 담당자를 통째로 교체한다 — 추가가 아니라 덮어쓰기다.
   * 삭제된 캠페인은 먼저 걸러내 실제로 갱신되는 캠페인에만 감사 로그를
   * 남긴다 — 건드리지 않은 캠페인에 허위 CAMPAIGN_MANAGERS_ASSIGN 기록이
   * 생기면 안 되기 때문이다.
   */
  async assignManagers(
    input: BulkAssignCampaignManagersRequest,
    actor: AuditActor,
  ): Promise<BulkAssignCampaignManagersResponse> {
    await this.assertManagersExist(input.managerIds);
    const targetCampaigns = await this.prisma.campaign.findMany({
      where: { id: { in: input.campaignIds }, deletedAt: null },
      select: { id: true },
    });
    if (targetCampaigns.length === 0) return { updatedCount: 0 };
    const targetCampaignIds = targetCampaigns.map((campaign) => campaign.id);
    const result = await this.prisma.campaign.updateMany({
      where: { id: { in: targetCampaignIds }, deletedAt: null },
      data: { managerIds: input.managerIds },
    });
    await this.audit.recordMany(
      targetCampaignIds.map((campaignId) => ({
        action: "CAMPAIGN_MANAGERS_ASSIGN",
        actor,
        campaignId,
        metadata: { managerCount: input.managerIds.length },
      })),
    );
    return { updatedCount: result.count };
  }

  /**
   * 캠페인 삭제. 임시저장은 이력이 없으므로 물리 삭제하고, 발행된 캠페인은
   * 응모·정산 이력을 보존해야 하므로 종료 처리와 함께 논리 삭제한다.
   */
  async remove(id: string, actor: AuditActor): Promise<void> {
    const existing = await this.prisma.campaign.findFirst({
      where: { id, deletedAt: null },
      select: { publishState: true, closedAt: true },
    });
    if (!existing) throw new NotFoundException("Campaign not found");
    if (existing.publishState === "DRAFT") {
      await this.prisma.campaign.delete({ where: { id } });
      // 임시저장은 물리 삭제라 row 가 사라진다 — 로그가 유일한 흔적이다.
      await this.audit.record({
        action: "CAMPAIGN_DELETE",
        actor,
        campaignId: id,
        metadata: { publishState: "DRAFT", hardDeleted: true },
      });
      return;
    }
    const now = new Date();
    await this.prisma.campaign.update({
      where: { id },
      data: { deletedAt: now, closedAt: existing.closedAt ?? now },
    });
    await this.audit.record({
      action: "CAMPAIGN_DELETE",
      actor,
      campaignId: id,
      metadata: { publishState: "PUBLISHED", hardDeleted: false },
    });
  }
}
