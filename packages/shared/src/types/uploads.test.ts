import { describe, expect, it } from "vitest";
import {
  InfluencerAttachmentPresignRequestSchema,
  POST_VIDEO_MAX_BYTES,
  UPLOAD_MAX_BYTES,
  allowedContentTypesForAttachmentKind,
} from "./uploads.js";

function presign(
  kind: "POST_VIDEO" | "REVIEW_SCREENSHOT",
  contentType: string,
  sizeBytes: number,
) {
  return InfluencerAttachmentPresignRequestSchema.safeParse({
    applicationId: "app-1",
    kind,
    contentType,
    sizeBytes,
  });
}

describe("투고 첨부(POST_VIDEO) 허용 형식", () => {
  it("동영상과 사진을 모두 받는다", () => {
    expect(presign("POST_VIDEO", "video/mp4", 1000).success).toBe(true);
    expect(presign("POST_VIDEO", "image/png", 1000).success).toBe(true);
    expect(presign("POST_VIDEO", "image/jpeg", 1000).success).toBe(true);
  });

  it("사진도 투고 첨부 한도를 쓴다 — 스크린샷 한도로 잘리지 않는다", () => {
    const overScreenshotLimit = UPLOAD_MAX_BYTES + 1;
    expect(presign("POST_VIDEO", "image/png", overScreenshotLimit).success).toBe(
      true,
    );
    expect(presign("POST_VIDEO", "image/png", POST_VIDEO_MAX_BYTES + 1).success).toBe(
      false,
    );
  });

  it("스크린샷 첨부는 동영상을 받지 않는다", () => {
    expect(presign("REVIEW_SCREENSHOT", "video/mp4", 1000).success).toBe(false);
    expect(
      allowedContentTypesForAttachmentKind("REVIEW_SCREENSHOT"),
    ).not.toContain("video/mp4");
  });
});
