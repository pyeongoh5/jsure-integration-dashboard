import { z } from "zod";
import { CampaignSubTypeSchema } from "./influencer.js";
import {
  CampaignCategorySchema,
  OPTION_SELECTABLE_SUB_TYPES,
} from "./campaign.js";
import { SurveyAnswersSchema, SurveyQuestionSchema } from "./builderSurvey.js";
import {
  AttachmentSchema,
  MAX_POST_VIDEOS,
  POST_VIDEO_MAX_BYTES,
  PostVideoContentTypeSchema,
} from "./uploads.js";

export const ApplicationStatusSchema = z.enum([
  "APPLIED",
  "REJECTED",
  "APPROVED",
  "SHIPPED",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
  "ORDER_SUBMITTED",
  "REVIEW_SUBMITTED",
]);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const ApplicationDisplayStageSchema = z.enum([
  "APPLIED",
  "APPROVED",
  "SHIPPED",
  "AWAITING_RECEIPT",
  "POSTING",
  "POSTED",
  "POST_REJECTED",
  "INSIGHT_DUE",
  "REVIEWING",
  "COMPLETED",
  "SETTLED",
  "REJECTED",
  "CANCELLED",
  "AWAITING_ORDER",
  "AWAITING_REVIEW",
  "REVIEW_PENDING",
  "REVIEW_REJECTED",
  "AWAITING_SURVEY",
]);
export type ApplicationDisplayStage = z.infer<
  typeof ApplicationDisplayStageSchema
>;

export const PostReviewStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);
export type PostReviewStatus = z.infer<typeof PostReviewStatusSchema>;

/** 단순리뷰에서 한 채널에 제출할 수 있는 리뷰 URL 개수 상한. 스크린샷 상한과 맞춘다. */
export const MAX_REVIEW_URLS = 10;

export const SubmittedPostSchema = z.object({
  id: z.string(),
  subType: CampaignSubTypeSchema,
  url: z.string().url().nullable(),
  /** 두 번째부터의 리뷰 URL. 전체 목록이 필요하면 postUrls() 를 쓴다. */
  extraUrls: z.array(z.string().url()).default([]),
  submissionData: z.record(z.unknown()).nullable().default(null),
  submittedAt: z.string().datetime(),
  insightLikes: z.number().int().nullable(),
  insightComments: z.number().int().nullable(),
  insightShares: z.number().int().nullable(),
  insightReposts: z.number().int().nullable(),
  insightSaves: z.number().int().nullable(),
  insightViews: z.number().int().nullable(),
  insightReach: z.number().int().nullable(),
  insightSubmittedAt: z.string().datetime().nullable(),
});
export type SubmittedPost = z.infer<typeof SubmittedPostSchema>;

/**
 * 제출된 리뷰 URL 전체를 제출 순서대로 반환한다.
 * 대표 URL(url) 과 나머지(extraUrls) 로 나뉘어 저장되므로, 읽는 쪽은 항상 이 함수를 쓴다.
 */
export function postUrls(post: {
  url: string | null;
  extraUrls?: string[];
}): string[] {
  return [post.url, ...(post.extraUrls ?? [])].filter(
    (url): url is string => typeof url === "string" && url.length > 0,
  );
}

/** 가구매 리뷰가 submissionData 에 담는 채널별 리뷰 URL 키. */
export const QOO10_REVIEW_URL_CHANNELS = ["LIPS", "ATCOSME"] as const;
export type Qoo10ReviewUrlChannel = (typeof QOO10_REVIEW_URL_CHANNELS)[number];

/**
 * 가구매 리뷰 제출의 submissionData 에서 채널별 리뷰 URL 을 꺼낸다.
 * 어드민 검수 화면과 인플루언서 재제출 프리필이 같은 해석을 쓰도록 여기 하나만 둔다.
 */
export function extractReviewUrls(
  submissionData: Record<string, unknown> | null,
): Partial<Record<Qoo10ReviewUrlChannel, string>> {
  const result: Partial<Record<Qoo10ReviewUrlChannel, string>> = {};
  if (!submissionData) return result;
  const raw = submissionData.reviewUrls;
  if (!raw || typeof raw !== "object") return result;
  for (const channel of QOO10_REVIEW_URL_CHANNELS) {
    const value = (raw as Record<string, unknown>)[channel];
    if (typeof value === "string" && value.length > 0) {
      result[channel] = value;
    }
  }
  return result;
}

