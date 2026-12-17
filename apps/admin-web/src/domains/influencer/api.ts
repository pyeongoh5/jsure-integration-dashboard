import {
  AdminInfluencerExportResponseSchema,
  AdminInfluencerPageResponseSchema,
  AdminInfluencerProfileSchema,
  InfluencerActivityResponseSchema,
  InfluencerMemoEntrySchema,
  InfluencerNotesResponseSchema,
  InfluencerTagListResponseSchema,
  InfluencerWithdrawalSchema,
  UpdateInfluencerTagsResponseSchema,
  influencerFilterToParams,
  type AdminInfluencerExportResponse,
  type AdminInfluencerPageResponse,
  type AdminInfluencerProfile,
  type UpdateAdminInfluencerProfileRequest,
  type InfluencerActivityGroup,
  type InfluencerFilter,
  type InfluencerMemoEntry,
  type InfluencerNotesResponse,
  type InfluencerSort,
  type InfluencerTag,
  type InfluencerWithdrawal,
} from "@jsure/shared";
import { api } from "@/lib/api";

/** 인플루언서 관리 목록 한 페이지 — 필터·정렬은 서버가 적용하고 total 도 서버가 센다. */
export async function listInfluencersPage(
  filter: InfluencerFilter,
  sort: InfluencerSort | null,
  cursor: string | null,
  limit: number,
): Promise<AdminInfluencerPageResponse> {
  const search = new URLSearchParams(influencerFilterToParams(filter));
  if (sort) search.set("sort", sort);
  search.set("limit", String(limit));
  if (cursor) search.set("cursor", cursor);
  const res = await api.get(`/influencers?${search}`);
  return AdminInfluencerPageResponseSchema.parse(res.data);
}

/** 필터에 걸린 인플루언서 전체 — CSV 내보내기와 일괄 발송 후보가 함께 쓴다. */
export async function exportInfluencers(
  filter: InfluencerFilter,
): Promise<AdminInfluencerExportResponse> {
  const search = new URLSearchParams(influencerFilterToParams(filter));
  const res = await api.get(`/influencers/export?${search}`);
  return AdminInfluencerExportResponseSchema.parse(res.data);
}

export async function fetchInfluencerNotes(
  influencerId: string,
): Promise<InfluencerNotesResponse> {
  const res = await api.get(
    `/influencers/${encodeURIComponent(influencerId)}/notes`,
  );
  return InfluencerNotesResponseSchema.parse(res.data);
}

export async function fetchInfluencerActivity(
  influencerId: string,
): Promise<InfluencerActivityGroup[]> {
  const res = await api.get(
    `/influencers/${encodeURIComponent(influencerId)}/activity`,
  );
  return InfluencerActivityResponseSchema.parse(res.data).groups;
}

/** 상세 팝업 프로필 탭의 원본 값. email 은 조회 전용이다. */
export async function fetchInfluencerProfile(
  influencerId: string,
): Promise<AdminInfluencerProfile> {
  const res = await api.get(
    `/influencers/${encodeURIComponent(influencerId)}/profile`,
  );
  return AdminInfluencerProfileSchema.parse(res.data);
}

/** 어드민 대리 수정. 저장된 최신 값을 그대로 돌려받아 폼을 다시 채운다. */
export async function updateInfluencerProfile(
  influencerId: string,
  input: UpdateAdminInfluencerProfileRequest,
): Promise<AdminInfluencerProfile> {
  const res = await api.put(
    `/influencers/${encodeURIComponent(influencerId)}/profile`,
    input,
  );
  return AdminInfluencerProfileSchema.parse(res.data);
}

export async function createInfluencerMemo(
  influencerId: string,
  comment: string,
  campaignId: string | null = null,
): Promise<InfluencerMemoEntry> {
  const res = await api.post(
    `/influencers/${encodeURIComponent(influencerId)}/memos`,
    { comment, campaignId },
  );
  return InfluencerMemoEntrySchema.parse(res.data);
}

/** 태그 마스터 전체 — 메모 팝업 태그 입력의 자동완성 후보. */
export async function listInfluencerTags(): Promise<InfluencerTag[]> {
  const res = await api.get("/influencers/tags");
  return InfluencerTagListResponseSchema.parse(res.data).tags;
}

/**
 * 태그 마스터에서 완전히 제거. 달려 있던 인플루언서에게서도 함께 떨어진다.
 * OWNER 전용이며 되돌릴 수 없다.
 */
export async function deleteInfluencerTag(tagId: string): Promise<void> {
  await api.delete(`/influencers/tags/${encodeURIComponent(tagId)}`);
}

/** 태그 전체 교체. 마스터에 없는 라벨은 서버가 만든다. */
export async function updateInfluencerTags(
  influencerId: string,
  labels: string[],
): Promise<string[]> {
  const res = await api.put(
    `/influencers/${encodeURIComponent(influencerId)}/tags`,
    { labels },
  );
  return UpdateInfluencerTagsResponseSchema.parse(res.data).tags;
}

export async function flagInfluencer(
  influencerId: string,
): Promise<{ flaggedAt: string }> {
  const res = await api.post(
    `/influencers/${encodeURIComponent(influencerId)}/flag`,
  );
  return res.data as { flaggedAt: string };
}

export async function unflagInfluencer(influencerId: string): Promise<void> {
  await api.delete(`/influencers/${encodeURIComponent(influencerId)}/flag`);
}

/** 탈퇴 처리 — PII 익명화. 되돌릴 수 없다. 대기 중인 신청이 있으면 함께 승인된다. */
export async function withdrawInfluencer(influencerId: string): Promise<void> {
  await api.post(`/influencers/${encodeURIComponent(influencerId)}/withdraw`);
}

/** 탈퇴 신청 반려 — 계정은 그대로 두고 신청 건만 닫는다. */
export async function rejectInfluencerWithdrawal(
  influencerId: string,
  rejectReason: string,
): Promise<InfluencerWithdrawal> {
  const res = await api.post(
    `/influencers/${encodeURIComponent(influencerId)}/withdrawal/reject`,
    { rejectReason },
  );
  return InfluencerWithdrawalSchema.parse(res.data);
}
