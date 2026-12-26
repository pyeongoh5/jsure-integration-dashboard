import Anthropic from "@anthropic-ai/sdk";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SlackbotPolicyService } from "./slackbot-policy.service";
import { SlackbotQueryService } from "./slackbot-query.service";
import {
  buildInstructions,
  policyToolDescription,
  queryToolDescription,
  runPolicyTool,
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
  async answer(question: string, threadKey: string): Promise<string> {
    if (!this.anthropic) {
      // 모델을 거치지 않는 경로라 페르소나가 적용되지 않는다. 여기서 직접 맞춘다.
      return "지금은 퐁이가 답할 수 없어요. 관리자에게 알려 주세요.";
    }

    const messages: Anthropic.MessageParam[] = [
      ...this.memory.get(threadKey),
      { role: "user", content: question },
    ];

    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      const response = await this.anthropic.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: buildInstructions(
          this.policy.categoryMenu(),
          SLACK_PERSONA + SLACK_FORMAT_NOTE,
        ),
        tools: this.toolDefinitions(),
        messages,
      });

      if (response.stop_reason !== "tool_use") {
        const text = this.collectText(response) || "알 수 없음.";
        this.memory.append(threadKey, question, text);
        return text;
      }

      messages.push({ role: "assistant", content: response.content });
      messages.push({
        role: "user",
        content: await this.runTools(response.content),
      });
    }

    this.logger.warn(`툴 왕복 ${MAX_TURNS}회를 넘겨 중단했다: ${question}`);
    return "퐁이가 찾다가 길을 잃었어요. 질문을 조금 좁혀서 다시 물어봐 주세요.";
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
      },
    ];
  }

  private async runTools(
    content: Anthropic.ContentBlock[],
  ): Promise<Anthropic.ToolResultBlockParam[]> {
    const calls = content.filter(
      (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
    );

    return Promise.all(
      calls.map(async (call) => {
        const input = (call.input ?? {}) as Record<string, unknown>;
        const outcome =
          call.name === "policy"
            ? runPolicyTool(this.policy, asText(input.topic))
            : await runQueryTool(this.query, asText(input.sql));

        return {
          type: "tool_result" as const,
          tool_use_id: call.id,
          content: outcome.text,
          ...(outcome.isError ? { is_error: true } : {}),
        };
      }),
    );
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