export const AttachmentUploadInputSchema = z.object({
  objectKey: z.string().min(1),
  contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  sizeBytes: z.number().int().positive(),
});
export type AttachmentUploadInput = z.infer<typeof AttachmentUploadInputSchema>;

/** 투고와 함께 올리는 동영상 한 개의 메타데이터. 이미지 첨부와 허용 형식·한도가 다르다. */
export const PostVideoUploadInputSchema = z.object({
  objectKey: z.string().min(1),
  contentType: PostVideoContentTypeSchema,
  sizeBytes: z.number().int().positive().max(POST_VIDEO_MAX_BYTES),
});
export type PostVideoUploadInput = z.infer<typeof PostVideoUploadInputSchema>;

/** META 파트너십 광고코드 최대 길이 — 실제 코드는 훨씬 짧고, 오입력 방지용 상한이다. */
export const MAX_META_AD_CODE_LENGTH = 200;

/** 응모 시 첨부할 수 있는 이미지 최대 장수. */
export const MAX_APPLY_IMAGES = 5;

/**
 * 응모하지 않은 채 자발적으로 함께 공유한 플랫폼.
 * OTHER 는 사용자가 platformName 에 이름을 직접 적는다.
 */
export const CrossPostPlatformSchema = z.enum([
  "LIPS",
  "ATCOSME",
  "TIKTOK",
  "YOUTUBE",
  "X",
  "OTHER",
]);
export type CrossPostPlatform = z.infer<typeof CrossPostPlatformSchema>;

/** 한 응모에 제출할 수 있는 추가 공유 최대 건수. */
export const MAX_CROSS_POSTS = 10;

export const CrossPostInputSchema = z
  .object({
    platform: CrossPostPlatformSchema,
    platformName: z.string().trim().min(1).max(40).optional(),
    url: z.string().url(),
  })
  .superRefine((dto, ctx) => {
    if (dto.platform === "OTHER" && !dto.platformName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["platformName"],
        message: "プラットフォーム名を入力してください",
      });
    }
    if (dto.platform !== "OTHER" && dto.platformName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["platformName"],
        message: "その他以外はプラットフォーム名を入力できません",
      });
    }
  });
export type CrossPostInput = z.infer<typeof CrossPostInputSchema>;

export const CrossPostSchema = z.object({
  id: z.string(),
  platform: CrossPostPlatformSchema,
  platformName: z.string().nullable(),
  url: z.string(),
  submittedAt: z.string().datetime(),
});
export type CrossPost = z.infer<typeof CrossPostSchema>;

/** SNS 게시물 URL 일괄 제출 — 참여한 모든 SNS 서브타입의 URL 을 한 번에 제출한다. */
export const SubmitSubmissionRequestSchema = z.object({
  posts: z
    .array(
      z.object({
        subType: CampaignSubTypeSchema,
        url: z.string().url(),
      }),
    )
    .min(1, "投稿URLを入力してください")
    .refine(
      (arr) => new Set(arr.map((p) => p.subType)).size === arr.length,
      "投稿先が重複しています",
    ),
  /**
   * 응모하지 않은 플랫폼에 함께 공유한 기록(선택). 제출할 때마다 통째로 교체된다.
   * 보수·검토와 무관하며 다음 캠페인 선정 우대 자료로만 쓴다.
   */
  crossPosts: z.array(CrossPostInputSchema).max(MAX_CROSS_POSTS).default([]),
  /**
   * 2차 광고 집행용 동영상(원본·클린본 등). 캠페인에서 켜진 경우에만 받는다.
   * 제출할 때마다 통째로 교체되므로, 재제출 때 유지할 파일은 다시 보내야 한다.
   */
  videos: z.array(PostVideoUploadInputSchema).max(MAX_POST_VIDEOS).default([]),
  /** META 파트너십 광고코드. 캠페인에서 켜진 경우에만 받는다. */
  metaAdCode: z.string().trim().max(MAX_META_AD_CODE_LENGTH).optional(),
});
export type SubmitSubmissionRequest = z.infer<
  typeof SubmitSubmissionRequestSchema
>;

