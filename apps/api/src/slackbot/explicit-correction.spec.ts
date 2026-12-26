import { parseExplicitCorrection } from "./explicit-correction";

describe("parseExplicitCorrection", () => {
  it("'정정' 으로 시작하면 뒤의 내용을 돌려준다", () => {
    expect(parseExplicitCorrection("정정 245건이야")).toBe("245건이야");
  });

  it("콜론과 공백을 붙여 써도 된다", () => {
    expect(parseExplicitCorrection("정정: 245건이야")).toBe("245건이야");
    expect(parseExplicitCorrection("정정：245건이야")).toBe("245건이야");
    expect(parseExplicitCorrection("정정245건이야")).toBe("245건이야");
  });

  it("일본어 접두사도 받는다", () => {
    expect(parseExplicitCorrection("訂正 実際は22件です")).toBe(
      "実際は22件です",
    );
  });

  it("앞뒤 공백을 무시한다", () => {
    expect(parseExplicitCorrection("  정정 틀렸어  ")).toBe("틀렸어");
  });

  it("문장 가운데의 '정정' 은 건드리지 않는다", () => {
    expect(parseExplicitCorrection("이번 달 정정 건수 알려줘")).toBeNull();
    expect(parseExplicitCorrection("응모자 관리 몇 건이야")).toBeNull();
  });

  // 접두사로 시작하면 무엇이 오든 정정으로 본다. "정정 기록 보여줘" 같은 질문도
  // 여기 걸리는데, 확정 경로가 흔들리는 것보다 그게 낫다 — 틀리면 행 하나가
  // 잘못 남을 뿐이고, 못 받으면 사람이 짚어준 게 사라진다.
  it("접두사로 시작하면 질문처럼 보여도 정정으로 받는다", () => {
    expect(parseExplicitCorrection("정정 기록 보여줘")).toBe("기록 보여줘");
  });

  it("'정정' 한 마디만 오면 기록할 내용이 없다", () => {
    expect(parseExplicitCorrection("정정")).toBeNull();
    expect(parseExplicitCorrection("정정:")).toBeNull();
  });
});
