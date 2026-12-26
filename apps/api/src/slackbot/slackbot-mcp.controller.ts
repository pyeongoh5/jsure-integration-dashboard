import {
  Controller,
  Headers,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { SlackbotQueryService } from "./slackbot-query.service";
import { SlackbotPolicyService } from "./slackbot-policy.service";
import {
  buildInstructions,
  policyToolDescription,
  queryToolDescription,
  runPolicyTool,
  runQueryTool,
} from "./slackbot-tools";

type McpToolContent = { type: "text"; text: string };
type McpToolResult = { content: McpToolContent[]; isError?: boolean };

/**
 * registerTool 의 제네릭은 zod 스키마를 따라 타입을 전개하는데, 그 과정이 너무 깊어
 * TS2589(Type instantiation is excessively deep) 로 터진다. 등록 지점에서만 좁은
 * 시그니처로 고정한다 — 런타임 동작은 같고, 툴 핸들러 쪽 타입은 아래에서 직접 단다.
 */
type ToolRegistrar = {
  registerTool(
    name: string,
    config: { title?: string; description?: string; inputSchema?: unknown },
    handler: (args: Record<string, string>) => Promise<McpToolResult>,
  ): void;
};

function textResult(text: string, isError = false): McpToolResult {
  return { content: [{ type: "text", text }], ...(isError ? { isError } : {}) };
}

/**
 * 슬랙봇(및 Claude Desktop·Claude Code 등 MCP 클라이언트)이 붙는 엔드포인트.
 *
 * 전역 prefix 때문에 실제 경로는 /api/mcp 다.
 *
 * 세션 없는(stateless) Streamable HTTP 로 둔다 — 요청마다 서버·트랜스포트를 새로
 * 만든다. 질의 한 번이 완결되는 구조라 세션에 담아둘 상태가 없고, 인스턴스가
 * 여러 개로 늘어나도 세션 고정(sticky) 을 신경 쓸 필요가 없다.
 */
@Controller("mcp")
export class SlackbotMcpController {
  constructor(
    private readonly config: ConfigService,
    private readonly query: SlackbotQueryService,
    private readonly policy: SlackbotPolicyService,
  ) {}

  @Post()
  async handle(
    @Req() req: Request,
    @Res() res: Response,
    @Headers("authorization") authorization?: string,
  ): Promise<void> {
    this.assertAuthorized(authorization);

    const server = this.buildServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    // 연결이 끊기면 양쪽 다 정리한다 — 요청마다 새로 만들기 때문에 누수가 쌓인다.
    res.on("close", () => {
      void transport.close();
      void server.close();
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /**
   * 공개 엔드포인트에 사내 데이터 조회 툴이 붙어 있다. 토큰 없이는 열지 않는다.
   *
   * 슬랙에 붙일 때는 Slack identity auth(서명된 요청에 담겨 오는 user/team id)로
   * 바꾸고, 그 id 로 사람별 권한을 나눌 수 있다. 지금은 공유 토큰으로 시작한다 —
   * Claude Desktop 등으로 먼저 쓰기 위해서다.
   */
  private assertAuthorized(authorization?: string): void {
    const expected = this.config.get<string>("SLACKBOT_MCP_TOKEN");
    if (!expected) {
      throw new UnauthorizedException(
        "SLACKBOT_MCP_TOKEN 이 설정되지 않아 MCP 엔드포인트를 열 수 없습니다.",
      );
    }
    if (authorization !== `Bearer ${expected}`) {
      throw new UnauthorizedException("인증 토큰이 올바르지 않습니다.");
    }
  }

  private buildServer(): McpServer {
    const server = new McpServer(
      { name: "jsure-slackbot", version: "1.0.0" },
      { instructions: buildInstructions(this.policy.categoryMenu()) },
    );

    (server as unknown as ToolRegistrar).registerTool(
      "policy",
      {
        title: "업무 규칙 조회",
        description: policyToolDescription(this.policy.categoryMenu()),
        inputSchema: z.object({
          topic: z
            .string()
            .optional()
            .describe(
              "카테고리 이름 / 문서 slug / 사용자의 질문. 비우면 카테고리 메뉴.",
            ),
        }),
      },
      async ({ topic }: Record<string, string | undefined>) => {
        const outcome = runPolicyTool(this.policy, topic);
        return textResult(outcome.text, outcome.isError);
      },
    );

    (server as unknown as ToolRegistrar).registerTool(
      "query",
      {
        title: "사내 데이터 조회",
        description: queryToolDescription(this.query.describeSchema()),
        inputSchema: z.object({
          sql: z
            .string()
            .describe(
              "실행할 SELECT 문. 읽기 전용이며 botview 스키마만 조회한다.",
            ),
        }),
      },
      async ({ sql }: Record<string, string | undefined>) => {
        const outcome = await runQueryTool(this.query, sql);
        return textResult(outcome.text, outcome.isError);
      },
    );

    return server;
  }
}
