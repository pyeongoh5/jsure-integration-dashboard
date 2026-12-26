import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/** 긴 글이 통째로 들어와 테이블을 채우지 않게 자른다. 판단에 필요한 건 앞부분이다. */
const MAX_FIELD = 2000;

export type CorrectionInput = {
  threadKey: string;
  slackUserId?: string;
  question: string;
  answer: string;
  correction: string;
  expected?: string;
};

/**
 * 봇이 틀렸다는 지적을 남겨 둔다.
 *
 * 지적은 스레드에 흩어져 사라진다. 모아 두면 어떤 질문이 반복해서 틀리는지 보이고,
 * 그게 정책 문서와 지침을 고칠 근거가 된다 — 오늘 숫자 문제를 고친 방식 그대로다.
 *
 * 로그가 아니라 테이블에 넣는다. 로그는 재배포하면 날아가서 "나중에 한번에 정리" 가
 * 안 된다.
 */
@Injectable()
export class SlackbotCorrectionService {
  private readonly logger = new Logger(SlackbotCorrectionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: CorrectionInput): Promise<void> {
    await this.prisma.slackbotCorrection.create({
      data: {
        threadKey: input.threadKey,
        slackUserId: input.slackUserId ?? null,
        question: clip(input.question),
        answer: clip(input.answer),
        correction: clip(input.correction),
        expected: input.expected ? clip(input.expected) : null,
      },
    });
    this.logger.warn(
      `정정 접수 :: ${input.threadKey} :: ${clip(input.correction, 200)}`,
    );
  }
}

function clip(text: string, max = MAX_FIELD): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}
