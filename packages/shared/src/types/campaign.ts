import { z } from "zod";
import {
  CampaignSubTypeSchema,
  EnabledSnsTypeSchema,
  type CampaignSubType,
} from "./influencer.js";
import {
  AUDIENCE_INPUT_SHAPE,
  AUDIENCE_PATCH_SHAPE,
  CampaignAudienceModeSchema,
  audienceExclusionConflicts,
} from "./campaignAudience.js";

export { CampaignSubTypeSchema };
export type { CampaignSubType };

/**
 * 인사이트(앙케이트 포함) 제출 유예 일수의 기본값 — 제출물 검토 완료 + N일.
 * DB(Campaign.insightPeriodDays)·폼 기본값·단계 계산이 같은 값을 쓰도록 여기 하나만 둔다.
 */
export const DEFAULT_INSIGHT_PERIOD_DAYS = 7;

export const CampaignCategorySchema = z.enum([
  "SNS",
  "FAKE_PURCHASE",
  "SIMPLE_REVIEW",
  "SURVEY",
]);
export type CampaignCategory = z.infer<typeof CampaignCategorySchema>;

/**
 * 보수 체계.
 * - UNIFIED: 참여 서브타입 수와 무관하게 Campaign.rewardJpy 고정 지급.
 * - PER_SUBTYPE: 참여한 서브타입별 CampaignRecruit.rewardJpy 합산 지급.
 */
export const RewardTypeSchema = z.enum(["UNIFIED", "PER_SUBTYPE"]);
export type RewardType = z.infer<typeof RewardTypeSchema>;

/**
 * 캠페인 발행 상태.
 * - DRAFT: 어드민 임시저장. 인플루언서에게 노출되지 않고 어드민 캠페인 관리 화면에서만 보인다.
 * - PUBLISHED: 정상 캠페인.
 */
export const CampaignPublishStateSchema = z.enum(["DRAFT", "PUBLISHED"]);
export type CampaignPublishState = z.infer<typeof CampaignPublishStateSchema>;


const SNS_SUB_TYPE_VALUES = ["INSTAGRAM", "TIKTOK", "X", "YOUTUBE"] as const;
const FAKE_PURCHASE_SUB_TYPE_VALUES = ["QOO10"] as const;
const SIMPLE_REVIEW_SUB_TYPE_VALUES = ["LIPS", "ATCOSME"] as const;
/** 앙케이트 캠페인은 채널 개념이 없다 — 모집 1행을 담기 위한 전용 축. */
const SURVEY_SUB_TYPE_VALUES = ["SURVEY"] as const;

const DateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD 형식이어야 합니다");

/** 어드민 폼의 JST 로컬 날짜·시각. `<input type="datetime-local">` 값 형식. */
const JstDateTime = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/,
    "YYYY-MM-DD HH:mm 형식이어야 합니다",
  );

export const InstagramPostTypeSchema = z.enum(["FEED", "REELS"]);
export type InstagramPostType = z.infer<typeof InstagramPostTypeSchema>;

/**
 * 옵션 선택형 서브타입 — 응모 시 인플루언서가 옵션(FEED/REELS 등) 1개를 골라야
 * 하는 서브타입. QOO10 의 subTypeOptions(LIPS/ATCOSME)는 캠페인이 강제하는 요구
 * 채널이라 선택 대상이 아니므로 포함하지 않는다.
 */
export const OPTION_SELECTABLE_SUB_TYPES: readonly CampaignSubType[] = [
  "INSTAGRAM",
];

/**
 * 제품 옵션 그룹 — 응모 시 인플루언서가 그룹마다 값을 고른다. (호수/사이즈/방문일시 등)
 * multiple 이면 복수 선택, 아니면 1개. 어느 쪽이든 최소 1개는 골라야 한다.
 * 게시물 타입(subTypeOptions)과는 다른 축이며 서브타입과 무관하게 캠페인 단위로 적용된다.
 */
export const CampaignProductOptionSchema = z.object({
  name: z.string().trim().min(1, "옵션명을 입력해주세요").max(30),
  values: z
    .array(z.string().trim().min(1).max(50))
    .min(1, "옵션값을 1개 이상 입력해주세요")
    .max(30, "옵션값은 30개까지 입력할 수 있습니다"),
  /** true 면 응모 시 값을 여러 개 고를 수 있다. 미지정(구 데이터)은 단일 선택. */
  multiple: z.boolean().default(false),
});
export type CampaignProductOption = z.infer<typeof CampaignProductOptionSchema>;

function refineProductOptions(
  productOptions: CampaignProductOption[],
  ctx: z.RefinementCtx,
): void {
  const names = productOptions.map((group) => group.name);
  if (new Set(names).size !== names.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "옵션명이 중복되었습니다",
    });
  }
  productOptions.forEach((group, index) => {
    if (new Set(group.values).size !== group.values.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [index, "values"],
        message: "옵션값이 중복되었습니다",
      });
    }
  });
}

/** 입력용 — 중복 검증까지 건다. */
export const CampaignProductOptionsInputSchema = z
  .array(CampaignProductOptionSchema)
  .max(10, "옵션은 10개까지 추가할 수 있습니다")
  .superRefine(refineProductOptions);

/**
 * 응답 파싱용 — 임시저장 왕복(빈 옵션명/값)을 허용하려고 느슨하다.
 * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
 */
export const CampaignProductOptionsResponseSchema = z
  .array(
    z.object({
      name: z.string(),
      values: z.array(z.string()),
      multiple: z.boolean().default(false),
    }),
  )
  .default([]);

/**
 * recruit 옵션 세부 설정 — 옵션 행 집합은 subTypeOptions 전체와 1:1 이어야 하고,
 * recruitCount(정원 분리)·rewardJpy(보수 분리)는 속성별 all-or-nothing.
 * 보수 분리 시 부모 recruit.rewardJpy 는 null 강제.
 */
