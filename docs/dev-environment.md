# 개발 서버 구축 체크리스트

`develop` 브랜치를 바라보는 개발 환경을 만드는 절차다. 운영과 플랫폼·빌드 방식을
그대로 맞춰 "개발에선 됐는데" 가 생기지 않게 한다.

| 구성 요소 | 호스팅 | 바라보는 브랜치 |
| --- | --- | --- |
| admin-web | Vercel (Preview) | `develop` |
| client-web | Vercel (Preview) | `develop` |
| API | Railway (dev 서비스) | `develop` |
| DB | Neon 개발 DB | 기존 것 그대로 |
| 파일 업로드 | Cloudflare R2 (개발 전용 버킷) | — |
| LINE | 개발용 채널 (로그인·메시징) | — |

Vercel 은 브랜치마다 **고정 URL** 을 발급한다 (`<project>-git-develop-<team>.vercel.app`).
배포할 때마다 바뀌는 난수 URL 과 달라서 CORS·LINE 콜백에 한 번만 등록하면 된다.
`vercel.json` 에 `main` 배포만 꺼져 있으므로 `develop` 은 추가 설정 없이 자동 배포된다.

---

## 1. Cloudflare R2 — 개발 전용 버킷

1. 버킷 2개 생성: `jsure-uploads-dev` (공개 자산), `jsure-private-dev` (제출물·인사이트)
2. API 토큰은 운영과 같은 것을 써도 되고, 버킷 단위로 분리해도 된다

퍼블릭 도메인은 설정하지 않는다. `R2_PUBLIC_BASE_URL` 이 비면 공개 자산도
presigned GET 으로 내려가며(`r2.service.ts` `publicUrl()` → null fallback),
운영도 현재 이 상태다 — 개발에만 다른 경로를 두면 "개발에선 됐는데" 가 생긴다.

받아 적을 값: `R2_ACCOUNT_ID`, 액세스 키 쌍

## 2. LINE Developers — 개발용 채널

운영 채널을 그대로 쓰면 개발 테스트 메시지가 실제 인플루언서에게 발송된다.
개발 DB 가 운영 복제본이라 위험이 크므로 반드시 분리한다.

1. **LINE Login 채널** 생성 → Callback URL 에 다음을 등록
   `https://<railway-dev-domain>/api/influencer-auth/line/callback`
2. **Messaging API 채널** 생성 → 채널 액세스 토큰 발급
   (API 가 push 만 하고 webhook 을 받지 않으므로 Webhook URL 설정은 필요 없다)
3. 두 채널의 ID·Secret·토큰을 받아 적는다

> 3번(Railway)에서 도메인이 정해지므로, 콜백 URL 등록은 Railway 생성 뒤에 해도 된다.

## 3. Railway — API dev 서비스

1. 기존 프로젝트에 **New Service → GitHub Repo** 로 같은 리포를 연결
2. Settings
   - Branch: `develop`
   - Root Directory: 비움(모노레포 루트)
   - Dockerfile Path: `apps/api/Dockerfile`
3. Networking → **Generate Domain** 으로 공개 도메인 발급 (예: `jsure-api-dev.up.railway.app`)
4. Variables 에 아래를 입력

