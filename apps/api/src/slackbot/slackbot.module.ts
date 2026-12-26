import { Module } from "@nestjs/common";
import { SlackbotMcpController } from "./slackbot-mcp.controller";
import { SlackbotQueryService } from "./slackbot-query.service";
import { SlackbotPolicyService } from "./slackbot-policy.service";

/**
 * 슬랙봇용 MCP 서버.
 *
 * PrismaModule 을 쓰지 않는다 — 앱 런타임 롤이 아니라 읽기 전용 slackbot_ro 로
 * 붙어야 하므로 SlackbotQueryService 가 자기 클라이언트를 따로 만든다.
 */
@Module({
  controllers: [SlackbotMcpController],
  providers: [SlackbotQueryService, SlackbotPolicyService],
})
export class SlackbotModule {}
