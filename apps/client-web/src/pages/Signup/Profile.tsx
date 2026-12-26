import { useNavigate } from "react-router-dom";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { GenderSchema } from "@jsure/shared";
import { Input } from "@/components/ui";
import { t } from "@i18n";
import { FormField } from "@/components/composites";
import labeledInputStyles from "@/components/composites/LabeledInput.module.css";
import { WizardFooter } from "@/components/composites/WizardFooter/WizardFooter";
import { useSignup } from "../../context/SignupContext";
import { AddressFormFields, AddressZodSchema, GenderField } from "@/domains/me";

const KANA_RE = /^[゠-ヿ　\sー]+$/;
const BIRTH_RE = /^\d{4}-\d{2}-\d{2}$/;
const TODAY_YMD = new Date().toISOString().slice(0, 10);

const schema = z.object({
  name: z
    .string()
    .refine((value) => value.trim().length > 0, t("pages.signup.profile.nameRequired")),
  nameKana: z.string().regex(KANA_RE, t("pages.signup.profile.kanaInvalid")),
  phone: z
    .string()
    .refine(
      (value) => /^\d{10,15}$|^[\d-]{10,20}$/.test(value),
      t("pages.signup.profile.phoneInvalid"),
    ),
  birthDate: z
    .string()
    .refine(
      (value) => BIRTH_RE.test(value) && value <= TODAY_YMD,
      t("pages.signup.profile.birthDateInvalid"),
    ),
  // new — 신규 가입은 필수. 미선택이면 빈 문자열이라 enum 검증에서 걸린다.
  gender: z.enum(GenderSchema.options, {
    errorMap: () => ({ message: t("pages.signup.profile.genderRequired") }),
  }),
  address: AddressZodSchema,
});
type Values = z.infer<typeof schema>;

export function SignupProfile() {
  const nav = useNavigate();
  const { draft, setProfile } = useSignup();
  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: draft.profile.name,
      nameKana: draft.profile.nameKana,
      phone: draft.profile.phone,
      birthDate: draft.profile.birthDate,
      // 미선택(빈 문자열)은 값이 없는 것으로 둬 필수 검증이 걸리게 한다. // new
      gender: draft.profile.gender || undefined, // new
      address: {
        country: draft.profile.addressCountry,
        postalCode: draft.profile.postalCode,
        prefecture: draft.profile.prefecture,
        city: draft.profile.city,
        addressLine1: draft.profile.addressLine1,
        addressLine2: draft.profile.addressLine2,
      },
    },
  });

  function next(values: Values) {
    setProfile({
      name: values.name,
      nameKana: values.nameKana,
      phone: values.phone,
      birthDate: values.birthDate,
      gender: values.gender, // new
      addressCountry: values.address.country,
      postalCode: values.address.postalCode,
      prefecture: values.address.prefecture,
      city: values.address.city,
      addressLine1: values.address.addressLine1,
      addressLine2: values.address.addressLine2,
    });
    nav("/signup/sns");
  }

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(next)}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 14 }}>
          {t("pages.signup.profile.heading")}
        </h2>
        <FormField name="name" label={t("pages.signup.profile.nameLabel")}>
          {(field) => (
            <Input
              id={field.id}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={field.error}
              aria-invalid={field["aria-invalid"]}
            />
          )}
        </FormField>
        <FormField
          name="nameKana"
          label={t("pages.signup.profile.nameKanaLabel")}
          hint={t("pages.signup.profile.kanaHint")}
        >
          {(field) => (
            <Input
              id={field.id}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={field.error}
              aria-invalid={field["aria-invalid"]}
            />
          )}
        </FormField>
        <FormField name="phone" label={t("pages.signup.profile.phoneLabel")}>
          {(field) => (
            <Input
              id={field.id}
              type="tel"
              inputMode="tel"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={field.error}
              placeholder={t("pages.signup.profile.phonePlaceholder")}
              aria-invalid={field["aria-invalid"]}
            />
          )}
        </FormField>
        <FormField name="birthDate" label={t("pages.signup.profile.birthDateLabel")}>
          {(field) => (
            <input
              id={field.id}
              type="date"
              className={[labeledInputStyles.input, field.error && labeledInputStyles.error]
                .filter(Boolean)
                .join(" ")}
              value={field.value}
              max={TODAY_YMD}
              onChange={(event) => field.onChange(event.target.value)}
              onBlur={field.onBlur}
              aria-invalid={field["aria-invalid"]}
            />
          )}
        </FormField>

        <GenderField /> {/* new */}

        <AddressFormFields prefix="address" />

        <WizardFooter onBack={() => nav(-1)} onNext={methods.handleSubmit(next)} />
      </form>
    </FormProvider>
  );
}
