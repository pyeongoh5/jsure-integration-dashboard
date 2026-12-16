import type { AdminTranslationKey } from "@i18n/admin";
import type { AdminBrandCampaignDetail, AdminPrize } from "@/domains/jwin";
import { dmTemplateMissingCode } from "./dmTemplatePreview";

/**
 * SETUP → ACTIVE 발행 전 체크리스트 (설계 §3 상태 전환).
 * 5항목을 전부 충족해야 전환 버튼이 열린다. 여기서 놓치면 미비된 캠페인이 ACTIVE 로
 * 올라가 매일 게시가 조용히 실패하거나, 당첨이 한 건도 나가지 않는다.
 *
 * 순수 함수라 문자열을 만들지 않는다 — 번역 키와 파라미터만 돌려주고 렌더는 화면이 한다.
 */

export type ActivationCheckKey = "account" | "prize" | "probability" | "post" | "dmCode";

export type ActivationCheck = {
  key: ActivationCheckKey;
  labelKey: AdminTranslationKey;
  ok: boolean;
  /** 미충족 사유의 번역 키. 충족이면 null */
  reasonKey: AdminTranslationKey | null;
  /** 사유 문구에 넣을 치환값 */
  reasonParams?: Record<string, string | number>;
};

function accountCheck(detail: AdminBrandCampaignDetail): ActivationCheck {
  const labelKey: AdminTranslationKey = "jwin.checklist.account";
  if (detail.brandAccount.status !== "CONNECTED") {
    return { key: "account", labelKey, ok: false, reasonKey: "jwin.checklist.accountNotConnected" };
  }
  return { key: "account", labelKey, ok: true, reasonKey: null };
}

function prizeCheck(prizes: AdminPrize[]): ActivationCheck {
  const labelKey: AdminTranslationKey = "jwin.checklist.prize";
  if (prizes.length === 0) {
    return { key: "prize", labelKey, ok: false, reasonKey: "jwin.checklist.prizeEmpty" };
  }
  return { key: "prize", labelKey, ok: true, reasonKey: null };
}

/** 확률이 0이면 추첨이 돌아도 당첨이 한 건도 나가지 않는다. */
function probabilityCheck(detail: AdminBrandCampaignDetail): ActivationCheck {
  const labelKey: AdminTranslationKey = "jwin.checklist.probability";
  if (detail.winProbability <= 0) {
    return { key: "probability", labelKey, ok: false, reasonKey: "jwin.checklist.probabilityZero" };
  }
  return { key: "probability", labelKey, ok: true, reasonKey: null };
}

/**
 * 포스트는 참여당 1개이고 유효기간이 캠페인 기간에 묶여 있다 — "소재가 없는 날"은
 * 생길 수 없으므로 건수와 게시 예정일만 본다.
 */
function postCheck(postTemplateCount: number, postingDates: string[]): ActivationCheck {
  const labelKey: AdminTranslationKey = "jwin.checklist.post";
  if (postTemplateCount === 0) {
    return { key: "post", labelKey, ok: false, reasonKey: "jwin.checklist.postEmpty" };
  }
  if (postingDates.length === 0) {
    return {
      key: "post",
      labelKey,
      ok: false,
      reasonKey: "jwin.checklist.postNoPostingDates",
    };
  }
  return { key: "post", labelKey, ok: true, reasonKey: null };
}

function dmCodeCheck(prizes: AdminPrize[], dmTemplate: string | null): ActivationCheck {
  const labelKey: AdminTranslationKey = "jwin.checklist.dmCode";
  const hasCodePrize = prizes.some((prize) => prize.type === "CODE");
  if (!hasCodePrize || !dmTemplateMissingCode(dmTemplate)) {
    return { key: "dmCode", labelKey, ok: true, reasonKey: null };
  }
  return { key: "dmCode", labelKey, ok: false, reasonKey: "jwin.checklist.dmCodeMissing" };
}

export function activationChecklist(input: {
  detail: AdminBrandCampaignDetail;
  prizes: AdminPrize[];
  postTemplateCount: number;
  postingDates: string[];
}): ActivationCheck[] {
  return [
    accountCheck(input.detail),
    prizeCheck(input.prizes),
    probabilityCheck(input.detail),
    postCheck(input.postTemplateCount, input.postingDates),
    dmCodeCheck(input.prizes, input.detail.dmTemplate),
  ];
}

export function canActivate(checks: ActivationCheck[]): boolean {
  return checks.every((check) => check.ok);
}
