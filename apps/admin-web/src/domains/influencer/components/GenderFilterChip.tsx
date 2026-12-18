import type { GenderFilter } from "@jsure/shared";
import { useT } from "@/lib/i18n";
import { SingleSelectFilterChip } from "@/components/composites/FilterChip";
import { GENDER_FILTER_LABEL_KEY, GENDER_FILTER_ORDER } from "../genderLabel";

type Props = {
  value: GenderFilter | null;
  onChange: (next: GenderFilter | null) => void;
};

/**
 * 성별로 목록을 좁히는 칩. 인플루언서 관리·응모자 관리가 함께 쓴다.
 * 여성 뷰티·남성 그루밍처럼 성별이 선정 조건인 캠페인에 쓴다.
 */
export function GenderFilterChip({ value, onChange }: Props) {
  const t = useT();

  return (
    <SingleSelectFilterChip
      emptyLabel={t("domains.influencer.gender.chipEmpty")}
      labelPrefix={t("domains.influencer.gender.label")}
      popoverTitle={t("domains.influencer.gender.filterTitle")}
      options={GENDER_FILTER_ORDER.map((gender) => ({
        key: gender,
        label: t(GENDER_FILTER_LABEL_KEY[gender]),
      }))}
      value={value}
      onChange={onChange}
    />
  );
}
