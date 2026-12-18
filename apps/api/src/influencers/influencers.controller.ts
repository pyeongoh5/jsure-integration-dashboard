import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  CreateInfluencerMemoRequestSchema,
  RejectWithdrawalRequestSchema,
  UpdateAdminInfluencerProfileRequestSchema,
  UpdateInfluencerTagsRequestSchema,
  parseInfluencerFilterParams,
  parseInfluencerSortParam,
  type AdminInfluencerExportResponse,
  type AdminInfluencerPageResponse,
  type AdminInfluencerProfile,
  type CreateInfluencerMemoRequest,
  type InfluencerActivityResponse,
  type InfluencerMemoEntry,
  type InfluencerNotesResponse,
  type InfluencerTagListResponse,
  type InfluencerWithdrawal,
  type RejectWithdrawalRequest,
  type UpdateAdminInfluencerProfileRequest,
  type UpdateInfluencerTagsRequest,
  type UpdateInfluencerTagsResponse,
} from "@jsure/shared";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/strategies/jwt.strategy";
import { InfluencersService } from "./influencers.service";

@UseGuards(JwtAuthGuard)
@Controller("influencers")
export class InfluencersController {
  constructor(private readonly svc: InfluencersService) {}

  @Get()
  list(
    @Query() query: Record<string, string>,
  ): Promise<AdminInfluencerPageResponse> {
    const limit = Number(query.limit);
    return this.svc.listForAdminPage(
      parseInfluencerFilterParams(query),
      parseInfluencerSortParam(query.sort),
      query.cursor?.trim() || null,
      Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), 100) : 30,
    );
  }

  @Get("export")
  exportAll(
    @Query() query: Record<string, string>,
  ): Promise<AdminInfluencerExportResponse> {
    return this.svc.exportForAdmin(parseInfluencerFilterParams(query));
  }

  /** 태그 마스터 전체 — 메모 팝업의 자동완성 후보. */
  @Get("tags")
  listTags(): Promise<InfluencerTagListResponse> {
    return this.svc.listTags();
  }

  @Get(":id/notes")
  notes(@Param("id") id: string): Promise<InfluencerNotesResponse> {
    return this.svc.getNotes(id);
  }

  @Get(":id/activity")
  activity(@Param("id") id: string): Promise<InfluencerActivityResponse> {
    return this.svc.getActivity(id);
  }

  /** 상세 팝업 프로필 섹션의 원본 값. */
  @Get(":id/profile")
  profile(@Param("id") id: string): Promise<AdminInfluencerProfile> {
    return this.svc.getProfile(id);
  }

  /** 어드민 대리 수정. email 은 요청에 없어 바뀌지 않는다. */
  @Put(":id/profile")
  updateProfile(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateAdminInfluencerProfileRequestSchema))
    body: UpdateAdminInfluencerProfileRequest,
  ): Promise<AdminInfluencerProfile> {
    return this.svc.updateProfile(id, req.user, body);
  }

  @Post(":id/memos")
  @HttpCode(201)
  createMemo(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
    @Body(new ZodValidationPipe(CreateInfluencerMemoRequestSchema))
    body: CreateInfluencerMemoRequest,
  ): Promise<InfluencerMemoEntry> {
    return this.svc.createMemo(
      id,
      req.user,
      body.comment.trim(),
      body.campaignId ?? null,
    );
  }

  /** 태그 전체 교체 — 마스터에 없는 라벨은 서버가 생성한다. */
  @Put(":id/tags")
  updateTags(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateInfluencerTagsRequestSchema))
    body: UpdateInfluencerTagsRequest,
  ): Promise<UpdateInfluencerTagsResponse> {
    return this.svc.updateTags(id, req.user, body.labels);
  }

  /**
   * 태그 마스터 삭제 — 달려 있던 인플루언서에게서도 함께 떨어지며 되돌릴 수 없다.
   * 비가역이라 OWNER 만 할 수 있다 (화면도 OWNER 에게만 버튼을 보여주지만,
   * 최종 방어선은 여기다).
   */
  @Delete("tags/:tagId")
  @HttpCode(204)
  async deleteTag(
    @Req() req: { user: AuthenticatedUser },
    @Param("tagId") tagId: string,
  ): Promise<void> {
    if (req.user.role !== "OWNER") {
      throw new ForbiddenException("태그 삭제는 OWNER 만 할 수 있습니다");
    }
    await this.svc.deleteTag(tagId, req.user);
  }

  /**
   * 탈퇴 처리 — PII 를 익명화하며 되돌릴 수 없다.
   * 파급이 큰 비가역 조치라 OWNER 만 할 수 있다 (화면도 OWNER 에게만 버튼을 보여주지만,
   * 최종 방어선은 여기다 — 직접 호출로 우회되면 안 된다).
   */
  @Post(":id/withdraw")
  @HttpCode(204)
  async withdraw(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
  ): Promise<void> {
    if (req.user.role !== "OWNER") {
      throw new ForbiddenException("탈퇴 처리는 OWNER 만 할 수 있습니다");
    }
    await this.svc.withdraw(id, req.user);
  }

  /**
   * 탈퇴 신청 반려. 승인과 같은 저울에 올리는 판단이라 권한도 같게 OWNER 전용이다.
   * (화면도 OWNER 에게만 버튼을 보여주지만, 최종 방어선은 여기다.)
   */
  @Post(":id/withdrawal/reject")
  @HttpCode(200)
  async rejectWithdrawal(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
    @Body(new ZodValidationPipe(RejectWithdrawalRequestSchema))
    body: RejectWithdrawalRequest,
  ): Promise<InfluencerWithdrawal> {
    if (req.user.role !== "OWNER") {
      throw new ForbiddenException("탈퇴 반려는 OWNER 만 할 수 있습니다");
    }
    return this.svc.rejectWithdrawal(id, req.user, body.rejectReason);
  }

  @Post(":id/flag")
  @HttpCode(200)
  flag(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
  ): Promise<{ flaggedAt: string }> {
    return this.svc.setFlagged(id, req.user);
  }

  @Delete(":id/flag")
  @HttpCode(204)
  async unflag(
    @Req() req: { user: AuthenticatedUser },
    @Param("id") id: string,
  ): Promise<void> {
    await this.svc.clearFlagged(id, req.user);
  }
}
