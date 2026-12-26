import { capRows, toJsonSafe, MAX_ROWS, MAX_CHARS } from "./cap-rows";

describe("조회 결과 상한", () => {
  it("상한 이하면 그대로 돌려준다", () => {
    const result = capRows([{ a: 1 }, { a: 2 }]);
    expect(result.rows).toHaveLength(2);
    expect(result.truncated).toBe(false);
    expect(result.note).toBeUndefined();
  });

  it("행 수가 넘으면 자르고 전체 개수를 함께 알린다", () => {
    const result = capRows(Array.from({ length: 500 }, (_, i) => ({ n: i })));
    expect(result.rows).toHaveLength(MAX_ROWS);
    expect(result.rowCount).toBe(500);
    expect(result.truncated).toBe(true);
    // 모델이 "전부 받았다"고 착각하면 틀린 집계를 답으로 낸다.
    expect(result.note).toContain("500행");
  });

  it("행 수가 적어도 직렬화가 크면 자른다", () => {
    const long = "가".repeat(5_000);
    const result = capRows(Array.from({ length: 20 }, () => ({ text: long })));
    expect(result.truncated).toBe(true);
    expect(JSON.stringify(result.rows).length).toBeLessThanOrEqual(MAX_CHARS);
  });

  it("한 행이 통째로 한도를 넘어도 깨뜨리지 않고 그대로 보낸다", () => {
    const huge = [{ text: "나".repeat(MAX_CHARS * 2) }];
    const result = capRows(huge);
    expect(result.rows).toHaveLength(1);
  });

  it("빈 결과도 안전하다", () => {
    expect(capRows([])).toEqual({ rows: [], rowCount: 0, truncated: false });
  });
});

describe("JSON 직렬화 보정", () => {
  it("count(*) 가 돌려주는 BigInt 를 숫자로 바꾼다", () => {
    expect(toJsonSafe({ count: 42n })).toEqual({ count: 42 });
  });

  it("Date 는 ISO 문자열로 바꾼다", () => {
    const at = new Date("2026-12-26T14:00:00.000Z");
    expect(toJsonSafe({ at })).toEqual({ at: "2026-12-26T14:00:00.000Z" });
  });

  it("중첩된 배열·객체도 훑는다", () => {
    expect(toJsonSafe([{ nested: { n: 1n } }])).toEqual([{ nested: { n: 1 } }]);
  });

  it("보정 결과는 JSON.stringify 가 통과한다", () => {
    const row = { count: 7n, at: new Date("2026-01-01T00:00:00.000Z") };
    expect(() => JSON.stringify(row)).toThrow(); // 보정 전에는 터진다
    expect(() => JSON.stringify(toJsonSafe(row))).not.toThrow();
  });
});
