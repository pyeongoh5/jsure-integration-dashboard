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
import { t } from "@i18n";
import { PageHeader } from "../../components/composites/PageHeader";
import { PrimaryButton } from "../../components/composites/PrimaryButton";
import { Toast } from "../../components/composites/Toast";
import styles from "./Apply.module.css";

const CONFIRM_KEYS_SNS = [
  "PR_LABEL",
  "DEADLINE",
  "INSIGHTS",
  "YAKKIHO",
  "GUIDELINE",
  "LINE_SNS_ID",
] as const;
const CONFIRM_KEYS_FAKE_PURCHASE = [
  "NATURAL_REVIEW", // 가구매는 PR 표기 대신 자연스러운 리뷰 항목
  "DEADLINE",
  "YAKKIHO",
  "GUIDELINE",
  "LINE_SNS_ID",
] as const;

const CONFIRM_KEYS_SIMPLE_REVIEW = [
  "PR_LABEL", // 가구매는 PR 표기 대신 자연스러운 리뷰 항목
  "DEADLINE",
  "YAKKIHO",
  "GUIDELINE",
  "LINE_SNS_ID",
] as const;

type ConfirmKey =
  | (typeof CONFIRM_KEYS_SNS)[number]
  | (typeof CONFIRM_KEYS_FAKE_PURCHASE)[number]
  | (typeof CONFIRM_KEYS_SIMPLE_REVIEW)[number];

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

