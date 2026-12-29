import { useCallback } from "react";

const STORAGE_KEY = "client-web:popupHideUntil";
const DAY_MS = 24 * 60 * 60 * 1000;

function readHideUntil(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    return parsed as Record<string, number>;
  } catch {
    return {};
  }
}

/** "오늘 하루 보지 않기" 상태를 기기 로컬스토리지에 24시간 단위로 저장한다. */
export function usePopupHide() {
  const shouldHide = useCallback((popupId: string): boolean => {
    const hideUntil = readHideUntil();
    const until = hideUntil[popupId];
    if (!until) return false;
    return Date.now() < until;
  }, []);

  const hideForDay = useCallback((popupId: string) => {
    const hideUntil = readHideUntil();
    hideUntil[popupId] = Date.now() + DAY_MS;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hideUntil));
  }, []);

  return { shouldHide, hideForDay };
}
