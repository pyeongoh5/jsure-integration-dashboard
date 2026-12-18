import { useState } from "react";
import { translate } from "@i18n/admin";
import type { CancelReasonCategory } from "@jsure/shared";
import { extractApiErrorMessage } from "@/lib/api";
import { getStoredLanguage } from "@/lib/i18n";
import { toCancelInput } from "../../cancelReason";
import {
  approveApplication,
  deliverApplication,
  forceCancelApplication,
  rejectApplication,
  shipApplication,
  undoApplication,
} from "../api";
import type { Applicant } from "./types";

export type PendingActionType =
  | "approve"
  | "reject"
  | "undo"
  | "ship"
  | "deliver"
  | "forceCancel";

export type PendingAction = {
  type: PendingActionType;
  applicant: Applicant;
};

export type UseApplicantMutationsResult = {
  pending: PendingAction | null;
  mutating: boolean;
  error: string | null;
  openApprove: (applicant: Applicant) => void;
  openReject: (applicant: Applicant) => void;
  openUndo: (applicant: Applicant) => void;
  openShip: (applicant: Applicant) => void;
  openDeliver: (applicant: Applicant) => void;
  openForceCancel: (applicant: Applicant) => void;
  cancel: () => void;
  confirm: (input?: ConfirmInput) => Promise<boolean>;
};

export type ConfirmInput =
  | string
  | { trackingCarrier: string; trackingNumber: string }
  | { reasonCategory: CancelReasonCategory; reason: string }
  | { rewardOverrideJpy: number | null };

function extractErrorMessage(err: unknown): string {
  return extractApiErrorMessage(
    err,
    translate(
      "domains.application.applicants.errors.mutationFailed",
      getStoredLanguage(),
    ),
  );
}

export function useApplicantMutations(
  onMutated: () => void,
): UseApplicantMutationsResult {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = () => {
    setPending(null);
    setError(null);
  };

  const open = (type: PendingActionType) => (applicant: Applicant) => {
    setError(null);
    setPending({ type, applicant });
  };

  const confirm = async (input?: ConfirmInput): Promise<boolean> => {
    if (!pending || mutating) return false;
    setMutating(true);
    setError(null);
    try {
      const id = pending.applicant.id;
      switch (pending.type) {
        case "approve": {
          // 승인 시점의 보수 조건이 곧 확정값 — 다이얼로그가 항상 함께 보낸다.
          const reward =
            typeof input === "object" &&
            input !== null &&
            "rewardOverrideJpy" in input
              ? input.rewardOverrideJpy
              : null;
          await approveApplication(id, reward);
          break;
        }
        case "reject": {
          // 응모 반려 사유는 선택 입력.
          const trimmed = typeof input === "string" ? input.trim() : "";
          await rejectApplication(id, trimmed);
          break;
        }
        case "undo":
          await undoApplication(id);
          break;
        case "ship": {
          // 운송장 번호는 선택 — 송장 채번 전 선발송을 허용한다.
          // 사후 등록(이미 배송중인 건)의 번호 필수 여부는 서버가 막는다.
          if (
            typeof input !== "object" ||
            input === null ||
            !("trackingCarrier" in input) ||
            !input.trackingCarrier.trim()
          ) {
            setError(
              translate(
                "domains.application.applicants.errors.trackingRequired",
                getStoredLanguage(),
              ),
            );
            return false;
          }
          await shipApplication(
            id,
            input.trackingCarrier.trim(),
            input.trackingNumber.trim(),
          );
          break;
        }
        case "deliver":
          await deliverApplication(id);
          break;
        case "forceCancel": {
          const cancelInput = toCancelInput(input);
          if (!cancelInput) {
            setError(
              translate(
                "domains.application.forceCancel.reasonRequired",
                getStoredLanguage(),
              ),
            );
            return false;
          }
          await forceCancelApplication(
            id,
            cancelInput.reasonCategory,
            cancelInput.reason,
          );
          break;
        }
      }
      setPending(null);
      onMutated();
      return true;
    } catch (err) {
      setError(extractErrorMessage(err));
      return false;
    } finally {
      setMutating(false);
    }
  };

  return {
    pending,
    mutating,
    error,
    openApprove: open("approve"),
    openReject: open("reject"),
    openUndo: open("undo"),
    openShip: open("ship"),
    openDeliver: open("deliver"),
    openForceCancel: open("forceCancel"),
    cancel,
    confirm,
  };
}
