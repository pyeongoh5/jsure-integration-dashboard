import {
  Controller,
  Headers,
  Logger,
  HttpCode,
  Post,
  RawBodyRequest,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { SlackAgentService } from "./slack-agent.service";
import { verifySlackSignature } from "./slack-signature";

type SlackEvent = {
  type?: string;
  user?: string;
  text?: string;
  channel?: string;
  ts?: string;
  thread_ts?: string;
  bot_id?: string;
};

type SlackEnvelope = {
  type?: string;
  challenge?: string;
  event?: SlackEvent;
};

/**
 * 슬랙 봇(@pongyi)이 받는 이벤트 엔드포인트. 전역 prefix 때문에 실제 경로는
 * /api/slack/events 다.
 *
 * app_mention 만 구독하므로 멘션이 붙지 않은 메시지는 이벤트 자체가 오지 않는다.
 * 채널 전체를 훑는 일이 구조적으로 없다 — Claude 태그 커넥터와 다른 점이다.
 */
@Controller("slack")
export class SlackEventsController {
  private readonly logger = new Logger(SlackEventsController.name);

  constructor(
    private readonly config: ConfigService,
    private readonly agent: SlackAgentService,
  ) {}

  // Nest 의 POST 기본값은 201 이다. 슬랙은 200 을 기대하므로 고정한다.
  @Post("events")
  @HttpCode(200)
  handleEvents(
    @Req() req: RawBodyRequest<Request>,
    @Res() res: Response,
    @Headers("x-slack-request-timestamp") timestamp?: string,
    @Headers("x-slack-signature") signature?: string,
    @Headers("x-slack-retry-num") retryNum?: string,
  ): void {
    this.assertFromSlack(req, timestamp, signature);

    const body = (req.body ?? {}) as SlackEnvelope;

    // Request URL 을 등록할 때 슬랙이 한 번 쏘는 확인 요청.
    if (body.type === "url_verification") {
      res.json({ challenge: body.challenge });
      return;
    }

    // 모델 호출은 3초를 넘는다. 슬랙은 3초 안에 200 을 못 받으면 같은 이벤트를
    // 다시 보내므로, 먼저 200 을 보내고 처리는 뒤로 넘긴다.
    res.status(200).send();

    // 그래도 재시도가 왔다면 이미 처리 중인 건이다. 두 번 답하지 않는다.
    if (retryNum) return;

    const event = body.event;
    if (!event || event.type !== "app_mention") return;
    // 봇 자신의 메시지에 반응하면 무한 루프가 된다.
    if (event.bot_id) return;

    void this.respond(event);
  }

  private async respond(event: SlackEvent): Promise<void> {
    const channel = event.channel;
    if (!channel) return;

    const question = stripMentions(event.text ?? "");
    // 로그에서 질의·토큰과 묶어 보려면 어떤 질문이었는지가 있어야 한다.
    this.logger.log(`질문 :: ${question}`);
    const threadTs = event.thread_ts ?? event.ts;

    const text = question
      ? await this.agent
          .answer(question, `${channel}:${threadTs}`, event.user)
          .catch(
            (error: unknown) =>
              `답하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`,
          )
      : "무엇을 알려드릴까요?";

    await this.postMessage(channel, text, threadTs);
  }

  private async postMessage(
    channel: string,
    text: string,
    threadTs?: string,
  ): Promise<void> {
    const token = this.config.get<string>("SLACK_BOT_TOKEN");
    if (!token) return;

    await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ channel, text, thread_ts: threadTs }),
    });
  }

  /**
   * 공개 엔드포인트다. 서명을 통과하지 못하면 누구나 우리 모델을 호출하고(비용)
   * 사내 데이터를 조회해(유출) 갈 수 있다.
   */
  private assertFromSlack(
    req: RawBodyRequest<Request>,
    timestamp?: string,
    signature?: string,
  ): void {
    const signingSecret = this.config.get<string>("SLACK_SIGNING_SECRET");
    if (!signingSecret) {
      throw new UnauthorizedException(
        "SLACK_SIGNING_SECRET 이 설정되지 않아 슬랙 이벤트를 받을 수 없습니다.",
      );
    }

    const ok = verifySlackSignature({
      signingSecret,
      timestamp,
      signature,
      rawBody: req.rawBody,
      nowSeconds: Math.floor(Date.now() / 1000),
    });
    if (!ok) throw new UnauthorizedException("슬랙 서명 검증에 실패했습니다.");
  }
}

/** `<@U123ABC> 오늘 마감 캠페인` → `오늘 마감 캠페인` */
function stripMentions(text: string): string {
  return text.replace(/<@[^>]+>/g, " ").trim();
}
