import {
  InfluencerAttachmentPresignResponseSchema,
  InsightUploadPresignResponseSchema,
  allowedContentTypesForAttachmentKind,
  maxBytesForAttachmentKind,
  type AttachmentKind,
  type AttachmentUploadInput,
  type InfluencerAttachmentPresignRequest,
  type InfluencerAttachmentPresignResponse,
  type InsightAttachmentInput,
  type InsightUploadPresignResponse,
  type PostVideoContentType,
  type UploadContentType,
} from "@jsure/shared";
import { t } from "@i18n";
import { api } from "../api";

/** 첨부로 올릴 수 있는 모든 MIME — 이미지(기본) + 투고 동영상. */
type AttachmentContentType = UploadContentType | PostVideoContentType;

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadError";
  }
}

/**
 * 첨부 종류마다 허용 형식·용량이 다르다(동영상은 이미지의 20배). 판정 표는
 * shared 에 하나뿐이고, 여기서는 그 표를 읽어 문구만 화면용으로 만든다.
 */
function assertAllowed(
  file: File,
  kind: AttachmentKind = "INSIGHT_SCREENSHOT",
): AttachmentContentType {
  if (!allowedContentTypesForAttachmentKind(kind).includes(file.type)) {
    throw new UploadError(t("upload.invalidType"));
  }
  const maxBytes = maxBytesForAttachmentKind(kind);
  if (file.size > maxBytes) {
    throw new UploadError(
      `${t("upload.oversizedPrefix")}${(maxBytes / 1024 / 1024).toFixed(0)}${t("upload.oversizedSuffix")}`,
    );
  }
  return file.type as AttachmentContentType;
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
  // 인사이트 첨부는 이미지 전용이라 assertAllowed 가 이미지 MIME 만 통과시킨다.
  const contentType = assertAllowed(file) as UploadContentType;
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
  const contentType = assertAllowed(file, kind);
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
    // kind 가 허용 MIME 을 이미 좁혀 두었고(assertAllowed), 서버도 presign·제출
    // 양쪽에서 kind↔MIME 을 다시 검증한다. 호출부마다 좁히는 대신 여기서 한 번 맞춘다.
    contentType: contentType as AttachmentUploadInput["contentType"],
    sizeBytes: file.size,
  };
}