export const CampaignRecruitOptionConfigSchema = z.object({
  option: z.string().min(1),
  recruitCount: z.number().int().positive().nullable().default(null),
  rewardJpy: z.number().int().nonnegative().nullable().default(null),
});
export type CampaignRecruitOptionConfig = z.infer<
  typeof CampaignRecruitOptionConfigSchema
>;

const INSTAGRAM_SUB_TYPE_OPTION_VALUES = ["FEED", "REELS"] as const;
const QOO10_SUB_TYPE_OPTION_VALUES = ["LIPS", "ATCOSME"] as const;

const INSTAGRAM_SUB_TYPE_OPTION_SET = new Set<string>(
  INSTAGRAM_SUB_TYPE_OPTION_VALUES,
);
const QOO10_SUB_TYPE_OPTION_SET = new Set<string>(
  QOO10_SUB_TYPE_OPTION_VALUES,
);

/**
 * INSTAGRAM 모집은 어떤 포스트 타입(FEED/REELS)을 받을지 1개 이상 지정해야 한다.
 * QOO10 모집은 리뷰 채널(LIPS/ATCOSME)을 0-2개 지정한다.
 * 그 외 서브타입은 빈 배열로 응답·저장한다.
 * 가구매(QOO10) 모집은 `productPriceJpy`/`productUrl` 을 필수로 세팅한다.
 */
export const CampaignRecruitSchema = z.object({
  subType: CampaignSubTypeSchema,
  minFollowers: z.number().int().nonnegative("0 이상의 정수"),
  recruitCount: z.number().int().positive("1 이상"),
  /** 개별 보수(PER_SUBTYPE) 캠페인용: 이 서브타입 참여 보수(JPY). UNIFIED 캠페인은 null. */
  rewardJpy: z.number().int().nonnegative().nullable().default(null),
  subTypeOptions: z.array(z.string()).default([]),
  /** false 면 인플루언서가 인사이트를 제출하지 않아도 정산이 진행될 수 있다. */
  insightRequired: z.boolean().default(true),
  /** true 면 인플루언서 응모 시 이 서브타입이 자동 선택되며 해제 불가. */
  isRequired: z.boolean().default(false),
  /** 가구매 캠페인용: 상품 가격(JPY). SNS 캠페인은 null. */
  productPriceJpy: z.number().int().positive().nullable().default(null),
  /** 가구매 캠페인용: 상품 URL. SNS 캠페인은 null. */
  productUrl: z.string().url().nullable().default(null),
  /** 옵션별 정원·보수 세부 설정. 빈 배열이면 완전 통합 모드. */
  options: z.array(CampaignRecruitOptionConfigSchema).default([]),
});
export type CampaignRecruit = z.infer<typeof CampaignRecruitSchema>;

const CampaignRecruitInputSchema = z
  .object({
    subType: CampaignSubTypeSchema,
    minFollowers: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .nonnegative("0 이상의 정수"),
    recruitCount: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .positive("1 이상"),
    rewardJpy: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .nonnegative("0 이상의 정수")
      .nullable()
      .default(null),
    subTypeOptions: z.array(z.string()).default([]),
    insightRequired: z.boolean().default(true),
    isRequired: z.boolean().default(false),
    productPriceJpy: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .positive("1 이상")
      .nullable()
      .default(null),
    productUrl: z.string().url("URL 형식이어야 합니다").nullable().default(null),
    options: z
      .array(
        z.object({
          option: z.string().min(1),
          recruitCount: z
            .number({ invalid_type_error: "숫자를 입력해주세요" })
            .int("정수만 입력")
            .positive("1 이상")
            .nullable()
            .default(null),
          rewardJpy: z
            .number({ invalid_type_error: "숫자를 입력해주세요" })
            .int("정수만 입력")
            .nonnegative("0 이상의 정수")
            .nullable()
            .default(null),
        }),
      )
      .default([]),
  })
  .superRefine((recruit, ctx) => {
    const unique = new Set(recruit.subTypeOptions);
    if (unique.size !== recruit.subTypeOptions.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["subTypeOptions"],
        message: "옵션이 중복되었습니다",
      });
    }
  });

const CampaignRecruitInputArray = z
  .array(CampaignRecruitInputSchema)
  .min(1, "1개 이상의 모집을 지정해야 합니다")
  .refine(
    (arr) => new Set(arr.map((r) => r.subType)).size === arr.length,
    "서브타입이 중복되었습니다",
  );

const SNS_SUB_TYPE_SET = new Set<CampaignSubType>(SNS_SUB_TYPE_VALUES);
const FAKE_PURCHASE_SUB_TYPE_SET = new Set<CampaignSubType>(
  FAKE_PURCHASE_SUB_TYPE_VALUES,
);
const SIMPLE_REVIEW_SUB_TYPE_SET = new Set<CampaignSubType>(
  SIMPLE_REVIEW_SUB_TYPE_VALUES,
);
const SURVEY_SUB_TYPE_SET = new Set<CampaignSubType>(SURVEY_SUB_TYPE_VALUES);
const ENABLED_SNS_SUB_TYPE_SET = new Set<CampaignSubType>(
  EnabledSnsTypeSchema.options,
);

/**
 * recruit 가 옵션별 정원 분리를 사용하는지 (모든 옵션 행에 recruitCount 존재).
 * 분리 중이면 서브타입 정원과 별개로 옵션마다 마감을 따로 판정해야 한다.
 */
