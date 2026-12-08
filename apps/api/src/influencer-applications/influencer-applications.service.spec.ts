import { InfluencerApplicationsService } from "./influencer-applications.service";

type ServiceOverrides = Partial<{
  prisma: unknown;
  uploads: unknown;
  line: unknown;
  dispatcher: unknown;
  audit: unknown;
}>;

function makeService(overrides?: ServiceOverrides) {
  const prisma = overrides?.prisma ?? {};
  const uploads = overrides?.uploads ?? {
    verifyAttachmentUploads: jest.fn(async () => undefined),
    resolveCampaignThumbnailUrl: jest.fn(async (raw: string | null) => raw),
    toAttachmentResponses: jest.fn(async () => []),
  };
  const line = overrides?.line ?? {};
  const dispatcher = overrides?.dispatcher ?? { dispatch: jest.fn() };
  const audit = overrides?.audit ?? {
    record: jest.fn(),
    recordMany: jest.fn(),
  };
  return new InfluencerApplicationsService(
    prisma as never,
    uploads as never,
    line as never,
    dispatcher as never,
    audit as never,
  );
}

function makeApplicationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "app-1",
    campaignId: "camp-1",
    influencerId: "inf-1",
    status: "ORDER_SUBMITTED",
    appliedAt: new Date("2026-06-01T00:00:00Z"),
    trackingCarrier: null,
    trackingNumber: null,
    shippedAt: null,
    deliveredAt: null,
    receivedAt: null,
    completedAt: null,
    rejectReason: null,
    subType: "QOO10",
    options: [],
    orderNumber: "ORDER-1",
    orderSubmittedAt: new Date("2026-07-01T00:00:00Z"),
    reviewSubmittedAt: null,
    posts: [],
    crossPosts: [],
    campaign: {
      id: "camp-1",
      category: "FAKE_PURCHASE",
      title: "テストキャンペーン",
      thumbnailUrl: null,
      rewardJpy: 1000,
      postingPeriodDays: 14,
      recruits: [],
    },
    ...overrides,
  };
}

