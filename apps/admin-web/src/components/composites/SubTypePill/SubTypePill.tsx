import type { CampaignSubType } from "@jsure/shared";
import { subTypeLabel } from "@/domains/campaign";
import { useT } from "@/lib/i18n";
import styles from "./SubTypePill.module.css";

const PILL_CLASS: Partial<Record<CampaignSubType, string>> = {
  QOO10: styles.pillQoo10,
  ATCOSME: styles.pillAtcosme,
  LIPS: styles.pillLips,
};

type Props = {
  subType: CampaignSubType;
};

export function SubTypePill({ subType }: Props) {
  const t = useT();
  const label = subTypeLabel(subType, t);
  const cls = PILL_CLASS[subType] ?? "";
  return (
    <span
      className={`${styles.pill} ${cls}`}
      title={label}
      aria-label={label}
    >
      {label}
    </span>
  );
}
