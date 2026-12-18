import { describe, expect, it } from 'vitest';
import {
  AdminWinnerSchema,
  AdminCampaignDetailSchema,
  AdminBrandCampaignDetailSchema,
  AdminFulfillmentPatchSchema,
  AdminBrandAccountSchema,
  AdminBrandAccountCreateSchema,
  AdminPostTemplateCreateSchema,
} from './adminApi';

describe('어드민 응답 스키마', () => {
  it('당첨자 응답에 배송지 평문·암호문 필드가 없다', () => {
    const shape = Object.keys(AdminWinnerSchema.shape);
    expect(shape).not.toContain('encryptedShipping');
    expect(shape).not.toContain('shipping');
    expect(shape).toContain('hasShipping');
  });

  it('시즌 상세는 기간·게시 시각·참여 브랜드 목록을 갖는다 — 게시 시각은 시즌 소속', () => {
    const shape = Object.keys(AdminCampaignDetailSchema.shape);
    expect(shape).toContain('startsAt');
    expect(shape).toContain('brands');
    expect(shape).toContain('dailyPostTime');
  });

  it('참여 상세는 brandAccount·시즌 요약을 포함하고 connectUrl은 없다', () => {
    const shape = Object.keys(AdminBrandCampaignDetailSchema.shape);
    expect(shape).toContain('brandAccountId');
    expect(shape).toContain('brandAccount');
    expect(shape).toContain('campaign');
    expect(shape).not.toContain('connectUrl');
  });

  it('이행 상태 PATCH는 유효한 enum만 받는다', () => {
    expect(AdminFulfillmentPatchSchema.safeParse({ fulfillment: 'SHIPPED' }).success).toBe(true);
    expect(AdminFulfillmentPatchSchema.safeParse({ fulfillment: 'BOGUS' }).success).toBe(false);
  });
});

describe('AdminBrandAccount 계약', () => {
  it('연동 완료 계정을 파싱한다', () => {
    const parsed = AdminBrandAccountSchema.parse({
      id: 'acc1',
      label: '코카콜라 재팬',
      slug: 'coke-jp',
      logoUrl: null,
      xUserId: '123',
      xUsername: 'coke_jp',
      status: 'CONNECTED',
      refreshFailCount: 0,
      accessTokenExpiresAt: '2026-09-01T00:00:00.000Z',
      campaignCount: 3,
      connectUrl: 'http://localhost:8080/oauth/brand/start?accountId=acc1',
    });
    expect(parsed.status).toBe('CONNECTED');
  });

  it('대기 계정은 xUserId·토큰만료가 null이어도 파싱된다', () => {
    const parsed = AdminBrandAccountSchema.parse({
      id: 'acc2',
      label: '롯데(신규)',
      slug: 'lotte',
      logoUrl: null,
      xUserId: null,
      xUsername: null,
      status: 'PENDING',
      refreshFailCount: 0,
      accessTokenExpiresAt: null,
      campaignCount: 0,
      connectUrl: 'http://localhost:8080/oauth/brand/start?accountId=acc2',
    });
    expect(parsed.status).toBe('PENDING');
  });

  it('브랜드 생성 요청은 표시명과 slug 를 받는다', () => {
    const parsed = AdminBrandAccountCreateSchema.parse({ label: '롯데', slug: 'lotte' });
    expect(parsed.label).toBe('롯데');
    expect(parsed.slug).toBe('lotte');
  });

  it('slug 는 소문자·숫자·하이픈만 허용한다', () => {
    expect(
      AdminBrandAccountCreateSchema.safeParse({ label: '롯데', slug: '롯데' }).success,
    ).toBe(false);
  });

  it('시즌 상세는 참여 브랜드 목록을 파싱한다', () => {
    const detail = AdminCampaignDetailSchema.parse({
      id: 'camp-1',
      name: '9월 캠페인',
      slug: '2026-09',
      startsAt: '2026-09-01T00:00:00.000Z',
      endsAt: '2026-09-30T00:00:00.000Z',
      dailyPostTime: '11:00',
      brands: [
        {
          id: 'bc-1',
          status: 'ACTIVE',
          brandAccountId: 'acc1',
          brandName: '코카콜라 재팬',
          brandSlug: 'coke-jp',
          brandLogoUrl: null,
          xUsername: 'coke_jp',
          needsReconnect: false,
          entryCount: 12,
          failedPostCount: 0,
        },
      ],
    });
    expect(detail.brands[0]?.brandSlug).toBe('coke-jp');
  });
});

describe('소재 등록', () => {
  const base = {
    campaignId: 'camp-1',
    label: '1주차',
    bodyText: '본문 {{LP_URL}}',
    cardTitle: '応募する',
    mediaUrls: ['https://cdn.example.com/a.png'],
  };

  // 유효 기간은 입력받지 않는다 — 서버가 시즌 기간으로 채운다. 소재는 참여당 1개다.
  it('기간 없이 통과한다', () => {
    const result = AdminPostTemplateCreateSchema.safeParse(base);
    expect(result.success).toBe(true);
  });

  // 비워 둔 헤드라인이 조용히 일반 첨부 포스트가 되던 사고(2026-12-17) 재발 방지
  it('카드 헤드라인이 없으면 거절한다', () => {
    const { cardTitle: _omitted, ...withoutCardTitle } = base;
    expect(AdminPostTemplateCreateSchema.safeParse(withoutCardTitle).success).toBe(false);
    expect(AdminPostTemplateCreateSchema.safeParse({ ...base, cardTitle: '' }).success).toBe(false);
  });

  it('이미지가 한 장도 없으면 거절한다', () => {
    expect(AdminPostTemplateCreateSchema.safeParse({ ...base, mediaUrls: [] }).success).toBe(false);
  });

  it('이미지 2장도 통과한다 — 2번째가 규약 슬라이드가 된다', () => {
    expect(
      AdminPostTemplateCreateSchema.safeParse({
        ...base,
        mediaUrls: ['https://cdn.example.com/a.png', 'https://cdn.example.com/b.png'],
      }).success,
    ).toBe(true);
  });
});
