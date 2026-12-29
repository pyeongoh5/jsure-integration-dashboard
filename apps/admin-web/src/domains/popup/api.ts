import {
  AdminPopupListResponseSchema,
  PopupImageUploadPresignResponseSchema,
  PopupResponseSchema,
  UPLOAD_ALLOWED_CONTENT_TYPES,
  UPLOAD_MAX_BYTES,
  type AdminPopupListResponse,
  type CreatePopupRequest,
  type PopupImageUploadPresignResponse,
  type PopupResponse,
  type UpdatePopupRequest,
  type UploadContentType,
} from "@jsure/shared";
import { translate } from "@i18n/admin";
import { api } from "@/lib/api";
import { getStoredLanguage } from "@/lib/i18n";

export async function listPopups(): Promise<AdminPopupListResponse> {
  const res = await api.get("/admin/popups");
  return AdminPopupListResponseSchema.parse(res.data);
}

export async function getPopup(id: string): Promise<PopupResponse> {
  const res = await api.get(`/admin/popups/${encodeURIComponent(id)}`);
  return PopupResponseSchema.parse(res.data);
}

export async function createPopup(
  input: CreatePopupRequest,
): Promise<PopupResponse> {
  const res = await api.post("/admin/popups", input);
  return PopupResponseSchema.parse(res.data);
}

export async function updatePopup(
  id: string,
  input: UpdatePopupRequest,
): Promise<PopupResponse> {
  const res = await api.put(`/admin/popups/${encodeURIComponent(id)}`, input);
  return PopupResponseSchema.parse(res.data);
}

export async function deletePopup(id: string): Promise<void> {
  await api.delete(`/admin/popups/${encodeURIComponent(id)}`);
}

export async function togglePopup(id: string): Promise<PopupResponse> {
  const res = await api.patch(`/admin/popups/${encodeURIComponent(id)}/toggle`);
  return PopupResponseSchema.parse(res.data);
}

export class PopupImageUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PopupImageUploadError";
  }
}

async function presignPopupImage(input: {
  contentType: UploadContentType;
  sizeBytes: number;
}): Promise<PopupImageUploadPresignResponse> {
  const res = await api.post("/uploads/admin/popup-image/presign", input);
  return PopupImageUploadPresignResponseSchema.parse(res.data);
}

export type PopupImageUploadResult = {
  objectKey: string;
  viewUrl: string;
};

/** 배너 이미지를 presign + PUT 으로 업로드하고 저장용 objectKey와 미리보기 URL을 반환한다. */
export async function uploadPopupImage(
  file: File,
): Promise<PopupImageUploadResult> {
  if (!UPLOAD_ALLOWED_CONTENT_TYPES.includes(file.type as UploadContentType)) {
    throw new PopupImageUploadError(
      translate("domains.popup.upload.invalidType", getStoredLanguage()),
    );
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    throw new PopupImageUploadError(
      translate("domains.popup.upload.fileTooLarge", getStoredLanguage(), {
        limit: (UPLOAD_MAX_BYTES / 1024 / 1024).toFixed(0),
      }),
    );
  }
  const contentType = file.type as UploadContentType;
  const presign = await presignPopupImage({ contentType, sizeBytes: file.size });
  const putRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!putRes.ok) {
    throw new PopupImageUploadError(
      translate("domains.popup.upload.putFailed", getStoredLanguage(), {
        status: putRes.status,
      }),
    );
  }
  return { objectKey: presign.objectKey, viewUrl: presign.viewUrl };
}
