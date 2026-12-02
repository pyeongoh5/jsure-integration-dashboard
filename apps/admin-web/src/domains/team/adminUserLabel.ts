/** 어드민 사용자 표시 라벨. 이름이 비어 있으면 이메일로 대체한다. */
export function adminUserLabel(user: { name: string | null; email: string }): string {
  return user.name || user.email;
}

/**
 * 담당자 표시 라벨 — 퇴사(정지)한 담당자는 꼬리표를 붙인다.
 * 담당 이력은 그대로 두므로, 이 꼬리표가 없으면 재직자와 구분되지 않는다.
 * 꼬리표는 번역이 필요해 호출부가 i18n 문자열을 넘긴다.
 */
export function campaignManagerLabel(
  manager: { name: string | null; email: string; inactive?: boolean },
  inactiveSuffix: string,
): string {
  const label = adminUserLabel(manager);
  return manager.inactive ? `${label} ${inactiveSuffix}` : label;
}
