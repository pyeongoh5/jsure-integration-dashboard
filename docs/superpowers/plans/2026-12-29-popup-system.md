# 팝업 공지 시스템 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 어드민이 운영 공지/이벤트/캠페인을 팝업으로 관리하고, 인플루언서 클라이언트에서 Bottom Sheet 캐러셀로 노출하는 시스템 완성.

**Architecture:** Popup 모델을 DB에 추가하고, 어드민 API로 CRUD를 제공한 뒤, 클라이언트가 접속 시 활성 팝업을 로드하여 Bottom Sheet 캐러셀로 표시. "오늘 하루 보지 않기"는 로컬스토리지에 저장.

**Tech Stack:** Prisma (DB), NestJS (API), React (UI), Zod (validation), React Router (navigation)

**Spec:** `docs/superpowers/specs/2026-12-29-popup-system-design.md`

## Global Constraints

- 모든 한국어 메시지는 i18n 처리 (admin-web: `i18n/admin/messages.ts`, client-web: `i18n/client/messages.ts`)
- API 예외 메시지: 한국어 message, 영문 code 상수
- Shared 타입: Prisma 모델 직접 노출 금지, PublicPopup DTO 정의
- 중첩 삼항연산자 금지: early return 또는 Record 사용
- 체크박스: 기존 Checkbox 컴포넌트 사용
- DB 마이그레이션은 사용자가 직접 실행 (prisma deploy는 하지 않음)

## Review Focus

1. **링크 타입별 처리:** EXTERNAL/CAMPAIGN/NOTICE 타입별로 linkUrl이 올바르게 생성되지 않으면 클릭 시 404 발생 → 각 타입별 테스트 케이스 필수
2. **노출 기간 필터링:** startAt/endAt 경계값 처리 (now = startAt/endAt일 때) → 쿼리 테스트
3. **로컬스토리지 24시간 만료:** 타임스탬프 계산 오류 → 토큰 명확히, 테스트에서 시간 모의
4. **여러 팝업 순서:** priority 정렬이 역순일 경우 UX 망침 → 쿼리 ORDER BY 테스트
5. **캐러셀 boundary:** 팝업 1개일 때 화살표 비활성, 0개일 때 렌더링하지 않음 → 클라이언트 렌더링 테스트

---

## 파일 구조

### 백엔드 (apps/api/src)
- **새로 생성:**
  - `popups/popups.controller.ts` — CRUD endpoints
  - `popups/popups.service.ts` — 비즈니스 로직
  - `popups/popups.module.ts` — 모듈 정의
  - `popups/dto/create-popup.dto.ts` — POST 요청
  - `popups/dto/update-popup.dto.ts` — PATCH 요청
  - `prisma/migrations/YYYYMMDDHHMMSS_add_popups/migration.sql` — 자동 생성 (prisma migrate dev --name add_popups)
- **수정:**
  - `prisma/schema.prisma` — Popup 모델 + Notice/Campaign 역관계 추가
  - `app.module.ts` — PopupsModule import

### Shared (packages/shared/src)
- **새로 생성:**
  - `types/popup.ts` — Zod schemas + DTO types
- **수정:**
  - `index.ts` — Popup 타입 export

### 어드민 (apps/admin-web/src)
- **새로 생성:**
  - `domains/popup/PopupManagement.tsx` — 목록 + 토글
  - `domains/popup/PopupForm.tsx` — 생성/수정 폼
  - `domains/popup/LinkTypeSelector.tsx` — 외부/캠페인/공지 선택
  - `domains/popup/LinkModal.tsx` — 캠페인/공지 검색 모달
  - `domains/popup/api.ts` — TanStack Query hooks
- **수정:**
  - `i18n/admin/messages.ts` — "팝업 관리", "링크 타입", etc.
  - 라우터: `/admin/popups` 경로 추가

### 클라이언트 (apps/client-web/src)
- **새로 생성:**
  - `domains/popup/PopupCarousel.tsx` — Bottom Sheet + 캐러셀
  - `domains/popup/usePopupHide.ts` — 로컬스토리지 24시간 로직
  - `domains/popup/api.ts` — TanStack Query hook
