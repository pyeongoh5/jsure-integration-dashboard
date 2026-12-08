import { parseSubmissionFilterParams } from "@jsure/shared";
import { INSIGHT_DEADLINE_DAYS_AFTER_REVIEW } from "../common/insight-deadline";
import { buildSubmissionWhereSql } from "./submission-filter.sql";

describe("buildSubmissionWhereSql — 인사이트 기한 초과", () => {
  it("검토 완료일 + 기한이 지난 건만 남긴다", () => {
    const sql = buildSubmissionWhereSql(
      parseSubmissionFilterParams({ overdue: "1" }),
    );
    expect(sql.sql).toContain(`a."submissionReviewedAt" IS NOT NULL`);
    expect(sql.sql).toContain(`INTERVAL '1 day') <= NOW()`);
    expect(sql.values).toContain(INSIGHT_DEADLINE_DAYS_AFTER_REVIEW);
  });

  it("기본값에서는 기한 조건을 걸지 않는다", () => {
    const sql = buildSubmissionWhereSql(parseSubmissionFilterParams({}));
    expect(sql.sql).not.toContain(`a."submissionReviewedAt"`);
  });
});

describe("buildSubmissionWhereSql — 검색어", () => {
  it("이름·인플루언서 id·SNS 핸들을 함께 본다", () => {
    const sql = buildSubmissionWhereSql(
      parseSubmissionFilterParams({ q: "hana" }),
    );
    expect(sql.sql).toContain(`i."name" ILIKE`);
    expect(sql.sql).toContain(`s."handle" ILIKE`);
    expect(sql.values).toContain("%hana%");
  });

  it("LIKE 메타문자는 이스케이프한다", () => {
    const sql = buildSubmissionWhereSql(
      parseSubmissionFilterParams({ q: "100%_off" }),
    );
    expect(sql.values).toContain("%100\\%\\_off%");
  });

  it("검색어가 없으면 인플루언서 조건을 걸지 않는다", () => {
    const sql = buildSubmissionWhereSql(parseSubmissionFilterParams({}));
    expect(sql.sql).not.toContain(`i."name" ILIKE`);
  });
});
