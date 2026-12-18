import type { AdminTranslationKey } from "@i18n/admin";
import type {
  AdminSubmissionSurveyResponse,
  ApplicationOption,
  ApplicationStatus,
  CampaignCategory,
  CampaignSubType,
  CrossPost,
  DraftViewStatus,
  PostReviewStatus,
  Attachment,
  SnsAccountSubType,
} from "@jsure/shared";
import type { HandleBySubType } from "@/domains/influencer/handleBySubType";

export type Media = "ig" | "yt" | "tt" | "x" | "qoo10" | "lips" | "atcosme" | "survey";

// reviewStatus + 인사이트 제출 여부 + 정산 상태를 통합한 단일 상태값.
/**
 * 행의 상태. 검토 화면에 노출되는 5종(shared 의 DraftViewStatus)에,
 * 정산 흐름에 들어가 검토 목록에서는 빠지는 2종을 더한 것.
 */
export type DraftStatus =
  | DraftViewStatus
  | "SETTLEMENT_PENDING"
  | "SETTLED";

export type RejectionEntry = {
  id: string;
  comment: string;
  rejectedAt: string; // relative
};

export type InsightMetrics = {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  reposts: number | null;
  saves: number | null;
  views: number | null;
  reach: number | null;
  submittedAt: string | null; // ISO
};

/** 응모에 속한 서브타입별 제출 데이터. */
export type DraftPost = {
  id: string;
  subType: CampaignSubType;
  media: Media;
  url: string | null;
  /** 제출된 리뷰 URL 전체(대표 URL 포함). 단순리뷰는 2개 이상일 수 있다. */
  urls: string[];
  insightSubmitted: boolean;
  insight: InsightMetrics;
  attachments: Attachment[];
};

/** 검토 행 — 응모(Application) 단위. id = applicationId. */
export type DraftReview = {
  id: string;
  influencerId: string;
  influencerName: string;
  influencerHandle: string;
  /** `influencerHandle` 이 속한 SNS 채널 — 프로필 아웃링크 조합용. 핸들이 없으면 null. */
  influencerHandleSnsType: SnsAccountSubType | null;
  /** SNS 채널별 핸들 — 채널 아이콘 프로필 아웃링크용. */
  handleBySubType: HandleBySubType;
  /** 응모 SNS 핸들이 없을 때(가구매·단순리뷰) 표기할 대표 SNS. 우선순위 Instagram→X→TikTok. */
  representativeSns: { snsType: SnsAccountSubType; handle: string } | null;
  influencerFlagged: boolean;
  /** 어드민 전용 관리 태그 라벨. */
  influencerTags: string[];
  campaignId: string;
  campaignTitle: string;
  campaignThumbnailUrl: string | null;
  category: CampaignCategory;
  subTypes: CampaignSubType[];
  media: Media[];
  /** 응모가 선택한 서브타입 옵션 (INSTAGRAM 이면 FEED/REELS). */
  selectedOptions: ApplicationOption[];
  /** 가구매 주문번호. */
  orderNumber: string | null;
  /** 가구매 실결제 금액(JPY) — 인플루언서 제출값. 도입 전 응모는 null. */
  actualPaymentJpy: number | null;
  posts: DraftPost[];
  reviewUrls: Partial<Record<"LIPS" | "ATCOSME", string>>;
  /** 응모하지 않은 플랫폼에 함께 공유한 기록. 참고 표시용이며 승인·반려 대상이 아니다. */
  crossPosts: CrossPost[];
  /** 투고와 함께 제출된 META 파트너십 광고코드. 미사용 캠페인이거나 미제출이면 null. */
  metaAdCode: string | null;
  /** 캠페인에 연결된 앙케이트에 이 응모자가 낸 답. 설문 미연결이거나 아직 미제출이면 null. */
  surveyResponse: AdminSubmissionSurveyResponse | null;
  submittedAt: string; // relative
  /** 모든 게시물의 인사이트가 제출되었는지. */
  insightSubmitted: boolean;
  reviewStatus: PostReviewStatus;
  applicationStatus: ApplicationStatus;
  status: DraftStatus;
  rejectionHistory: RejectionEntry[];
  settlement: {
    status: "PENDING" | "COMPLETED";
    amountJpy: number;
    completedAt: string | null;
  } | null;
};

export const MEDIA_META: Record<
  Media,
  { label: string; icon: string }
> = {
  ig: { label: "Instagram", icon: "fa-brands fa-instagram" },
  yt: { label: "YouTube", icon: "fa-brands fa-youtube" },
  tt: { label: "TikTok", icon: "fa-brands fa-tiktok" },
  x: { label: "X", icon: "fa-brands fa-x-twitter" },
  qoo10: { label: "Qoo10", icon: "fa-solid fa-bag-shopping" },
  lips: { label: "LIPS", icon: "fa-solid fa-heart" },
  atcosme: { label: "@cosme", icon: "fa-solid fa-star" },
  survey: { label: "アンケート", icon: "fa-solid fa-clipboard-list" },
};

export const SNS_TO_MEDIA: Record<CampaignSubType, Media> = {
  INSTAGRAM: "ig",
  YOUTUBE: "yt",
  TIKTOK: "tt",
  X: "x",
  QOO10: "qoo10",
  LIPS: "lips",
  ATCOSME: "atcosme",
  SURVEY: "survey",
};

// 값은 i18n 키 — 표시 시점에 컴포넌트에서 t(...) 로 번역한다.
export const DRAFT_STATUS_LABEL: Record<DraftStatus, AdminTranslationKey> = {
  REVIEW_PENDING: "domains.application.drafts.status.reviewPending",
  AWAITING_INSIGHT: "domains.application.drafts.status.awaitingInsight",
  INSIGHT_SUBMITTED: "domains.application.drafts.status.insightSubmitted",
  SETTLEMENT_PENDING: "domains.application.drafts.status.settlementPending",
  SETTLED: "domains.application.drafts.status.settled",
  REJECTED: "domains.application.drafts.status.rejected",
  REJECTED_LOCKED: "domains.application.drafts.status.rejectedLocked",
};

// 검토 페이지에 노출되는 상태만. SETTLEMENT_PENDING/SETTLED 는 정산 관리 페이지에서 처리.
export const DRAFT_STATUS_OPTIONS: {
  key: DraftViewStatus;
  label: AdminTranslationKey;
}[] = [
  { key: "REVIEW_PENDING", label: DRAFT_STATUS_LABEL.REVIEW_PENDING },
  { key: "AWAITING_INSIGHT", label: DRAFT_STATUS_LABEL.AWAITING_INSIGHT },
  { key: "INSIGHT_SUBMITTED", label: DRAFT_STATUS_LABEL.INSIGHT_SUBMITTED },
  { key: "REJECTED", label: DRAFT_STATUS_LABEL.REJECTED },
  { key: "REJECTED_LOCKED", label: DRAFT_STATUS_LABEL.REJECTED_LOCKED },
];
