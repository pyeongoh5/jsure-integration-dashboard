import { dropSupersededCancellations } from "./superseded-cancellations";

const row = (id: string, campaignId: string, status: string) =>
  ({ id, campaignId, status }) as never;

describe("dropSupersededCancellations", () => {
  it("재응모한 캠페인의 취소 행은 뺀다", () => {
    const rows = [
      row("app-2", "camp-1", "APPLIED"),
      row("app-1", "camp-1", "CANCELLED"),
    ];

    expect(dropSupersededCancellations(rows).map((r) => r.id)).toEqual([
      "app-2",
    ]);
  });

  it("재응모하지 않은 캠페인의 취소 행은 이력으로 남긴다", () => {
    const rows = [
      row("app-2", "camp-2", "APPLIED"),
      row("app-1", "camp-1", "CANCELLED"),
    ];

    expect(dropSupersededCancellations(rows).map((r) => r.id)).toEqual([
      "app-2",
      "app-1",
    ]);
  });

  it("같은 캠페인에서 여러 번 취소했어도 진행 중 건이 있으면 전부 뺀다", () => {
    const rows = [
      row("app-3", "camp-1", "APPROVED"),
      row("app-2", "camp-1", "CANCELLED"),
      row("app-1", "camp-1", "CANCELLED"),
    ];

    expect(dropSupersededCancellations(rows).map((r) => r.id)).toEqual([
      "app-3",
    ]);
  });

  it("진행 중 건이 없으면 취소 행을 모두 남긴다", () => {
    const rows = [
      row("app-2", "camp-1", "CANCELLED"),
      row("app-1", "camp-1", "CANCELLED"),
    ];

    expect(dropSupersededCancellations(rows).map((r) => r.id)).toEqual([
      "app-2",
      "app-1",
    ]);
  });
});
