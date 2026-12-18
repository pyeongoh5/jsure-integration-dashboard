import {
  EMPTY_INFLUENCER_FILTER,
  INFLUENCER_EXPORT_MAX_ROWS,
  InfluencerFilterSchema,
  influencerFilterToParams,
  parseInfluencerFilterParams,
  type InfluencerFilter,
} from "@jsure/shared";
import { InfluencersService } from "./influencers.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";
import type { LineDispatcherService } from "../line-templates/line-dispatcher.service";

describe("influencer 필터 직렬화", () => {
  const cases: InfluencerFilter[] = [
    EMPTY_INFLUENCER_FILTER,
    InfluencerFilterSchema.parse({ snsTypes: ["INSTAGRAM"] }),
    InfluencerFilterSchema.parse({ snsTypes: ["INSTAGRAM", "TIKTOK", "X"] }),
    InfluencerFilterSchema.parse({ query: "みか" }),
    InfluencerFilterSchema.parse({ snsTypes: ["X"], query: "handle" }),
    InfluencerFilterSchema.parse({ tagIds: ["tag_kr", "tag_quality"] }),
  ];

  it.each(cases)("왕복해도 같은 필터가 된다: %j", (filter) => {
    expect(parseInfluencerFilterParams(influencerFilterToParams(filter))).toEqual(
      filter,
    );
  });

  it("빈 값은 파라미터에서 생략한다", () => {
    expect(influencerFilterToParams(EMPTY_INFLUENCER_FILTER)).toEqual({});
  });

  it("검색어 앞뒤 공백은 제거한다", () => {
    const filter = InfluencerFilterSchema.parse({ query: "  mika  " });
    expect(influencerFilterToParams(filter)).toEqual({ q: "mika" });
  });

  it("알 수 없는 SNS 값은 조용히 버린다", () => {
    expect(parseInfluencerFilterParams({ sns: "INSTAGRAM,LIPS,없음" })).toEqual(
      InfluencerFilterSchema.parse({ snsTypes: ["INSTAGRAM"] }),
    );
  });

  it("파라미터가 없으면 빈 필터가 된다", () => {
    expect(parseInfluencerFilterParams({})).toEqual(EMPTY_INFLUENCER_FILTER);
  });
});

type InfluencerRow = ReturnType<typeof makeRow>;

function makeRow(id: string) {
  return {
    id,
    email: `${id}@example.com`,
    name: id,
    nameKana: null,
    phone: "09000000000",
    status: "ACTIVE" as const,
    memo: null,
    flaggedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    addressCountry: "JP" as const,
    postalCode: "1000001",
    prefecture: "東京都",
    city: "千代田区",
    addressLine1: "1-1",
    addressLine2: "",
    snsAccounts: [{ snsType: "INSTAGRAM", handle: id, followerCount: 100 }],
    tagAssignments: [],
    withdrawals: [],
  };
}