export function usesOptionCountSplit(recruit: {
  options: { recruitCount: number | null }[];
}): boolean {
  return (
    recruit.options.length > 0 &&
    recruit.options.every((option) => option.recruitCount !== null)
  );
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

/** 보수 범위 계산이 필요로 하는 recruit 최소 형태 — 어드민·인플루언서 응답 모두 만족한다. */
export type RewardRangeRecruit = {
  rewardJpy: number | null;
  isRequired: boolean;
  options: { rewardJpy: number | null }[];
};

/** 보수 범위 계산이 필요로 하는 캠페인 최소 형태. */
export type RewardRangeCampaign = {
  rewardType: RewardType;
  rewardJpy: number;
  recruits: RewardRangeRecruit[];
};

/**
 * 서브타입 1개의 보수 기여 구간.
 * 옵션별 보수 분리 recruit(모든 옵션에 rewardJpy 존재)은 응모가 옵션 1개를 고르므로
 * [옵션 최소, 옵션 최대], 아니면 고정 recruit.rewardJpy.
 */
function recruitRewardBounds(recruit: RewardRangeRecruit): {
  min: number;
  max: number;
} {
  if (usesOptionRewardSplit(recruit)) {
    const optionRewards = recruit.options.map((option) => option.rewardJpy ?? 0);
    return {
      min: Math.min(...optionRewards),
      max: Math.max(...optionRewards),
    };
  }
  const fixed = recruit.rewardJpy ?? 0;
  return { min: fixed, max: fixed };
}

/**
 * 캠페인의 보수 범위.
 * - UNIFIED: min = max = 캠페인 고정 보수(Campaign.rewardJpy).
 * - PER_SUBTYPE: Campaign.rewardJpy 는 0 이고 실제 보수가 recruit/옵션에 있으므로
 *   최대 = 전 서브타입 기여 최대 합,
 *   최소 = 필수 응모 서브타입이 있으면 그 기여 최소 합, 없으면 가장 저렴한 기여.
 */
export function rewardRangeJpy(campaign: RewardRangeCampaign): {
  min: number;
  max: number;
} {
  if (
    campaign.rewardType !== "PER_SUBTYPE" ||
    campaign.recruits.length === 0
  ) {
    return { min: campaign.rewardJpy, max: campaign.rewardJpy };
  }
  const bounds = campaign.recruits.map(recruitRewardBounds);
  const max = bounds.reduce((sum, bound) => sum + bound.max, 0);
  const requiredBounds = campaign.recruits
    .filter((recruit) => recruit.isRequired)
    .map(recruitRewardBounds);
  const min =
    requiredBounds.length > 0
      ? requiredBounds.reduce((sum, bound) => sum + bound.min, 0)
      : Math.min(...bounds.map((bound) => bound.min));
  return { min, max };
}

/** 보수 표시 문자열 — 개별보수 범위면 "¥1,000〜¥4,000" 형태. */
export function formatRewardRange(campaign: RewardRangeCampaign): string {
  const formatYen = (value: number) => `¥${value.toLocaleString("ja-JP")}`;
  const { min, max } = rewardRangeJpy(campaign);
  return min === max ? formatYen(min) : `${formatYen(min)}〜${formatYen(max)}`;
}

function refineRecruitsByRewardType(
  rewardType: z.infer<typeof RewardTypeSchema>,
  recruits: z.infer<typeof CampaignRecruitInputSchema>[],
  ctx: z.RefinementCtx,
): void {
  recruits.forEach((recruit, index) => {
    const optionRewardSplit = usesOptionRewardSplit(recruit);
    if (rewardType === "PER_SUBTYPE") {
      if (recruit.rewardJpy === null && !optionRewardSplit) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "rewardJpy"],
          message: "서브타입별 보수 금액을 입력하세요",
        });
      }
      // 보수 분리 시 부모 보수는 비워야 한다 — 응모는 옵션 1개만 고르므로
      // 서브타입 보수에 어떤 대표값을 남겨도 거짓이 된다.
      if (recruit.rewardJpy !== null && optionRewardSplit) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "rewardJpy"],
          message: "옵션별 보수 사용 시 서브타입 보수는 비워야 합니다",
        });
      }
    } else if (recruit.rewardJpy !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recruits", index, "rewardJpy"],
        message: "통합 보수 캠페인에서는 서브타입별 보수를 지정할 수 없습니다",
      });
    }
  });
}

/** 옵션별 정원·보수 설정 검증 — 속성별 all-or-nothing, subTypeOptions 와 1:1. */
function refineRecruitOptionConfigs(
  rewardType: z.infer<typeof RewardTypeSchema>,
  recruits: z.infer<typeof CampaignRecruitInputSchema>[],
  ctx: z.RefinementCtx,
): void {
  recruits.forEach((recruit, index) => {
    if (recruit.options.length === 0) return;
    const path = ["recruits", index, "options"];
    if (!OPTION_SELECTABLE_SUB_TYPES.includes(recruit.subType)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: "이 서브타입에서는 옵션별 설정을 사용할 수 없습니다",
      });
      return;
    }
    const names = recruit.options.map((option) => option.option);
    const nameSet = new Set(names);
    const allowedSet = new Set(recruit.subTypeOptions);
    const sameAsAllowed =
      nameSet.size === names.length &&
      nameSet.size === allowedSet.size &&
      names.every((name) => allowedSet.has(name));
    if (!sameAsAllowed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: "옵션별 설정은 모집하는 모든 옵션과 정확히 일치해야 합니다",
      });
      return;
    }
    const withCount = recruit.options.filter(
      (option) => option.recruitCount !== null,
    );
    if (withCount.length !== 0 && withCount.length !== recruit.options.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: "옵션별 정원은 전부 입력하거나 전부 비워야 합니다",
      });
    }
    const withReward = recruit.options.filter(
      (option) => option.rewardJpy !== null,
    );
    if (
      withReward.length !== 0 &&
      withReward.length !== recruit.options.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: "옵션별 보수는 전부 입력하거나 전부 비워야 합니다",
      });
    }
    if (withReward.length > 0 && rewardType !== "PER_SUBTYPE") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: "통합 보수 캠페인에서는 옵션별 보수를 지정할 수 없습니다",
      });
    }
    if (withCount.length === 0 && withReward.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: "옵션별 정원 또는 보수를 입력하세요",
      });
    }
  });
}

