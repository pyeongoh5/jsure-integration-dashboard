import { useState } from "react";
import { ScrollTable } from "@/components/composites";
import { IconButton } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { JwinCampaignRow } from "./jwinCampaignTransform";
import { FailedPostsDialog } from "./FailedPostsDialog";
import styles from "./JwinCampaignTable.module.css";

type Props = {
  rows: JwinCampaignRow[];
  onRowClick: (id: string) => void;
  onDelete: (row: JwinCampaignRow) => void;
};

export function JwinCampaignTable({ rows, onRowClick, onDelete }: Props) {
  const [failedTarget, setFailedTarget] = useState<string | null>(null);
  const t = useT();

  if (rows.length === 0) {
    return <div className={styles.empty}>{t("jwin.campaign.empty")}</div>;
  }

  return (
    <>
      <ScrollTable minWidth={880}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{t("jwin.campaign.columns.name")}</th>
            <th>{t("jwin.campaign.columns.slug")}</th>
            <th>{t("jwin.campaign.columns.status")}</th>
            <th>{t("jwin.campaign.columns.period")}</th>
            <th className={styles.num}>{t("jwin.campaign.columns.brands")}</th>
            <th className={styles.num}>{t("jwin.campaign.columns.entries")}</th>
            <th>{t("jwin.campaign.columns.warnings")}</th>
            <th className={styles.num}>{t("jwin.campaign.columns.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={styles.row} onClick={() => onRowClick(row.id)}>
              <td className={styles.brand}>{row.name}</td>
              <td className={styles.mono}>{row.slug}</td>
              <td>
                <span className={`${styles.statusBadge} ${styles[`status_${row.status}`]}`}>
                  {t(`jwin.campaign.status.${row.status}`)}
                </span>
              </td>
              <td className={styles.mono}>{row.period}</td>
              <td className={styles.num}>{row.brandCount}</td>
              <td className={styles.num}>{row.entryCount}</td>
              <td>
                {row.warnings.length === 0 ? (
                  <span className={styles.muted}>{t("jwin.common.dash")}</span>
                ) : (
                  <div className={styles.warnings}>
                    {row.warnings.map((warning) =>
                      // 게시 실패만 상세가 있다 — 누르면 사유를 모달로 보여준다.
                      warning.kind === "failedPosts" ? (
                        <button
                          key={warning.kind}
                          type="button"
                          className={styles.warningButton}
                          onClick={(event) => {
                            event.stopPropagation();
                            setFailedTarget(row.id);
                          }}
                        >
                          <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                          {t(warning.labelKey, warning.labelParams)}
                        </button>
                      ) : (
                        <span key={warning.kind} className={styles.warning}>
                          <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                          {t(warning.labelKey, warning.labelParams)}
                        </span>
                      ),
                    )}
                  </div>
                )}
              </td>
              <td className={styles.num}>
                {/* 행 클릭(상세 이동)과 겹치지 않도록 이벤트 전파를 끊는다. */}
                <IconButton
                  variant="ghost"
                  size="sm"
                  aria-label={t("jwin.campaign.delete")}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(row);
                  }}
                >
                  <i className="fa-solid fa-trash" aria-hidden="true" />
                </IconButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </ScrollTable>

      <FailedPostsDialog campaignId={failedTarget} onClose={() => setFailedTarget(null)} />
    </>
  );
}
