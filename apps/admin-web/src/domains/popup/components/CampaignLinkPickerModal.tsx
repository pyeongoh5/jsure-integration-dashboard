import { useLinkPickerCandidates, type LinkTargetPickerResult } from "./useLinkPickerCandidates";
import { Button, Dialog } from "@/components/ui";
import { useT } from "@/lib/i18n";
import styles from "./CampaignLinkPickerModal.module.css";

type Props = {
  open: boolean;
  onSelect: (result: LinkTargetPickerResult) => void;
  onCancel: () => void;
};

export function CampaignLinkPickerModal({ open, onSelect, onCancel }: Props) {
  const t = useT();
  const { query, setQuery, candidates, filtered } = useLinkPickerCandidates("CAMPAIGN", open);

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={t("domains.popup.form.selectCampaign")}
      className={styles.dialog}
    >
      <input
        type="text"
        className={styles.search}
        placeholder={t("domains.popup.linkPicker.searchPlaceholder")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoFocus
      />
      <div className={styles.grid}>
        {candidates === null ? (
          <div className={styles.empty}>{t("domains.popup.linkPicker.loading")}</div>
        ) : filtered.length === 0 ? (
          <div className={styles.empty}>{t("domains.popup.linkPicker.noResults")}</div>
        ) : (
          filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.card}
              onClick={() => onSelect(item)}
            >
              {item.thumbnailUrl ? (
                <img src={item.thumbnailUrl} alt="" className={styles.thumbnail} />
              ) : (
                <div className={styles.thumbnailEmpty} />
              )}
              <span className={styles.title}>{item.title}</span>
            </button>
          ))
        )}
      </div>
      <div className={styles.footer}>
        <Button variant="secondary" size="md" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </Dialog>
  );
}
