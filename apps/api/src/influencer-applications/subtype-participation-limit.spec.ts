import { InfluencerApplicationsService } from "./influencer-applications.service";

const INFLUENCER_ID = "inf-1";
const CAMPAIGN_ID = "camp-sns";

/**
 * 응모 1건당 채널 중복 참여 금지(2026-12 정책). 필수 서브타입이 없는 선택형
 * SNS 캠페인은 정확히 1개, 필수 서브타입이 있는 캠페인은 그 필수와 정확히
 * 일치해야 한다(기존 복수 필수 캠페인 호환 — SUBTYPE_LIMIT_EXCEEDED 가드).
 */
function makeCampaignRow(recruits: { subType: string; isRequired: boolean }[]) {
  return {
    id: CAMPAIGN_ID,
    category: "SNS",
    title: "SNS 캠페인",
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
    recruits: recruits.map((r) => ({
      subType: r.subType,
      minFollowers: 0,
      recruitCount: 10,
      subTypeOptions: r.subType === "INSTAGRAM" ? ["FEED"] : [],
      isRequired: r.isRequired,
      options: [],
    })),
    exclusionsAsExcluding: [],
  };
}

function makeService(recruits: { subType: string; isRequired: boolean }[]) {
  const campaignRow = makeCampaignRow(recruits);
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
    subTypes: recruits.map((r) => r.subType),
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
    campaign: campaignRow,
  }));
  const prisma = {
    influencerWithdrawal: { findFirst: jest.fn(async () => null) },
    campaign: { findFirst: jest.fn(async () => campaignRow) },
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
    influencerSnsAccount: {
      findMany: jest.fn(async () => [
        { snsType: "INSTAGRAM", followerCount: 10_000 },
        { snsType: "TIKTOK", followerCount: 10_000 },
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

const apply = (service: InfluencerApplicationsService, subTypes: string[]) => {
  const options = subTypes.includes("INSTAGRAM")
    ? [{ subType: "INSTAGRAM", option: "FEED" }]
    : [];
  return service.create(
    INFLUENCER_ID,
    CAMPAIGN_ID,
    subTypes as never,
    options as never,
    [],
    [],
  );
};

describe("create — SNS 채널 중복 참여 제한", () => {
  describe("필수 서브타입이 없는 선택형 캠페인", () => {
    const recruits = [
      { subType: "INSTAGRAM", isRequired: false },
      { subType: "TIKTOK", isRequired: false },
    ];

    it("1개 선택이면 통과한다", async () => {
      const { service, create } = makeService(recruits);
      await apply(service, ["INSTAGRAM"]);
      expect(create).toHaveBeenCalled();
    });

    it("2개 이상 선택이면 막는다", async () => {
      const { service, create } = makeService(recruits);
      await expect(apply(service, ["INSTAGRAM", "TIKTOK"])).rejects.toThrow(
        /서브타입은 1개만 선택할 수 있습니다/,
      );
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe("필수 서브타입이 2개인 기존 캠페인(호환)", () => {
    const recruits = [
      { subType: "INSTAGRAM", isRequired: true },
      { subType: "TIKTOK", isRequired: true },
    ];

    it("필수 서브타입 전부를 그대로 보내면 통과한다", async () => {
      const { service, create } = makeService(recruits);
      await apply(service, ["INSTAGRAM", "TIKTOK"]);
      expect(create).toHaveBeenCalled();
    });

    it("필수 외 서브타입을 추가하면 막는다", async () => {
      const { service, create } = makeService([
        ...recruits,
        { subType: "X", isRequired: false },
      ]);
      await expect(
        apply(service, ["INSTAGRAM", "TIKTOK", "X"]),
      ).rejects.toThrow(/필수 서브타입 외에는 추가로 선택할 수 없습니다/);
      expect(create).not.toHaveBeenCalled();
    });
  });
});
