import {
  InfluencerApplicationListResponseSchema,
  InfluencerApplicationSchema,
  type ApplicationOption,
  type ApplicationProductOption,
  type AttachmentUploadInput,
  type InfluencerApplication,
  type PostVideoUploadInput,
  type CampaignSubType,
  type CrossPostInput,
  type SurveyAnswers,
} from "@jsure/shared";
import { api } from "@/lib/api";

export async function listApplications(): Promise<InfluencerApplication[]> {
  const res = await api.get("/influencer/applications");
  return InfluencerApplicationListResponseSchema.parse(res.data).applications;
}

export async function getApplication(
  id: string,
): Promise<InfluencerApplication> {
  const res = await api.get(`/influencer/applications/${id}`);
  return InfluencerApplicationSchema.parse(res.data);
}

export async function createApplication(
  campaignId: string,
  subTypes: CampaignSubType[],
  options: ApplicationOption[], // 서브타입 옵션 선택 (구 instagramPostType 일반화)
  productOptions: ApplicationProductOption[], // 제품 옵션 선택 (호수/사이즈 등)
  attachments: AttachmentUploadInput[] = [], // new — 앙케이트 캠페인은 1장 이상 필수
  freeParticipation = false, // new — 무상 참여 희망(유상 캠페인 한정)
): Promise<InfluencerApplication> {
  const res = await api.post("/influencer/applications", {
    campaignId,
    subTypes,
    options,
    productOptions,
    attachments,
    freeParticipation,
  });
  return InfluencerApplicationSchema.parse(res.data);
}

export async function cancelApplication(
  id: string,
): Promise<InfluencerApplication> {
  const res = await api.post(`/influencer/applications/${id}/cancel`);
  return InfluencerApplicationSchema.parse(res.data);
}

export async function confirmReceipt(
  id: string,
): Promise<InfluencerApplication> {
  const res = await api.post(
    `/influencer/applications/${id}/confirm-receipt`,
  );
  return InfluencerApplicationSchema.parse(res.data);
}

/** SNS 게시물 URL 일괄 제출 — 참여한 모든 서브타입을 한 번에. */
export async function submitSubmission(
  id: string,
  posts: { subType: CampaignSubType; url: string }[],
  crossPosts: CrossPostInput[],
  videos: PostVideoUploadInput[], // new
  metaAdCode: string | undefined, // new
): Promise<InfluencerApplication> {
  const res = await api.put(`/influencer/applications/${id}/submission`, {
    posts,
    crossPosts,
    videos,
    // 캠페인이 끈 항목은 아예 보내지 않는다 — undefined 는 JSON 에서 빠진다.
    metaAdCode,
  });
  return InfluencerApplicationSchema.parse(res.data);
}

/**
 * SNS 인사이트 일괄 제출 — 참여한 모든 서브타입을 한 번에.
 * surveyAnswers 는 캠페인에 설문이 연결된 경우에만 넘긴다. undefined 면 JSON 에서 빠진다.
 */
export async function submitInsights(
  id: string,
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
  }[],
  surveyAnswers?: SurveyAnswers,
): Promise<InfluencerApplication> {
  const res = await api.put(`/influencer/applications/${id}/insights`, {
    insights,
    surveyAnswers,
  });
  return InfluencerApplicationSchema.parse(res.data);
}

export async function submitOrder(
  applicationId: string,
  orderNumber: string,
  actualPaymentJpy: number,
  receipts: AttachmentUploadInput[],
): Promise<InfluencerApplication> {
  const res = await api.post(
    `/influencer/applications/${applicationId}/order`,
    { orderNumber, actualPaymentJpy, receipts },
  );
  return InfluencerApplicationSchema.parse(res.data);
}

export async function submitReview(
  applicationId: string,
  screenshots: AttachmentUploadInput[],
  reviewUrls: Partial<Record<"LIPS" | "ATCOSME", string>>,
): Promise<InfluencerApplication> {
  const res = await api.post(
    `/influencer/applications/${applicationId}/review`,
    { screenshots, reviewUrls },
  );
  return InfluencerApplicationSchema.parse(res.data);
}

export async function submitSimpleReview(
  applicationId: string,
  reviews: { subType: CampaignSubType; urls: string[] }[],
  screenshots: AttachmentUploadInput[],
): Promise<InfluencerApplication> {
  const res = await api.post(
    `/influencer/applications/${applicationId}/simple-review`,
    { reviews, screenshots },
  );
  return InfluencerApplicationSchema.parse(res.data);
}

/** 앙케이트 캠페인의 앙케이트 제출 — 제출이 곧 참여 완료다. */
export async function submitSurvey(
  applicationId: string,
  surveyAnswers: SurveyAnswers,
): Promise<InfluencerApplication> {
  const res = await api.post(`/influencer/applications/${applicationId}/survey`, {
    surveyAnswers,
  });
  return InfluencerApplicationSchema.parse(res.data);
}

export async function presignInsightUpload(input: {
  applicationId: string;
  subType: CampaignSubType;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  sizeBytes: number;
}): Promise<{ objectKey: string; uploadUrl: string; expiresInSec: number }> {
  const res = await api.post("/uploads/insight/presign", input);
  return res.data;
}