- **수정:**
  - `i18n/client/messages.ts` — "오늘 하루 보지 않기", "자세히 보기" etc.
  - 메인 페이지(진입점): PopupCarousel import & 렌더링

---

## Task 1: Prisma 마이그레이션 & 모델 정의

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/YYYYMMDDHHMMSS_add_popups/migration.sql` (자동 생성)

**Interfaces:**
- Produces: `Popup` Prisma 모델, `PopupLinkType` enum

- [ ] **Step 1: schema.prisma에 enum과 모델 추가**

```prisma
enum PopupLinkType {
  EXTERNAL
  CAMPAIGN
  NOTICE
}

model Popup {
  id           String         @id @default(cuid())
  title        String
  imageUrl     String?
  bodyText     String?
  
  linkType     PopupLinkType
  linkUrl      String?
  
  campaignId   String?
  noticeId     String?
  
  isActive     Boolean        @default(false)
  priority     Int            @default(0)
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

Notice와 Campaign 모델에 역관계 추가:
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

- [ ] **Step 2: 마이그레이션 파일 생성**

Working directory: `apps/api`

Run: `pnpm prisma migrate dev --name add_popups`

Expected: `migration.sql` 생성, schema 적용, `@prisma/client` 재생성

- [ ] **Step 3: Commit**

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations
git commit -m "feat: add Popup model and migration"
```

---

## Task 2: Zod schemas & Shared 타입 정의

**Files:**
- Create: `packages/shared/src/types/popup.ts`
- Modify: `packages/shared/src/index.ts`

**Interfaces:**
- Produces: 
  - `PopupLinkType` enum
  - `CreatePopupRequest` schema
  - `UpdatePopupRequest` schema
  - `PopupResponse` schema
  - `PopupListResponse` schema

- [ ] **Step 1: popup.ts 작성**

Zod로 다음 스키마 정의:
- `CreatePopupRequest`: title(문자열, 필수), bodyText(선택), imageUrl(선택), linkType(EXTERNAL|CAMPAIGN|NOTICE), linkUrl(선택 — linkType=EXTERNAL일 때 필수), campaignId(선택), noticeId(선택), startAt, endAt, priority (숫자, 기본 0)
- `UpdatePopupRequest`: 위와 동일하되 모두 선택 (PATCH용)
- `PopupResponse`: id, title, bodyText, imageUrl, linkType, linkUrl, isActive, priority, startAt, endAt, createdAt, updatedAt (Prisma 모델에서 authorId는 제외)
- `PopupListResponse`: { popups: PopupResponse[], total: number }

```typescript
import { z } from "zod";

export const PopupLinkTypeEnum = z.enum(["EXTERNAL", "CAMPAIGN", "NOTICE"]);
export type PopupLinkType = z.infer<typeof PopupLinkTypeEnum>;

export const CreatePopupRequestSchema = z.object({
  title: z.string().min(1),
  bodyText: z.string().optional(),
  imageUrl: z.string().optional(),
  linkType: PopupLinkTypeEnum,
  linkUrl: z.string().optional(),
  campaignId: z.string().optional(),
  noticeId: z.string().optional(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  priority: z.number().int().default(0),
});

export type CreatePopupRequest = z.infer<typeof CreatePopupRequestSchema>;

export const UpdatePopupRequestSchema = CreatePopupRequestSchema.partial();
export type UpdatePopupRequest = z.infer<typeof UpdatePopupRequestSchema>;

export const PopupResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  bodyText: z.string().nullable(),
  imageUrl: z.string().nullable(),
  linkType: PopupLinkTypeEnum,
  linkUrl: z.string().nullable(),
  isActive: z.boolean(),
  priority: z.number(),
  startAt: z.date(),
  endAt: z.date(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type PopupResponse = z.infer<typeof PopupResponseSchema>;

export const PopupListResponseSchema = z.object({
  popups: PopupResponseSchema.array(),
  total: z.number(),
});

export type PopupListResponse = z.infer<typeof PopupListResponseSchema>;

// 클라이언트용: 현재 활성 팝업 조회 응답
export const ActivePopupsResponseSchema = z.object({
  popups: PopupResponseSchema.array(),
});

export type ActivePopupsResponse = z.infer<typeof ActivePopupsResponseSchema>;
```

- [ ] **Step 2: index.ts에서 export**

```typescript
export {
  PopupLinkTypeEnum,
  CreatePopupRequestSchema,
  UpdatePopupRequestSchema,
  PopupResponseSchema,
  PopupListResponseSchema,
  ActivePopupsResponseSchema,
  type PopupLinkType,
  type CreatePopupRequest,
  type UpdatePopupRequest,
  type PopupResponse,
  type PopupListResponse,
  type ActivePopupsResponse,
} from "./types/popup";
```

- [ ] **Step 3: Commit**

```bash
git add packages/shared/src/types/popup.ts packages/shared/src/index.ts
git commit -m "feat: add Popup zod schemas"
```

---

## Task 3: API Service & Controller

**Files:**
- Create: `apps/api/src/popups/popups.service.ts`
- Create: `apps/api/src/popups/popups.controller.ts`
- Create: `apps/api/src/popups/popups.module.ts`
- Create: `apps/api/src/popups/dto/create-popup.dto.ts`
- Create: `apps/api/src/popups/dto/update-popup.dto.ts`

**Interfaces:**
- Consumes: `CreatePopupRequest`, `UpdatePopupRequest`, `PopupResponse` (from packages/shared)
- Produces: 
  - Service: `findActive()`, `findAll(skip, take)`, `create()`, `update()`, `delete()`
  - Controller: `GET /popups/active`, `GET /admin/popups`, `POST /admin/popups`, `PATCH /admin/popups/:id`, `DELETE /admin/popups/:id`

- [ ] **Step 1: DTO 파일 작성**

`create-popup.dto.ts`:
```typescript
import { CreatePopupRequestSchema } from "@jsure/shared";

export class CreatePopupDto {
  title: string;
  bodyText?: string;
  imageUrl?: string;
  linkType: "EXTERNAL" | "CAMPAIGN" | "NOTICE";
  linkUrl?: string;
  campaignId?: string;
  noticeId?: string;
  startAt: Date;
  endAt: Date;
  priority?: number;
}
```

`update-popup.dto.ts`: CreatePopupDto를 Partial로 extends

- [ ] **Step 2: PopupsService 작성**

```typescript
// popups.service.ts
import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { CreatePopupDto } from "./dto/create-popup.dto";
import { UpdatePopupDto } from "./dto/update-popup.dto";
import { Popup } from "@prisma/client";

@Injectable()
export class PopupsService {
  constructor(private prisma: PrismaService) {}

  // 현재 활성 팝업 조회 (클라이언트용)
  async findActive(now = new Date()): Promise<Popup[]> {
    return this.prisma.popup.findMany({
      where: {
        isActive: true,
        startAt: { lte: now },
        endAt: { gt: now },
      },
      orderBy: { priority: "asc" },
      take: 10,
    });
  }

  // 모든 팝업 조회 (어드민용, 페이지네이션)
  async findAll(skip = 0, take = 10) {
    const [popups, total] = await Promise.all([
      this.prisma.popup.findMany({
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: { author: { select: { id: true, name: true } } },
      }),
      this.prisma.popup.count(),
    ]);
    return { popups, total };
  }

  // 팝업 생성
  async create(authorId: string, dto: CreatePopupDto): Promise<Popup> {
    return this.prisma.popup.create({
      data: {
        title: dto.title,
        bodyText: dto.bodyText,
        imageUrl: dto.imageUrl,
        linkType: dto.linkType,
        linkUrl: dto.linkUrl,
        campaignId: dto.campaignId,
        noticeId: dto.noticeId,
        startAt: dto.startAt,
        endAt: dto.endAt,
        priority: dto.priority ?? 0,
        authorId,
      },
    });
  }

  // 팝업 수정
  async update(id: string, dto: UpdatePopupDto): Promise<Popup> {
    return this.prisma.popup.update({
      where: { id },
      data: {
        title: dto.title,
        bodyText: dto.bodyText,
        imageUrl: dto.imageUrl,
        linkType: dto.linkType,
        linkUrl: dto.linkUrl,
        campaignId: dto.campaignId,
        noticeId: dto.noticeId,
        startAt: dto.startAt,
        endAt: dto.endAt,
        priority: dto.priority,
        isActive: dto.isActive ?? undefined, // 별도로 토글할 수 있도록
      },
    });
  }

  // 팝업 삭제
  async delete(id: string): Promise<Popup> {
    return this.prisma.popup.delete({ where: { id } });
  }

  // 팝업 활성화/비활성화 토글
  async toggleActive(id: string): Promise<Popup> {
    const popup = await this.prisma.popup.findUnique({ where: { id } });
    if (!popup) throw new BadRequestException("팝업을 찾을 수 없습니다");
    return this.prisma.popup.update({
      where: { id },
      data: { isActive: !popup.isActive },
    });
  }
}
```

- [ ] **Step 3: PopupsController 작성**

```typescript
// popups.controller.ts
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  UsePipes,
} from "@nestjs/common";
import { ZodValidationPipe } from "src/common/pipes/zod-validation.pipe";
import {
  CreatePopupRequestSchema,
  UpdatePopupRequestSchema,
  PopupResponseSchema,
  PopupListResponseSchema,
  ActivePopupsResponseSchema,
} from "@jsure/shared";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PopupsService } from "./popups.service";

@Controller("popups")
export class PopupsController {
  constructor(private popupsService: PopupsService) {}

  // GET /popups/active - 현재 활성 팝업 (인증 없음)
  @Get("active")
  async getActive(@Query("now") now?: string) {
    const nowDate = now ? new Date(now) : new Date();
    const popups = await this.popupsService.findActive(nowDate);
    return ActivePopupsResponseSchema.parse({ popups });
  }

  // GET /admin/popups - 팝업 목록 (어드민)
  @UseGuards(JwtAuthGuard)
  @Get()
  async list(@Query("skip") skip = "0", @Query("take") take = "10") {
    const result = await this.popupsService.findAll(Number(skip), Number(take));
    return PopupListResponseSchema.parse(result);
  }

  // POST /admin/popups - 팝업 생성
  @UseGuards(JwtAuthGuard)
  @Post()
  @UsePipes(new ZodValidationPipe(CreatePopupRequestSchema))
  async create(@Request() req: any, @Body() dto: any) {
    const popup = await this.popupsService.create(req.user.id, dto);
    return PopupResponseSchema.parse(popup);
  }

  // PATCH /admin/popups/:id - 팝업 수정
  @UseGuards(JwtAuthGuard)
  @Patch(":id")
  @UsePipes(new ZodValidationPipe(UpdatePopupRequestSchema))
  async update(@Param("id") id: string, @Body() dto: any) {
    const popup = await this.popupsService.update(id, dto);
    return PopupResponseSchema.parse(popup);
  }

  // DELETE /admin/popups/:id - 팝업 삭제
  @UseGuards(JwtAuthGuard)
  @Delete(":id")
  async delete(@Param("id") id: string) {
    await this.popupsService.delete(id);
    return { success: true };
  }

  // PATCH /admin/popups/:id/toggle - 활성화/비활성화 토글
  @UseGuards(JwtAuthGuard)
  @Patch(":id/toggle")
  async toggle(@Param("id") id: string) {
    const popup = await this.popupsService.toggleActive(id);
    return PopupResponseSchema.parse(popup);
  }
}
```

- [ ] **Step 4: PopupsModule 작성**

```typescript
// popups.module.ts
import { Module } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { PopupsService } from "./popups.service";
import { PopupsController } from "./popups.controller";

@Module({
  providers: [PopupsService, PrismaService],
  controllers: [PopupsController],
})
export class PopupsModule {}
```

- [ ] **Step 5: app.module.ts에 PopupsModule import**

```typescript
// app.module.ts
import { PopupsModule } from "./popups/popups.module";

@Module({
  imports: [
    // ... 기존 모듈들
    PopupsModule,
  ],
})
export class AppModule {}
```

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/popups apps/api/src/app.module.ts
git commit -m "feat: add Popups API (service, controller, module)"
```

---

## Task 4: 어드민 i18n 메시지 추가

**Files:**
- Modify: `apps/admin-web/src/i18n/admin/messages.ts`

**Interfaces:**
- Produces: 팝업 관련 한국어/영문 메시지

- [ ] **Step 1: messages.ts에 팝업 관련 키 추가**

```typescript
// 기존 메시지 객체에 추가
export const messages = {
  // ... 기존 메시지
  popup: {
    title: { ko: "팝업 관리", en: "Popup Management" },
    noPopups: { ko: "등록된 팝업이 없습니다", en: "No popups" },
    createNew: { ko: "새 팝업 만들기", en: "Create New Popup" },
    edit: { ko: "수정", en: "Edit" },
    delete: { ko: "삭제", en: "Delete" },
    activate: { ko: "활성화", en: "Activate" },
    deactivate: { ko: "비활성화", en: "Deactivate" },
    
    formTitle: { ko: "팝업 제목 (관리용)", en: "Popup Title (Admin)" },
    formImage: { ko: "배너 이미지", en: "Banner Image" },
    formBody: { ko: "본문 텍스트", en: "Body Text" },
    formLinkType: { ko: "링크 타입", en: "Link Type" },
    linkTypeExternal: { ko: "외부 링크", en: "External Link" },
    linkTypeCampaign: { ko: "캠페인", en: "Campaign" },
    linkTypeNotice: { ko: "공지사항", en: "Notice" },
    formLinkUrl: { ko: "링크 URL", en: "Link URL" },
    selectTarget: { ko: "대상 선택", en: "Select Target" },
    
    formStartDate: { ko: "노출 시작", en: "Start Date" },
    formEndDate: { ko: "노출 종료", en: "End Date" },
    formPriority: { ko: "우선순위", en: "Priority" },
    
    statusDraft: { ko: "예약", en: "Scheduled" },
    statusActive: { ko: "노출중", en: "Active" },
    statusEnded: { ko: "종료", en: "Ended" },
    statusInactive: { ko: "미노출", en: "Inactive" },
  },
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/admin-web/src/i18n/admin/messages.ts
git commit -m "feat: add popup i18n messages (admin)"
```

---

## Task 5: 어드민 UI - 팝업 목록 페이지

**Files:**
- Create: `apps/admin-web/src/domains/popup/PopupManagement.tsx`
- Create: `apps/admin-web/src/domains/popup/api.ts`
- Modify: 라우터 설정 (팝업 경로 추가)

**Interfaces:**
- Consumes: `PopupListResponse` (from API)
- Produces: PopupManagement 페이지 컴포넌트

- [ ] **Step 1: api.ts 작성 (TanStack Query hooks)**

```typescript
// domains/popup/api.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "src/services/api";
import {
  PopupListResponse,
  PopupResponse,
  CreatePopupRequest,
  UpdatePopupRequest,
} from "@jsure/shared";

const POPUP_QUERY_KEY = ["popups"];

export function usePopupList(skip = 0, take = 10) {
  return useQuery<PopupListResponse>({
    queryKey: [...POPUP_QUERY_KEY, skip, take],
    queryFn: async () => {
      const res = await apiClient.get("/admin/popups", {
        params: { skip, take },
      });
      return res.data;
    },
  });
}

export function useCreatePopup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreatePopupRequest) =>
      apiClient.post("/admin/popups", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: POPUP_QUERY_KEY });
    },
  });
}

export function useUpdatePopup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdatePopupRequest }) =>
      apiClient.patch(`/admin/popups/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: POPUP_QUERY_KEY });
    },
  });
}

