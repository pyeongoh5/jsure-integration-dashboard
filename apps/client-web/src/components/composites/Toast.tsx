import { useEffect } from "react";
import { t } from "@i18n";
import styles from "./Toast.module.css";

interface Props {
  message: string;
  onDismiss: () => void;
  /** 자동 닫힘 시간(ms). 0 이면 자동 닫힘 없음. */
  autoDismissMs?: number;
  variant?: "error" | "info";
  /** 위치 조정용 추가 클래스 — 헤더가 있는 화면은 top 을 내려 겹침을 피한다. */
  className?: string;
}

export function Toast({
  message,
  onDismiss,
  autoDismissMs = 4000,
  variant = "error",
  className,
}: Props) {
  useEffect(() => {
    if (autoDismissMs <= 0) return;
    const timer = window.setTimeout(onDismiss, autoDismissMs);
    return () => window.clearTimeout(timer);
  }, [message, autoDismissMs, onDismiss]);

  return (
    <div
      className={[
        styles.root,
        variant === "info" ? styles.info : styles.error,
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      role="status"
      aria-live="polite"
    >
      <span className={styles.message}>{message}</span>
      <button
        type="button"
        className={styles.close}
        onClick={onDismiss}
        aria-label={t("components.toast.closeAriaLabel")}
      >
        ×
      </button>
    </div>
  );
}
