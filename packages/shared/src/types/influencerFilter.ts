import { z } from "zod";
import { GenderFilterSchema, SnsAccountSubTypeSchema } from "./influencer.js";
import type { SnsAccountSubType } from "./influencer.js";
import { ResidenceSchema } from "./residence.js";

/** 인플루언서 목록의 탈퇴 상태 필터 값. */
export const WithdrawalFilterSchema = z.enum(["PENDING", "APPROVED"]);
export type WithdrawalFilter = z.infer<typeof WithdrawalFilterSchema>;

/** 인플루언서 관리 목록·CSV 내보내기·일괄 발송 후보가 함께 쓰는 필터 조건. */
export const InfluencerFilterSchema = z.object({
  /** 선택한 채널 중 하나라도 계정을 보유하면 포함(OR 매칭). 빈 배열이면 전체. */
  snsTypes: z.array(SnsAccountSubTypeSchema).default([]),
  /**
   * 어드민 관리 태그 id. 선택한 태그를 모두 보유해야 포함(AND 매칭) — 후보를
   * 좁혀가는 용도라서다. 라벨이 아니라 id 인 이유는 라벨에 콤마가 들어가면
   * 쿼리스트링 직렬화가 깨지고, 라벨을 고치면 저장된 URL 이 죽기 때문.
   */
  tagIds: z.array(z.string()).default([]),
  /**
   * 팔로워 합계 하한. 합계 대상은 선택한 채널(snsTypes) 계정이라, 채널을 하나도
   * 고르지 않았으면 기준이 서지 않아 무시한다. null·0 이면 하한 없음.
   */
  minFollowers: z.number().int().nonnegative().nullable().default(null),
  /** 배송지 기준 거주지. null 이면 전체. 판정 규칙은 residenceOf. */
  residence: ResidenceSchema.nullable().default(null),
  /** 성별. null 이면 전체. UNSET 은 성별을 아직 입력하지 않은 회원. */
  gender: GenderFilterSchema.nullable().default(null),
  /** 이름·이메일·SNS 핸들 부분일치 검색어. */
  query: z.string().default(""),
  /**
   * 탈퇴 처리 상태. null 이면 전체(신청 이력 없는 회원 포함).
   * 두 값만 두는 이유: 대기 건은 인플루언서당 1개뿐이고 승인은 종착점이라,
   * "그런 신청이 하나라도 있는가"가 곧 "현재 그 상태인가"와 같다. 반려는
   * 이후 재신청으로 덮이므로 같은 판정이 성립하지 않아 필터로 두지 않는다.
   */
  withdrawal: WithdrawalFilterSchema.nullable().default(null),
});
export type InfluencerFilter = z.infer<typeof InfluencerFilterSchema>;

export const EMPTY_INFLUENCER_FILTER: InfluencerFilter =
  InfluencerFilterSchema.parse({});

/** 필터를 쿼리스트링 파라미터로 직렬화. 파싱은 parseInfluencerFilterParams. */
export function influencerFilterToParams(
  filter: InfluencerFilter,
): Record<string, string> {
  const params: Record<string, string> = {};
  if (filter.snsTypes.length > 0) params.sns = filter.snsTypes.join(",");
  if (filter.tagIds.length > 0) params.tags = filter.tagIds.join(",");
  if (filter.minFollowers !== null) {
    params.minFollowers = String(filter.minFollowers);
  }
  if (filter.residence) params.residence = filter.residence;
  if (filter.gender) params.gender = filter.gender;
  if (filter.query.trim()) params.q = filter.query.trim();
  if (filter.withdrawal) params.withdrawal = filter.withdrawal;
  return params;
}

/**
 * 목록 정렬. null 이면 기본 정렬(가입일 최신순). 팔로워 합계 기준은 minFollowers 와
 * 같고, 마찬가지로 채널(snsTypes)을 고른 상태에서만 적용된다.
 */
export const InfluencerSortSchema = z.enum(["FOLLOWERS_DESC", "FOLLOWERS_ASC"]);
export type InfluencerSort = z.infer<typeof InfluencerSortSchema>;

/** 쿼리스트링의 정렬 값 복원. 알 수 없는 값이면 기본 정렬. */
export function parseInfluencerSortParam(raw: unknown): InfluencerSort | null {
  const parsed = InfluencerSortSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function splitList(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

/** 쿼리스트링에서 필터 복원. 알 수 없는 값은 조용히 버린다(필터를 좁히지 않는 쪽이 안전). */
export function parseInfluencerFilterParams(
  raw: Record<string, unknown>,
): InfluencerFilter {
  const minFollowers = Number(raw.minFollowers);
  return InfluencerFilterSchema.parse({
    snsTypes: splitList(raw.sns).filter(
      (value): value is SnsAccountSubType =>
        SnsAccountSubTypeSchema.safeParse(value).success,
    ),
    tagIds: splitList(raw.tags),
    minFollowers:
      Number.isFinite(minFollowers) && minFollowers >= 0
        ? Math.floor(minFollowers)
        : null,
    residence: ResidenceSchema.safeParse(raw.residence).success
      ? raw.residence
      : null,
    gender: GenderFilterSchema.safeParse(raw.gender).success
      ? raw.gender
      : null,
    query: typeof raw.q === "string" ? raw.q : "",
    withdrawal: WithdrawalFilterSchema.safeParse(raw.withdrawal).success
      ? raw.withdrawal
      : null,
  });
}
