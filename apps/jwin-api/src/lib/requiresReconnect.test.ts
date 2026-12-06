import { describe, expect, it } from 'vitest';
import { requiresReconnect } from './tokens';
import { XApiError } from './x-api';

describe('requiresReconnect', () => {
  it('400 invalid_grant 은 재연동 대상 — 만료·회전된 refresh token 의 실제 응답', () => {
    const error = new XApiError(400, { error: 'invalid_grant' }, 'token exchange failed');
    expect(requiresReconnect(error)).toBe(true);
  });

  it('401·403 도 재연동 대상', () => {
    expect(requiresReconnect(new XApiError(401, null))).toBe(true);
    expect(requiresReconnect(new XApiError(403, null))).toBe(true);
  });

  it('5xx 는 일시적 장애라 재연동 대상이 아니다', () => {
    expect(requiresReconnect(new XApiError(500, null))).toBe(false);
    expect(requiresReconnect(new XApiError(503, null))).toBe(false);
  });

  it('네트워크 오류·타임아웃은 재연동 대상이 아니다', () => {
    expect(requiresReconnect(new Error('fetch timeout 30000ms: https://api.x.com/2/oauth2/token'))).toBe(
      false,
    );
  });
});
