import { SLOT_CONSUMING_STATUSES } from "@jsure/shared";
import {
  excludedSubTypes,
  priorSelectionsOnExcluded,
} from "./campaign-exclusion";

/** B 가 A 를 제외 지정: "A 이력이 있으면 B 응모 불가" */
const EXCLUSION_B_TO_A = { campaignId: "camp-b", excludedCampaignId: "camp-a" };

function makeTx(args: {
  exclusions: { campaignId: string; excludedCampaignId: string }[];
  applications?: {
    campaignId: string;
    subTypes: string[];
    campaign: { title: string };
  }[];
}) {
  const findManyApplications = jest.fn(async () => args.applications ?? []);
  return {
    tx: {
      campaignExclusion: { findMany: jest.fn(async () => args.exclusions) },
      campaignApplication: { findMany: findManyApplications },
    } as never,
    findManyApplications,
  };
}

describe("priorSelectionsOnExcluded", () => {
  it("선정(승인 이후) 상태만 제외 이력으로 본다 — 응모·반려·취소는 통과", async () => {
    const { tx, findManyApplications } = makeTx({
      exclusions: [EXCLUSION_B_TO_A],
    });

    await priorSelectionsOnExcluded(tx, {
      campaignId: "camp-b",
      influencerId: "inf-1",
      bidirectional: false,
    });

    expect(findManyApplications).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          influencerId: "inf-1",
          campaignId: { in: ["camp-a"] },
          status: { in: SLOT_CONSUMING_STATUSES },
        }),
      }),
    );
  });

  it("응모 시점(단방향)은 제외 지정을 건 쪽에서만 막는다", async () => {
    // A 를 승인하려는 상황. A 쪽에는 B 를 가리키는 행이 없다.
    const { tx, findManyApplications } = makeTx({
      exclusions: [],
    });

    const result = await priorSelectionsOnExcluded(tx, {
      campaignId: "camp-a",
      influencerId: "inf-1",
      bidirectional: false,
    });

    expect(result).toEqual([]);
    expect(findManyApplications).not.toHaveBeenCalled();
  });

  it("승인 시점(양방향)은 역방향 제외 관계도 상대 캠페인으로 잡는다", async () => {
    // B 를 먼저 승인한 뒤 A 를 승인하려는 상황 — B→A 행을 역방향으로 찾아낸다.
    const { tx } = makeTx({
      exclusions: [EXCLUSION_B_TO_A],
      applications: [
        {
          campaignId: "camp-b",
          subTypes: ["INSTAGRAM"],
          campaign: { title: "B 캠페인" },
        },
      ],
    });

    const result = await priorSelectionsOnExcluded(tx, {
      campaignId: "camp-a",
      influencerId: "inf-1",
      bidirectional: true,
    });

    expect(result).toEqual([
      {
        campaignId: "camp-b",
        campaignTitle: "B 캠페인",
        subTypes: ["INSTAGRAM"],
      },
    ]);
  });

  it("승인 순서가 반대여도 막는다 — A 선정 후 B 승인", async () => {
    const { tx } = makeTx({
      exclusions: [EXCLUSION_B_TO_A],
      applications: [
        {
          campaignId: "camp-a",
          subTypes: ["INSTAGRAM"],
          campaign: { title: "A 캠페인" },
        },
      ],
    });

    const result = await priorSelectionsOnExcluded(tx, {
      campaignId: "camp-b",
      influencerId: "inf-1",
      bidirectional: true,
    });

    expect(excludedSubTypes(result)).toEqual(new Set(["INSTAGRAM"]));
  });
});
