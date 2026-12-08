import { useState } from "react";
import type { CampaignProductOption } from "@jsure/shared";
import { Button, Checkbox } from "@/components/ui";
import { useT } from "@/lib/i18n";
import styles from "./CampaignForm.module.css";

export type ProductOptionItemError = Partial<Record<"name" | "values", string>>;

type Props = {
  value: CampaignProductOption[];
  onChange: (next: CampaignProductOption[]) => void;
  max?: number;
  disabled?: boolean;
  /** 행 index → 필드별 에러 메시지. 저장이 막힌 이유가 어느 행인지 여기서만 보인다. */
  errors?: Record<number, ProductOptionItemError>;
};

/** "19호, 21호" → ["19호", "21호"]. 빈 조각은 버린다. */
function parseValues(text: string): string[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function ProductOptionsEditor({
  value,
  onChange,
  max = 10,
  disabled,
  errors,
}: Props) {
  const t = useT();
  // 쉼표 입력 중간 상태("21호, ")를 보존하려고 입력 텍스트를 따로 들고 있는다.
  const [valueTexts, setValueTexts] = useState<string[]>(() =>
    value.map((group) => group.values.join(", ")),
  );

  const setName = (index: number, name: string) => {
    const next = value.slice();
    next[index] = { ...next[index]!, name };
    onChange(next);
  };
  const setValues = (index: number, text: string) => {
    const nextTexts = valueTexts.slice();
    nextTexts[index] = text;
    setValueTexts(nextTexts);
    const next = value.slice();
    next[index] = { ...next[index]!, values: parseValues(text) };
    onChange(next);
  };
  const setMultiple = (index: number, multiple: boolean) => {
    const next = value.slice();
    next[index] = { ...next[index]!, multiple };
    onChange(next);
  };
  const removeAt = (index: number) => {
    const nextTexts = valueTexts.slice();
    nextTexts.splice(index, 1);
    setValueTexts(nextTexts);
    const next = value.slice();
    next.splice(index, 1);
    onChange(next);
  };
  const add = () => {
    if (value.length >= max) return;
    setValueTexts([...valueTexts, ""]);
    onChange([...value, { name: "", values: [], multiple: false }]);
  };

  return (
    <div className={styles.urls}>
      {value.length === 0 && (
        <p className={styles.hint}>{t("domains.campaign.productOptions.none")}</p>
      )}
      {value.map((group, index) => {
        const rowError = errors?.[index];
        return (
          <div key={index} className={styles.optionRow}>
            <div className={styles.urlRow}>
              <input
                className={styles.input}
                aria-label={t("domains.campaign.productOptions.nameLabel")}
                placeholder={t("domains.campaign.productOptions.namePlaceholder")}
                value={group.name}
                disabled={disabled}
                aria-invalid={rowError?.name ? true : undefined}
                onChange={(event) => setName(index, event.target.value)}
              />
              <input
                className={styles.input}
                aria-label={t("domains.campaign.productOptions.valuesLabel")}
                placeholder={t("domains.campaign.productOptions.valuesPlaceholder")}
                value={valueTexts[index] ?? group.values.join(", ")}
                disabled={disabled}
                aria-invalid={rowError?.values ? true : undefined}
                onChange={(event) => setValues(index, event.target.value)}
              />
              <Checkbox
                className={styles.optionMultiple}
                checked={group.multiple}
                disabled={disabled}
                onChange={(checked) => setMultiple(index, checked)}
                label={t("domains.campaign.productOptions.multiple")}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeAt(index)}
                disabled={disabled}
                aria-label={t("domains.campaign.productOptions.removeAria", {
                  index: index + 1,
                })}
              >
                {t("domains.campaign.productOptions.remove")}
              </Button>
            </div>
            {rowError && (
              <div className={styles.error}>
                {rowError.name ?? rowError.values}
              </div>
            )}
          </div>
        );
      })}
      <p className={styles.hint}>{t("domains.campaign.productOptions.valuesHint")}</p>
      <Button
        variant="ghost"
        size="sm"
        onClick={add}
        disabled={disabled || value.length >= max}
      >
        {t("domains.campaign.productOptions.add", { count: value.length, max })}
      </Button>
    </div>
  );
}
