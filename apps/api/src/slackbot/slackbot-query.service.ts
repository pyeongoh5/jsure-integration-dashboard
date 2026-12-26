import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaClient } from "@prisma/client";
import { capRows, toJsonSafe, type CappedRows } from "./cap-rows";

export type QueryResult = CappedRows;

/**
 * 슬랙봇 전용 읽기 연결.
 *
 * 앱 런타임용 PrismaService 와 분리된 별도 클라이언트다 — 접속 롤이 다르다.
 * SQL 을 파싱해 DROP 등을 막지 않는다. slackbot_ro 롤은 botview 스키마만 SELECT
 * 할 수 있고 default_transaction_read_only 가 켜져 있어 DB 가 이미 막는다.
 * 애플리케이션에서 한 번 더 막으면 우회 가능한 가짜 방어선만 늘어난다.
 */
@Injectable()
export class SlackbotQueryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SlackbotQueryService.name);
  private readonly client: PrismaClient | null;
  private schemaDoc = "";

  constructor(config: ConfigService) {
    const url = config.get<string>("SLACKBOT_DATABASE_URL");
    if (!url) {
      this.logger.warn(
        "SLACKBOT_DATABASE_URL 이 없어 슬랙봇 조회를 비활성화한다.",
      );
      this.client = null;
      return;
    }
    this.client = new PrismaClient({ datasourceUrl: url });
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) return;
    try {
      this.schemaDoc = await this.loadSchemaDoc();
    } catch (error) {
      // 부팅을 막지는 않는다 — 스키마 설명 없이도 질의 자체는 가능하고,
      // DB 가 잠시 불안정하다고 API 전체가 못 뜨는 건 과하다.
      this.logger.error(`스키마 설명을 읽지 못했다: ${String(error)}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.$disconnect();
  }

  /**
   * 모델에게 보여줄 스키마 설명. DB 에서 직접 읽으므로 뷰를 고치면 재시작만으로
   * 반영된다 — 코드에 스키마를 복사해두고 어긋나는 일이 없다.
   */
  describeSchema(): string {
    return this.schemaDoc;
  }

  async run(sql: string): Promise<QueryResult> {
    if (!this.client) {
      throw new Error("슬랙봇 조회가 설정되지 않았다(SLACKBOT_DATABASE_URL).");
    }

    const raw = await this.client.$queryRawUnsafe<unknown[]>(sql);
    return capRows((toJsonSafe(raw) as unknown[]) ?? []);
  }

  /** botview 의 뷰·컬럼·주석을 읽어 사람이 읽을 수 있는 스키마 문서로 만든다. */
  private async loadSchemaDoc(): Promise<string> {
    if (!this.client) return "";

    const columns = await this.client.$queryRawUnsafe<
      { view_name: string; column_name: string; data_type: string }[]
    >(`
      SELECT c.table_name AS view_name, c.column_name, c.data_type
      FROM information_schema.columns c
      JOIN information_schema.views v
        ON v.table_schema = c.table_schema AND v.table_name = c.table_name
      WHERE c.table_schema = 'botview'
      ORDER BY c.table_name, c.ordinal_position
    `);

    const comments = await this.client.$queryRawUnsafe<
      { view_name: string; comment: string | null }[]
    >(`
      SELECT c.relname AS view_name, obj_description(c.oid) AS comment
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'botview' AND c.relkind = 'v'
    `);

    const commentByView = new Map(
      comments.map((row) => [row.view_name, row.comment ?? ""]),
    );

    const byView = new Map<string, string[]>();
    for (const column of columns) {
      const list = byView.get(column.view_name) ?? [];
      list.push(`${column.column_name} ${column.data_type}`);
      byView.set(column.view_name, list);
    }

    const blocks = [...byView.entries()].map(([view, cols]) => {
      const comment = commentByView.get(view);
      const header = comment ? `-- ${comment}\n${view}` : view;
      return `${header}(${cols.join(", ")})`;
    });

    return blocks.join("\n\n");
  }
}
