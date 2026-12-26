export type Turn = { role: "user" | "assistant"; content: string };

/**
 * 스레드별 대화 맥락.
 *
 * "진행중인 캠페인 몇 개야" → "어떤건지 알려줘" 처럼 이어지는 질문에 답하려면
 * 직전 대화가 필요하다. 툴 호출·조회 결과는 빼고 질문과 최종 답만 남긴다 —
 * 조회 결과는 금방 커지는 데다, 다시 물으면 어차피 새로 조회하는 편이 맞다.
 *
 * ponytail: 프로세스 메모리에 둔다. 재배포하면 진행 중이던 스레드의 맥락이
 * 사라지고, 인스턴스를 늘리면 요청이 갈린다. 그게 걸리기 시작하면
 * Slack conversations.replies 로 스레드를 직접 읽어 복원한다(channels:history 스코프 필요).
 */
export class ThreadMemory {
  private readonly threads = new Map<string, Turn[]>();

  constructor(
    private readonly maxTurns = 10,
    private readonly maxThreads = 200,
  ) {}

  get(key: string): Turn[] {
    return this.threads.get(key) ?? [];
  }

  /** 정정 기록에 넣을 "무엇을 묻고 무엇이라 답했는지". 없으면 빈 문자열. */
  lastExchange(key: string): { question: string; answer: string } {
    const turns = this.get(key);
    const answer = turns.at(-1);
    const question = turns.at(-2);
    return {
      question: question?.role === "user" ? question.content : "",
      answer: answer?.role === "assistant" ? answer.content : "",
    };
  }

  append(key: string, question: string, answer: string): void {
    const turns = [
      ...this.get(key),
      { role: "user" as const, content: question },
      { role: "assistant" as const, content: answer },
    ];

    // 다시 넣어 맨 뒤로 보낸다 — 오래 쓰이지 않은 스레드가 앞에 남아 먼저 밀린다.
    this.threads.delete(key);
    this.threads.set(key, turns.slice(-this.maxTurns * 2));

    while (this.threads.size > this.maxThreads) {
      const oldest = this.threads.keys().next().value;
      if (oldest === undefined) break;
      this.threads.delete(oldest);
    }
  }
}
