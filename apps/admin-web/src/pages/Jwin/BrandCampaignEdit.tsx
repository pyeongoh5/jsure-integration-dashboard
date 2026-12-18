import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { JwinAccountStatusBadge } from "@/components/composites";
import { Button } from "@/components/ui";
import { SegmentedTabs } from "@/components/composites/SegmentedTabs";
import {
  useJwinBrandCampaign,
  useJwinPrizes,
  useJwinPostTemplates,
  useJwinStatusTransition,
  activationChecklist,
  percentToProbability,
  useJwinResultForm,
  PrizeTab,
  PostTemplateTab,
  ResultTab,
  StatusTransition,
} from "@/components/JwinCampaignForm";
import { scheduledPostingDates } from "@jsure/jwin-shared";
import type { AdminBrandCampaignDetail } from "@/domains/jwin";
import { useT } from "@/lib/i18n";
import styles from "./Jwin.module.css";

type TabKey = "prize" | "template" | "result";

const TAB_KEYS: TabKey[] = ["prize", "template", "result"];

/**
 * 참여(브랜드 × 시즌) 편집. 기간·이름은 시즌이 갖고 여기서는 게시 설정·경품·포스트·결과화면을 다룬다.
 * 페이지는 조립만 한다 — 데이터는 각 훅이, 판정은 순수 함수가 맡는다.
 */
export function JwinBrandCampaignEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const t = useT();
  const form = useJwinBrandCampaign(id ?? "");
  const [tab, setTab] = useState<TabKey>("prize");

  const tabs = useMemo(
    () => TAB_KEYS.map((key) => ({ key, label: t(`jwin.campaign.tabs.${key}` as const) })),
    [t],
  );

  // detail 이 이미 있으면 백그라운드 재조회일 뿐이므로 전체 화면 로딩/에러로 덮지 않는다.
  if (form.loading && !form.detail) {
    return (
      <div className={styles.root}>
        <div className={styles.empty}>{t("jwin.common.loading")}</div>
      </div>
    );
  }

  if (!form.detail) {
    return (
      <div className={styles.root}>
        <div className={styles.empty}>{form.loadError ?? t("jwin.common.loading")}</div>
      </div>
    );
  }

  const detail = form.detail;

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div className={styles.headerMain}>
          <button
            type="button"
            className={styles.backLink}
            onClick={() => navigate(`/jwin/campaigns/${detail.campaign.id}`)}
          >
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />{" "}
            {detail.campaign.name}
          </button>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>{detail.brandAccount.label}</h1>
            {/* 연동 상태는 브랜드명 옆 배지로 — 정상이면 이것만, 문제면 아래 안내가 붙는다 */}
            <JwinAccountStatusBadge status={detail.brandAccount.status} />
            {detail.brandAccount.xUsername && (
              <span className={styles.titleMeta}>@{detail.brandAccount.xUsername}</span>
            )}
          </div>
        </div>
        <div className={styles.saveRow}>
          {/* 저장 버튼은 유일한 폼 값(당첨확률) 입력 옆(경품 탭)으로 이동.
              detail 이 있는 상태에서의 loadError 는 백그라운드 재조회 실패이므로
              전체화면 대신 여기서 인라인으로 보여준다 (실패를 조용히 삼키지 않기 위함) */}
          {form.loadError && <span className={styles.saveError}>{form.loadError}</span>}
        </div>
      </div>

      {detail.brandAccount.status !== "CONNECTED" && (
        <p className={styles.connectNotice}>
          {t("jwin.connect.connectNote")}{" "}
          <a href={detail.brandAccount.connectUrl} target="_blank" rel="noreferrer">
            {detail.brandAccount.connectUrl}
          </a>{" "}
          · <Link to="/jwin/accounts">{t("jwin.connect.manageLink")}</Link>
        </p>
      )}

      <div className={styles.tabContent}>
        <BrandCampaignEditBody
          brandCampaignId={detail.id}
          detail={detail}
          tabs={tabs}
          tab={tab}
          onTabChange={setTab}
          onDetailChanged={form.reload}
          winProbabilityPercent={form.values.winProbabilityPercent}
          onWinProbabilityChange={(value) => form.setField("winProbabilityPercent", value)}
          winProbabilitySaving={form.saving}
          winProbabilitySaved={form.saved}
          winProbabilityError={form.error}
        />
      </div>
    </div>
  );
}

/**
 * 경품·포스트를 함께 읽는 참여 편집 본문.
 * 상태 전환 체크리스트가 경품·포스트·커버리지를 모두 봐야 해서 한 곳에서 훅을 부른다.
 */
