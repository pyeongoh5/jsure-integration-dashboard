import type { CampaignCategory, GenderFilter, Residence } from "@jsure/shared";
import type { AdminTranslationKey } from "@i18n/admin";
import { useT } from "@/lib/i18n";
import {
  FilterChipBar,
  SingleSelectFilterChip,
  MultiSelectFilterChip,
} from "@/components/composites/FilterChip";
import {
  GenderFilterChip,
  InfluencerTagFilterChip,
  ResidenceFilterChip,
} from "@/domains/influencer";
import { CampaignFilterChip } from "./CampaignFilterChip";
import { MinFollowersFilterChip } from "./MinFollowersFilterChip";
import {
  CATEGORY_FILTER_OPTIONS,
  MEDIA_META,
  type CampaignOption,
  type Media,
  type MediaFilterKey,
} from "./types";

// 렌더마다 새 Set 을 만들지 않도록 기본값을 모듈 상수로 둔다.
const EMPTY_TAG_FILTER: Set<string> = new Set();

// 인스타그램은 응모 옵션(피드/릴스) 단위로 필터링할 수 있게 두 항목으로 나눈다.
function buildMediaOptions(
  t: (key: AdminTranslationKey, params?: Record<string, string | number>) => string,
): { key: MediaFilterKey; label: string; icon: string }[] {
  return (Object.keys(MEDIA_META) as Media[]).flatMap(
    (media): { key: MediaFilterKey; label: string; icon: string }[] =>
      // 앙케이트는 채널 필터 대상이 아니다.
      media === "survey"
        ? []
        : media === "ig"
        ? [
            {
              key: "ig-feed",
              label: t("domains.application.applicants.subTypeFilter.feedOption", {
                brand: MEDIA_META.ig.label,
              }),
              icon: MEDIA_META.ig.icon,
            },
            {
              key: "ig-reels",
              label: t("domains.application.applicants.subTypeFilter.reelsOption", {
                brand: MEDIA_META.ig.label,
              }),
              icon: MEDIA_META.ig.icon,
            },
          ]
        : [{ key: media, label: MEDIA_META[media].label, icon: MEDIA_META[media].icon }],
  );
}

type Props = {
  campaignId: string | null;
  campaignLabel: string | null; // resolved title (null while loading or unknown id)
  campaignsLoaded: boolean;
  campaignOptions: CampaignOption[]; // 전체 캠페인 (closed 포함, 세그먼트로 구분)
  onCampaignChange: (id: string | null) => void;

  mediaFilter: Set<MediaFilterKey>;
  onMediaChange: (next: Set<MediaFilterKey>) => void;

  // 팔로워 필터는 응모 관리 페이지 전용 — props 를 생략하면 칩이 사라진다.
  minFollowers?: number | null;
  onMinFollowersChange?: (followers: number | null) => void;

  // 카테고리 필터도 응모 관리 페이지 전용. props 를 생략하면 칩이 사라진다.
  category?: CampaignCategory | null;
  onCategoryChange?: (category: CampaignCategory | null) => void;

  // 어드민 관리 태그 필터도 응모 관리 페이지 전용. props 를 생략하면 칩이 사라진다.
  tagFilter?: Set<string>;
  onTagFilterChange?: (next: Set<string>) => void;

  // 거주지 필터도 응모 관리 페이지 전용. props 를 생략하면 칩이 사라진다.
  residence?: Residence | null;
  onResidenceChange?: (next: Residence | null) => void;

  // 성별 필터도 응모 관리 페이지 전용. props 를 생략하면 칩이 사라진다.
  gender?: GenderFilter | null;
  onGenderChange?: (next: GenderFilter | null) => void;
};

export function ApplicantFilters({
  campaignId,
  campaignLabel,
  campaignsLoaded,
  campaignOptions,
  onCampaignChange,
  mediaFilter,
  onMediaChange,
  minFollowers,
  onMinFollowersChange,
  category,
  onCategoryChange,
  tagFilter,
  onTagFilterChange,
  residence,
  onResidenceChange,
  gender,
  onGenderChange,
}: Props) {
  const t = useT();
  const categoryOptions = CATEGORY_FILTER_OPTIONS.map((option) => ({
    key: option.key,
    label: t(option.label),
  }));
  const mediaOptions = buildMediaOptions(t);

  return (
    <FilterChipBar>
      <CampaignFilterChip
        campaignId={campaignId}
        campaignLabel={campaignLabel}
        campaignsLoaded={campaignsLoaded}
        campaignOptions={campaignOptions}
        onCampaignChange={onCampaignChange}
        showStatusSegments
      />

      {onCategoryChange && (
        <SingleSelectFilterChip
          emptyLabel={t("domains.application.applicants.categoryFilter.chipEmpty")}
          labelPrefix={t("domains.application.applicants.categoryFilter.prefix")}
          popoverTitle={t("domains.application.applicants.categoryFilter.title")}
          options={categoryOptions}
          value={category ?? null}
          onChange={onCategoryChange}
        />
      )}

      {onMinFollowersChange && (
        <MinFollowersFilterChip
          value={minFollowers ?? null}
          onChange={onMinFollowersChange}
        />
      )}

      <MultiSelectFilterChip
        emptyLabel={t("domains.application.applicants.subTypeFilter.chipEmpty")}
        labelPrefix={t("domains.application.applicants.subTypeFilter.prefix")}
        popoverTitle={t("domains.application.applicants.subTypeFilter.title")}
        options={mediaOptions}
        value={mediaFilter}
        onChange={onMediaChange}
      />

      {onResidenceChange && (
        <ResidenceFilterChip
          value={residence ?? null}
          onChange={onResidenceChange}
        />
      )}

      {onGenderChange && (
        <GenderFilterChip value={gender ?? null} onChange={onGenderChange} />
      )}

      {onTagFilterChange && (
        <InfluencerTagFilterChip
          value={tagFilter ?? EMPTY_TAG_FILTER}
          onChange={onTagFilterChange}
        />
      )}
    </FilterChipBar>
  );
}
