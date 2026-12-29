import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  ApplicationProductOption,
  InstagramPostType,
  CampaignCategory,
  CampaignSubType,
} from "@jsure/shared";
import {
  useCampaign,
  formatYen,
  selectedRewardJpy,
  rewardRangeJpy,
  campaignRecruitClosure,
} from "@/domains/campaign";
import { MAX_APPLY_IMAGES } from "@jsure/shared";
import {
  createApplication,
  publishWindowText,
  useAttachmentUpload,
  type PublishWindowText,
} from "@/domains/application";
import { fetchMe } from "@/domains/auth";
import { SNS_ICON } from "@/domains/campaign/snsIcon";
import { t } from "@i18n";
import { PageHeader } from "../../components/composites/PageHeader";
import { PrimaryButton } from "../../components/composites/PrimaryButton";
import { Toast } from "../../components/composites/Toast";
import styles from "./Apply.module.css";

// 투고물이 남는 카테고리(가구매·단순리뷰·SNS)의 마지막 항목. 앙케이트는 투고가 없어 빠진다.
// 무상 참여 희망은 확인 항목이 아니라 선택 사항이라, 이 목록 아래에 따로 렌더된다.
const CONFIRM_KEY_KEEP_PUBLIC = "KEEP_PUBLIC"; // new

const CONFIRM_KEYS_SNS = [
  "PR_LABEL",
  "DEADLINE",
  "INSIGHTS",
  "YAKKIHO",
  "GUIDELINE",
  "LINE_SNS_ID",
  CONFIRM_KEY_KEEP_PUBLIC, // new
] as const;
const CONFIRM_KEYS_FAKE_PURCHASE = [
  "NATURAL_REVIEW", // 가구매는 PR 표기 대신 자연스러운 리뷰 항목
  "DEADLINE",
  "YAKKIHO",
  "GUIDELINE",
  "LINE_SNS_ID",
  CONFIRM_KEY_KEEP_PUBLIC, // new
] as const;

/** 단순 리뷰와 앙케이트가 공유하는 항목 — 투고 유지 동의는 단순 리뷰에만 붙는다. */
const CONFIRM_KEYS_REVIEW_BASE = [
  "PR_LABEL", // 가구매는 PR 표기 대신 자연스러운 리뷰 항목
  "DEADLINE",
  "YAKKIHO",
  "GUIDELINE",
  "LINE_SNS_ID",
] as const;

const CONFIRM_KEYS_SIMPLE_REVIEW = [
  ...CONFIRM_KEYS_REVIEW_BASE,
  CONFIRM_KEY_KEEP_PUBLIC, // new
] as const;

// 앙케이트는 단순 리뷰와 같은 항목에 성실 응답 동의를 더한다.
const CONFIRM_KEYS_SURVEY = [
  ...CONFIRM_KEYS_REVIEW_BASE,
  "SURVEY_SINCERE",
] as const;

type ConfirmKey =
  | (typeof CONFIRM_KEYS_SNS)[number]
  | (typeof CONFIRM_KEYS_FAKE_PURCHASE)[number]
  | (typeof CONFIRM_KEYS_SURVEY)[number];

// DEADLINE 은 캠페인의 postingPeriodDays 또는 게시 기간을 삽입해서 동적으로 노출한다.
function confirmLabel(
  key: ConfirmKey,
  postingPeriodDays: number,
  publishWindow: PublishWindowText,
): string {
  switch (key) {
    case "PR_LABEL":
      return t("pages.apply.confirmPr");
    case "NATURAL_REVIEW":
      return t("pages.apply.confirmNaturalReview");
    case "DEADLINE":
      if (publishWindow.state === "NONE") {
        return `${t("pages.apply.confirmDeadlinePrefix")}${postingPeriodDays}${t("pages.apply.confirmDeadlineSuffix")}`;
      }
      return `${publishWindow.startText}${t("application.publishWindow.rangeSeparator")}${publishWindow.endText}${t("application.publishWindow.applyConfirmMiddle")}`;
    case "INSIGHTS":
      return t("pages.apply.confirmInsights");
    case "YAKKIHO":
      return t("pages.apply.confirmYakkiho");
    case "GUIDELINE":
      return t("pages.apply.confirmGuideline");
    case "LINE_SNS_ID":
      return t("pages.apply.confirmLineSnsId"); // new
    case "SURVEY_SINCERE":
      return t("pages.apply.confirmSurveySincere"); // new
    case CONFIRM_KEY_KEEP_PUBLIC:
      return t("pages.apply.confirmKeepPublic"); // new
  }
}

