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
import { ZodValidationPipe } from "src/common/zod-validation.pipe";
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
