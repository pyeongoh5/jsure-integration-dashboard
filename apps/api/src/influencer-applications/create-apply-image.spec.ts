import { InfluencerApplicationsService } from "./influencer-applications.service";

/** prisma 호출 인자 검증용 — 실제 Prisma 타입 대신 느슨한 모양을 쓴다. */
type PrismaCallArgs = Record<string, unknown>;

const INFLUENCER_ID = "inf-1";
const CAMPAIGN_ID = "camp-1";

const APPLY_IMAGE = {
  objectKey: `attachments/apply/${INFLUENCER_ID}/a.png`,
  contentType: "image/png" as const,
  sizeBytes: 1024,
};

function makeSurveyCampaignRow() {
  return {
    id: CAMPAIGN_ID,
    category: "SURVEY",
    title: "앙케이트 캠페인",
    thumbnailUrl: null,
    rewardType: "UNIFIED",
    rewardJpy: 1000,
    postingPeriodDays: 14,
    orderPeriodDays: null,
    publishStartAt: null,
    publishEndAt: null,
    surveyId: "survey-1",
    closedAt: null,
    recruitStartAt: new Date("2026-01-01T00:00:00Z"),
    recruitEndAt: new Date("2099-01-01T00:00:00Z"),
    productOptions: [],
    recruits: [
      {
        subType: "SURVEY",
        minFollowers: 0,
        recruitCount: 10,
        subTypeOptions: [],
        isRequired: true,
        options: [],
      },
    ],
    exclusionsAsExcluding: [],
  };
}

/** 응답 조립(toResponse)이 읽는 최소 필드만 채운 생성 결과. */
function makeCreatedRow() {
  return {
    id: "app-1",
    campaignId: CAMPAIGN_ID,
    influencerId: INFLUENCER_ID,
    status: "APPLIED",
    appliedAt: new Date("2026-06-01T00:00:00Z"),
    trackingCarrier: null,
    trackingNumber: null,
    shippedAt: null,
    deliveredAt: null,
    receivedAt: null,
    completedAt: null,
    subTypes: ["SURVEY"],
    options: [],
    productOptions: [],
    submissionReviewStatus: "PENDING",
    submissionRejections: [],
    orderNumber: null,
    orderSubmittedAt: null,
    reviewSubmittedAt: null,
    posts: [],
    crossPosts: [],
    attachments: [],
    settlement: null,
    campaign: makeSurveyCampaignRow(),
  };
}

function makeService() {
  const create = jest.fn(async (_args: PrismaCallArgs) => makeCreatedRow());
  const verifyAttachmentUploads = jest.fn(async () => {});
  const prisma = {
    influencerWithdrawal: { findFirst: jest.fn(async () => null) },
    campaign: { findFirst: jest.fn(async () => makeSurveyCampaignRow()) },
    campaignApplication: {
      findFirst: jest.fn(async () => null),
      findUnique: jest.fn(async () => null),
      findMany: jest.fn(async () => []),
      groupBy: jest.fn(async () => []),
      count: jest.fn(async () => 0),
      create,
      findUniqueOrThrow: jest.fn(async () => ({})),
    },
    campaignApplicationOption: { groupBy: jest.fn(async () => []) },
    campaignExclusion: { findMany: jest.fn(async () => []) },
    builderSurvey: { findUnique: jest.fn(async () => null) },
    builderSurveyResponse: { findUnique: jest.fn(async () => null) },
  };
  const uploads = {
    verifyAttachmentUploads,
    resolveCampaignThumbnailUrl: jest.fn(async (raw: string | null) => raw),
    toAttachmentResponses: jest.fn(async () => []),
  };
  const service = new InfluencerApplicationsService(
    prisma as never,
    uploads as never,
    {} as never,
    { dispatch: jest.fn() } as never,
    { record: jest.fn() } as never,
  );
  return { service, create, verifyAttachmentUploads };
}

describe("create — 앙케이트 캠페인 응모 이미지", () => {
  it("첨부가 없으면 응모를 거절한다", async () => {
    const { service, create } = makeService();

    await expect(
      service.create(INFLUENCER_ID, CAMPAIGN_ID, ["SURVEY"], [], [], []),
    ).rejects.toMatchObject({
      response: { code: "APPLY_IMAGE_REQUIRED" },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("첨부는 인플루언서 접두사로 검증하고 APPLY_IMAGE 로 저장한다", async () => {
    const { service, create, verifyAttachmentUploads } = makeService();

    await service.create(INFLUENCER_ID, CAMPAIGN_ID, ["SURVEY"], [], [], [
      APPLY_IMAGE,
    ]);

    expect(verifyAttachmentUploads).toHaveBeenCalledWith(
      [APPLY_IMAGE],
      `attachments/apply/${INFLUENCER_ID}/`,
    );
    const data = create.mock.calls[0]![0]!.data as {
      attachments: { create: { kind: string; objectKey: string }[] };
    };
    expect(data.attachments.create).toEqual([
      { kind: "APPLY_IMAGE", ...APPLY_IMAGE },
    ]);
  });
});
