import type { Gender, GenderFilter } from "@jsure/shared";
import type { AdminTranslationKey } from "@i18n/admin";

/** 성별 라벨 키 — 목록 컬럼·CSV 가 같은 표기를 쓰도록 한 곳에 둔다. */
export const GENDER_LABEL_KEY: Record<Gender, AdminTranslationKey> = {
  FEMALE: "domains.influencer.gender.female",
  MALE: "domains.influencer.gender.male",
};

/** 필터 칩에 노출하는 순서. UNSET 은 성별을 아직 입력하지 않은 회원. */
export const GENDER_FILTER_ORDER: readonly GenderFilter[] = [
  "FEMALE",
  "MALE",
  "UNSET",
];

export const GENDER_FILTER_LABEL_KEY: Record<GenderFilter, AdminTranslationKey> =
  {
    ...GENDER_LABEL_KEY,
    UNSET: "domains.influencer.gender.unset",
  };
