import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  APPLICANT_EXPORT_MAX_ROWS,
  parseApplicantFilterParams,
  type ApplicantFilter,
  type CampaignCategory,
  type GenderFilter,
  type Residence,
} from "@jsure/shared";
import {
  ApplicantFilters,
  ApplicantStatusFilter,
  ApplicantTable,
  ApplicantDialogs,
  ApplicationHistoryDialog,
  APPLICANT_STATUS_LABEL,
  applicantsCsvFilename,
  buildApplicantsCsv,
  exportApplicants,
  triggerCsvDownload,
  useApplicantsData,
  useCampaignOptions,
  useApplicantMutations,
  type Applicant,
  type ApplicantStatus,
  type MediaFilterKey,
  type HistoryTarget,
} from "@/domains/application";
import { InfluencerNotesDialog } from "@/domains/influencer";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { ApplicantDetailDialog } from "./ApplicantDetailDialog";
import { ApprovedApplicantsDialog } from "./ApprovedApplicantsDialog";
import styles from "./Applicants.module.css";

/** 진입 URL 의 필터 파라미터. 알 수 없는 값은 shared 파서가 버린다. */
function initialFilterFromUrl(searchParams: URLSearchParams): ApplicantFilter {
  return parseApplicantFilterParams({
    status: searchParams.get("status"),
    overdue: searchParams.get("overdue"),
  });
}

