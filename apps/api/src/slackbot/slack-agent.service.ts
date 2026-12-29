import Anthropic from "@anthropic-ai/sdk";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AdminApplicationsService } from "../admin-applications/admin-applications.service";
import { AdminCampaignBoardService } from "../admin-overview/admin-campaign-board.service";
import { AdminDailyAlertsService } from "../admin-overview/admin-daily-alerts.service";
import {
  campaignBoardToolDescription,
  dailyAlertsToolDescription,
  runCampaignBoard,
  runDailyAlerts,
} from "./admin-board-tools";
import { parseExplicitCorrection } from "./explicit-correction";
import { runScreenCount, screenCountMenu } from "./screen-counts";
import { SlackbotHistoryService } from "./slackbot-history.service";
import {
  askerPreamble,
  SlackbotIdentityService,
} from "./slackbot-identity.service";
import { SlackbotPolicyService } from "./slackbot-policy.service";
import { SlackbotQueryService } from "./slackbot-query.service";
import {
  buildInstructions,
  correctionToolDescription,
  policyToolDescription,
  queryToolDescription,
  runPolicyTool,
  screenCountToolDescription,
  runQueryTool,
  SLACK_FORMAT_NOTE,
  SLACK_PERSONA,
} from "./slackbot-tools";
import { ThreadMemory } from "./thread-memory";

const MODEL = "claude-sonnet-5";
const MAX_TOKENS = 2048;

/**
 * 툴 왕복 상한. 보통 policy 1회 + query 1~2회면 끝난다. 모델이 같은 질의를 고쳐가며
 * 맴돌 때 비용과 응답 시간이 무한정 늘어나는 것만 막는 안전장치다.
 */
const MAX_TURNS = 6;

/**
 * 슬랙 멘션에 답하는 에이전트.
 *
 * MCP 를 거치지 않고 같은 서비스를 인프로세스로 호출한다 — 프로토콜 왕복이 없어
 * 빠르고, 모델이 쓸 수 있는 소스가 여기 준 툴 두 개뿐이라 "슬랙 대화를 근거로
 * 쓰지 마라" 가 지시가 아니라 사실이 된다.
 */
@Injectable()
export class SlackAgentService {
  private readonly logger = new Logger(SlackAgentService.name);
  private readonly anthropic: Anthropic | null;
  private readonly memory = new ThreadMemory();

  constructor(
    config: ConfigService,
    private readonly policy: SlackbotPolicyService,
    private readonly query: SlackbotQueryService,
    private readonly admin: AdminApplicationsService,
    private readonly history: SlackbotHistoryService,
    private readonly identity: SlackbotIdentityService,
    private readonly campaignBoard: AdminCampaignBoardService,
    private readonly dailyAlerts: AdminDailyAlertsService,
  ) {
    const apiKey = config.get<string>("ANTHROPIC_API_KEY");
    if (!apiKey) {
      this.logger.warn("ANTHROPIC_API_KEY 가 없어 슬랙 봇 응답을 비활성화한다.");
      this.anthropic = null;
      return;
    }
    this.anthropic = new Anthropic({ apiKey });
  }

  get enabled(): boolean {
    return this.anthropic !== null;
  }

