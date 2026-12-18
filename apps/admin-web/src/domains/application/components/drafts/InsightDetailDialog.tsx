import { useEffect, useMemo, useState } from "react";
import {
  ADMIN_INSIGHT_METRIC_KEYS,
  CROSS_POST_PLATFORM_LABEL,
  isImageContentType,
  QOO10_REVIEW_CHANNEL_LABEL,
  SUB_TYPE_LABEL,
  type AdminSubmission,
  type CampaignCategory,
  type Attachment,
  type AttachmentKind,
} from "@jsure/shared";
import { translate, type AdminTranslationKey } from "@i18n/admin";
import { SegmentedTabs } from "@/components/composites";
import { getStoredLanguage, useLanguage, useT } from "@/lib/i18n";
import { fetchApplicationAttachments } from "@/domains/application/draftsApi";
import { toDraftReview } from "./draftTransform";
import { InsightEditForm, METRIC_LABEL } from "./InsightEditForm";
import { SurveyResponseSection } from "./SurveyResponseSection";
import type { DraftReview } from "./types";
import styles from "./InsightDetailDialog.module.css";

type AttachmentsState =
  | { kind: "loading" }
  | { kind: "ready"; items: Attachment[] }
  | { kind: "error"; message: string };

type Props = {
  draft: DraftReview;
  onClose: () => void;
  /** 인사이트 보정 저장 후 — 호출부 목록을 갱신한다. */
  onSaved?: () => void;
};

function fmtNumber(n: number | null): string {
  return n === null ? "—" : n.toLocaleString();
}

/** 카테고리마다 "무엇을 보는 모달인가"가 다르다. */
const DIALOG_TITLE_KEY: Record<CampaignCategory, AdminTranslationKey> = {
  SNS: "domains.application.drafts.insightDialog.insightTitle",
  FAKE_PURCHASE: "domains.application.drafts.insightDialog.reviewTitle",
  SIMPLE_REVIEW: "domains.application.drafts.insightDialog.reviewTitle",
  SURVEY: "domains.application.drafts.insightDialog.surveyTitle",
};

const EMPTY_LABEL_KEY: Record<CampaignCategory, AdminTranslationKey> = {
  SNS: "domains.application.drafts.insightDialog.insightNotSubmitted",
  FAKE_PURCHASE: "domains.application.drafts.insightDialog.reviewNotSubmitted",
  SIMPLE_REVIEW: "domains.application.drafts.insightDialog.reviewNotSubmitted",
  SURVEY: "domains.application.drafts.insightDialog.surveyNotSubmitted",
};

