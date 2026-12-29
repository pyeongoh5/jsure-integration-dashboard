import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  CreatePopupRequestSchema,
  UpdatePopupRequestSchema,
  type AdminPopupListResponse,
  type CreatePopupRequest,
  type PopupResponse,
  type UpdatePopupRequest,
} from "@jsure/shared";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/strategies/jwt.strategy";
import { AdminPopupsService } from "./admin-popups.service";

@UseGuards(JwtAuthGuard)
@Controller("admin/popups")
export class AdminPopupsController {
  constructor(private readonly svc: AdminPopupsService) {}

  @Get()
  list(): Promise<AdminPopupListResponse> {
    return this.svc.list();
  }

  @Get(":id")
  get(@Param("id") id: string): Promise<PopupResponse> {
    return this.svc.get(id);
  }

  @Post()
  create(
    @Req() request: { user: AuthenticatedUser },
    @Body(new ZodValidationPipe(CreatePopupRequestSchema))
    body: CreatePopupRequest,
  ): Promise<PopupResponse> {
    return this.svc.create(request.user.id, body);
  }

  @Put(":id")
  update(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdatePopupRequestSchema))
    body: UpdatePopupRequest,
  ): Promise<PopupResponse> {
    return this.svc.update(id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Param("id") id: string): Promise<void> {
    await this.svc.remove(id);
  }

  @Patch(":id/toggle")
  toggle(@Param("id") id: string): Promise<PopupResponse> {
    return this.svc.toggleActive(id);
  }
}
