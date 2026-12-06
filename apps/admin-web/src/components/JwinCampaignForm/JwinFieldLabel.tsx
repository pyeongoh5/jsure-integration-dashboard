import type { ReactNode } from "react";
import styles from "./JwinCampaignTabs.module.css";

type Props = {
  children: ReactNode;
  /** 필수 입력이면 라벨 옆에 * 를 붙인다. */
  required?: boolean;
};

/**
 * J-WIN 폼의 입력 라벨. 어느 칸이 필수인지 제출해 보기 전에 알 수 있도록
 * 표시를 라벨 쪽에 둔다 — 전에는 제출해야 에러 한 줄이 떴다.
 */
export function JwinFieldLabel({ children, required }: Props) {
  return (
    <span className={styles.fieldLabel}>
      {children}
      {required && (
        <span className={styles.requiredMark} aria-hidden="true">
          *
        </span>
      )}
    </span>
  );
}