/** SNS 인사이트 일괄 제출 — 참여한 모든 SNS 서브타입의 지표를 한 번에 제출한다. */
export const SubmitInsightsRequestSchema = z.object({
  insights: z
    .array(
      z.object({
        subType: CampaignSubTypeSchema,
        likes: z.number().int().nonnegative(),
        comments: z.number().int().nonnegative(),
        shares: z.number().int().nonnegative(),
        reposts: z.number().int().nonnegative(),
        saves: z.number().int().nonnegative(),
        views: z.number().int().nonnegative(),
        reach: z.number().int().nonnegative(),
        attachments: z.array(AttachmentUploadInputSchema).max(10).optional(),
      }),
    )
    .min(1)
    .refine(
      (arr) => new Set(arr.map((i) => i.subType)).size === arr.length,
      "投稿先が重複しています",
    ),
  /** 캠페인에 설문이 연결된 경우에만 보낸다. { questionId: answer } */
  surveyAnswers: SurveyAnswersSchema.optional(),
});
export type SubmitInsightsRequest = z.infer<typeof SubmitInsightsRequestSchema>;

/** 앙케이트 캠페인의 앙케이트 제출. 제출이 곧 참여 완료다. */
export const SubmitSurveyRequestSchema = z.object({
  surveyAnswers: SurveyAnswersSchema,
});
export type SubmitSurveyRequest = z.infer<typeof SubmitSurveyRequestSchema>;

export const SubmitOrderRequestSchema = z.object({
  orderNumber: z.string().min(1, "注文番号を入力してください").max(200),
  /** 쿠폰·포인트를 뺀 실제 결제 금액(JPY). 정산의 상품 환급액 기준이 된다. */
  actualPaymentJpy: z
    .number({ invalid_type_error: "実際のお支払い金額を入力してください" })
    .int("実際のお支払い金額は整数で入力してください")
    .positive("実際のお支払い金額を入力してください")
    .max(10_000_000, "実際のお支払い金額が大きすぎます"),
  receipts: z
    .array(AttachmentUploadInputSchema)
    .min(1, "注文明細のスクリーンショットを1枚以上ご提出ください")
    .max(10),
});
export type SubmitOrderRequest = z.infer<typeof SubmitOrderRequestSchema>;

export const SubmitReviewRequestSchema = z.object({
  screenshots: z
    .array(AttachmentUploadInputSchema)
    .min(2, "レビューのスクリーンショットを2枚以上ご提出ください")
    .max(10),
  reviewUrls: z
    .record(
      z.enum(["LIPS", "ATCOSME"]),
      z.string().url().startsWith("https://"),
    )
    .default({}),
});
export type SubmitReviewRequest = z.infer<typeof SubmitReviewRequestSchema>;

export const SubmitSimpleReviewRequestSchema = z.object({
  /** 참여한 모든 단순 리뷰 서브타입(LIPS/ATCOSME)의 리뷰 URL 을 한 번에 제출한다. */
  reviews: z
    .array(
      z.object({
        subType: CampaignSubTypeSchema,
        /** 채널당 리뷰 URL. 상품이 여러 개면 2개 이상 제출한다. */
        urls: z
          .array(z.string().url().startsWith("https://"))
          .min(1, "レビューURLを入力してください")
          .max(MAX_REVIEW_URLS),
      }),
    )
    .min(1, "レビューURLを入力してください")
    .refine(
      (arr) => new Set(arr.map((r) => r.subType)).size === arr.length,
      "レビュー先が重複しています",
    ),
  screenshots: z
    .array(AttachmentUploadInputSchema)
    .min(1, "レビューのスクリーンショットを1枚以上ご提出ください")
    .max(10),
});
export type SubmitSimpleReviewRequest = z.infer<
  typeof SubmitSimpleReviewRequestSchema
>;

/** 응모가 선택한 서브타입 옵션 (구 instagramPostType 의 일반화). */
export const ApplicationOptionSchema = z.object({
  subType: CampaignSubTypeSchema,
  option: z.string().min(1),
});
export type ApplicationOption = z.infer<typeof ApplicationOptionSchema>;

/**
 * 응모가 선택한 제품 옵션 (캠페인 productOptions 의 그룹명 ↔ 고른 값).
 * 캠페인 설정이 나중에 바뀌어도 이력이 남도록 선택 시점 문자열을 그대로 담는다.
 */
