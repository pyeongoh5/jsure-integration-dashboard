import { z } from 'zod';

/**
 * 어드민 API 계약 (D-11) — 요청/응답의 단일 소스.
 * jwin-api는 Prisma 모델을 이 모양으로 매핑해 반환하고, admin-web은 `.parse()`로 받는다.
 * 날짜는 경계에서 ISO 문자열로 주고받는다.
 */

export const CampaignStatusSchema = z.enum(['SETUP', 'ACTIVE', 'PAUSED', 'ENDED']);
export const PrizeTypeSchema = z.enum(['PHYSICAL', 'CODE']);
export const VerificationStatusSchema = z.enum([
  'PENDING',
  'FOLLOW_FAILED',
  'REPOST_FAILED',
  'PASSED',
]);
export const FulfillmentStatusSchema = z.enum([
  'NOT_READY',
  'AWAITING_INFO',
  'READY',
  'DM_SENT',
  'SHIPPED',
  'FAILED',
]);

export const AdminBrandAccountStatusSchema = z.enum([
  'PENDING',         // xUserId 없음 (브랜드 승인 전)
  'CONNECTED',       // 연동됨, refresh 정상
  'NEEDS_RECONNECT', // refresh 실패 — 재연동 필요
]);

export const AdminBrandAccountSchema = z.object({
  id: z.string(),
  /** 브랜드 표시명 */
  label: z.string(),
  /** 참여 LP URL 조각: /c/{campaignSlug}/{slug} */
  slug: z.string(),
  logoUrl: z.string().nullable(),
  xUserId: z.string().nullable(),
  xUsername: z.string().nullable(),
  status: AdminBrandAccountStatusSchema,
  refreshFailCount: z.number().int(),
  accessTokenExpiresAt: z.string().nullable(),
  /** 이 브랜드가 참여 중인 캠페인 수 */
  campaignCount: z.number().int(),
  /** 브랜드에게 전달할(추가·재연동 공용) 연동 링크 */
  connectUrl: z.string(),
});
export type AdminBrandAccount = z.infer<typeof AdminBrandAccountSchema>;

export const AdminBrandAccountListSchema = z.object({
  accounts: z.array(AdminBrandAccountSchema),
});
export type AdminBrandAccountList = z.infer<typeof AdminBrandAccountListSchema>;

const BrandSlugSchema = z.string().regex(/^[a-z0-9-]+$/);

export const AdminBrandAccountCreateSchema = z.object({
  label: z.string().min(1),
  slug: BrandSlugSchema,
  logoUrl: z.string().url().nullable().optional(),
});
export type AdminBrandAccountCreate = z.infer<typeof AdminBrandAccountCreateSchema>;

export const AdminBrandAccountPatchSchema = z.object({
  label: z.string().min(1).optional(),
  slug: BrandSlugSchema.optional(),
  logoUrl: z.string().url().nullable().optional(),
});
export type AdminBrandAccountPatch = z.infer<typeof AdminBrandAccountPatchSchema>;

/**
 * GET /admin/campaigns — 시즌 목록 항목.
 * 경고(재연동 필요·게시 실패)는 참여 브랜드들에서 합산한다.
 */
export const AdminCampaignListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  /** 참여 브랜드 수 */
  brandCount: z.number().int(),
  entryCount: z.number().int(),
  /** 재연동이 필요한 참여 브랜드 수 */
  needsReconnectCount: z.number().int(),
  /** 게시 실패한 포스트 수 (F-1.5 운영 감지) */
  failedPostCount: z.number().int(),
});
export type AdminCampaignListItem = z.infer<typeof AdminCampaignListItemSchema>;

export const AdminCampaignListSchema = z.object({
  campaigns: z.array(AdminCampaignListItemSchema),
});
export type AdminCampaignList = z.infer<typeof AdminCampaignListSchema>;

/**
 * 게시에 실패한 포스트 한 건. 목록 화면의 "게시 실패 N건" 경고를 눌렀을 때
 * 원인을 그 자리에서 보여주기 위한 것이라, 건수만으로는 부족한 정보를 담는다.
 */
export const AdminFailedPostSchema = z.object({
  id: z.string(),
  brandCampaignId: z.string(),
  brandName: z.string(),
  dateJst: z.string(),
  scheduledAt: z.string(),
  attempts: z.number().int(),
  /** X API 가 돌려준 실패 사유. 기록 전 버전의 행은 null 일 수 있다. */
  lastError: z.string().nullable(),
});
export type AdminFailedPost = z.infer<typeof AdminFailedPostSchema>;

