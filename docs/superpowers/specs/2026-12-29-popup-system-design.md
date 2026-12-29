# 팝업 공지 시스템 설계

## 목적
인플루언서가 플랫폼에 접속했을 때 주요 운영 공지, 신규 이벤트, 캠페인 모집 안내를 팝업으로 노출하여 인지율을 극대화하고, 어드민이 별도 개발 없이 실시간으로 프로모션을 관리할 수 있도록 함.

## 기능 명세

### 어드민 (admin-web)
- **팝업 목록:** 등록된 팝업의 상태 뱃지(예약/노출중/종료/미노출) + 토글로 즉시 활성화/비활성화
- **팝업 생성/수정:** 
  - 제목(관리용)
  - 이미지 업로드 (R2)
  - 본문 텍스트 (선택)
  - 링크 타입 선택: 외부 / 캠페인 / 공지사항
  - 외부: URL 입력
  - 캠페인/공지: 모달에서 목록 검색 후 선택 → 자동으로 `/campaigns/abc` 또는 `/notices/def` 형태 linkUrl 생성
  - 활성 여부, 우선순위(순서), 노출 기간(startAt/endAt)

### 인플루언서 (client-web)
- **팝업 노출:** 로그인 직후 메인 진입 시 활성 팝업 로드
- **UI:** Bottom Sheet (65vh 높이)
  - 배너 이미지 (선택)
  - 제목 + 본문 텍스트
  - 하단 버튼 3개: "닫기" / "오늘 하루 보지 않기" (체크박스) / "자세히 보기" (링크)
- **캐러셀:** 여러 팝업 동시 활성화 시 좌우 스와이프/버튼으로 넘김, 하단 dots 인디케이터
- **"오늘 하루 보지 않기":** 로컬스토리지에 `{popupId: timestamp}` 저장, 24시간 경과 시 자동 초기화

## 데이터베이스

### Popup 테이블 추가
```prisma
enum PopupLinkType {
  EXTERNAL
  CAMPAIGN
  NOTICE
}

model Popup {
  id           String         @id @default(cuid())
  title        String         // 관리용 제목
  imageUrl     String?        // R2 image key
  bodyText     String?        // 본문 텍스트 (선택)
  
  linkType     PopupLinkType
  linkUrl      String?        // 외부: https://..., 내부: /campaigns/xxx 또는 /notices/yyy
  
  // 편의상 타입별 ID 저장 (어드민 UI 선택 화면 표시용)
  campaignId   String?
  noticeId     String?
  
  isActive     Boolean        @default(false)
  priority     Int            @default(0)        // 여러 팝업 순서
  startAt      DateTime
  endAt        DateTime
  
  authorId     String
  createdAt    DateTime       @default(now())
  updatedAt    DateTime       @updatedAt
  
  author       AdminUser      @relation(fields: [authorId], references: [id])
  campaign     Campaign?      @relation(fields: [campaignId], references: [id], onDelete: SetNull)
  notice       Notice?        @relation(fields: [noticeId], references: [id], onDelete: SetNull)
  
  @@index([isActive, priority, startAt])
  @@map("popups")
}
```

Notice / Campaign 모델에 역관계 추가:
```prisma
model Notice {
  // ... 기존 필드
  popups Popup[]
}

model Campaign {
  // ... 기존 필드
  popups Popup[]
}
```

## API (Backend)

### 엔드포인트
- `GET /api/popups/active` — 현재 노출할 팝업 목록 (클라이언트용)
  - 쿼리: `now` (ISO date, 선택)
  - 응답: `{ popups: Popup[] }` (priority 순서, 최대 10개)
  
- `GET /api/admin/popups` — 팝업 목록 조회 (어드민용, 페이지네이션)
  - 응답: `{ popups: Popup[], total: number }`
  
- `POST /api/admin/popups` — 팝업 생성
  - 입력: Popup (linkType, linkUrl, campaignId, noticeId 중 적절히)
  
- `PATCH /api/admin/popups/:id` — 팝업 수정
  
- `DELETE /api/admin/popups/:id` — 팝업 삭제

## 클라이언트 UX

### 팝업 모달 컴포넌트 (client-web)
- **진입:** 메인 화면에서 `GET /api/popups/active` 호출
- **렌더링:** Bottom Sheet 모달 (캐러셀 지원)
  - 각 팝업: 이미지 + 텍스트 + 3개 버튼
  - 여러 팝업: 하단 dots + 스와이프/버튼으로 전환
- **상태 관리:**
  - `hideUntil: { [popupId]: timestamp }` in localStorage
  - 현재 표시할 팝업 필터링: endAt 미과, hideUntil 미만
- **버튼 액션:**
  - "닫기": 모달 close
  - "오늘 하루 보지 않기": localStorage에 24시간 기록
  - "자세히 보기": linkUrl로 navigate (내부/외부 모두 처리)

## 구현 범위

### Phase 1 (MVP)
- DB: Popup 모델 + 마이그레이션
- API: GET /api/popups/active, CRUD endpoints
- Admin UI: 팝업 목록 + 생성/수정 폼 (링크 선택 모달)
- Client UI: Bottom Sheet 캐러셀 + 로컬스토리지

### 추후 (선택적)
- 선택적 노출: 특정 태그/사용자만 노출
- 팝업 통계: 노출 횟수, 클릭률 추적
- 팝업 A/B 테스트

## 비고
- 로컬스토리지 "오늘 하루 보지 않기"는 기기/브라우저별 (사용자 로그인 상태와 무관)
- 현재는 모든 인플루언서에게 동시 노출 (향후 대상 지정 확장 가능)
- 이미지는 기존 R2 업로드 플로우 재사용
- 캠페인/공지사항 선택은 어드민에서 모달로 처리 (링크 복사 불필요)
