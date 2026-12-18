import { useEffect, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  GenderSchema,
  JP_PREFECTURES,
  KR_PROVINCES,
  UpdateAdminInfluencerProfileRequestSchema,
  type AdminInfluencerProfile,
} from "@jsure/shared";
import { FormField } from "@/components/composites";
import { Button, Input, Radio } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { fetchInfluencerProfile, updateInfluencerProfile } from "../api";
import { GENDER_LABEL_KEY } from "../genderLabel";
import styles from "./InfluencerProfileTab.module.css";

type ProfileState =
  | { kind: "loading" }
  | { kind: "ready"; data: AdminInfluencerProfile }
  | { kind: "error"; message: string };

/**
 * 폼은 전부 문자열로 다룬다 — 저장 직전 shared 의 요청 스키마로 한 번 더 파싱해
 * 본인 수정과 같은 규칙(카나·생년월일·국가별 주소)을 통과시킨다.
 */
const formSchema = z.object({
  name: z.string(),
  nameKana: z.string(),
  phone: z.string(),
  birthDate: z.string(),
  gender: z.union([GenderSchema, z.literal("")]),
  country: z.enum(["JP", "KR"]),
  postalCode: z.string(),
  prefecture: z.string(),
  city: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string(),
});
type Values = z.infer<typeof formSchema>;

function toValues(profile: AdminInfluencerProfile): Values {
  return {
    name: profile.name,
    nameKana: profile.nameKana ?? "",
    phone: profile.phone,
    birthDate: profile.birthDate ?? "",
    gender: profile.gender ?? "",
    country: profile.address.country,
    postalCode: profile.address.postalCode,
    prefecture: profile.address.prefecture,
    city: profile.address.city,
    addressLine1: profile.address.addressLine1,
    addressLine2: profile.address.addressLine2,
  };
}

/**
 * 어드민 대리 수정 폼. 미설정 성별을 채우거나 오기입을 고치는 것이 주 용도고,
 * 이름·연락처·주소도 같은 화면에서 손볼 수 있다. 이메일은 로그인 ID 라 조회 전용.
 */
export function InfluencerProfileTab({ influencerId }: { influencerId: string }) {
  const t = useT();
  const [state, setState] = useState<ProfileState>({ kind: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const methods = useForm<Values>({ resolver: zodResolver(formSchema) });
  const country = useWatch({ control: methods.control, name: "country" });
  const gender = useWatch({ control: methods.control, name: "gender" });

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    fetchInfluencerProfile(influencerId)
      .then((data) => {
        if (cancelled) return;
        methods.reset(toValues(data));
        setState({ kind: "ready", data });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message:
            cause instanceof Error
              ? cause.message
              : t("domains.influencer.profileTab.loadFailed"),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [influencerId, methods, t]);

  async function handleSubmit(values: Values) {
    setError(null);
    setSaved(false);
    const parsed = UpdateAdminInfluencerProfileRequestSchema.safeParse({
      name: values.name.trim(),
      nameKana: values.nameKana.trim(),
      phone: values.phone.replace(/[^\d]/g, ""),
      // 빈 값은 생략해 기존 값을 유지한다 — 폼에서 지우는 것이 삭제가 되면 안 된다.
      birthDate: values.birthDate || undefined,
      gender: values.gender || undefined,
      address: {
        country: values.country,
        postalCode: values.postalCode.trim(),
        prefecture: values.prefecture,
        city: values.city.trim(),
        addressLine1: values.addressLine1.trim(),
        addressLine2: values.addressLine2.trim(),
      },
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          t("domains.influencer.profileTab.invalid"),
      );
      return;
    }
    try {
      const updated = await updateInfluencerProfile(influencerId, parsed.data);
      methods.reset(toValues(updated));
      setState({ kind: "ready", data: updated });
      setSaved(true);
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("domains.influencer.profileTab.saveFailed"),
      );
    }
  }

  if (state.kind === "loading") {
    return <div className={styles.status}>{t("common.loading")}</div>;
  }
  if (state.kind === "error") {
    return <div className={styles.status}>{state.message}</div>;
  }

  const prefectures = country === "KR" ? KR_PROVINCES : JP_PREFECTURES;

  return (
    <FormProvider {...methods}>
      <form
        className={styles.form}
        onSubmit={methods.handleSubmit(handleSubmit)}
      >
        <div className={styles.readOnly}>
          <span className={styles.readOnlyLabel}>{t("common.email")}</span>
          <span>{state.data.email || "—"}</span>
          <span className={styles.readOnlyHint}>
            {t("domains.influencer.profileTab.emailReadOnly")}
          </span>
        </div>

        <FormField name="name" label={t("common.name")}>
          {(field) => <Input {...field} />}
        </FormField>
        <FormField
          name="nameKana"
          label={t("domains.influencer.csv.nameKana")}
        >
          {(field) => <Input {...field} />}
        </FormField>
        <FormField name="phone" label={t("domains.influencer.csv.phone")}>
          {(field) => <Input {...field} inputMode="tel" />}
        </FormField>
        <FormField
          name="birthDate"
          label={t("domains.influencer.profileTab.birthDate")}
        >
          {(field) => <Input {...field} type="date" />}
        </FormField>

        <fieldset className={styles.genderGroup}>
          <legend className={styles.label}>
            {t("domains.influencer.gender.label")}
          </legend>
          {GenderSchema.options.map((option) => (
            <Radio
              key={option}
              name="gender"
              value={option}
              checked={gender === option}
              onChange={() =>
                methods.setValue("gender", option, { shouldDirty: true })
              }
              label={t(GENDER_LABEL_KEY[option])}
            />
          ))}
        </fieldset>

        <FormField
          name="country"
          label={t("domains.influencer.profileTab.addressCountry")}
        >
          {(field) => (
            <select
              className={styles.select}
              value={field.value}
              onChange={(event) => {
                field.onChange(event.target.value);
                // 국가가 바뀌면 이전 국가의 행정구역 값이 남지 않도록 비운다.
                methods.setValue("prefecture", "", { shouldDirty: true });
              }}
            >
              <option value="JP">
                {t("domains.influencer.profileTab.countryJp")}
              </option>
              <option value="KR">
                {t("domains.influencer.profileTab.countryKr")}
              </option>
            </select>
          )}
        </FormField>
        <FormField
          name="postalCode"
          label={t("domains.influencer.csv.postalCode")}
        >
          {(field) => <Input {...field} />}
        </FormField>
        <FormField
          name="prefecture"
          label={t("domains.influencer.profileTab.prefecture")}
        >
          {(field) => (
            <select
              className={styles.select}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
            >
              <option value="">—</option>
              {prefectures.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField name="city" label={t("domains.influencer.profileTab.city")}>
          {(field) => <Input {...field} />}
        </FormField>
        <FormField
          name="addressLine1"
          label={t("domains.influencer.profileTab.addressLine1")}
        >
          {(field) => <Input {...field} />}
        </FormField>
        <FormField
          name="addressLine2"
          label={t("domains.influencer.profileTab.addressLine2")}
        >
          {(field) => <Input {...field} />}
        </FormField>

        {error && <div className={styles.error}>{error}</div>}
        {saved && (
          <div className={styles.saved}>
            {t("domains.influencer.profileTab.saved")}
          </div>
        )}
        <div className={styles.actions}>
          <Button type="submit" disabled={methods.formState.isSubmitting}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