describe("InfluencerApplicationsService.submitOrder", () => {
  const receipts = [
    {
      objectKey: "attachments/app-1/ORDER_RECEIPT/x.png",
      contentType: "image/png" as const,
      sizeBytes: 100,
    },
  ];

  it("SNS 카테고리 응모는 CATEGORY_MISMATCH", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => ({
          id: "app-1",
          influencerId: "inf-1",
          status: "APPROVED",
          subType: "INSTAGRAM",
          campaign: { category: "SNS" },
        })),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitOrder("inf-1", "app-1", "ORDER-1", 2480, receipts),
    ).rejects.toThrow(/CATEGORY_MISMATCH|가구매 리뷰/);
  });

  it("APPROVED → ORDER_SUBMITTED 성공: attachments 생성, dispatch 호출", async () => {
    const dispatch = jest.fn();
    const createMany = jest.fn(async () => ({ count: 1 }));
    const deleteMany = jest.fn(async () => ({ count: 0 }));
    const update = jest.fn(async () => ({
      id: "app-1",
      status: "ORDER_SUBMITTED",
      orderNumber: "ORDER-1",
    }));
    const refreshedRow = makeApplicationRow({ status: "ORDER_SUBMITTED" });
    const detailRow = makeApplicationRow({ status: "ORDER_SUBMITTED" });
    const findUnique = jest
      .fn()
      // submitOrder: 초기 findUnique (category/status 확인)
      .mockResolvedValueOnce({
        id: "app-1",
        influencerId: "inf-1",
        status: "APPROVED",
        subType: "QOO10",
        campaign: { category: "FAKE_PURCHASE" },
      })
      // getForInfluencer: 재조회
      .mockResolvedValueOnce(detailRow);
    const findUniqueOrThrow = jest.fn(async () => refreshedRow);
    const tx = {
      attachment: { deleteMany, createMany },
      campaignApplication: { update },
    };
    const prisma = {
      campaignApplication: { findUnique, findUniqueOrThrow, update },
      attachment: { deleteMany, createMany },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    };
    const verifyAttachmentUploads = jest.fn(async () => undefined);
    const resolveCampaignThumbnailUrl = jest.fn(
      async (raw: string | null) => raw,
    );
    const svc = makeService({
      prisma,
      uploads: {
        verifyAttachmentUploads,
        resolveCampaignThumbnailUrl,
        toAttachmentResponses: jest.fn(async () => []),
      },
      dispatcher: { dispatch },
    });

    await svc.submitOrder("inf-1", "app-1", "  ORDER-1  ", 2480, receipts);

    expect(verifyAttachmentUploads).toHaveBeenCalledWith(
      receipts,
      "attachments/",
    );
    expect(deleteMany).toHaveBeenCalledWith({
      where: { applicationId: "app-1", kind: "ORDER_RECEIPT" },
    });
    expect(createMany).toHaveBeenCalledTimes(1);
    const createArg = (createMany.mock.calls[0] as unknown[])[0] as {
      data: { kind: string; objectKey: string; postId: null }[];
    };
    expect(createArg.data[0]?.kind).toBe("ORDER_RECEIPT");
    expect(createArg.data[0]?.postId).toBeNull();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "app-1" },
        data: expect.objectContaining({
          status: "ORDER_SUBMITTED",
          orderNumber: "ORDER-1",
          actualPaymentJpy: 2480,
        }),
      }),
    );
    expect(dispatch).toHaveBeenCalledWith(
      "FAKE_PURCHASE_ORDER_SUBMITTED",
      expect.objectContaining({ application: refreshedRow }),
    );
  });

  it("ORDER_SUBMITTED 재제출: 기존 첨부 deleteMany 후 재생성", async () => {
    const deleteMany = jest.fn(async () => ({ count: 2 }));
    const createMany = jest.fn(async () => ({ count: 1 }));
    const update = jest.fn(async () => ({ id: "app-1" }));
    const refreshedRow = makeApplicationRow({ status: "ORDER_SUBMITTED" });
    const detailRow = makeApplicationRow({ status: "ORDER_SUBMITTED" });
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({
        id: "app-1",
        influencerId: "inf-1",
        status: "ORDER_SUBMITTED",
        subType: "QOO10",
        campaign: { category: "FAKE_PURCHASE" },
      })
      .mockResolvedValueOnce(detailRow);
    const findUniqueOrThrow = jest.fn(async () => refreshedRow);
    const tx = {
      attachment: { deleteMany, createMany },
      campaignApplication: { update },
    };
    const prisma = {
      campaignApplication: { findUnique, findUniqueOrThrow, update },
      attachment: { deleteMany, createMany },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    };
    const svc = makeService({
      prisma,
      dispatcher: { dispatch: jest.fn() },
    });

    await svc.submitOrder("inf-1", "app-1", "ORDER-2", 2480, receipts);

    expect(deleteMany).toHaveBeenCalledWith({
      where: { applicationId: "app-1", kind: "ORDER_RECEIPT" },
    });
    expect(createMany).toHaveBeenCalledTimes(1);
  });

  it("REVIEW_SUBMITTED 상태에서는 INVALID_TRANSITION", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => ({
          id: "app-1",
          influencerId: "inf-1",
          status: "REVIEW_SUBMITTED",
          subType: "QOO10",
          campaign: { category: "FAKE_PURCHASE" },
        })),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitOrder("inf-1", "app-1", "ORDER-1", 2480, receipts),
    ).rejects.toThrow(/INVALID_TRANSITION|주문 정보를 제출/);
  });

  it("receipts 배열이 비어있으면 400", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => ({
          id: "app-1",
          influencerId: "inf-1",
          status: "APPROVED",
          subType: "QOO10",
          campaign: { category: "FAKE_PURCHASE" },
        })),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitOrder("inf-1", "app-1", "ORDER-1", 2480, []),
    ).rejects.toThrow(/RECEIPT_REQUIRED|스크린샷/);
  });
});

