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
 * admin이 팝업 배너 이미지 업로드 전에 호출.
 */
export const PopupImageUploadPresignRequestSchema = z.object({
  contentType: UploadContentTypeSchema,
  sizeBytes: z.number().int().positive().max(UPLOAD_MAX_BYTES),
});
export type PopupImageUploadPresignRequest = z.infer<
  typeof PopupImageUploadPresignRequestSchema
>;

export const PopupImageUploadPresignResponseSchema = z.object({
  objectKey: z.string(),
  uploadUrl: z.string().url(),
  viewUrl: z.string().url(),
  expiresInSec: z.number().int().positive(),
});
export type PopupImageUploadPresignResponse = z.infer<
  typeof PopupImageUploadPresignResponseSchema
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
  /**
   * 투고 제출 시 함께 올리는 2차 광고용 동영상·사진. 응모 단위로 붙는다.
   * 값이 POST_VIDEO 인 것은 사진을 함께 받기 전의 이름이 남은 것이다 — 저장된
   * 행을 옮기는 마이그레이션 값어치가 없어 그대로 둔다.
   */
  "POST_VIDEO",
]);
export type AttachmentKind = z.infer<typeof AttachmentKindSchema>;

/**
 * 투고 첨부(동영상·사진) — 스크린샷 첨부와 한도·형식이 다르다(원본 영상은 수십 MB).
 * 업로드 한도를 화면·서버가 같은 값으로 쓰도록 여기 하나만 둔다.
 *
 * 사진도 같은 200MB 한도를 쓴다. 2차 광고 소재로 쓸 원본이라 스크린샷용 5MB 로는
 * 모자라고, 종류별로 한도를 갈라 두면 화면·presign·제출이 각자 어느 쪽 한도인지
 * 판정해야 한다. 한 kind 에 한 한도로 둔다.
 */
export const POST_VIDEO_MAX_BYTES = 200 * 1024 * 1024; // 200MB
export const POST_VIDEO_ALLOWED_CONTENT_TYPES = [
  "video/mp4",
  "video/quicktime",
  ...UPLOAD_ALLOWED_CONTENT_TYPES,
] as const;

/** 투고 첨부 중 사진인지 — 화면이 플레이어와 이미지 타일을 갈라 쓴다. */
export function isImageContentType(contentType: string): boolean {
  return (UPLOAD_ALLOWED_CONTENT_TYPES as readonly string[]).includes(
    contentType,
  );
}
export const PostVideoContentTypeSchema = z.enum(
  POST_VIDEO_ALLOWED_CONTENT_TYPES,
);
export type PostVideoContentType = z.infer<typeof PostVideoContentTypeSchema>;

/** 한 응모가 투고와 함께 올릴 수 있는 동영상·사진 최대 개수(원본·클린본 등). */
export const MAX_POST_VIDEOS = 5;

/** 첨부 종류별 업로드 한도 — 화면의 사전 검사와 서버 검증이 같은 표를 본다. */
export function maxBytesForAttachmentKind(kind: AttachmentKind): number {
  return kind === "POST_VIDEO" ? POST_VIDEO_MAX_BYTES : UPLOAD_MAX_BYTES;
}

/** 첨부 종류별 허용 MIME — 투고 첨부 kind 만 영상 포맷까지 받는다. */
export function allowedContentTypesForAttachmentKind(
  kind: AttachmentKind,
): readonly string[] {
  return kind === "POST_VIDEO"
    ? POST_VIDEO_ALLOWED_CONTENT_TYPES
    : UPLOAD_ALLOWED_CONTENT_TYPES;
}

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
    // kind 에 따라 허용 MIME·한도가 달라 여기서는 넓게 받고 superRefine 에서 좁힌다.
    contentType: z.union([UploadContentTypeSchema, PostVideoContentTypeSchema]),
    sizeBytes: z.number().int().positive().max(POST_VIDEO_MAX_BYTES),
  })
  .superRefine((dto, ctx) => {
    if ((dto.kind === "APPLY_IMAGE") !== (dto.applicationId === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["applicationId"],
        message: "応募IDの指定が不正です",
      });
    }
    if (
      !allowedContentTypesForAttachmentKind(dto.kind).includes(dto.contentType)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contentType"],
        message: "対応していないファイル形式です",
      });
    }
    if (dto.sizeBytes > maxBytesForAttachmentKind(dto.kind)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sizeBytes"],
        message: "ファイルサイズの上限を超えています",
      });
    }
  });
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
