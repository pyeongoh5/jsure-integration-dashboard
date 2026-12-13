import { useState } from "react";
import { MAX_REWARD_OVERRIDE_JPY } from "@jsure/shared";
import { ConfirmDialog } from "@/components/composites/ConfirmDialog";
import { useT } from "@/lib/i18n";
import styles from "@/pages/Applicants/Applicants.module.css";
import type { Applicant } from "./types";

type Props = {
  applicant: Applicant;
  mutating: boolean;
  error: string | null;
  /** 이 응모의 확정 보수(0 = 무상). null 이면 캠페인 보수 설정대로. */
  onConfirm: (rewardOverrideJpy: number | null) => void;
  onCancel: () => void;
};

export function ApplicantApproveDialog({
  applicant,
  mutating,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const t = useT();
  // 인플루언서가 무상 희망을 체크하고 응모했으면 그대로 켠 상태로 연다 — 매니저가 끌 수 있다.
  const [free, setFree] = useState(applicant.rewardOverrideJpy === 0);
  const [rewardInput, setRewardInput] = useState(() =>
    applicant.rewardOverrideJpy && applicant.rewardOverrideJpy > 0
      ? String(applicant.rewardOverrideJpy)
      : "",
  );

  const trimmed = rewardInput.trim();
  const parsedReward = /^[0-9]+$/.test(trimmed) ? Number(trimmed) : null;
  // 빈 칸은 "캠페인 설정대로"라는 유효한 선택이고, 숫자가 아니거나 상한 초과면 막는다.
  const rewardInvalid =
    !free &&
    trimmed !== "" &&
    (parsedReward === null || parsedReward > MAX_REWARD_OVERRIDE_JPY);

  const resolveReward = (): number | null => {
    if (free) return 0;
    return parsedReward;
  };

  return (
    <ConfirmDialog
      open
      title={t("domains.application.applicants.approveDialog.title")}
      subtitle={
        <>
          <div>
            {applicant.name}
            {applicant.handle ? `(@${applicant.handle})` : ""} —{" "}
            {applicant.campaign}
          </div>
          {applicant.rewardOverrideJpy === 0 && (
            <div className={styles.dialogHint}>
              {t(
                "domains.application.applicants.approveDialog.freeRewardRequested",
              )}
            </div>
          )}
          <label className={styles.rewardCheck}>
            <input
              type="checkbox"
              checked={free}
              onChange={() => setFree((prev) => !prev)}
              disabled={mutating}
            />
            <span>
              {t("domains.application.applicants.approveDialog.freeReward")}
            </span>
          </label>
          {!free && (
            <label className={styles.rewardLabel}>
              {t("domains.application.applicants.approveDialog.rewardLabel")}
              <input
                className={styles.rewardInput}
                type="text"
                inputMode="numeric"
                value={rewardInput}
                onChange={(event) => setRewardInput(event.target.value)}
                disabled={mutating}
              />
            </label>
          )}
          {!free && (
            <div className={styles.dialogHint}>
              {t(
                "domains.application.applicants.approveDialog.rewardTotalHint",
              )}
            </div>
          )}
          {rewardInvalid && (
            <div className={styles.mutationError}>
              {t("domains.application.applicants.approveDialog.rewardInvalid")}
            </div>
          )}
          {error && <div className={styles.mutationError}>{error}</div>}
        </>
      }
      confirmLabel={
        mutating
          ? t("components.confirmDialog.processing")
          : t("domains.application.applicants.actions.approve")
      }
      cancelLabel={t("common.cancel")}
      tone="primary"
      busy={mutating}
      confirmDisabled={rewardInvalid}
      onConfirm={() => onConfirm(resolveReward())}
      onCancel={onCancel}
    />
  );
}
