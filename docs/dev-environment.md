# 개발 서버 구축 체크리스트

`develop` 브랜치를 바라보는 개발 환경을 만드는 절차다. 운영과 플랫폼·빌드 방식을
그대로 맞춰 "개발에선 됐는데" 가 생기지 않게 한다.

| 구성 요소 | 호스팅 | 바라보는 브랜치 |
| --- | --- | --- |
| admin-web | Vercel (Preview) | `develop` |
| client-web | Vercel (Preview) | `develop` |
| API | Railway (dev 서비스) | `develop` |
| DB | Neon 개발 DB | 기존 것 그대로 |
| 파일 업로드 | Cloudflare R2 (운영 버킷 공유) | — |
| LINE | 로그인은 운영 채널 공유, 발송은 차단 | — |

Vercel 은 브랜치마다 **고정 URL** 을 발급한다 (`<project>-git-develop-<team>.vercel.app`).
배포할 때마다 바뀌는 난수 URL 과 달라서 CORS·LINE 콜백에 한 번만 등록하면 된다.
`vercel.json` 에 `main` 배포만 꺼져 있으므로 `develop` 은 추가 설정 없이 자동 배포된다.

---

## 1. Cloudflare R2 — 운영 버킷을 그대로 쓴다

개발 DB 는 운영 복제본이라 objectKey 가 운영 버킷 기준이다. 개발 전용 버킷을 쓰면
객체가 없어 이미지가 전부 깨지므로, 운영 버킷을 공유한다.

안전한 근거는 두 가지다.

- 업로드 키가 전부 `randomUUID()` 기반(`campaigns/<uuid>.png`)이라 기존 객체를
  덮어쓸 수 없다
- `r2.service.ts` 의 `deleteObject()` 는 **호출하는 곳이 없다**. 첨부 삭제는 DB 행만
  지우고 객체는 남긴다

즉 개발에서 운영 버킷에 생기는 일은 새 객체가 추가되는 것뿐이다. 이 전제가 깨지는
변경(삭제 호출 추가, 키를 결정적으로 생성)을 넣는다면 그때 버킷을 분리해야 한다.

받아 적을 값: 운영 서비스의 `R2_*` 전부 (버킷명 포함)

### 버킷 CORS 에 개발 URL 추가 (빠뜨리면 업로드만 실패한다)

업로드는 브라우저가 presigned URL 로 **R2 에 직접 PUT** 한다. 그래서 API 의
`CORS_ORIGIN` 과 별개로 **버킷 쪽 CORS** 에도 개발 URL 이 있어야 한다. 빠뜨리면
`presign` 은 201 로 성공하는데 이어지는 PUT 만 CORS 에러로 죽어, 화면에는
"アップロード中にエラーが発生しました" 만 뜬다.

Cloudflare 대시보드 → R2 → `jsure-uploads` → **Settings → CORS Policy** 에
client-web·admin-web 의 개발 고정 URL 을 `AllowedOrigins` 로 추가한다
(`jsure-private` 도 같은 값으로).

```json
{
  "AllowedOrigins": ["https://<client-web>-git-develop-<team>.vercel.app"],
  "AllowedMethods": ["GET", "PUT", "HEAD"],
  "AllowedHeaders": ["content-type"],
  "MaxAgeSeconds": 3600
}
```

등록됐는지는 프리플라이트로 바로 확인된다 — `204` + `Access-Control-Allow-Origin`
이 돌아와야 한다. `403` 이면 아직 목록에 없는 것이다.

```bash
curl -s -i -X OPTIONS \
  -H "Origin: https://<client-web>-git-develop-<team>.vercel.app" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: content-type" \
  "https://<account-id>.r2.cloudflarestorage.com/jsure-uploads/probe" \
  | grep -iE "^HTTP|^access-control"
```

API 토큰에는 버킷 설정 권한이 없어 `GetBucketCors`/`PutBucketCors` 가 모두
`AccessDenied` 다. 대시보드에서만 바꿀 수 있다.

## 2. LINE Login — 운영 채널에 개발 콜백 추가

로그인은 운영 채널을 그대로 쓰고, **메시지 발송만 끈다**. 개발 채널을 따로 만들지
않아도 되고 `NODE_ENV` 를 건드리지 않아 운영과 런타임이 같다.

