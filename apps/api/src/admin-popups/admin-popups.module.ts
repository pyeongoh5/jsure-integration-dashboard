import { Module } from "@nestjs/common";
import { UploadsModule } from "../uploads/uploads.module";
import { AdminPopupsController } from "./admin-popups.controller";
import { AdminPopupsService } from "./admin-popups.service";

@Module({
  imports: [UploadsModule],
  controllers: [AdminPopupsController],
  providers: [AdminPopupsService],
})
export class AdminPopupsModule {}
