import { submissionOptionsFor } from "./campaigns.service";

/**
 * 동영상·META 광고코드는 SNS 투고 제출 단계에만 존재한다. 다른 카테고리에서는
 * 켜 둬도 인플루언서 화면에 입력란이 생기지 않으므로, 저장 시점에 꺼 둬야
 * "켰는데 왜 안 들어오지" 가 생기지 않는다.
 */
describe("submissionOptionsFor", () => {
  it("SNS 캠페인은 입력값을 그대로 쓴다", () => {
    expect(submissionOptionsFor("SNS", true, true)).toEqual({
      videoSubmissionEnabled: true,
      metaAdCodeEnabled: true,
    });
    expect(submissionOptionsFor("SNS", true, false)).toEqual({
      videoSubmissionEnabled: true,
      metaAdCodeEnabled: false,
    });
  });

  it("미지정은 꺼짐으로 떨어진다 — 기존 캠페인 동작이 바뀌면 안 된다", () => {
    expect(submissionOptionsFor("SNS", undefined, undefined)).toEqual({
      videoSubmissionEnabled: false,
      metaAdCodeEnabled: false,
    });
  });

  it.each(["FAKE_PURCHASE", "SIMPLE_REVIEW", "SURVEY"] as const)(
    "%s 는 켜서 보내도 꺼진 채로 저장된다",
    (category) => {
      expect(submissionOptionsFor(category, true, true)).toEqual({
        videoSubmissionEnabled: false,
        metaAdCodeEnabled: false,
      });
    },
  );
});
