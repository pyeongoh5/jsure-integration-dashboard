import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  CampaignBoardFilterSchema,
  type CampaignBoardFilter,
  type CampaignCategory,
  type CampaignStage,
  type CampaignStageCounts,
  type DailyActionAlertKind,
} from "@jsure/shared";
import {
  FilterChip,
  FilterChipBar,
  MultiSelectFilterChip,
  SingleSelectFilterChip,
} from "@/components/composites/FilterChip";
import filterChipStyles from "@/components/composites/FilterChip/FilterChip.module.css";
import { CATEGORY_FILTER_OPTIONS } from "@/domains/application";
import { getStoredUser } from "@/domains/auth";
import { useAdminUserOptions } from "@/domains/campaign";
import { adminUserLabel } from "@/domains/team";
import {
  CampaignBoardTable,
  DailyActionAlerts,
  DailyAlertRemindDialog,
  StagePipelineBar,
  getCampaignBoard,
  getDailyActionAlerts,
  overviewBoardStyles,
} from "@/domains/overview";
import { useT } from "@/lib/i18n";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import styles from "./Overview.module.css";

const EMPTY_STAGE_COUNTS: CampaignStageCounts = {
  OPEN_PENDING: 0,
  IN_PROGRESS: 0,
  INSIGHT_COLLECTING: 0,
  SETTLEMENT_PENDING: 0,
};

/** 담당자 필터의 '내 담당' 항목 키. 요청 직전에 로그인한 어드민 id 로 치환한다. */
const MINE_MANAGER_KEY = "me";
const MAX_VISIBLE_MANAGER_FILTER_LABELS = 2;

const EMPTY_ALERT_COUNTS = {
  postOverdueCount: 0,
  insightOverdueCount: 0,
  deliveryUnconfirmedCount: 0,
  withdrawalPendingCount: 0,
};