발송이 막히는 근거는 `line-messaging.service.ts` `resolveToken()` 이다 —
`LINE_MESSAGING_*` 3개가 모두 비면 토큰을 만들 수 없어 "LINE messaging token not
configured; skipping push" 로그만 남기고 건너뛴다. 보낼 토큰 자체가 없으므로
환경 스위치를 잘못 켜도 발송되지 않는다.

LINE Developers → 운영 Login 채널 → **LINE Login 탭 → Callback URL** 에
아래 한 줄을 **추가**한다.

```
https://<railway-dev-domain>/api/influencer-auth/line/callback
```

> Callback URL 은 줄바꿈으로 여러 개를 받는 허용 목록이다. 기존 운영 주소를
> 덮어쓰면 LINE 이 운영의 redirect_uri 를 거절해(400) 실제 인플루언서가 로그인할
> 수 없게 된다. 반드시 **새 줄로 추가**하고, 저장 후 운영 로그인이 여전히 되는지
> 확인한다. 덮어썼더라도 기존 주소를 다시 추가하면 즉시 복구된다.

채널이 Developing 상태라면 Roles 탭에 Tester 로 등록된 계정만 로그인된다 —
개발 서버에는 오히려 안전장치다. Published 로 바꾸는 것은 되돌릴 수 없으니 하지 않는다.

LINE 알림 흐름(문구·발송 타이밍)은 개발에서 확인할 수 없다. 필요해지면 그때
Messaging 채널만 따로 만들어 `LINE_MESSAGING_*` 를 채우면 되고, 다른 설정은
건드릴 필요가 없다.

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

# 이 API 의 공개 base URL (글로벌 prefix /api 포함).
# J-WIN 미디어 업로드에서만 쓰이며 운영에는 아직 설정돼 있지 않다 — 없으면 그
# 경로만 500 이 나고 다른 업로드는 영향이 없다. 넣어 두면 기능을 켤 때 그냥 돈다.
API_PUBLIC_BASE_URL=https://<railway-dev-domain>/api

# LINE 로그인 — 운영 채널과 같은 값
LINE_LOGIN_CHANNEL_ID=
LINE_LOGIN_CHANNEL_SECRET=
LINE_LOGIN_CALLBACK_URL=https://<railway-dev-domain>/api/influencer-auth/line/callback
# 로그인·가입 모두 client-web 의 /auth/line-return 이 받는다 (LineReturn.tsx 가
# signup_token / line_access_token 쿼리를 보고 갈라진다). 운영값에서 호스트만 바꾼다.
LINE_LOGIN_POST_LOGIN_REDIRECT=https://<client-web>-git-develop-<team>.vercel.app/auth/line-return
LINE_LOGIN_SIGNUP_REDIRECT=https://<client-web>-git-develop-<team>.vercel.app/auth/line-return
# LINE 발송 — 셋 다 비워 둔다. 토큰이 없어 push 를 건너뛴다.
LINE_MESSAGING_CHANNEL_ID=
LINE_MESSAGING_CHANNEL_SECRET=
LINE_MESSAGING_CHANNEL_ACCESS_TOKEN=

# R2 — 운영과 동일 (1번 참고)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=jsure-uploads
R2_PRIVATE_BUCKET=jsure-private
R2_ENDPOINT=
# 퍼블릭 도메인은 운영에도 없다. 비워 두면 공개 자산도 presigned GET 으로 내려간다.
R2_PUBLIC_BASE_URL=

# 메일 — 비우면 발송하지 않고 본문을 서버 로그에 남긴다. 개발은 비워 두길 권한다.
RESEND_API_KEY=
MAIL_FROM=J-SURE <dev@aposapo.com>
```

### LINE 발송 스위치 주의

`linePushAllowed()` 는 `NODE_ENV=production` 이면 발송을 허용한다. 개발 서버의
발송을 막는 것은 이 스위치가 아니라 **`LINE_MESSAGING_*` 가 비어 있다는 사실**이다.
운영 메시징 토큰을 실수로 넣으면 그 즉시 실제 인플루언서에게 발송된다.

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
