import { Module } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { PopupsService } from "./popups.service";
import { PopupsController } from "./popups.controller";

@Module({
  providers: [PopupsService, PrismaService],
  controllers: [PopupsController],
})
export class PopupsModule {}