export function Overview() {
  const t = useT();
  const user = getStoredUser();
  const [stageFilter, setStageFilter] = useState<CampaignStage | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CampaignCategory | null>(null);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 300);
  const [alertKind, setAlertKind] = useState<DailyActionAlertKind | null>(null);
  const [managerFilter, setManagerFilter] = useState<Set<string>>(() => new Set());
  const [page, setPage] = useState(0);
  const { managers: managerOptions, error: managerOptionsError } =
    useAdminUserOptions();

  const managerFilterOptions = useMemo(
    () => [
      { key: MINE_MANAGER_KEY, label: t("pages.overview.board.managerFilter.mine") },
      ...managerOptions.map((manager) => ({
        key: manager.id,
        label: adminUserLabel(manager),
      })),
    ],
    [managerOptions, t],
  );

  // 필터를 바꾸면 목록이 통째로 달라지므로 항상 첫 페이지부터 보여 준다.
  const changeFilter = (apply: () => void) => {
    setPage(0);
    apply();
  };

  const boardFilter = useMemo<CampaignBoardFilter>(
    () =>
      CampaignBoardFilterSchema.parse({
        stage: stageFilter,
        category: categoryFilter,
        query: debouncedQuery.trim(),
        // '내 담당'은 서버가 모르는 값이라 여기서 로그인 id 로 푼다. 로그인 정보가
        // 없으면 그 항목만 버린다 — 필터 전체를 비우면 오히려 범위가 넓어진다.
        managerIds: [...managerFilter].flatMap((key) => {
          if (key !== MINE_MANAGER_KEY) return [key];
          return user?.id ? [user.id] : [];
        }),
        page,
      }),
    [stageFilter, categoryFilter, debouncedQuery, managerFilter, user?.id, page],
  );

  const boardQuery = useQuery({
    queryKey: ["admin", "overview", "campaign-board", boardFilter],
    queryFn: () => getCampaignBoard(boardFilter),
    staleTime: 30_000,
    // 페이지를 넘길 때 표가 빈 화면으로 깜빡이지 않도록 이전 페이지를 남겨 둔다.
    placeholderData: keepPreviousData,
  });
  const alertsQuery = useQuery({
    queryKey: ["admin", "overview", "daily-alerts"],
    queryFn: getDailyActionAlerts,
    staleTime: 30_000,
  });

  return (
    <div className={styles.ov}>
      <div className={styles.header}>
        <h1 className={styles.title}>
          {t("pages.overview.greeting", { name: user?.name ?? "" })}{" "}
          <span className={styles.wave}>👋</span>
        </h1>
        <p className={styles.subtitle}>{t("pages.overview.subtitle")}</p>
      </div>

      <StagePipelineBar
        counts={boardQuery.data?.stageCounts ?? EMPTY_STAGE_COUNTS}
        selected={stageFilter}
        onSelect={(stage) => changeFilter(() => setStageFilter(stage))}
      />

      <DailyActionAlerts
        counts={alertsQuery.data ?? EMPTY_ALERT_COUNTS}
        onOpenTargets={setAlertKind}
        withdrawalTo="/influencers?withdrawal=PENDING"
      />

      <section className={overviewBoardStyles.boardCard}>
        <header className={overviewBoardStyles.boardHead}>
          <h2 className={overviewBoardStyles.boardTitle}>{t("pages.overview.board.title")}</h2>
          <div className={overviewBoardStyles.boardTools}>
            <FilterChipBar>
              <SingleSelectFilterChip
                emptyLabel={t("domains.application.applicants.categoryFilter.chipEmpty")}
                labelPrefix={t("domains.application.applicants.categoryFilter.prefix")}
                popoverTitle={t("domains.application.applicants.categoryFilter.title")}
                options={CATEGORY_FILTER_OPTIONS.map((option) => ({
                  key: option.key,
                  label: t(option.label),
                }))}
                value={categoryFilter}
                onChange={(category) => changeFilter(() => setCategoryFilter(category))}
              />
              {managerOptionsError ? (
                <FilterChip
                  activeLabel={null}
                  emptyLabel={t("domains.campaign.managers.chipEmpty")}
                  popoverTitle={t("pages.overview.board.managerFilter.title")}
                  renderPopover={() => (
                    <div className={filterChipStyles.popoverEmpty}>
                      {managerOptionsError}
                    </div>
                  )}
                />
              ) : (
                <MultiSelectFilterChip
                  emptyLabel={t("domains.campaign.managers.chipEmpty")}
                  labelPrefix={t("pages.overview.board.managerFilter.prefix")}
                  popoverTitle={t("pages.overview.board.managerFilter.title")}
                  options={managerFilterOptions}
                  value={managerFilter}
                  onChange={(next) => changeFilter(() => setManagerFilter(next))}
                  maxVisibleLabels={MAX_VISIBLE_MANAGER_FILTER_LABELS}
                />
              )}
            </FilterChipBar>
            <div className={overviewBoardStyles.search}>
              <i className="fa-solid fa-magnifying-glass" />
              <input
                type="text"
                placeholder={t("pages.overview.board.searchPlaceholder")}
                value={query}
                onChange={(event) => changeFilter(() => setQuery(event.target.value))}
              />
            </div>
          </div>
        </header>

        {boardQuery.isPending && (
          <div className={overviewBoardStyles.empty}>{t("common.loading")}</div>
        )}
        {boardQuery.isError && (
          <div className={overviewBoardStyles.empty}>{t("pages.overview.loadFailed")}</div>
        )}
        {boardQuery.data && (
          <CampaignBoardTable
            rows={boardQuery.data.rows}
            total={boardQuery.data.total}
            page={page}
            onPageChange={setPage}
          />
        )}
      </section>

      {alertKind && (
        <DailyAlertRemindDialog
          kind={alertKind}
          onClose={() => setAlertKind(null)}
          onSent={() => alertsQuery.refetch()}
        />
      )}
    </div>
  );
}