function makeService(rows: InfluencerRow[], total = rows.length) {
  const findMany = jest.fn().mockImplementation(({ take }: { take: number }) =>
    Promise.resolve(rows.slice(0, take)),
  );
  const count = jest.fn().mockResolvedValue(total);
  const prisma = {
    influencer: { findMany, count },
    campaignApplication: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
  const service = new InfluencersService(
    prisma,
    {} as AuditService,
    {} as LineDispatcherService,
  );
  return { service, findMany, count, prisma };
}

describe("InfluencersService.listForAdminPage", () => {
  it("SNS 미선택·검색어 없음이면 조건 없이 조회한다", async () => {
    const { service, findMany, count } = makeService([]);
    await service.listForAdminPage(EMPTY_INFLUENCER_FILTER, null, null, 30);
    expect(findMany.mock.calls[0]?.[0].where).toEqual({});
    // total 은 목록과 같은 조건으로 센다.
    expect(count.mock.calls[0]?.[0].where).toEqual({});
  });

  it("선택한 SNS 중 하나라도 보유하면 포함하는 조건을 만든다", async () => {
    const { service, findMany, count } = makeService([]);
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({ snsTypes: ["INSTAGRAM", "X"] }),
      null,
      null,
      30,
    );
    const where = findMany.mock.calls[0]?.[0].where;
    expect(where).toEqual({
      AND: [{ snsAccounts: { some: { snsType: { in: ["INSTAGRAM", "X"] } } } }],
    });
    expect(count.mock.calls[0]?.[0].where).toEqual(where);
  });

  it("태그를 여러 개 고르면 전부 보유한 인플루언서만 남긴다", async () => {
    const { service, findMany, count } = makeService([]);
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({ tagIds: ["tag_kr", "tag_quality"] }),
      null,
      null,
      30,
    );
    const where = findMany.mock.calls[0]?.[0].where;
    expect(where).toEqual({
      AND: [
        { tagAssignments: { some: { tagId: "tag_kr" } } },
        { tagAssignments: { some: { tagId: "tag_quality" } } },
      ],
    });
    // 상단 총 건수도 같은 조건으로 센다 — CSV 와 어긋나지 않도록.
    expect(count.mock.calls[0]?.[0].where).toEqual(where);
  });

  it("거주지 필터는 우편번호 등록 여부까지 함께 본다", async () => {
    // addressCountry 기본값이 JP 라서 국가만 비교하면 주소 미등록 회원이 일본에 섞인다.
    const { service, findMany } = makeService([]);
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({ residence: "JP" }),
      null,
      null,
      30,
    );
    expect(findMany.mock.calls[0]?.[0].where).toEqual({
      AND: [{ addressCountry: "JP", postalCode: { not: "" } }],
    });

    const unregistered = makeService([]);
    await unregistered.service.listForAdminPage(
      InfluencerFilterSchema.parse({ residence: "NONE" }),
      null,
      null,
      30,
    );
    expect(unregistered.findMany.mock.calls[0]?.[0].where).toEqual({
      AND: [{ postalCode: "" }],
    });
  });

  it("성별 UNSET 은 값이 없는 회원만 남긴다", async () => {
    // 미설정 회원을 추려 보완을 요청하는 용도라, 'UNSET' 비교가 아니라 null 판정이어야 한다.
    const { service, findMany } = makeService([]);
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({ gender: "UNSET" }),
      null,
      null,
      30,
    );
    expect(findMany.mock.calls[0]?.[0].where).toEqual({
      AND: [{ gender: null }],
    });

    const female = makeService([]);
    await female.service.listForAdminPage(
      InfluencerFilterSchema.parse({ gender: "FEMALE" }),
      null,
      null,
      30,
    );
    expect(female.findMany.mock.calls[0]?.[0].where).toEqual({
      AND: [{ gender: "FEMALE" }],
    });
  });

  it("검색어는 이름·이메일·핸들을 대소문자 구분 없이 훑는다", async () => {
    const { service, findMany } = makeService([]);
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({ query: " Mika " }),
      null,
      null,
      30,
    );
    expect(findMany.mock.calls[0]?.[0].where).toEqual({
      AND: [
        {
          OR: [
            { name: { contains: "Mika", mode: "insensitive" } },
            { email: { contains: "Mika", mode: "insensitive" } },
            {
              snsAccounts: {
                some: { handle: { contains: "Mika", mode: "insensitive" } },
              },
            },
          ],
        },
      ],
    });
  });

  it("다음 페이지가 있으면 마지막 행 id 를 커서로 돌려준다", async () => {
    const rows = ["a", "b", "c"].map(makeRow);
    const { service, findMany } = makeService(rows, 3);
    const page = await service.listForAdminPage(EMPTY_INFLUENCER_FILTER, null, null, 2);
    // 다음 페이지 존재 판정을 위해 limit + 1 건을 받는다.
    expect(findMany.mock.calls[0]?.[0].take).toBe(3);
    expect(page.influencers.map((row) => row.id)).toEqual(["a", "b"]);
    expect(page.nextCursor).toBe("b");
    expect(page.total).toBe(3);
  });

  it("마지막 페이지면 커서가 null 이다", async () => {
    const rows = ["a", "b"].map(makeRow);
    const { service } = makeService(rows, 2);
    const page = await service.listForAdminPage(EMPTY_INFLUENCER_FILTER, null, null, 2);
    expect(page.influencers).toHaveLength(2);
    expect(page.nextCursor).toBeNull();
  });

  it("커서를 받으면 그 행 다음부터 읽는다", async () => {
    const { service, findMany } = makeService([]);
    await service.listForAdminPage(EMPTY_INFLUENCER_FILTER, null, "b", 2);
    const args = findMany.mock.calls[0]?.[0];
    expect(args.cursor).toEqual({ id: "b" });
    expect(args.skip).toBe(1);
  });

  it("total 은 커서·limit 과 무관하게 필터 전체 인원수다", async () => {
    const rows = ["a", "b", "c"].map(makeRow);
    const { service, count } = makeService(rows, 1250);
    const page = await service.listForAdminPage(
      InfluencerFilterSchema.parse({ snsTypes: ["INSTAGRAM"] }),
      null,
      "a",
      2,
    );
    expect(page.total).toBe(1250);
    expect(count.mock.calls[0]?.[0]).not.toHaveProperty("cursor");
    expect(count.mock.calls[0]?.[0]).not.toHaveProperty("take");
  });

  it("크로스포스트 집계는 이 페이지의 인플루언서로만 좁힌다", async () => {
    const rows = ["a", "b"].map(makeRow);
    const { service, prisma } = makeService(rows, 2);
    await service.listForAdminPage(EMPTY_INFLUENCER_FILTER, null, null, 2);
    const crossPostFindMany = (
      prisma as unknown as {
        campaignApplication: { findMany: jest.Mock };
      }
    ).campaignApplication.findMany;
    expect(crossPostFindMany.mock.calls[0]?.[0].where.influencerId).toEqual({
      in: ["a", "b"],
    });
  });
});

