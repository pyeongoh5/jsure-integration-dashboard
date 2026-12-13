import { InfluencerApplicationsService } from "./influencer-applications.service";

/**
 * 투고 제출의 추가 항목(동영상 · META 광고코드)은 캠페인 토글이 켜진 경우에만 받는다.
 * 화면은 토글을 보고 입력란을 숨기지만, API 가 직접 호출될 수 있으므로 서버가 최종 판단이다.
 */

const posts = [
  { subType: "INSTAGRAM" as const, url: "https://www.instagram.com/p/1" },
];
const videos = [
  {
    objectKey: "submission-videos/11111111-1111-1111-1111-111111111111.mp4",
    contentType: "video/mp4" as const,
    sizeBytes: 1024,
  },
];

function makeService(options: {
  videoSubmissionEnabled: boolean;
  metaAdCodeEnabled: boolean;
  tx: Record<string, unknown>;
  subTypes?: string[];
}) {
  const row = {
    id: "app-1",
    influencerId: "inf-1",
    status: "SHIPPED",
    receivedAt: new Date("2026-07-05T00:00:00Z"),
    subTypes: options.subTypes ?? ["INSTAGRAM"],
    submissionReviewStatus: "PENDING",
    campaign: {
      category: "SNS",
      publishStartAt: null,
      publishEndAt: null,
      videoSubmissionEnabled: options.videoSubmissionEnabled,
      metaAdCodeEnabled: options.metaAdCodeEnabled,
    },
  };
  // 제출 직후 응답 조립에 쓰이는 전체 행 — 이 테스트의 관심사는 아니라 최소 모양만 채운다.
  const fullRow = {
    ...row,
    campaignId: "camp-1",
    appliedAt: new Date("2026-06-01T00:00:00Z"),
    trackingCarrier: null,
    trackingNumber: null,
    shippedAt: null,
    deliveredAt: null,
    completedAt: null,
    reviewedAt: null,
    options: [],
    productOptions: [],
    submissionReviewedAt: null,
    submissionRejections: [],
    orderNumber: null,
    orderSubmittedAt: null,
    reviewSubmittedAt: null,
    metaAdCode: null,
    posts: [],
    crossPosts: [],
    attachments: [],
    settlement: null,
    campaign: {
      ...row.campaign,
      id: "camp-1",
      title: "SNS",
      thumbnailUrl: null,
      rewardType: "UNIFIED",
      rewardJpy: 1000,
      postingPeriodDays: 14,
      insightPeriodDays: 7,
      orderPeriodDays: null,
      surveyId: null,
      recruits: [],
    },
  };
  const prisma = {
    campaignApplication: {
      findUnique: jest
        .fn()
        // assertOwnedWithCampaign
        .mockResolvedValueOnce(row)
        // 제출 후 getForInfluencer 재조회
        .mockResolvedValue(fullRow),
      findUniqueOrThrow: jest.fn(async () => fullRow),
    },
    $transaction: async (fn: (t: unknown) => Promise<unknown>) =>
      fn(options.tx),
  };
  const uploads = {
    verifyAttachmentUploads: jest.fn(async () => undefined),
    resolveCampaignThumbnailUrl: jest.fn(async (raw: string | null) => raw),
    toAttachmentResponses: jest.fn(async () => []),
  };
  const service = new InfluencerApplicationsService(
    prisma as never,
    uploads as never,
    {} as never,
    { dispatch: jest.fn() } as never,
    { record: jest.fn(), recordMany: jest.fn() } as never,
  );
  return { service, uploads };
}

function makeTx() {
  return {
    submittedPost: { upsert: jest.fn(async () => ({})) },
    crossPost: {
      deleteMany: jest.fn(async () => ({ count: 0 })),
      createMany: jest.fn(async () => ({ count: 0 })),
    },
    attachment: {
      deleteMany: jest.fn(async () => ({ count: 0 })),
      createMany: jest.fn(async () => ({ count: 0 })),
    },
    campaignApplication: { update: jest.fn(async () => ({})) },
  };
}

describe("submitSubmission 추가 제출 항목", () => {
  it("동영상 토글이 꺼진 캠페인에 동영상을 보내면 거부한다", async () => {
    const tx = makeTx();
    const { service } = makeService({
      videoSubmissionEnabled: false,
      metaAdCodeEnabled: false,
      tx,
    });
    await expect(
      service.submitSubmission("inf-1", "app-1", posts, [], videos, undefined),
    ).rejects.toThrow(/VIDEO_SUBMISSION_DISABLED|동영상 파일을 받지 않습니다/);
    expect(tx.attachment.createMany).not.toHaveBeenCalled();
  });

  it("META 코드 토글이 꺼진 캠페인에 코드를 보내면 거부한다", async () => {
    const tx = makeTx();
    const { service } = makeService({
      videoSubmissionEnabled: false,
      metaAdCodeEnabled: false,
      tx,
    });
    await expect(
      service.submitSubmission("inf-1", "app-1", posts, [], [], "ABC123"),
    ).rejects.toThrow(/META_AD_CODE_DISABLED|META 광고코드를 받지 않습니다/);
  });

  it("토글이 켜지면 동영상을 교체 저장하고 코드를 공백 제거해 남긴다", async () => {
    const tx = makeTx();
    const { service, uploads } = makeService({
      videoSubmissionEnabled: true,
      metaAdCodeEnabled: true,
      tx,
    });
    await service.submitSubmission(
      "inf-1",
      "app-1",
      posts,
      [],
      videos,
      "  ABC123  ",
    );
    expect(uploads.verifyAttachmentUploads).toHaveBeenCalledWith(
      videos,
      "submission-videos/",
      expect.any(Number),
    );
    // 제출할 때마다 통째 교체 — 먼저 지우고 다시 넣는다.
    expect(tx.attachment.deleteMany).toHaveBeenCalledWith({
      where: { applicationId: "app-1", kind: "POST_VIDEO" },
    });
    expect(tx.attachment.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            kind: "POST_VIDEO",
            applicationId: "app-1",
            objectKey: videos[0]!.objectKey,
          }),
        ],
      }),
    );
    expect(tx.campaignApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ metaAdCode: "ABC123" }),
      }),
    );
  });

  it("Instagram 으로 참여하지 않았으면 META 코드를 거부한다", async () => {
    const tx = makeTx();
    const { service } = makeService({
      videoSubmissionEnabled: false,
      metaAdCodeEnabled: true,
      subTypes: ["TIKTOK"],
      tx,
    });
    await expect(
      service.submitSubmission(
        "inf-1",
        "app-1",
        [{ subType: "TIKTOK" as const, url: "https://www.tiktok.com/@a/video/1" }],
        [],
        [],
        "ABC123",
      ),
    ).rejects.toThrow(/META_AD_CODE_NOT_INSTAGRAM|Instagram 참여자만/);
  });

  it("코드를 비워 제출하면 null 로 지운다", async () => {
    const tx = makeTx();
    const { service } = makeService({
      videoSubmissionEnabled: true,
      metaAdCodeEnabled: true,
      tx,
    });
    await service.submitSubmission("inf-1", "app-1", posts, [], [], "   ");
    expect(tx.campaignApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ metaAdCode: null }),
      }),
    );
  });
});