describe("InfluencerApplicationsService.submitReview", () => {
  // 필수 매수 = Qoo10 2장 + 요구 채널당 1장 (최대 4장) — 성공 케이스는 넉넉히 4장 제출
  const screenshots = ["a", "b", "c", "d"].map((name) => ({
    objectKey: `attachments/app-1/REVIEW_SCREENSHOT/${name}.png`,
    contentType: "image/png" as const,
    sizeBytes: 100,
  }));

  function makeApplicationLookup(overrides: {
    status?: string;
    submissionReviewStatus?: string;
    posts?: { id: string }[];
    recruits?: { subType: string; subTypeOptions: string[] }[];
    category?: string;
    subTypes?: string[];
  } = {}) {
    return {
      id: "app-1",
      influencerId: "inf-1",
      status: overrides.status ?? "ORDER_SUBMITTED",
      submissionReviewStatus: overrides.submissionReviewStatus ?? "PENDING",
      subTypes: overrides.subTypes ?? ["QOO10"],
      campaign: {
        category: overrides.category ?? "FAKE_PURCHASE",
        recruits: overrides.recruits ?? [
          { subType: "QOO10", subTypeOptions: [] },
        ],
      },
      posts: overrides.posts ?? [],
    };
  }

  function makeSubmitPrisma(lookup: unknown, opts: {
    postCreate?: jest.Mock;
    postUpdate?: jest.Mock;
    attachmentCreateMany?: jest.Mock;
    attachmentDeleteMany?: jest.Mock;
    applicationUpdate?: jest.Mock;
    refreshedRow?: unknown;
    detailRow?: unknown;
  } = {}) {
    const postCreate = opts.postCreate ?? jest.fn(async () => ({ id: "post-1" }));
    const postUpdate = opts.postUpdate ?? jest.fn(async () => ({ id: "post-1" }));
    const attachmentCreateMany =
      opts.attachmentCreateMany ?? jest.fn(async () => ({ count: 2 }));
    const attachmentDeleteMany =
      opts.attachmentDeleteMany ?? jest.fn(async () => ({ count: 0 }));
    const applicationUpdate =
      opts.applicationUpdate ?? jest.fn(async () => ({ id: "app-1" }));
    const refreshedRow =
      opts.refreshedRow ?? makeApplicationRow({ status: "REVIEW_SUBMITTED" });
    const detailRow =
      opts.detailRow ?? makeApplicationRow({ status: "REVIEW_SUBMITTED" });
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce(lookup)
      .mockResolvedValueOnce(detailRow);
    const findUniqueOrThrow = jest.fn(async () => refreshedRow);
    const postFindUnique = jest.fn(async () => ({
      id: "post-1",
      reviewStatus: "PENDING",
    }));
    const tx = {
      submittedPost: { create: postCreate, update: postUpdate },
      attachment: {
        deleteMany: attachmentDeleteMany,
        createMany: attachmentCreateMany,
      },
      campaignApplication: { update: applicationUpdate },
    };
    const prisma = {
      campaignApplication: {
        findUnique,
        findUniqueOrThrow,
        update: applicationUpdate,
      },
      submittedPost: { findUnique: postFindUnique },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    };
    return {
      prisma,
      postCreate,
      postUpdate,
      attachmentCreateMany,
      attachmentDeleteMany,
      applicationUpdate,
      refreshedRow,
    };
  }

  it("subTypeOptions=[] + reviewUrls={} 첫 제출 성공", async () => {
    const dispatch = jest.fn();
    const { prisma, postCreate, refreshedRow } = makeSubmitPrisma(
      makeApplicationLookup(),
    );
    const svc = makeService({ prisma, dispatcher: { dispatch } });

    await svc.submitReview("inf-1", "app-1", screenshots, {});

    expect(postCreate).toHaveBeenCalledTimes(1);
    const createArg = (postCreate.mock.calls[0] as unknown[])[0] as {
      data: {
        applicationId: string;
        subType: string;
        url: null;
        reviewStatus: string;
        submissionData: { reviewUrls: Record<string, string> };
      };
    };
    expect(createArg.data.url).toBeNull();
    expect(createArg.data.subType).toBe("QOO10");
    expect(createArg.data.submissionData.reviewUrls).toEqual({});
    expect(dispatch).toHaveBeenCalledWith(
      "FAKE_PURCHASE_REVIEW_SUBMITTED",
      expect.objectContaining({ application: refreshedRow }),
    );
  });

  it("subTypeOptions=['LIPS'] + reviewUrls={LIPS} 성공", async () => {
    const { prisma, postCreate } = makeSubmitPrisma(
      makeApplicationLookup({
        recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS"] }],
      }),
    );
    const svc = makeService({ prisma });

    await svc.submitReview("inf-1", "app-1", screenshots, {
      LIPS: "https://lips.example.com/r/1",
    });

    const createArg = (postCreate.mock.calls[0] as unknown[])[0] as {
      data: { submissionData: { reviewUrls: Record<string, string> } };
    };
    expect(createArg.data.submissionData.reviewUrls).toEqual({
      LIPS: "https://lips.example.com/r/1",
    });
  });

  it("subTypeOptions=['LIPS'] + reviewUrls={} → REVIEW_URL_REQUIRED", async () => {
    const { prisma } = makeSubmitPrisma(
      makeApplicationLookup({
        recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS"] }],
      }),
    );
    const svc = makeService({ prisma });

    await expect(
      svc.submitReview("inf-1", "app-1", screenshots, {}),
    ).rejects.toThrow(/REVIEW_URL_REQUIRED|리뷰 URL/);
  });

  it("subTypeOptions=['LIPS'] + reviewUrls={ATCOSME} → REVIEW_URL_NOT_REQUESTED", async () => {
    const { prisma } = makeSubmitPrisma(
      makeApplicationLookup({
        recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS"] }],
      }),
    );
    const svc = makeService({ prisma });

    await expect(
      svc.submitReview("inf-1", "app-1", screenshots, {
        ATCOSME: "https://cosme.example.com/r/1",
      }),
    ).rejects.toThrow(/REVIEW_URL_NOT_REQUESTED|요구하지 않는/);
  });

  it("subTypeOptions=['LIPS','ATCOSME'] + reviewUrls 양쪽 성공", async () => {
    const { prisma, postCreate } = makeSubmitPrisma(
      makeApplicationLookup({
        recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS", "ATCOSME"] }],
      }),
    );
    const svc = makeService({ prisma });

    await svc.submitReview("inf-1", "app-1", screenshots, {
      LIPS: "https://lips.example.com/r/1",
      ATCOSME: "https://cosme.example.com/r/1",
    });

    const createArg = (postCreate.mock.calls[0] as unknown[])[0] as {
      data: { submissionData: { reviewUrls: Record<string, string> } };
    };
    expect(createArg.data.submissionData.reviewUrls).toEqual({
      LIPS: "https://lips.example.com/r/1",
      ATCOSME: "https://cosme.example.com/r/1",
    });
  });

  it("REJECTED 재제출: submissionData 갱신 + attachment 재생성", async () => {
    const {
      prisma,
      postCreate,
      postUpdate,
      attachmentDeleteMany,
      attachmentCreateMany,
    } = makeSubmitPrisma(
      makeApplicationLookup({
        status: "REVIEW_SUBMITTED",
        submissionReviewStatus: "REJECTED",
        posts: [{ id: "post-1" }],
        recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS"] }],
      }),
      { attachmentDeleteMany: jest.fn(async () => ({ count: 2 })) },
    );
    const svc = makeService({ prisma });

    await svc.submitReview("inf-1", "app-1", screenshots, {
      LIPS: "https://lips.example.com/r/2",
    });

    expect(postCreate).not.toHaveBeenCalled();
    expect(postUpdate).toHaveBeenCalledTimes(1);
    const updateArg = (postUpdate.mock.calls[0] as unknown[])[0] as {
      where: { id: string };
      data: {
        url: null;
        submissionData: { reviewUrls: Record<string, string> };
      };
    };
    expect(updateArg.where).toEqual({ id: "post-1" });
    expect(updateArg.data.url).toBeNull();
    expect(updateArg.data.submissionData.reviewUrls).toEqual({
      LIPS: "https://lips.example.com/r/2",
    });
    expect(attachmentDeleteMany).toHaveBeenCalledWith({
      where: { postId: "post-1", kind: "REVIEW_SCREENSHOT" },
    });
    expect(attachmentCreateMany).toHaveBeenCalledTimes(1);
  });

  it("REVIEW_SUBMITTED + 검토 PENDING 재제출 시도는 INVALID_TRANSITION", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () =>
          makeApplicationLookup({
            status: "REVIEW_SUBMITTED",
            submissionReviewStatus: "PENDING",
            posts: [{ id: "post-1" }],
          }),
        ),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitReview("inf-1", "app-1", screenshots, {}),
    ).rejects.toThrow(/INVALID_TRANSITION|리뷰를 제출/);
  });

  it("SNS 카테고리는 CATEGORY_MISMATCH", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () =>
          makeApplicationLookup({
            category: "SNS",
            subTypes: ["INSTAGRAM"],
            recruits: [{ subType: "INSTAGRAM", subTypeOptions: [] }],
          }),
        ),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitReview("inf-1", "app-1", screenshots, {}),
    ).rejects.toThrow(/CATEGORY_MISMATCH|가구매 리뷰/);
  });

  it("screenshots 2장 미만은 REVIEW_SCREENSHOTS_REQUIRED", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => makeApplicationLookup()),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitReview("inf-1", "app-1", [screenshots[0]!], {}),
    ).rejects.toThrow(/REVIEW_SCREENSHOTS_REQUIRED|스크린샷/);
  });

  it("LIPS 채널 포함 캠페인은 스크린샷 3장 미만이면 REVIEW_SCREENSHOTS_REQUIRED", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () =>
          makeApplicationLookup({
            recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS"] }],
          }),
        ),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitReview("inf-1", "app-1", screenshots.slice(0, 2), {
        LIPS: "https://lips.example.com/review/1",
      }),
    ).rejects.toThrow(/3장 이상/);
  });
});

