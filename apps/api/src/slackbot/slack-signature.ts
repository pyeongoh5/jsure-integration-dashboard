import { createHmac, timingSafeEqual } from "node:crypto";

/** 슬랙이 재생 공격을 막으려고 두는 허용 오차. 공식 가이드와 같은 5분. */
const MAX_SKEW_SECONDS = 60 * 5;

/**
 * 슬랙 이벤트 요청이 진짜 슬랙에서 온 것인지 확인한다.
 *
 * 공개 엔드포인트라 이게 유일한 문지기다. 통과하지 못하면 우리 모델을 아무나
 * 호출하고(비용) 사내 데이터를 조회해(유출) 갈 수 있다.
 *
 * 서명 대상은 파싱된 JSON 이 아니라 **받은 바이트 그대로**다. 키 순서나 공백이
 * 달라지면 해시가 달라지므로 rawBody 를 넘겨야 한다.
 */
export function verifySlackSignature(input: {
  signingSecret: string;
  timestamp: string | undefined;
  signature: string | undefined;
  rawBody: Buffer | undefined;
  nowSeconds: number;
}): boolean {
  const { signingSecret, timestamp, signature, rawBody, nowSeconds } = input;
  if (!signingSecret || !timestamp || !signature || !rawBody) return false;

  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt)) return false;
  if (Math.abs(nowSeconds - sentAt) > MAX_SKEW_SECONDS) return false;

  const expected = `v0=${createHmac("sha256", signingSecret)
    .update(`v0:${timestamp}:${rawBody.toString("utf8")}`)
    .digest("hex")}`;

  // timingSafeEqual 은 길이가 다르면 던진다. 길이부터 비교하고 넘긴다.
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
