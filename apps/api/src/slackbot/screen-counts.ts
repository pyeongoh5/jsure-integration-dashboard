import {
  EMPTY_APPLICANT_FILTER,
  parseSubmissionFilterParams,
} from "@jsure/shared";

/**
 * 어드민 화면에 찍히는 숫자를, 화면이 쓰는 그 함수로 직접 센다.
 *
 * 같은 집계를 SQL 로 다시 적어 문서에 두면 두 벌이 되고 한쪽만 바뀐다. 실제로
 * 하루에 세 번 어긋났다 — 정의가 바뀌어서, 컬럼명이 뷰와 달라서, 문서 절끼리
 * 모순돼서. 여기서 부르면 화면이 바뀔 때 봇의 답도 같이 바뀐다.
 *
 * **반환은 숫자 하나뿐이다.** 봇은 PII 가 걸러진 botview 로만 행을 읽게 돼 있는데,
 * 여기는 앱 롤로 도는 서비스를 직접 부른다. 행 데이터를 돌려주는 항목을 하나라도
 * 붙이면 그 격리를 우회하는 통로가 된다 — 숫자만 꺼내고 나머지는 버린다.
 */
export type ScreenCountSource = {
  appliedCount(): Promise<{ count: number }>;
  pendingReviewCount(): Promise<{ count: number }>;
  pendingSettlementCount(): Promise<{ count: number }>;
  listApplicantsPage(
    filter: typeof EMPTY_APPLICANT_FILTER,
    cursor: null,
    limit: number,
  ): Promise<{ total: number }>;
  listSubmissionsPage(
    filter: ReturnType<typeof parseSubmissionFilterParams>,
    cursor: null,
    limit: number,
  ): Promise<{ total: number }>;
};

type ScreenCount = {
  label: string;
  run(source: ScreenCountSource): Promise<number>;
};

/** 목록 total 만 쓰고 행은 버린다. 1건만 받아 비용을 줄인다. */
const LIST_PROBE_LIMIT = 1;

export const SCREEN_COUNTS: Record<string, ScreenCount> = {
  applicants_badge: {
    label: "응모자 관리 사이드바 배지 — 어드민이 지금 처리해야 하는 응모 수",
    run: async (source) => (await source.appliedCount()).count,
  },
  applicants_list_total: {
    label: "응모자 관리 목록 전체 건수 — 필터를 걸지 않은 화면 상단의 수",
    run: async (source) =>
      (
        await source.listApplicantsPage(
          EMPTY_APPLICANT_FILTER,
          null,
          LIST_PROBE_LIMIT,
        )
      ).total,
  },
  review_badge: {
    label: "검토 사이드바 배지 — 검토 화면에 남아 있는 응모 수",
    run: async (source) => (await source.pendingReviewCount()).count,
  },
  review_list_total: {
    label: "검토 목록 전체 건수 — 상태 칩을 걸지 않은 화면 상단의 수",
    run: async (source) =>
      (
        await source.listSubmissionsPage(
          parseSubmissionFilterParams({}),
          null,
          LIST_PROBE_LIMIT,
        )
      ).total,
  },
  review_pending_total: {
    label:
      "검토 화면에서 '검토 대기' 칩을 건 건수 — 투고물을 올렸고 아직 검수하지 않은 응모",
    run: async (source) =>
      (
        await source.listSubmissionsPage(
          parseSubmissionFilterParams({ status: "REVIEW_PENDING" }),
          null,
          LIST_PROBE_LIMIT,
        )
      ).total,
  },
  payouts_badge: {
    label: "정산 사이드바 배지 — 지급 대기(PENDING) 정산 건수",
    run: async (source) => (await source.pendingSettlementCount()).count,
  },
};

export function screenCountMenu(): string {
  return Object.entries(SCREEN_COUNTS)
    .map(([name, count]) => `- ${name}: ${count.label}`)
    .join("\n");
}

export async function runScreenCount(
  source: ScreenCountSource,
  name?: string,
): Promise<{ text: string; isError?: boolean }> {
  const entry = name ? SCREEN_COUNTS[name] : undefined;
  if (!entry) {
    return {
      text: [
        `'${name ?? ""}' 은(는) 없는 이름이다. 아래 중에서 고를 것.`,
        "",
        screenCountMenu(),
      ].join("\n"),
      isError: true,
    };
  }

  const count = await entry.run(source);
  return { text: JSON.stringify({ name, label: entry.label, count }) };
}