export function useTogglePopup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.patch(`/admin/popups/${id}/toggle`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: POPUP_QUERY_KEY });
    },
  });
}

export function useDeletePopup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/admin/popups/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: POPUP_QUERY_KEY });
    },
  });
}
```

- [ ] **Step 2: PopupManagement.tsx 작성**

기본 목록 UI:
- 테이블: 제목, 상태 뱃지(예약/노출중/종료/미노출), 활성화 토글, 수정/삭제 버튼
- 위쪽: "새 팝업 만들기" 버튼
- 하단: 페이지네이션
- 상태 뱃지 로직: startAt 이후 & endAt 미만 & isActive → "노출중", startAt 이후 & endAt 이후 & isActive → "종료", startAt 미래 & isActive → "예약", 그 외 → "미노출"

- [ ] **Step 3: 라우터에 팝업 경로 추가**

```typescript
// routes 설정
{
  path: "/admin/popups",
  element: <PopupManagement />,
}
```

- [ ] **Step 4: Commit**

```bash
git add apps/admin-web/src/domains/popup/api.ts apps/admin-web/src/domains/popup/PopupManagement.tsx
git commit -m "feat: add popup management list page"
```

---

## Task 6: 어드민 UI - 팝업 생성/수정 폼 & 링크 선택 모달

**Files:**
- Create: `apps/admin-web/src/domains/popup/PopupForm.tsx`
- Create: `apps/admin-web/src/domains/popup/LinkTypeSelector.tsx`
- Create: `apps/admin-web/src/domains/popup/LinkModal.tsx`

**Interfaces:**
- Consumes: `useCreatePopup()`, `useUpdatePopup()` (from api.ts)
- Produces: PopupForm, LinkTypeSelector, LinkModal 컴포넌트

- [ ] **Step 1: LinkModal.tsx 작성**

캠페인/공지사항 탭 모달:
- 탭 1: 캠페인 (Campaign 목록 검색)
  - 입력: 검색 키워드
  - 출력: 선택한 캠페인의 { id, title } → `/campaigns/${id}` 링크 생성
- 탭 2: 공지사항 (Notice 목록 검색)
  - 입력: 검색 키워드
  - 출력: 선택한 공지사항의 { id, title } → `/notices/${id}` 링크 생성
- 사용자가 선택하면 modal close & parent에게 { type, linkUrl, id } 전달

- [ ] **Step 2: LinkTypeSelector.tsx 작성**

라디오 버튼 3개 (외부/캠페인/공지):
- "외부" 선택 시: URL 입력 필드 표시
- "캠페인" 또는 "공지" 선택 시: "선택" 버튼 → LinkModal 열기

- [ ] **Step 3: PopupForm.tsx 작성**

폼 필드:
- title (텍스트 입력, 필수)
- imageUrl (이미지 업로드 버튼 — 기존 R2 업로드 로직 재사용)
- bodyText (텍스트 에리어, 선택)
- LinkTypeSelector 컴포넌트 (외부/캠페인/공지선택)
- startAt, endAt (날짜 선택)
- priority (숫자 입력)
- isActive (체크박스)
- 제출/취소 버튼

Create/Update 모드 지원 (URL param id가 있으면 edit 모드).

- [ ] **Step 4: Commit**

```bash
git add apps/admin-web/src/domains/popup/*.tsx
git commit -m "feat: add popup form with link selector modal"
```

---

## Task 7: 클라이언트 i18n 메시지 추가

**Files:**
- Modify: `apps/client-web/src/i18n/client/messages.ts`

**Interfaces:**
- Produces: 팝업 관련 한국어/영문 메시지 (클라이언트용)

- [ ] **Step 1: messages.ts에 팝업 관련 키 추가**

```typescript
export const messages = {
  // ... 기존 메시지
  popup: {
    hideToday: { ko: "오늘 하루 보지 않기", en: "Don't show today" },
    readMore: { ko: "자세히 보기", en: "Read More" },
    close: { ko: "닫기", en: "Close" },
  },
};
```

- [ ] **Step 2: Commit**

```bash
git add apps/client-web/src/i18n/client/messages.ts
git commit -m "feat: add popup i18n messages (client)"
```

---

## Task 8: 클라이언트 UI - 팝업 캐러셀 컴포넌트

**Files:**
- Create: `apps/client-web/src/domains/popup/PopupCarousel.tsx`
- Create: `apps/client-web/src/domains/popup/usePopupHide.ts`
- Create: `apps/client-web/src/domains/popup/api.ts`

**Interfaces:**
- Consumes: `ActivePopupsResponse` (from API)
- Produces: PopupCarousel 컴포넌트, usePopupHide hook

- [ ] **Step 1: usePopupHide.ts 작성**

Hook: `usePopupHide()`
- 로컬스토리지 key: `popup_hide_until`
- 형식: `{ [popupId]: timestamp }`
- 함수:
  - `shouldHide(popupId: string): boolean` — 현재 시간이 timestamp보다 작으면 true
  - `hideForDay(popupId: string): void` — 현재 시간 + 24시간으로 저장
  - `clearHide(popupId: string): void` — 해당 popupId 제거

```typescript
// usePopupHide.ts
import { useCallback } from "react";

const STORAGE_KEY = "popup_hide_until";

export function usePopupHide() {
  const getHideUntil = useCallback(() => {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  }, []);

  const shouldHide = useCallback(
    (popupId: string): boolean => {
      const hideUntil = getHideUntil();
      const timestamp = hideUntil[popupId];
      if (!timestamp) return false;
      return new Date().getTime() < timestamp;
    },
    [getHideUntil]
  );

  const hideForDay = useCallback((popupId: string) => {
    const hideUntil = getHideUntil();
    hideUntil[popupId] = new Date().getTime() + 24 * 60 * 60 * 1000;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(hideUntil));
  }, [getHideUntil]);

  const clearHide = useCallback((popupId: string) => {
    const hideUntil = getHideUntil();
    delete hideUntil[popupId];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(hideUntil));
  }, [getHideUntil]);

  return { shouldHide, hideForDay, clearHide };
}
```

- [ ] **Step 2: api.ts 작성**

```typescript
// domains/popup/api.ts
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "src/services/api";
import { ActivePopupsResponse } from "@jsure/shared";

export function useActivePopups() {
  return useQuery<ActivePopupsResponse>({
    queryKey: ["popups", "active"],
    queryFn: async () => {
      const res = await apiClient.get("/popups/active");
      return res.data;
    },
  });
}
```

- [ ] **Step 3: PopupCarousel.tsx 작성**

Bottom Sheet 캐러셀 컴포넌트:
- useActivePopups() 호출 → 활성 팝업 로드
- usePopupHide() 호출 → "오늘 하루 보지 않기" 필터링
- 상태: currentIndex (현재 팝업 인덱스)
- UI:
  - 팝업 없음: 렌더링 안 함
  - 팝업 1개: 캐러셀 버튼/dots 비활성 (또는 숨김)
  - 팝업 2개 이상: Bottom Sheet + 좌우 스와이프 + dots
- 각 팝업 항목:
  - 이미지 (있으면)
  - 제목 + 본문
  - 하단 버튼 3개:
    - 체크박스 "오늘 하루 보지 않기" (Checkbox 컴포넌트 사용)
    - "닫기" 버튼
    - "자세히 보기" 버튼 (linkUrl로 navigate)

스와이프 처리: touch 이벤트로 감지, 30px 이상 움직임 감지

```typescript
// PopupCarousel.tsx
import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Checkbox } from "src/components/ui/Checkbox";
import { useT } from "src/i18n/client/t";
import { useActivePopups } from "./api";
import { usePopupHide } from "./usePopupHide";
import styles from "./PopupCarousel.module.css";

export function PopupCarousel() {
  const { data, isLoading } = useActivePopups();
  const { shouldHide, hideForDay } = usePopupHide();
  const navigate = useNavigate();
  const t = useT();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hideChecked, setHideChecked] = useState(false);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  if (isLoading || !data?.popups || data.popups.length === 0) {
    return null;
  }

  // "오늘 하루 보지 않기" 필터링
  const visiblePopups = data.popups.filter(
    (p) => !shouldHide(p.id)
  );

  if (visiblePopups.length === 0) {
    return null;
  }

  const popup = visiblePopups[currentIndex];

  const handleNext = () => {
    setCurrentIndex((i) => (i + 1) % visiblePopups.length);
    setHideChecked(false);
  };

  const handlePrev = () => {
    setCurrentIndex(
      (i) => (i - 1 + visiblePopups.length) % visiblePopups.length
    );
    setHideChecked(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    touchEndX.current = e.changedTouches[0].clientX;
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 30) {
      if (diff > 0) handleNext();
      else handlePrev();
    }
  };

  const handleClose = () => {
    if (hideChecked) {
      hideForDay(popup.id);
    }
    // 모달 close 로직 (부모에서 state로 관리했다면)
  };

  const handleReadMore = () => {
    if (hideChecked) {
      hideForDay(popup.id);
    }
    // 링크 처리: 내부/외부 모두 처리
    if (popup.linkUrl?.startsWith("/")) {
      navigate(popup.linkUrl);
    } else if (popup.linkUrl) {
      window.open(popup.linkUrl, "_blank");
    }
  };

  return (
    <div
      className={styles.overlay}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className={styles.modal}>
        {popup.imageUrl && (
          <img src={popup.imageUrl} alt={popup.title} className={styles.image} />
        )}
        <div className={styles.content}>
          <h3 className={styles.title}>{popup.title}</h3>
          {popup.bodyText && <p className={styles.body}>{popup.bodyText}</p>}
        </div>
        <div className={styles.controls}>
          <Checkbox
            label={t("popup.hideToday")}
            checked={hideChecked}
            onChange={setHideChecked}
          />
          <div className={styles.buttons}>
            <button className={styles.btnClose} onClick={handleClose}>
              {t("popup.close")}
            </button>
            <button className={styles.btnPrimary} onClick={handleReadMore}>
              {t("popup.readMore")}
            </button>
          </div>
        </div>

        {visiblePopups.length > 1 && (
          <div className={styles.carousel}>
            <button onClick={handlePrev}>◀</button>
            <div className={styles.dots}>
              {visiblePopups.map((_, i) => (
                <div
                  key={i}
                  className={`${styles.dot} ${
                    i === currentIndex ? styles.active : ""
                  }`}
                  onClick={() => {
                    setCurrentIndex(i);
                    setHideChecked(false);
                  }}
                />
              ))}
            </div>
            <button onClick={handleNext}>▶</button>
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: CSS 모듈 작성 (PopupCarousel.module.css)**

Bottom Sheet 스타일 (65vh):
```css
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: flex-end;
  z-index: 1000;
}

.modal {
  width: 100%;
  background: white;
  border-radius: 24px 24px 0 0;
  max-height: 65vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.image {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}

.content {
  padding: 16px;
  flex-grow: 1;
}

.title {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 8px;
}

.body {
  font-size: 13px;
  color: #666;
  line-height: 1.5;
}

.controls {
  padding: 0 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.buttons {
  display: flex;
  gap: 8px;
}

.btnClose {
  flex: 1;
  padding: 10px;
  background: #f0f0f0;
  border: none;
  border-radius: 8px;
  cursor: pointer;
}

.btnPrimary {
  flex: 1;
  padding: 10px;
  background: #667eea;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
}

.carousel {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px 0 16px;
  background: rgba(0, 0, 0, 0.1);
}

.dots {
  display: flex;
  gap: 6px;
}

.dot {
  width: 8px;
  height: 8px;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 50%;
  cursor: pointer;
}

.dot.active {
  background: #333;
}
```

- [ ] **Step 5: 메인 페이지에서 PopupCarousel 렌더링**

메인 진입점 (예: App.tsx, HomePage.tsx):
```typescript
import { PopupCarousel } from "src/domains/popup/PopupCarousel";

export function HomePage() {
  return (
    <>
      <PopupCarousel />
      {/* 나머지 페이지 콘텐츠 */}
    </>
  );
}
```

- [ ] **Step 6: Commit**

```bash
git add apps/client-web/src/domains/popup/*.ts apps/client-web/src/domains/popup/*.tsx apps/client-web/src/domains/popup/PopupCarousel.module.css
git commit -m "feat: add popup carousel component and hide logic"
```

---

## 최종 테스트 체크리스트

- [ ] API GET /popups/active 호출 → 현재 활성 팝업 반환
- [ ] API POST/PATCH /admin/popups → 팝업 생성/수정
- [ ] 어드민 목록에서 "활성화/비활성화" 토글 작동
- [ ] 클라이언트 접속 → PopupCarousel 렌더링 (팝업 있으면)
- [ ] 스와이프/화살표 버튼으로 페이지 넘김
- [ ] "오늘 하루 보지 않기" 체크 → 24시간 미노출
- [ ] "자세히 보기" 클릭 → 내부 링크는 navigate, 외부 링크는 새 탭
- [ ] 로컬스토리지 `popup_hide_until` 확인
