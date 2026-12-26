-- 슬랙봇 조회 전용 스키마.
--
-- prisma 가 관리하는 public 스키마 밖에 둔다 — migrate dev 가 "모르는 객체"로 보고
-- DROP 구문을 끼워 넣는 사고를 막기 위해서다. 이 파일은 마이그레이션이 아니라
-- 손으로 실행하는 DDL 이며, 스키마가 바뀌면 이 파일도 같이 고쳐 다시 실행한다.
--
-- 두 가지 원칙:
--   1. PII 는 뷰에서 아예 빼둔다. 애플리케이션이나 프롬프트에서 거르면 한 줄로 뚫린다.
--      컬럼을 주지 않으면 뚫릴 구멍이 없다.
--   2. 컬럼 별칭은 snake_case 로 통일한다. 원본은 camelCase 라 SQL 에서 큰따옴표가
--      필요한데, 봇이 쓰는 SQL 에서 따옴표를 빠뜨리는 실패가 잦다.
--
-- 재실행 가능(idempotent)하다.
--
-- 실행법 — 비밀번호는 이 파일에 적지 않는다. 실행 시 주입한다.
--
--   read -rs -p 'slackbot_ro password: ' BOTPW && echo
--   psql "$DIRECT_URL" -v bot_password="$BOTPW" \
--     -f apps/api/prisma/sql/slackbot-views.sql
--   unset BOTPW
--
-- read -rs 는 입력을 화면에 찍지 않고, 쉘 히스토리에도 남기지 않는다.
-- 비밀번호에 URL 특수문자(# @ / : ? &)를 넣지 말 것 — 접속 문자열에서
-- 퍼센트 인코딩이 필요해져 사고가 난다.
--
-- psql 이 아닌 콘솔(Neon SQL Editor 등)에서는 \set / \gexec 가 동작하지 않는다.
-- 그때는 맨 아래 롤 생성 블록만 빼고 실행한 뒤, 아래 한 줄을 따로 실행할 것:
--
--   CREATE ROLE slackbot_ro LOGIN PASSWORD '실제비밀번호';

\set ON_ERROR_STOP on

-- -v 로 넘기지 않았을 때 빈 값으로 두고, 아래 가드가 잡게 한다.
\if :{?bot_password}
\else
  \set bot_password ''
\endif

-- 비밀번호를 안 넘기거나 약하면 여기서 멈춘다.
-- 특정 플레이스홀더 문자열과 비교하지 않는다: 찾아바꾸기로 치환하면 비교 대상까지
-- 함께 바뀌어 가드가 영구히 걸린다. 대신 형식을 본다 — 12자 이상 ASCII.
SELECT $guard$DO $$ BEGIN
  RAISE EXCEPTION '-v bot_password=... 로 비밀번호를 넘기세요 (12자 이상, ASCII 문자만).';
END $$;$guard$
WHERE length(:'bot_password') < 12 OR :'bot_password' ~ '[^ -~]'
\gexec

BEGIN;

-- 매번 통째로 다시 만든다. CREATE OR REPLACE VIEW 는 컬럼 추가만 되고 이름·순서·타입을
-- 바꾸면 실패하는데, 스키마가 바뀔 때마다 이 파일을 고쳐 재실행하는 게 일상 작업이라
-- 재실행이 항상 성공하는 편이 낫다. botview 에는 우리가 만든 뷰밖에 없고, 트랜잭션
-- 안이라 실패하면 원래 상태로 돌아간다.
DROP SCHEMA IF EXISTS botview CASCADE;
CREATE SCHEMA botview;
COMMENT ON SCHEMA botview IS
  '슬랙봇 조회 전용. PII 제외 읽기 전용 뷰만 둔다. 쓰기 금지.';

-- ---------------------------------------------------------------------------
-- 이름 마스킹
-- ---------------------------------------------------------------------------
-- 전체 이름은 PII 라 내보내지 않는다. 다만 "미제출자 3명"이라는 답만으로는 조치를
-- 할 수 없으므로, 첫 글자만 남긴 표기와 id 를 함께 준다 — id 로 어드민 화면을 열면
-- 권한이 있는 사람은 거기서 실명을 본다.
CREATE OR REPLACE FUNCTION botview.mask_name(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN value IS NULL OR value = '' THEN ''
    WHEN length(value) = 1 THEN value || '*'
    ELSE left(value, 1) || repeat('*', length(value) - 1)
  END
$$;

-- ---------------------------------------------------------------------------
-- 캠페인
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW botview.campaigns AS
SELECT
  id,
  category,
  title,
  tags,
  "publishState"      AS publish_state,
  "audienceMode"      AS audience_mode,
  "managerIds"        AS manager_ids,
  "rewardType"        AS reward_type,
  "rewardJpy"         AS reward_jpy,
  "surveyId"          AS survey_id,
  "recruitStartAt"    AS recruit_start_at,
  "recruitEndAt"      AS recruit_end_at,
  "closedAt"          AS closed_at,
  "hiddenAt"          AS hidden_at,
  "postingPeriodDays" AS posting_period_days,
  "insightPeriodDays" AS insight_period_days,
  "publishStartAt"    AS publish_start_at,
  "publishEndAt"      AS publish_end_at,
  "orderPeriodDays"   AS order_period_days,
  "productSummary"    AS product_summary,
  "createdAt"         AS created_at,
  "updatedAt"         AS updated_at
FROM public.campaigns
WHERE "deletedAt" IS NULL;

COMMENT ON VIEW botview.campaigns IS
  '캠페인. 논리 삭제된 건은 제외. recruit_end_at = 모집 마감, publish_end_at = 게시(투고) 기간 종료.';

CREATE OR REPLACE VIEW botview.campaign_recruits AS
SELECT
  id,
  "campaignId"      AS campaign_id,
  "subType"         AS sub_type,
  "minFollowers"    AS min_followers,
  "recruitCount"    AS recruit_count,
  "rewardJpy"       AS reward_jpy,
  "subTypeOptions"  AS sub_type_options,
  "insightRequired" AS insight_required,
  "isRequired"      AS is_required,
  "productPriceJpy" AS product_price_jpy
FROM public.campaign_recruits;

COMMENT ON VIEW botview.campaign_recruits IS
  '캠페인의 서브타입별 모집 정원·보수. recruit_count 합이 캠페인 총 정원이다.';

-- ---------------------------------------------------------------------------
-- 인플루언서 (PII 제거)
-- ---------------------------------------------------------------------------
-- 뺀 것: email, passwordHash, lineUserId, phone, birthDate, nameKana,
--        postalCode, city, addressLine1, addressLine2, memo
-- 남긴 것: prefecture(도도부현/시도 단위는 지역 분포 분석에 필요하고 개인 특정 불가)
CREATE OR REPLACE VIEW botview.influencers AS
SELECT
  id,
  botview.mask_name(name) AS name_masked,
  status,
  "addressCountry" AS address_country,
  prefecture,
  ("flaggedAt" IS NOT NULL) AS is_flagged,
  "flaggedAt"      AS flagged_at,
  "createdAt"      AS created_at
FROM public.influencers;

COMMENT ON VIEW botview.influencers IS
  '인플루언서. 연락처·주소·생년월일은 노출하지 않는다. 실명 대신 name_masked 와 id 만 제공 — 실명이 필요하면 id 로 어드민 화면에서 확인할 것.';

CREATE OR REPLACE VIEW botview.influencer_sns_accounts AS
SELECT
  id,
  "influencerId"  AS influencer_id,
  "snsType"       AS sns_type,
  "followerCount" AS follower_count
FROM public.influencer_sns_accounts;

COMMENT ON VIEW botview.influencer_sns_accounts IS
  'SNS 채널별 팔로워 수. 계정 핸들은 개인 식별자라 노출하지 않는다.';

CREATE OR REPLACE VIEW botview.influencer_withdrawals AS
SELECT
  id,
  "influencerId" AS influencer_id,
  reason,
  decision,
  "requestedAt"  AS requested_at,
  "decidedAt"    AS decided_at
FROM public.influencer_withdrawals;

COMMENT ON VIEW botview.influencer_withdrawals IS
  '탈퇴 신청. decision = PENDING 이 처리 대기 건이다. 사유 상세(자유 입력)는 제외.';

-- ---------------------------------------------------------------------------
-- 응모
-- ---------------------------------------------------------------------------
-- 뺀 것: trackingNumber(송장번호로 배송지 조회가 가능하다), orderNumber, metaAdCode,
--        rejectReason/cancelReasonDetail(자유 입력이라 PII 가 섞일 수 있다)
CREATE OR REPLACE VIEW botview.campaign_applications AS
SELECT
  id,
  "campaignId"   AS campaign_id,
  "influencerId" AS influencer_id,
  "subTypes"     AS sub_types,
  status,
  "rewardOverrideJpy" AS reward_override_jpy,
  "appliedAt"    AS applied_at,
  "reviewedAt"   AS reviewed_at,
  "trackingCarrier" AS tracking_carrier,
  "shippedAt"    AS shipped_at,
  "deliveredAt"  AS delivered_at,
  "receivedAt"   AS received_at,
  "completedAt"  AS completed_at,
  "actualPaymentJpy"  AS actual_payment_jpy,
  "orderSubmittedAt"  AS order_submitted_at,
  "reviewSubmittedAt" AS review_submitted_at,
  "submissionReviewStatus" AS submission_review_status,
  "submissionReviewedAt"   AS submission_reviewed_at,
  "cancelReasonCategory"   AS cancel_reason_category,
  "createdAt" AS created_at,
  "updatedAt" AS updated_at
FROM public.campaign_applications;

COMMENT ON VIEW botview.campaign_applications IS
  '캠페인 응모. 배송 송장번호·주문번호·자유 입력 사유는 제외. received_at 이후 캠페인.posting_period_days 가 투고 기한 계산 기준이다.';

CREATE OR REPLACE VIEW botview.submitted_posts AS
SELECT
  id,
  "applicationId" AS application_id,
  "subType"       AS sub_type,
  url,
  "submittedAt"   AS submitted_at,
  "insightLikes"    AS insight_likes,
  "insightComments" AS insight_comments,
  "insightShares"   AS insight_shares,
  "insightReposts"  AS insight_reposts,
  "insightSaves"    AS insight_saves,
  "insightViews"    AS insight_views,
  "insightReach"    AS insight_reach,
  "insightProfileViews" AS insight_profile_views,
  "insightSubmittedAt"  AS insight_submitted_at
FROM public.submitted_posts;

COMMENT ON VIEW botview.submitted_posts IS
  '투고된 게시물과 인사이트 지표. insight_submitted_at 이 null 이면 인사이트 미제출.';

-- ---------------------------------------------------------------------------
-- 정산
-- ---------------------------------------------------------------------------
-- 계좌 스냅샷 컬럼(bankCode/accountNumber/accountHolder 등)은 통째로 제외한다.
-- influencer_bank_accounts 테이블에는 뷰를 아예 만들지 않는다.
CREATE OR REPLACE VIEW botview.settlements AS
SELECT
  id,
  "applicationId"    AS application_id,
  "amountJpy"        AS amount_jpy,
  "rewardAmountJpy"  AS reward_amount_jpy,
  "productRefundJpy" AS product_refund_jpy,
  status,
  "createdAt"   AS created_at,
  "completedAt" AS completed_at
FROM public.settlements;

COMMENT ON VIEW botview.settlements IS
  '정산 금액과 상태. 계좌 정보는 일절 노출하지 않는다. status = PENDING 이 지급 대기.';

-- ---------------------------------------------------------------------------
-- 어드민 (담당자 표시용 최소 정보)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW botview.admin_users AS
SELECT
  id,
  name,
  status
FROM public.admin_users;

COMMENT ON VIEW botview.admin_users IS
  '어드민 계정. campaigns.manager_ids 를 사람 이름으로 풀 때 쓴다. 이메일은 제외.';

-- ---------------------------------------------------------------------------
-- 조회 전용 롤
-- ---------------------------------------------------------------------------
-- 비밀번호는 파일에 적지 않는다 — 실행 시 psql 변수로 주입한다(맨 위 실행법 참고).
-- 애플리케이션에서 SQL 을 파싱해 DROP 을 막는 짓은 하지 않는다 — 이 롤에 쓰기 권한이
-- 없으면 DB 가 이미 막는다.
--
-- 롤이 이미 있으면 아무것도 하지 않는다(비밀번호를 덮어쓰지 않는다).
-- 나중에 바꾸려면: ALTER ROLE slackbot_ro PASSWORD '새비밀번호';
-- NOLOGIN·NOINHERIT 로 태어난다. 접속 허용은 맨 마지막, 모든 검사를 통과한 뒤에만.
--
-- 관리형 Postgres(Neon 등)는 CREATE ROLE 을 트랜잭션 밖으로 전파한다 — 스크립트가
-- 중간에 실패해 롤백돼도 롤은 살아남는다. 실제로 그렇게 남은 롤이 소유자 권한을
-- 상속한 채 운영 데이터를 열어버린 적이 있다. 그래서 "실패하면 아무것도 안 남는다"에
-- 기대지 않고, "남더라도 무해하다"로 설계한다.
SELECT format('CREATE ROLE slackbot_ro NOLOGIN NOINHERIT PASSWORD %L', :'bot_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'slackbot_ro')
\gexec

-- 이미 있던 롤로 재실행하는 경우에도 같은 상태에서 출발시킨다.
ALTER ROLE slackbot_ro NOLOGIN NOINHERIT;

-- ★ 상속 경로 차단 — 이게 빠지면 나머지가 전부 무의미하다.
-- 관리형 Postgres 는 새로 만든 롤에 소유자 롤(Neon 의 neondb_owner 등)을 자동으로
-- 부여하는 경우가 있다. 그러면 테이블에 직접 GRANT 가 없어도 상속으로 전부 읽힌다.
-- 실제로 이 구멍 때문에 운영 데이터가 열린 적이 있다. REVOKE ... FROM slackbot_ro 는
-- 직접 부여분만 건드리므로 상속은 막지 못한다 — 멤버십 자체를 떼야 한다.
DO $$
DECLARE granted record;
BEGIN
  FOR granted IN
    SELECT g.rolname
    FROM pg_auth_members m
    JOIN pg_roles g   ON g.oid = m.roleid
    JOIN pg_roles mem ON mem.oid = m.member
    WHERE mem.rolname = 'slackbot_ro'
  LOOP
    EXECUTE format('REVOKE %I FROM slackbot_ro', granted.rolname);
    RAISE NOTICE '상속 롤 해제: %', granted.rolname;
  END LOOP;
END
$$;


-- public 스키마에는 접근할 수 없다. 뷰는 소유자 권한으로 실행되므로(security_invoker
-- 기본값 false) 원본 테이블 권한 없이도 뷰 조회는 된다.
--
-- 아래 REVOKE 는 방어적 중복이다 — 새로 만든 롤은 public 테이블에 애초에 아무 권한이
-- 없고, 스키마 USAGE 만으로는 테이블을 못 읽는다. 실질 통제는 "botview 에만 SELECT
-- 부여 + default_transaction_read_only" 쪽이다.
-- 관리형 Postgres(Neon 등)에서는 public 스키마 소유자가 접속 계정이 아니라서 이
-- REVOKE 가 권한 부족으로 실패할 수 있다. 그 실패가 전체 트랜잭션을 되돌리면
-- 뷰까지 날아가므로, 여기서만 예외를 삼킨다.
DO $$
BEGIN
  BEGIN
    EXECUTE 'REVOKE ALL ON SCHEMA public FROM slackbot_ro';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM slackbot_ro';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'public 스키마 REVOKE 생략(소유자 아님) — botview 전용 GRANT 로 통제한다.';
  END;
END
$$;

GRANT USAGE ON SCHEMA botview TO slackbot_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA botview TO slackbot_ro;
GRANT EXECUTE ON FUNCTION botview.mask_name(text) TO slackbot_ro;

-- 앞으로 botview 에 추가되는 뷰도 자동으로 읽기 권한을 받는다.
ALTER DEFAULT PRIVILEGES IN SCHEMA botview GRANT SELECT ON TABLES TO slackbot_ro;

-- 슬랙 MCP 툴 호출은 60초를 넘기면 중단된다. 그보다 낮게 잡아 DB 쪽에서 먼저 끊는다.
ALTER ROLE slackbot_ro SET statement_timeout = '20s';
ALTER ROLE slackbot_ro SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE slackbot_ro SET default_transaction_read_only = on;
ALTER ROLE slackbot_ro SET search_path = botview;

-- ---------------------------------------------------------------------------
-- 최종 검사 — 차단을 가정하지 않고 확인한다
-- ---------------------------------------------------------------------------
-- 여기까지 왔다는 건 "권한을 줬다"는 뜻일 뿐, "못 읽는다"는 보장이 아니다.
-- 상속·PUBLIC 부여·기본 권한 등 경로가 여러 개라 환경마다 다르게 샌다.
-- 실제로 읽히는지 직접 보고, 읽히면 예외를 던져 트랜잭션을 통째로 되돌린다.
-- → "스크립트는 성공했는데 실은 뚫려 있다"가 구조적으로 불가능해진다.
DO $$
DECLARE leaked text;
BEGIN
  SELECT string_agg(format('%s.%s', n.nspname, c.relname), ', ' ORDER BY c.relname)
  INTO leaked
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'v', 'm', 'p', 'f')
    AND has_table_privilege('slackbot_ro', c.oid, 'SELECT');

  IF leaked IS NOT NULL THEN
    RAISE EXCEPTION
      'slackbot_ro 가 public 원본 테이블을 읽을 수 있습니다 — 전부 롤백합니다. 유출 경로: %',
      left(leaked, 500);
  END IF;
END
$$;

-- 반대 방향도 확인: botview 는 읽을 수 있어야 한다.
DO $$
BEGIN
  IF NOT has_table_privilege('slackbot_ro', 'botview.campaigns', 'SELECT') THEN
    RAISE EXCEPTION 'slackbot_ro 가 botview 를 읽지 못합니다 — GRANT 가 적용되지 않았습니다.';
  END IF;
END
$$;

-- 모든 검사를 통과했다. 이제서야 접속을 허용한다.
-- 이 줄에 도달하지 못하면 롤은 NOLOGIN 인 채로 남아 아무 해도 끼치지 못한다.
ALTER ROLE slackbot_ro LOGIN;

COMMIT;
