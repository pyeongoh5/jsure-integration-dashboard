import { useState } from "react";
import { Button, Dialog, Input, Textarea } from "@/components/ui";
import type { AdminPostTemplateCreate } from "@/domains/jwin";
import { useT } from "@/lib/i18n";
import { JwinMediaListUpload } from "./JwinMediaListUpload";
import { checkCarouselRatios } from "./carouselRatio";
import styles from "./JwinCampaignTabs.module.css";

const BODY_MAX_LENGTH = 500;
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
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    setLabel("");
    setBodyText("");
    setMediaUrls([]);
    setCardTitle("");
    setSaving(false);
    setError(null);
    onClose();
  };

  const validationError = (): string | null => {
    if (!label.trim()) return t("jwin.postTemplate.error.labelRequired");
    if (!bodyText.trim()) return t("jwin.postTemplate.error.bodyRequired");
    if (bodyText.length > BODY_MAX_LENGTH) {
      return t("jwin.postTemplate.error.bodyTooLong", { max: BODY_MAX_LENGTH });
    }
    if (cardTitle.trim() && mediaUrls.length < 1) {
      return t("jwin.postTemplate.error.cardNeedsImage");
    }
    return null;
  };

  const handleSubmit = async () => {
    const invalid = validationError();
    if (invalid) {
      setError(invalid);
      return;
    }
    if (cardTitle.trim()) {
      const ratioIssue = await checkCarouselRatios(mediaUrls);
      if (ratioIssue) {
        setError(
          ratioIssue === "MISMATCH"
            ? t("jwin.postTemplate.error.cardRatioMismatch")
            : t("jwin.postTemplate.error.cardRatioUnsupported"),
        );
        return;
      }
    }
    setSaving(true);
    setError(null);
    const failure = await onAdd({
      label: label.trim(),
      bodyText,
      mediaUrls,
      cardTitle: cardTitle.trim() || undefined,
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
          <span className={styles.fieldLabel}>{t("jwin.postTemplate.field.label")}</span>
          <Input
            value={label}
            onChange={setLabel}
            placeholder={t("jwin.postTemplate.placeholder.label")}
          />
          <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.label")}</span>
        </div>

        <div className={styles.field}>
          <span className={styles.fieldLabel}>{t("jwin.postTemplate.field.body")}</span>
          <Textarea
            value={bodyText}
            onChange={setBodyText}
            rows={6}
            placeholder={t("jwin.postTemplate.placeholder.body")}
          />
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
          <span className={styles.fieldLabel}>{t("jwin.postTemplate.field.cardTitle")}</span>
          <Input
            value={cardTitle}
            onChange={setCardTitle}
            maxLength={CARD_TITLE_MAX_LENGTH}
          />
          <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.cardTitle")}</span>
        </div>

        <span className={styles.fieldHint}>{t("jwin.postTemplate.hint.period")}</span>

        {error && <span className={styles.errorText}>{error}</span>}
      </div>
    </Dialog>
  );
}