describe("InfluencerApplicationsService.submitSubmission 추가 공유", () => {
  const posts = [
    { subType: "INSTAGRAM" as const, url: "https://www.instagram.com/p/1" },
  ];

  function makeSnsPrisma(
    crossPostSpies: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    },
    subTypes: string[] = ["INSTAGRAM"],
  ) {
    const snsRow = makeApplicationRow({
      status: "SHIPPED",
      subTypes,
      receivedAt: new Date("2026-07-05T00:00:00Z"),
      campaign: {
        id: "camp-1",
        category: "SNS",
        title: "SNSキャンペーン",
        thumbnailUrl: null,
        rewardType: "UNIFIED",
        rewardJpy: 1000,
        postingPeriodDays: 14,
        orderPeriodDays: null,
        recruits: [],
      },
      crossPosts: [],
      submissionReviewStatus: "PENDING",
      submissionRejections: [],
      settlement: null,
    });
    const tx = {
      submittedPost: { upsert: jest.fn(async () => ({})) },
      crossPost: crossPostSpies,
      campaignApplication: { update: jest.fn(async () => ({})) },
    };
    return {
      campaignApplication: {
        findUnique: jest
          .fn()
          // assertOwnedWithCampaign
          .mockResolvedValueOnce({
            id: "app-1",
            influencerId: "inf-1",
            status: "SHIPPED",
            receivedAt: new Date("2026-07-05T00:00:00Z"),
            subTypes,
            submissionReviewStatus: "PENDING",
            campaign: { category: "SNS" },
          })
          // getForInfluencer 재조회
          .mockResolvedValueOnce(snsRow),
        findUniqueOrThrow: jest.fn(async () => snsRow),
      },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    };
  }

  it("제출한 내용으로 통째 교체 — 기존 행을 지우고 새로 만든다", async () => {
    const deleteMany = jest.fn(async () => ({ count: 2 }));
    const createMany = jest.fn(async () => ({ count: 1 }));
    const svc = makeService({ prisma: makeSnsPrisma({ deleteMany, createMany }) });

    await svc.submitSubmission("inf-1", "app-1", posts, [
      { platform: "LIPS", url: "https://lipscosme.com/posts/1" },
    ]);

    expect(deleteMany).toHaveBeenCalledWith({
      where: { applicationId: "app-1" },
    });
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          applicationId: "app-1",
          platform: "LIPS",
          platformName: null,
          url: "https://lipscosme.com/posts/1",
        }),
      ],
    });
  });

  it("빈 배열이면 기존 행만 지우고 createMany 는 부르지 않는다", async () => {
    const deleteMany = jest.fn(async () => ({ count: 1 }));
    const createMany = jest.fn(async () => ({ count: 0 }));
    const svc = makeService({ prisma: makeSnsPrisma({ deleteMany, createMany }) });

    await svc.submitSubmission("inf-1", "app-1", posts, []);

    expect(deleteMany).toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });

  it("참여 서브타입과 겹치는 플랫폼은 CROSS_POST_DUPLICATE", async () => {
    const deleteMany = jest.fn(async () => ({ count: 0 }));
    const createMany = jest.fn(async () => ({ count: 0 }));
    const svc = makeService({
      prisma: makeSnsPrisma({ deleteMany, createMany }, ["INSTAGRAM", "X"]),
    });

    await expect(
      svc.submitSubmission(
        "inf-1",
        "app-1",
        [...posts, { subType: "X" as const, url: "https://x.com/user/status/1" }],
        [{ platform: "X", url: "https://x.com/user/status/2" }],
      ),
    ).rejects.toThrow(/CROSS_POST_DUPLICATE|이미 참여 중인/);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});

