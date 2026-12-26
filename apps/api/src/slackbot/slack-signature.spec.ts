import { createHmac } from "node:crypto";
import { verifySlackSignature } from "./slack-signature";

const SECRET = "test-signing-secret";
const NOW = 1_700_000_000;

const sign = (timestamp: number, body: string) =>
  `v0=${createHmac("sha256", SECRET)
    .update(`v0:${timestamp}:${body}`)
    .digest("hex")}`;

const verify = (
  overrides: Partial<Parameters<typeof verifySlackSignature>[0]> = {},
) => {
  const body = '{"type":"event_callback"}';
  return verifySlackSignature({
    signingSecret: SECRET,
    timestamp: String(NOW),
    signature: sign(NOW, body),
    rawBody: Buffer.from(body),
    nowSeconds: NOW,
    ...overrides,
  });
};

describe("verifySlackSignature", () => {
  it("슬랙이 서명한 요청은 통과한다", () => {
    expect(verify()).toBe(true);
  });

  it("본문이 한 글자라도 다르면 막는다", () => {
    expect(verify({ rawBody: Buffer.from('{"type":"event_callbacK"}') })).toBe(
      false,
    );
  });

  it("다른 시크릿으로 서명한 요청은 막는다", () => {
    expect(verify({ signingSecret: "other-secret" })).toBe(false);
  });

  it("5분보다 오래된 요청은 막는다 — 가로챈 요청의 재사용을 끊는다", () => {
    const old = NOW - 301;
    const body = '{"type":"event_callback"}';
    expect(
      verify({
        timestamp: String(old),
        signature: sign(old, body),
      }),
    ).toBe(false);
  });

  it("미래 시각으로 조작한 요청도 막는다", () => {
    const future = NOW + 301;
    const body = '{"type":"event_callback"}';
    expect(
      verify({
        timestamp: String(future),
        signature: sign(future, body),
      }),
    ).toBe(false);
  });

  it("서명 헤더가 없으면 막는다", () => {
    expect(verify({ signature: undefined })).toBe(false);
  });

  it("원문 본문이 없으면 막는다 — rawBody 설정을 빠뜨린 경우", () => {
    expect(verify({ rawBody: undefined })).toBe(false);
  });

  it("타임스탬프가 숫자가 아니면 막는다", () => {
    expect(verify({ timestamp: "nope" })).toBe(false);
  });

  it("서명 길이가 다르면 막는다", () => {
    expect(verify({ signature: "v0=short" })).toBe(false);
  });

  it("시크릿이 설정되지 않았으면 막는다", () => {
    expect(verify({ signingSecret: "" })).toBe(false);
  });
});