function BrandCampaignEditBody({
  brandCampaignId,
  detail,
  tabs,
  tab,
  onTabChange,
  onDetailChanged,
  winProbabilityPercent,
  onWinProbabilityChange,
  winProbabilitySaving,
  winProbabilitySaved,
  winProbabilityError,
}: {
  brandCampaignId: string;
  detail: AdminBrandCampaignDetail;
  tabs: { key: TabKey; label: string }[];
  tab: TabKey;
  onTabChange: (next: TabKey) => void;
  onDetailChanged: () => void;
  winProbabilityPercent: string;
  onWinProbabilityChange: (value: string) => void;
  winProbabilitySaving: boolean;
  winProbabilitySaved: boolean;
  winProbabilityError: string | null;
}) {
  const t = useT();
  const navigate = useNavigate();
  const prizes = useJwinPrizes(brandCampaignId);
  const postTemplates = useJwinPostTemplates(brandCampaignId);
  const transition = useJwinStatusTransition(brandCampaignId, onDetailChanged);
  const hasCodePrize = prizes.prizes.some((prize) => prize.type === "CODE");
  // 결과화면 폼은 여기서 들고 있다 — 저장 버튼이 탭 줄 오른쪽에 있어 탭 바깥에서 눌린다.
  const resultForm = useJwinResultForm(detail, hasCodePrize, onDetailChanged);

  const checks = useMemo(() => {
    // 당첨확률은 저장값이 아니라 입력 중인 값 기준으로 판정 — 입력 직후에도
    // 체크리스트 피드백이 맞도록. 최종 방어는 서버 전환 게이트(저장값)가 한다.
    const inputProbability = percentToProbability(winProbabilityPercent) ?? 0;
    return activationChecklist({
      detail: { ...detail, winProbability: inputProbability },
      prizes: prizes.prizes,
      postTemplateCount: postTemplates.templates.length,
      // 게시 예정일은 시즌 기간만으로 정해진다 — 소재 유효기간은 기간에 묶여 있다.
      postingDates: scheduledPostingDates(detail.campaign),
    });
  }, [detail, prizes.prizes, postTemplates.templates, winProbabilityPercent]);

  // 상태 전환은 모든 탭 위에 걸리고, 본문 탭만 카드로 감싼다.
  const showTabCard = tab === "prize" || tab === "template" || tab === "result";
  const nextTab = TAB_KEYS[TAB_KEYS.indexOf(tab) + 1] ?? null;

  /** 마지막 탭에서만 저장이다 — 그 앞 탭은 다음 탭으로 넘긴다(각 탭은 그 자리에서 저장된다). */
  const handleAction = async () => {
    if (nextTab) {
      onTabChange(nextTab);
      return;
    }
    const ok = await resultForm.save();
    if (ok) navigate(`/jwin/campaigns/${detail.campaign.id}`);
  };

  return (
    <>
      <div className={styles.tabsRow}>
        <SegmentedTabs items={tabs} value={tab} onChange={onTabChange} />
        <Button
          variant="primary"
          size="md"
          onClick={() => void handleAction()}
          disabled={
            nextTab === null && (resultForm.saving || resultForm.blockedReason !== null)
          }
        >
          {nextTab
            ? t("jwin.common.next")
            : resultForm.saving
              ? t("jwin.common.saving")
              : t("jwin.common.save")}
        </Button>
      </div>

      {/* 간격은 .tabContent 의 gap 이 준다 — 래퍼로 마진을 또 주면 두 배가 된다. */}
      <StatusTransition
        detail={detail}
        checks={checks}
        changing={transition.changing}
        error={transition.error}
        onChange={transition.change}
      />

      {showTabCard && (
        <div className={styles.tabCard}>
          {tab === "prize" && (
            <PrizeTab
              prizes={prizes.prizes}
              loading={prizes.loading}
              loadError={prizes.loadError}
              onAdd={prizes.add}
              onEdit={prizes.edit}
              onAppendCodes={prizes.appendCodes}
              winProbabilityPercent={winProbabilityPercent}
              onWinProbabilityChange={onWinProbabilityChange}
              winProbabilitySaving={winProbabilitySaving}
              winProbabilitySaved={winProbabilitySaved}
              winProbabilityError={winProbabilityError}
            />
          )}

          {tab === "template" && (
            <PostTemplateTab
              templates={postTemplates.templates}
              loading={postTemplates.loading}
              loadError={postTemplates.loadError}
              onAdd={postTemplates.add}
              onEdit={postTemplates.edit}
              onDelete={postTemplates.remove}
            />
          )}

          {tab === "result" && <ResultTab detail={detail} form={resultForm} />}
        </div>
      )}
    </>
  );
}
