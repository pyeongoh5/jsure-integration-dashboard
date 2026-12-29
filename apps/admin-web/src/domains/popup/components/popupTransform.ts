import type { PopupResponse } from "@jsure/shared";

export type PopupRow = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  periodLabel: string;
  status: "inactive" | "scheduled" | "active" | "ended";
  priority: number;
  isActive: boolean;
  authorName: string;
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function toPopupRow(popup: PopupResponse, now: Date = new Date()): PopupRow {
  const start = new Date(popup.startAt);
  const end = new Date(popup.endAt);
  let status: PopupRow["status"];
  if (!popup.isActive) status = "inactive";
  else if (start > now) status = "scheduled";
  else if (end <= now) status = "ended";
  else status = "active";
  return {
    id: popup.id,
    title: popup.title,
    startAt: popup.startAt,
    endAt: popup.endAt,
    periodLabel: `${formatDateTime(popup.startAt)} ~ ${formatDateTime(popup.endAt)}`,
    status,
    priority: popup.priority,
    isActive: popup.isActive,
    authorName: popup.authorName ?? "—",
  };
}

export function toDateTimeLocalInputValue(iso: string): string {
  const date = new Date(iso);
  const tzOffsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
}

export function fromDateTimeLocalInputValue(value: string): string {
  return new Date(value).toISOString();
}
