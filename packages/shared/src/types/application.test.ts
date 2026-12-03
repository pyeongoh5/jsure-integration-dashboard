import { describe, expect, it } from "vitest";
import { extractReviewUrls } from "./application.js";

describe("extractReviewUrls", () => {
  it("저장된 채널 URL 을 그대로 꺼낸다", () => {
    expect(
      extractReviewUrls({
        reviewUrls: {
          LIPS: "https://lipscosme.com/posts/1",
          ATCOSME: "https://www.cosme.net/products/2",
        },
      }),
    ).toEqual({
      LIPS: "https://lipscosme.com/posts/1",
      ATCOSME: "https://www.cosme.net/products/2",
    });
  });

  it("요청하지 않은 채널·빈 값·깨진 모양은 걸러낸다", () => {
    expect(extractReviewUrls(null)).toEqual({});
    expect(extractReviewUrls({})).toEqual({});
    expect(extractReviewUrls({ reviewUrls: "broken" })).toEqual({});
    expect(
      extractReviewUrls({
        reviewUrls: { LIPS: "", ATCOSME: 42, QOO10: "https://qoo10.jp/1" },
      }),
    ).toEqual({});
  });
});
