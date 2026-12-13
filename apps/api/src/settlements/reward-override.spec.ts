import { applicationRewardJpy, settlementAmounts } from "./ensure-settlement";

const PER_SUBTYPE_CAMPAIGN = {
  category: "SNS" as const,
  rewardType: "PER_SUBTYPE" as const,
  rewardJpy: 0,
  recruits: [
    { subType: "INSTAGRAM", rewardJpy: 5000, productPriceJpy: null },
    { subType: "TIKTOK", rewardJpy: 3000, productPriceJpy: null },
  ],
};

describe("응모 단위 확정 보수(rewardOverrideJpy)", () => {
  it("override 가 없으면 캠페인 보수 규칙대로 합산한다", () => {
    expect(
      applicationRewardJpy(
        PER_SUBTYPE_CAMPAIGN,
        ["INSTAGRAM", "TIKTOK"],
        [],
        null,
      ),
    ).toBe(8000);
  });

  it("0 이면 무상 — 참여 서브타입이 몇 개든 0원이다", () => {
    expect(
      applicationRewardJpy(PER_SUBTYPE_CAMPAIGN, ["INSTAGRAM", "TIKTOK"], [], 0),
    ).toBe(0);
  });

  it("금액을 지정하면 서브타입별이 아니라 총액을 치환한다", () => {
    expect(
      applicationRewardJpy(
        PER_SUBTYPE_CAMPAIGN,
        ["INSTAGRAM", "TIKTOK"],
        [],
        3000,
      ),
    ).toBe(3000);
  });

  it("무상 확정이어도 가구매 상품 환급액은 그대로 정산에 합산된다", () => {
    const amounts = settlementAmounts(
      {
        category: "FAKE_PURCHASE",
        rewardType: "UNIFIED",
        rewardJpy: 5000,
        recruits: [
          { subType: "QOO10", rewardJpy: null, productPriceJpy: 2000 },
        ],
      },
      ["QOO10"],
      [],
      { actualPaymentJpy: 2400 },
      0,
    );
    expect(amounts).toEqual({ rewardAmountJpy: 0, productRefundJpy: 2400 });
  });
});
