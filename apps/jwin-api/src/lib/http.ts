/**
 * 외부 API 호출 타임아웃.
 *
 * fetch 는 기본적으로 응답을 무한히 기다린다. 스케줄러는 단일 프로세스에서
 * 순차 실행하므로, 호출 하나가 매달리면 그 뒤의 게시·DM·지표 수집이 전부 멈춘다.
 * 에러가 나지 않으니 로그도 남지 않아 "조용히 멈춘" 상태가 된다 — 게시 예정 시각이
 * 지나도 attempts 가 0 에 머무는 증상으로 실측됐다.
 */

/** 일반 API 호출(토큰 발급, 조회, 카드 생성 등). */
export const EXTERNAL_TIMEOUT_MS = 30_000;

/** 미디어 업로드·다운로드. 바이트가 커서 더 길게 둔다. */
export const MEDIA_TIMEOUT_MS = 120_000;

/**
 * 타임아웃이 걸린 fetch. 초과하면 어느 URL 에서 멈췄는지 메시지에 남긴다 —
 * TimeoutError 의 기본 문구("The operation was aborted")만으로는 원인을 못 찾는다.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = EXTERNAL_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new Error(`fetch timeout ${timeoutMs}ms: ${url}`);
    }
    throw error;
  }
}
