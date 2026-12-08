import { useRef, useState } from "react";
import type {
  Attachment,
  AttachmentKind,
  AttachmentUploadInput,
} from "@jsure/shared";
import { t } from "@i18n";
import {
  UploadError,
  uploadInfluencerAttachment,
} from "@/lib/api/uploads";

const ALLOWED_CONTENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;
const MAX_BYTES = 5 * 1024 * 1024;

type AllowedContentType = (typeof ALLOWED_CONTENT_TYPES)[number];

function isAllowedContentType(value: string): value is AllowedContentType {
  return (ALLOWED_CONTENT_TYPES as readonly string[]).includes(value);
}

export interface UploadedAttachment extends AttachmentUploadInput {
  previewUrl: string;
  name: string;
}

/**
 * 이미 제출된 첨부를 업로드 완료 상태로 되살린다. objectKey 를 그대로 다시
 * 제출하면 서버가 같은 객체로 다시 첨부하므로, 반려 후 재제출 때 사진을 다시
 * 올릴 필요가 없다. 미리보기 URL 이 없거나 지원하지 않는 형식이면 건너뛴다.
 */
export function toUploadedAttachments(
  attachments: Attachment[],
): UploadedAttachment[] {
  return attachments.flatMap((attachment) => {
    if (!attachment.viewUrl) return [];
    if (!isAllowedContentType(attachment.contentType)) return [];
    return [
      {
        objectKey: attachment.objectKey,
        contentType: attachment.contentType,
        sizeBytes: attachment.sizeBytes,
        previewUrl: attachment.viewUrl,
        name: attachment.objectKey.split("/").pop() ?? attachment.objectKey,
      },
    ];
  });
}

interface Options {
  /** 응모 시 첨부는 아직 응모가 없어 null 이다. */
  applicationId: string | null;
  kind: AttachmentKind;
  maxFiles: number;
  /** 반려 후 재제출 시 되살릴 기존 첨부. 첫 렌더에서만 읽는다. */
  initial?: UploadedAttachment[]; // new
}

export function useAttachmentUpload({
  applicationId,
  kind,
  maxFiles,
  initial,
}: Options) {
  const [attachments, setAttachments] = useState<UploadedAttachment[]>(
    () => initial ?? [],
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploading = pendingCount > 0;
  const remaining = maxFiles - attachments.length;

  async function uploadOne(file: File): Promise<UploadedAttachment | null> {
    if (!isAllowedContentType(file.type)) {
      setError(`${t("application.attachmentUpload.unsupportedPrefix")}${file.name}`);
      return null;
    }
    if (file.size > MAX_BYTES) {
      setError(`${t("application.attachmentUpload.oversizedPrefix")}${file.name}`);
      return null;
    }
    try {
      const uploaded = await uploadInfluencerAttachment(
        applicationId,
        kind,
        file,
      );
      return {
        ...uploaded,
        previewUrl: URL.createObjectURL(file),
        name: file.name,
      };
    } catch (err) {
      const message =
        err instanceof UploadError
          ? err.message
          : t("application.attachmentUpload.genericError");
      setError(`${message} (${file.name})`);
      return null;
    }
  }

  async function handleFiles(files: FileList | File[] | null) {
    if (!files || files.length === 0) return;
    setError(null);
    if (remaining <= 0) {
      setError(
        `${t("application.attachmentUpload.maxFilesPrefix")}${maxFiles}${t("application.attachmentUpload.maxFilesSuffix")}`,
      );
      return;
    }
    const list = Array.from(files).slice(0, remaining);
    setPendingCount((count) => count + list.length);
    try {
      for (const file of list) {
        try {
          const uploaded = await uploadOne(file);
          if (uploaded) {
            setAttachments((prev) => [...prev, uploaded]);
          }
        } finally {
          setPendingCount((count) => count - 1);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("application.attachmentUpload.genericError"),
      );
    }
  }

  function removeAttachment(index: number) {
    setAttachments((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, position) => position !== index);
    });
  }

  function toInputs(): AttachmentUploadInput[] {
    return attachments.map((attachment) => ({
      objectKey: attachment.objectKey,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
    }));
  }

  return {
    attachments,
    pendingCount,
    uploading,
    remaining,
    error,
    setError,
    fileInputRef,
    handleFiles,
    removeAttachment,
    toInputs,
  };
}
