import { Module } from "@nestjs/common";
import { AdminApplicationsModule } from "../admin-applications/admin-applications.module";
import { AdminOverviewModule } from "../admin-overview/admin-overview.module";
import { SlackAgentService } from "./slack-agent.service";
import { SlackEventsController } from "./slack-events.controller";
import { SlackbotMcpController } from "./slackbot-mcp.controller";
import { SlackbotHistoryService } from "./slackbot-history.service";
import { SlackbotIdentityService } from "./slackbot-identity.service";
import { SlackbotQueryService } from "./slackbot-query.service";
import { SlackbotPolicyService } from "./slackbot-policy.service";

/**
 * 운영 데이터 질의응답. 입구가 둘이고 뒤는 같다.
 * - /api/slack/events : 슬랙 봇(@pongyi) — 모델 호출까지 우리가 한다
 * - /api/mcp          : MCP 서버 — Claude Desktop·Claude Code 가 붙는다
 *
 * PrismaModule 을 쓰지 않는다 — 앱 런타임 롤이 아니라 읽기 전용 slackbot_ro 로
 * 붙어야 하므로 SlackbotQueryService 가 자기 클라이언트를 따로 만든다.
 */
@Module({
  // 어드민 화면 숫자는 화면이 쓰는 함수로 센다 — 같은 집계를 SQL 로 다시 짜면 어긋난다.
  imports: [AdminApplicationsModule, AdminOverviewModule],
  controllers: [SlackEventsController, SlackbotMcpController],
  providers: [
    SlackbotQueryService,
    SlackbotPolicyService,
    SlackbotHistoryService,
    SlackbotIdentityService,
    SlackAgentService,
  ],
})
export class SlackbotModule {}