export const ApplicationProductOptionSchema = z.object({
  name: z.string().min(1),
  value: z.string().min(1),
});
export type ApplicationProductOption = z.infer<
  typeof ApplicationProductOptionSchema
>;

/** 응답 파싱용 — 구 API 배포 갭 대비 기본값. */
export const ApplicationProductOptionsResponseSchema = z
  .array(ApplicationProductOptionSchema)
  .default([]);

/** "호수: 21호 / 사이즈: M" 형태의 1줄 표기 — 목록·CSV 가 함께 쓴다. */
export function formatProductOptions(
  productOptions: ApplicationProductOption[],
): string {
  return productOptions
    .map((entry) => `${entry.name}: ${entry.value}`)
    .join(" / ");
}

export const CreateApplicationRequestSchema = z
  .object({
    campaignId: z.string().min(1),
    subTypes: z
      .array(CampaignSubTypeSchema)
      .min(1, "1つ以上の応募先を選択してください")
      .refine(
        (arr) => new Set(arr).size === arr.length,
        "応募先が重複しています",
      ),
    /** 옵션 선택형 서브타입(INSTAGRAM)의 선택 옵션. 서브타입당 1개. */
    options: z.array(ApplicationOptionSchema).default([]),
    /** 제품 옵션 선택값. 캠페인이 요구하는 그룹 전체를 채워야 하며 검증은 서버가 한다. */
    productOptions: z.array(ApplicationProductOptionSchema).max(10).default([]),
    /**
     * 응모 시 첨부하는 이미지. 앙케이트 캠페인은 1장 이상 필수이며,
     * 무엇을 찍어 올릴지는 캠페인 본문에 적힌다 — 필수 여부 판정은 서버가 한다.
     */
    attachments: z
      .array(AttachmentUploadInputSchema)
      .max(MAX_APPLY_IMAGES)
      .default([]),
    /**
     * 보수 없이 제품 제공만으로 참여하겠다는 의사(유상 캠페인에서만 노출).
     * ⚠️ 반드시 boolean 으로 받는다 — 금액을 받으면 인플루언서가 자기 보수를
     * 정하게 된다. 서버가 true 를 rewardOverrideJpy=0 으로 번역한다.
     */
    freeParticipation: z.boolean().default(false),
  })
  .superRefine((dto, ctx) => {
    const productOptionNames = dto.productOptions.map((entry) => entry.name);
    if (new Set(productOptionNames).size !== productOptionNames.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["productOptions"],
        message: "オプションごとに選択できる値は1つです",
      });
    }
    const optionSubTypes = dto.options.map((entry) => entry.subType);
    if (new Set(optionSubTypes).size !== optionSubTypes.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "応募先ごとに選択できるオプションは1つです",
      });
    }
    for (const entry of dto.options) {
      if (!dto.subTypes.includes(entry.subType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "応募していない応募先のオプションが含まれています",
        });
        break;
      }
    }
    for (const subType of OPTION_SELECTABLE_SUB_TYPES) {
      if (
        dto.subTypes.includes(subType) &&
        !dto.options.some((entry) => entry.subType === subType)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "投稿タイプ（フィード/リール）を選択してください",
        });
      }
    }
  });
export type CreateApplicationRequest = z.infer<
  typeof CreateApplicationRequestSchema
>;

export const InfluencerApplicationSettlementSchema = z.object({
  status: z.enum(["PENDING", "COMPLETED"]),
  amountJpy: z.number().int().nonnegative(),
  completedAt: z.string().datetime().nullable(),
});
export type InfluencerApplicationSettlement = z.infer<
  typeof InfluencerApplicationSettlementSchema
>;