const FAKE_PURCHASE_SUB_TYPES: readonly CampaignSubType[] = ["QOO10"];

/** 팔로워 자격 판정을 하지 않는 카테고리 — 참여 채널이 SNS 계정과 무관하다. */
const NO_FOLLOWER_CONDITION_CATEGORIES: readonly CampaignCategory[] = [
  "FAKE_PURCHASE",
  "SIMPLE_REVIEW",
  "SURVEY",
];

function isFakePurchaseSubType(subType: CampaignSubType): boolean {
  return FAKE_PURCHASE_SUB_TYPES.includes(subType);
}

const SNS_LABEL: Record<CampaignSubType, string> = {
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  X: "X",
  YOUTUBE: "YouTube",
  QOO10: "Qoo10",
  LIPS: "LIPS",
  ATCOSME: "@cosme",
  SURVEY: t("campaign.category.survey"), // new
};

const SNS_FOLLOWER_LABEL: Record<CampaignSubType, string> = {
  INSTAGRAM: t("pages.apply.snsFollower"),
  TIKTOK: t("pages.apply.snsFollower"),
  X: t("pages.apply.snsFollower"),
  YOUTUBE: t("pages.apply.snsSubscriber"),
  QOO10: t("pages.apply.snsFollower"),
  LIPS: t("pages.apply.snsFollower"),
  ATCOSME: t("pages.apply.snsFollower"),
  SURVEY: t("pages.apply.snsFollower"),
};

const INSTAGRAM_POST_TYPE_LABEL: Record<InstagramPostType, string> = {
  FEED: t("pages.apply.instagramFeed"),
  REELS: t("pages.apply.instagramReels"),
};

/** 제품 옵션 토글 — 복수 선택은 추가/해제, 단일 선택은 교체. */
function toggleProductOptionValue(
  selected: string[],
  value: string,
  multiple: boolean,
): string[] {
  if (!multiple) return [value];
  return selected.includes(value)
    ? selected.filter((entry) => entry !== value)
    : [...selected, value];
}

/** 서브타입별 아이콘 브랜드 색. 해당 없는 서브타입은 기본 회색을 쓴다. */
function snsIconClass(subType: CampaignSubType): string | undefined {
  switch (subType) {
    case "INSTAGRAM":
      return styles.snsIconInstagram;
    case "TIKTOK":
      return styles.snsIconTiktok;
    case "X":
      return styles.snsIconX;
    case "YOUTUBE":
      return styles.snsIconYoutube;
    default:
      return undefined;
  }
}

/** 섹션 헤더 — 순번 배지 + 제목 + 보조 설명. (모든 섹션이 필수라 필수 표시는 두지 않는다) */
function SectionHead({
  no,
  title,
  desc,
}: {
  no?: number;
  title: string;
  desc?: string;
}) {
  return (
    <div className={styles.secHead}>
      {no !== undefined && <span className={styles.stepNo}>{no}</span>}
      <div className={styles.secHeadText}>
        <h3>{title}</h3>
        {desc && <p className={styles.secDesc}>{desc}</p>}
      </div>
    </div>
  );
}