export const AdminFailedPostListSchema = z.object({
  failedPosts: z.array(AdminFailedPostSchema),
});
export type AdminFailedPostList = z.infer<typeof AdminFailedPostListSchema>;

/** POST /admin/campaigns (요청) — 시즌. 날짜는 ISO 문자열 */
export const AdminCampaignCreateSchema = z.object({
  name: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  startsAt: z.string(),
  endsAt: z.string(),
  /** 매일 게시 시각 (JST "HH:mm") — 시즌의 전 브랜드가 같은 시각에 게시된다 */
  dailyPostTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .default('11:00'),
  /** 시즌 LP 상단 키비주얼 이미지 */
  keyVisualUrl: z.string().url().nullable().optional(),
  /** 시즌 LP 브랜드 목록 영역의 배경 이미지 */
  listBackgroundUrl: z.string().url().nullable().optional(),
  /** 응모 페이지 하단 배너 썸네일 — 클릭 시 시즌 LP(브랜드 목록)로 이동 */
  thumbnailUrl: z.string().url().nullable().optional(),
});
export type AdminCampaignCreate = z.infer<typeof AdminCampaignCreateSchema>;

/** PATCH /admin/campaigns/:id (요청) — 시즌 */
export const AdminCampaignPatchSchema = AdminCampaignCreateSchema.partial();
export type AdminCampaignPatch = z.infer<typeof AdminCampaignPatchSchema>;

/** 시즌 상세의 참여 브랜드 행. */
export const AdminBrandCampaignListItemSchema = z.object({
  id: z.string(),
  status: CampaignStatusSchema,
  brandAccountId: z.string(),
  brandName: z.string(),
  brandSlug: z.string(),
  brandLogoUrl: z.string().nullable(),
  xUsername: z.string().nullable(),
  needsReconnect: z.boolean(),
  entryCount: z.number().int(),
  failedPostCount: z.number().int(),
});
export type AdminBrandCampaignListItem = z.infer<typeof AdminBrandCampaignListItemSchema>;

export const AdminBrandCampaignListSchema = z.object({
  brandCampaigns: z.array(AdminBrandCampaignListItemSchema),
});
export type AdminBrandCampaignList = z.infer<typeof AdminBrandCampaignListSchema>;

/** ① GET /admin/campaigns/:id — 시즌 + 참여 브랜드 목록 */
export const AdminCampaignDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  dailyPostTime: z.string(),
  keyVisualUrl: z.string().nullable().default(null),
  listBackgroundUrl: z.string().nullable().default(null),
  thumbnailUrl: z.string().nullable().default(null),
  brands: z.array(AdminBrandCampaignListItemSchema),
});
export type AdminCampaignDetail = z.infer<typeof AdminCampaignDetailSchema>;

/**
 * POST /admin/brand-campaigns (요청) — 브랜드를 시즌에 참여시킨다.
 * 게시 시간은 시즌이, 당첨 상한은 참여 편집 기본 탭이 갖는다 — 여기서는 브랜드 선택만.
 */
export const AdminBrandCampaignCreateSchema = z.object({
  campaignId: z.string(),
  brandAccountId: z.string(),
});
export type AdminBrandCampaignCreate = z.infer<typeof AdminBrandCampaignCreateSchema>;

/**
 * 기준 당첨확률의 상한. 소진 페이싱의 적용 확률 상한과 같은 값이다 — 기준이 이보다
 * 높으면 보정 배수의 유효 범위가 빈 구간이 된다.
 * 설계: docs/superpowers/specs/2026-10-24-jwin-instant-win-pacing-design.md
 */
export const MAX_WIN_PROBABILITY = 0.5;

/** PATCH /admin/brand-campaigns/:id (요청) — 게시 설정·결과화면·상태 전환 */
export const AdminBrandCampaignPatchSchema = z.object({
  status: CampaignStatusSchema.optional(),
  winProbability: z.number().min(0).max(MAX_WIN_PROBABILITY).optional(),
  /** 이벤트 규칙 가이드 URL — 포스트 본문에 텍스트 링크로 나간다 */
  rulesUrl: z.string().url().nullable().optional(),
  prUrl: z.string().url().nullable().optional(),
  /** LP 하단 브랜드 배너 (16:9 권장) — 클릭 시 prUrl 로 이동 */
  prBannerUrl: z.string().url().nullable().optional(),
  winMediaUrl: z.string().url().nullable().optional(),
  loseMediaUrl: z.string().url().nullable().optional(),
  dmTemplate: z.string().max(1000).nullable().optional(),
});
export type AdminBrandCampaignPatch = z.infer<typeof AdminBrandCampaignPatchSchema>;

