import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  extractReviewUrls,
  formatProductOptions,
  SUB_TYPE_LABEL,
  type CampaignSubType,
  type CrossPostInput,
  type SurveyAnswers,
} from "@jsure/shared";
import { useState } from "react";
import {
  ApplicationStepper,
  CancelConfirmDialog,
  InsightSubmitForm,
  OrderSubmitForm,
  PostSubmitForm,
  ReceiptConfirmDialog,
  ReviewSubmitForm,
  SimpleReviewSubmitForm,
  SurveySubmitForm,
  StageBadge,
  cancelApplication,
  confirmReceipt,
  publishWindowText,
  submitInsights,
  submitOrder,
  submitSubmission,
  submitReview,
  submitSimpleReview,
  submitSurvey,
  toUploadedAttachments,
  useApplication,
  applicationSubTypeTags,
} from "@/domains/application";
import { useCampaign } from "@/domains/campaign";
import {
  postUrls,
  type AttachmentUploadInput,
  type PostVideoUploadInput,
} from "@jsure/shared";
import { PageHeader } from "@/components/composites/PageHeader";
import { PrimaryButton } from "@/components/composites/PrimaryButton";
import { t } from "@i18n";
import styles from "./ApplicationDetail.module.css";

export function ApplicationDetail() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading, isError } = useApplication(id);
  const campaign = useCampaign(data?.campaignId ?? "");
  const qoo10Recruit = campaign.data?.recruits.find(
    (recruit) => recruit.subType === "QOO10",
  );
  const reviewSubTypeOptions = qoo10Recruit?.subTypeOptions ?? [];

  function invalidate() {
    qc.invalidateQueries({ queryKey: ["application", id] });
    qc.invalidateQueries({ queryKey: ["applications"] });
    qc.invalidateQueries({ queryKey: ["influencer-campaign"] });
    qc.invalidateQueries({ queryKey: ["influencer-campaigns"] });
  }

  const [showReceiptDialog, setShowReceiptDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const cancel = useMutation({
    mutationFn: () => cancelApplication(id),
    onSuccess: () => {
      invalidate();
      // 취소된 응모는 인플루언서에게 보이지 않도록 처리되므로
      // 상세 페이지에서 즉시 캠페인 목록으로 이동.
      nav("/", { replace: true });
    },
  });
  const receive = useMutation({
    mutationFn: () => confirmReceipt(id),
    onSuccess: () => {
      invalidate();
      setShowReceiptDialog(false);
    },
  });
  const post = useMutation({
    mutationFn: ({
      posts,
      crossPosts,
      videos,
      metaAdCode,
    }: {
      posts: { subType: CampaignSubType; url: string }[];
      crossPosts: CrossPostInput[];
      videos: PostVideoUploadInput[]; // new
      metaAdCode: string | undefined; // new
    }) => submitSubmission(id, posts, crossPosts, videos, metaAdCode),
    onSuccess: () => invalidate(),
  });
  const order = useMutation({
    mutationFn: ({
      orderNumber,
      actualPaymentJpy,
      receipts,
    }: {
      orderNumber: string;
      actualPaymentJpy: number;
      receipts: AttachmentUploadInput[];
    }) => submitOrder(id, orderNumber, actualPaymentJpy, receipts),
    onSuccess: () => invalidate(),
  });
  const review = useMutation({
    mutationFn: ({
      screenshots,
      reviewUrls,
    }: {
      screenshots: AttachmentUploadInput[];
      reviewUrls: Partial<Record<"LIPS" | "ATCOSME", string>>;
    }) => submitReview(id, screenshots, reviewUrls),
    onSuccess: () => invalidate(),
  });
  const survey = useMutation({
    mutationFn: (surveyAnswers: SurveyAnswers) => submitSurvey(id, surveyAnswers),
    onSuccess: () => invalidate(),
  });
  const simpleReview = useMutation({
    mutationFn: ({
      reviews,
      screenshots,
    }: {
      reviews: { subType: CampaignSubType; urls: string[] }[];
      screenshots: AttachmentUploadInput[];
    }) => submitSimpleReview(id, reviews, screenshots),
    onSuccess: () => invalidate(),
  });
  const insight = useMutation({
    mutationFn: ({
      insights,
      surveyAnswers,
    }: {
      insights: {
        subType: CampaignSubType;
        likes: number;
        comments: number;
        shares: number;
        reposts: number;
        saves: number;
        views: number;
        reach: number;
        attachments?: {
          objectKey: string;
          contentType: "image/png" | "image/jpeg" | "image/webp";
          sizeBytes: number;
        }[];
      }[];
      surveyAnswers?: SurveyAnswers;
    }) => submitInsights(id, insights, surveyAnswers),
    onSuccess: () => invalidate(),
  });

  if (isLoading) {
    return (
      <div>
        <PageHeader showBack />
        <div className={styles.center}>{t("pages.applications.detail.loading")}</div>
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div>
        <PageHeader showBack />
        <div className={styles.center}>{t("pages.applications.detail.loadError")}</div>
      </div>
    );
  }

  const stage = data.displayStage;
  // 재제출 때 이미 올린 동영상을 되살리기 위한 것 — 응답에는 리뷰 스크린샷도 함께 온다.
  const submittedVideos = data.attachments.filter(
    (attachment) => attachment.kind === "POST_VIDEO",
  );
  // 반려 후 재제출 — 이미 낸 스크린샷·리뷰 URL 을 그대로 되살려 고칠 것만 고치게 한다.
  const submittedScreenshots = toUploadedAttachments(data.attachments);
  const submittedReviewUrls = extractReviewUrls(
    data.posts.find((post) => post.subType === "QOO10")?.submissionData ?? null,
  );
  // 응모 후 2일 이내에만 인플루언서가 직접 취소 가능. 이후엔 버튼 자체를 숨김.
  const CANCEL_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
  const appliedAtMs = new Date(data.appliedAt).getTime();
  const withinCancelWindow = Date.now() - appliedAtMs <= CANCEL_WINDOW_MS;
  const canCancel = data.status === "APPLIED" && withinCancelWindow;
  const publishWindow = publishWindowText({
    publishStartAt: data.publishStartAt,
    publishEndAt: data.publishEndAt,
    anchorAt: data.orderSubmittedAt ?? data.receivedAt,
    postingPeriodDays: data.postingPeriodDays,
  });
  // ReviewSubmitForm(SNS·가구매)만 앵커가 다르다 — 기존부터 appliedAt 을 fallback 으로 써 왔다.
  const reviewPublishWindow = publishWindowText({
    publishStartAt: data.publishStartAt,
    publishEndAt: data.publishEndAt,
    anchorAt: data.orderSubmittedAt ?? data.appliedAt,
    postingPeriodDays: data.postingPeriodDays,
  });

  return (
    <div className={styles.page}>
      {/* 제목은 바로 아래 본문 블록이 배지·보수와 함께 보여준다 — 헤더에 또 넣지 않는다. */}
      <PageHeader showBack />
      <div className={styles.top}>
        {/* 응모 폼(Apply)의 캠페인 카드와 같은 모양 — 썸네일로 어떤 안건인지 바로 안다. */}
        <div className={styles.cam}>
          {data.campaignThumbnailUrl && (
            <img
              className={styles.camThumb}
              src={data.campaignThumbnailUrl}
              alt="" // new
            />
          )}
          <div className={styles.camBody}>
            <div className={styles.headRow}>
              <div className={styles.title}>{data.campaignTitle}</div>
              <StageBadge stage={stage} />
            </div>
            <div className={styles.reward}>
              ¥{data.rewardJpy.toLocaleString("ja-JP")}
            </div>
          </div>
        </div>
        {/* 어떤 서브타입·옵션(피드/릴스)으로 응모했는지 — 목록 카드와 같은 표기. */}
        <div className={styles.snsTags}>
          {applicationSubTypeTags(data).map((tag) => (
            <span key={tag.subType} className={styles.snsTag}>
              {tag.label} {/* new */}
            </span>
          ))}
        </div>
        {data.productOptions.length > 0 && (
          <div className={styles.msg}>
            {t("pages.applications.detail.productOptions")}:{" "}
            {formatProductOptions(data.productOptions)} {/* new */}
          </div>
        )}
        <Link className={styles.campaignLink} to={`/campaigns/${data.campaignId}`}>
          {t("pages.applications.detail.viewCampaign")} {/* new */}
        </Link>
        <div className={styles.stepper}>
          <ApplicationStepper stage={stage} category={data.campaignCategory} />
        </div>
      </div>

      <div className={styles.sections}>
        {stage === "APPLIED" && (
          <p className={styles.msg}>{t("pages.applications.detail.msgApplied")}</p>
        )}
        {stage === "APPROVED" && (
          <p className={styles.msg}>{t("pages.applications.detail.msgApproved")}</p>
        )}
        {stage === "SHIPPED" && (
          <div>
            <div className={styles.tracking}>
              <div className={styles.trackingLabel}>
                {t("pages.applications.detail.trackingCarrier")}
              </div>
              <div className={styles.trackingValue}>
                {data.trackingCarrier ?? "—"}
              </div>
              <div className={styles.trackingLabel}>
                {t("pages.applications.detail.trackingNumber")}
              </div>
              <div className={styles.trackingValue}>
                {data.trackingNumber?.trim() ||
                  t("pages.applications.detail.trackingPending")}
              </div>
            </div>
            <p className={styles.msg}>{t("pages.applications.detail.msgShipped")}</p>
          </div>
        )}

        {stage === "AWAITING_RECEIPT" && (
          <div>
            <div className={styles.tracking}>
              <div className={styles.trackingLabel}>
                {t("pages.applications.detail.trackingCarrier")}
              </div>
              <div className={styles.trackingValue}>
                {data.trackingCarrier ?? "—"}
              </div>
              <div className={styles.trackingLabel}>
                {t("pages.applications.detail.trackingNumber")}
              </div>
              <div className={styles.trackingValue}>
                {data.trackingNumber?.trim() ||
                  t("pages.applications.detail.trackingPending")}
              </div>
            </div>
            {publishWindow.state === "NONE" ? (
              <p className={styles.msg}>
                {t("pages.applications.detail.awaitingReceiptPrefix")}
                {data.postingPeriodDays}
                {t("pages.applications.detail.awaitingReceiptSuffix")}
              </p>
            ) : (
              <p className={styles.msg}>
                {t("application.publishWindow.periodLabel")}{" "}
                {publishWindow.startText}{" "}
                {t("application.publishWindow.rangeSeparator")}{" "}
                {publishWindow.endText}
              </p>
            )}
            <PrimaryButton onClick={() => setShowReceiptDialog(true)} disabled={receive.isPending}>
              {t("pages.applications.detail.actionConfirmReceipt")}
            </PrimaryButton>
          </div>
        )}

        {stage === "POSTING" && (
          <PostSubmitForm
            applicationId={data.id}
            subTypes={data.subTypes}
            initial={Object.fromEntries(
              data.posts
                .filter((p) => p.url !== null)
                .map((p) => [p.subType, p.url ?? ""]),
            )}
            initialCrossPosts={data.crossPosts}
            videoSubmissionEnabled={data.videoSubmissionEnabled}
            metaAdCodeEnabled={data.metaAdCodeEnabled}
            initialVideos={submittedVideos}
            initialMetaAdCode={data.metaAdCode}
            onSubmit={async (posts, crossPosts, videos, metaAdCode) => {
              await post.mutateAsync({ posts, crossPosts, videos, metaAdCode });
            }}
            submitting={post.isPending}
            postingDeadlineAt={data.postingDeadlineAt}
            publishWindow={publishWindow}
          />
        )}

        {stage === "POST_REJECTED" && (
          <div className={styles.reject}>
            <div className={styles.rejectHead}>
              <span className={styles.rejectBadge}>
                {t("pages.applications.detail.rejectBadge")}
              </span>
              <span className={styles.rejectSns}>
                {data.subTypes
                  .map((subType) => SUB_TYPE_LABEL[subType])
                  .join(" · ")}
              </span>
            </div>
            {data.posts
              .filter((p) => p.url !== null)
              .map((p) => (
                <div key={p.id} className={styles.rejectUrl}>
                  {t("pages.applications.detail.rejectUrlPrefix")}
                  <a href={p.url ?? undefined} target="_blank" rel="noreferrer">
                    {p.url}
                  </a>
                </div>
              ))}
            {data.lastRejectionComment && (
              <div className={styles.rejectComment}>
                <div className={styles.rejectCommentLabel}>
                  {t("pages.applications.detail.adminComment")}
                </div>
                <p>{data.lastRejectionComment}</p>
              </div>
            )}
            <PostSubmitForm
              applicationId={data.id}
              subTypes={data.subTypes}
              initial={Object.fromEntries(
                data.posts
                  .filter((p) => p.url !== null)
                  .map((p) => [p.subType, p.url ?? ""]),
              )}
              initialCrossPosts={data.crossPosts}
              videoSubmissionEnabled={data.videoSubmissionEnabled}
              metaAdCodeEnabled={data.metaAdCodeEnabled}
              initialVideos={submittedVideos}
              initialMetaAdCode={data.metaAdCode}
              onSubmit={async (posts, crossPosts, videos, metaAdCode) => {
                await post.mutateAsync({ posts, crossPosts, videos, metaAdCode });
              }}
              submitting={post.isPending}
              postingDeadlineAt={data.postingDeadlineAt}
              publishWindow={publishWindow}
            />
          </div>
        )}

        {stage === "POSTED" && (
          <p className={styles.msg}>{t("pages.applications.detail.msgPosted")}</p>
        )}

        {stage === "INSIGHT_DUE" && data.posts.length > 0 && (
          <InsightSubmitForm
            applicationId={data.id}
            targets={data.posts.map((p) => ({
              subType: p.subType,
              initial: p.insightSubmittedAt
                ? {
                    likes: p.insightLikes ?? 0,
                    comments: p.insightComments ?? 0,
                    shares: p.insightShares ?? 0,
                    reposts: p.insightReposts ?? 0,
                    saves: p.insightSaves ?? 0,
                    views: p.insightViews ?? 0,
                    reach: p.insightReach ?? 0,
                  }
                : null,
            }))}
            onSubmit={async (insights, surveyAnswers) => {
              await insight.mutateAsync({ insights, surveyAnswers });
            }}
            submitting={insight.isPending}
            insightDueAt={data.insightDueAt}
            survey={data.survey}
            surveyAnswers={data.surveyAnswers}
          />
        )}

        {stage === "AWAITING_SURVEY" && data.survey && (
          <SurveySubmitForm
            survey={data.survey}
            initialAnswers={data.surveyAnswers ?? {}}
            deadlineAt={data.postingDeadlineAt}
            onSubmit={async (answers) => {
              await survey.mutateAsync(answers);
            }}
            submitting={survey.isPending}
          />
        )}

        {stage === "AWAITING_ORDER" && (
          <OrderSubmitForm
            applicationId={data.id}
            orderDeadlineAt={data.orderDeadlineAt}
            onSubmit={async (orderNumber, actualPaymentJpy, receipts) => {
              await order.mutateAsync({ orderNumber, actualPaymentJpy, receipts });
            }}
            submitting={order.isPending}
          />
        )}

        {stage === "AWAITING_REVIEW" && data.campaignCategory === "SIMPLE_REVIEW" && (
          <SimpleReviewSubmitForm
            applicationId={data.id}
            subTypes={data.subTypes}
            initial={{}}
            initialScreenshots={submittedScreenshots}
            onSubmit={async (reviews, screenshots) => {
              await simpleReview.mutateAsync({ reviews, screenshots });
            }}
            submitting={simpleReview.isPending}
            reviewDeadlineAt={null}
            publishWindow={publishWindow}
          />
        )}
        {stage === "AWAITING_REVIEW" && data.campaignCategory !== "SIMPLE_REVIEW" && (
          <ReviewSubmitForm
            applicationId={data.id}
            subTypeOptions={reviewSubTypeOptions}
            initialReviewUrls={submittedReviewUrls}
            initialScreenshots={submittedScreenshots}
            onSubmit={async (screenshots, reviewUrls) => {
              await review.mutateAsync({ screenshots, reviewUrls });
            }}
            submitting={review.isPending}
            publishWindow={reviewPublishWindow}
          />
        )}

        {stage === "REVIEW_PENDING" && (
          <div>
            {data.posts
              .filter((p) => p.url !== null)
              .map((p) => (
                <div key={p.id} className={styles.rejectUrl}>
                  {t("pages.applications.detail.rejectUrlPrefix")}
                  <a href={p.url ?? undefined} target="_blank" rel="noreferrer">
                    {p.url}
                  </a>
                </div>
              ))}
            <p className={styles.msg}>
              {t("application.stage.reviewPending.description")}
            </p>
          </div>
        )}

        {stage === "REVIEW_REJECTED" && (
          <div className={styles.reject}>
            <div className={styles.rejectHead}>
              <span className={styles.rejectBadge}>
                {t("pages.applications.detail.rejectBadge")}
              </span>
              <span className={styles.rejectSns}>
                {t("application.stage.reviewRejected.heading")}
              </span>
            </div>
            {data.posts
              .filter((p) => p.url !== null)
              .map((p) => (
                <div key={p.id} className={styles.rejectUrl}>
                  {t("pages.applications.detail.rejectUrlPrefix")}
                  <a href={p.url ?? undefined} target="_blank" rel="noreferrer">
                    {p.url}
                  </a>
                </div>
              ))}
            {data.lastRejectionComment && (
              <div className={styles.rejectComment}>
                <div className={styles.rejectCommentLabel}>
                  {t("application.stage.reviewRejected.reasonLabel")}
                </div>
                <p>{data.lastRejectionComment}</p>
              </div>
            )}
            <p className={styles.msg}>
              {t("application.stage.reviewRejected.description")}
            </p>
            {data.campaignCategory === "SIMPLE_REVIEW" ? (
              <SimpleReviewSubmitForm
                applicationId={data.id}
                subTypes={data.subTypes}
                initial={Object.fromEntries(
                  data.posts.map((post) => [post.subType, postUrls(post)]),
                )}
                initialScreenshots={submittedScreenshots}
                onSubmit={async (reviews, screenshots) => {
                  await simpleReview.mutateAsync({ reviews, screenshots });
                }}
                submitting={simpleReview.isPending}
                reviewDeadlineAt={null}
                publishWindow={publishWindow}
              />
            ) : (
              <ReviewSubmitForm
                applicationId={data.id}
                subTypeOptions={reviewSubTypeOptions}
                initialReviewUrls={submittedReviewUrls}
                initialScreenshots={submittedScreenshots}
                onSubmit={async (screenshots, reviewUrls) => {
                  await review.mutateAsync({ screenshots, reviewUrls });
                }}
                submitting={review.isPending}
                publishWindow={reviewPublishWindow}
              />
            )}
          </div>
        )}

        {stage === "REVIEWING" && (
          <p className={styles.msg}>{t("pages.applications.detail.msgReviewing")}</p>
        )}

        {stage === "COMPLETED" && (
          <p className={styles.msg}>{t("pages.applications.detail.msgCompleted")}</p>
        )}

        {stage === "SETTLED" && data.settlement && (
          <div className={styles.thanks}>
            <p className={styles.thanksTitle}>
              {t("pages.applications.detail.thanksTitle")}
            </p>
            {data.settlement.amountJpy > 0 && ( // 0원 정산은 금액 표기 생략
              <dl className={styles.thanksMeta}>
                <div>
                  <dt>{t("pages.applications.detail.labelReward")}</dt>
                  <dd>
                    ¥{data.settlement.amountJpy.toLocaleString("ja-JP")}
                    {t("pages.applications.detail.yenSuffix")}
                  </dd>
                </div>
                <div>
                  <dt>{t("pages.applications.detail.labelPayer")}</dt>
                  <dd>{t("pages.applications.detail.companyName")}</dd>
                </div>
              </dl>
            )}
          </div>
        )}

        {stage === "REJECTED" && (
          <p className={`${styles.msg} ${styles.msgErr}`}>
            {t("pages.applications.detail.rejectPrefix")}
          </p>
        )}
        {stage === "CANCELLED" && (
          <p className={`${styles.msg} ${styles.msgErr}`}>
            {t("pages.applications.detail.cancelledNotice")}
          </p>
        )}

        {canCancel && (
          <button
            type="button"
            className={styles.cancel}
            disabled={cancel.isPending}
            onClick={() => setShowCancelDialog(true)}
          >
            {t("pages.applications.detail.actionCancel")}
          </button>
        )}
      </div>
      {showReceiptDialog && (
        <ReceiptConfirmDialog
          postingPeriodDays={data.postingPeriodDays}
          publishWindow={publishWindow}
          submitting={receive.isPending}
          onConfirm={() => receive.mutate()}
          onCancel={() => setShowReceiptDialog(false)}
        />
      )}
      {showCancelDialog && (
        <CancelConfirmDialog
          submitting={cancel.isPending}
          onConfirm={() => {
            cancel.mutate(undefined, {
              onSettled: () => setShowCancelDialog(false),
            });
          }}
          onCancel={() => setShowCancelDialog(false)}
        />
      )}
    </div>
  );
}
