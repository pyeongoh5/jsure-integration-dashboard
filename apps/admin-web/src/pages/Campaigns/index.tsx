import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { foldForSearch, formatRewardRange, type CampaignResponse } from "@jsure/shared";
import { Card } from "@/components/composites/Card";
import {
  FilterChip,
  FilterChipBar,
  MultiSelectFilterChip,
  SingleSelectFilterChip,
} from "@/components/composites/FilterChip";
import filterChipStyles from "@/components/composites/FilterChip/FilterChip.module.css";
import { Button } from "@/components/ui";
import { getStoredUser } from "@/domains/auth";
import {
  CampaignCardTitle,
  CampaignCardBody,
  CampaignCardFooter,
  CampaignActionsMenu,
  BulkAssignManagersDialog,
  BumpCampaignDialog,
  CloseCampaignDialog,
  DeleteCampaignDialog,
  HideCampaignDialog,
  UnhideCampaignDialog,
  listCampaigns,
  campaignFormStyles,
  useAdminUserOptions,
} from "@/domains/campaign";
import type { Campaign, CampaignCategory, CampaignStatus } from "@/domains/campaign";
import { matchesManagerFilter, parseManagerFilter } from "@/domains/campaign/managerFilter";
import { CATEGORY_FILTER_OPTIONS } from "@/domains/application";
import { adminUserLabel } from "@/domains/team";
import { translate, type AdminTranslationKey } from "@i18n/admin";
import { getStoredLanguage, useT } from "@/lib/i18n";
import { ApprovedApplicantsDialog } from "../Applicants/ApprovedApplicantsDialog";
import { useDebouncedValue } from "../../lib/useDebouncedValue";
import styles from "./Campaigns.module.css";

const MANAGER_PARAM = "manager";
const MINE_MANAGER_KEY = "me";
const MAX_VISIBLE_MANAGER_FILTER_LABELS = 2;

type StatusFilterKey = "all" | CampaignStatus;

const STATUS_FILTER_CHIP_OPTIONS: readonly {
  key: CampaignStatus;
  label: AdminTranslationKey;
}[] = [
  { key: "recruit", label: "domains.campaign.status.recruit" },
  { key: "full", label: "domains.campaign.status.full" },
  { key: "done", label: "domains.campaign.status.done" },
  { key: "draft", label: "domains.campaign.status.draft" },
  { key: "hidden", label: "domains.campaign.status.hidden" },
];

const STATUS_PARAM = "status";
const CATEGORY_PARAM = "category";

function isStatusFilterKey(value: string | null): value is StatusFilterKey {
  return (
    value === "all" ||
    value === "recruit" ||
    value === "full" ||
    value === "done" ||
    value === "draft" ||
    value === "hidden"
  );
}

function isCategory(value: string | null): value is CampaignCategory {
  return (
    value === "SNS" ||
    value === "FAKE_PURCHASE" ||
    value === "SIMPLE_REVIEW" ||
    value === "SURVEY"
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

function daysUntil(endIso: string, now: Date): number {
  const end = new Date(endIso);
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY_MS));
}

function formatDateRange(startYmd: string, endYmd: string): string {
  const fmt = (s: string) => {
    const [, m, d] = s.split("-");
    return `${Number(m)}/${Number(d)}`;
  };
  return `${fmt(startYmd)} — ${fmt(endYmd)}`;
}

function formatUpdatedAt(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toCard(c: CampaignResponse, now: Date): Campaign {
  const status = c.status; // 상태·정렬은 서버가 계산해 내려준다.
  // 단순 리뷰는 응모자가 전 서브타입에 동시 응모하므로 정원은 합이 아니라 단일값(전 서브타입 동일).
  const capacity =
    c.category === "SIMPLE_REVIEW"
      ? c.recruits.reduce((max, r) => Math.max(max, r.recruitCount), 0)
      : c.recruits.reduce((sum, r) => sum + r.recruitCount, 0);
  return {
    id: c.id,
    brand: "",
    name: c.title,
    tags: c.tags,
    description: stripHtml(c.productSummary),
    category: c.category,
    status,
    isRestricted: c.audienceMode === "RESTRICTED",
    thumbIcon: "📋",
    thumbnailUrl: c.thumbnailUrl,
    period: formatDateRange(c.recruitStartDate, c.recruitEndDate),
    // 개별보수(PER_SUBTYPE)는 c.rewardJpy 가 0 이고 실제 보수가 recruit/옵션에 있다.
    reward: formatRewardRange(c),
    approved: c.approvedCount,
    applied: c.appliedCount,
    viewers: c.viewerCount,
    capacity,
    dday: daysUntil(c.recruitEndAt, now),
    updatedAt: c.updatedAt,
    recruits: c.recruits.map((r) => ({
      subType: r.subType,
      minFollowers: r.minFollowers,
      subTypeOptions: r.subTypeOptions,
    })),
    managers: c.managers,
  };
}

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; campaigns: CampaignResponse[] }
  | { kind: "error"; message: string };

