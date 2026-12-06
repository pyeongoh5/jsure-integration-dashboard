import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { ScrollTable } from "@/components/composites";
import { fetchFailedPosts, type AdminFailedPost } from "@/domains/jwin";
import { useT } from "@/lib/i18n";
import styles from "./JwinCampaignTable.module.css";

type State =
  | { kind: "loading" }
  | { kind: "ready"; posts: AdminFailedPost[] }
  | { kind: "error"; message: string };

type Props = {
  /** null 이면 닫힌 상태. 시즌 단위로 조회한다. */
  campaignId: string | null;
  /** 참여 브랜드 화면에서 열 때 — 그 브랜드의 실패만 보여준다. */
  brandCampaignId?: string;
  onClose: () => void;
};

/** UTC ISO → "12/06 10:40" (JST) */
function shortJst(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(shifted.getUTCMonth() + 1)}/${pad(shifted.getUTCDate())} ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}

/**
 * 게시 실패 상세. 목록의 "게시 실패 N건" 경고를 눌렀을 때 뜬다 —
 * 건수만으로는 브랜드 재연동이 필요한지 X 쪽 장애였는지 가릴 수 없다.
 */
export function FailedPostsDialog({ campaignId, brandCampaignId, onClose }: Props) {
  const t = useT();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    setState({ kind: "loading" });
    fetchFailedPosts(campaignId)
      .then((response) => {
        if (cancelled) return;
        const posts = brandCampaignId
          ? response.failedPosts.filter((post) => post.brandCampaignId === brandCampaignId)
          : response.failedPosts;
        setState({ kind: "ready", posts });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message:
            error instanceof Error ? error.message : t("jwin.failedPosts.loadFailed"),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, brandCampaignId, t]);

  return (
    <Dialog
      open={campaignId !== null}
      onClose={onClose}
      title={t("jwin.failedPosts.title")}
      footer={
        <Button variant="secondary" size="md" onClick={onClose}>
          {t("jwin.common.close")}
        </Button>
      }
    >
      <p className={styles.failedPostsHint}>{t("jwin.failedPosts.hint")}</p>

      {state.kind === "loading" && <div className={styles.empty}>{t("jwin.common.loading")}</div>}
      {state.kind === "error" && <div className={styles.errorText}>{state.message}</div>}
      {state.kind === "ready" && state.posts.length === 0 && (
        <div className={styles.empty}>{t("jwin.failedPosts.empty")}</div>
      )}

      {state.kind === "ready" && state.posts.length > 0 && (
        <ScrollTable minWidth={720}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t("jwin.failedPosts.columns.brand")}</th>
                <th>{t("jwin.failedPosts.columns.scheduledAt")}</th>
                <th>{t("jwin.failedPosts.columns.attempts")}</th>
                <th>{t("jwin.failedPosts.columns.reason")}</th>
              </tr>
            </thead>
            <tbody>
              {state.posts.map((post) => (
                <tr key={post.id}>
                  <td>{post.brandName}</td>
                  <td>{shortJst(post.scheduledAt)}</td>
                  <td>{post.attempts}</td>
                  {/* 사유는 X 가 돌려준 원문이라 길다 — 줄바꿈을 살려 통째로 보여준다. */}
                  <td className={styles.failedPostReason}>
                    {post.lastError ?? t("jwin.common.dash")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      )}
    </Dialog>
  );
}