  /**
   * threadKey 가 같으면 직전 대화를 이어받는다. "몇 개야" 다음의 "어떤건지 알려줘"
   * 처럼 앞을 가리키는 질문에 답하려면 맥락이 필요하다.
   */
  async answer(
    question: string,
    threadKey: string,
    slackUserId?: string,
  ): Promise<string> {
    if (!this.anthropic) {
      // 모델을 거치지 않는 경로라 페르소나도 언어 판단도 적용되지 않는다.
      // 읽는 사람이 한국어일지 일본어일지 모르므로 둘 다 적는다.
      return [
        "지금은 퐁이가 답할 수 없어요. 관리자에게 알려 주세요.",
        "今はポンイがお答えできません。管理者にお知らせください。",
      ].join("\n");
    }

    // "정정 ..." 은 모델을 거치지 않는다. 사람이 확실히 남기려고 쓰는 말이라
    // 판정이 흔들릴 여지를 두지 않는다 — 토큰도 들지 않는다.
    const explicit = parseExplicitCorrection(question);
    if (explicit) return this.saveExplicitCorrection(threadKey, explicit);

    // 누가 묻는지는 지침이 아니라 질문 쪽에 붙인다 — 지침은 캐시돼 있어서
    // 사람마다 달라지면 매 질문이 캐시 미스가 된다.
    const asker = await this.identity.resolve(slackUserId);
    const messages: Anthropic.MessageParam[] = [
      ...this.memory.get(threadKey),
      { role: "user", content: askerPreamble(asker) + question },
    ];
    // 루프를 돌아도 글자 하나 달라지지 않아야 캐시가 맞는다. 밖에서 한 번만 만든다.
    const system = this.systemPrompt();
    const tools = this.toolDefinitions();

    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      const response = await this.anthropic.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system,
        tools,
        messages,
      });
      this.logUsage(response.usage);

      if (response.stop_reason !== "tool_use") {
        const text = this.collectText(response) || "알 수 없음.";
        this.memory.append(threadKey, question, text);
        // 기록이 실패해도 답은 나가야 한다 — 서비스 안에서 삼킨다.
        await this.history.recordExchange({
          threadKey,
          slackUserId,
          question,
          answer: text,
        });
        return text;
      }

      messages.push({ role: "assistant", content: response.content });
      messages.push({
        role: "user",
        content: await this.runTools(response.content, {
          threadKey,
          slackUserId,
          correction: question,
        }),
      });
    }

    this.logger.warn(`툴 왕복 ${MAX_TURNS}회를 넘겨 중단했다: ${question}`);
    return [
      "퐁이가 찾다가 길을 잃었어요. 질문을 조금 좁혀서 다시 물어봐 주세요.",
      "ポンイが探している途中で迷子になりました。質問を少し絞ってもう一度聞いてください。",
    ].join("\n");
  }

  /**
   * 지침과 툴 정의는 질문이 달라져도 똑같다. 그런데 툴 왕복마다 통째로 다시 올라가고,
   * query 툴 설명에는 뷰 9개의 스키마가 통으로 들어 있어 여기가 입력 토큰의 대부분이다.
   *
   * 마지막 툴에 캐시 지점을 찍으면 그 앞(지침 + 툴 전체)이 한 덩어리로 캐시된다.
   * 첫 호출은 1.25배로 쓰고 이어지는 왕복은 0.1배로 읽는다 — 6왕복 기준 약 70% 절감.
   * 질문 사이 간격이 멀어 캐시가 식어도 손해는 첫 호출의 0.25배뿐이다.
   */
  private systemPrompt(): Anthropic.TextBlockParam[] {
    return [
      {
        type: "text",
        text: buildInstructions(
          this.policy.categoryMenu(),
          SLACK_PERSONA + SLACK_FORMAT_NOTE,
        ),
      },
    ];
  }

  private toolDefinitions(): Anthropic.Tool[] {
    return [
      {
        name: "policy",
        description: policyToolDescription(this.policy.categoryMenu()),
        input_schema: {
          type: "object",
          properties: {
            topic: {
              type: "string",
              description:
                "카테고리 이름 / 문서 slug / 사용자의 질문. 비우면 카테고리 메뉴.",
            },
          },
        },
      },
      {
        name: "report_correction",
        description: correctionToolDescription(),
        input_schema: {
          type: "object",
          properties: {
            expected: {
              type: "string",
              description:
                "사람이 알려준 맞는 값. 값이 함께 오지 않았으면 넘기지 않는다.",
            },
          },
        },
      },
      {
        name: "campaign_board",
        description: campaignBoardToolDescription(),
        input_schema: {
          type: "object",
          properties: {
            manager_name: { type: "string", description: "담당자 이름." },
            manager_id: {
              type: "string",
              description: "담당자 어드민 id. 묻는 사람 본인이면 이쪽이 정확하다.",
            },
            stage: { type: "string", description: "단계. 비우면 전부." },
          },
        },
      },
      {
        name: "daily_alerts",
        description: dailyAlertsToolDescription(),
        input_schema: { type: "object", properties: {} },
      },
      {
        name: "screen_count",
        description: screenCountToolDescription(screenCountMenu()),
        input_schema: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "셀 숫자의 이름. 모르면 비워서 목록을 받는다.",
            },
          },
        },
      },
      {
        name: "query",
        description: queryToolDescription(this.query.describeSchema()),
        input_schema: {
          type: "object",
          properties: {
            sql: {
              type: "string",
              description:
                "실행할 SELECT 문. 읽기 전용이며 botview 스키마만 조회한다.",
            },
          },
          required: ["sql"],
        },
        cache_control: { type: "ephemeral" },
      },
    ];
  }

  /** 캐시가 실제로 맞고 있는지 확인할 수 있어야 한다 — 안 맞으면 조용히 비싸진다. */
  private logUsage(usage: Anthropic.Usage): void {
    this.logger.log(
      `토큰 입력 ${usage.input_tokens} / 캐시 기록 ${usage.cache_creation_input_tokens ?? 0}` +
        ` / 캐시 적중 ${usage.cache_read_input_tokens ?? 0} / 출력 ${usage.output_tokens}`,
    );
  }

  private async runTools(
    content: Anthropic.ContentBlock[],
    context: { threadKey: string; slackUserId?: string; correction: string },
  ): Promise<Anthropic.ToolResultBlockParam[]> {
    const calls = content.filter(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
    );

    return Promise.all(
      calls.map(async (call) => {
        const input = (call.input ?? {}) as Record<string, unknown>;
        const outcome = await this.runTool(call.name, input, context);

        return {
          type: "tool_result" as const,
          tool_use_id: call.id,
          content: outcome.text,
          ...(outcome.isError ? { is_error: true } : {}),
        };
      }),
    );
  }

  private async runTool(
    name: string,
    input: Record<string, unknown>,
    context: { threadKey: string; slackUserId?: string; correction: string },
  ): Promise<{ text: string; isError?: boolean }> {
    if (name === "policy") return runPolicyTool(this.policy, asText(input.topic));
    if (name === "report_correction") {
      return this.recordCorrection(input, context);
    }
    if (name === "campaign_board") {
      return runCampaignBoard(this.campaignBoard, this.identity, {
        managerName: asText(input.manager_name),
        managerId: asText(input.manager_id),
        stage: asText(input.stage),
      });
    }
    if (name === "daily_alerts") return runDailyAlerts(this.dailyAlerts);
    if (name === "screen_count") {
      this.logger.log(`화면 숫자 조회 :: ${asText(input.name) ?? "(목록)"}`);
      return runScreenCount(this.admin, asText(input.name));
    }
    return runQueryTool(this.query, asText(input.sql));
  }

  private async saveExplicitCorrection(
    threadKey: string,
    correction: string,
  ): Promise<string> {
    try {
      const attached = await this.history.recordCorrection({
        threadKey,
        correction,
      });
      if (!attached) {
        return [
          "이 스레드에는 아직 퐁이가 한 답이 없어요. 어떤 답이 틀렸는지 알려주세요.",
          "このスレッドにはまだポンイの回答がありません。どの回答が違うか教えてください。",
        ].join("\n");
      }
    } catch (error) {
      this.logger.error(`정정을 기록하지 못했다: ${String(error)}`);
      return [
        "기록에 실패했어요. 관리자에게 알려 주세요.",
        "記録に失敗しました。管理者にお知らせください。",
      ].join("\n");
    }
    return [
      "기록했어요. 확인해서 고칠게요.",
      "記録しました。確認して直します。",
    ].join("\n");
  }

  /**
   * 어느 답에 붙는 지적인지는 DB 에서 찾는다 — 프로세스 메모리에 기대면 재배포 뒤
   * 들어온 지적이 갈 곳을 잃는다. 지적 원문은 지금 들어온 메시지 그대로 쓴다.
   */
  private async recordCorrection(
    input: Record<string, unknown>,
    context: { threadKey: string; correction: string },
  ): Promise<{ text: string; isError?: boolean }> {
    try {
      const attached = await this.history.recordCorrection({
        threadKey: context.threadKey,
        correction: context.correction,
        expected: asText(input.expected),
      });
      if (!attached) {
        return {
          text: "이 스레드에 짚을 답이 없다. 어떤 답이 틀렸는지 되물을 것.",
          isError: true,
        };
      }
    } catch (error) {
      this.logger.error(`정정을 기록하지 못했다: ${String(error)}`);
      return {
        text: "기록에 실패했다. 사용자에게 그대로 알릴 것.",
        isError: true,
      };
    }
    return {
      text: [
        "기록했다. 사용자에게 받았다고 짧게 답할 것.",
        "그 자리에서 고쳐 답하려 들지 말 것 — 틀린 이유를 모른 채 다시 답하면 또 틀린다.",
      ].join("\n"),
    };
  }

  private collectText(response: Anthropic.Message): string {
    return response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
  }
}

function asText(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
