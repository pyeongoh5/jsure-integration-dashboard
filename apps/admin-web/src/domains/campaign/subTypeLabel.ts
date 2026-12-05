import { SUB_TYPE_LABEL, type CampaignSubType } from "@jsure/shared";
import type { AdminTranslationKey } from "@i18n/admin";

/**
 * 서브타입 표시명. SNS·커머스 채널은 브랜드명이라 언어와 무관하지만,
 * 앙케이트는 채널이 아니라 일반 명사라 번역이 필요하다.
 */
export function subTypeLabel(
  subType: CampaignSubType,
  t: (key: AdminTranslationKey) => string,
): string {
  if (subType === "SURVEY") return t("domains.application.category.survey");
  return SUB_TYPE_LABEL[subType];
}
