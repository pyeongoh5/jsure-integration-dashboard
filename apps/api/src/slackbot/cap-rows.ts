/**
 * 한 번에 돌려줄 최대 행 수.
 *
 * 조회 결과는 그대로 모델의 입력 토큰이 된다 — 500행짜리 응답 하나가 질문 수십 개
 * 분의 비용이 될 수 있다. DB 의 statement_timeout 은 시간만 막고 크기는 못 막는다.
 */
export const MAX_ROWS = 100;

/** 직렬화된 결과의 상한(문자). 행 수가 적어도 긴 텍스트 컬럼이면 커질 수 있다. */
export const MAX_CHARS = 20_000;

export type CappedRows = {
  rows: unknown[];
  rowCount: number;
  truncated: boolean;
  note?: string;
};

/**
 * BigInt·Date 는 JSON.stringify 가 처리하지 못한다.
 * count(*) 가 BigInt 로 오므로 거의 매번 걸린다.
 */
export function toJsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toJsonSafe);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, toJsonSafe(item)]),
    );
  }
  return value;
}

/**
 * 행 수와 직렬화 크기 양쪽으로 자른다.
 *
 * 잘렸을 때 note 를 다는 게 중요하다 — 모델이 "전부 받았다"고 착각하면 틀린 집계를
 * 답으로 내놓는다. 잘렸다는 사실과 "집계해서 다시 물어라"를 같이 알려준다.
 */
export function capRows(all: unknown[]): CappedRows {
  const rowCount = all.length;
  let rows = all;
  let truncated = false;
  let note: string | undefined;

  if (rows.length > MAX_ROWS) {
    rows = rows.slice(0, MAX_ROWS);
    truncated = true;
    note = `전체 ${rowCount}행 중 앞 ${MAX_ROWS}행만 반환했다. 집계하거나 조건을 좁혀서 다시 질의할 것.`;
  }

  // 행 수가 적어도 긴 텍스트가 섞이면 클 수 있으니 길이로도 한 번 더 자른다.
  // 1행까지만 줄인다 — 한 행이 통째로 한도를 넘으면 그건 그대로 보낸다(자르면
  // 깨진 JSON 이 되고, 모델이 그걸 사실로 읽는 쪽이 더 나쁘다).
  while (rows.length > 1 && JSON.stringify(rows).length > MAX_CHARS) {
    rows = rows.slice(0, Math.floor(rows.length / 2));
    truncated = true;
    note = `응답이 너무 커서 ${rows.length}행만 반환했다. 컬럼을 줄이거나 집계할 것.`;
  }

  return { rows, rowCount, truncated, note };
}