export function Apply() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [agreed, setAgreed] = useState<Set<string>>(new Set());
  const [selectedSns, setSelectedSns] = useState<Set<CampaignSubType>>(new Set());
  const [instagramPostType, setInstagramPostType] = useState<InstagramPostType | null>(null);
  // 제품 옵션 선택값 — 옵션명 → 선택한 값.
  const [productOptionValues, setProductOptionValues] = useState<
    Record<string, string>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [addressConfirmed, setAddressConfirmed] = useState(false);

  const campaign = useCampaign(id);
  const me = useQuery({ queryKey: ["me"], queryFn: fetchMe });

  const isFakePurchaseCampaign = campaign.data?.category === "FAKE_PURCHASE";
  const isSimpleReviewCampaign = campaign.data?.category === "SIMPLE_REVIEW";
  // 앙케이트는 채널 개념이 없어 선택 UI 없이 모집 1행이 자동 선택된다.
  const isSurveyCampaign = campaign.data?.category === "SURVEY";
  let activeConfirmKeys: readonly ConfirmKey[];

  if (isFakePurchaseCampaign) {
    activeConfirmKeys = CONFIRM_KEYS_FAKE_PURCHASE;
  } else if (isSimpleReviewCampaign || isSurveyCampaign) {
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

  // 제품 옵션(호수/사이즈 등) — 캠페인이 요구하는 그룹마다 1개씩 고른다.
  const productOptionGroups = campaign.data?.productOptions ?? [];
  const productOptions = useMemo<ApplicationProductOption[]>(() => {
    return productOptionGroups.flatMap((group) => {
      const value = productOptionValues[group.name];
      return value ? [{ name: group.name, value }] : [];
    });
  }, [productOptionGroups, productOptionValues]);
  const productOptionMissing =
    productOptions.length !== productOptionGroups.length;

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

  function toggleSns(s: CampaignSubType) {
    if (requiredSubTypes.includes(s)) return; // 필수 서브타입은 해제 불가 방어
    setSelectedSns((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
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
  // 응모는 캠페인 단위 1건 — 취소 이력 포함 재응모 불가.
  if (campaign.data.hasApplied) {
    return (
      <div>
        <PageHeader showBack />
        <div style={{ padding: 60, textAlign: "center", color: "#6b7280" }}>
          {campaign.data.hasCancelled
            ? t("pages.campaignDetail.cancelledNotice")
            : t("pages.apply.alreadyAppliedNotice")}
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
          <div className={styles.camTitle}>{campaign.data.title}</div>
          {/* 서브타입/옵션 미선택이면 금액 미확정 — "-" 로 표기 */}
          <div className={styles.camReward}>
            {rewardJpy === null ? "-" : formatYen(rewardJpy)} {/* new */}
          </div>
        </div>

        {isFakePurchaseCampaign && (
          <section className={styles.sec}>
            <h3>{t("pages.apply.fakePurchaseSectionTitle")}</h3>
            {campaign.data.recruits.map((r) => (
              <div key={r.subType} className={styles.snsCond}>
                {t("campaign.detail.productPrice")}: ¥
                {(r.productPriceJpy ?? 0).toLocaleString("ja-JP")}
              </div>
            ))}
          </section>
        )}
        {/* SIMPLE_REVIEW 도 SNS 처럼 서브타입 선택 UI 노출. 앙케이트는 선택할 채널이 없다. */}
        {!isFakePurchaseCampaign && !isSurveyCampaign && (
          <section className={styles.sec}>
            <h3>{t("pages.apply.snsSectionTitle")}</h3>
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
                  const isExcluded = campaign.data.excludedSubTypes.includes(r.subType);
                  const myFollowers = (followerByMySns as Map<CampaignSubType, number>).get(
                    r.subType,
                  );
                  const isSelected = selectedSns.has(r.subType);
                  const isRequired = r.isRequired;
                  const isFull = campaign.data.fullSubTypes.includes(r.subType);
                  const disabled = !isQualifying || isExcluded || isRequired || isFull; // 필수 서브타입은 해제 불가, 정원 찬 서브타입은 선택 불가
                  return (
                    <li key={r.subType}>
                      <label
                        className={`${styles.snsItem} ${
                          disabled ? styles.snsItemDisabled : ""
                        } ${isSelected ? styles.snsItemSelected : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={disabled}
                          onChange={() => toggleSns(r.subType)}
                        />
                        <div className={styles.snsInfo}>
                          <div className={styles.snsName}>
                            {SNS_LABEL[r.subType]}
                            {isExcluded && (
                              <span style={{ marginLeft: 8, color: "#ef4444", fontSize: 11 }}>
                                {t("pages.apply.excludedTag")}
                              </span>
                            )}
                            {isRequired && !isExcluded && (
                              <span style={{ marginLeft: 8, color: "#2563eb", fontSize: 11 }}>
                                {t("pages.apply.requiredBadge")}
                              </span>
                            )}
                            {isFull && !isExcluded && (
                              <span style={{ marginLeft: 8, color: "#6b7280", fontSize: 11 }}>
                                {t("pages.apply.fullTag")}
                              </span>
                            )}
                          </div>
                          {isFakePurchaseSubType(r.subType) ? (
                            <div className={styles.snsCond}>
                              {t("campaign.detail.productPrice")}: ¥
                              {(r.productPriceJpy ?? 0).toLocaleString("ja-JP")}
                            </div>
                          ) : isSimpleReviewCampaign ? ( // 단순 리뷰는 서브타입만 표기
                            <div className={styles.snsCond}>{SNS_LABEL[r.subType]}</div>
                          ) : (
                            <div className={styles.snsCond}>
                              {t("pages.apply.condPrefix")}
                              {SNS_FOLLOWER_LABEL[r.subType]}{" "}
                              {r.minFollowers > 0
                                ? `${r.minFollowers.toLocaleString("ja-JP")}${t("pages.apply.followerMinSuffix")}`
                                : t("pages.apply.noLimit")}
                              {myFollowers !== undefined && (
                                <>
                                  {t("pages.apply.currentPrefix")}
                                  {myFollowers.toLocaleString("ja-JP")}
                                  {t("pages.apply.currentSuffix")}
                                </>
                              )}
                              {myFollowers === undefined && <>{t("pages.apply.notRegistered")}</>}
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

        {wantsInstagram && allowedInstagramPostTypes.length > 0 && (
          <section className={styles.sec}>
            <h3>{t("pages.apply.instagramPostTypeTitle")}</h3>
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
                      <input
                        type="radio"
                        name="instagram-post-type"
                        checked={isSelected}
                        disabled={isFull}
                        onChange={() => setInstagramPostType(postType)}
                      />
                      <div className={styles.snsInfo}>
                        <div className={styles.snsName}>
                          {INSTAGRAM_POST_TYPE_LABEL[postType]}
                          {isFull && (
                            <span style={{ marginLeft: 8, color: "#6b7280", fontSize: 11 }}>
                              {t("pages.apply.fullTag")}
                            </span>
                          )}
                        </div>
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

        {productOptionGroups.length > 0 && (
          <section className={styles.sec}>
            <h3>{t("pages.apply.productOptionsTitle")}</h3> {/* new */}
            {productOptionGroups.map((group) => (
              <div key={group.name}>
                <div className={styles.snsCond}>{group.name}</div>
                <ul className={styles.snsPick}>
                  {group.values.map((value) => {
                    const isSelected = productOptionValues[group.name] === value;
                    return (
                      <li key={value}>
                        <label
                          className={`${styles.snsItem} ${
                            isSelected ? styles.snsItemSelected : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name={`product-option-${group.name}`}
                            checked={isSelected}
                            onChange={() =>
                              setProductOptionValues((prev) => ({
                                ...prev,
                                [group.name]: value,
                              }))
                            }
                          />
                          <div className={styles.snsInfo}>
                            <div className={styles.snsName}>{value}</div>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {productOptionMissing && (
              <p style={{ color: "#ef4444", fontSize: 13 }}>
                {t("pages.apply.selectProductOption")} {/* new */}
              </p>
            )}
          </section>
        )}

        {isSurveyCampaign && (
          <section className={styles.sec}>
            <h3>{t("pages.apply.attachmentsTitle")}</h3> {/* new */}
            <p className={styles.attachHint}>
              {t("pages.apply.attachmentsHint")} {/* new */}
            </p>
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

        {!isFakePurchaseCampaign && ( // SNS/단순 리뷰: 배송이 있으므로 주소 확인 노출
          <section className={styles.sec}>
            <h3>{t("pages.apply.addressTitle")}</h3>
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
          <h3>{t("pages.apply.confirmSectionTitle")}</h3>
          {activeConfirmKeys.map((k) => (
            <label key={k} className={styles.chk}>
              <input type="checkbox" checked={agreed.has(k)} onChange={() => toggleAgree(k)} />
              <span>{confirmLabel(k, campaign.data.postingPeriodDays, publishWindow)}</span> {/* new */}
            </label>
          ))}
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
