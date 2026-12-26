import { z } from "zod";
import {
  AddressCountrySchema,
  CampaignSubTypeSchema,
  GenderSchema,
  InfluencerAddressSchema,
  SnsAccountSubTypeSchema,
} from "./influencer.js";
import { CampaignCategorySchema } from "./campaign.js";
import { ResidenceSchema } from "./residence.js";
import {
  ApplicationOptionSchema,
  ApplicationProductOptionsResponseSchema,
  ApplicationStatusSchema,
  CrossPostSchema,
  PostReviewStatusSchema,
} from "./application.js";
import { AttachmentSchema, InsightAttachmentInputSchema } from "./uploads.js";
import { InfluencerWithdrawalSchema } from "./influencerWithdrawal.js";
import { UpdateInfluencerProfileRequestSchema } from "./influencerAuth.js";
import { SurveyAnswersSchema, SurveyQuestionsSchema } from "./builderSurvey.js";

export { PostReviewStatusSchema };
export type { PostReviewStatus } from "./application.js";

export const AdminInfluencerSnsAccountSchema = z.object({
  snsType: SnsAccountSubTypeSchema,
  handle: z.string(),
  followerCount: z.number().int().nonnegative(),
});
export type AdminInfluencerSnsAccount = z.infer<
  typeof AdminInfluencerSnsAccountSchema
>;

export const AdminInfluencerAddressSchema = z.object({
  /** 주소 형식의 국가. 라벨과 표시 형식을 고르는 근거. */
  country: AddressCountrySchema,
  postalCode: z.string(),
  prefecture: z.string(),
  city: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string(),
});
export type AdminInfluencerAddress = z.infer<
  typeof AdminInfluencerAddressSchema
>;

