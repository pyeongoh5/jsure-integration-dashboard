import type { ReactNode } from "react";
import type { AdminTranslationKey } from "@i18n/admin";
import { formatProductOptions, SUB_TYPE_LABEL } from "@jsure/shared";
import { subTypeOptionLabel } from "@/domains/application/subTypeOptionLabel";
import {
  ActionMenu,
  ScrollTable,
  SnsHandleCell,
  SnsProfileLink,
  SubTypeIcon,
  SubTypePill,
  TagChipList,
} from "@/components/composites";
import { Button } from "@/components/ui";
import { GENDER_LABEL_KEY, RESIDENCE_LABEL_KEY } from "@/domains/influencer";
import { useT } from "@/lib/i18n";
import {
  APPLICANT_STATUS_LABEL,
  CATEGORY_LABEL_KO,
  type Applicant,
  type ApplicantStatus,
} from "./types";
import styles from "@/pages/Applicants/Applicants.module.css";
import shared from "../application.module.css";

type TranslateFunction = ReturnType<typeof useT>;

type ActionHandlers = {
  onApprove: (applicant: Applicant) => void;
  onReject: (applicant: Applicant) => void;
  onUndo: (applicant: Applicant) => void;
  onShip: (applicant: Applicant) => void;
  onDeliver: (applicant: Applicant) => void;
  onMemo: (applicant: Applicant) => void;
  onDetail: (applicant: Applicant) => void;
  onHistory: (applicant: Applicant) => void;
  onForceCancel: (applicant: Applicant) => void;
};

/**
 * 상세 다이얼로그를 열 수 있는 카테고리.
 * 가구매는 주문번호·영수증을, 앙케이트는 응모 이미지를 여기서만 볼 수 있다
 * (앙케이트는 응모 시 이미지 첨부가 필수라 승인 판단에 직접 쓰인다).
 */
const CATEGORIES_WITH_DETAIL: Applicant["category"][] = [
  "FAKE_PURCHASE",
  "SURVEY",
];