export function InsightDetailDialog({
  draft: sourceDraft,
  onClose,
  onSaved,
}: Props) {
  const t = useT();
  const { language } = useLanguage();
  const [lightbox, setLightbox] = useState<string | null>(null);
  // 복사 완료 표시 대상 — 동영상 링크는 objectKey, 광고코드는 "metaAdCode".
  const [copied, setCopied] = useState<string | null>(null);
  const [attachmentsState, setAttachmentsState] = useState<AttachmentsState>({
    kind: "loading",
  });
  // 보정 저장 후 서버가 돌려준 최신 제출물 — 모달을 닫지 않고 그 자리에서 갱신한다.
  const [edited, setEdited] = useState<DraftReview | null>(null);
  const [editing, setEditing] = useState(false);
  const [attachmentsReloadKey, setAttachmentsReloadKey] = useState(0);
  const draft = edited ?? sourceDraft;
  // SNS 다중 서브타입은 탭으로 분리해 한 번에 한 서브타입 결과만 표시.
  const [activePostId, setActivePostId] = useState<string | null>(null);
  // 앙케이트는 문항이 많아 제출 내용과 한 화면에 쌓으면 모달이 길어진다 — 탭으로 나눈다.
  const [tab, setTab] = useState<"content" | "survey">("content");
  const isFakePurchase = draft.category === "FAKE_PURCHASE";
  const isSimpleReview = draft.category === "SIMPLE_REVIEW";
  const isReviewCategory = isFakePurchase || isSimpleReview;
  // 앙케이트는 게시물·리뷰 제출물이 없다 — 볼 것은 설문 응답뿐이라 탭을 쓰지 않는다.
  const isSurvey = draft.category === "SURVEY";
  // SNS 는 리뷰(URL) 제출 시점부터 모달로 확인 가능 — 인사이트 미제출 서브타입은 표식으로 표시.
  const contentSubmitted = isReviewCategory || draft.posts.length > 0;
  const activePost = isReviewCategory
    ? null
    : (draft.posts.find((post) => post.id === activePostId) ??
      draft.posts[0] ??
      null);
  const visiblePosts = isReviewCategory
    ? draft.posts
    : activePost
      ? [activePost]
      : [];
  const dialogTitle = t(DIALOG_TITLE_KEY[draft.category], {
    name: draft.influencerName,
  });
  const emptyLabel = t(EMPTY_LABEL_KEY[draft.category]);
  const screenshotTitle = isReviewCategory
    ? t("domains.application.drafts.insightDialog.reviewScreenshots")
    : t("domains.application.drafts.insightDialog.screenshots");
  const attachmentKind: AttachmentKind = isReviewCategory
    ? "REVIEW_SCREENSHOT"
    : "INSIGHT_SCREENSHOT";
  const filteredAttachments = useMemo(() => {
    if (attachmentsState.kind !== "ready") return [];
    const kindFiltered = attachmentsState.items.filter(
      (item) => item.kind === attachmentKind,
    );
    if (isReviewCategory || !activePost) return kindFiltered;
    // SNS 탭: 활성 서브타입 게시물의 첨부만 표시.
    const activeAttachmentIds = new Set(
      activePost.attachments.map((attachment) => attachment.id),
    );
    return kindFiltered.filter((item) => activeAttachmentIds.has(item.id));
  }, [attachmentsState, attachmentKind, isReviewCategory, activePost]);
  const submittedUrls = visiblePosts.filter((post) => post.urls.length > 0);
  // 보정 중에는 편집 폼만 보여주므로 앙케이트 탭을 숨긴다.
  const surveyResponse = editing ? null : draft.surveyResponse;
  // 앙케이트 캠페인은 제출 내용 탭이 없으므로 응답이 있으면 늘 응답을 보여준다.
  const showSurvey = surveyResponse !== null && (isSurvey || tab === "survey");
  // 보정 대상은 인사이트가 제출된 SNS 게시물뿐 — 리뷰 카테고리·미제출 건은 제외.
  const canEdit = activePost !== null && activePost.insightSubmitted;
  // 가구매는 주문 명세서(ORDER_RECEIPT)도 같은 첨부 응답에 실려온다.
  const orderReceipts =
    isFakePurchase && attachmentsState.kind === "ready"
      ? attachmentsState.items.filter((item) => item.kind === "ORDER_RECEIPT")
      : [];
  // 투고 동영상은 응모 단위 첨부라 게시물 탭과 무관하게 전부 보여준다.
  // viewUrl 은 만료 없는 공유 URL 이라 그대로 복사해 외부에 전달할 수 있다.
  const postVideos =
    attachmentsState.kind === "ready"
      ? attachmentsState.items.filter((item) => item.kind === "POST_VIDEO")
      : [];

  useEffect(() => {
    if (!contentSubmitted) return;
    let cancelled = false;
    setAttachmentsState({ kind: "loading" });
    fetchApplicationAttachments(draft.id)
      .then((items) => {
        if (!cancelled) setAttachmentsState({ kind: "ready", items });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setAttachmentsState({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : translate(
                  "domains.application.drafts.insightDialog.attachmentsLoadFailed",
                  getStoredLanguage(),
                ),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [draft.id, contentSubmitted, attachmentsReloadKey]);

  async function copyToClipboard(value: string, key: string) {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1500);
  }

  function handleSaved(submission: AdminSubmission) {
    setEdited(toDraftReview(submission, new Date(), language));
    setEditing(false);
    setAttachmentsReloadKey((current) => current + 1);
    onSaved?.();
  }

  return (
    <>
      <div className={styles.overlay} onClick={onClose} role="presentation">
        <div
          className={styles.panel}
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
        >
          <header className={styles.header}>
            <div>
              <div className={styles.title}>{dialogTitle}</div>
              <div className={styles.sub}>
                {draft.campaignTitle} ·{" "}
                {draft.subTypes
                  .map((subType) => SUB_TYPE_LABEL[subType])
                  .join(" · ")}
              </div>
            </div>
            <div className={styles.headerActions}>
              {canEdit && !editing && (
                <button
                  type="button"
                  className={styles.editButton}
                  onClick={() => setEditing(true)}
                >
                  {t("domains.application.drafts.insightDialog.edit")}
                </button>
              )}
              <button
                type="button"
                className={styles.close}
                onClick={onClose}
                aria-label={t("common.close")}
              >
                ×
              </button>
            </div>
          </header>

          {!contentSubmitted && !showSurvey && (
            <div className={styles.empty}>{emptyLabel}</div>
          )}

          {contentSubmitted && surveyResponse && !isSurvey && (
            <SegmentedTabs
              className={styles.subTypeTabs}
              items={[
                {
                  key: "content",
                  label: t("domains.application.drafts.insightDialog.contentTab"),
                },
                {
                  key: "survey",
                  label: t(
                    "domains.application.drafts.insightDialog.surveyResponse.title",
                  ),
                },
              ]}
              value={tab}
              onChange={setTab}
            />
          )}

          {showSurvey && surveyResponse && (
            <SurveyResponseSection
              questionsSnapshot={surveyResponse.questionsSnapshot}
              answers={surveyResponse.answers}
            />
          )}

          {contentSubmitted && !showSurvey && (
            <>
              {isFakePurchase && (
                <>
                  <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>
                      {t("domains.application.drafts.insightDialog.orderInfo")}
                    </h3>
                    <div className={styles.fields}>
                      <div className={styles.fieldLabel}>
                        {t("domains.application.drafts.insightDialog.orderNumber")}
                      </div>
                      <div className={styles.fieldValue}>
                        {draft.orderNumber ?? "—"}
                      </div>
                      <div className={styles.fieldLabel}>
                        {t(
                          "domains.application.drafts.insightDialog.actualPayment",
                        )}
                      </div>
                      <div className={styles.fieldValue}>
                        {draft.actualPaymentJpy === null
                          ? "—"
                          : `¥${draft.actualPaymentJpy.toLocaleString()}`}
                      </div>
                    </div>
                  </section>

                  <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>
                      {t("domains.application.drafts.insightDialog.orderReceipt")}
                      {orderReceipts.length > 0 && (
                        <span className={styles.count}>
                          {orderReceipts.length}
                        </span>
                      )}
                    </h3>
                    {attachmentsState.kind === "loading" ? (
                      <div className={styles.empty}>{t("common.loading")}</div>
                    ) : orderReceipts.length === 0 ? (
                      <div className={styles.empty}>
                        {t(
                          "domains.application.drafts.insightDialog.receiptNotSubmitted",
                        )}
                      </div>
                    ) : (
                      <div className={styles.grid}>
                        {orderReceipts.map((attachment) => (
                          <button
                            type="button"
                            key={attachment.id}
                            className={styles.tile}
                            onClick={() =>
                              attachment.viewUrl &&
                              setLightbox(attachment.viewUrl)
                            }
                            disabled={!attachment.viewUrl}
                          >
                            {attachment.viewUrl && (
                              <img src={attachment.viewUrl} alt="" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}

              {!isReviewCategory && !editing && draft.posts.length > 1 && (
                <SegmentedTabs
                  className={styles.subTypeTabs}
                  items={draft.posts.map((post) => ({
                    key: post.id,
                    label: SUB_TYPE_LABEL[post.subType],
                  }))}
                  value={activePost?.id ?? ""}
                  onChange={setActivePostId}
                />
              )}

              {editing && activePost && (
                <InsightEditForm
                  applicationId={draft.id}
                  post={activePost}
                  attachments={filteredAttachments}
                  onCancel={() => setEditing(false)}
                  onSaved={handleSaved}
                />
              )}

              {!isReviewCategory &&
                !editing &&
                visiblePosts.map((post) => (
                  <section key={post.id} className={styles.section}>
                    <h3 className={styles.sectionTitle}>
                      {t("domains.application.drafts.insightDialog.metricsTitle", {
                        subType: SUB_TYPE_LABEL[post.subType],
                      })}
                    </h3>
                    {post.insightSubmitted ? (
                      <div className={styles.metrics}>
                        {ADMIN_INSIGHT_METRIC_KEYS.map((key) => (
                          <div key={key} className={styles.metric}>
                            <div className={styles.metricLabel}>
                              {t(METRIC_LABEL[key])}
                            </div>
                            <div className={styles.metricValue}>
                              {fmtNumber(post.insight[key])}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className={styles.empty}>
                        {t("domains.application.drafts.insightDialog.insightMissing")}
                      </div>
                    )}
                  </section>
                ))}

              {!editing && (
                <section className={styles.section}>
                  <h3 className={styles.sectionTitle}>
                    {screenshotTitle}
                    {attachmentsState.kind === "ready" && filteredAttachments.length > 0 && (
                      <span className={styles.count}>{filteredAttachments.length}</span>
                    )}
                  </h3>
                  {attachmentsState.kind === "loading" ? (
                    <div className={styles.empty}>{t("common.loading")}</div>
                  ) : attachmentsState.kind === "error" ? (
                    <div className={styles.empty}>{attachmentsState.message}</div>
                  ) : filteredAttachments.length === 0 ? (
                    <div className={styles.empty}>
                      {t("domains.application.drafts.insightDialog.noAttachments")}
                    </div>
                  ) : (
                    <div className={styles.grid}>
                      {filteredAttachments.map((attachment) => (
                        <button
                          type="button"
                          key={attachment.id}
                          className={styles.tile}
                          onClick={() =>
                            attachment.viewUrl && setLightbox(attachment.viewUrl)
                          }
                          disabled={!attachment.viewUrl}
                        >
                          {attachment.viewUrl && <img src={attachment.viewUrl} alt="" />}
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {!editing && submittedUrls.length > 0 && (
                <section className={styles.section}>
                  <h3 className={styles.sectionTitle}>
                    {t("domains.application.drafts.insightDialog.submittedUrls")}
                  </h3>
                  {submittedUrls.map((post) => (
                    <div key={post.id} className={styles.channelRow}>
                      <span className={styles.reviewChannelLabel}>
                        {SUB_TYPE_LABEL[post.subType]}
                      </span>
                      {/* 단순리뷰는 상품 수만큼 URL 이 여러 개 올 수 있다.
                          긴 URL 이 여러 줄로 접히므로 번호와 구분선으로 경계를 만든다. */}
                      <span className={styles.urlList}>
                        {post.urls.map((url) => (
                          <span key={url} className={styles.urlItem}>
                            {post.urls.length > 1 && (
                              <span className={styles.urlBullet} aria-hidden>
                                •
                              </span>
                            )}
                            <a
                              className={styles.url}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {url}
                            </a>
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </section>
              )}

              {!editing && postVideos.length > 0 && (
                <section className={styles.section}>
                  <h3 className={styles.sectionTitle}>
                    {t("domains.application.drafts.insightDialog.postVideos")}
                    <span className={styles.count}>{postVideos.length}</span>
                  </h3>
                  {postVideos.map((video) => (
                    <div key={video.id} className={styles.videoRow}>
                      {video.viewUrl ? (
                        <>
                          {/* 사진은 플레이어가 아니라 이미지로 — 클릭하면 라이트박스로 키운다. */}
                          {isImageContentType(video.contentType) ? (
                            <button
                              type="button"
                              className={styles.videoImageButton}
                              onClick={() =>
                                video.viewUrl && setLightbox(video.viewUrl)
                              }
                            >
                              <img className={styles.video} src={video.viewUrl} alt="" />
                            </button>
                          ) : (
                            <video
                              className={styles.video}
                              src={video.viewUrl}
                              controls
                              preload="metadata"
                            />
                          )}
                          {/* 새 탭 열기·다운로드는 플레이어의 ⋮ 메뉴가 이미 제공한다. */}
                          <div className={styles.videoActions}>
                            <button
                              type="button"
                              className={styles.copyButton}
                              onClick={() => {
                                if (video.viewUrl) {
                                  void copyToClipboard(video.viewUrl, video.id);
                                }
                              }}
                            >
                              {copied === video.id
                                ? t("domains.application.drafts.insightDialog.copied")
                                : t("domains.application.drafts.insightDialog.copyLink")}
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className={styles.empty}>
                          {t(
                            "domains.application.drafts.insightDialog.videoUrlUnavailable",
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {!editing && draft.metaAdCode && (
                <section className={styles.section}>
                  <h3 className={styles.sectionTitle}>
                    {t("domains.application.drafts.insightDialog.metaAdCode")}
                  </h3>
                  <div className={styles.channelRow}>
                    <code className={styles.adCode}>{draft.metaAdCode}</code>
                    <button
                      type="button"
                      className={styles.copyButton}
                      onClick={() => {
                        if (draft.metaAdCode) {
                          void copyToClipboard(draft.metaAdCode, "metaAdCode");
                        }
                      }}
                    >
                      {copied === "metaAdCode"
                        ? t("domains.application.drafts.insightDialog.copied")
                        : t("domains.application.drafts.insightDialog.copy")}
                    </button>
                  </div>
                </section>
              )}

              {isFakePurchase &&
                (Object.keys(draft.reviewUrls) as ("LIPS" | "ATCOSME")[])
                  .length > 0 && (
                  <section className={styles.section}>
                    <h3 className={styles.sectionTitle}>
                      {t("domains.application.drafts.insightDialog.extraReviewUrls")}
                    </h3>
                    {(Object.keys(draft.reviewUrls) as ("LIPS" | "ATCOSME")[])
                      .map((channel) => {
                        const reviewUrl = draft.reviewUrls[channel];
                        if (!reviewUrl) return null;
                        return (
                          <div key={channel}>
                            <span className={styles.reviewChannelLabel}>
                              {QOO10_REVIEW_CHANNEL_LABEL[channel]}
                            </span>
                            <a
                              className={styles.url}
                              href={reviewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {reviewUrl}
                            </a>
                          </div>
                        );
                      })}
                  </section>
                )}

              {draft.crossPosts.length > 0 && (
                <section className={styles.section}>
                  <h3 className={styles.sectionTitle}>
                    {t("domains.application.drafts.insightDialog.extraShares")}
                  </h3>
                  {draft.crossPosts.map((crossPost) => (
                    <div key={crossPost.id}>
                      <span className={styles.reviewChannelLabel}>
                        {crossPost.platform === "OTHER"
                          ? crossPost.platformName
                          : CROSS_POST_PLATFORM_LABEL[crossPost.platform]}
                      </span>
                      <a
                        className={styles.url}
                        href={crossPost.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {crossPost.url}
                      </a>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>

      {lightbox && (
        <div
          className={styles.lightbox}
          onClick={() => setLightbox(null)}
          role="presentation"
        >
          <img src={lightbox} alt="" />
        </div>
      )}
    </>
  );
}
