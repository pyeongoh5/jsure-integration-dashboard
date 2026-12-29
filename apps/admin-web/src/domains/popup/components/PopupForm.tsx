import { useState, type ChangeEvent } from "react";
import type { PopupLinkType } from "@jsure/shared";
import {
  fromDateTimeLocalInputValue,
  toDateTimeLocalInputValue,
} from "./popupTransform";
import { CampaignLinkPickerModal } from "./CampaignLinkPickerModal";
import { NoticeLinkPickerModal } from "./NoticeLinkPickerModal";
import type { LinkTargetPickerResult } from "./useLinkPickerCandidates";
import { uploadPopupImage } from "../api";
import { Button, Input, Radio, Switch, Textarea } from "@/components/ui";
import { useT } from "@/lib/i18n";
import styles from "./PopupForm.module.css";

export type PopupFormValue = {
  title: string;
  imageUrl?: string;
  bodyText?: string;
  linkType: PopupLinkType;
  linkUrl?: string;
  campaignId?: string;
  noticeId?: string;
  priority: number;
  isActive: boolean;
  startAt: string;
  endAt: string;
};

type Props = {
  initial?: PopupFormValue;
  /** 수정 모드에서 이미 선택된 campaignId/noticeId 가 가리키는 대상의 표시용 제목 */
  initialLinkTargetTitle?: string | null;
  busy?: boolean;
  error?: string | null;
  submitLabel: string;
  onSubmit: (value: PopupFormValue) => void;
  onCancel: () => void;
};

function defaultStartAt(): string {
  return new Date().toISOString();
}

function defaultEndAt(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString();
}

