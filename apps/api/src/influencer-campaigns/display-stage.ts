import { DEFAULT_INSIGHT_PERIOD_DAYS } from "@jsure/shared";
import type {
  ApplicationDisplayStage,
  ApplicationStatus,
  CampaignCategory,
} from "@jsure/shared";

const DAY_MS = 24 * 60 * 60 * 1000;

/** JST 기준 그 날 00:00 UTC 타임스탬프 (ms). */
function startOfJstDay(d: Date): number {
  const jstOffsetMs = 9 * 60 * 60 * 1000;
  const shifted = d.getTime() + jstOffsetMs;
  const dayStartUtcShifted = shifted - (shifted % DAY_MS);
  return dayStartUtcShifted - jstOffsetMs;
}

interface DisplayStageInput {
  status: ApplicationStatus;
  category: CampaignCategory;
  receivedAt: Date | null;
  /** 제출물(전체) 검토 상태 — 응모 단위. */
  submissionReviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  /** 제출물 검토 완료 시각 — 인사이트 제출 기한의 기준. 검토 전이면 null. */
  submissionReviewedAt: Date | null;
  /** 캠페인의 인사이트 제출 유예 일수. 생략하면 DEFAULT_INSIGHT_PERIOD_DAYS. */
  insightPeriodDays?: number;
  /** 응모 단위 정산 상태. 정산 미생성이면 null. */
  settlementStatus: "PENDING" | "COMPLETED" | null;
  posts: {
    insightSubmittedAt: Date | null;
    /** 이 SNS 슬롯이 인사이트 제출을 요구하는지. 기본 true(기존 동작 유지). */
    insightRequired?: boolean;
  }[];
  now?: Date;
}

export function deriveDisplayStage(
  input: DisplayStageInput,
): ApplicationDisplayStage {
  if (input.category === "FAKE_PURCHASE") {
    return deriveFakePurchaseStage(input);
  }
  if (input.category === "SIMPLE_REVIEW") {
    return deriveSimpleReviewStage(input);
  }
  if (input.category === "SURVEY") {
    return deriveSurveyStage(input);
  }
  return deriveSnsStage(input);
}

/**
 * 앙케이트 캠페인. 검수 단계가 없어 제출이 곧 완료(COMPLETED)이므로
 * 수령 확인 이후 제출 전까지의 AWAITING_SURVEY 하나만 단순리뷰와 다르다.
 */
function deriveSurveyStage(input: DisplayStageInput): ApplicationDisplayStage {
  const { status, receivedAt, settlementStatus } = input;
  if (status === "APPLIED") return "APPLIED";
  if (status === "REJECTED") return "REJECTED";
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "APPROVED") return "APPROVED";
  if (status === "SHIPPED" || status === "DELIVERED") {
    return receivedAt ? "AWAITING_SURVEY" : "AWAITING_RECEIPT";
  }
  if (status === "COMPLETED") {
    return settlementStatus === "COMPLETED" ? "SETTLED" : "COMPLETED";
  }
  return "APPLIED";
}

function deriveSimpleReviewStage(
  input: DisplayStageInput,
): ApplicationDisplayStage {
  const { status, receivedAt, submissionReviewStatus, settlementStatus } =
    input;
  if (status === "APPLIED") return "APPLIED";
  if (status === "REJECTED") return "REJECTED";
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "APPROVED") return "APPROVED";
  if (status === "SHIPPED" || status === "DELIVERED") {
    // 수령 확인 이전엔 AWAITING_RECEIPT, 이후엔 리뷰 제출 대기(AWAITING_REVIEW).
    return receivedAt ? "AWAITING_REVIEW" : "AWAITING_RECEIPT";
  }
  if (status === "REVIEW_SUBMITTED") {
    if (submissionReviewStatus === "REJECTED") return "REVIEW_REJECTED";
    if (submissionReviewStatus === "PENDING") return "REVIEW_PENDING";
    if (settlementStatus === "COMPLETED") return "SETTLED";
    return "COMPLETED";
  }
  if (status === "COMPLETED") {
    return settlementStatus === "COMPLETED" ? "SETTLED" : "COMPLETED";
  }
  return "APPLIED";
}