export function Applicants() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const campaignId = searchParams.get("campaignId");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notesTarget, setNotesTarget] = useState<Applicant | null>(null);
  const [historyTarget, setHistoryTarget] = useState<HistoryTarget | null>(null);
  const [mediaFilter, setMediaFilter] = useState<Set<MediaFilterKey>>(
    () => new Set(),
  );
  const [minFollowers, setMinFollowers] = useState<number | null>(null);
  // 대시보드 '오늘 처리할 일' 카드에서 넘어올 때 상태·기한 초과 필터를 미리
  // 적용한다. 진입 시점에만 읽는다 — 이후 칩 조작은 URL 과 무관한 화면 상태다.
  const [statusFilter, setStatusFilter] = useState<Set<ApplicantStatus>>(
    () => new Set(initialFilterFromUrl(searchParams).viewStatuses),
  );
  const [overdueOnly, setOverdueOnly] = useState(
    () => initialFilterFromUrl(searchParams).overdueOnly,
  );
  const [categoryFilter, setCategoryFilter] =
    useState<CampaignCategory | null>(null);
  const [tagFilter, setTagFilter] = useState<Set<string>>(() => new Set());
  const [residenceFilter, setResidenceFilter] = useState<Residence | null>(null);
  const [genderFilter, setGenderFilter] = useState<GenderFilter | null>(null);
  const [detailTarget, setDetailTarget] = useState<Applicant | null>(null);
  const [query, setQuery] = useState("");
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [csvPending, setCsvPending] = useState(false);
  const [csvMessage, setCsvMessage] = useState<string | null>(null);

  const qc = useQueryClient();
  const debouncedQuery = useDebouncedValue(query, 300);

  // 서버 필터 조건. 목록과 CSV 가 같은 값을 쓰므로 둘의 결과가 어긋날 수 없다.
  // Set 은 정렬해서 담는다 — 선택 순서가 달라도 같은 쿼리로 취급하기 위해.
  const filter = useMemo<ApplicantFilter>(
    () => ({
      campaignId,
      mediaKeys: [...mediaFilter].sort(),
      viewStatuses: [...statusFilter].sort(),
      category: categoryFilter,
      minFollowers,
      tagIds: [...tagFilter].sort(),
      residence: residenceFilter,
      gender: genderFilter,
      query: debouncedQuery.trim(),
      overdueOnly,
    }),
    [
      campaignId,
      mediaFilter,
      statusFilter,
      categoryFilter,
      minFollowers,
      tagFilter,
      residenceFilter,
      genderFilter,
      debouncedQuery,
      overdueOnly,
    ],
  );

  const {
    state,
    applicants,
    total,
    hasMore,
    loadingMore,
    loadMore,
    reload,
    patchInfluencerTags,
  } =
    useApplicantsData(filter);
  const {
    campaignOptions,
    campaignTitleById,
    loaded: campaignsLoaded,
  } = useCampaignOptions();
  const mutations = useApplicantMutations(() => {
    reload();
    qc.invalidateQueries({ queryKey: ["applications-applied-count"] });
  });

  const setCampaignId = (id: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("campaignId", id);
    else next.delete("campaignId");
    setSearchParams(next);
  };

  // 목록 끝 감시자가 보이면 다음 페이지를 이어 붙인다. 감시자는 테이블의 스크롤
  // 컨테이너 안에 렌더되고(ApplicantTable footer), root 도 그 컨테이너로 잡는다.
  // 바깥에 두면 항상 화면에 보여 스크롤 없이도 계속 다음 페이지를 불러온다.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  // 콜백은 ref 로 갈아끼운다. loadMore 를 의존성에 두면 페치 상태가 토글될 때마다
  // 감시자가 재등록되고, 이미 보이는 감시 영역에 대해 콜백이 즉시 다시 울려
  // 페이지가 연달아 요청된다. 재등록은 행이 늘어난 뒤 한 번만 —
  // 목록이 화면을 다 못 채웠을 때 다음 페이지를 이어 받기 위해.
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { root: node.closest("[data-scroll-root]"), rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, applicants.length]);

  const handleCsvDownload = useCallback(async () => {
    setCsvPending(true);
    setCsvMessage(null);
    try {
      // 화면에 불러온 페이지가 아니라 필터에 걸린 응모 전체를 받아온다.
      const response = await exportApplicants(filter);
      if (response.rows.length === 0) {
        setCsvMessage(t("pages.applicants.csvEmpty"));
        return;
      }
      triggerCsvDownload(
        applicantsCsvFilename(),
        buildApplicantsCsv(response.rows),
      );
      if (response.truncated) {
        setCsvMessage(
          t("pages.applicants.csvTruncated", {
            count: APPLICANT_EXPORT_MAX_ROWS,
          }),
        );
      }
    } catch (cause) {
      setCsvMessage(
        cause instanceof Error
          ? cause.message
          : t("pages.applicants.csvFailed"),
      );
    } finally {
      setCsvPending(false);
    }
  }, [filter, t]);

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div className={styles.headerMain}>
          <h1 className={styles.title}>{t("pages.applicants.title")}</h1>
          <p className={styles.subtitle}>
            {state.kind === "ready"
              ? t("common.itemCount", { count: total })
              : t("common.loading")}
          </p>
        </div>
        <div className={styles.headerActions}>
          <Button
            variant="secondary"
            size="md"
            onClick={handleCsvDownload}
            disabled={csvPending || state.kind !== "ready" || total === 0}
            iconLeft={<i className="fa-solid fa-file-csv" aria-hidden="true" />}
          >
            {csvPending
              ? t("pages.applicants.csvDownloading")
              : t("pages.applicants.csvDownload")}
          </Button>
          <Button
            variant="success"
            size="md"
            onClick={() => setDownloadOpen(true)}
            iconLeft={<i className="fa-solid fa-list" aria-hidden="true" />}
          >
            {t("pages.applicants.viewApprovedList")}
          </Button>
        </div>
      </div>

      {csvMessage && <div className={styles.mutationError}>{csvMessage}</div>}

      <div className={styles.filterBar}>
        <ApplicantFilters
          campaignId={campaignId}
          campaignLabel={
            campaignId ? (campaignTitleById.get(campaignId) ?? null) : null
          }
          campaignsLoaded={campaignsLoaded}
          campaignOptions={campaignOptions}
          onCampaignChange={setCampaignId}
          mediaFilter={mediaFilter}
          onMediaChange={setMediaFilter}
          minFollowers={minFollowers}
          onMinFollowersChange={setMinFollowers}
          category={categoryFilter}
          onCategoryChange={setCategoryFilter}
          tagFilter={tagFilter}
          onTagFilterChange={setTagFilter}
          residence={residenceFilter}
          onResidenceChange={setResidenceFilter}
          gender={genderFilter}
          onGenderChange={setGenderFilter}
        />
        <ApplicantStatusFilter
          value={statusFilter}
          onChange={setStatusFilter}
          overdueOnly={overdueOnly}
          onOverdueOnlyChange={setOverdueOnly}
        />
        <div className={styles.searchSpacer} />
        <div className={styles.search}>
          <i className="fa-solid fa-magnifying-glass" />
          <input
            type="text"
            placeholder={t("pages.applicants.searchPlaceholder")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {state.kind === "loading" ? (
        <div className={styles.card}>
          <div className={styles.empty}>{t("common.loading")}</div>
        </div>
      ) : state.kind === "error" ? (
        <div className={styles.card}>
          <div className={styles.empty}>{state.message}</div>
        </div>
      ) : (
        <>
          <ApplicantTable
            items={applicants}
            selected={selected}
            onToggleAll={(checked) =>
              setSelected(
                checked
                  ? new Set(applicants.map((applicant) => applicant.id))
                  : new Set(),
              )
            }
            onToggleOne={(id) =>
              setSelected((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onApprove={mutations.openApprove}
            onReject={mutations.openReject}
            onUndo={mutations.openUndo}
            onShip={mutations.openShip}
            onDeliver={mutations.openDeliver}
            onForceCancel={mutations.openForceCancel}
            onMemo={setNotesTarget}
            onDetail={setDetailTarget}
            onHistory={(applicant) =>
              setHistoryTarget({
                applicationId: applicant.id,
                campaignTitle: applicant.campaign,
                influencerName: applicant.name,
                statusLabel: t(APPLICANT_STATUS_LABEL[applicant.status]),
              })
            }
            footer={
              hasMore ? (
                <div ref={sentinelRef} className={styles.loadMore}>
                  {loadingMore ? t("pages.applicants.loadingMore") : ""}
                </div>
              ) : null
            }
          />
        </>
      )}

      <ApplicantDialogs
        pending={mutations.pending}
        mutating={mutations.mutating}
        error={mutations.error}
        onConfirm={mutations.confirm}
        onCancel={mutations.cancel}
      />

      {notesTarget && (
        <InfluencerNotesDialog
          influencerId={notesTarget.influencerId}
          influencerName={notesTarget.name}
          currentCampaignId={notesTarget.campaignId}
          onClose={() => setNotesTarget(null)}
          onChanged={reload}
          onTagsChanged={(tags) =>
            patchInfluencerTags(notesTarget.influencerId, tags)
          }
        />
      )}

      {downloadOpen && (
        <ApprovedApplicantsDialog onClose={() => setDownloadOpen(false)} />
      )}

      {detailTarget && (
        <ApplicantDetailDialog
          applicant={detailTarget}
          onClose={() => setDetailTarget(null)}
        />
      )}

      {historyTarget && (
        <ApplicationHistoryDialog
          target={historyTarget}
          onClose={() => setHistoryTarget(null)}
        />
      )}
    </div>
  );
}
