import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { DailyActionAlertKind, DailyActionAlertTarget } from "@jsure/shared";
import type { AdminTranslationKey } from "@i18n/admin";
import { Button, Checkbox, Dialog, buttonClassNames } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { getDailyActionAlertTargets, sendDailyActionReminders } from "../api";
import styles from "./OverviewBoard.module.css";

/** 알림 종류별 문구. 두 종류가 같은 다이얼로그를 쓰고 라벨만 다르다. */
const TITLE_KEY: Record<DailyActionAlertKind, AdminTranslationKey> = {
  POST_OVERDUE: "pages.overview.alerts.postOverdue",
  INSIGHT_OVERDUE: "pages.overview.alerts.insightOverdue",
  DELIVERY_UNCONFIRMED: "pages.overview.alerts.deliveryUnconfirmed",
};

const ELAPSED_KEY: Record<DailyActionAlertKind, AdminTranslationKey> = {
  POST_OVERDUE: "pages.overview.remind.overdueDays",
  INSIGHT_OVERDUE: "pages.overview.remind.overdueDays",
  DELIVERY_UNCONFIRMED: "pages.overview.remind.shippedDaysAgo",
};

/**
 * 같은 대상 집합을 이어서 처리할 수 있는 화면과 상태 필터.
 * 투고 기한 초과 → 투고 대기, 배송 수령 미확인 → 수령 확인 대기,
 * 인사이트 기한 초과 → 제출물 관리의 인사이트 대기.
 *
 * 가구매는 배송·투고가 없어 응모자 관리에서 '리뷰 대기'로 분류되므로, 투고 기한
 * 초과는 두 상태를 함께 걸고 overdue 로 마감 지난 건만 남긴다 — 투고 대기만
 * 걸면 가구매가 통째로 빠지고, overdue 가 없으면 마감 전 건까지 섞인다.
 */
const FOLLOW_UP_LINK: Record<
  DailyActionAlertKind,
  { to: string; labelKey: AdminTranslationKey }
> = {
  POST_OVERDUE: {
    to: "/applicants?status=POST_DUE,AWAITING_REVIEW&overdue=1",
    labelKey: "pages.overview.remind.goToApplicants",
  },
  INSIGHT_OVERDUE: {
    to: "/drafts?status=AWAITING_INSIGHT&overdue=1",
    labelKey: "pages.overview.remind.goToDrafts",
  },
  DELIVERY_UNCONFIRMED: {
    to: "/applicants?status=DELIVERED",
    labelKey: "pages.overview.remind.goToApplicants",
  },
};

type TargetListProps = {
  kind: DailyActionAlertKind;
  targets: DailyActionAlertTarget[];
  selectedIds: Set<string>;
  onToggle: (applicationId: string) => void;
};

function RemindTargetList({
  kind,
  targets,
  selectedIds,
  onToggle,
}: TargetListProps) {
  const t = useT();
  return (
    <div className={styles.targetList}>
      {targets.map((target) => (
        <label key={target.applicationId} className={styles.targetRow}>
          <Checkbox
            checked={selectedIds.has(target.applicationId)}
            // LINE 미연동은 보낼 방법이 없으므로 선택 자체를 막는다.
            disabled={!target.lineLinked}
            onChange={() => onToggle(target.applicationId)}
          />
          <span className={styles.targetMain}>
            <span className={styles.targetName}>{target.influencerName}</span>
            <span className={styles.targetSub}>{target.campaignTitle}</span>
          </span>
          {!target.lineLinked && (
            <span className={styles.targetNoLine}>
              {t("pages.overview.remind.noLine")}
            </span>
          )}
          <span className={styles.targetElapsed}>
            {t(ELAPSED_KEY[kind], { days: target.elapsedDays })}
          </span>
        </label>
      ))}
    </div>
  );
}

type Props = {
  kind: DailyActionAlertKind;
  onClose: () => void;
  /** 발송 후 알림 카운트를 다시 읽기 위한 콜백. */
  onSent: () => void;
};

export function DailyAlertRemindDialog({ kind, onClose, onSent }: Props) {
  const t = useT();
  const [sentCount, setSentCount] = useState<number | null>(null);
  // null 이면 아직 사용자가 선택을 바꾸지 않은 상태 — 기본값(발송 가능한 전원)을 쓴다.
  // 목록 로딩 후 useEffect 로 초기화하지 않아도 되도록 null 을 기본 신호로 쓴다.
  const [pickedIds, setPickedIds] = useState<Set<string> | null>(null);

  const targetsQuery = useQuery({
    queryKey: ["admin", "overview", "daily-alerts", kind, "targets"],
    queryFn: () => getDailyActionAlertTargets(kind),
  });
  const targets = targetsQuery.data?.targets ?? [];

  const sendableIds = targets
    .filter((target) => target.lineLinked)
    .map((target) => target.applicationId);
  const selectedIds = pickedIds ?? new Set(sendableIds);
  const allPicked =
    sendableIds.length > 0 && sendableIds.every((id) => selectedIds.has(id));

  const toggle = (applicationId: string) => {
    const next = new Set(selectedIds);
    if (next.has(applicationId)) next.delete(applicationId);
    else next.add(applicationId);
    setPickedIds(next);
  };

  const sendMutation = useMutation({
    mutationFn: () => sendDailyActionReminders(kind, [...selectedIds]),
    onSuccess: (response) => {
      setSentCount(response.requestedCount);
      onSent();
    },
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={
        <span className={styles.dialogHead}>
          {t(TITLE_KEY[kind])}
          <Link
            to={FOLLOW_UP_LINK[kind].to}
            className={buttonClassNames({ variant: "secondary", size: "sm" })}
            onClick={onClose}
          >
            {t(FOLLOW_UP_LINK[kind].labelKey)}
          </Link>
        </span>
      }
      footer={
        <div className={styles.dialogFooter}>
          <span className={styles.dialogMessage}>
            {sentCount === null
              ? t("pages.overview.remind.notice")
              : t("pages.overview.remind.sent", { count: sentCount })}
          </span>
          <span className={styles.dialogActions}>
            <Button variant="secondary" size="md" onClick={onClose}>
              {t("common.close")}
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={sendMutation.isPending}
              disabled={selectedIds.size === 0}
              onClick={() => sendMutation.mutate()}
            >
              {t("pages.overview.remind.sendSelected", {
                count: selectedIds.size,
              })}
            </Button>
          </span>
        </div>
      }
    >
      {targetsQuery.isPending && (
        <div className={styles.empty}>{t("common.loading")}</div>
      )}
      {targetsQuery.isError && (
        <div className={styles.empty}>{t("pages.overview.loadFailed")}</div>
      )}
      {targetsQuery.isSuccess && targets.length === 0 && (
        <div className={styles.empty}>{t("pages.overview.remind.empty")}</div>
      )}
      {targets.length > 0 && (
        <>
          <div className={styles.targetToolbar}>
            <Checkbox
              checked={allPicked}
              disabled={sendableIds.length === 0}
              onChange={(checked) =>
                setPickedIds(checked ? new Set(sendableIds) : new Set())
              }
              label={t("pages.overview.remind.selectAll")}
            />
            <span className={styles.targetToolbarCount}>
              {t("pages.overview.remind.selectedCount", {
                selected: selectedIds.size,
                total: targets.length,
              })}
            </span>
          </div>
          <RemindTargetList
            kind={kind}
            targets={targets}
            selectedIds={selectedIds}
            onToggle={toggle}
          />
        </>
      )}
    </Dialog>
  );
}
