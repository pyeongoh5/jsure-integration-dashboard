import {
  AdminApplicantPageResponseSchema,
  AdminApplicationCountsResponseSchema,
  AdminApplicationSchema,
  AdminMonthlyApplicationCountsResponseSchema,
  applicantFilterToParams,
  type AdminApplicantPageResponse,
  type AdminApplication,
  type ApplicantFilter,
  type ApplicationStatus,
  type CancelReasonCategory,
} from "@jsure/shared";
import { api } from "@/lib/api";

/** 응모자 관리 한 페이지. 필터는 전부 서버에서 적용된다. */
export async function listApplicantsPage(
  filter: ApplicantFilter,
  cursor: string | null,
  limit: number,
): Promise<AdminApplicantPageResponse> {
  const search = new URLSearchParams(applicantFilterToParams(filter));
  if (cursor) search.set("cursor", cursor);
  search.set("limit", String(limit));
  const res = await api.get(`/campaign-applications/applicants?${search}`);
  return AdminApplicantPageResponseSchema.parse(res.data);
}

/** 대시보드 "월별 캠페인 응모 추이" — 서버 집계 (전량 목록을 내려받지 않는다) */
export async function getMonthlyApplicationCounts(): Promise<
  { month: string; count: number }[]
> {
  const res = await api.get("/campaign-applications/monthly-counts");
  return AdminMonthlyApplicationCountsResponseSchema.parse(res.data).months;
}

export async function getApplicationCounts(
  campaignId?: string,
): Promise<Record<ApplicationStatus, number>> {
  const search = new URLSearchParams();
  if (campaignId) search.set("campaignId", campaignId);
  const query = search.toString();
  const res = await api.get(
    `/campaign-applications/counts${query ? `?${query}` : ""}`,
  );
  const parsed = AdminApplicationCountsResponseSchema.parse(res.data);
  return {
    APPLIED: parsed.counts.APPLIED ?? 0,
    APPROVED: parsed.counts.APPROVED ?? 0,
    SHIPPED: parsed.counts.SHIPPED ?? 0,
    DELIVERED: parsed.counts.DELIVERED ?? 0,
    COMPLETED: parsed.counts.COMPLETED ?? 0,
    REJECTED: parsed.counts.REJECTED ?? 0,
    CANCELLED: parsed.counts.CANCELLED ?? 0,
    ORDER_SUBMITTED: parsed.counts.ORDER_SUBMITTED ?? 0,
    REVIEW_SUBMITTED: parsed.counts.REVIEW_SUBMITTED ?? 0,
  };
}

export async function approveApplication(
  id: string,
  /** 이 응모의 확정 보수(0 = 무상). null 이면 캠페인 보수 설정대로. */
  rewardOverrideJpy: number | null,
): Promise<AdminApplication> {
  const res = await api.post(
    `/campaign-applications/${encodeURIComponent(id)}/approve`,
    { rewardOverrideJpy },
  );
  return AdminApplicationSchema.parse(res.data);
}

export async function rejectApplication(
  id: string,
  reason: string,
): Promise<AdminApplication> {
  const res = await api.post(
    `/campaign-applications/${encodeURIComponent(id)}/reject`,
    { reason },
  );
  return AdminApplicationSchema.parse(res.data);
}

export async function undoApplication(id: string): Promise<AdminApplication> {
  const res = await api.post(`/campaign-applications/${encodeURIComponent(id)}/undo`);
  return AdminApplicationSchema.parse(res.data);
}

/** 강제 취소 — 단계와 무관. 정산이 생성된 건은 서버가 400 으로 막는다. */
export async function forceCancelApplication(
  id: string,
  reasonCategory: CancelReasonCategory,
  reason: string,
): Promise<AdminApplication> {
  const res = await api.post(
    `/campaign-applications/${encodeURIComponent(id)}/force-cancel`,
    { reasonCategory, reason },
  );
  return AdminApplicationSchema.parse(res.data);
}

/** 강제 취소 되돌리기 — 취소 직전 상태로 복원한다 (복원 대상은 서버가 감사 로그에서 찾는다). */
export async function restoreCancelledApplication(
  id: string,
): Promise<AdminApplication> {
  const res = await api.post(
    `/campaign-applications/${encodeURIComponent(id)}/restore-cancel`,
  );
  return AdminApplicationSchema.parse(res.data);
}

export async function shipApplication(
  id: string,
  trackingCarrier: string,
  trackingNumber: string,
): Promise<AdminApplication> {
  const res = await api.post(
    `/campaign-applications/${encodeURIComponent(id)}/ship`,
    { trackingCarrier, trackingNumber },
  );
  return AdminApplicationSchema.parse(res.data);
}

export async function deliverApplication(
  id: string,
): Promise<AdminApplication> {
  const res = await api.post(
    `/campaign-applications/${encodeURIComponent(id)}/deliver`,
  );
  return AdminApplicationSchema.parse(res.data);
}
