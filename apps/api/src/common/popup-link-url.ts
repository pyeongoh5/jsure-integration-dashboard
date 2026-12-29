import type { PopupLinkType } from "@jsure/shared";

/**
 * CAMPAIGN/NOTICE 타입은 어드민이 입력한 linkUrl이 없다 — 대상 id로부터 내부 경로를
 * 매번 다시 계산한다. campaignId/noticeId가 바뀌어도 linkUrl을 별도로 동기화할 필요가
 * 없도록 하기 위함이다.
 */
export function derivePopupLinkUrl(popup: {
  linkType: PopupLinkType;
  linkUrl: string | null;
  campaignId: string | null;
  noticeId: string | null;
}): string | null {
  switch (popup.linkType) {
    case "EXTERNAL":
      return popup.linkUrl;
    case "CAMPAIGN":
      return popup.campaignId ? `/campaigns/${popup.campaignId}` : null;
    case "NOTICE":
      return popup.noticeId ? `/notices/${popup.noticeId}` : null;
  }
}
