import { z } from "zod";
import {
  ApplicationStatusSchema,
  PostReviewStatusSchema,
} from "./application.js";
import { CampaignCategorySchema, CampaignManagerSchema } from "./campaign.js";
import { CampaignSubTypeSchema } from "./influencer.js";
import { SurveyAnswersSchema, SurveyQuestionSchema } from "./builderSurvey.js";

export const CampaignReportParticipantSchema = z.object({
  /** 제출물 상세 모달을 여는 키. */
  applicationId: z.string(),
  influencerId: z.string(),
  influencerName: z.string(),
  handle: z.string(),
  subType: CampaignSubTypeSchema,
  /** 게시물 URL — 아직 제출 전이거나 URL 미입력이면 null. */
  postUrl: z.string().nullable(),
  /** 제출물 제출 시각. 아직 제출 전이면 null. */
  submittedAt: z.string().datetime().nullable(),
  /** 이 서브타입 참여에서 선택한 옵션 (INSTAGRAM 이면 FEED/REELS). */
  option: z.string().nullable(),
  /** 응모 상태. 리포트에는 승인 이후 단계만 들어온다. */
  status: ApplicationStatusSchema,
  /** 제출물 검수 상태. 아직 제출 전이면 null. */
  submissionReviewStatus: PostReviewStatusSchema.nullable(),
  insight: z.object({
    likes: z.number().int().nullable(),
    comments: z.number().int().nullable(),
    shares: z.number().int().nullable(),
    reposts: z.number().int().nullable(),
    saves: z.number().int().nullable(),
    views: z.number().int().nullable(),
    reach: z.number().int().nullable(),
  }),
  /**
   * 응모 단위 앙케이트 응답. 설문 미연결 캠페인이거나 응답 전이면 null.
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  surveyAnswers: SurveyAnswersSchema.nullable().default(null),
  /**
   * 투고와 함께 제출된 META 파트너십 광고코드. 응모 단위라 같은 응모의 서브타입
   * 행에 같은 값이 반복된다. default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  metaAdCode: z.string().nullable().default(null),
  /**
   * 투고와 함께 제출된 동영상·사진의 공유 URL. 복수 파일은 postUrl 과 같이 줄바꿈으로
   * 잇는다 — URL 자체에 쉼표가 들어갈 수 있어 쉼표·슬래시는 구분자로 못 쓴다.
   */
  videoUrls: z.string().nullable().default(null),
});
export type CampaignReportParticipant = z.infer<
  typeof CampaignReportParticipantSchema
>;

export const CampaignReportRowSchema = z.object({
  campaignId: z.string(),
  campaignTitle: z.string(),
  category: CampaignCategorySchema,
  /** 모집 시작일 (JST, YYYY-MM-DD). */
  recruitStartDate: z.string(),
  /** 모집 종료일 (JST, YYYY-MM-DD). */
  recruitEndDate: z.string(),
  influencerCount: z.number().int(),
  totalFollowers: z.number().int(),
  postCount: z.number().int(),
  totalRewardJpy: z.number().int(),
  totalLikes: z.number().int(),
  totalComments: z.number().int(),
  totalShares: z.number().int(),
  totalReposts: z.number().int(),
  totalSaves: z.number().int(),
  totalViews: z.number().int(),
  totalReach: z.number().int(),
  totalEngagement: z.number().int(),
  erByViews: z.number().nullable(),
  erByFollowers: z.number().nullable(),
  /** 참여자 수(명) — 응모가 승인된 이후 단계인 인플루언서. */
  participantCount: z.number().int(),
  /** 캠페인 상세를 열람한 인플루언서 수(명). 같은 사람이 여러 번 봐도 1. */
  viewerCount: z.number().int(),
  /** 응모율(%) — 전체 응모 건수 / 조회 인원. 조회 인원이 0 이면 null. */
  applicationRate: z.number().nullable(),
  managers: z.array(CampaignManagerSchema).default([]),
});

export const CampaignParticipantsResponseSchema = z.object({
  total: z.number().int(),
  participants: z.array(CampaignReportParticipantSchema),
  /**
   * 캠페인에 연결된 설문의 현재 문항. 설문 미연결이면 null.
   * default 는 이 필드가 없는 구 API 와의 배포 갭 대비.
   */
  survey: z
    .object({ id: z.string(), questions: z.array(SurveyQuestionSchema) })
    .nullable()
    .default(null),
});
export type CampaignParticipantsResponse = z.infer<
  typeof CampaignParticipantsResponseSchema
>;
export type CampaignReportRow = z.infer<typeof CampaignReportRowSchema>;

export const CampaignReportSortKeySchema = z.enum([
  "campaignTitle",
  "influencerCount",
  "totalFollowers",
  "postCount",
  "totalRewardJpy",
  "totalLikes",
  "totalComments",
  "totalShares",
  "totalReposts",
  "totalSaves",
  "totalViews",
  "totalReach",
  "totalEngagement",
  "erByViews",
  "erByFollowers",
  "viewerCount",
  "applicationRate",
]);
export type CampaignReportSortKey = z.infer<typeof CampaignReportSortKeySchema>;

export const CampaignReportSortOrderSchema = z.enum(["asc", "desc"]);
export type CampaignReportSortOrder = z.infer<
  typeof CampaignReportSortOrderSchema
>;

export const CampaignReportResponseSchema = z.object({
  rows: z.array(CampaignReportRowSchema),
});
export type CampaignReportResponse = z.infer<
  typeof CampaignReportResponseSchema
>;