function refineRecruitsByCategory(
  category: CampaignCategory,
  recruits: z.infer<typeof CampaignRecruitInputSchema>[],
  ctx: z.RefinementCtx,
): void {
  recruits.forEach((recruit, index) => {
    if (category === "SNS") {
      if (!SNS_SUB_TYPE_SET.has(recruit.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subType"],
          message: "SNS 캠페인에서 사용할 수 없는 서브타입입니다",
        });
        return;
      }
      if (!ENABLED_SNS_SUB_TYPE_SET.has(recruit.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subType"],
          message: "현재 활성화되지 않은 SNS 서브타입입니다",
        });
      }
      if (recruit.productPriceJpy !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productPriceJpy"],
          message: "SNS 캠페인에서는 상품 가격을 지정할 수 없습니다",
        });
      }
      if (recruit.productUrl !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productUrl"],
          message: "SNS 캠페인에서는 상품 URL을 지정할 수 없습니다",
        });
      }
      if (recruit.subType === "INSTAGRAM") {
        const invalid = recruit.subTypeOptions.filter(
          (option) => !INSTAGRAM_SUB_TYPE_OPTION_SET.has(option),
        );
        if (invalid.length > 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["recruits", index, "subTypeOptions"],
            message: "INSTAGRAM 옵션은 FEED/REELS 만 허용됩니다",
          });
        }
        if (recruit.subTypeOptions.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["recruits", index, "subTypeOptions"],
            message: "FEED 또는 REELS 중 1개 이상을 선택하세요",
          });
        }
      } else {
        if (recruit.subTypeOptions.length > 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["recruits", index, "subTypeOptions"],
            message: "이 서브타입에서는 옵션을 지정할 수 없습니다",
          });
        }
      }
    } else if (category === "FAKE_PURCHASE") {
      if (!FAKE_PURCHASE_SUB_TYPE_SET.has(recruit.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subType"],
          message: "가구매 캠페인에서 사용할 수 없는 서브타입입니다",
        });
        return;
      }
      if (recruit.isRequired) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "isRequired"],
          message: "가구매 캠페인에서는 필수 여부를 지정할 수 없습니다",
        });
      }
      if (recruit.subType === "QOO10") {
        const invalid = recruit.subTypeOptions.filter(
          (option) => !QOO10_SUB_TYPE_OPTION_SET.has(option),
        );
        if (invalid.length > 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["recruits", index, "subTypeOptions"],
            message: "QOO10 리뷰 채널은 LIPS/ATCOSME 만 허용됩니다",
          });
        }
      }
      if (recruit.productPriceJpy === null || recruit.productPriceJpy <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productPriceJpy"],
          message: "상품 가격은 1 이상의 정수를 입력하세요",
        });
      }
      if (recruit.productUrl === null || recruit.productUrl.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productUrl"],
          message: "상품 URL을 입력하세요",
        });
      } else if (!/^https:\/\//i.test(recruit.productUrl)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productUrl"],
          message: "https URL 을 입력하세요",
        });
      }
    } else if (category === "SURVEY") {
      if (!SURVEY_SUB_TYPE_SET.has(recruit.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subType"],
          message: "앙케이트 캠페인에서 사용할 수 없는 서브타입입니다",
        });
        return;
      }
      // 앙케이트는 채널 선택이 없으므로 모집 1행이 곧 필수 응모다.
      if (!recruit.isRequired) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "isRequired"],
          message: "앙케이트 캠페인의 모집은 필수 응모여야 합니다",
        });
      }
      if (recruit.subTypeOptions.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subTypeOptions"],
          message: "앙케이트 캠페인에서는 옵션을 지정할 수 없습니다",
        });
      }
      if (recruit.productPriceJpy !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productPriceJpy"],
          message: "앙케이트 캠페인에서는 상품 가격을 지정할 수 없습니다",
        });
      }
      if (recruit.productUrl !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productUrl"],
          message: "앙케이트 캠페인에서는 상품 URL을 지정할 수 없습니다",
        });
      }
    } else {
      // SIMPLE_REVIEW
      if (!SIMPLE_REVIEW_SUB_TYPE_SET.has(recruit.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subType"],
          message: "단순 리뷰 캠페인에서 사용할 수 없는 서브타입입니다",
        });
        return;
      }
      // 단순 리뷰는 서브타입 선택 자체가 필수 응모다.
      if (!recruit.isRequired) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "isRequired"],
          message: "단순 리뷰는 선택한 서브타입이 모두 필수 응모입니다",
        });
      }
      if (recruit.subTypeOptions.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "subTypeOptions"],
          message: "단순 리뷰에서는 옵션을 지정할 수 없습니다",
        });
      }
      if (recruit.productPriceJpy !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productPriceJpy"],
          message: "단순 리뷰 캠페인에서는 상품 가격을 지정할 수 없습니다",
        });
      }
      if (recruit.productUrl !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recruits", index, "productUrl"],
          message: "단순 리뷰 캠페인에서는 상품 URL을 지정할 수 없습니다",
        });
      }
    }
  });

  // 앙케이트는 모집 축이 하나뿐이라 행도 하나여야 한다.
  if (category === "SURVEY" && recruits.length > 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["recruits"],
      message: "앙케이트 캠페인의 모집은 1개입니다",
    });
  }

  // 단순 리뷰는 캠페인 단위 모집 인원 하나 — 전 서브타입 recruitCount 가 동일해야 한다.
  if (category === "SIMPLE_REVIEW" && recruits.length > 1) {
    const distinctCounts = new Set(recruits.map((recruit) => recruit.recruitCount));
    if (distinctCounts.size > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recruits"],
        message: "단순 리뷰는 모든 서브타입의 모집 인원이 같아야 합니다",
      });
    }
  }
}

/**
 * 필수 서브타입은 모든 응모자가 참여하므로 정원(모집 인원)이 서로 같아야 한다.
 * (인플웹 모집 인원·모집 완료 판정이 필수 정원을 헤드카운트로 쓰기 때문.)
 */