describe("게시 기간 시작 전 제출 차단", () => {
  const FUTURE_START = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const FUTURE_END = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const PAST_START = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  const PAST_END = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);

  const snsPosts = [{ subType: "INSTAGRAM" as const, url: "https://x.test/p/1" }];

  function snsPrisma(
    publishStartAt: Date | null,
    publishEndAt: Date | null,
    subTypes: string[] = ["INSTAGRAM"],
  ) {
    return {
      campaignApplication: {
        findUnique: jest.fn(async () => ({
          id: "app-1",
          influencerId: "inf-1",
          status: "DELIVERED",
          subTypes,
          receivedAt: new Date("2026-08-20T00:00:00Z"),
          submissionReviewStatus: "PENDING",
          campaign: { category: "SNS", publishStartAt, publishEndAt },
        })),
      },
    };
  }

  it("SNS: 게시 시작 전이면 PUBLISH_NOT_STARTED", async () => {
    const svc = makeService({ prisma: snsPrisma(FUTURE_START, FUTURE_END) });
    await expect(
      svc.submitSubmission("inf-1", "app-1", snsPosts, []),
    ).rejects.toThrow(/PUBLISH_NOT_STARTED|게시 기간 시작 전/);
  });

  it("SNS: 게시 기간 미설정이면 차단하지 않는다", async () => {
    // subTypes 를 제출 posts 와 어긋나게 두어, 가드를 통과해야만 도달하는
    // 뒤쪽 검사(SNS_NOT_SELECTED)에 걸리는지로 "가드 통과"를 증명한다.
    const svc = makeService({
      prisma: snsPrisma(null, null, ["INSTAGRAM", "X"]),
    });
    await expect(
      svc.submitSubmission("inf-1", "app-1", snsPosts, []),
    ).rejects.toMatchObject({ response: { code: "SNS_NOT_SELECTED" } });
  });

  it("SNS: 게시 종료 후에도 차단하지 않는다", async () => {
    const svc = makeService({
      prisma: snsPrisma(PAST_START, PAST_END, ["INSTAGRAM", "X"]),
    });
    await expect(
      svc.submitSubmission("inf-1", "app-1", snsPosts, []),
    ).rejects.toMatchObject({ response: { code: "SNS_NOT_SELECTED" } });
  });

  it("가구매 리뷰: 게시 시작 전이면 PUBLISH_NOT_STARTED", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => ({
          id: "app-1",
          influencerId: "inf-1",
          status: "ORDER_SUBMITTED",
          submissionReviewStatus: "PENDING",
          orderSubmittedAt: new Date("2026-08-20T00:00:00Z"),
          posts: [],
          campaign: {
            category: "FAKE_PURCHASE",
            publishStartAt: FUTURE_START,
            publishEndAt: FUTURE_END,
            recruits: [{ subType: "QOO10", subTypeOptions: ["LIPS"] }],
          },
        })),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitReview("inf-1", "app-1", [], { LIPS: "https://lips.test/1" }),
    ).rejects.toThrow(/PUBLISH_NOT_STARTED|게시 기간 시작 전/);
  });

  it("단순 리뷰: 게시 시작 전이면 PUBLISH_NOT_STARTED", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => ({
          id: "app-1",
          influencerId: "inf-1",
          status: "DELIVERED",
          receivedAt: new Date("2026-08-20T00:00:00Z"),
          submissionReviewStatus: "PENDING",
          posts: [],
          campaign: {
            category: "SIMPLE_REVIEW",
            publishStartAt: FUTURE_START,
            publishEndAt: FUTURE_END,
          },
        })),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitSimpleReview(
        "inf-1",
        "app-1",
        [{ subType: "LIPS", urls: ["https://lips.test/1"] }],
        [],
      ),
    ).rejects.toThrow(/PUBLISH_NOT_STARTED|게시 기간 시작 전/);
  });

  describe("단순 리뷰: 복수 URL 제출", () => {
    const screenshots = [
      {
        objectKey: "attachments/app-1/REVIEW_SCREENSHOT/a.png",
        contentType: "image/png" as const,
        sizeBytes: 100,
      },
    ];

    function makeSimpleReviewPrisma(subTypes: string[] = ["LIPS"]) {
      const upsert = jest.fn(async () => ({ id: "post-1" }));
      const detailRow = makeApplicationRow({ status: "REVIEW_SUBMITTED" });
      const findUnique = jest
        .fn()
        .mockResolvedValueOnce({
          id: "app-1",
          influencerId: "inf-1",
          status: "DELIVERED",
          subTypes,
          receivedAt: new Date("2026-08-20T00:00:00Z"),
          submissionReviewStatus: "PENDING",
          posts: [],
          campaign: {
            category: "SIMPLE_REVIEW",
            publishStartAt: PAST_START,
            publishEndAt: PAST_END,
          },
        })
        .mockResolvedValueOnce(detailRow);
      const prisma = {
        campaignApplication: {
          findUnique,
          findUniqueOrThrow: jest.fn(async () => detailRow),
          update: jest.fn(async () => ({ id: "app-1" })),
        },
        $transaction: async (fn: (t: unknown) => Promise<unknown>) =>
          fn({
            submittedPost: { upsert },
            attachment: {
              deleteMany: jest.fn(async () => ({ count: 0 })),
              createMany: jest.fn(async () => ({ count: 1 })),
            },
            campaignApplication: { update: jest.fn(async () => ({ id: "app-1" })) },
          }),
      };
      return { prisma, upsert };
    }

    it("URL 2개 제출 → 첫 URL 은 url, 나머지는 extraUrls 로 분해 저장", async () => {
      const { prisma, upsert } = makeSimpleReviewPrisma();
      const svc = makeService({ prisma });

      await svc.submitSimpleReview(
        "inf-1",
        "app-1",
        [
          {
            subType: "LIPS",
            urls: ["https://lips.test/a", "https://lips.test/b"],
          },
        ],
        screenshots,
      );

      expect(upsert).toHaveBeenCalledTimes(1);
      const arg = (upsert.mock.calls[0] as unknown[])[0] as {
        create: { url: string; extraUrls: string[] };
        update: { url: string; extraUrls: string[] };
      };
      expect(arg.create.url).toBe("https://lips.test/a");
      expect(arg.create.extraUrls).toEqual(["https://lips.test/b"]);
      expect(arg.update.url).toBe("https://lips.test/a");
      expect(arg.update.extraUrls).toEqual(["https://lips.test/b"]);
    });

    it("URL 1개만 제출하면 extraUrls 는 빈 배열", async () => {
      const { prisma, upsert } = makeSimpleReviewPrisma();
      const svc = makeService({ prisma });

      await svc.submitSimpleReview(
        "inf-1",
        "app-1",
        [{ subType: "LIPS", urls: ["https://lips.test/a"] }],
        screenshots,
      );

      const arg = (upsert.mock.calls[0] as unknown[])[0] as {
        create: { extraUrls: string[] };
      };
      expect(arg.create.extraUrls).toEqual([]);
    });

    it("같은 URL 을 중복 제출하면 REVIEW_URL_DUPLICATE", async () => {
      const { prisma } = makeSimpleReviewPrisma();
      const svc = makeService({ prisma });

      await expect(
        svc.submitSimpleReview(
          "inf-1",
          "app-1",
          [
            {
              subType: "LIPS",
              urls: ["https://lips.test/a", "https://lips.test/a"],
            },
          ],
          screenshots,
        ),
      ).rejects.toMatchObject({ response: { code: "REVIEW_URL_DUPLICATE" } });
    });

    it("참여 채널을 빠뜨리면 REVIEW_URL_REQUIRED", async () => {
      const { prisma } = makeSimpleReviewPrisma(["LIPS", "ATCOSME"]);
      const svc = makeService({ prisma });

      await expect(
        svc.submitSimpleReview(
          "inf-1",
          "app-1",
          [{ subType: "LIPS", urls: ["https://lips.test/a"] }],
          screenshots,
        ),
      ).rejects.toMatchObject({ response: { code: "REVIEW_URL_REQUIRED" } });
    });
  });
});

