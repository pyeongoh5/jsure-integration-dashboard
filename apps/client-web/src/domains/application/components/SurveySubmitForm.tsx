import type { InfluencerApplication, SurveyAnswers } from "@jsure/shared";
import { t } from "@i18n";
import { SurveyStepForm } from "./SurveyStepForm";
import styles from "./ReviewSubmitForm.module.css";

type Survey = NonNullable<InfluencerApplication["survey"]>;

interface Props {
  survey: Survey;
  initialAnswers: SurveyAnswers;
  /** 앙케이트 작성 기한(수령 확인 + postingPeriodDays). 없으면 기한 없음. */
  deadlineAt: string | null;
  onSubmit: (answers: SurveyAnswers) => Promise<void>;
  submitting: boolean;
}

function formatDeadline(iso: string): string {
  const date = new Date(iso);
  return `${date.getMonth() + 1}${t("application.dateFormat.monthSuffix")}${date.getDate()}${t("application.dateFormat.daySuffix")}`;
}

/**
 * 앙케이트 캠페인의 제출 패널. 제출이 곧 참여 완료라 검수 안내가 없고,
 * 기한이 지나면 서버가 거절하므로 화면에서도 폼 대신 안내만 남긴다.
 */
export function SurveySubmitForm({
  survey,
  initialAnswers,
  deadlineAt,
  onSubmit,
  submitting,
}: Props) {
  const expired = deadlineAt !== null && new Date(deadlineAt).getTime() < Date.now();

  return (
    <div className={styles.form}>
      <h2 className={styles.heading}>{t("application.stage.awaitingSurvey.heading")}</h2>
      <p className={styles.description}>
        {t("application.stage.awaitingSurvey.description")}
      </p>
      {deadlineAt && (
        <p className={styles.deadline}>
          {t("application.stage.awaitingSurvey.deadline")} {formatDeadline(deadlineAt)}
        </p>
      )}
      {expired ? (
        <p className={styles.description}>
          {t("application.stage.awaitingSurvey.deadlinePassed")}
        </p>
      ) : (
        <SurveyStepForm
          survey={survey}
          initialAnswers={initialAnswers}
          onSubmit={onSubmit}
          submitting={submitting}
        />
      )}
    </div>
  );
}
