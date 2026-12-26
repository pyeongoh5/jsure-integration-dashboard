import { useController, useFormContext } from "react-hook-form";
import { GenderSchema, type Gender } from "@jsure/shared";
import { t } from "@i18n";
import { RadioGroup } from "@/components/composites/RadioGroup";

const GENDER_LABEL_KEY = {
  FEMALE: "me.gender.female",
  MALE: "me.gender.male",
} as const;

/**
 * 성별 선택 칩. 회원가입과 마이페이지가 같은 폼 필드(name="gender")를 쓴다.
 * 값이 없는 상태(미설정 기존 회원)는 아무것도 선택되지 않은 모습으로 보인다.
 */
export function GenderField() {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name: "gender", control });
  const value = (field.value as Gender | "" | undefined) || null;

  return (
    <RadioGroup<Gender>
      label={t("me.gender.label")}
      value={value}
      options={GenderSchema.options.map((option) => ({
        value: option,
        label: t(GENDER_LABEL_KEY[option]),
      }))}
      onChange={field.onChange}
      error={fieldState.error?.message}
    />
  );
}