function refineRequiredRecruitCounts(
  recruits: z.infer<typeof CampaignRecruitInputSchema>[],
  ctx: z.RefinementCtx,
): void {
  const required = recruits
    .map((recruit, index) => ({ recruit, index }))
    .filter((entry) => entry.recruit.isRequired);
  if (required.length < 2) return;
  const counts = new Set(required.map((entry) => entry.recruit.recruitCount));
  if (counts.size <= 1) return;
  for (const entry of required) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["recruits", entry.index, "recruitCount"],
      message: "필수 서브타입의 모집 인원은 모두 같아야 합니다",
    });
  }
}

export const CampaignFormSchema = z
  .object({
    category: CampaignCategorySchema.default("SNS"),
    title: z.string().min(1, "필수 입력").max(100),
    /** 어드민 전용 관리 태그(차수 등). 인플루언서 화면에는 노출하지 않는다. */
    tags: z
      .array(z.string().min(1).max(20, "태그는 20자 이하로 입력해주세요"))
      .max(10, "태그는 10개까지 입력할 수 있습니다")
      .default([]),
    rewardType: RewardTypeSchema.default("UNIFIED"),
    rewardJpy: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .nonnegative("0 이상의 정수"),
    recruitStartDate: DateOnly,
    recruitEndDate: DateOnly,
    postingPeriodDays: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .min(1, "1 이상의 일수여야 합니다")
      .max(365, "365 이하의 일수여야 합니다"),
    /** SNS 전용. 제출물 검토 완료 + N일에 인사이트·앙케이트 제출 단계로 넘어간다. */
    insightPeriodDays: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .min(0, "0 이상의 일수여야 합니다")
      .max(365, "365 이하의 일수여야 합니다")
      .default(DEFAULT_INSIGHT_PERIOD_DAYS),
    publishStartDateTime: JstDateTime.nullable().default(null),
    publishEndDateTime: JstDateTime.nullable().default(null),
    /** 가구매 전용 주문 마감 기한(승인일 + N일). null 이면 마감 없음. */
    orderPeriodDays: z
      .number({ invalid_type_error: "숫자를 입력해주세요" })
      .int("정수만 입력")
      .min(1, "1 이상의 일수여야 합니다")
      .max(365, "365 이하의 일수여야 합니다")
      .nullable()
      .optional(),
    /** 투고 제출 시 동영상 파일 첨부란을 노출할지. */
    videoSubmissionEnabled: z.boolean().default(false),
    /** 투고 제출 시 META 파트너십 광고코드 입력란을 노출할지. */
    metaAdCodeEnabled: z.boolean().default(false),
    recruits: CampaignRecruitInputArray,
    /** 응모 시 선택받을 제품 옵션 그룹. 빈 배열이면 옵션 미사용. */
    productOptions: CampaignProductOptionsInputSchema.default([]),
    // HTML 본문 (tiptap) 을 저장하므로 길이 제한을 크게 둠.
    productSummary: z.string().max(50000),
    productDetailUrls: z
      .array(z.string().url("URL 형식이어야 합니다"))
      .min(1, "상품 상세 URL을 1개 이상 입력해주세요")
      .max(10),
    guideline: z.string().max(50000),
    referenceMediaUrls: z.array(z.string().url()).max(10),
    cautions: z.string().max(50000),
    thumbnailUrl: z.string().min(1).nullable().optional(),
    /** 이 캠페인 응모를 막을 기존 캠페인 id 목록. */
    excludedCampaignIds: z.array(z.string()).max(50).optional().default([]),
    audienceMode: CampaignAudienceModeSchema.default("PUBLIC"),
    /** 연결된 앙케이트(builder_surveys.id). FK 가 아니다(1차 §7 격리 규칙). null 이면 미연결. */
    surveyId: z.string().nullable().default(null),
    /** 이 캠페인의 운영 담당 어드민 id 목록. */
    managerIds: z.array(z.string()).max(20).default([]),
    ...AUDIENCE_INPUT_SHAPE,
  })
  .refine((d) => d.recruitStartDate <= d.recruitEndDate, {
    path: ["recruitEndDate"],
    message: "종료일은 시작일 이후여야 합니다",
  })
  .refine(
    (form) =>
      (form.publishStartDateTime === null) ===
      (form.publishEndDateTime === null),
    {
      path: ["publishEndDateTime"],
      message: "게시 기간은 시작과 종료를 함께 입력해주세요",
    },
  )
  .refine(
    (form) =>
      form.publishStartDateTime === null ||
      form.publishEndDateTime === null ||
      form.publishStartDateTime < form.publishEndDateTime,
    {
      path: ["publishEndDateTime"],
      message: "게시 종료는 시작 이후여야 합니다",
    },
  )
  .superRefine((form, ctx) => {
    if (audienceExclusionConflicts(form).length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["excludedCampaignIds"],
        message:
          "같은 캠페인을 공개 대상과 참여 제외에 동시에 지정할 수 없습니다",
      });
    }
    // 앙케이트 캠페인은 설문이 참여 종료 조건이라 연결이 없으면 성립하지 않는다.
    if (form.category === "SURVEY" && !form.surveyId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["surveyId"],
        message: "앙케이트 캠페인은 앙케이트를 연결해야 합니다",
      });
    }
    refineRecruitsByCategory(form.category, form.recruits, ctx);
    refineRecruitsByRewardType(form.rewardType, form.recruits, ctx);
    refineRecruitOptionConfigs(form.rewardType, form.recruits, ctx);
    refineRequiredRecruitCounts(form.recruits, ctx);
  });
export type CampaignForm = z.infer<typeof CampaignFormSchema>;

export const CreateCampaignRequestSchema = CampaignFormSchema;
export type CreateCampaignRequest = z.infer<typeof CreateCampaignRequestSchema>;

