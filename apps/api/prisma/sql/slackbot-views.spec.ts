import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 슬랙봇 조회 뷰의 PII 차단 회귀 테스트.
 *
 * 스키마 드리프트는 이 뷰에서 사고로 이어지지 않는다 — 뷰가 allowlist 라
 * 새로 생긴 컬럼은 저절로 노출되지 않고, 뷰가 쓰는 컬럼을 지우면
 * 마이그레이션이 먼저 막힌다.
 *
 * 남는 위험은 사람의 실수 하나다: "봇이 전화번호도 알아야 한다"며 뷰에
 * PII 컬럼을 끼워 넣는 것. Postgres 는 이걸 막아주지 않으므로 여기서 막는다.
 */

const sql = readFileSync(join(__dirname, "slackbot-views.sql"), "utf8");

/** 주석(--)을 걷어낸 실제 SQL 본문. 주석에는 "뺀 것: phone ..." 같은 설명이 있다. */
const body = sql
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

/** 뷰에 절대 들어가면 안 되는 원본 컬럼들. */
const forbiddenColumns = [
  "email",
  "passwordHash",
  "phone",
  "birthDate",
  "nameKana",
  "lineUserId",
  "postalCode",
  "addressLine1",
  "addressLine2",
  "memo",
  "accountNumber",
  "accountHolder",
  "bankCode",
  "branchCode",
  "invoiceRegistrationNumber",
  "trackingNumber",
  "orderNumber",
  "metaAdCode",
  "userAgent",
  "handle",
];

/** 뷰를 만들면 안 되는 테이블 — 봇이 볼 이유가 없는 것들. */
const forbiddenTables = [
  "influencer_bank_accounts",
  "influencer_consents",
  "influencer_sessions",
  "admin_user_sessions",
  "influencer_memos",
];

describe("슬랙봇 뷰 PII 차단", () => {
  it.each(forbiddenColumns)("%s 컬럼을 노출하지 않는다", (column) => {
    expect(body).not.toContain(`"${column}"`);
  });

  it.each(forbiddenTables)("%s 테이블에 뷰를 만들지 않는다", (table) => {
    expect(body).not.toContain(`public.${table}`);
  });

  it("인플루언서 이름은 마스킹해서만 내보낸다", () => {
    // admin_users 뷰의 name 은 담당자 표시용이라 의도된 노출이다.
    // 검사 대상은 인플루언서 뷰 하나로 좁힌다.
    const influencerView = body.slice(
      body.indexOf("CREATE OR REPLACE VIEW botview.influencers AS"),
      body.indexOf("FROM public.influencers;"),
    );

    expect(influencerView).toContain("botview.mask_name(name) AS name_masked");
    expect(influencerView).not.toMatch(/^\s+name,\s*$/m);
  });

  it("차단 여부를 검사하는 최종 블록이 남아 있다", () => {
    // 권한을 주기만 하고 차단은 가정하던 구조에서 운영 PII 가 열린 적이 있다.
    // 이 검사가 사라지면 같은 사고가 조용히 재발한다.
    expect(body).toContain("has_table_privilege('slackbot_ro'");
    expect(body).toContain("RAISE EXCEPTION");
  });

  it("롤은 NOLOGIN NOINHERIT 로 생성된다", () => {
    // 관리형 Postgres 는 CREATE ROLE 을 트랜잭션 밖으로 전파한다 —
    // 중간에 실패해 롤만 남더라도 무해해야 한다.
    expect(body).toContain("CREATE ROLE slackbot_ro NOLOGIN NOINHERIT");
  });
});