function deriveFakePurchaseStage(
  input: DisplayStageInput,
): ApplicationDisplayStage {
  const { status, submissionReviewStatus, settlementStatus } = input;
  if (status === "APPLIED") return "APPLIED";
  if (status === "REJECTED") return "REJECTED";
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "APPROVED") return "AWAITING_ORDER";
  if (status === "ORDER_SUBMITTED") return "AWAITING_REVIEW";
  if (status === "REVIEW_SUBMITTED") {
    if (submissionReviewStatus === "REJECTED") return "REVIEW_REJECTED";
    if (submissionReviewStatus === "PENDING") return "REVIEW_PENDING";
    if (settlementStatus === "COMPLETED") return "SETTLED";
    return "COMPLETED"; // 리뷰 APPROVED + 정산 대기(PENDING) 는 정산 대기 스텝
  }
  if (status === "COMPLETED") {
    return settlementStatus === "COMPLETED" ? "SETTLED" : "COMPLETED";
  }
  return "APPLIED";
}

function deriveSnsStage(input: DisplayStageInput): ApplicationDisplayStage {
  const {
    status,
    receivedAt,
    posts,
    submissionReviewStatus,
    submissionReviewedAt,
    settlementStatus,
  } = input;
  const now = input.now ?? new Date();

  if (status === "APPLIED") return "APPLIED";
  if (status === "APPROVED") return "APPROVED";
  if (status === "REJECTED") return "REJECTED";
  if (status === "CANCELLED") return "CANCELLED";
  if (status === "COMPLETED") {
    return settlementStatus === "COMPLETED" ? "SETTLED" : "COMPLETED";
  }

  if (status === "SHIPPED" || status === "DELIVERED") {
    // 제출 전에 관리자가 정산을 완료시킨 경우 캠페인 참여는 종료된 것으로 간주.
    if (settlementStatus === "COMPLETED") return "SETTLED";
    if (!receivedAt) return "AWAITING_RECEIPT";
    return "POSTING";
  }

  if (status === "REVIEW_SUBMITTED") {
    if (settlementStatus === "COMPLETED") return "SETTLED";
    if (submissionReviewStatus === "REJECTED") return "POST_REJECTED";

    // insightRequired=false 인 슬롯은 인사이트 미제출이어도 충족된 것으로 본다.
    const allInsightsSatisfied = posts.every(
      (post) => post.insightRequired === false || post.insightSubmittedAt !== null,
    );
    if (allInsightsSatisfied) {
      return submissionReviewStatus === "APPROVED" ? "COMPLETED" : "REVIEWING";
    }

    // 검토가 끝나야 기한이 시작된다 — 검토 대기 중이면 아직 POSTED.
    const dueAt = insightDueAt(submissionReviewedAt, input.insightPeriodDays);
    if (!dueAt) return "POSTED";
    // JST 일자 기준으로 기한일(자정 이후)에 INSIGHT_DUE 로 전환.
    return startOfJstDay(now) >= startOfJstDay(dueAt) ? "INSIGHT_DUE" : "POSTED";
  }

  return "APPLIED";
}

/**
 * 기준 시각 + 허용 일수로 마감 시각을 계산한다.
 * 게시 마감(수령확인·주문제출 기준)과 주문 마감(승인 기준) 양쪽에서 쓴다.
 * 기준 시각이나 일수가 없으면 마감이 없다는 뜻으로 null.
 */
export function deadlineFrom(
  anchor: Date | null,
  periodDays: number | null,
): Date | null {
  if (!anchor || periodDays == null) return null;
  return new Date(anchor.getTime() + periodDays * DAY_MS);
}

/**
 * 인사이트 제출 기한 — 제출물 검토 완료 + 캠페인 insightPeriodDays.
 * 화면 표시(기한 안내)와 INSIGHT_DUE 전환이 같은 값을 쓰도록 여기 하나만 둔다.
 * 아직 검토가 끝나지 않았으면 기한이 시작되지 않은 것이므로 null.
 */
export function insightDueAt(
  submissionReviewedAt: Date | null,
  insightPeriodDays: number = DEFAULT_INSIGHT_PERIOD_DAYS,
): Date | null {
  return deadlineFrom(submissionReviewedAt, insightPeriodDays);
}
