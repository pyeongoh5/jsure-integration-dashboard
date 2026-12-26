import {
  SCREEN_COUNTS,
  runScreenCount,
  screenCountMenu,
  type ScreenCountSource,
} from "./screen-counts";

/** 모든 항목이 쓸 수 있도록 다섯 메서드를 전부 흉내낸다. 행 데이터도 함께 돌려준다. */
const source = (): ScreenCountSource =>
  ({
    appliedCount: async () => ({ count: 265 }),
    pendingReviewCount: async () => ({ count: 111 }),
    pendingSettlementCount: async () => ({ count: 7 }),
    listApplicantsPage: async () => ({
      total: 7950,
      applicants: [{ id: "a1", phone: "090-0000-0000" }],
    }),
    listSubmissionsPage: async () => ({
      total: 22,
      submissions: [{ id: "s1", influencerName: "김철수" }],
    }),
  }) as unknown as ScreenCountSource;

describe("runScreenCount", () => {
  it("배지 숫자를 화면과 같은 함수로 센다", async () => {
    const result = await runScreenCount(source(), "applicants_badge");
    expect(JSON.parse(result.text).count).toBe(265);
    expect(result.isError).toBeUndefined();
  });

  it("목록 total 도 센다", async () => {
    const result = await runScreenCount(source(), "review_pending_total");
    expect(JSON.parse(result.text).count).toBe(22);
  });

  it("모르는 이름이면 오류와 함께 고를 수 있는 목록을 준다", async () => {
    const result = await runScreenCount(source(), "아무거나");
    expect(result.isError).toBe(true);
    expect(result.text).toContain("applicants_badge");
  });

  it("이름을 비우면 추측하지 않고 목록을 준다", async () => {
    const result = await runScreenCount(source(), undefined);
    expect(result.isError).toBe(true);
    expect(result.text).toContain("review_badge");
  });

  // 봇은 PII 가 걸러진 botview 로만 행을 읽는다. 여기는 앱 롤로 도는 서비스를
  // 직접 부르므로, 행이 섞여 나가면 그 격리가 뚫린다.
  it("어떤 항목도 숫자 말고는 내보내지 않는다", async () => {
    for (const name of Object.keys(SCREEN_COUNTS)) {
      const result = await runScreenCount(source(), name);
      const payload = JSON.parse(result.text) as Record<string, unknown>;

      expect(Object.keys(payload).sort()).toEqual(["count", "label", "name"]);
      expect(typeof payload.count).toBe("number");
      expect(result.text).not.toContain("090-");
      expect(result.text).not.toContain("김철수");
    }
  });

  it("메뉴에 모든 항목이 이름과 설명으로 나온다", () => {
    const menu = screenCountMenu();
    for (const [name, entry] of Object.entries(SCREEN_COUNTS)) {
      expect(menu).toContain(name);
      expect(menu).toContain(entry.label);
    }
  });
});
