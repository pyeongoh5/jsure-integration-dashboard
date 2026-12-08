import {
  InfluencerAttachmentPresignResponseSchema,
  InsightUploadPresignResponseSchema,
  UPLOAD_ALLOWED_CONTENT_TYPES,
  UPLOAD_MAX_BYTES,
  type AttachmentKind,
  type AttachmentUploadInput,
  type InfluencerAttachmentPresignRequest,
  type InfluencerAttachmentPresignResponse,
  type InsightAttachmentInput,
  type InsightUploadPresignResponse,
  type UploadContentType,
} from "@jsure/shared";
import { t } from "@i18n";
import { api } from "../api";

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadError";
  }
}

function assertAllowed(file: File): UploadContentType {
  if (!UPLOAD_ALLOWED_CONTENT_TYPES.includes(file.type as UploadContentType)) {
    throw new UploadError(t("upload.invalidType"));
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    throw new UploadError(
      `${t("upload.oversizedPrefix")}${(UPLOAD_MAX_BYTES / 1024 / 1024).toFixed(0)}${t("upload.oversizedSuffix")}`,
    );
  }
  return file.type as UploadContentType;
}

async function presignInsight(input: {
  applicationId: string;
  subType: "INSTAGRAM" | "TIKTOK" | "X" | "YOUTUBE";
  contentType: UploadContentType;
  sizeBytes: number;
}): Promise<InsightUploadPresignResponse> {
  const res = await api.post("/uploads/insight/presign", input);
  return InsightUploadPresignResponseSchema.parse(res.data);
}

/**
 * 인사이트 첨부 이미지 업로드:
 *  1) NestJS에서 presigned PUT URL 발급
 *  2) R2에 직접 PUT
 *  3) 인사이트 제출 API에 함께 보낼 attachment 메타데이터 반환
 */
export async function uploadInsightImage(
  applicationId: string,
  subType: "INSTAGRAM" | "TIKTOK" | "X" | "YOUTUBE",
  file: File,
): Promise<InsightAttachmentInput> {
  const contentType = assertAllowed(file);
  const presign = await presignInsight({
    applicationId,
    subType,
    contentType,
    sizeBytes: file.size,
  });

  const putRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!putRes.ok) {
    throw new UploadError(`${t("upload.failed")} (HTTP ${putRes.status})`);
  }

  return {
    objectKey: presign.objectKey,
    contentType,
    sizeBytes: file.size,
  };
}

export async function presignInfluencerAttachment(
  body: InfluencerAttachmentPresignRequest,
): Promise<InfluencerAttachmentPresignResponse> {
  const res = await api.post("/uploads/influencer/attachment/presign", body);
  return InfluencerAttachmentPresignResponseSchema.parse(res.data);
}

/**
 * 가구매 주문 명세서/리뷰 스크린샷 등 인플루언서 첨부 업로드.
 * kind 에 따라 objectKey prefix 가 결정된다.
 * 응모 시 첨부(APPLY_IMAGE)는 아직 응모가 없어 applicationId 가 null 이다.
 */
export async function uploadInfluencerAttachment(
  applicationId: string | null,
  kind: AttachmentKind,
  file: File,
): Promise<AttachmentUploadInput> {
  const contentType = assertAllowed(file);
  const presign = await presignInfluencerAttachment({
    applicationId: applicationId ?? undefined,
    kind,
    contentType,
    sizeBytes: file.size,
  });

  const putRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!putRes.ok) {
    throw new UploadError(`${t("upload.failed")} (HTTP ${putRes.status})`);
  }

  return {
    objectKey: presign.objectKey,
    contentType,
    sizeBytes: file.size,
  };
}
