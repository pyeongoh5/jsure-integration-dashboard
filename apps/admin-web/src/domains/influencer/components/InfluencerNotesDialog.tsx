import { useEffect, useState } from "react";
import type { InfluencerNotesResponse } from "@jsure/shared";
import type { AdminTranslationKey } from "@i18n/admin";
import { SegmentedTabs, TagsInput } from "@/components/composites";
import { Switch } from "@/components/ui";
import {
  createInfluencerMemo,
  fetchInfluencerNotes,
  flagInfluencer,
  unflagInfluencer,
  updateInfluencerTags,
} from "../api";
import { formatDateTime } from "../formatDateTime";
import { useInfluencerTags } from "../useInfluencerTags";
import { useT } from "@/lib/i18n";
import { InfluencerHistoryTab } from "./InfluencerHistoryTab";
import { InfluencerProfileTab } from "./InfluencerProfileTab";
import styles from "./InfluencerNotesDialog.module.css";

type NotesState =
  | { kind: "loading" }
  | { kind: "ready"; data: InfluencerNotesResponse }
  | { kind: "error"; message: string };

/** 수기 메모·자동 집계 히스토리·회원 프로필을 나누는 상단 탭. */
type DialogTab = "MEMO" | "HISTORY" | "PROFILE";

const DIALOG_TAB_LABEL: Record<DialogTab, AdminTranslationKey> = {
  MEMO: "domains.influencer.notesDialog.tabMemo",
  HISTORY: "domains.influencer.notesDialog.tabHistory",
  PROFILE: "domains.influencer.notesDialog.tabProfile",
};

const DIALOG_TAB_ORDER: DialogTab[] = ["MEMO", "HISTORY", "PROFILE"];

type Props = {
  influencerId: string;
  influencerName: string;
  currentCampaignId?: string | null;
  onClose: () => void;
  onChanged?: () => void;
  /**
   * 저장된 관리자 태그. 목록을 다시 부르지 않고 호출부가 들고 있는 행만
   * 갈아끼우라는 뜻이다 — 재조회로 갱신하면 뒷단 표가 통째로 깜빡인다.
   */
  onTagsChanged?: (tags: string[]) => void;
};