export const UpdateCampaignRequestSchema = z
  .object({
    category: CampaignCategorySchema.optional(),
    title: z.string().min(1).max(100).optional(),
    tags: z.array(z.string().min(1).max(20)).max(10).optional(),
    rewardType: RewardTypeSchema.optional(),
    rewardJpy: z.number().int().nonnegative().optional(),
    recruitStartDate: DateOnly.optional(),
    recruitEndDate: DateOnly.optional(),
    postingPeriodDays: z.number().int().min(1).max(365).optional(),
    insightPeriodDays: z.number().int().min(0).max(365).optional(),
    publishStartDateTime: JstDateTime.nullable().optional(),
    publishEndDateTime: JstDateTime.nullable().optional(),
    orderPeriodDays: z.number().int().min(1).max(365).nullable().optional(),
    videoSubmissionEnabled: z.boolean().optional(),
    metaAdCodeEnabled: z.boolean().optional(),
    recruits: CampaignRecruitInputArray.optional(),
    productOptions: CampaignProductOptionsInputSchema.optional(),
    productSummary: z.string().max(50000).optional(),
    productDetailUrls: z
      .array(z.string().url("URL 형식이어야 합니다"))
      .min(1, "상품 상세 URL을 1개 이상 입력해주세요")
      .max(10)
      .optional(),
    guideline: z.string().max(50000).optional(),
    referenceMediaUrls: z.array(z.string().url()).max(10).optional(),
    cautions: z.string().max(50000).optional(),
    thumbnailUrl: z.string().min(1).nullable().optional(),
    excludedCampaignIds: z.array(z.string()).max(50).optional(),
    audienceMode: CampaignAudienceModeSchema.optional(),
    /** 연결된 앙케이트(builder_surveys.id). 미포함이면 기존 연결을 건드리지 않는다. */
    surveyId: z.string().nullable().optional(),
    managerIds: z.array(z.string()).max(20).optional(),
    ...AUDIENCE_PATCH_SHAPE,
  })
  .refine(
    (d) =>
      d.recruitStartDate === undefined ||
      d.recruitEndDate === undefined ||
      d.recruitStartDate <= d.recruitEndDate,
    { path: ["recruitEndDate"], message: "종료일은 시작일 이후여야 합니다" },
  )
  .refine(
    (d) =>
      (d.publishStartDateTime === undefined &&
        d.publishEndDateTime === undefined) ||
      (d.publishStartDateTime !== undefined &&
        d.publishEndDateTime !== undefined &&
        (d.publishStartDateTime === null) === (d.publishEndDateTime === null)),
    {
      path: ["publishEndDateTime"],
      message: "게시 기간은 시작과 종료를 함께 입력해주세요",
    },
  )
  .refine(
    (d) =>
      d.publishStartDateTime === undefined ||
      d.publishEndDateTime === undefined ||
      d.publishStartDateTime === null ||
      d.publishEndDateTime === null ||
      d.publishStartDateTime < d.publishEndDateTime,
    {
      path: ["publishEndDateTime"],
      message: "게시 종료는 시작 이후여야 합니다",
    },
  );
export type UpdateCampaignRequest = z.infer<typeof UpdateCampaignRequestSchema>;

/**
 * 임시저장(DRAFT) 요청의 모집 입력 — 작성 중이라 정원·보수·옵션이 비어 있을 수 있다.
 * 발행 시 CampaignRecruitInputSchema 로 다시 엄격 검증한다.
 */
const CampaignRecruitDraftSchema = z.object({
  subType: CampaignSubTypeSchema,
  minFollowers: z.number().int().nonnegative().nullable().optional(),
  recruitCount: z.number().int().nonnegative().nullable().optional(),
  rewardJpy: z.number().int().nonnegative().nullable().optional(),
  subTypeOptions: z.array(z.string()).max(10).optional(),
  insightRequired: z.boolean().optional(),
  isRequired: z.boolean().optional(),
  productPriceJpy: z.number().int().nonnegative().nullable().optional(),
  productUrl: z.string().max(2000).nullable().optional(),
  options: z
    .array(
      z.object({
        option: z.string().min(1),
        recruitCount: z.number().int().nonnegative().nullable().optional(),
        rewardJpy: z.number().int().nonnegative().nullable().optional(),
      }),
    )
    .max(10)
    .optional(),
});

/**
 * 임시저장 요청 — 제목만 필수이고 나머지는 미입력·미완성을 허용한다.
 * 날짜는 폼의 빈 문자열, 숫자는 미입력(NaN → JSON null)이 그대로 올 수 있다.
 * URL 은 작성 중인 조각을 보존하려고 형식 검증을 하지 않는다.
 */
