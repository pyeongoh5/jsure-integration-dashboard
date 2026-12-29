import { Controller, Get, UseGuards } from "@nestjs/common";
import type { InfluencerActivePopupListResponse } from "@jsure/shared";
import { InfluencerJwtAuthGuard } from "../influencer-auth/guards/influencer-jwt-auth.guard";
import { InfluencerPopupsService } from "./influencer-popups.service";

@UseGuards(InfluencerJwtAuthGuard)
@Controller("influencer/popups")
export class InfluencerPopupsController {
  constructor(private readonly svc: InfluencerPopupsService) {}

  @Get("active")
  listActive(): Promise<InfluencerActivePopupListResponse> {
    return this.svc.listActive();
  }
}