export function InfluencerNotesDialog({
  influencerId,
  influencerName,
  currentCampaignId,
  onClose,
  onChanged,
  onTagsChanged,
}: Props) {
  const t = useT();
  const [tab, setTab] = useState<DialogTab>("MEMO");
  const [state, setState] = useState<NotesState>({ kind: "loading" });
  const [memoDraft, setMemoDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [savingTags, setSavingTags] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tagSuggestions = useInfluencerTags().map((tag) => tag.label);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    fetchInfluencerNotes(influencerId)
      .then((data) => {
        if (!cancelled) setState({ kind: "ready", data });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message:
            cause instanceof Error
              ? cause.message
              : t("domains.influencer.notesDialog.loadFailed"),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [influencerId]);

  async function handleSubmitMemo() {
    const trimmed = memoDraft.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await createInfluencerMemo(
        influencerId,
        trimmed,
        currentCampaignId ?? null,
      );
      setMemoDraft("");
      setState((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              data: { ...current.data, memos: [created, ...current.data.memos] },
            }
          : current,
      );
      onChanged?.();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("domains.influencer.notesDialog.memoSaveFailed"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTagsChange(nextTags: string[]) {
    if (state.kind !== "ready") return;
    const previousTags = state.data.tags;
    // 칩은 즉시 반영하고, 저장이 실패하면 서버 상태로 되돌린다.
    setState({ kind: "ready", data: { ...state.data, tags: nextTags } });
    setSavingTags(true);
    setError(null);
    try {
      const savedTags = await updateInfluencerTags(influencerId, nextTags);
      setState((current) =>
        current.kind === "ready"
          ? { kind: "ready", data: { ...current.data, tags: savedTags } }
          : current,
      );
      onTagsChanged?.(savedTags);
    } catch (cause) {
      setState((current) =>
        current.kind === "ready"
          ? { kind: "ready", data: { ...current.data, tags: previousTags } }
          : current,
      );
      setError(
        cause instanceof Error
          ? cause.message
          : t("domains.influencer.notesDialog.tagsSaveFailed"),
      );
    } finally {
      setSavingTags(false);
    }
  }

  async function handleToggleFlag() {
    if (state.kind !== "ready") return;
    const currentlyFlagged = state.data.flaggedAt !== null;
    const confirmKey: AdminTranslationKey = currentlyFlagged
      ? "domains.influencer.notesDialog.unflagConfirm"
      : "domains.influencer.notesDialog.flagConfirm";
    const ok = window.confirm(t(confirmKey));
    if (!ok) return;
    setToggling(true);
    setError(null);
    try {
      if (currentlyFlagged) {
        await unflagInfluencer(influencerId);
        setState({
          kind: "ready",
          data: { ...state.data, flaggedAt: null },
        });
      } else {
        const result = await flagInfluencer(influencerId);
        setState({
          kind: "ready",
          data: { ...state.data, flaggedAt: result.flaggedAt },
        });
      }
      onChanged?.();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("domains.influencer.notesDialog.flagUpdateFailed"),
      );
    } finally {
      setToggling(false);
    }
  }

  const flagged = state.kind === "ready" && state.data.flaggedAt !== null;

  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.header}>
          <div>
            <div className={styles.title}>
              {t("domains.influencer.notesDialog.title", { name: influencerName })}
              {flagged && (
                <span className={styles.flaggedBadge}>
                  {t("domains.application.applicants.table.flagged")}
                </span>
              )}
            </div>
            <div className={styles.sub}>
              {t("domains.influencer.notesDialog.subtitle")}
            </div>
          </div>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label={t("common.close")}
          >
            ×
          </button>
        </header>

        {/* 대상외 지정은 탭과 무관한 인플루언서 단위 조작이라 탭 위에 둔다. */}
        <div className={styles.toolbar}>
          <button
            type="button"
            className={`${styles.toolbarBtn} ${flagged ? styles.toolbarBtnUnflag : styles.toolbarBtnDanger}`}
            onClick={handleToggleFlag}
            disabled={toggling || state.kind !== "ready"}
          >
            {flagged
              ? t("domains.influencer.notesDialog.unflag")
              : t("domains.influencer.notesDialog.flag")}
          </button>
        </div>

        {/* 태그도 탭과 무관한 인플루언서 단위 데이터라 탭 위에 둔다. */}
        {state.kind === "ready" && (
          <section className={styles.tagSection}>
            <h3 className={styles.sectionTitle}>
              {t("domains.influencer.notesDialog.tagsTitle")}
            </h3>
            <TagsInput
              value={state.data.tags}
              onChange={handleTagsChange}
              placeholder={t("domains.influencer.notesDialog.tagsPlaceholder")}
              hint={t("domains.influencer.notesDialog.tagsHint")}
              suggestions={tagSuggestions}
              disabled={savingTags}
            />
          </section>
        )}

        <SegmentedTabs
          className={styles.mainTabs}
          items={DIALOG_TAB_ORDER.map((key) => ({
            key,
            label: t(DIALOG_TAB_LABEL[key]),
          }))}
          value={tab}
          onChange={setTab}
        />

        {error && <div className={styles.error}>{error}</div>}

        {tab === "MEMO" && (
          <MemoTab
            state={state}
            memoDraft={memoDraft}
            submitting={submitting}
            onMemoDraftChange={setMemoDraft}
            onSubmitMemo={handleSubmitMemo}
          />
        )}

        {tab === "HISTORY" && <InfluencerHistoryTab influencerId={influencerId} />}
        {tab === "PROFILE" && <InfluencerProfileTab influencerId={influencerId} />}
      </div>
    </div>
  );
}

function MemoTab({
  state,
  memoDraft,
  submitting,
  onMemoDraftChange,
  onSubmitMemo,
}: {
  state: NotesState;
  memoDraft: string;
  submitting: boolean;
  onMemoDraftChange: (value: string) => void;
  onSubmitMemo: () => void;
}) {
  const t = useT();
  // 히스토리 탭과 같은 규칙 — 기본은 최신 1건, 스위치로 전체를 편다.
  const [showAll, setShowAll] = useState(false);

  if (state.kind === "loading") {
    return <div className={styles.timelineEmpty}>{t("common.loading")}</div>;
  }
  if (state.kind === "error") {
    return <div className={styles.error}>{state.message}</div>;
  }
  return (
    <>
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>
          {t("domains.influencer.notesDialog.addMemoTitle")}
        </h3>
        <div className={styles.memoForm}>
          <textarea
            className={styles.memoTextarea}
            value={memoDraft}
            onChange={(event) => onMemoDraftChange(event.target.value)}
            placeholder={t("domains.influencer.notesDialog.memoPlaceholder")}
            maxLength={2000}
          />
          <button
            type="button"
            className={styles.memoSubmit}
            onClick={onSubmitMemo}
            disabled={submitting || memoDraft.trim().length === 0}
          >
            {submitting
              ? t("domains.influencer.notesDialog.saving")
              : t("domains.influencer.notesDialog.addMemoTitle")}
          </button>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitleRow}>
          <h3 className={styles.sectionTitle}>
            {t("domains.influencer.notesDialog.memoListTitle")}
          </h3>
          {state.data.memos.length > 1 && (
            <div className={styles.toggle}>
              <span className={styles.toggleLabel}>
                {t("domains.influencer.notesDialog.expandAll", {
                  count: state.data.memos.length,
                })}
              </span>
              <Switch
                checked={showAll}
                onChange={setShowAll}
                ariaLabel={t("domains.influencer.notesDialog.expandAll", {
                  count: state.data.memos.length,
                })}
              />
            </div>
          )}
        </div>
        {state.data.memos.length === 0 ? (
          <div className={styles.timelineEmpty}>
            {t("domains.influencer.notesDialog.memoEmpty")}
          </div>
        ) : (
          <div className={styles.timeline}>
            {(showAll ? state.data.memos : state.data.memos.slice(0, 1)).map((memo) => (
              <article key={memo.id} className={styles.entry}>
                <div className={styles.entryHeader}>
                  {memo.campaignTitle && (
                    <span className={styles.entryCampaign}>
                      {memo.campaignTitle}
                    </span>
                  )}
                  <span>{formatDateTime(memo.createdAt)}</span>
                  {memo.createdBy && (
                    <span className={styles.entryActor}>
                      {memo.createdBy.name ?? memo.createdBy.id}
                    </span>
                  )}
                </div>
                <div className={styles.entryBody}>{memo.comment}</div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