export const CampaignDraftRequestSchema = z.object({
  title: z.string().min(1, "제목을 입력해주세요").max(100),
  tags: z.array(z.string().min(1).max(20)).max(10).optional(),
  category: CampaignCategorySchema.optional(),
  rewardType: RewardTypeSchema.optional(),
  rewardJpy: z.number().int().nonnegative().nullable().optional(),
  recruitStartDate: z.union([DateOnly, z.literal("")]).optional(),
  recruitEndDate: z.union([DateOnly, z.literal("")]).optional(),
  publishStartDateTime: z
    .union([JstDateTime, z.literal("")])
    .nullable()
    .optional(),
  publishEndDateTime: z
    .union([JstDateTime, z.literal("")])
    .nullable()
    .optional(),
  // 기간은 미입력(null)만 허용하고 0 은 막는다 — 응답 스키마가 min(1) 이라
  // 0 이 저장되면 그 캠페인 행이 목록 응답 파싱에서 탈락한다.
  postingPeriodDays: z
    .number()
    .int()
    .min(1, "1 이상의 일수여야 합니다")
    .max(365, "365 이하의 일수여야 합니다")
    .nullable()
    .optional(),
  insightPeriodDays: z
    .number()
    .int()
    .min(0, "0 이상의 일수여야 합니다")
    .max(365, "365 이하의 일수여야 합니다")
    .nullable()
    .optional(),
  orderPeriodDays: z
    .number()
    .int()
    .min(1, "1 이상의 일수여야 합니다")
    .max(365, "365 이하의 일수여야 합니다")
    .nullable()
    .optional(),
  videoSubmissionEnabled: z.boolean().optional(),
  metaAdCodeEnabled: z.boolean().optional(),
  recruits: z.array(CampaignRecruitDraftSchema).max(10).optional(),
  // 작성 중에는 옵션명·옵션값이 비어 있을 수 있으므로 길이 제한만 둔다.
  productOptions: z
    .array(
      z.object({
        name: z.string().max(30),
        values: z.array(z.string().max(50)).max(30),
      }),
    )
    .max(10)
    .optional(),
  productSummary: z.string().max(50000).optional(),
  productDetailUrls: z.array(z.string().max(2000)).max(10).optional(),
  guideline: z.string().max(50000).optional(),
  referenceMediaUrls: z.array(z.string().max(2000)).max(10).optional(),
  cautions: z.string().max(50000).optional(),
  thumbnailUrl: z.string().min(1).nullable().optional(),
  excludedCampaignIds: z.array(z.string()).max(50).optional(),
  audienceMode: CampaignAudienceModeSchema.optional(),
  surveyId: z.string().nullable().optional(),
  managerIds: z.array(z.string()).max(20).optional(),
  ...AUDIENCE_PATCH_SHAPE,
});
export type CampaignDraftRequest = z.infer<typeof CampaignDraftRequestSchema>;

/**
 * 캠페인 운영 담당 어드민 — 어드민 전용 필드다.
 * InfluencerCampaignCardSchema / InfluencerCampaignDetailSchema 에는 절대 포함하지 않는다.
 */
export const CampaignManagerSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  /**
   * 퇴사(정지)한 담당자. 담당 이력은 그대로 두고 화면에서 표시만 구분한다.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  inactive: z.boolean().default(false),
});
export type CampaignManager = z.infer<typeof CampaignManagerSchema>;

/**
 * 어드민 캠페인 목록의 파생 상태(서버가 계산). 정렬·뱃지 표기의 단일 소스.
 * - recruit: 모집중, full: 정원 충족(모집 완료), done: 마감·종료, draft: 임시저장,
 *   hidden: 비공개(인플루언서 미노출)
 */
export const CampaignListStatusSchema = z.enum([
  "recruit",
  "full",
  "done",
  "draft",
  "hidden",
]);
export type CampaignListStatus = z.infer<typeof CampaignListStatusSchema>;

/** 어드민 응답용 모집 — 임시저장 왕복을 위해 정원 0과 미완성 상품 URL 을 허용한다. */
const CampaignRecruitResponseSchema = CampaignRecruitSchema.extend({
  recruitCount: z.number().int().nonnegative(),
  productUrl: z.string().nullable().default(null),
});

/**
 * 어드민 응답 파싱용 스키마.
 * 정원·URL 계열 필드는 임시저장(DRAFT) 왕복을 위해 느슨하다.
 * 실제 캠페인의 엄격한 검증은 CreateCampaignRequestSchema 가 담당한다.
 */