export function PopupForm({
  initial,
  initialLinkTargetTitle,
  busy = false,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: Props) {
  const t = useT();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [bodyText, setBodyText] = useState(initial?.bodyText ?? "");
  const [linkType, setLinkType] = useState<PopupLinkType>(initial?.linkType ?? "EXTERNAL");
  const [linkUrl, setLinkUrl] = useState(initial?.linkUrl ?? "");
  const [linkTargetId, setLinkTargetId] = useState<string | undefined>(
    initial?.campaignId ?? initial?.noticeId,
  );
  const [linkTargetTitle, setLinkTargetTitle] = useState<string | null>(
    initialLinkTargetTitle ?? null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [priority, setPriority] = useState(initial?.priority ?? 0);
  const [isActive, setIsActive] = useState(initial?.isActive ?? false);
  const [startAt, setStartAt] = useState(initial?.startAt ?? defaultStartAt());
  const [endAt, setEndAt] = useState(initial?.endAt ?? defaultEndAt());

  const [imageUrl, setImageUrl] = useState<string | undefined>(initial?.imageUrl);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  async function handleImageSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImageError(null);
    setImagePreview(URL.createObjectURL(file));
    setImageUploading(true);
    try {
      const result = await uploadPopupImage(file);
      setImageUrl(result.objectKey);
      setImagePreview(result.viewUrl);
    } catch (caught) {
      setImageError(caught instanceof Error ? caught.message : String(caught));
      setImagePreview(null);
    } finally {
      setImageUploading(false);
    }
  }

  function handleLinkTypeChange(next: PopupLinkType) {
    setLinkType(next);
    if (next === "EXTERNAL") {
      setLinkTargetId(undefined);
      setLinkTargetTitle(null);
    } else {
      setLinkUrl("");
    }
  }

  function handlePickerSelect(result: LinkTargetPickerResult) {
    setLinkTargetId(result.id);
    setLinkTargetTitle(result.title);
    setPickerOpen(false);
  }

  function handleSubmit() {
    if (!title.trim()) {
      window.alert(t("domains.popup.form.titleRequired"));
      return;
    }
    if (new Date(startAt) >= new Date(endAt)) {
      window.alert(t("domains.popup.form.endAfterStart"));
      return;
    }
    if (linkType === "EXTERNAL" && !linkUrl.trim()) {
      window.alert(t("domains.popup.form.linkTargetRequired"));
      return;
    }
    if ((linkType === "CAMPAIGN" || linkType === "NOTICE") && !linkTargetId) {
      window.alert(t("domains.popup.form.linkTargetRequired"));
      return;
    }
    if (imageUploading) {
      window.alert(t("domains.popup.form.imageUploadIncomplete"));
      return;
    }
    onSubmit({
      title: title.trim(),
      imageUrl,
      bodyText: bodyText.trim() || undefined,
      linkType,
      linkUrl: linkType === "EXTERNAL" ? linkUrl.trim() : undefined,
      campaignId: linkType === "CAMPAIGN" ? linkTargetId : undefined,
      noticeId: linkType === "NOTICE" ? linkTargetId : undefined,
      priority,
      isActive,
      startAt,
      endAt,
    });
  }

  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <label className={styles.label} htmlFor="popup-title">
          {t("domains.popup.form.titleLabel")}
        </label>
        <Input
          id="popup-title"
          value={title}
          onChange={setTitle}
          maxLength={200}
          placeholder={t("domains.popup.form.titlePlaceholder")}
          disabled={busy}
        />
      </div>

      <div className={styles.row}>
        <span className={styles.label}>{t("domains.popup.form.imageLabel")}</span>
        <div className={styles.imageRow}>
          {imagePreview && <img src={imagePreview} alt="" className={styles.imagePreview} />}
          <div>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleImageSelect}
              disabled={busy || imageUploading}
            />
            <div className={styles.hint}>{t("domains.popup.form.imageHint")}</div>
            {imageError && <div className={styles.error}>{imageError}</div>}
          </div>
        </div>
      </div>

      <div className={styles.row}>
        <label className={styles.label} htmlFor="popup-body">
          {t("domains.popup.form.bodyLabel")}
        </label>
        <Textarea
          id="popup-body"
          value={bodyText}
          onChange={setBodyText}
          placeholder={t("domains.popup.form.bodyPlaceholder")}
          className={styles.textarea}
          disabled={busy}
        />
      </div>

      <div className={styles.row}>
        <span className={styles.label}>{t("domains.popup.form.linkTypeLabel")}</span>
        <div className={styles.radioGroup}>
          <Radio
            name="linkType"
            checked={linkType === "EXTERNAL"}
            onChange={() => handleLinkTypeChange("EXTERNAL")}
            label={t("domains.popup.form.linkTypeExternal")}
            disabled={busy}
          />
          <Radio
            name="linkType"
            checked={linkType === "CAMPAIGN"}
            onChange={() => handleLinkTypeChange("CAMPAIGN")}
            label={t("domains.popup.form.linkTypeCampaign")}
            disabled={busy}
          />
          <Radio
            name="linkType"
            checked={linkType === "NOTICE"}
            onChange={() => handleLinkTypeChange("NOTICE")}
            label={t("domains.popup.form.linkTypeNotice")}
            disabled={busy}
          />
        </div>
      </div>

      {linkType === "EXTERNAL" && (
        <div className={styles.row}>
          <label className={styles.label} htmlFor="popup-link-url">
            {t("domains.popup.form.linkUrlLabel")}
          </label>
          <Input
            id="popup-link-url"
            value={linkUrl}
            onChange={setLinkUrl}
            placeholder={t("domains.popup.form.linkUrlPlaceholder")}
            disabled={busy}
          />
        </div>
      )}

      {(linkType === "CAMPAIGN" || linkType === "NOTICE") && (
        <div className={styles.row}>
          <div className={styles.linkTarget}>
            <span className={styles.linkTargetTitle}>
              {linkTargetTitle ??
                (linkType === "CAMPAIGN"
                  ? t("domains.popup.form.selectCampaign")
                  : t("domains.popup.form.selectNotice"))}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPickerOpen(true)}
              disabled={busy}
            >
              {linkTargetId
                ? t("domains.popup.form.changeSelection")
                : linkType === "CAMPAIGN"
                  ? t("domains.popup.form.selectCampaign")
                  : t("domains.popup.form.selectNotice")}
            </Button>
          </div>
          {linkType === "CAMPAIGN" ? (
            <CampaignLinkPickerModal
              open={pickerOpen}
              onSelect={handlePickerSelect}
              onCancel={() => setPickerOpen(false)}
            />
          ) : (
            <NoticeLinkPickerModal
              open={pickerOpen}
              onSelect={handlePickerSelect}
              onCancel={() => setPickerOpen(false)}
            />
          )}
        </div>
      )}

      <div className={`${styles.row} ${styles.rowInline}`}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="popup-start-at">
            {t("domains.popup.form.startAtLabel")}
          </label>
          <input
            id="popup-start-at"
            type="datetime-local"
            className={styles.input}
            value={toDateTimeLocalInputValue(startAt)}
            onChange={(event) => setStartAt(fromDateTimeLocalInputValue(event.target.value))}
            disabled={busy}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="popup-end-at">
            {t("domains.popup.form.endAtLabel")}
          </label>
          <input
            id="popup-end-at"
            type="datetime-local"
            className={styles.input}
            value={toDateTimeLocalInputValue(endAt)}
            onChange={(event) => setEndAt(fromDateTimeLocalInputValue(event.target.value))}
            disabled={busy}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="popup-priority">
            {t("domains.popup.form.priorityLabel")}
          </label>
          <input
            id="popup-priority"
            type="number"
            className={styles.input}
            value={priority}
            onChange={(event) => setPriority(Number(event.target.value) || 0)}
            disabled={busy}
          />
        </div>
      </div>

      <div className={styles.switchRow}>
        <Switch checked={isActive} onChange={setIsActive} disabled={busy} />
        <span>{t("domains.popup.form.activeLabel")}</span>
      </div>

      {error ? <div className={styles.error}>{error}</div> : null}

      <div className={styles.actions}>
        <Button variant="secondary" size="md" onClick={onCancel} disabled={busy}>
          {t("common.cancel")}
        </Button>
        <Button
          variant="primary"
          size="md"
          onClick={handleSubmit}
          disabled={busy}
          loading={busy}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
