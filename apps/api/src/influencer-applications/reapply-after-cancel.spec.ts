import { InfluencerApplicationsService } from "./influencer-applications.service";

const INFLUENCER_ID = "inf-1";
const CAMPAIGN_ID = "camp-1";

const APPLY_IMAGE = {
  objectKey: `attachments/apply/${INFLUENCER_ID}/a.png`,
  contentType: "image/png" as const,
  sizeBytes: 1024,
};

function makeCampaignRow() {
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

/** 중복 검사(findFirst)가 무엇을 찾았다고 답할지만 바꿔 끼운다. */
function makeService(activeApplication: { id: string } | null) {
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
    campaign: makeCampaignRow(),
  }));
  const findFirst = jest.fn(async () => activeApplication);
  const prisma = {
    influencerWithdrawal: { findFirst: jest.fn(async () => null) },
    campaign: { findFirst: jest.fn(async () => makeCampaignRow()) },
    campaignApplication: {
      findFirst,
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
  return { service, create, findFirst };
}

const apply = (service: InfluencerApplicationsService) =>
  service.create(INFLUENCER_ID, CAMPAIGN_ID, ["SURVEY"], [], [], [APPLY_IMAGE]);

describe("create — 본인이 승인 전에 취소한 건의 재응모", () => {
  it("사유 없는 취소(본인 취소)만 남아 있으면 다시 응모할 수 있다", async () => {
    // 본인 취소 행은 중복 검사 조건에 걸리지 않아 findFirst 가 빈손으로 돌아온다.
    const { service, create } = makeService(null);

    await apply(service);

    expect(create).toHaveBeenCalled();
  });

  it("진행 중이거나 어드민이 취소한 건은 중복 검사에 걸리게 조회한다", async () => {
    const { service, findFirst } = makeService(null);

    await apply(service);

    // 재응모가 열리는 건 "취소 + 사유 없음" 하나뿐이고 나머지는 모두 걸려야 한다.
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          campaignId: CAMPAIGN_ID,
          influencerId: INFLUENCER_ID,
          OR: [
            { status: { not: "CANCELLED" } },
            { status: "CANCELLED", cancelReasonCategory: { not: null } },
          ],
        }),
      }),
    );
  });

  it("중복 검사에 걸리는 행이 있으면 거절한다", async () => {
    const { service, create } = makeService({ id: "app-blocking" });

    await expect(apply(service)).rejects.toMatchObject({
      response: { code: "ALREADY_APPLIED" },
    });
    expect(create).not.toHaveBeenCalled();
  });
});
