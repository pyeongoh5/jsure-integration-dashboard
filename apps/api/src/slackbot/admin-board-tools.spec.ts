import {
  runCampaignBoard,
  runDailyAlerts,
  type AlertSource,
  type BoardSource,
  type ManagerLookup,
} from "./admin-board-tools";

const board = (
  overrides: Partial<{ total: number; rows: unknown[] }> = {},
): BoardSource =>
  ({
    board: async (filter: { managerIds: string[]; stage: string | null }) => ({
      rows: [
        { campaignId: "c1", title: "BVREMIERE", stage: "INSIGHT_COLLECTING" },
        { campaignId: "c2", title: "SKINSTANDARD", stage: "SETTLEMENT_PENDING" },
      ],
      total: 2,
      stageCounts: {
        OPEN_PENDING: 0,
        IN_PROGRESS: 0,
        INSIGHT_COLLECTING: 1,
        SETTLEMENT_PENDING: 1,
      },
      received: filter,
      ...overrides,
    }),
  }) as unknown as BoardSource;

const managers = (found: { id: string; name: string }[]): ManagerLookup => ({
  findByName: async () => found,
});

describe("runCampaignBoard", () => {
  it("단계를 화면에 보이는 우리말로 바꾼다", async () => {
    const result = await runCampaignBoard(board(), managers([]), {});
    const payload = JSON.parse(result.text) as Record<string, unknown>;

    expect(payload["단계별"]).toEqual({
      "오픈 대기": 0,
      "진행 중": 0,
      "인사이트 회수": 1,
      "정산/종료 대기": 1,
    });
    expect(result.text).not.toContain("INSIGHT_COLLECTING");
  });

  it("담당자 이름을 id 로 바꿔 넘긴다", async () => {
    let passed: string[] = [];
    const source = {
      board: async (filter: { managerIds: string[] }) => {
        passed = filter.managerIds;
        return {
          rows: [],
          total: 0,
          stageCounts: {
            OPEN_PENDING: 0,
            IN_PROGRESS: 0,
            INSIGHT_COLLECTING: 0,
            SETTLEMENT_PENDING: 0,
          },
        };
      },
    } as unknown as BoardSource;

    await runCampaignBoard(source, managers([{ id: "adm_9", name: "청하" }]), {
      managerName: "청하",
    });
    expect(passed).toEqual(["adm_9"]);
  });

  // 아무나 집으면 남의 담당을 보여주게 된다.
  it("동명이인이면 고르게 하고 조회하지 않는다", async () => {
    const result = await runCampaignBoard(
      board(),
      managers([
        { id: "a", name: "Sawa" },
        { id: "b", name: "Sawa K" },
      ]),
      { managerName: "Sawa" },
    );

    expect(result.isError).toBe(true);
    expect(result.text).toContain("2명");
  });

  it("없는 담당자는 찾지 못했다고 한다", async () => {
    const result = await runCampaignBoard(board(), managers([]), {
      managerName: "없는사람",
    });

    expect(result.isError).toBe(true);
    expect(result.text).toContain("찾지 못했다");
  });

  it("단계 값이 틀리면 고를 수 있는 값을 알려준다", async () => {
    const result = await runCampaignBoard(board(), managers([]), {
      stage: "DONE",
    });

    expect(result.isError).toBe(true);
    expect(result.text).toContain("OPEN_PENDING");
  });
});

describe("runDailyAlerts", () => {
  it("건수를 우리말 항목명으로 돌려준다", async () => {
    const source: AlertSource = {
      counts: async () => ({
        postOverdueCount: 3,
        insightOverdueCount: 1,
        deliveryUnconfirmedCount: 7,
        withdrawalPendingCount: 0,
      }),
    };

    expect(JSON.parse((await runDailyAlerts(source)).text)).toEqual({
      "투고 기한 초과": 3,
      "인사이트 기한 초과": 1,
      "수령 확인 대기": 7,
      "탈퇴 신청 대기": 0,
    });
  });
});
