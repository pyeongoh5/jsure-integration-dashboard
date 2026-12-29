import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  PopupTable,
  PopupDeleteDialog,
  useAdminPopupsData,
  useAdminPopupMutations,
  toPopupRow,
} from "@/domains/popup";
import { buttonClassNames } from "@/components/ui";
import { useT } from "@/lib/i18n";
import styles from "./Popups.module.css";

export function Popups() {
  const t = useT();
  const navigate = useNavigate();
  const { popups, loading, error, reload } = useAdminPopupsData();
  const { remove, toggle, pendingId } = useAdminPopupMutations({ onMutated: reload });
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const rows = useMemo(() => popups.map((popup) => toPopupRow(popup)), [popups]);

  function handleDelete(id: string) {
    const target = popups.find((popup) => popup.id === id);
    if (!target) return;
    setDeleteTarget({ id: target.id, title: target.title });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const ok = await remove(deleteTarget.id);
    if (ok) setDeleteTarget(null);
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div className={styles.title}>{t("nav.items.popups")}</div>
        <Link
          to="/popups/new"
          className={buttonClassNames({ variant: "primary", size: "md" })}
        >
          {t("pages.popups.newPopup")}
        </Link>
      </div>

      <div className={styles.card}>
        {loading ? (
          <div className={styles.state}>{t("common.loading")}</div>
        ) : error ? (
          <div className={styles.state}>{error}</div>
        ) : (
          <PopupTable
            rows={rows}
            pendingId={pendingId}
            onEdit={(id) => navigate(`/popups/${encodeURIComponent(id)}/edit`)}
            onDelete={handleDelete}
            onToggle={(id) => void toggle(id)}
          />
        )}
      </div>

      <PopupDeleteDialog
        open={deleteTarget !== null}
        title={deleteTarget?.title ?? ""}
        busy={pendingId === deleteTarget?.id}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