export const InfluencerApplicationSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  campaignCategory: CampaignCategorySchema,
  campaignTitle: z.string(),
  campaignThumbnailUrl: z.string().url().nullable(),
  rewardJpy: z.number().int().nonnegative(),
  status: ApplicationStatusSchema,
  displayStage: ApplicationDisplayStageSchema,
  appliedAt: z.string().datetime(),
  trackingCarrier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  shippedAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
  receivedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  /** 이 응모가 참여하는 서브타입 목록. */
  subTypes: z.array(CampaignSubTypeSchema),
  /** 응모가 선택한 서브타입 옵션 (INSTAGRAM 이면 FEED/REELS 1개). */
  selectedOptions: z.array(ApplicationOptionSchema),
  /** 응모 시 선택한 제품 옵션 (호수/사이즈 등). 응모 후 변경 불가. */
  productOptions: ApplicationProductOptionsResponseSchema,
  /** 제출물(전체) 검토 상태 — 응모 단위 전체 승인/반려. */
  submissionReviewStatus: PostReviewStatusSchema,
  /** 제출물 반려 시 최신 반려 코멘트. */
  lastRejectionComment: z.string().nullable(),
  posts: z.array(SubmittedPostSchema),
  /**
   * 이미 제출한 리뷰 스크린샷(REVIEW_SCREENSHOT). 반려 후 재제출 때 다시 올리지
   * 않아도 되도록 그대로 내려준다 — objectKey 를 그대로 되돌려 보내면 서버가
   * 같은 객체로 다시 첨부한다. viewUrl 은 단기 만료 presigned GET.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  attachments: z.array(AttachmentSchema).default([]),
  /**
   * 응모하지 않은 플랫폼에 함께 공유한 기록. SNS 캠페인에서만 채워진다.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  crossPosts: z.array(CrossPostSchema).default([]),
  postingPeriodDays: z.number().int().min(1),
  postingDeadlineAt: z.string().datetime().nullable(),
  /** 캠페인 게시(투고) 기간. null 이면 제출 시점 제약이 없다. */
  publishStartAt: z.string().datetime().nullable().default(null),
  publishEndAt: z.string().datetime().nullable().default(null),
  settlement: InfluencerApplicationSettlementSchema.nullable(),
  /** 가구매 캠페인용: 주문 번호(인플루언서가 제출). SNS 캠페인은 null. */
  orderNumber: z.string().nullable(),
  /** 가구매 캠페인용: 주문 정보 제출 시각. */
  orderSubmittedAt: z.string().datetime().nullable(),
  /**
   * 가구매 캠페인용: 주문 마감 시각 (승인일 + 캠페인 orderPeriodDays).
   * 캠페인에 마감이 설정되지 않았거나 아직 승인 전이면 null.
   */
  orderDeadlineAt: z.string().datetime().nullable(),
  /** 가구매 캠페인용: 리뷰 제출 시각. */
  reviewSubmittedAt: z.string().datetime().nullable(),
  /**
   * SNS 캠페인용: 인사이트 제출 기한 (제출물 검토 완료일 + 7일).
   * 아직 검토가 끝나지 않았으면 null. default 는 이 필드를 아직 내려주지 않는
   * 구 API 와의 배포 갭 대비.
   */
  insightDueAt: z.string().datetime().nullable().default(null),
  /**
   * 캠페인에 연결된 앙케이트. 없으면 null — 설문 단계를 건너뛴다.
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  survey: z
    .object({
      id: z.string(),
      title: z.string(),
      description: z.string().nullable(),
      questions: z.array(SurveyQuestionSchema),
    })
    .nullable()
    .default(null),
  /**
   * 이 응모가 이미 제출한 앙케이트 답. 아직 답하지 않았으면 null.
   * `survey` 는 "무엇을 묻는가", 이 필드는 "무엇을 답했나" — 재제출 시 기존 답을
   * 프리필하는 데 쓴다. default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  surveyAnswers: SurveyAnswersSchema.nullable().default(null),
  /**
   * 캠페인이 투고 제출 시 추가로 받기로 한 항목. 꺼져 있으면 제출 화면에 입력란이
   * 나오지 않고 서버도 값을 거부한다.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  videoSubmissionEnabled: z.boolean().default(false),
  metaAdCodeEnabled: z.boolean().default(false),
  /** 이미 제출한 META 광고코드 — 재제출 시 프리필한다. */
  metaAdCode: z.string().nullable().default(null),
});
export type InfluencerApplication = z.infer<typeof InfluencerApplicationSchema>;

export const InfluencerApplicationListResponseSchema = z.object({
  applications: z.array(InfluencerApplicationSchema),
});
export type InfluencerApplicationListResponse = z.infer<
  typeof InfluencerApplicationListResponseSchema
>;