export function Apply() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [agreed, setAgreed] = useState<Set<string>>(new Set());
  const [selectedSns, setSelectedSns] = useState<Set<CampaignSubType>>(new Set());
  const [instagramPostType, setInstagramPostType] = useState<InstagramPostType | null>(null);
  // 제품 옵션 선택값 — 옵션명 → 선택한 값 목록. 단일 선택 그룹은 항상 1개.
  const [productOptionValues, setProductOptionValues] = useState<
    Record<string, string[]>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  // 무상 참여 희망(선택). 유상 캠페인에서만 노출하며, 확정은 어드민 승인 시점이다.
  const [freeParticipation, setFreeParticipation] = useState(false);

  const campaign = useCampaign(id);
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });

  const isFakePurchaseCampaign = campaign.data?.category === "FAKE_PURCHASE";
  const isSimpleReviewCampaign = campaign.data?.category === "SIMPLE_REVIEW";
  // 앙케이트는 채널 개념이 없어 선택 UI 없이 모집 1행이 자동 선택된다.
  const isSurveyCampaign = campaign.data?.category === "SURVEY";
  let activeConfirmKeys: readonly ConfirmKey[];

  if (isFakePurchaseCampaign) {
    activeConfirmKeys = CONFIRM_KEYS_FAKE_PURCHASE;
  } else if (isSurveyCampaign) {
    activeConfirmKeys = CONFIRM_KEYS_SURVEY;
  } else if (isSimpleReviewCampaign) {
    activeConfirmKeys = CONFIRM_KEYS_SIMPLE_REVIEW;
  } else {
    activeConfirmKeys = CONFIRM_KEYS_SNS;
  }

  // 가구매 캠페인은 서브타입이 QOO10 하나뿐이므로 자동 선택
  useEffect(() => {
    if (!campaign.data) return;
    if (campaign.data.category !== "FAKE_PURCHASE") return;
    setSelectedSns((prev) => {
      if (prev.has("QOO10")) return prev;
      const next = new Set(prev);
      next.add("QOO10");
      return next;
    });
  }, [campaign.data]);

  // 필수(isRequired=true) 로 지정된 서브타입은 자동 선택.
  useEffect(() => {
    if (!campaign.data) return;
    const required = campaign.data.recruits.filter((r) => r.isRequired).map((r) => r.subType);
    if (required.length === 0) return;
    setSelectedSns((prev) => {
      const next = new Set(prev);
      let mutated = false;
      for (const subType of required) {
        if (!next.has(subType)) {
          next.add(subType);
          mutated = true;
        }
      }
      return mutated ? next : prev;
    });
  }, [campaign.data]);

  const qualifying = useMemo(() => {
    if (!campaign.data) return [];
    // 가구매/단순리뷰/앙케이트는 팔로워 자격 조건이 없어 me 응답과 무관하게 전원 자격.
    if (NO_FOLLOWER_CONDITION_CATEGORIES.includes(campaign.data.category)) {
      return campaign.data.recruits.map((r) => r.subType);
    }
    if (!me.data) return [];
    const followerByMySns = new Map(me.data.snsAccounts.map((a) => [a.snsType, a.followerCount]));
    return campaign.data.recruits
      .filter((r) => {
        const follower = (followerByMySns as Map<CampaignSubType, number>).get(r.subType);
        return follower !== undefined && follower >= r.minFollowers;
      })
      .map((r) => r.subType);
  }, [campaign.data, me.data]);

  const allAgreed = activeConfirmKeys.every((k) => agreed.has(k));
  const hasSelection = selectedSns.size > 0;
  const closure = campaign.data
    ? campaignRecruitClosure(campaign.data)
    : ({ closed: false, reason: null } as const);
  const isClosed = closure.closed;

  const wantsInstagram = selectedSns.has("INSTAGRAM");
  const allowedInstagramPostTypes = useMemo<InstagramPostType[]>(() => {
    if (!campaign.data) return [];
    const instagramRecruit = campaign.data.recruits.find(
      (recruit) => recruit.subType === "INSTAGRAM",
    );
    const options = instagramRecruit?.subTypeOptions ?? [];
    const allowed: InstagramPostType[] = [];
    for (const option of options) {
      if (option === "FEED" || option === "REELS") allowed.push(option);
    }
    return allowed;
  }, [campaign.data]);
  const instagramPostTypeMissing = wantsInstagram && !instagramPostType;

  // 제품 옵션(호수/사이즈 등) — 그룹마다 1개, multiple 그룹은 1개 이상 고른다.
  // 서버 저장 형태가 그룹당 1행이라 복수 선택은 쉼표로 묶어 보낸다.
  const productOptionGroups = campaign.data?.productOptions ?? [];
  const productOptions = useMemo<ApplicationProductOption[]>(() => {
    return productOptionGroups.flatMap((group) => {
      const values = productOptionValues[group.name] ?? [];
      if (values.length === 0) return [];
      // 고른 순서가 아니라 캠페인에 설정된 순서로 묶는다.
      const ordered = group.values.filter((value) => values.includes(value));
      return [{ name: group.name, value: ordered.join(", ") }];
    });
  }, [productOptionGroups, productOptionValues]);
  const productOptionMissing =
    productOptions.length !== productOptionGroups.length;

  // 섹션 노출 조건 — 아래 렌더와 순번 계산이 같은 값을 쓰도록 한 번만 정의한다.
  const showSnsStep = !isFakePurchaseCampaign && !isSurveyCampaign;
  const showPostTypeStep = wantsInstagram && allowedInstagramPostTypes.length > 0;
  const showProductOptionStep = productOptionGroups.length > 0;
  const showAddressStep = !isFakePurchaseCampaign;
  // 캠페인마다 섹션 구성이 달라서 실제로 보이는 섹션만 세어 1부터 매긴다.
  const stepKeys = [
    showSnsStep ? "sns" : null,
    showPostTypeStep ? "postType" : null,
    showProductOptionStep ? "productOptions" : null,
    isSurveyCampaign ? "attachments" : null, // new — 앙케이트는 응모 시 이미지 첨부가 필수
    showAddressStep ? "address" : null,
    "confirm",
  ].filter((key): key is string => key !== null);
  const stepNo = (key: string) => stepKeys.indexOf(key) + 1;

  // 옵션 선택은 (subType, option) 배열로 전송 — 보수 계산에도 동일 형태를 사용.
  const selectedOptions = useMemo<{ subType: CampaignSubType; option: string }[]>(() => {
    return wantsInstagram && instagramPostType
      ? [{ subType: "INSTAGRAM", option: instagramPostType }]
      : [];
  }, [wantsInstagram, instagramPostType]);

  // 선택한 서브타입/옵션 기준 확정 보수. 미확정이면 null → 금액 영역만 비워둔다.
  const rewardJpy = useMemo(() => {
    if (!campaign.data) return null;
    return selectedRewardJpy(campaign.data, Array.from(selectedSns), selectedOptions);
  }, [campaign.data, selectedSns, selectedOptions]);

  // 보수가 1엔이라도 설정된 캠페인인지 — 무상 참여 희망 항목의 노출 조건.
  const isPaidCampaign = campaign.data
    ? rewardRangeJpy(campaign.data).max > 0
    : false;

  // 앙케이트 캠페인은 응모 시 이미지 첨부가 필수 — 무엇을 올릴지는 캠페인 본문에 적혀 있다.
  const attachmentUpload = useAttachmentUpload({
    applicationId: null,
    kind: "APPLY_IMAGE",
    maxFiles: MAX_APPLY_IMAGES,
  });
  const attachmentMissing =
    isSurveyCampaign && attachmentUpload.attachments.length === 0;

  const apply = useMutation({
    mutationFn: () =>
      createApplication(
        id,
        Array.from(selectedSns),
        selectedOptions,
        productOptions,
        attachmentUpload.toInputs(),
        freeParticipation,
      ),
    onSuccess: () => nav("/applications", { replace: true }),
    onError: (err: unknown) => {
      const e = err as { response?: { data?: { message?: string } } };
      setError(e?.response?.data?.message ?? t("pages.apply.errorFallback"));
    },
  });

  function toggleAgree(k: string) {
    setAgreed((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  const requiredSubTypes = useMemo<CampaignSubType[]>(() => {
    if (!campaign.data) return [];
    return campaign.data.recruits.filter((r) => r.isRequired).map((r) => r.subType);
  }, [campaign.data]);

  const requiredNotQualified = useMemo<CampaignSubType[]>(() => {
    return requiredSubTypes.filter((subType) => !qualifying.includes(subType));
  }, [requiredSubTypes, qualifying]);

  // SNS 캠페인은 응모 1건당 채널 1개만 참여 가능 — 필수 서브타입이 있으면
  // 그걸로 이미 1개가 채워진 것이므로 선택형 추가는 막는다(아래 disabled 에서 처리).
  // 필수가 없는 선택형 캠페인은 라디오처럼 1개만 고를 수 있다.
  const isSnsCampaign = campaign.data?.category === "SNS";

  function toggleSns(s: CampaignSubType) {
    if (requiredSubTypes.includes(s)) return; // 필수 서브타입은 해제 불가 방어
    setSelectedSns((prev) => {
      const next = new Set(prev);
      if (next.has(s)) {
        next.delete(s);
      } else if (isSnsCampaign && requiredSubTypes.length === 0) {
        next.clear();
        next.add(s);
      } else {
        next.add(s);
      }
      return next;
    });
    if (s === "INSTAGRAM") {
      setInstagramPostType(null);
    }
  }

  if (campaign.isLoading || me.isLoading) {
    return (
      <div>
        <PageHeader showBack />
        <div style={{ padding: 60, textAlign: "center", color: "#6b7280" }}>
          {t("pages.apply.loading")}
        </div>
      </div>
    );
  }
  if (!campaign.data) {
    return (
      <div>
        <PageHeader showBack />
        <div style={{ padding: 60, textAlign: "center", color: "#6b7280" }}>
          {t("pages.apply.notFound")}
        </div>
      </div>
    );
  }
  // 본인이 승인 전에 취소한 건은 hasApplied 에 잡히지 않아 재응모 폼이 그대로
  // 열린다. 여기서 막히는 건 진행 중이거나 어드민이 걷어낸 경우뿐이다.
  if (campaign.data.hasApplied) {
    return (
      <div>
        <PageHeader showBack />
        <div style={{ padding: 60, textAlign: "center", color: "#6b7280" }}>
          {campaign.data.hasCancelled
            ? t("pages.campaignDetail.forceCancelledNotice")
            : t("pages.apply.alreadyAppliedNotice")}
        </div>
      </div>
    );
  }

  // 참여 제외 캠페인에 선정된 이력은 SNS 와 무관하게 응모 자체를 막는다 — 서버
  // 가드와 같은 기준이라, 폼을 채우고 제출했다가 거절당하는 일이 없다.
  if (campaign.data.excluded) {
    return (
      <div>
        <PageHeader showBack />
        <div style={{ padding: 60, textAlign: "center", color: "#6b7280" }}>
          {t("pages.campaignDetail.excludedNotice")}
        </div>
      </div>
    );
  }

  const followerByMySns = new Map(
    me.data?.snsAccounts.map((a) => [a.snsType, a.followerCount]) ?? [],
  );
  const publishWindow = publishWindowText({
    publishStartAt: campaign.data.publishStartAt,
    publishEndAt: campaign.data.publishEndAt,
    anchorAt: null,
    postingPeriodDays: campaign.data.postingPeriodDays,
  });

  return (
    <div className={styles.apply}>
      <PageHeader showBack title={t("pages.apply.title")} />
      <div className={styles.body}>
        <div className={styles.cam}>
          {campaign.data.thumbnailUrl && ( // new
            <img
              className={styles.camThumb}
              src={campaign.data.thumbnailUrl}
              alt=""
            />
          )}
          <div>
            <div className={styles.camLabel}>{t("pages.apply.campaignLabel")}</div> {/* new */}
            <div className={styles.camTitle}>{campaign.data.title}</div>
            {/* 서브타입/옵션 미선택이면 금액 미확정 — "-" 로 표기 */}
            <div className={styles.camReward}>
              {rewardJpy === null ? "-" : formatYen(rewardJpy)} {/* new */}
            </div>
          </div>
        </div>

        {isFakePurchaseCampaign && (
          <section className={styles.sec}>
            <SectionHead title={t("pages.apply.fakePurchaseSectionTitle")} /> {/* new */}
            {campaign.data.recruits.map((r) => (
              <div key={r.subType} className={styles.snsCond}>
                {t("campaign.detail.productPrice")}: ¥
                {(r.productPriceJpy ?? 0).toLocaleString("ja-JP")}
              </div>
            ))}
          </section>
        )}
        {/* SIMPLE_REVIEW 도 SNS 처럼 서브타입 선택 UI 노출. 앙케이트는 선택할 채널이 없다. */}
        {showSnsStep && (
          <section className={styles.sec}>
            <SectionHead // new
              no={stepNo("sns")}
              title={t("pages.apply.snsSectionTitle")}
            />
            {requiredNotQualified.length > 0 ? ( // 필수 서브타입 자격 미달이 우선
              <p style={{ color: "#ef4444", fontSize: 13 }}>
                {t("pages.apply.requiredNotQualifiedPrefix")}
                {requiredNotQualified.map((subType) => SNS_LABEL[subType]).join(", ")}
                {t("pages.apply.requiredNotQualifiedSuffix")}
              </p>
            ) : qualifying.length === 0 ? (
              <p style={{ color: "#ef4444", fontSize: 13 }}>{t("pages.apply.noQualifying")}</p>
            ) : (
              <ul className={styles.snsPick}>
                {campaign.data.recruits.map((r) => {
                  const isQualifying = qualifying.includes(r.subType);
                  const myFollowers = (followerByMySns as Map<CampaignSubType, number>).get(
                    r.subType,
                  );
                  const isSelected = selectedSns.has(r.subType);
                  const isRequired = r.isRequired;
                  const isFull = campaign.data.fullSubTypes.includes(r.subType);
                  // 필수 서브타입이 있는 SNS 캠페인은 그걸로 채널 1개가 이미 정해진
                  // 것이라 다른 선택형 서브타입은 고를 수 없다.
                  const blockedByRequiredLock =
                    isSnsCampaign && !isRequired && requiredSubTypes.length > 0;
                  const disabled =
                    !isQualifying || isRequired || isFull || blockedByRequiredLock; // 필수 서브타입은 해제 불가, 정원 찬 서브타입은 선택 불가
                  return (
                    <li key={r.subType}>
                      <label
                        className={`${styles.snsItem} ${
                          disabled ? styles.snsItemDisabled : ""
                        } ${isSelected ? styles.snsItemSelected : ""}`}
                      >
                        <div className={styles.snsRow}> {/* new */}
                          <i
                            className={`${styles.snsIcon} ${snsIconClass(r.subType) ?? ""} ${SNS_ICON[r.subType]}`}
                            aria-hidden="true"
                          />
                          <div className={styles.snsName}>
                            {SNS_LABEL[r.subType]}
                            {isRequired && (
                              <span style={{ marginLeft: 8, color: "#2563eb", fontSize: 11 }}>
                                {t("pages.apply.requiredBadge")}
                              </span>
                            )}
                            {isFull && (
                              <span style={{ marginLeft: 8, color: "#6b7280", fontSize: 11 }}>
                                {t("pages.apply.fullTag")}
                              </span>
                            )}
                          </div>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={disabled}
                            onChange={() => toggleSns(r.subType)}
                          />
                        </div>
                        <div className={styles.snsInfo}>
                          {isFakePurchaseSubType(r.subType) ? (
                            <div className={styles.snsCond}>
                              {t("campaign.detail.productPrice")}: ¥
                              {(r.productPriceJpy ?? 0).toLocaleString("ja-JP")}
                            </div>
                          ) : isSimpleReviewCampaign ? ( // 단순 리뷰는 서브타입만 표기
                            <div className={styles.snsCond}>{SNS_LABEL[r.subType]}</div>
                          ) : (
                            <div className={styles.snsCond}>
                              {/* new — "팔로워 1,000명 이상 · 현재 12,333명" 형태, 숫자만 강조 */}
                              <span>
                                {SNS_FOLLOWER_LABEL[r.subType]}{" "}
                                {r.minFollowers > 0 ? (
                                  <>
                                    <strong>{r.minFollowers.toLocaleString("ja-JP")}</strong>
                                    {t("pages.apply.followerMinSuffix")}
                                  </>
                                ) : (
                                  t("pages.apply.noLimit")
                                )}
                                {myFollowers !== undefined && (
                                  <>
                                    {t("pages.apply.currentPrefix")}
                                    <strong>{myFollowers.toLocaleString("ja-JP")}</strong>
                                    {t("pages.apply.currentSuffix")}
                                  </>
                                )}
                                {myFollowers === undefined && t("pages.apply.notRegistered")}
                              </span>
                              {isQualifying && (
                                <span className={styles.snsCondOk}> {/* new */}
                                  <i className="fa-solid fa-check" aria-hidden="true" />
                                  {t("pages.apply.qualified")}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {showPostTypeStep && (
          <section className={styles.sec}>
            <SectionHead // new
              no={stepNo("postType")}
              title={t("pages.apply.instagramPostTypeTitle")}
            />
            <ul className={styles.snsPick}>
              {allowedInstagramPostTypes.map((postType) => {
                const isSelected = instagramPostType === postType;
                const isFull = campaign.data.fullOptions.some(
                  (full) => full.subType === "INSTAGRAM" && full.option === postType,
                );
                return (
                  <li key={postType}>
                    <label
                      className={`${styles.snsItem} ${
                        isFull ? styles.snsItemDisabled : ""
                      } ${isSelected ? styles.snsItemSelected : ""}`}
                    >
                      <div className={styles.snsRow}> {/* new */}
                        <div className={styles.snsName}>
                          {INSTAGRAM_POST_TYPE_LABEL[postType]}
                          {isFull && (
                            <span style={{ marginLeft: 8, color: "#6b7280", fontSize: 11 }}>
                              {t("pages.apply.fullTag")}
                            </span>
                          )}
                        </div>
                        <input
                          type="radio"
                          name="instagram-post-type"
                          checked={isSelected}
                          disabled={isFull}
                          onChange={() => setInstagramPostType(postType)}
                        />
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
            {instagramPostTypeMissing && (
              <p style={{ color: "#ef4444", fontSize: 13 }}>{t("pages.apply.selectPostType")}</p>
            )}
          </section>
        )}

        {showProductOptionStep && (
          <section className={styles.sec}>
            <SectionHead // new
              no={stepNo("productOptions")}
              title={t("pages.apply.productOptionsTitle")}
              desc={t("pages.apply.productOptionsDesc")}
            />
            {productOptionGroups.map((group) => {
              const selected = productOptionValues[group.name] ?? [];
              return (
                <div key={group.name} className={styles.optionGroup}> {/* new */}
                  <div className={styles.optionGroupHead}> {/* new */}
                    <span className={styles.optionGroupName}>{group.name}</span> {/* new */}
                    {group.multiple && (
                      <span className={styles.optionGroupBadge}> {/* new */}
                        {t("pages.apply.multipleChoice")}
                      </span>
                    )}
                    <span className={styles.optionGroupCount}> {/* new */}
                      <span
                        className={
                          selected.length > 0 ? styles.optionGroupCountOn : ""
                        }
                      >
                        {selected.length}
                      </span>
                      {` / ${group.values.length}`}
                    </span>
                  </div>
                  <ul className={styles.optionGrid}>
                    {group.values.map((value) => {
                      const isSelected = selected.includes(value);
                      return (
                        <li key={value}>
                          <label
                            className={`${styles.optionItem} ${
                              isSelected ? styles.optionItemSelected : ""
                            }`}
                          >
                            <span>{value}</span>
                            <input
                              type={group.multiple ? "checkbox" : "radio"}
                              name={`product-option-${group.name}`}
                              checked={isSelected}
                              onChange={() =>
                                setProductOptionValues((prev) => ({
                                  ...prev,
                                  [group.name]: toggleProductOptionValue(
                                    prev[group.name] ?? [],
                                    value,
                                    group.multiple,
                                  ),
                                }))
                              }
                            />
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {productOptionMissing && (
              <p style={{ color: "#ef4444", fontSize: 13 }}>
                {t("pages.apply.selectProductOption")} {/* new */}
              </p>
            )}
          </section>
        )}

        {isSurveyCampaign && (
          <section className={styles.sec}>
            <SectionHead // new
              no={stepNo("attachments")}
              title={t("pages.apply.attachmentsTitle")}
              desc={t("pages.apply.attachmentsHint")}
            />
            <button
              type="button"
              className={styles.attachPick}
              disabled={
                attachmentUpload.uploading || attachmentUpload.remaining <= 0
              }
              onClick={() => attachmentUpload.fileInputRef.current?.click()}
            >
              {attachmentUpload.uploading
                ? t("application.attachmentUpload.uploading")
                : attachmentUpload.remaining <= 0
                  ? t("application.attachmentUpload.limitReached")
                  : t("application.attachmentUpload.dropzoneMain")}
            </button>
            <input
              ref={attachmentUpload.fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              hidden
              onChange={(event) => {
                attachmentUpload.handleFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <div className={styles.snsCond}>
              {attachmentUpload.attachments.length}/{MAX_APPLY_IMAGES}{" "}
              {t("application.attachmentUpload.unitSuffix")}
            </div>
            {attachmentUpload.attachments.length > 0 && (
              <div className={styles.attachGrid}>
                {attachmentUpload.attachments.map((attachment, index) => (
                  <div key={attachment.objectKey} className={styles.attachTile}>
                    <img src={attachment.previewUrl} alt={attachment.name} />
                    <button
                      type="button"
                      className={styles.attachRemove}
                      onClick={() => attachmentUpload.removeAttachment(index)}
                      aria-label={t("application.attachmentUpload.removeAriaLabel")}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            {attachmentUpload.error && (
              <p style={{ color: "#ef4444", fontSize: 13 }}>
                {attachmentUpload.error}
              </p>
            )}
            {attachmentMissing && (
              <p style={{ color: "#ef4444", fontSize: 13 }}>
                {t("pages.apply.attachmentsRequired")} {/* new */}
              </p>
            )}
          </section>
        )}

        {showAddressStep && ( // SNS/단순 리뷰: 배송이 있으므로 주소 확인 노출
          <section className={styles.sec}>
            <SectionHead // new
              no={stepNo("address")}
              title={t("pages.apply.addressTitle")}
              desc={t("pages.apply.addressSectionDesc")}
            />
            {me.data?.address ? (
              <>
                <div className={styles.address}>
                  〒{me.data.address.postalCode}
                  <br />
                  {me.data.address.prefecture}
                  {me.data.address.city}
                  {me.data.address.addressLine1}
                  {me.data.address.addressLine2 ? ` ${me.data.address.addressLine2}` : ""}
                </div>
                <label className={styles.chk}>
                  <input
                    type="checkbox"
                    checked={addressConfirmed}
                    onChange={() => setAddressConfirmed((prev) => !prev)}
                  />
                  <span>{t("pages.apply.confirmAddress")}</span>
                </label>
                <button
                  type="button"
                  className={styles.addressEdit}
                  onClick={() => nav("/me/address")}
                >
                  {t("pages.apply.editAddress")}
                </button>
                <p className={styles.addressNotice}>{t("pages.apply.addressNotice")}</p>
                <p className={`${styles.addressNotice} ${styles.addressNoticeCaution}`}>
                  {t("pages.apply.addressCaution")}
                </p>
              </>
            ) : (
              <div className={`${styles.address} ${styles.addressMissing}`}>
                {t("pages.apply.addressMissing")}
                <button
                  type="button"
                  className={styles.addressEdit}
                  onClick={() => nav("/me/address")}
                >
                  {t("pages.apply.registerAddress")}
                </button>
              </div>
            )}
          </section>
        )}

        <section className={styles.sec}>
          <SectionHead // new
            no={stepNo("confirm")}
            title={t("pages.apply.confirmSectionTitle")}
            desc={t("pages.apply.confirmSectionDesc")}
          />
          {activeConfirmKeys.map((k) => (
            <label key={k} className={styles.chk}>
              <input type="checkbox" checked={agreed.has(k)} onChange={() => toggleAgree(k)} />
              <span>{confirmLabel(k, campaign.data.postingPeriodDays, publishWindow)}</span> {/* new */}
            </label>
          ))}
          {/* 보수가 있는 캠페인에서만 무상 참여 희망을 받는다. 선택 사항이라 응모 버튼을 막지 않는다.
              노출 판정은 캠페인 보수 설정으로 한다 — 선택한 채널 기준으로 하면
              아직 채널을 고르기 전에는 항목이 보이지 않는다. */}
          {isPaidCampaign && (
            <>
              <label className={styles.chk}>
                <input
                  type="checkbox"
                  checked={freeParticipation}
                  onChange={() => setFreeParticipation((prev) => !prev)}
                />
                <span>{t("pages.apply.freeParticipation")}</span> {/* new */}
              </label>
              <p className={styles.chkDesc}>
                {t("pages.apply.freeParticipationDesc")} {/* new */}
              </p>
            </>
          )}
        </section>

        {error && <Toast message={error} onDismiss={() => setError(null)} />}
      </div>

      <div className={styles.cta}>
        <PrimaryButton
          disabled={
            isClosed ||
            !allAgreed ||
            !hasSelection ||
            instagramPostTypeMissing ||
            productOptionMissing ||
            attachmentMissing ||
            attachmentUpload.uploading ||
            qualifying.length === 0 ||
            requiredNotQualified.length > 0 || // 필수 서브타입 자격 미달 시 응모 자체 불가
            (!isFakePurchaseCampaign && (!me.data?.address || !addressConfirmed)) ||
            apply.isPending
          }
          onClick={() => apply.mutate()}
        >
          {isClosed
            ? closure.reason === "full"
              ? t("pages.apply.ctaFull")
              : t("pages.apply.ctaClosed")
            : apply.isPending
              ? t("pages.apply.ctaSubmitting")
              : t("pages.apply.ctaSubmit")}
        </PrimaryButton>
      </div>
    </div>
  );
}
