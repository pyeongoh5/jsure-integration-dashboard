import { askerPreamble } from "./slackbot-identity.service";

describe("askerPreamble", () => {
  it("연결된 사람은 어드민 id 로 거르게 한다", () => {
    const text = askerPreamble({ adminId: "adm_123", name: "김철수" });

    expect(text).toContain("김철수");
    expect(text).toContain("adm_123");
    expect(text).toContain("manager_ids");
  });

  // id 가 답에 섞이면 "cuid 가 뭐냐" 는 질문이 돌아온다.
  it("id 를 답에 쓰지 말라고 못박는다", () => {
    expect(askerPreamble({ adminId: "adm_123", name: "김철수" })).toContain(
      "id 를 답에 쓰지 않는다",
    );
  });

  it("연결되지 않았으면 답하지 말고 알리게 한다", () => {
    const text = askerPreamble(null);

    expect(text).toContain("연결되지 않음");
    expect(text).toContain("답할 수 없다");
    expect(text).not.toContain("manager_ids");
  });

  it("질문과 섞이지 않도록 빈 줄로 끝난다", () => {
    expect(askerPreamble(null).endsWith("\n")).toBe(true);
    expect(
      askerPreamble({ adminId: "a", name: "b" }).endsWith("\n"),
    ).toBe(true);
  });
});
