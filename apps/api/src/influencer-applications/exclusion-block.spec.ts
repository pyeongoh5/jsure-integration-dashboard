import { InfluencerApplicationsService } from "./influencer-applications.service";

const INFLUENCER_ID = "inf-1";
const CAMPAIGN_ID = "camp-now";
const PRIOR_CAMPAIGN_ID = "camp-prev";

/**
 * 제외 지정을 건 쪽(이번 캠페인)은 X 로 모집하고, 인플루언서는 제외 대상 캠페인에
 * INSTAGRAM 으로 선정돼 있다 — 서브타입이 서로 다른 이 조합이 실제로 뚫렸다.
 */
function makeCampaignRow() {
  return {
    id: CAMPAIGN_ID,
    category: "SNS",
    title: "이번 캠페인",
    thumbnailUrl: null,
    rewardType: "UNIFIED",
    rewardJpy: 1000,
    postingPeriodDays: 14,
    orderPeriodDays: null,
    publishStartAt: null,
    publishEndAt: null,
    surveyId: null,
    closedAt: null,
    recruitStartAt: new Date("2026-01-01T00:00:00Z"),
    recruitEndAt: new Date("2099-01-01T00:00:00Z"),
    productOptions: [],
    recruits: [
      {
        subType: "X",
        minFollowers: 0,
        recruitCount: 10,
        subTypeOptions: [],
        isRequired: false,
        options: [],
      },
    ],
    exclusionsAsExcluding: [{ excludedCampaignId: PRIOR_CAMPAIGN_ID }],
  };
}

function makeService(priorSelections: { campaignId: string; campaign: { title: string } }[]) {
  const create = jest.fn(async () => ({
    id: "app-new",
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
    subTypes: ["X"],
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
    campaign: makeCampaignRow(),
  }));
  const prisma = {
    influencerWithdrawal: { findFirst: jest.fn(async () => null) },
    campaign: { findFirst: jest.fn(async () => makeCampaignRow()) },
    campaignApplication: {
      findFirst: jest.fn(async () => null),
      findUnique: jest.fn(async () => null),
      findMany: jest.fn(async () => priorSelections),
      groupBy: jest.fn(async () => []),
      count: jest.fn(async () => 0),
      create,
      findUniqueOrThrow: jest.fn(async () => ({})),
    },
    campaignApplicationOption: { groupBy: jest.fn(async () => []) },
    campaignExclusion: {
      findMany: jest.fn(async () => [
        { campaignId: CAMPAIGN_ID, excludedCampaignId: PRIOR_CAMPAIGN_ID },
      ]),
    },
    influencerSnsAccount: {
      findMany: jest.fn(async () => [
        { snsType: "X", followerCount: 10_000 },
      ]),
    },
    builderSurvey: { findUnique: jest.fn(async () => null) },
    builderSurveyResponse: { findUnique: jest.fn(async () => null) },
  };
  const uploads = {
    verifyAttachmentUploads: jest.fn(async () => {}),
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
  return { service, create };
}

const apply = (service: InfluencerApplicationsService) =>
  service.create(INFLUENCER_ID, CAMPAIGN_ID, ["X"], [], [], []);

describe("create — 참여 제외 캠페인 차단", () => {
  it("SNS 가 달라도 제외 대상 캠페인에 선정된 이력이 있으면 막는다", async () => {
    const { service, create } = makeService([
      { campaignId: PRIOR_CAMPAIGN_ID, campaign: { title: "이전 캠페인" } },
    ]);

    await expect(apply(service)).rejects.toThrow(
      /참여 제외 캠페인에 이미 선정된 이력/,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it("선정 이력이 없으면 그대로 응모된다", async () => {
    const { service, create } = makeService([]);

    await apply(service);

    expect(create).toHaveBeenCalled();
  });
});