describe("InfluencersService.exportForAdmin", () => {
  it("목록과 같은 조건을 쓰고 커서는 쓰지 않는다", async () => {
    const { service, findMany } = makeService([]);
    await service.exportForAdmin(
      InfluencerFilterSchema.parse({ snsTypes: ["TIKTOK"] }),
    );
    const args = findMany.mock.calls[0]?.[0];
    expect(args.where).toEqual({
      AND: [{ snsAccounts: { some: { snsType: { in: ["TIKTOK"] } } } }],
    });
    expect(args).not.toHaveProperty("cursor");
    expect(args.take).toBe(INFLUENCER_EXPORT_MAX_ROWS + 1);
  });

  it("상한 이하면 truncated 가 false 다", async () => {
    const { service } = makeService(["a", "b"].map(makeRow));
    const result = await service.exportForAdmin(EMPTY_INFLUENCER_FILTER);
    expect(result.influencers).toHaveLength(2);
    expect(result.truncated).toBe(false);
  });
});

describe("InfluencersService.listForAdminPage — 팔로워 필터·정렬", () => {
  // 팔로워 기준은 합산할 채널을 고른 뒤에만 선다.
  const SNS_SELECTED_FILTER = InfluencerFilterSchema.parse({
    snsTypes: ["INSTAGRAM"],
  });

  function makeFollowerService(
    rows: InfluencerRow[],
    followerTotals: Record<string, number>,
  ) {
    const findMany = jest
      .fn()
      .mockImplementation(
        (args: {
          where?: { id?: { in: string[] } };
          select?: unknown;
        }) => {
          const ids = args.where?.id?.in;
          const matched = ids
            ? rows.filter((row) => ids.includes(row.id))
            : rows;
          return Promise.resolve(
            args.select ? matched.map((row) => ({ id: row.id })) : matched,
          );
        },
      );
    const groupBy = jest
      .fn()
      .mockImplementation(
        (args: {
          having?: { followerCount: { _sum: { gte: number } } };
        }) =>
          Promise.resolve(
            Object.entries(followerTotals)
              .filter(
                ([, sum]) =>
                  args.having === undefined ||
                  sum >= args.having.followerCount._sum.gte,
              )
              .map(([influencerId, sum]) => ({
                influencerId,
                _sum: { followerCount: sum },
              })),
          ),
      );
    const prisma = {
      influencer: { findMany, count: jest.fn().mockResolvedValue(rows.length) },
      influencerSnsAccount: { groupBy },
      campaignApplication: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    const service = new InfluencersService(
      prisma,
      {} as AuditService,
      {} as LineDispatcherService,
    );
    return { service, findMany, groupBy };
  }

  it("팔로워 하한은 합계가 미달인 인플루언서를 걸러낸다", async () => {
    const { service, findMany, groupBy } = makeFollowerService(
      ["a", "b"].map(makeRow),
      { a: 5000, b: 100 },
    );
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({
        snsTypes: ["INSTAGRAM"],
        minFollowers: 1000,
      }),
      null,
      null,
      30,
    );
    expect(groupBy.mock.calls[0]?.[0].having).toEqual({
      followerCount: { _sum: { gte: 1000 } },
    });
    expect(findMany.mock.calls[0]?.[0].where).toEqual({
      AND: [
        { AND: [{ snsAccounts: { some: { snsType: { in: ["INSTAGRAM"] } } } }] },
        { id: { in: ["a"] } },
      ],
    });
  });

  it("채널 미선택이면 팔로워 하한을 무시한다", async () => {
    // 합산 대상이 정해지지 않아 기준이 서지 않는다 — 집계 자체를 돌리지 않는다.
    const { service, findMany, groupBy } = makeFollowerService(
      ["a", "b"].map(makeRow),
      { a: 5000, b: 100 },
    );
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({ minFollowers: 1000 }),
      null,
      null,
      30,
    );
    expect(groupBy).not.toHaveBeenCalled();
    expect(findMany.mock.calls[0]?.[0].where).toEqual({});
  });

  it("채널 미선택이면 팔로워 정렬도 무시하고 기본 정렬로 돌아간다", async () => {
    const { service, findMany, groupBy } = makeFollowerService(
      ["a", "b"].map(makeRow),
      { a: 100, b: 5000 },
    );
    await service.listForAdminPage(
      EMPTY_INFLUENCER_FILTER,
      "FOLLOWERS_DESC",
      null,
      30,
    );
    expect(groupBy).not.toHaveBeenCalled();
    expect(findMany.mock.calls[0]?.[0].orderBy).toEqual([
      { createdAt: "desc" },
      { id: "desc" },
    ]);
  });

  it("채널을 고르면 그 채널 계정만 합산한다", async () => {
    const { service, groupBy } = makeFollowerService(["a"].map(makeRow), {
      a: 5000,
    });
    await service.listForAdminPage(
      InfluencerFilterSchema.parse({
        snsTypes: ["INSTAGRAM"],
        minFollowers: 1000,
      }),
      null,
      null,
      30,
    );
    expect(groupBy.mock.calls[0]?.[0].where).toEqual({
      snsType: { in: ["INSTAGRAM"] },
    });
  });

  it("팔로워 많은 순으로 정렬하고 커서로 이어 붙인다", async () => {
    const totals = { a: 100, b: 5000, c: 300 };
    const first = makeFollowerService(["a", "b", "c"].map(makeRow), totals);
    const firstPage = await first.service.listForAdminPage(
      SNS_SELECTED_FILTER,
      "FOLLOWERS_DESC",
      null,
      2,
    );
    expect(firstPage.influencers.map((row) => row.id)).toEqual(["b", "c"]);
    expect(firstPage.nextCursor).toBe("c");
    expect(firstPage.total).toBe(3);

    const second = makeFollowerService(["a", "b", "c"].map(makeRow), totals);
    const secondPage = await second.service.listForAdminPage(
      SNS_SELECTED_FILTER,
      "FOLLOWERS_DESC",
      "c",
      2,
    );
    expect(secondPage.influencers.map((row) => row.id)).toEqual(["a"]);
    expect(secondPage.nextCursor).toBeNull();
  });

  it("팔로워 적은 순은 반대로 정렬한다", async () => {
    const { service } = makeFollowerService(["a", "b", "c"].map(makeRow), {
      a: 100,
      b: 5000,
      c: 300,
    });
    const page = await service.listForAdminPage(
      SNS_SELECTED_FILTER,
      "FOLLOWERS_ASC",
      null,
      30,
    );
    expect(page.influencers.map((row) => row.id)).toEqual(["a", "c", "b"]);
  });

  it("커서 행이 사라졌으면 빈 페이지를 준다", async () => {
    const { service } = makeFollowerService(["a", "b"].map(makeRow), {
      a: 100,
      b: 5000,
    });
    const page = await service.listForAdminPage(
      SNS_SELECTED_FILTER,
      "FOLLOWERS_DESC",
      "zzz",
      30,
    );
    expect(page.influencers).toEqual([]);
    expect(page.nextCursor).toBeNull();
  });
});
