import { z } from "zod";

import { CampaignSubTypeSchema, EnabledSnsTypeSchema } from "./influencer.js";

export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024; // 5MB
export const UPLOAD_ALLOWED_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const UploadContentTypeSchema = z.enum(UPLOAD_ALLOWED_CONTENT_TYPES);
export type UploadContentType = z.infer<typeof UploadContentTypeSchema>;

/**
 * 인플루언서가 인사이트 첨부 이미지를 업로드하기 전에 호출.
 * 서버는 R2 presigned PUT URL을 발급.
 */
export const InsightUploadPresignRequestSchema = z.object({
  applicationId: z.string().min(1),
  subType: EnabledSnsTypeSchema,
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type InsightUploadPresignRequest = z.infer<
  typeof InsightUploadPresignRequestSchema
>;

export const InsightUploadPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type InsightUploadPresignResponse = z.infer<
  typeof InsightUploadPresignResponseSchema
>;

/**
 * 어드민이 인사이트 스크린샷을 교체·추가하기 전에 호출. 과거 제출물 보정이라
 * SNS 활성 플래그와 무관하게 서브타입을 받는다 (응답은 인플루언서 presign 과 동일).
 */
export const AdminInsightScreenshotPresignRequestSchema = z.object({
  applicationId: z.string().min(1),
  subType: CampaignSubTypeSchema,
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type AdminInsightScreenshotPresignRequest = z.infer<
  typeof AdminInsightScreenshotPresignRequestSchema
>;

/**
 * 업로드 성공 후, 인사이트 제출 시 본문에 첨부 메타데이터를 함께 전달.
 * 서버는 R2에 실제 업로드됐는지 HEAD로 검증 후 attachment row 생성.
 */
export const InsightAttachmentInputSchema = z.object({
  objectKey: z.string().min(1),
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type InsightAttachmentInput = z.infer<
  typeof InsightAttachmentInputSchema
>;

/**
 * admin이 캠페인 썸네일 업로드 전에 호출.
 */
export const CampaignThumbnailUploadPresignRequestSchema = z.object({
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type CampaignThumbnailUploadPresignRequest = z.infer<
  typeof CampaignThumbnailUploadPresignRequestSchema
>;

export const CampaignThumbnailUploadPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  viewUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type CampaignThumbnailUploadPresignResponse = z.infer<
  typeof CampaignThumbnailUploadPresignResponseSchema
>;

/**
 * admin이 공지사항 본문 이미지 업로드 전에 호출.
 */
export const NoticeImageUploadPresignRequestSchema = z.object({
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type NoticeImageUploadPresignRequest = z.infer<
  typeof NoticeImageUploadPresignRequestSchema
>;

export const NoticeImageUploadPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  viewUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type NoticeImageUploadPresignResponse = z.infer<
  typeof NoticeImageUploadPresignResponseSchema
>;

/**
 * admin이 캠페인 본문 (상품/가이드라인/주의사항) 이미지 업로드 전에 호출.
 */
export const CampaignImageUploadPresignRequestSchema = z.object({
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type CampaignImageUploadPresignRequest = z.infer<
  typeof CampaignImageUploadPresignRequestSchema
>;

export const CampaignImageUploadPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  viewUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type CampaignImageUploadPresignResponse = z.infer<
  typeof CampaignImageUploadPresignResponseSchema
>;

/**
 * admin 조회용 — viewUrl은 presigned GET URL (단기 만료).
 * 목록 응답에서는 null 로 내려가며, 실제 보기 시점에 별도 엔드포인트로 발급한다.
 */
export const AttachmentKindSchema = z.enum([
  "INSIGHT_SCREENSHOT",
  "ORDER_RECEIPT",
  "REVIEW_SCREENSHOT",
  /** 응모 시점에 첨부하는 이미지. 응모가 아직 없으므로 캠페인·인플루언서 기준으로 올린다. */
  "APPLY_IMAGE",
]);
export type AttachmentKind = z.infer<typeof AttachmentKindSchema>;

export const AttachmentSchema = z.object({
  id: z.string(),
  kind: AttachmentKindSchema,
  objectKey: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  uploadedAt: z.string().datetime(),
  viewUrl: z.string().url().nullable(),
});
export type Attachment = z.infer<typeof AttachmentSchema>;

export const AttachmentListResponseSchema = z.object({
  attachments: z.array(AttachmentSchema),
});
export type AttachmentListResponse = z.infer<typeof AttachmentListResponseSchema>;

/**
 * 인플루언서 첨부(가구매 주문 명세서/리뷰 스크린샷/SNS 인사이트) 통합 presign.
 * kind 에 따라 objectKey prefix 를 결정하고, 서버는 applicationId 소유권 및
 * kind–카테고리 매칭을 검증한다.
 */
export const InfluencerAttachmentPresignRequestSchema = z
  .object({
    /** APPLY_IMAGE 는 응모 전이라 응모 id 가 없다 — 그 외 kind 는 반드시 있어야 한다. */
    applicationId: z.string().min(1).optional(),
    kind: AttachmentKindSchema,
    contentType: UploadContentTypeSchema,
    sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
  })
  .refine(
    (dto) => (dto.kind === "APPLY_IMAGE") === (dto.applicationId === undefined),
    { path: ["applicationId"], message: "応募IDの指定が不正です" },
  );
export type InfluencerAttachmentPresignRequest = z.infer<
  typeof InfluencerAttachmentPresignRequestSchema
>;

export const InfluencerAttachmentPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type InfluencerAttachmentPresignResponse = z.infer<
  typeof InfluencerAttachmentPresignResponseSchema
>;

/** J-WIN 캠페인 포스트 미디어 — 이미지 + 동영상(mp4). X 게시 시각에 jwin-api가 fetch. */
export const JWIN_MEDIA_MAX_BYTES = 100 * 1024 * 1024; // 100MB
export const JWIN_MEDIA_ALLOWED_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
] as const;
export const JwinMediaContentTypeSchema = z.enum(JWIN_MEDIA_ALLOWED_CONTENT_TYPES);
export type JwinMediaContentType = z.infer<typeof JwinMediaContentTypeSchema>;

export const JwinMediaUploadPresignRequestSchema = z.object({
  contentType: JwinMediaContentTypeSchema,
  sizeBytes: z.number().int().positive().max(JWIN_MEDIA_MAX_BYTES),
});
export type JwinMediaUploadPresignRequest = z.infer<
  typeof JwinMediaUploadPresignRequestSchema
>;

export const JwinMediaUploadPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  /** 만료 없는 공개 URL (R2_PUBLIC_BASE_URL 필수) */
  viewUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type JwinMediaUploadPresignResponse = z.infer<
  typeof JwinMediaUploadPresignResponseSchema
>;