```bash
# DB — 기존 Neon 개발 DB 를 그대로 쓴다
DATABASE_URL=            # -pooler 호스트
DIRECT_URL=              # -pooler 없는 호스트 (prisma migrate 전용)

# 인증 — 운영과 다른 비밀키를 쓴다. 같으면 개발 토큰이 운영에서도 통한다.
JWT_SECRET=              # 길고 임의의 문자열
JWT_EXPIRES_IN=15m
REFRESH_EXPIRES_DAYS=14
INFLUENCER_REFRESH_EXPIRES_DAYS=30

PORT=3000
NODE_ENV=production      # Dockerfile 기본값. 운영과 런타임 동작을 맞춘다.

# CORS — Vercel 브랜치 고정 URL 2개를 콤마로. 공백 없이.
CORS_ORIGIN=https://<admin-web>-git-develop-<team>.vercel.app,https://<client-web>-git-develop-<team>.vercel.app

# LINE 알림의 신청 페이지 링크에 쓰인다 → client-web 개발 주소
APP_BASE_URL=https://<client-web>-git-develop-<team>.vercel.app

# 이 API 의 공개 base URL (글로벌 prefix /api 포함)
API_PUBLIC_BASE_URL=https://<railway-dev-domain>/api

# LINE — 2번에서 만든 개발용 채널 값
LINE_LOGIN_CHANNEL_ID=
LINE_LOGIN_CHANNEL_SECRET=
LINE_LOGIN_CALLBACK_URL=https://<railway-dev-domain>/api/influencer-auth/line/callback
LINE_LOGIN_POST_LOGIN_REDIRECT=https://<client-web>-git-develop-<team>.vercel.app
LINE_LOGIN_SIGNUP_REDIRECT=https://<client-web>-git-develop-<team>.vercel.app/signup
LINE_MESSAGING_CHANNEL_ID=
LINE_MESSAGING_CHANNEL_SECRET=
LINE_MESSAGING_CHANNEL_ACCESS_TOKEN=

# R2 — 1번에서 만든 개발 전용 버킷
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=jsure-uploads-dev
R2_PRIVATE_BUCKET=jsure-private-dev
R2_ENDPOINT=
# 퍼블릭 도메인은 운영에도 없다. 비워 두면 공개 자산도 presigned GET 으로 내려간다.
R2_PUBLIC_BASE_URL=

# 메일 — 비우면 발송하지 않고 본문을 서버 로그에 남긴다. 개발은 비워 두길 권한다.
RESEND_API_KEY=
MAIL_FROM=J-SURE <dev@aposapo.com>
```

### LINE 발송 스위치 주의

`linePushAllowed()` 는 `NODE_ENV=production` 이면 **무조건 발송한다**.
위 설정대로면 개발 서버도 발송하는 상태이며, 개발용 채널이라 안전한 것이지
꺼져 있는 게 아니다. 운영 채널 토큰을 실수로 넣으면 즉시 실제 유저에게 나간다.

발송 자체를 막고 싶으면 `NODE_ENV=development` + `LINE_PUSH_ENABLED` 미설정으로 둔다
(이 경우 리마인더 크론은 로그만 남기고 건너뛴다).

### 마이그레이션

컨테이너 시작 명령이 `prisma migrate deploy && node dist/main.js` 라서
**배포할 때마다 마이그레이션이 자동 적용된다**. 개발 DB 에 미적용 마이그레이션이
있으면 첫 배포에서 함께 반영된다.

## 4. Vercel — Preview 환경변수

admin-web / client-web **두 프로젝트 각각** Settings → Environment Variables 에서
**Preview** 스코프로 추가한다 (Production 에는 건드리지 않는다).

| 키 | 값 |
| --- | --- |
| `VITE_API_BASE_URL` | `https://<railway-dev-domain>/api` |

- admin-web 은 J-WIN 화면을 쓸 때 `VITE_JWIN_API_BASE_URL` 도 필요하다. 쓰지 않으면 비워 둔다.
- client-web 의 `VITE_I18N_REGION` 은 `.env.production` 에 `jp` 로 있어 그대로 적용된다.
  개발에서 한국어로 보려면 Preview 스코프에 `VITE_I18N_REGION=kr` 을 추가한다.

환경변수를 추가한 뒤에는 **재배포해야 반영된다** (Vite 는 빌드 타임에 값을 굽는다).
Deployments → 해당 배포 → Redeploy.

## 5. 연결 확인

```bash
# API 생존 확인
curl -i https://<railway-dev-domain>/api/health   # 엔드포인트가 없으면 404 라도 응답이 오면 정상 기동

# CORS 확인 — Access-Control-Allow-Origin 헤더가 돌아와야 한다
curl -i -X OPTIONS https://<railway-dev-domain>/api/auth/login \
  -H "Origin: https://<admin-web>-git-develop-<team>.vercel.app" \
  -H "Access-Control-Request-Method: POST"
```

브라우저에서 admin-web 개발 URL 로 들어가 로그인되면 끝이다.
로그인 요청이 CORS 에러면 `CORS_ORIGIN` 의 오타(끝 슬래시·공백)를 먼저 의심한다.

---

## 운영 흐름

```
feature 브랜치 → develop (개발 서버에서 확인) → main (운영 배포)
```

- `develop` 에 머지하면 Vercel·Railway 가 동시에 갱신된다
- 개발 DB 는 운영 복제본이다. 스키마 변경은 `develop` 배포 시 자동 적용되므로,
  되돌리기 어려운 마이그레이션(컬럼 삭제 등)은 운영 반영 전에 여기서 먼저 검증한다