export const AdminInfluencerSchema = z.object({
  id: z.string(),
  // 형식 검증(.email())을 걸지 않는다 — 표시용 응답이고, 탈퇴 회원의 익명화 이메일
  // (예: deleted+<id>@invalid)처럼 형식이 아닌 값 하나가 목록 전체 파싱을 무너뜨린다
  email: z.string(),
  name: z.string(),
  nameKana: z.string().nullable(),
  phone: z.string(),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  memo: z.string().nullable(),
  flagged: z.boolean(),
  /** 어드민 전용 관리 태그 라벨. default 는 이 필드가 없는 구 API 와의 배포 갭 대비. */
  tags: z.array(z.string()).default([]),
  snsAccounts: z.array(AdminInfluencerSnsAccountSchema),
  address: AdminInfluencerAddressSchema,
  /**
   * 배송지 기준 거주지 — address 에서 파생되지만 판정 규칙(residenceOf)을 서버가
   * 적용해 내려준다. 목록·CSV·응모자 화면이 같은 값을 보게 하기 위해서다.
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  residence: ResidenceSchema.default("NONE"),
  /**
   * 성별. null 은 미설정(성별 항목 도입 전 가입자).
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  gender: GenderSchema.nullable().default(null),
  /**
   * 지금까지 제출한 추가 공유(크로스포스팅) 누적 건수. 선정 우대 판단용.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  crossPostCount: z.number().int().nonnegative().default(0),
  /**
   * 가장 최근 탈퇴 신청 1건. 신청 이력이 없으면 null.
   * 목록 배지·CSV·승인 다이얼로그가 모두 이 값을 본다.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  withdrawal: InfluencerWithdrawalSchema.nullable().default(null),
  createdAt: z.string().datetime(),
});
export type AdminInfluencer = z.infer<typeof AdminInfluencerSchema>;

/**
 * 인플루언서 관리 목록 한 페이지. nextCursor 가 null 이면 마지막 페이지.
 * total 은 커서와 무관하게 필터 전체에 걸린 인원수 — 상단 총 건수의 근거.
 */
export const AdminInfluencerPageResponseSchema = z.object({
  influencers: z.array(AdminInfluencerSchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative(),
});
export type AdminInfluencerPageResponse = z.infer<
  typeof AdminInfluencerPageResponseSchema
>;

/** 필터에 걸린 인플루언서 전체 — CSV 내보내기와 일괄 발송 후보가 함께 쓴다. */
export const AdminInfluencerExportResponseSchema = z.object({
  influencers: z.array(AdminInfluencerSchema),
  /** 상한(INFLUENCER_EXPORT_MAX_ROWS)에 걸려 잘렸는지 여부. */
  truncated: z.boolean(),
});
export type AdminInfluencerExportResponse = z.infer<
  typeof AdminInfluencerExportResponseSchema
>;

/** 한 번에 내보낼 수 있는 최대 인원수 — 메모리 보호용 상한. */
export const INFLUENCER_EXPORT_MAX_ROWS = 20000;

/**
 * 어드민 상세 팝업의 프로필 섹션이 읽는 값. 목록 행(AdminInfluencerSchema)과 달리
 * 수정 폼을 채울 원본 값이라 주소를 파생값(residence)이 아니라 그대로 싣는다.
 * email 은 로그인 ID 겸 unique 키라 조회 전용 — 수정 요청에는 들어가지 않는다.
 */
export const AdminInfluencerProfileSchema = z.object({
  id: z.string(),
  // AdminInfluencerSchema.email 과 같은 이유로 형식 검증 없음
  email: z.string(),
  name: z.string(),
  nameKana: z.string().nullable(),
  phone: z.string(),
  birthDate: z.string().nullable(),
  /** null 은 미설정 — 대리 입력이 필요한 회원. */
  gender: GenderSchema.nullable(),
  address: AdminInfluencerAddressSchema,
});
export type AdminInfluencerProfile = z.infer<
  typeof AdminInfluencerProfileSchema
>;

/**
 * 어드민 대리 수정 요청. 본인 수정(UpdateInfluencerProfileRequestSchema)과 같은
 * 검증 규칙을 쓰되 email 만 뺀다 — 어드민이 로그인 ID 를 바꿀 수 있으면 계정을
 * 넘겨받는 경로가 된다. 주소를 포함하므로 거주지 필터 값도 함께 바뀐다.
 */
export const UpdateAdminInfluencerProfileRequestSchema =
  UpdateInfluencerProfileRequestSchema.omit({ email: true }).extend({
    address: InfluencerAddressSchema,
  });
export type UpdateAdminInfluencerProfileRequest = z.infer<
  typeof UpdateAdminInfluencerProfileRequestSchema
>;

export const AdminApplicationSchema = z.object({
  id: z.string(),
  status: ApplicationStatusSchema,
  appliedAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
  rejectReason: z.string().nullable(),
  trackingCarrier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  shippedAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
  receivedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  subTypes: z.array(CampaignSubTypeSchema),
  /** 응모가 선택한 서브타입 옵션 (INSTAGRAM 이면 FEED/REELS 1개). */
  selectedOptions: z.array(ApplicationOptionSchema),
  /** 응모 시 선택한 제품 옵션 (호수/사이즈 등). */
  productOptions: ApplicationProductOptionsResponseSchema,
  orderNumber: z.string().nullable(),
  /** 가구매 실결제 금액(JPY) — 인플루언서 제출값. 도입 전 응모는 null. */
  actualPaymentJpy: z.number().int().nullable().default(null),
  /**
   * 이 응모에만 적용하는 확정 보수(JPY). null 이면 캠페인 보수 규칙대로.
   * 0 = 무상 참여 — 승인 전이면 인플루언서의 "무상 희망", 승인 후면 확정이다.
   */
  rewardOverrideJpy: z.number().int().nullable().default(null),
  orderSubmittedAt: z.string().datetime().nullable(),
  reviewSubmittedAt: z.string().datetime().nullable(),

  campaign: z.object({
    id: z.string(),
    category: CampaignCategorySchema,
    title: z.string(),
  }),

  influencer: z.object({
    id: z.string(),
    name: z.string(),
    // AdminInfluencerSchema.email 과 같은 이유로 형식 검증 없음
    email: z.string(),
    flagged: z.boolean(),
    tags: z.array(z.string()).default([]),
    /**
     * 배송지 기준 거주지. 주소 전체가 아니라 판정 결과만 싣는다 — 목록은 발송
     * 가능 여부만 알면 된다. default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
     */
    residence: ResidenceSchema.default("NONE"),
    /** 성별. null 은 미설정. default 는 이 필드가 없는 구 API 와의 배포 갭 대비. */
    gender: GenderSchema.nullable().default(null),
    snsAccounts: z.array(AdminInfluencerSnsAccountSchema),
  }),
});
export type AdminApplication = z.infer<typeof AdminApplicationSchema>;

/** 보수 지정 상한 — 오입력 방지용이며 실제 보수는 이보다 훨씬 작다. */
export const MAX_REWARD_OVERRIDE_JPY = 10_000_000;

/**
 * 응모 승인 요청. rewardOverrideJpy 는 이 응모에만 적용할 확정 보수(0 = 무상)로,
 * 생략하면 응모 시점 값(인플루언서의 무상 희망)을 그대로 유지하고,
 * null 을 명시하면 캠페인 보수 규칙으로 되돌린다.
 */
export const ApproveApplicationRequestSchema = z.object({
  rewardOverrideJpy: z
    .number()
    .int("보수는 정수로 입력해주세요")
    .nonnegative("보수는 0 이상이어야 합니다")
    .max(MAX_REWARD_OVERRIDE_JPY, "보수 금액이 너무 큽니다")
    .nullable()
    .optional(),
});
export type ApproveApplicationRequest = z.infer<
  typeof ApproveApplicationRequestSchema
>;

export const AdminApplicationListResponseSchema = z.object({
  applications: z.array(AdminApplicationSchema),
});
export type AdminApplicationListResponse = z.infer<
  typeof AdminApplicationListResponseSchema
>;

/**
 * 응모자 관리 목록 한 페이지. nextCursor 가 null 이면 마지막 페이지.
 * total 은 커서와 무관하게 필터 전체에 걸린 건수.
 */
export const AdminApplicantPageResponseSchema = z.object({
  applications: z.array(AdminApplicationSchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative(),
});
export type AdminApplicantPageResponse = z.infer<
  typeof AdminApplicantPageResponseSchema
>;

export const AdminApplicationCountsResponseSchema = z.object({
  counts: z.record(ApplicationStatusSchema, z.number().int().nonnegative()),
});
export type AdminApplicationCountsResponse = z.infer<
  typeof AdminApplicationCountsResponseSchema
>;

/**
 * GET /campaign-applications/monthly-counts — 대시보드 "월별 캠페인 응모 추이" 전용 집계.
 * 서버가 UTC+9(KST/JST) 월 기준으로 묶어 최근 N개월을 빈 달 포함 오름차순으로 내려준다.
 * 전량 목록을 내려받아 프론트에서 세지 않기 위한 엔드포인트다.
 */
export const AdminMonthlyApplicationCountsResponseSchema = z.object({
  months: z.array(
    z.object({
      /** "YYYY-MM" (UTC+9 기준) */
      month: z.string().regex(/^\d{4}-\d{2}$/),
      count: z.number().int().nonnegative(),
    }),
  ),
});
export type AdminMonthlyApplicationCountsResponse = z.infer<
  typeof AdminMonthlyApplicationCountsResponseSchema
>;

export const RejectApplicationRequestSchema = z.object({
  /** 응모 반려 사유 — 선택 입력. (제출물 검토 반려 RejectSubmissionRequest 는 필수 유지) */
  reason: z.string().max(500).default(""),
});
export type RejectApplicationRequest = z.infer<
  typeof RejectApplicationRequestSchema
>;

export const ShipApplicationRequestSchema = z.object({
  trackingCarrier: z.string().min(1, "택배사를 입력하세요").max(50),
  /**
   * 운송장 번호. 송장 채번이 늦어지는 선발송을 지원하기 위해 비울 수 있다 —
   * 비우고 배송 시작하면 "송장 준비 중" 안내가, 나중에 채우면 "송장번호 안내"가 나간다.
   */
  trackingNumber: z.string().max(100).default(""),
});
export type ShipApplicationRequest = z.infer<
  typeof ShipApplicationRequestSchema
>;

export const SubmittedPostRejectionSchema = z.object({
  id: z.string(),
  comment: z.string(),
  rejectedAt: z.string().datetime(),
});
export type SubmittedPostRejection = z.infer<
  typeof SubmittedPostRejectionSchema
>;

/**
 * 응모자가 제출한 앙케이트 응답 — 검수 팝업에 그 사람이 답한 그대로를 보여주기 위해
 * 제출 시점 문항 스냅샷을 함께 내린다(현재 설문이 아니다).
 */
export const AdminSubmissionSurveyResponseSchema = z.object({
  questionsSnapshot: SurveyQuestionsSchema,
  answers: SurveyAnswersSchema,
  submittedAt: z.string().datetime(),
});
export type AdminSubmissionSurveyResponse = z.infer<
  typeof AdminSubmissionSurveyResponseSchema
>;

export const AdminSubmissionPostSchema = z.object({
  id: z.string(),
  subType: CampaignSubTypeSchema,
  url: z.string().url().nullable(),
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
  attachments: z.array(AttachmentSchema),
});
export type AdminSubmissionPost = z.infer<typeof AdminSubmissionPostSchema>;

/** 어드민 제출물 검토 행 — 응모(Application) 단위. */
export const AdminSubmissionSchema = z.object({
  /** 응모(CampaignApplication) id. */
  id: z.string(),
  status: ApplicationStatusSchema,
  subTypes: z.array(CampaignSubTypeSchema),
  /** 응모가 선택한 서브타입 옵션 (INSTAGRAM 이면 FEED/REELS 1개). */
  selectedOptions: z.array(ApplicationOptionSchema),
  /** 가구매 주문번호. default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비. */
  orderNumber: z.string().nullable().default(null),
  /**
   * 가구매 실결제 금액(JPY) — 인플루언서 제출값. 도입 전 응모는 null.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  actualPaymentJpy: z.number().int().nullable().default(null),
  reviewSubmittedAt: z.string().datetime().nullable(),
  /**
   * 투고와 함께 제출된 META 파트너십 광고코드. 미사용 캠페인이거나 미제출이면 null.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  metaAdCode: z.string().nullable().default(null),

  submissionReviewStatus: PostReviewStatusSchema,
  submissionReviewedAt: z.string().datetime().nullable(),
  rejectionHistory: z.array(SubmittedPostRejectionSchema),

  posts: z.array(AdminSubmissionPostSchema),
  /**
   * 응모하지 않은 플랫폼에 함께 공유한 기록. 참고 표시용이며 승인·반려 대상이 아니다.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  crossPosts: z.array(CrossPostSchema).default([]),

  /**
   * 캠페인에 연결된 앙케이트에 이 응모자가 낸 답. 설문 미연결이거나 아직 미제출이면 null.
   * default 는 이 필드를 아직 내려주지 않는 구 API 와의 배포 갭 대비.
   */
  surveyResponse: AdminSubmissionSurveyResponseSchema.nullable().default(null),

  settlement: z
    .object({
      id: z.string(),
      status: z.enum(["PENDING", "COMPLETED"]),
      amountJpy: z.number().int().nonnegative(),
      createdAt: z.string().datetime(),
      completedAt: z.string().datetime().nullable(),
    })
    .nullable(),

  campaign: z.object({
    id: z.string(),
    category: CampaignCategorySchema,
    title: z.string(),
    thumbnailUrl: z.string().url().nullable(),
    rewardJpy: z.number().int().nonnegative(),
  }),

  influencer: z.object({
    id: z.string(),
    name: z.string(),
    flagged: z.boolean(),
    tags: z.array(z.string()).default([]),
    snsAccounts: z.array(AdminInfluencerSnsAccountSchema),
  }),
});
export type AdminSubmission = z.infer<typeof AdminSubmissionSchema>;

export const AdminSubmissionListResponseSchema = z.object({
  submissions: z.array(AdminSubmissionSchema),
});
export type AdminSubmissionListResponse = z.infer<
  typeof AdminSubmissionListResponseSchema
>;

/**
 * GET /campaign-applications/submissions — 커서 한 페이지.
 * total 은 커서와 무관하게 필터 전체에 걸린 건수.
 */
export const AdminSubmissionPageResponseSchema = z.object({
  submissions: z.array(AdminSubmissionSchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative(),
});
export type AdminSubmissionPageResponse = z.infer<
  typeof AdminSubmissionPageResponseSchema
>;

/**
 * 제출물 승인 요청. 가구매는 운영자가 영수증과 대조해 상품 환급액을 조정할 수 있다 —
 * 생략하면 인플루언서가 제출한 실결제 금액(없으면 캠페인 상품가)이 그대로 확정된다.
 */
export const ApproveSubmissionRequestSchema = z.object({
  productRefundJpy: z.number().int().nonnegative().max(10_000_000).optional(),
});
export type ApproveSubmissionRequest = z.infer<
  typeof ApproveSubmissionRequestSchema
>;

export const RejectSubmissionRequestSchema = z.object({
  comment: z.string().min(1, "반려 사유를 입력하세요").max(1000),
});
export type RejectSubmissionRequest = z.infer<
  typeof RejectSubmissionRequestSchema
>;

/**
 * 취소 사유 대분류. 인플루언서 귀책(INFLUENCER_CIRCUMSTANCE·COMMUNICATION_ISSUE)과
 * 브랜드·물류 귀책(PRODUCT_LOGISTICS_ISSUE)을 나누는 게 목적이다 — 차후 선정 검토에서
 * 귀책 없는 취소에 불이익이 가지 않도록.
 */
export const CancelReasonCategorySchema = z.enum([
  "INFLUENCER_CIRCUMSTANCE",
  "COMMUNICATION_ISSUE",
  "PRODUCT_LOGISTICS_ISSUE",
  "OTHER",
]);
export type CancelReasonCategory = z.infer<typeof CancelReasonCategorySchema>;

/**
 * 응모 강제 취소 — 단계와 무관하게 참여를 끝낸다.
 * 사유는 감사 로그와 응모 컬럼에만 남고 인플루언서에게 전달되지 않는다.
 */
export const ForceCancelApplicationRequestSchema = z.object({
  reasonCategory: CancelReasonCategorySchema,
  reason: z.string().min(1, "취소 사유를 입력하세요").max(500),
});
export type ForceCancelApplicationRequest = z.infer<
  typeof ForceCancelApplicationRequestSchema
>;

/** 어드민 인사이트 보정에서 다루는 지표 필드. 빈칸(미입력)은 null 로 저장한다. */
export const ADMIN_INSIGHT_METRIC_KEYS = [
  "likes",
  "comments",
  "shares",
  "reposts",
  "saves",
  "views",
  "reach",
] as const;
export type AdminInsightMetricKey = (typeof ADMIN_INSIGHT_METRIC_KEYS)[number];

const AdminInsightMetricValueSchema = z
  .number()
  .int()
  .nonnegative()
  .nullable();

/**
 * 어드민이 인플루언서가 제출한 인사이트를 보정한다 — 오기입·오타 정정용.
 * 생략한 필드는 건드리지 않는다(PATCH 시맨틱). 첨부는 추가/삭제만 다루며
 * 교체는 "추가 + 삭제"의 조합으로 표현한다.
 */
export const AdminUpdateInsightRequestSchema = z.object({
  url: z.string().url().nullable().optional(),
  likes: AdminInsightMetricValueSchema.optional(),
  comments: AdminInsightMetricValueSchema.optional(),
  shares: AdminInsightMetricValueSchema.optional(),
  reposts: AdminInsightMetricValueSchema.optional(),
  saves: AdminInsightMetricValueSchema.optional(),
  views: AdminInsightMetricValueSchema.optional(),
  reach: AdminInsightMetricValueSchema.optional(),
  addAttachments: z.array(InsightAttachmentInputSchema).max(10).optional(),
  removeAttachmentIds: z.array(z.string().min(1)).max(50).optional(),
});
export type AdminUpdateInsightRequest = z.infer<
  typeof AdminUpdateInsightRequestSchema
>;

export const SettlementStatusSchema = z.enum(["PENDING", "COMPLETED"]);
export type SettlementStatus = z.infer<typeof SettlementStatusSchema>;

export const AdminSettlementSchema = z.object({
  id: z.string(),
  applicationId: z.string(),
  amountJpy: z.number().int().nonnegative(),
  rewardAmountJpy: z.number().int().nonnegative(),
  productRefundJpy: z.number().int().nonnegative(),
  status: SettlementStatusSchema,
  createdAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable(),

  influencer: z.object({
    id: z.string(),
    name: z.string(),
    /** 응모 서브타입과 일치하는 SNS 계정의 핸들. 일치하는 계정이 없으면 빈 문자열. */
    handle: z.string(),
    /** 인플루언서가 보유한 SNS 계정 전체 — 정산 화면의 SNS ID 표시·검색용. */
    snsAccounts: z.array(
      z.object({
        snsType: SnsAccountSubTypeSchema,
        handle: z.string(),
      }),
    ),
    bankAccount: z
      .object({
        /** 계좌 형식의 국가. 스냅샷 도입 전 정산 건은 일본으로 간주한다. */
        bankCountry: AddressCountrySchema,
        bankName: z.string(),
        bankCode: z.string(),
        branchName: z.string(),
        branchCode: z.string(),
        accountNumber: z.string(),
        accountHolder: z.string(),
        /** 適格請求書登録番号. 미지정이면 null. optional 은 구 API 응답 호환용. */
        invoiceRegistrationNumber: z.string().nullable().optional(),
      })
      .nullable(),
  }),
  campaign: z.object({
    id: z.string(),
    category: CampaignCategorySchema,
    title: z.string(),
  }),
  posts: z.array(
    z.object({
      id: z.string(),
      url: z.string().url().nullable(),
      extraUrls: z.array(z.string().url()).default([]),
      subType: CampaignSubTypeSchema,
      submittedAt: z.string().datetime(),
      insightSubmittedAt: z.string().datetime().nullable(),
      // 인사이트 수치 — 정산 화면 열람·CSV 내보내기용. 미제출 서브타입은 null.
      insightLikes: z.number().int().nullable(),
      insightComments: z.number().int().nullable(),
      insightShares: z.number().int().nullable(),
      insightReposts: z.number().int().nullable(),
      insightSaves: z.number().int().nullable(),
      insightViews: z.number().int().nullable(),
      insightReach: z.number().int().nullable(),
    }),
  ),
});
export type AdminSettlement = z.infer<typeof AdminSettlementSchema>;

export const AdminSettlementListResponseSchema = z.object({
  settlements: z.array(AdminSettlementSchema),
});
export type AdminSettlementListResponse = z.infer<
  typeof AdminSettlementListResponseSchema
>;

/**
 * 가구매 정산 건의 상품 환급액 수정. 승인 시 확정한 금액이 영수증과 달랐을 때
 * 정산 완료 전까지 바로잡는다. 총액(amountJpy)은 보수 + 이 금액으로 재계산된다.
 */
export const UpdateSettlementRefundRequestSchema = z.object({
  productRefundJpy: z.number().int().nonnegative().max(10_000_000),
});
export type UpdateSettlementRefundRequest = z.infer<
  typeof UpdateSettlementRefundRequestSchema
>;

export const UpdateSettlementRefundResponseSchema = z.object({
  productRefundJpy: z.number().int().nonnegative(),
  amountJpy: z.number().int().nonnegative(),
});
export type UpdateSettlementRefundResponse = z.infer<
  typeof UpdateSettlementRefundResponseSchema
>;
