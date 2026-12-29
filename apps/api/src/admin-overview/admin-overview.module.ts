import { Module } from "@nestjs/common";
import { LineTemplatesModule } from "../line-templates/line-templates.module";
import { AdminOverviewController } from "./admin-overview.controller";
import { AdminOverviewService } from "./admin-overview.service";
import { AdminCampaignBoardService } from "./admin-campaign-board.service";
import { AdminDailyAlertsService } from "./admin-daily-alerts.service";

@Module({
  imports: [LineTemplatesModule],
  controllers: [AdminOverviewController],
  providers: [
    AdminOverviewService,
    AdminCampaignBoardService,
    AdminDailyAlertsService,
  ],
  // 슬랙봇이 화면과 같은 단계·알림 집계를 쓴다. 건수와 캠페인 제목만 내보낸다.
  exports: [AdminCampaignBoardService, AdminDailyAlertsService],
})
export class AdminOverviewModule {}
