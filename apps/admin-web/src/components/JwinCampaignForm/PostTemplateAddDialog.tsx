import { useState } from "react";
import { Button, Dialog, Input, Textarea } from "@/components/ui";
import type { AdminPostTemplateCreate } from "@/domains/jwin";
import { useT } from "@/lib/i18n";
import { JwinFieldLabel } from "./JwinFieldLabel";
import { JwinMediaListUpload } from "./JwinMediaListUpload";
import { checkCarouselRatios } from "./carouselRatio";
import styles from "./JwinCampaignTabs.module.css";

const BODY_MAX_LENGTH = 500;

type FieldErrors = Partial<Record<"label" | "bodyText" | "cardTitle", string>>;
const CARD_TITLE_MAX_LENGTH = 70;

type Props = {
  open: boolean;
  onClose: () => void;
  onAdd: (body: Omit<AdminPostTemplateCreate, "campaignId">) => Promise<string | null>;
};

export function PostTemplateAddDialog({
  open,
  onClose,
  onAdd,
}: Props) {
  const t = useT();
  const [label, setLabel] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [cardTitle, setCardTitle] = useState("");
  const [saving, setSaving] = useState(false);
  /** 필드별 에러. 어느 칸이 문제인지 그 자리에서 보여준다. */
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    setLabel("");
    setBodyText("");
    setMediaUrls([]);
    setCardTitle("");
    setSaving(false);
    setErrors({});
    setError(null);
    onClose();
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!label.trim()) next.label = t("jwin.postTemplate.error.labelRequired");
    if (!bodyText.trim()) next.bodyText = t("jwin.postTemplate.error.bodyRequired");
    else if (bodyText.length > BODY_MAX_LENGTH) {
      next.bodyText = t("jwin.postTemplate.error.bodyTooLong", { max: BODY_MAX_LENGTH });
    }
    // 캐러셀 헤드라인은 필수다 — 비워 두면 조용히 일반 첨부 포스트로 나간다
    if (!cardTitle.trim()) next.cardTitle = t("jwin.postTemplate.error.cardTitleRequired");
    else if (mediaUrls.length < 1) next.cardTitle = t("jwin.postTemplate.error.cardNeedsImage");
    return next;
  };

  const handleSubmit = async () => {
    const invalid = validate();
    if (Object.keys(invalid).length > 0) {
      setErrors(invalid);
      return;
    }
    const ratioIssue = await checkCarouselRatios(mediaUrls);
    if (ratioIssue) {
      setErrors({
        cardTitle:
          ratioIssue === "MISMATCH"
            ? t("jwin.postTemplate.error.cardRatioMismatch")
            : t("jwin.postTemplate.error.cardRatioUnsupported"),
      });
      return;
    }
    setSaving(true);
    setErrors({});
    setError(null);
    const failure = await onAdd({
      label: label.trim(),
      bodyText,
      mediaUrls,
      cardTitle: cardTitle.trim(),
    });
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    handleClose();
  };

  const counterClassName = [styles.counter, bodyText.length > BODY_MAX_LENGTH ? styles.counterOver : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <Dialog
      open={open}
      closeOnBackdrop={false}
      onClose={handleClose}
      title={t("jwin.postTemplate.add")}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={handleClose} disabled={saving}>
            {t("jwin.common.cancel")}
          </Button>
          <Button variant="primary" size="md" onClick={handleSubmit} disabled={saving}>
            {saving ? t("jwin.prize.action.registering") : t("jwin.prize.action.register")}
          </Button>
        </>
      }
    >
      <div className={styles.dialogBody}>
        <div className={styles.field}>
          <JwinFieldLabel required>{t("jwin.postTemplate.field.label")}</JwinFieldLabel>
          <Input
            value={label}
            onChange={setLabel}
            placeholder={t("jwin.postTemplate.placeholder.label")}
          />
          {errors.label && <span className={styles.fieldError}>{errors.label}</span>}
          <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.label")}</span>
        </div>

        <div className={styles.field}>
          <JwinFieldLabel required>{t("jwin.postTemplate.field.body")}</JwinFieldLabel>
          <Textarea
            value={bodyText}
            onChange={setBodyText}
            rows={6}
            placeholder={t("jwin.postTemplate.placeholder.body")}
          />
          {errors.bodyText && <span className={styles.fieldError}>{errors.bodyText}</span>}
          <span className={counterClassName}>
            {bodyText.length} / {BODY_MAX_LENGTH}
          </span>
          {bodyText.trim().length > 0 && !bodyText.includes("{{LP_URL}}") && (
            <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.lpUrlMissing")}</span>
          )}
        </div>

        <JwinMediaListUpload
          labelKey="jwin.upload.postMedia"
          value={mediaUrls}
          onChange={setMediaUrls}
          disabled={saving}
        />

        <div className={styles.field}>
          <JwinFieldLabel required>{t("jwin.postTemplate.field.cardTitle")}</JwinFieldLabel>
          <Input
            value={cardTitle}
            onChange={setCardTitle}
            maxLength={CARD_TITLE_MAX_LENGTH}
          />
          {errors.cardTitle && <span className={styles.fieldError}>{errors.cardTitle}</span>}
          <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.cardTitle")}</span>
        </div>

        <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.period")}</span>

        {error && <span className={styles.errorText}>{error}</span>}
      </div>
    </Dialog>
  );
}
