import { Module } from "@nestjs/common";
import { InfluencerAuthModule } from "../influencer-auth/influencer-auth.module";
import { UploadsModule } from "../uploads/uploads.module";
import { InfluencerPopupsController } from "./influencer-popups.controller";
import { InfluencerPopupsService } from "./influencer-popups.service";

@Module({
  imports: [InfluencerAuthModule, UploadsModule],
  controllers: [InfluencerPopupsController],
  providers: [InfluencerPopupsService],
})
export class InfluencerPopupsModule {}