/**
 * POST /admin/campaigns/:id/activate — 시즌 일괄 시작 (원자적).
 * SETUP 참여 전부가 발행 전 검증(D-14)을 통과할 때만 일괄 ACTIVE 로 전환한다.
 * 하나라도 미충족이면 아무것도 바꾸지 않고 브랜드별 사유를 돌려준다 (activated = 0).
 */
export const AdminCampaignActivateResponseSchema = z.object({
  /** 이번 호출로 ACTIVE 가 된 참여 수 */
  activated: z.number().int(),
  blockers: z
    .array(
      z.object({
        brandCampaignId: z.string(),
        brandName: z.string(),
        reasons: z.array(z.string()),
      }),
    )
    .default([]),
});
export type AdminCampaignActivateResponse = z.infer<typeof AdminCampaignActivateResponseSchema>;

/** 참여가 속한 시즌 요약 — 기간 판정과 화면 상단 표시에 쓴다. */
export const AdminCampaignSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
});
export type AdminCampaignSummary = z.infer<typeof AdminCampaignSummarySchema>;

/** GET /admin/brand-campaigns/:id — 참여 상세 (기존 캠페인 상세 자리) */
export const AdminBrandCampaignDetailSchema = z.object({
  id: z.string(),
  status: CampaignStatusSchema,
  /** 응모 1회당 기준 당첨확률 (0~0.5). 소진 페이싱이 여기에 보정 배수를 곱해 적용한다. */
  winProbability: z.number(),
  rulesUrl: z.string().nullable(),
  prUrl: z.string().nullable(),
  prBannerUrl: z.string().nullable(),
  winMediaUrl: z.string().nullable(),
  loseMediaUrl: z.string().nullable(),
  dmTemplate: z.string().nullable(),
  campaign: AdminCampaignSummarySchema,
  brandAccountId: z.string(),
  brandAccount: AdminBrandAccountSchema,
});
export type AdminBrandCampaignDetail = z.infer<typeof AdminBrandCampaignDetailSchema>;

/** GET /admin/campaigns/:id/metrics-export — 시즌 전체(브랜드×일자) 지표 CSV 용 */
export const AdminCampaignMetricsExportSchema = z.object({
  rows: z.array(
    z.object({
      brandName: z.string(),
      dateJst: z.string(),
      kind: z.enum(['BASELINE', 'DAILY']),
      followerCount: z.number().int(),
      repostCount: z.number().int().nullable(),
      likeCount: z.number().int().nullable(),
      replyCount: z.number().int().nullable(),
      impressionCount: z.number().int().nullable().default(null),
    }),
  ),
});
export type AdminCampaignMetricsExport = z.infer<typeof AdminCampaignMetricsExportSchema>;

/** 참여 지표 스냅샷 — BASELINE(첫 게시 직후) / DAILY(게시일 종료 00:00 JST) */
export const AdminMetricSnapshotSchema = z.object({
  dateJst: z.string(),
  kind: z.enum(['BASELINE', 'DAILY']),
  followerCount: z.number().int(),
  repostCount: z.number().int().nullable(),
  likeCount: z.number().int().nullable(),
  replyCount: z.number().int().nullable(),
  /** 노출 수 — 수집 도입(2026-10) 전 행과 BASELINE 은 null */
  impressionCount: z.number().int().nullable().default(null),
});
export type AdminMetricSnapshot = z.infer<typeof AdminMetricSnapshotSchema>;

/** GET /admin/brand-campaigns/:id/metrics — 날짜 오름차순 */
export const AdminBrandMetricsSchema = z.object({
  snapshots: z.array(AdminMetricSnapshotSchema),
  /** 고유 응모자 수 (기간 전체) */
  uniqueEntrants: z.number().int().default(0),
  /** 총 응모 수 */
  totalEntries: z.number().int().default(0),
});
export type AdminBrandMetrics = z.infer<typeof AdminBrandMetricsSchema>;