export const CampaignResponseSchema = z.object({
  id: z.string(),
  category: CampaignCategorySchema,
  title: z.string(),
  /** 어드민 전용 관리 태그. 인플루언서 응답 스키마에는 절대 추가하지 않는다. */
  tags: z.array(z.string()),
  rewardType: RewardTypeSchema,
  rewardJpy: z.number().int().nonnegative(),
  publishState: CampaignPublishStateSchema,
  status: CampaignListStatusSchema,
  recruits: z.array(CampaignRecruitResponseSchema),
  /** 제품 옵션 그룹. 빈 배열이면 옵션 미사용. */
  productOptions: CampaignProductOptionsResponseSchema,
  recruitStartDate: DateOnly,
  recruitEndDate: DateOnly,
  recruitStartAt: z.string().datetime(),
  recruitEndAt: z.string().datetime(),
  closedAt: z.string().datetime().nullable(),
  /** 비공개 전환 시각. null 이면 인플루언서에게 노출된다. */
  hiddenAt: z.string().datetime().nullable(),
  postingPeriodDays: z.number().int().min(1),
  /**
   * SNS 전용. 제출물 검토 완료 + N일에 인사이트·앙케이트 제출 단계로 넘어간다.
   * default 는 컬럼 추가 이전 배포 갭 대비.
   */
  insightPeriodDays: z.number().int().min(0).default(DEFAULT_INSIGHT_PERIOD_DAYS),
  /** 게시(투고) 기간. JST 로컬 문자열. null 이면 투고 시점 제약 없음. */
  publishStartDateTime: z.string().nullable().default(null),
  publishEndDateTime: z.string().nullable().default(null),
  /** 가구매 전용 주문 마감 기한(승인일 + N일). null 이면 마감 없음. */
  orderPeriodDays: z.number().int().min(1).nullable(),
  /**
   * 투고 제출 시 동영상 파일 첨부란 / META 광고코드 입력란 노출 여부.
   * default 는 컬럼 추가 이전 배포 갭 대비.
   */
  videoSubmissionEnabled: z.boolean().default(false),
  metaAdCodeEnabled: z.boolean().default(false),
  productSummary: z.string(),
  productDetailUrls: z.array(z.string()),
  guideline: z.string(),
  referenceMediaUrls: z.array(z.string()),
  cautions: z.string(),
  thumbnailUrl: z.string().nullable(),
  /** 저장된 썸네일 오브젝트 키(thumbnailUrl 은 열람용 presigned URL). 캠페인 복사에 쓴다. */
  thumbnailObjectKey: z.string().nullable(),
  approvedCount: z.number().int().nonnegative(),
  appliedCount: z.number().int().nonnegative(),
  /** 캠페인 상세를 열람한 인플루언서 수(명). 같은 사람이 여러 번 봐도 1. */
  viewerCount: z.number().int().nonnegative(),
  excludedCampaignIds: z.array(z.string()),
  /**
   * 연결된 앙케이트(builder_surveys.id). null 이면 미연결.
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  surveyId: z.string().nullable().default(null),
  /**
   * surveyId 로 조회한 설문 제목. 설문이 삭제돼도(soft delete) 제목은 그대로 내려준다.
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  surveyTitle: z.string().nullable().default(null),
  /** 공개 범위. default 는 이 필드가 없는 구 API 와의 배포 갭 대비. */
  audienceMode: CampaignAudienceModeSchema.default("PUBLIC"),
  /** 등록된 대상자 수. RESTRICTED 인데 0 이면 아무에게도 보이지 않는다. */
  audienceCount: z.number().int().nonnegative().default(0),
  /** 운영 담당 어드민. default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비. */
  managers: z.array(CampaignManagerSchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CampaignResponse = z.infer<typeof CampaignResponseSchema>;

export const CampaignListResponseSchema = z.object({
  campaigns: z.array(CampaignResponseSchema),
});
export type CampaignListResponse = z.infer<typeof CampaignListResponseSchema>;

/** 여러 캠페인에 담당자를 일괄 지정(해제 포함)하는 요청. managerIds 가 비면 전원 해제다. */
export const BulkAssignCampaignManagersRequestSchema = z.object({
  campaignIds: z.array(z.string()).min(1).max(200),
  managerIds: z.array(z.string()).max(20),
});
export type BulkAssignCampaignManagersRequest = z.infer<
  typeof BulkAssignCampaignManagersRequestSchema
>;

export const BulkAssignCampaignManagersResponseSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
});
export type BulkAssignCampaignManagersResponse = z.infer<
  typeof BulkAssignCampaignManagersResponseSchema
>;

export const InfluencerCampaignCardSchema = z.object({
  id: z.string(),
  category: CampaignCategorySchema,
  title: z.string(),
  productSummary: z.string(),
  thumbnailUrl: z.string().url().nullable(),
  rewardType: RewardTypeSchema,
  rewardJpy: z.number().int().nonnegative(),
  recruits: z.array(CampaignRecruitSchema),
  recruitCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
  recruitStartAt: z.string().datetime(),
  recruitEndAt: z.string().datetime(),
  postingPeriodDays: z.number().int().min(1),
  isNew: z.boolean(),
  isEnded: z.boolean(),
  isUpcoming: z.boolean(),
  /**
   * 모집 완료(신규 승인 불가) — 서버가 서브타입·옵션별 마감 기준으로 계산.
   * 사람 수 vs 헤드카운트 비교는 전부-선택 캠페인에서 조기 완료로 오판하므로
   * 프론트는 이 값만 쓴다. default 는 구 API 배포 갭 대비.
   */
  isFull: z.boolean().default(false),
  /**
   * 대상자 전용(일부 공개) 캠페인인지. 이 카드가 보인다는 것 자체가 대상자라는 뜻이고,
   * "일부 공개" 뱃지로 특별 초대임을 알리는 표기용이다. default 는 배포 갭 대비.
   */
  isRestricted: z.boolean().default(false),
});
export type InfluencerCampaignCard = z.infer<
  typeof InfluencerCampaignCardSchema
>;

export const InfluencerCampaignDetailSchema =
  InfluencerCampaignCardSchema.extend({
    productDetailUrls: z.array(z.string().url()),
    guideline: z.string(),
    referenceMediaUrls: z.array(z.string().url()),
    cautions: z.string(),
    /** 인플루언서가 이 캠페인에 이미 응모(취소 포함)했는지 — 신규 응모 차단용 */
    hasApplied: z.boolean(),
    /** 이 캠페인 응모를 인플루언서가 직접 취소했는지 — 재응모 불가 안내용 */
    hasCancelled: z.boolean(),
    /** 참여 제외 캠페인에 선정된 이력이 있어 이 캠페인에 응모할 수 없는지 */
    // 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
    excluded: z.boolean().default(false),
    /** 정원이 모두 찬 서브타입 목록 — 선택 서브타입 "선택 마감" 표시용 */
    fullSubTypes: z.array(CampaignSubTypeSchema),
    /**
     * 정원이 모두 찬 옵션 목록 — 옵션별 정원 분리(FEED/REELS 등)를 쓰는 recruit 에서만
     * 채워진다. 옵션 단위 "마감" 표시용.
     */
    fullOptions: z
      .array(z.object({ subType: CampaignSubTypeSchema, option: z.string() }))
      // 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
      .default([]),
    /** 응모 시 선택해야 하는 제품 옵션 그룹. 빈 배열이면 선택 단계가 없다. */
    productOptions: CampaignProductOptionsResponseSchema,
    /** 게시(투고) 기간. null 이면 투고 시점 제약이 없다. */
    publishStartAt: z.string().datetime().nullable().default(null),
    publishEndAt: z.string().datetime().nullable().default(null),
  });
export type InfluencerCampaignDetail = z.infer<
  typeof InfluencerCampaignDetailSchema
>;

export const InfluencerCampaignListResponseSchema = z.object({
  campaigns: z.array(InfluencerCampaignCardSchema),
});
export type InfluencerCampaignListResponse = z.infer<
  typeof InfluencerCampaignListResponseSchema
>;

/**
 * 어드민 화면 전용 — 캠페인 제목 앞에 어드민 태그를 붙인다. (예: "[1차][긴급] 제목")
 * 인플루언서 화면에서는 절대 사용하지 않는다.
 */
export function formatTitleWithTags(
  tags: string[],
  title: string,
): string {
  if (tags.length === 0) return title;
  return `${tags.map((tag) => `[${tag}]`).join("")} ${title}`;
}
