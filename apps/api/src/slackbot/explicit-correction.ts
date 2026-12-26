/**
 * "정정" 으로 시작하는 메시지를 확정 정정으로 본다.
 *
 * 평소에는 모델이 말투를 보고 지적인지 판단한다. 그게 대부분 맞지만 보장은 아니라서,
 * 사람이 확실히 남기고 싶을 때 쓸 경로를 하나 둔다. 여기 걸리면 모델을 거치지 않아
 * 판정이 흔들릴 여지도, 토큰도 들지 않는다.
 *
 * 접두사로만 받는다. 문장 안에 '정정' 이 들어간 평범한 질문("정정 기록 몇 건이야")을
 * 정정으로 삼키면 안 된다.
 */
const PREFIX = /^(정정|訂正)\s*[:：]?\s*/;

export function parseExplicitCorrection(text: string): string | null {
  const trimmed = text.trim();
  const matched = PREFIX.exec(trimmed);
  if (!matched) return null;

  const body = trimmed.slice(matched[0].length).trim();
  // "정정" 한 마디만 온 경우 — 무엇이 틀렸는지가 없어 기록할 내용이 없다.
  return body.length > 0 ? body : null;
}
