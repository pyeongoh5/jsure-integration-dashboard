import { useState } from "react";
import { Button, Dialog, Input, Textarea } from "@/components/ui";
import type { AdminPrizeCreate } from "@/domains/jwin";
import { useT } from "@/lib/i18n";
import { JwinFieldLabel } from "./JwinFieldLabel";
import { summarizeCodeInput } from "./jwinCodeInput";
import styles from "./JwinCampaignTabs.module.css";

type FieldErrors = Partial<Record<"name" | "totalQty" | "codesText", string>>;

type Props = {
  open: boolean;
  onClose: () => void;
  /** 성공하면 null, 실패하면 메시지 */
  onAdd: (body: Omit<AdminPrizeCreate, "campaignId">) => Promise<string | null>;
};

type PrizeType = "PHYSICAL" | "CODE";

/** 경품 추가. 입력 상태는 여기서만 보관한다(CODE_RULES §7 — 부모로 끌어올리지 않음). */
export function PrizeAddDialog({ open, onClose, onAdd }: Props) {
  const t = useT();
  const [type, setType] = useState<PrizeType>("PHYSICAL");
  const [name, setName] = useState("");
  const [totalQty, setTotalQty] = useState("");
  const [codesText, setCodesText] = useState("");
  const [saving, setSaving] = useState(false);
  /** 필드별 에러. 어느 칸이 문제인지 그 자리에서 보여준다. */
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);

  const codeSummary = summarizeCodeInput(codesText);
  // CODE 경품은 수량을 따로 받지 않는다 — 붙여넣은 코드 수가 곧 수량이다
  const quantity = type === "CODE" ? codeSummary.count : Number(totalQty);

  const handleClose = () => {
    setType("PHYSICAL");
    setName("");
    setTotalQty("");
    setCodesText("");
    setSaving(false);
    setErrors({});
    setError(null);
    onClose();
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!name.trim()) next.name = t("jwin.prize.error.nameRequired");
    if (type !== "CODE") {
      if (!Number.isInteger(quantity) || quantity <= 0) {
        next.totalQty = t("jwin.prize.error.quantityInvalid");
      }
      return next;
    }
    if (codeSummary.duplicates.length > 0) {
      next.codesText = t("jwin.prize.error.duplicateCodes", {
        codes: codeSummary.duplicates.slice(0, 3).join(", "),
      });
    } else if (codeSummary.count === 0) {
      next.codesText = t("jwin.prize.error.codesRequired");
    }
    return next;
  };

  const handleSubmit = async () => {
    const invalid = validate();
    if (Object.keys(invalid).length > 0) {
      setErrors(invalid);
      return;
    }
    setSaving(true);
    setError(null);
    const failure = await onAdd({
      type,
      name: name.trim(),
      totalQty: quantity,
      codesText: type === "CODE" ? codesText : undefined,
    });
    setSaving(false);
    if (failure) {
      setError(failure);
      return;
    }
    handleClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      closeOnBackdrop={false}
      title={t("jwin.prize.add")}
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
          <span className={styles.fieldLabel}>{t("jwin.prize.field.type")}</span>
          <div className={styles.typeChoice}>
            <label>
              <input
                type="radio"
                name="prize-type"
                checked={type === "PHYSICAL"}
                onChange={() => setType("PHYSICAL")}
              />{" "}
              {t("jwin.prize.type.physicalOption")}
            </label>
            <label>
              <input
                type="radio"
                name="prize-type"
                checked={type === "CODE"}
                onChange={() => setType("CODE")}
              />{" "}
              {t("jwin.prize.type.codeOption")}
            </label>
          </div>
        </div>

        <div className={styles.field}>
          <JwinFieldLabel required>{t("jwin.prize.field.name")}</JwinFieldLabel>
          <Input value={name} onChange={setName} placeholder={t("jwin.prize.placeholder.name")} />
          {errors.name && <span className={styles.fieldError}>{errors.name}</span>}
        </div>

        {type === "PHYSICAL" && (
          <div className={styles.field}>
            <JwinFieldLabel required>{t("jwin.prize.field.quantity")}</JwinFieldLabel>
            <Input type="number" min={1} value={totalQty} onChange={setTotalQty} placeholder="10" />
            {errors.totalQty && <span className={styles.fieldError}>{errors.totalQty}</span>}
            <span className={styles.fieldHint}>{t("jwin.prize.hint.quantityShare")}</span>
          </div>
        )}

        {type === "CODE" && (
          <div className={styles.field}>
            <JwinFieldLabel required>{t("jwin.prize.field.codes")}</JwinFieldLabel>
            <Textarea
              value={codesText}
              onChange={setCodesText}
              rows={8}
              placeholder={t("jwin.prize.placeholder.codes")}
            />
            {errors.codesText && <span className={styles.fieldError}>{errors.codesText}</span>}
            <span className={styles.fieldHint}>
              {t("jwin.prize.hint.codeCountAuto", { count: codeSummary.count })}
            </span>
            {codeSummary.duplicates.length > 0 && (
              <span className={styles.errorText}>
                {t("jwin.prize.error.duplicateCount", {
                  count: codeSummary.duplicates.length,
                  codes: codeSummary.duplicates.slice(0, 3).join(", "),
                })}
              </span>
            )}
          </div>
        )}

        {error && <span className={styles.errorText}>{error}</span>}
      </div>
    </Dialog>
  );
}