function renderActions(applicant: Applicant, handlers: ActionHandlers, t: TranslateFunction) {
  const detailButton = CATEGORIES_WITH_DETAIL.includes(applicant.category) ? (
    <Button variant="secondary" size="sm" onClick={() => handlers.onDetail(applicant)}>
      {t("domains.application.applicants.actions.detail")}
    </Button>
  ) : null;
  // 메모·이력·참여 취소는 자주 쓰지 않는데 자리를 많이 먹어 단계별 주요 액션을
  // 가린다. 더보기로 접어 액션 칸에는 그 단계에서 실제로 누를 버튼만 남긴다.
  //
  // 강제 취소는 모든 단계에서 가능하다 — 반려·재제출 대기 건도 정리해야 할 때가 있다.
  // 차단은 서버가 판단한다(이미 취소됨·정산 존재 — force-cancel.ts).
  // 이 목록에는 취소된 건이 오지 않으므로 화면에서 거를 상태가 없다.
  const moreMenu = (
    <ActionMenu
      ariaLabel={t("domains.application.applicants.actions.more")}
      items={[
        {
          key: "memo",
          label: t("domains.application.applicants.actions.memo"),
          onSelect: () => handlers.onMemo(applicant),
        },
        {
          key: "history",
          label: t("domains.application.applicants.actions.history"),
          onSelect: () => handlers.onHistory(applicant),
        },
        {
          key: "forceCancel",
          label: t("domains.application.forceCancel.action"),
          onSelect: () => handlers.onForceCancel(applicant),
          danger: true,
        },
      ]}
    />
  );
  // 배송 단계를 갖는 카테고리 — 가구매만 발송·배송 조작이 없다.
  const hasShipping = applicant.category !== "FAKE_PURCHASE";

  switch (applicant.status) {
    case "APPLIED":
      return (
        <div className={styles.actions}>
          <Button variant="primary" size="sm" onClick={() => handlers.onApprove(applicant)}>
            {t("domains.application.applicants.actions.approve")}
          </Button>
          <Button variant="danger" size="sm" onClick={() => handlers.onReject(applicant)}>
            {t("domains.application.applicants.actions.reject")}
          </Button>
          {detailButton}
          {moreMenu}
        </div>
      );
    case "PRE_SHIP":
      return (
        <div className={styles.actions}>
          {hasShipping && (
            <Button variant="primary" size="sm" onClick={() => handlers.onShip(applicant)}>
              {t("domains.application.applicants.actions.enterTracking")}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => handlers.onUndo(applicant)}>
            {t("domains.application.applicants.actions.undo")}
          </Button>
          {detailButton}
          {moreMenu}
        </div>
      );
    case "SHIPPING":
      return (
        <div className={styles.actions}>
          {/* 송장 없이 선발송한 건 — 번호를 확보하면 여기서 사후 등록한다 */}
          {hasShipping && !applicant.trackingNumber?.trim() && (
            <Button variant="secondary" size="sm" onClick={() => handlers.onShip(applicant)}>
              {t("domains.application.applicants.actions.enterTracking")}
            </Button>
          )}
          {hasShipping && (
            <Button variant="primary" size="sm" onClick={() => handlers.onDeliver(applicant)}>
              {t("domains.application.applicants.actions.deliver")}
            </Button>
          )}
          {detailButton}
          {moreMenu}
        </div>
      );
    case "DELIVERED":
    case "POST_DUE":
    case "AWAITING_REVIEW":
      // 인플루언서 측 작업 대기 단계 — 운영자가 할 액션 없음.
      return (
        <div className={styles.actions}>
          {detailButton}
          {moreMenu}
        </div>
      );
    case "AWAITING_ORDER":
      return (
        <div className={styles.actions}>
          <Button variant="secondary" size="sm" onClick={() => handlers.onUndo(applicant)}>
            {t("domains.application.applicants.actions.undo")}
          </Button>
          {detailButton}
          {moreMenu}
        </div>
      );
    case "REJECTED":
      return (
        <div className={styles.actions}>
          <Button variant="secondary" size="sm" onClick={() => handlers.onUndo(applicant)}>
            {t("domains.application.applicants.actions.undo")}
          </Button>
          {detailButton}
          {moreMenu}
        </div>
      );
  }
}

function renderCategory(applicant: Applicant, t: TranslateFunction) {
  const className =
    applicant.category === "SNS" ? shared.categoryBadgeSns : shared.categoryBadgeFake;
  return (
    <span className={`${shared.categoryBadge} ${className}`}>
      {t(CATEGORY_LABEL_KO[applicant.category])}
    </span>
  );
}

const STATUS_BADGE_CLASS: Record<ApplicantStatus, string | undefined> = {
  APPLIED: styles.statusApplied,
  PRE_SHIP: styles.stagePillPre,
  SHIPPING: styles.stagePillShipping,
  DELIVERED: styles.stagePillDelivered,
  POST_DUE: styles.stagePillPostDue,
  AWAITING_ORDER: styles.stagePillPre,
  AWAITING_REVIEW: styles.stagePillReviewDue,
  REJECTED: styles.statusRejected,
};

function renderStatus(applicant: Applicant, t: TranslateFunction) {
  const trackingVisible =
    (applicant.status === "SHIPPING" || applicant.status === "DELIVERED") &&
    applicant.trackingNumber !== null;
  return (
    <div className={styles.stage}>
      <span className={`${styles.stagePill} ${STATUS_BADGE_CLASS[applicant.status]}`}>
        {t(APPLICANT_STATUS_LABEL[applicant.status])}
      </span>
      {trackingVisible && (
        <span className={styles.stageTracking}>
          {applicant.trackingCarrier
            ? `${applicant.trackingCarrier} · ${applicant.trackingNumber}`
            : applicant.trackingNumber}
        </span>
      )}
    </div>
  );
}

const AVATAR_PALETTE = [
  "#ec4899",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#3b82f6",
  "#ef4444",
  "#14b8a6",
  "#6366f1",
];

function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? "#6b7280";
}

function formatFollowers(followers: number): string {
  if (followers >= 1_000_000) return `${(followers / 1_000_000).toFixed(1)}M`;
  if (followers >= 1_000) return `${Math.round(followers / 1_000)}K`;
  return String(followers);
}

type Props = {
  items: Applicant[];
  selected: Set<string>;
  onToggleAll: (checked: boolean) => void;
  onToggleOne: (id: string) => void;
  onApprove: (applicant: Applicant) => void;
  onReject: (applicant: Applicant) => void;
  onUndo: (applicant: Applicant) => void;
  onShip: (applicant: Applicant) => void;
  onDeliver: (applicant: Applicant) => void;
  onMemo: (applicant: Applicant) => void;
  onDetail: (applicant: Applicant) => void;
  onHistory: (applicant: Applicant) => void;
  onForceCancel: (applicant: Applicant) => void;
  /** 목록 끝에 붙일 영역. 무한 스크롤 감시자는 스크롤 컨테이너 안에 있어야 한다. */
  footer?: ReactNode;
};

/**
 * 보수 뱃지 문구. 0 원은 승인 전이면 인플루언서의 희망, 승인 후면 확정이다 —
 * 같은 값이라도 단계에 따라 읽는 뜻이 달라서 라벨을 나눈다.
 */