export function Campaigns() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [openMenu, setOpenMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [approvedListCampaignId, setApprovedListCampaignId] = useState<string | null>(null);
  const [bumpTargetId, setBumpTargetId] = useState<string | null>(null);
  const [closeTargetId, setCloseTargetId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [hideTargetId, setHideTargetId] = useState<string | null>(null);
  const [unhideTargetId, setUnhideTargetId] = useState<string | null>(null);
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const currentAdminUserId = getStoredUser()?.id ?? null;
  const { managers: managerOptions, error: managerOptionsError } = useAdminUserOptions();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      // 검색창 등 입력 중에는 Esc 가 입력 취소 용도이지 선택 해제가 아니다.
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      // 일괄 지정 다이얼로그·ConfirmDialog·액션 메뉴 등 모달이 떠 있으면 Esc 는 그
      // 모달이 처리한다 — 여기서 먼저 선택을 지우면 모달을 취소하고 돌아왔을 때
      // 선택이 이미 사라져 있다.
      const anyModalOpen =
        bulkAssignOpen ||
        openMenu !== null ||
        approvedListCampaignId !== null ||
        bumpTargetId !== null ||
        closeTargetId !== null ||
        deleteTargetId !== null ||
        hideTargetId !== null ||
        unhideTargetId !== null;
      if (anyModalOpen) return;
      setSelectedIds(new Set());
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    bulkAssignOpen,
    openMenu,
    approvedListCampaignId,
    bumpTargetId,
    closeTargetId,
    deleteTargetId,
    hideTargetId,
    unhideTargetId,
  ]);

  const toggleSelected = (campaignId: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(campaignId)) next.delete(campaignId);
      else next.add(campaignId);
      return next;
    });
  };

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    listCampaigns({ includeDrafts: true })
      .then((campaigns) => {
        if (!cancelled) setState({ kind: "ready", campaigns });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message:
            err instanceof Error
              ? err.message
              : translate("domains.campaign.errors.loadFailed", getStoredLanguage()),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const rawStatus = searchParams.get(STATUS_PARAM);
  const statusFilter: StatusFilterKey = isStatusFilterKey(rawStatus) ? rawStatus : "all";
  const rawCategory = searchParams.get(CATEGORY_PARAM);
  const categoryFilter: CampaignCategory | null = isCategory(rawCategory) ? rawCategory : null;

  const setStatusFilter = (key: StatusFilterKey) => {
    const next = new URLSearchParams(searchParams);
    if (key === "all") next.delete(STATUS_PARAM);
    else next.set(STATUS_PARAM, key);
    setSearchParams(next);
  };

  const setCategoryFilter = (value: CampaignCategory | null) => {
    const next = new URLSearchParams(searchParams);
    if (value === null) next.delete(CATEGORY_PARAM);
    else next.set(CATEGORY_PARAM, value);
    setSearchParams(next);
  };

  const rawManager = searchParams.get(MANAGER_PARAM);
  const managerFilter = useMemo(() => parseManagerFilter(rawManager), [rawManager]);

  const setManagerFilter = (value: Set<string>) => {
    const next = new URLSearchParams(searchParams);
    if (value.size === 0) next.delete(MANAGER_PARAM);
    else next.set(MANAGER_PARAM, Array.from(value).join(","));
    setSearchParams(next);
  };

  const managerFilterOptions = useMemo(
    () => [
      { key: MINE_MANAGER_KEY, label: t("pages.campaigns.managerFilter.mine") },
      ...managerOptions.map((manager) => ({ key: manager.id, label: adminUserLabel(manager) })),
    ],
    [managerOptions, t],
  );

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 300);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [statusFilter, categoryFilter, debouncedQuery, managerFilter]);

  const cards = useMemo(() => {
    if (state.kind !== "ready") return [];
    const now = new Date();
    return state.campaigns.map((c) => toCard(c, now));
  }, [state]);

  const filtered = useMemo(() => {
    const q = foldForSearch(debouncedQuery.trim());
    // 정렬은 서버가 이미 적용(모집중→임시저장→모집 완료→모집 종료). 여기선 필터만.
    return cards.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (categoryFilter !== null && c.category !== categoryFilter) return false;
      if (q && !foldForSearch(`${c.brand} ${c.name}`).includes(q)) return false;
      if (
        !matchesManagerFilter(
          c.managers.map((manager) => manager.id),
          managerFilter,
          currentAdminUserId,
        )
      )
        return false;
      return true;
    });
  }, [cards, statusFilter, categoryFilter, debouncedQuery, managerFilter, currentAdminUserId]);

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <h1 className={styles.title}>{t("nav.items.campaigns")}</h1>
        <p className={styles.subtitle}>{t("pages.campaigns.subtitle")}</p>
      </div>

      <div className={styles.toolbar}>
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
            onChange={setCategoryFilter}
          />
          <SingleSelectFilterChip
            emptyLabel={t("domains.application.applicants.statusFilter.chipEmpty")}
            labelPrefix={t("domains.application.applicants.statusFilter.prefix")}
            popoverTitle={t("pages.campaigns.statusFilterTitle")}
            options={STATUS_FILTER_CHIP_OPTIONS.map((option) => ({
              key: option.key,
              label: t(option.label),
            }))}
            value={statusFilter === "all" ? null : statusFilter}
            onChange={(value) => setStatusFilter(value ?? "all")}
          />
          {managerOptionsError ? (
            <FilterChip
              activeLabel={null}
              emptyLabel={t("domains.campaign.managers.chipEmpty")}
              popoverTitle={t("pages.campaigns.managerFilter.title")}
              renderPopover={() => (
                <div className={filterChipStyles.popoverEmpty}>{managerOptionsError}</div>
              )}
            />
          ) : (
            <MultiSelectFilterChip
              emptyLabel={t("domains.campaign.managers.chipEmpty")}
              labelPrefix={t("pages.campaigns.managerFilter.prefix")}
              popoverTitle={t("pages.campaigns.managerFilter.title")}
              options={managerFilterOptions}
              value={new Set(managerFilter)}
              onChange={setManagerFilter}
              maxVisibleLabels={MAX_VISIBLE_MANAGER_FILTER_LABELS}
            />
          )}
        </FilterChipBar>
        <div className={styles.search}>
          <i className="fa-solid fa-magnifying-glass" />
          <input
            placeholder={t("pages.campaigns.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className={styles.toolbarActions}>
          {selectedIds.size > 0 && (
            <Button variant="secondary" size="md" onClick={() => setBulkAssignOpen(true)}>
              {t("pages.campaigns.bulkAssign.button", { count: selectedIds.size })}
            </Button>
          )}
          <Button variant="primary" size="md" onClick={() => navigate("/campaigns/new")}>
            {t("pages.campaigns.newCampaign")}
          </Button>
        </div>
      </div>

      {state.kind === "loading" ? (
        <div className={styles.empty}>{t("common.loading")}</div>
      ) : state.kind === "error" ? (
        <div className={styles.empty}>
          {state.message}{" "}
          <button
            type="button"
            className={`${campaignFormStyles.btn} ${campaignFormStyles.btnGhost}`}
            onClick={() => setReloadKey((k) => k + 1)}
          >
            {t("common.retry")}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>{t("pages.campaigns.emptyFiltered")}</div>
      ) : (
        <div className={styles.list}>
          {filtered.map((c) => (
            <div
              key={c.id}
              className={`${styles.camCardWrap} ${
                selectedIds.has(c.id) ? styles.camCardWrapSelected : ""
              }`}
              onClick={() => toggleSelected(c.id)}
              onContextMenu={(event) => {
                event.preventDefault();
                if (openMenu?.id === c.id) {
                  setOpenMenu(null);
                } else {
                  setOpenMenu({ id: c.id, x: event.clientX, y: event.clientY });
                }
              }}
            >
              {selectedIds.has(c.id) && (
                <span className={styles.cardSelectedCheck}>
                  <i className="fa-solid fa-check" />
                </span>
              )}
              <Card
                title={
                  <CampaignCardTitle
                    dday={c.dday}
                    status={c.status}
                    category={c.category}
                    isRestricted={c.isRestricted}
                    managers={c.managers}
                  />
                }
                content={
                  <CampaignCardBody
                    thumbIcon={c.thumbIcon}
                    thumbnailUrl={c.thumbnailUrl}
                    name={c.name}
                    tags={c.tags}
                    description={c.description}
                    period={c.period}
                    reward={c.reward}
                    recruits={c.recruits}
                  />
                }
                bottomAffix={
                  c.status === "draft" ? (
                    <div className={styles.cardDraftMeta}>
                      {t("pages.campaigns.lastModified", {
                        date: formatUpdatedAt(c.updatedAt),
                      })}
                    </div>
                  ) : (
                    <CampaignCardFooter
                      approved={c.approved}
                      applied={c.applied}
                      capacity={c.capacity}
                      viewers={c.viewers}
                    />
                  )
                }
              />
              {openMenu && openMenu.id === c.id && (
                <CampaignActionsMenu
                  anchor={{ x: openMenu.x, y: openMenu.y }}
                  status={c.status}
                  onApplicants={() => {
                    setOpenMenu(null);
                    navigate(`/applicants?campaignId=${encodeURIComponent(c.id)}`);
                  }}
                  onSubmissions={() => {
                    setOpenMenu(null);
                    navigate(`/drafts?campaignId=${encodeURIComponent(c.id)}`);
                  }}
                  onEdit={() => {
                    setOpenMenu(null);
                    navigate(`/campaigns/${encodeURIComponent(c.id)}/edit`);
                  }}
                  onCopy={() => {
                    setOpenMenu(null);
                    navigate(`/campaigns/new?copyFrom=${encodeURIComponent(c.id)}`);
                  }}
                  onViewApproved={() => {
                    setOpenMenu(null);
                    setApprovedListCampaignId(c.id);
                  }}
                  onClose={() => {
                    setOpenMenu(null);
                    setCloseTargetId(c.id);
                  }}
                  onBump={() => {
                    setOpenMenu(null);
                    setBumpTargetId(c.id);
                  }}
                  onHide={() => {
                    setOpenMenu(null);
                    setHideTargetId(c.id);
                  }}
                  onUnhide={() => {
                    setOpenMenu(null);
                    setUnhideTargetId(c.id);
                  }}
                  onDelete={() => {
                    setOpenMenu(null);
                    setDeleteTargetId(c.id);
                  }}
                  onDismiss={() => setOpenMenu(null)}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {approvedListCampaignId && (
        <ApprovedApplicantsDialog
          campaignId={approvedListCampaignId}
          onClose={() => setApprovedListCampaignId(null)}
        />
      )}

      <BumpCampaignDialog
        campaignId={bumpTargetId}
        onDone={() => {
          setBumpTargetId(null);
          setReloadKey((k) => k + 1);
        }}
        onCancel={() => setBumpTargetId(null)}
      />

      <CloseCampaignDialog
        campaignId={closeTargetId}
        status={cards.find((c) => c.id === closeTargetId)?.status ?? "recruit"}
        onDone={() => {
          setCloseTargetId(null);
          setReloadKey((k) => k + 1);
        }}
        onCancel={() => setCloseTargetId(null)}
      />

      <HideCampaignDialog
        campaignId={hideTargetId}
        status={cards.find((c) => c.id === hideTargetId)?.status ?? "done"}
        onDone={() => {
          setHideTargetId(null);
          setReloadKey((k) => k + 1);
        }}
        onCancel={() => setHideTargetId(null)}
      />

      <UnhideCampaignDialog
        campaignId={unhideTargetId}
        onDone={() => {
          setUnhideTargetId(null);
          setReloadKey((k) => k + 1);
        }}
        onCancel={() => setUnhideTargetId(null)}
      />

      <DeleteCampaignDialog
        campaignId={deleteTargetId}
        onDone={() => {
          setDeleteTargetId(null);
          setReloadKey((k) => k + 1);
        }}
        onCancel={() => setDeleteTargetId(null)}
      />

      {bulkAssignOpen && (
        <BulkAssignManagersDialog
          campaignIds={[...selectedIds]}
          onDone={() => {
            setBulkAssignOpen(false);
            setSelectedIds(new Set());
            setReloadKey((previousReloadKey) => previousReloadKey + 1);
          }}
          onCancel={() => setBulkAssignOpen(false)}
        />
      )}
    </div>
  );
}
