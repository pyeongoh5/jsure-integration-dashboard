import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/** 긴 글이 통째로 들어와 테이블을 채우지 않게 자른다. 판단에 필요한 건 앞부분이다. */
const MAX_FIELD = 4000;

/**
 * 봇이 주고받은 것과, 사람이 틀렸다고 짚어준 것을 남긴다.
 *
 * 질문을 전부 남기는 이유가 둘이다. 어떤 걸 묻는지 알아야 무엇을 문서로 옮길지
 * 정할 수 있고, 정정이 들어왔을 때 어느 질문에 붙는지를 프로세스 메모리가 아니라
 * 여기서 찾을 수 있다 — 재배포로 스레드 맥락이 날아가도 연결이 끊기지 않는다.
 *
 * 기록 실패가 답변을 막지는 않는다. 사람은 답을 받으러 온 것이지 우리 자료를
 * 쌓아주러 온 게 아니다.
 */
@Injectable()
export class SlackbotHistoryService {
  private readonly logger = new Logger(SlackbotHistoryService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recordExchange(input: {
    threadKey: string;
    slackUserId?: string;
    question: string;
    answer: string;
  }): Promise<void> {
    try {
      await this.prisma.slackbotExchange.create({
        data: {
          threadKey: input.threadKey,
          slackUserId: input.slackUserId ?? null,
          question: clip(input.question),
          answer: clip(input.answer),
        },
      });
    } catch (error) {
      this.logger.error(`주고받은 내용을 남기지 못했다: ${String(error)}`);
    }
  }

  /**
   * 그 스레드의 가장 최근 답에 지적을 붙인다.
   *
   * 이미 지적이 달린 답은 건너뛰고 그 앞을 찾는다 — "틀렸어" 다음에 "그것도 틀렸어"
   * 가 올 때 같은 행을 덮어쓰면 앞의 지적이 사라진다.
   */
  async recordCorrection(input: {
    threadKey: string;
    correction: string;
    expected?: string;
  }): Promise<boolean> {
    const target = await this.prisma.slackbotExchange.findFirst({
      where: { threadKey: input.threadKey, correctedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (!target) return false;

    await this.prisma.slackbotExchange.update({
      where: { id: target.id },
      data: {
        correction: clip(input.correction),
        expected: input.expected ? clip(input.expected) : null,
        correctedAt: new Date(),
      },
    });
    this.logger.warn(
      `정정 접수 :: ${input.threadKey} :: ${clip(input.correction, 200)}`,
    );
    return true;
  }
}

function clip(text: string, max = MAX_FIELD): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
