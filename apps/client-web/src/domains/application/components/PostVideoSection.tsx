import { useState } from "react";
import {
  allowedContentTypesForAttachmentKind,
  isImageContentType,
  MAX_POST_VIDEOS,
  POST_VIDEO_MAX_BYTES,
  type Attachment,
  type PostVideoUploadInput,
} from "@jsure/shared";
import { t } from "@i18n";
import {
  toUploadedAttachments,
  useAttachmentUpload,
} from "../hooks/useAttachmentUpload";
import styles from "./InsightSubmitForm.module.css";

const MAX_MB = POST_VIDEO_MAX_BYTES / 1024 / 1024;
// 파일 선택창 필터는 서버 검증과 같은 표를 본다 — 둘이 어긋나면 고를 수는 있는데
// 올리면 거절되는 파일이 생긴다.
const ACCEPT = allowedContentTypesForAttachmentKind("POST_VIDEO").join(","); // new

interface UploaderOptions {
  applicationId: string;
  /** 이미 제출한 동영상 — 재제출 때 다시 올리지 않아도 되도록 되살린다. */
  initial: Attachment[];
}

export type PostVideoUploader = ReturnType<typeof useAttachmentUpload>;

/**
 * 2차 광고용 동영상 업로더. 캠페인에서 `videoSubmissionEnabled` 가 켜진 경우에만
 * 투고 URL 입력란 아래에 노출된다. 업로드 상태는 호출부(폼)가 들고 있어야
 * 제출 시점에 objectKey 목록을 꺼낼 수 있으므로, 훅은 밖에서 만들어 넘긴다.
 */
export function PostVideoSection({
  upload,
  disabled,
}: {
  upload: PostVideoUploader;
  disabled: boolean;
}) {
  const [dragOver, setDragOver] = useState(false);
  const busy = disabled || upload.uploading;
  const full = upload.remaining <= 0;

  function openPicker() {
    if (busy || full) return;
    upload.fileInputRef.current?.click();
  }

  return (
    <div className={styles.section}>
      <div className={styles.sectionTitle}>
        {t("application.postVideo.title")}
      </div>
      <div className={styles.sectionHint}>
        {t("application.postVideo.hintPrefix")}
        {MAX_POST_VIDEOS}
        {t("application.postVideo.hintMiddle")}
        {MAX_MB}
        {t("application.postVideo.hintSuffix")}
      </div>

      <div
        className={`${styles.dropzone} ${dragOver ? styles.dropzoneDrag : ""} ${
          busy || full ? styles.dropzoneDisabled : ""
        }`}
        onClick={openPicker}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy && !full) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          if (!busy && !full) void upload.handleFiles(event.dataTransfer.files);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPicker();
          }
        }}
      >
        <i className={`${styles.dropzoneIcon} fa-solid fa-photo-film`} /> {/* new */}
        <div className={styles.dropzoneMain}>
          {upload.uploading
            ? t("application.attachmentUpload.uploading")
            : full
              ? t("application.attachmentUpload.limitReached")
              : t("application.postVideo.dropzoneMain")}
        </div>
        <div className={styles.dropzoneSub}>
          {upload.attachments.length}/{MAX_POST_VIDEOS}{" "}
          {t("application.attachmentUpload.unitSuffix")}
        </div>
        <input
          ref={upload.fileInputRef}
          className={styles.dropzoneHiddenInput}
          type="file"
          accept={ACCEPT} // new
          multiple
          disabled={busy || full}
          onChange={(event) => {
            void upload.handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {upload.error && <div className={styles.error}>{upload.error}</div>}

      {(upload.attachments.length > 0 || upload.pendingCount > 0) && (
        <div className={styles.videoList}>
          {upload.attachments.map((attachment, index) => (
            <div key={attachment.objectKey} className={styles.videoItem}>
              {/* 올린 파일이 맞는지 바로 확인할 수 있게 사진은 그대로, 동영상은 플레이어로. */}
              {isImageContentType(attachment.contentType) ? ( // new
                <img src={attachment.previewUrl} className={styles.video} alt="" />
              ) : (
                <video
                  src={attachment.previewUrl}
                  className={styles.video}
                  controls
                  preload="metadata"
                />
              )}
              <button
                type="button"
                className={styles.tileRemove}
                onClick={() => upload.removeAttachment(index)}
                disabled={busy}
                aria-label={t("application.attachmentUpload.removeAriaLabel")}
              >
                ×
              </button>
            </div>
          ))}
          {Array.from({ length: upload.pendingCount }).map((_, index) => (
            <div key={`pending-${index}`} className={styles.videoPending}>
              {t("application.attachmentUpload.uploading")}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 폼에서 동영상 업로드 상태를 만들 때 쓰는 훅 — kind·개수 제한을 한곳에 묶는다.
 * 공용 첨부 훅은 이미지 MIME 으로 타입이 좁혀져 있으므로, 동영상 MIME 으로
 * 되돌리는 변환도 여기서만 한다 (kind 가 POST_VIDEO 라 실제 값은 항상 동영상이다).
 */
export function usePostVideoUpload({
  applicationId,
  initial,
}: UploaderOptions) {
  const upload = useAttachmentUpload({
    applicationId,
    kind: "POST_VIDEO",
    maxFiles: MAX_POST_VIDEOS,
    initial: toUploadedAttachments(initial, "POST_VIDEO"),
  });
  return {
    ...upload,
    toVideoInputs: (): PostVideoUploadInput[] =>
      upload.toInputs() as unknown as PostVideoUploadInput[],
  };
}
