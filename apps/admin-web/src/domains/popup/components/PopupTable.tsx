import type { AdminTranslationKey } from "@i18n/admin";
import type { PopupRow } from "./popupTransform";
import { ScrollTable } from "@/components/composites";
import { Button, Switch } from "@/components/ui";
import { useT } from "@/lib/i18n";
import styles from "./PopupTable.module.css";

type Props = {
  rows: PopupRow[];
  pendingId: string | null;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string) => void;
};

const STATUS_CLASS: Record<PopupRow["status"], string | undefined> = {
  active: styles.statusActive,
  scheduled: styles.statusScheduled,
  ended: styles.statusEnded,
  inactive: styles.statusInactive,
};

const STATUS_LABEL: Record<PopupRow["status"], AdminTranslationKey> = {
  active: "domains.popup.table.statusActive",
  scheduled: "domains.popup.table.statusScheduled",
  ended: "domains.popup.table.statusEnded",
  inactive: "domains.popup.table.statusInactive",
};

export function PopupTable({ rows, pendingId, onEdit, onDelete, onToggle }: Props) {
  const t = useT();
  if (rows.length === 0) {
    return <div className={styles.empty}>{t("domains.popup.table.empty")}</div>;
  }
  return (
    <ScrollTable>
      <table className={styles.root}>
        <thead>
          <tr>
            <th>{t("domains.popup.table.headerTitle")}</th>
            <th style={{ width: 120 }}>{t("domains.popup.table.headerStatus")}</th>
            <th style={{ width: 90 }}>{t("domains.popup.table.headerActive")}</th>
            <th style={{ width: 280 }}>{t("domains.popup.table.headerPeriod")}</th>
            <th style={{ width: 90 }}>{t("domains.popup.table.headerPriority")}</th>
            <th style={{ width: 120 }}>{t("domains.popup.table.headerAuthor")}</th>
            <th style={{ width: 160 }} aria-label={t("domains.popup.table.actionsAria")} />
          </tr>
        </thead>
        <tbody>
          {rows.map((popup) => (
            <tr key={popup.id} onClick={() => onEdit(popup.id)}>
              <td>{popup.title}</td>
              <td>
                <span className={`${styles.status} ${STATUS_CLASS[popup.status] ?? ""}`}>
                  {t(STATUS_LABEL[popup.status])}
                </span>
              </td>
              <td onClick={(event) => event.stopPropagation()}>
                <Switch
                  checked={popup.isActive}
                  onChange={() => onToggle(popup.id)}
                  disabled={pendingId === popup.id}
                  ariaLabel={t("domains.popup.table.headerActive")}
                />
              </td>
              <td>{popup.periodLabel}</td>
              <td>{popup.priority}</td>
              <td>{popup.authorName}</td>
              <td>
                <div className={styles.actions} onClick={(event) => event.stopPropagation()}>
                  <Button variant="secondary" size="sm" onClick={() => onEdit(popup.id)}>
                    {t("domains.popup.table.edit")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={pendingId === popup.id}
                    onClick={() => onDelete(popup.id)}
                  >
                    {t("domains.popup.table.delete")}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}
