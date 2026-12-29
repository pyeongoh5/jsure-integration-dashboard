import { useCallback } from "react";

const STORAGE_KEY = "client-web:popupHideUntil";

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

/** 체크 시각과 무관하게 "오늘(로컬 날짜) 자정"까지의 타임스탬프 — 날짜가 바뀌면 바로 다시 노출된다. */
function endOfToday(): number {
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  return now.getTime();
}

/** "오늘 하루 보지 않기" 상태를 기기 로컬스토리지에 달력 날짜 단위로 저장한다. */
export function usePopupHide() {
  const shouldHide = useCallback((popupId: string): boolean => {
    const hideUntil = readHideUntil();
    const until = hideUntil[popupId];
    if (!until) return false;
    return Date.now() < until;
  }, []);

  const hideForDay = useCallback((popupId: string) => {
    const hideUntil = readHideUntil();
    hideUntil[popupId] = endOfToday();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hideUntil));
  }, []);

  return { shouldHide, hideForDay };
}
