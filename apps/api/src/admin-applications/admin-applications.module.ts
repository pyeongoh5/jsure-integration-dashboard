import { Module } from "@nestjs/common";
import { AdminApplicationsController } from "./admin-applications.controller";
import { AdminApplicationsService } from "./admin-applications.service";
import { InfluencerAuthModule } from "../influencer-auth/influencer-auth.module";
import { LineTemplatesModule } from "../line-templates/line-templates.module";
import { UploadsModule } from "../uploads/uploads.module";

@Module({
  imports: [InfluencerAuthModule, LineTemplatesModule, UploadsModule],
  controllers: [AdminApplicationsController],
  providers: [AdminApplicationsService],
  // 슬랙봇이 화면과 같은 집계를 쓰려면 서비스가 필요하다. 숫자 반환 메서드만 쓴다.
  exports: [AdminApplicationsService],
})
export class AdminApplicationsModule {}
