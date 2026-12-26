import type { ApplicationStatus } from "@jsure/shared";

/**
 * 재응모로 밀려난 취소 행을 걷어낸다.
 *
 * 승인 전 취소 후 재응모가 열려 있어 한 캠페인에 여러 행이 쌓인다. 본인 응모
 * 목록에서 "취소됨"과 "응모중"이 같은 캠페인으로 나란히 보이면 지금 상태가
 * 무엇인지 읽히지 않으므로, 진행 중인 응모가 있는 캠페인의 취소 행은 뺀다.
 * 재응모하지 않은 캠페인의 취소 행은 그대로 남아 본인 이력이 된다.
 */
export function dropSupersededCancellations<
  T extends { campaignId: string; status: ApplicationStatus },
>(rows: readonly T[]): T[] {
  const campaignIdsWithActive = new Set(
    rows
      .filter((row) => row.status !== "CANCELLED")
      .map((row) => row.campaignId),
  );
  return rows.filter(
    (row) =>
      row.status !== "CANCELLED" || !campaignIdsWithActive.has(row.campaignId),
  );
}