function rewardBadgeLabel(
  applicant: Applicant,
  t: (key: AdminTranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (applicant.rewardOverrideJpy !== 0) {
    return t("domains.application.applicants.table.rewardOverride", {
      amount: (applicant.rewardOverrideJpy ?? 0).toLocaleString(),
    });
  }
  return applicant.rawStatus === "APPLIED"
    ? t("domains.application.applicants.table.freeRewardRequested")
    : t("domains.application.applicants.table.freeRewardConfirmed");
}

export function ApplicantTable({
  items,
  selected,
  onToggleAll,
  onToggleOne,
  onApprove,
  onReject,
  onUndo,
  onShip,
  onDeliver,
  onMemo,
  onDetail,
  onHistory,
  onForceCancel,
  footer,
}: Props) {
  const t = useT();

  if (items.length === 0) {
    return (
      <div className={styles.card}>
        <div className={styles.empty}>{t("domains.application.applicants.table.empty")}</div>
      </div>
    );
  }

  const allChecked = items.every((applicant) => selected.has(applicant.id));

  return (
    <div className={styles.card}>
      <ScrollTable>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.check}>
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={(event) => onToggleAll(event.target.checked)}
                />
              </th>
              <th>{t("domains.application.applicants.table.influencer")}</th>
              <th>{t("domains.influencer.residence.label")}</th>
              <th>{t("domains.influencer.gender.label")}</th>
              <th>{t("domains.application.applicants.table.campaign")}</th>
              <th>{t("domains.application.applicants.table.category")}</th>
              <th>{t("domains.application.applicants.table.subType")}</th>
              <th>{t("domains.application.applicants.table.productOptions")}</th>
              <th>{t("domains.application.applicants.table.followers")}</th>
              <th>{t("domains.application.applicants.table.appliedAt")}</th>
              <th style={{ textAlign: "center" }}>{t("domains.application.applicants.table.status")}</th>
              <th>{t("domains.application.applicants.table.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((applicant) => (
              <tr key={applicant.id}>
                <td className={styles.check}>
                  <input
                    type="checkbox"
                    checked={selected.has(applicant.id)}
                    onChange={() => onToggleOne(applicant.id)}
                  />
                </td>
                <td>
                  <div className={shared.inf}>
                    <div
                      className={shared.infAvatar}
                      style={{ background: pickAvatarColor(applicant.id) }}
                    >
                      {applicant.name[0]}
                    </div>
                    <div>
                      <div className={shared.infName}>
                        {applicant.name}
                        {applicant.flagged && <span className={shared.flaggedBadge}>{t("domains.application.applicants.table.flagged")}</span>}
                        {applicant.rewardOverrideJpy !== null && (
                          <span className={shared.freeRewardBadge}>
                            {rewardBadgeLabel(applicant, t)}
                          </span>
                        )}
                      </div>
                      <div className={shared.infHandle}>
                        <SnsHandleCell
                          applied={
                            applicant.handle
                              ? {
                                  snsType: applicant.handleSnsType,
                                  handle: applicant.handle,
                                }
                              : null
                          }
                          representative={applicant.representativeSns}
                        />
                        <TagChipList tags={applicant.tags} />
                      </div>
                    </div>
                  </div>
                </td>
                <td width="80">{t(RESIDENCE_LABEL_KEY[applicant.residence])}</td>
                <td width="60">
                  {applicant.gender ? t(GENDER_LABEL_KEY[applicant.gender]) : "—"}
                </td>
                <td>{applicant.campaign}</td>
                <td width="100">{renderCategory(applicant, t)}</td>
                <td>
                  <div className={styles.mediaList}>
                    {applicant.category !== "SNS" ? (
                      <span className={shared.mediaItem}>
                        {applicant.subTypes.map((subType) => (
                          <SubTypePill key={subType} subType={subType} />
                        ))}
                      </span>
                    ) : (
                      applicant.subTypes.map((subType) => {
                        // 선택 옵션(피드/릴스 등) 라벨은 해당 아이콘 옆에 표시.
                        const selected = applicant.selectedOptions.find(
                          (entry) => entry.subType === subType,
                        );
                        return (
                          <span key={subType} className={shared.mediaItem}>
                            <SnsProfileLink
                              subType={subType}
                              handle={applicant.handleBySubType[subType]}
                            >
                              <SubTypeIcon subType={subType} />
                            </SnsProfileLink>
                            {selected && (
                              <span className={shared.mediaLabel}>
                                {subTypeOptionLabel(selected.option, t)}
                              </span>
                            )}
                          </span>
                        );
                      })
                    )}
                  </div>
                </td>
                <td>{formatProductOptions(applicant.productOptions)}</td>
                <td className={styles.num}>
                  {applicant.followersBySubType.length > 1 ? (
                    <div className={styles.followerList}>
                      {applicant.followersBySubType.map((entry) => (
                        <div key={entry.subType}>
                          {SUB_TYPE_LABEL[entry.subType]}:{" "}
                          {formatFollowers(entry.followerCount)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    formatFollowers(applicant.followers)
                  )}
                </td>
                <td className={styles.time}>{applicant.appliedAt}</td>
                <td className={styles.stageCell} style={{ textAlign: "center" }}>
                  {renderStatus(applicant, t)}
                </td>
                <td>
                  {renderActions(
                    applicant,
                    {
                      onApprove,
                      onReject,
                      onUndo,
                      onShip,
                      onDeliver,
                      onMemo,
                      onDetail,
                      onHistory,
                      onForceCancel,
                    },
                    t,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {footer}
      </ScrollTable>
    </div>
  );
}
