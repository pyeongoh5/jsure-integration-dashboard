import { useEffect, useState } from "react";
import { translate } from "@i18n/admin";
import type {
  CampaignAudienceInput,
  CampaignForm as Values,
  CampaignResponse,
} from "@jsure/shared";
import { getStoredLanguage } from "@/lib/i18n";
import { getCampaign, getCampaignAudienceSelection } from "./api";
import { EMPTY_CAMPAIGN_FORM } from "./components/CampaignForm";

/** 캠페인 폼 진입 경로. copy 는 기존 캠페인을 원본으로 새 캠페인을 만드는 경우. */
export type CampaignFormSource =
  | { kind: "empty" }
  | { kind: "edit"; id: string }
  | { kind: "copy"; id: string };

export type CampaignFormInitialState =
  | { kind: "loading" }
  /** campaign 은 원본 응답 — 신규 작성이면 null, 복사면 복사 원본. */
  | { kind: "ready"; initial: Values; campaign: CampaignResponse | null }
  | { kind: "error"; message: string };

const TITLE_MAX_LENGTH = 100;

const EMPTY_AUDIENCE_SELECTION: CampaignAudienceInput = {
  audienceCampaignIds: [],
  audienceTagLabels: [],
  audienceInfluencerIds: [],
};

function toFormValues(
  campaign: CampaignResponse,
  audience: CampaignAudienceInput,
): Values {
  return {
    category: campaign.category,
    title: campaign.title,
    tags: campaign.tags,
    rewardType: campaign.rewardType,
    rewardJpy: campaign.rewardJpy,
    recruitStartDate: campaign.recruitStartDate,
    recruitEndDate: campaign.recruitEndDate,
    postingPeriodDays: campaign.postingPeriodDays,
    insightPeriodDays: campaign.insightPeriodDays,
    publishStartDateTime: campaign.publishStartDateTime,
    publishEndDateTime: campaign.publishEndDateTime,
    orderPeriodDays: campaign.orderPeriodDays,
    videoSubmissionEnabled: campaign.videoSubmissionEnabled,
    metaAdCodeEnabled: campaign.metaAdCodeEnabled,
    recruits: campaign.recruits,
    productSummary: campaign.productSummary,
    productDetailUrls: campaign.productDetailUrls,
    productOptions: campaign.productOptions,
    guideline: campaign.guideline,
    referenceMediaUrls: campaign.referenceMediaUrls,
    cautions: campaign.cautions,
    thumbnailUrl: campaign.thumbnailUrl,
    excludedCampaignIds: campaign.excludedCampaignIds,
    surveyId: campaign.surveyId,
    audienceMode: campaign.audienceMode,
    managerIds: campaign.managers.map((manager) => manager.id),
    // 저장된 대상자에서 복원한 규칙 — 피커가 기선택 상태로 그려진다.
    ...audience,
  };
}

/** 복사 초기값 — 모집기간·게시 기간은 비우고 나머지는 원본을 그대로 쓴다. 제목은 원본과 구분되게 표시. */
function toCopyValues(
  campaign: CampaignResponse,
  audience: CampaignAudienceInput,
): Values {
  return {
    ...toFormValues(campaign, audience),
    title: `${campaign.title}${translate("domains.campaign.copySuffix", getStoredLanguage())}`.slice(
      0,
      TITLE_MAX_LENGTH,
    ),
    recruitStartDate: "",
    recruitEndDate: "",
    publishStartDateTime: null,
    publishEndDateTime: null,
  };
}

/**
 * 캠페인 폼의 초기값 로딩. 신규(빈 폼)·수정·복사가 같은 로딩/에러 처리를 공유한다.
 * reloadKey 를 바꾸면 다시 불러온다.
 */
export function useCampaignFormInitial(
  source: CampaignFormSource,
  reloadKey = 0,
): CampaignFormInitialState {
  const [state, setState] = useState<CampaignFormInitialState>({
    kind: "loading",
  });
  const sourceKind = source.kind;
  const sourceId = source.kind === "empty" ? null : source.id;

  useEffect(() => {
    if (sourceKind === "empty") {
      setState({
        kind: "ready",
        initial: EMPTY_CAMPAIGN_FORM,
        campaign: null,
      });
      return;
    }
    if (!sourceId) {
      setState({
        kind: "error",
        message: translate("domains.campaign.errors.invalidPath", getStoredLanguage()),
      });
      return;
    }
    let cancelled = false;
    setState({ kind: "loading" });
    Promise.all([
      getCampaign(sourceId),
      // 대상자 규칙을 못 읽어도 폼은 열려야 한다 — 피커만 빈 상태로 시작한다.
      // 다만 조용히 비우면 "선택이 사라졌다"로 보여 원인을 찾기 어렵다(구버전 API 라
      // 엔드포인트가 404 인 경우가 실제로 있었다). 이유를 반드시 남긴다.
      getCampaignAudienceSelection(sourceId).catch((error: unknown) => {
        console.error(
          "대상자 지정 규칙을 불러오지 못해 피커를 빈 상태로 엽니다",
          { campaignId: sourceId, error },
        );
        return EMPTY_AUDIENCE_SELECTION;
      }),
    ])
      .then(([campaign, audience]) => {
        if (cancelled) return;
        setState({
          kind: "ready",
          initial:
            sourceKind === "copy"
              ? toCopyValues(campaign, audience)
              : toFormValues(campaign, audience),
          campaign,
        });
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
  }, [sourceKind, sourceId, reloadKey]);

  return state;
}