/** ② GET /admin/campaigns/:id/prizes */
export const AdminPrizeSchema = z.object({
  id: z.string(),
  type: PrizeTypeSchema,
  name: z.string(),
  totalQty: z.number().int(),
  /** 당첨 시 이 경품이 뽑힐 가중치이기도 하다 — 캠페인 전체 남은 수량 대비 비율. */
  remainingQty: z.number().int(),
  /** CODE 경품의 사용 가능한 코드 재고 수 (PHYSICAL은 0) */
  availableCodeCount: z.number().int(),
  /**
   * 상태별 코드 수 — 미사용(available)·할당(assigned)·발송(sent)·회수(revoked).
   * PHYSICAL 은 모두 0. default 는 이 필드를 아직 안 주는 구 API 대비.
   */
  codeStatusCounts: z
    .object({
      available: z.number().int(),
      assigned: z.number().int(),
      sent: z.number().int(),
      revoked: z.number().int(),
    })
    .default({ available: 0, assigned: 0, sent: 0, revoked: 0 }),
});
export type AdminPrize = z.infer<typeof AdminPrizeSchema>;
export type AdminPrizeCodeStatusCounts = AdminPrize['codeStatusCounts'];

export const AdminPrizeListSchema = z.object({ prizes: z.array(AdminPrizeSchema) });
export type AdminPrizeList = z.infer<typeof AdminPrizeListSchema>;

/**
 * 등록된 기프트코드 1건. 코드 원문은 DB 에 암호화 저장돼 있고, 이 응답에서만
 * 복호화해 내려간다 — 정정 화면에서 오기입을 확인할 수 있어야 하기 때문이다.
 */
export const AdminPrizeCodeSchema = z.object({
  id: z.string(),
  code: z.string(),
  status: z.enum(['AVAILABLE', 'ASSIGNED', 'SENT', 'REVOKED']),
  createdAt: z.string(),
});
export type AdminPrizeCode = z.infer<typeof AdminPrizeCodeSchema>;

export const AdminPrizeCodeListSchema = z.object({ codes: z.array(AdminPrizeCodeSchema) });
export type AdminPrizeCodeList = z.infer<typeof AdminPrizeCodeListSchema>;

/** ③ PATCH /admin/prizes/:id (요청) — 수량 정정 */
export const AdminPrizePatchSchema = z.object({
  name: z.string().min(1).optional(),
  totalQty: z.number().int().positive().optional(),
});
export type AdminPrizePatch = z.infer<typeof AdminPrizePatchSchema>;

/** ④ GET /admin/campaigns/:id/post-templates */
/**
 * 포스트 1건의 미디어 개수 한도. 캐러셀은 항상 2슬라이드(응모·규약)로 나가고,
 * 1장이면 같은 이미지를 두 슬라이드에 재사용하므로 2장이면 충분하다 —
 * 2번째 장은 규약 슬라이드 전용 이미지(선택)다.
 */
export const POST_MEDIA_MAX = 2;

/** 캐러셀 카드 헤드라인 최대 길이 — X website 카드 표시 한계 기준. */
export const CARD_TITLE_MAX = 70;

export const AdminPostTemplateSchema = z.object({
  id: z.string(),
  label: z.string(),
  bodyText: z.string(),
  /** @deprecated mediaUrls 로 대체. 구버전 API 응답 호환용. */
  mediaUrl: z.string().nullable(),
  /** 첨부 미디어 URL 목록 (최대 4장). default 는 이 필드를 아직 안 주는 구 API 대비. */
  mediaUrls: z.array(z.string()).default([]),
  /** 캐러셀 카드 헤드라인. 값이 있고 미디어 2장 이상이면 카드로 게시된다 (CAROUSEL_CARD.md) */
  cardTitle: z.string().nullable().default(null),
  /** 유효 기간. 입력받지 않고 시즌 기간이 그대로 들어간다 — 시즌 기간이 바뀌면 함께 갱신된다. */
  activeFrom: z.string(),
  activeTo: z.string(),
  /** 이미 게시에 사용됨 → 삭제 불가 */
  used: z.boolean(),
});
export type AdminPostTemplate = z.infer<typeof AdminPostTemplateSchema>;

export const AdminPostTemplateListSchema = z.object({
  postTemplates: z.array(AdminPostTemplateSchema),
});
export type AdminPostTemplateList = z.infer<typeof AdminPostTemplateListSchema>;

