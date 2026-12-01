import {
  FilterChipBar,
  MultiSelectFilterChip,
} from "@/components/composites/FilterChip";
import { Checkbox } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { APPLICANT_STATUS_OPTIONS, type ApplicantStatus } from "./types";

type Props = {
  value: Set<ApplicantStatus>;
  onChange: (next: Set<ApplicantStatus>) => void;

  // 기한 초과 토글은 응모자 관리 페이지 전용 — props 를 생략하면 토글이 사라진다.
  overdueOnly?: boolean;
  onOverdueOnlyChange?: (next: boolean) => void;
};

export function ApplicantStatusFilter({
  value,
  onChange,
  overdueOnly,
  onOverdueOnlyChange,
}: Props) {
  const t = useT();
  const options = APPLICANT_STATUS_OPTIONS.map((option) => ({
    key: option.key,
    label: t(option.label),
  }));

  return (
    <FilterChipBar>
      <MultiSelectFilterChip
        emptyLabel={t("domains.application.applicants.statusFilter.chipEmpty")}
        labelPrefix={t("domains.application.applicants.statusFilter.prefix")}
        popoverTitle={t("domains.application.applicants.statusFilter.title")}
        options={options}
        value={value}
        onChange={onChange}
      />
      {onOverdueOnlyChange && (
        <Checkbox
          checked={overdueOnly ?? false}
          onChange={onOverdueOnlyChange}
          label={t("domains.application.applicants.overdueFilter.label")}
        />
      )}
    </FilterChipBar>
  );
}