describe("InfluencerApplicationsService.submitSurvey", () => {
  const ANSWERS = { q1: "とても良い" };
  const SURVEY = {
    id: "survey-1",
    title: "満足度調査",
    description: null,
    questions: [
      { id: "q1", type: "TEXT", title: "ご感想", required: true, multiline: true },
    ],
  };

  /** 수령 확인 + 캠페인 설정을 담은 assertOwnedWithCampaign 반환값. */
  function ownedRow(overrides: Record<string, unknown> = {}) {
    return {
      id: "app-1",
      influencerId: "inf-1",
      status: "DELIVERED",
      receivedAt: new Date("2026-06-01T00:00:00Z"),
      campaign: {
        category: "SURVEY",
        publishStartAt: null,
        publishEndAt: null,
        postingPeriodDays: 14,
        surveyId: "survey-1",
      },
      ...overrides,
    };
  }

  it("수령 확인 전이면 INVALID_TRANSITION", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () => ownedRow({ receivedAt: null })),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitSurvey("inf-1", "app-1", ANSWERS),
    ).rejects.toMatchObject({ response: { code: "INVALID_TRANSITION" } });
  });

  it("작성 기한이 지나면 SURVEY_DEADLINE_PASSED", async () => {
    const prisma = {
      campaignApplication: {
        findUnique: jest.fn(async () =>
          // 수령 확인이 아주 옛날이면 수령 + 14일 기한이 이미 지났다.
          ownedRow({ receivedAt: new Date("2020-01-01T00:00:00Z") }),
        ),
      },
    };
    const svc = makeService({ prisma });
    await expect(
      svc.submitSurvey("inf-1", "app-1", ANSWERS),
    ).rejects.toMatchObject({ response: { code: "SURVEY_DEADLINE_PASSED" } });
  });

  it("정상 제출: 응답 저장 + COMPLETED 전환 + SURVEY_SUBMITTED 발송", async () => {
    const dispatch = jest.fn();
    const upsert = jest.fn(async () => ({ id: "resp-1" }));
    const update = jest.fn(async () => ({ id: "app-1" }));
    const findUnique = jest
      .fn()
      // assertOwnedWithCampaign — 기한이 남아 있도록 수령 확인을 오늘로 둔다.
      .mockResolvedValueOnce(ownedRow({ receivedAt: new Date() }))
      // ensureSettlementForApplication — 정산 경로는 이 스펙의 관심사가 아니다.
      .mockResolvedValueOnce(null)
      // getForInfluencer 재조회
      .mockResolvedValueOnce(
        makeApplicationRow({
          status: "COMPLETED",
          campaign: {
            id: "camp-1",
            category: "SURVEY",
            title: "アンケート",
            thumbnailUrl: null,
            rewardJpy: 1000,
            postingPeriodDays: 14,
            insightPeriodDays: 7,
            orderPeriodDays: null,
            publishStartAt: null,
            publishEndAt: null,
            surveyId: null,
            recruits: [],
          },
          submissionRejections: [],
        }),
      );
    const prisma = {
      campaignApplication: {
        findUnique,
        findUniqueOrThrow: jest.fn(async () => makeApplicationRow()),
        update,
      },
      builderSurvey: { findUnique: jest.fn(async () => SURVEY) },
      builderSurveyResponse: { upsert },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) =>
        fn({
          builderSurveyResponse: { upsert },
          campaignApplication: { update },
        }),
    };
    const svc = makeService({ prisma, dispatcher: { dispatch } });

    await svc.submitSurvey("inf-1", "app-1", ANSWERS);

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "app-1" },
        data: expect.objectContaining({
          status: "COMPLETED",
          submissionReviewStatus: "APPROVED",
        }),
      }),
    );
    expect(dispatch).toHaveBeenCalledWith(
      "SURVEY_SUBMITTED",
      expect.anything(),
    );
  });
});

describe("InfluencerApplicationsService.getForInfluencer", () => {
  it("취소된 응모도 돌려준다 — 목록에 보이는 카드를 눌렀을 때 404 가 나면 안 된다", async () => {
    const svc = makeService({
      prisma: {
        campaignApplication: {
          findUnique: jest.fn(async () =>
            makeApplicationRow({ status: "CANCELLED" }),
          ),
        },
      },
    });

    const result = await svc.getForInfluencer("inf-1", "app-1");

    expect(result.displayStage).toBe("CANCELLED");
  });

  it("남의 응모는 403", async () => {
    const svc = makeService({
      prisma: {
        campaignApplication: {
          findUnique: jest.fn(async () => makeApplicationRow()),
        },
      },
    });

    await expect(svc.getForInfluencer("other-inf", "app-1")).rejects.toThrow(
      /Forbidden/i,
    );
  });
});
