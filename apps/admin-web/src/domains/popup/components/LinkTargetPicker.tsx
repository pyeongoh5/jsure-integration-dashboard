import { useEffect, useMemo, useState } from "react";
import { foldForSearch, type PopupLinkType } from "@jsure/shared";
import { listCampaigns } from "@/domains/campaign";
import { listNotices } from "@/domains/notice";
import { Button, Dialog } from "@/components/ui";
import { useT } from "@/lib/i18n";
import styles from "./LinkTargetPicker.module.css";

export type LinkTargetPickerResult = {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
};

type Props = {
  open: boolean;
  kind: Extract<PopupLinkType, "CAMPAIGN" | "NOTICE">;
  onSelect: (result: LinkTargetPickerResult) => void;
  onCancel: () => void;
};

export function LinkTargetPicker({ open, kind, onSelect, onCancel }: Props) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<LinkTargetPickerResult[] | null>(null);

  useEffect(() => {
    if (!open) {
      setCandidates(null);
      setQuery("");
      return;
    }
    let cancelled = false;
    (async () => {
      if (kind === "CAMPAIGN") {
        const campaigns = await listCampaigns();
        if (!cancelled) {
          setCandidates(
            campaigns.map((c) => ({ id: c.id, title: c.title, thumbnailUrl: c.thumbnailUrl })),
          );
        }
      } else {
        const notices = await listNotices();
        if (!cancelled) setCandidates(notices.items.map((n) => ({ id: n.id, title: n.title })));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, kind]);

  const filtered = useMemo(() => {
    if (!candidates) return [];
    const normalized = foldForSearch(query.trim());
    if (!normalized) return candidates;
    return candidates.filter((item) => foldForSearch(item.title).includes(normalized));
  }, [candidates, query]);

  const title =
    kind === "CAMPAIGN"
      ? t("domains.popup.form.selectCampaign")
      : t("domains.popup.form.selectNotice");

  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      <input
        type="text"
        className={styles.search}
        placeholder={t("domains.popup.linkPicker.searchPlaceholder")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoFocus
      />
      <div className={kind === "CAMPAIGN" ? styles.cardGrid : styles.list}>
        {candidates === null ? (
          <div className={styles.empty}>{t("domains.popup.linkPicker.loading")}</div>
        ) : filtered.length === 0 ? (
          <div className={styles.empty}>{t("domains.popup.linkPicker.noResults")}</div>
        ) : kind === "CAMPAIGN" ? (
          filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.card}
              onClick={() => onSelect(item)}
            >
              {item.thumbnailUrl ? (
                <img src={item.thumbnailUrl} alt="" className={styles.cardThumbnail} />
              ) : (
                <div className={styles.cardThumbnailEmpty} />
              )}
              <span className={styles.cardTitle}>{item.title}</span>
            </button>
          ))
        ) : (
          filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.row}
              onClick={() => onSelect(item)}
            >
              <span>{item.title}</span>
            </button>
          ))
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <Button variant="secondary" size="md" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </Dialog>
  );
}