/** POST /admin/prizes (요청) — 서버 admin.ts prizeSchema 와 같은 모양 (F-1.3, F-7.3) */
export const AdminPrizeCreateSchema = z.object({
  campaignId: z.string(),
  type: PrizeTypeSchema,
  name: z.string().min(1),
  totalQty: z.number().int().positive(),
  /** CODE 경품: 엑셀 붙여넣기 원문(개행/탭/쉼표 구분). 코드 개수는 totalQty 와 같아야 한다 */
  codesText: z.string().optional(),
});
export type AdminPrizeCreate = z.infer<typeof AdminPrizeCreateSchema>;

/** POST /admin/post-templates (요청). 유효 기간은 서버가 시즌 기간으로 채운다. */
export const AdminPostTemplateCreateSchema = z
  .object({
    campaignId: z.string(),
    label: z.string().min(1),
    bodyText: z.string().min(1).max(500),
    mediaUrls: z.array(z.string().url()).max(POST_MEDIA_MAX).default([]),
    /**
     * 캐러셀 카드 헤드라인 — 필수.
     * 선택 입력이던 때는 비워 둔 소재가 조용히 일반 첨부 포스트로 나갔다(2026-12-17 실측).
     * 게시 형태가 입력 누락으로 갈리면 안 되므로 등록에서 막는다.
     */
    cardTitle: z.string().min(1).max(CARD_TITLE_MAX),
  })
  // 카드는 이미지가 있어야 성립 — 1장이면 두 슬라이드(응모·규약)에 재사용한다
  .refine((value) => value.mediaUrls.length >= 1, {
    message: '캐러셀 카드는 이미지가 1장 이상 필요합니다',
    path: ['cardTitle'],
  });
export type AdminPostTemplateCreate = z.infer<typeof AdminPostTemplateCreateSchema>;

/**
 * ⑥ PATCH /admin/post-templates/:id — 등록한 포스트 정정.
 * 전체 필드를 다시 보낸다(부분 갱신이 아니다) — 화면이 폼 값을 통째로 들고 있다.
 * mediaUrl 을 null 로 보내면 첨부를 제거한다.
 */
export const AdminPostTemplatePatchSchema = z
  .object({
    label: z.string().min(1),
    bodyText: z.string().min(1).max(500),
    mediaUrls: z.array(z.string().url()).max(POST_MEDIA_MAX).default([]),
    /** 등록과 같이 필수 — 정정으로 카드를 해제할 수 있으면 같은 사고가 난다 */
    cardTitle: z.string().min(1).max(CARD_TITLE_MAX),
  })
  .refine((value) => value.mediaUrls.length >= 1, {
    message: '캐러셀 카드는 이미지가 1장 이상 필요합니다',
    path: ['cardTitle'],
  });
export type AdminPostTemplatePatch = z.infer<typeof AdminPostTemplatePatchSchema>;

/** 당첨자 목록 항목 — 배송지 평문/암호문 없이 유무(hasShipping)만 노출 */
export const AdminWinnerSchema = z.object({
  id: z.string(),
  dateJst: z.string(),
  xUsername: z.string().nullable(),
  prizeName: z.string(),
  prizeType: PrizeTypeSchema,
  verification: VerificationStatusSchema,
  fulfillment: FulfillmentStatusSchema,
  hasShipping: z.boolean(),
  dmSentAt: z.string().nullable(),
  dmError: z.string().nullable(),
});
export type AdminWinner = z.infer<typeof AdminWinnerSchema>;

/**
 * 목록 필터. 서버(SQL)에서 거르고 커서로 페이징한다 — 화면이 전량 로드 후 거르면
 * 데이터가 늘었을 때 "보이는 목록 ≠ 실제 전체"가 되고 CSV가 조용히 일부만 담는다.
 * 값들이 파생 없는 raw enum이라 별도 판정 표는 두지 않는다.
 */
export const AdminWinnerFilterSchema = z.object({
  verification: VerificationStatusSchema.optional(),
  fulfillment: FulfillmentStatusSchema.optional(),
  prizeType: PrizeTypeSchema.optional(),
});
export type AdminWinnerFilter = z.infer<typeof AdminWinnerFilterSchema>;

export const ADMIN_WINNER_PAGE_SIZE = 50;

export const AdminWinnerListSchema = z.object({
  winners: z.array(AdminWinnerSchema),
  /** 다음 페이지 커서(마지막 항목 id). 더 없으면 null */
  nextCursor: z.string().nullable(),
});
export type AdminWinnerList = z.infer<typeof AdminWinnerListSchema>;

/** LP 배송지 입력 폼과 같은 모양 (public.ts shippingSchema) */
export const AdminShippingAddressSchema = z.object({
  postalCode: z.string(),
  prefecture: z.string(),
  address1: z.string(),
  address2: z.string().optional(),
  fullName: z.string(),
  /** 후리가나 — 도입(2026-10) 전 입력분에는 없다 */
  nameKana: z.string().optional(),
  phone: z.string(),
});
export type AdminShippingAddress = z.infer<typeof AdminShippingAddressSchema>;

/** ⑥ GET /admin/winners/:id/shipping — 복호화 배송지 (열람 감사 대상) */
export const AdminShippingSchema = z.object({
  winnerId: z.string(),
  shipping: AdminShippingAddressSchema.nullable(),
  shippingEnteredAt: z.string().nullable(),
});
export type AdminShipping = z.infer<typeof AdminShippingSchema>;

/**
 * CSV 내보내기 행 — 배송지 평문을 포함하므로 목록과 분리된 전용 엔드포인트로만 내려간다.
 * 필터에 걸린 **전체**를 담는다(현재 로드된 페이지가 아니라).
 */
export const AdminWinnerExportRowSchema = AdminWinnerSchema.extend({
  shipping: AdminShippingAddressSchema.nullable(),
});
export type AdminWinnerExportRow = z.infer<typeof AdminWinnerExportRowSchema>;

export const AdminWinnerExportSchema = z.object({
  rows: z.array(AdminWinnerExportRowSchema),
});
export type AdminWinnerExport = z.infer<typeof AdminWinnerExportSchema>;

/** GET /admin/campaigns/:id/stats — 통계 탭 */
export const AdminCampaignStatsSchema = z.object({
  campaignId: z.string(),
  brandName: z.string(),
  slug: z.string(),
  xUsername: z.string().nullable(),
  status: CampaignStatusSchema,
  startsAt: z.string(),
  endsAt: z.string(),
  entries: z.number().int(),
  winConfirmed: z.number().int(),
  winPendingToday: z.number().int(),
  /** 당첨됐지만 당일 내 검증을 못 끝낸 건. 재고는 이미 차감됨 (D-2 개정) */
  unfulfilledWins: z.number().int(),
  prizeStock: z.array(
    z.object({ name: z.string(), total: z.number().int(), remaining: z.number().int() }),
  ),
  failedPosts: z.number().int(),
  /** 실패한 게시의 일자·사유 (최근순) — 카드 숫자만으로는 원인 파악이 안 된다 */
  failedPostDetails: z
    .array(z.object({ dateJst: z.string(), lastError: z.string().nullable() }))
    .default([]),
  needsReconnect: z.boolean(),
});
export type AdminCampaignStats = z.infer<typeof AdminCampaignStatsSchema>;

/**
 * DELETE 전 영향도 — 참여를 지우면 함께 사라지는 데이터의 건수.
 * 응모·게시 이력이 있으면 어드민에게 한 번 더 확인받는 데 쓴다.
 */
export const AdminBrandCampaignDeleteImpactSchema = z.object({
  brandCampaignId: z.string(),
  campaignName: z.string(),
  brandName: z.string(),
  entryCount: z.number().int(),
  winnerCount: z.number().int(),
  /** 실제로 X 에 게시된 포스트 수 (게시 전 예약분은 제외) */
  postedCount: z.number().int(),
  prizeCount: z.number().int(),
  postTemplateCount: z.number().int(),
});
export type AdminBrandCampaignDeleteImpact = z.infer<
  typeof AdminBrandCampaignDeleteImpactSchema
>;

/** 시즌 삭제 영향도 — 참여 브랜드들의 데이터를 합산한다. */
export const AdminCampaignDeleteImpactSchema = z.object({
  campaignId: z.string(),
  name: z.string(),
  slug: z.string(),
  brandCount: z.number().int(),
  entryCount: z.number().int(),
  winnerCount: z.number().int(),
  postedCount: z.number().int(),
});
export type AdminCampaignDeleteImpact = z.infer<typeof AdminCampaignDeleteImpactSchema>;

/** ⑦ PATCH /admin/winners/:id/fulfillment (요청) */
export const AdminFulfillmentPatchSchema = z.object({
  fulfillment: FulfillmentStatusSchema,
});
export type AdminFulfillmentPatch = z.infer<typeof AdminFulfillmentPatchSchema>;
