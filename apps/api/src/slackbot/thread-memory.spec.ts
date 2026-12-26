import { ThreadMemory } from "./thread-memory";

describe("ThreadMemory", () => {
  it("처음 보는 스레드는 빈 맥락이다", () => {
    expect(new ThreadMemory().get("C1:1.1")).toEqual([]);
  });

  it("질문과 답을 순서대로 쌓는다", () => {
    const memory = new ThreadMemory();
    memory.append("C1:1.1", "진행중인 캠페인 몇 개야", "2개입니다.");
    memory.append("C1:1.1", "어떤건지 알려줘", "Nohd Clinic, EAT THE FIT");

    expect(memory.get("C1:1.1")).toEqual([
      { role: "user", content: "진행중인 캠페인 몇 개야" },
      { role: "assistant", content: "2개입니다." },
      { role: "user", content: "어떤건지 알려줘" },
      { role: "assistant", content: "Nohd Clinic, EAT THE FIT" },
    ]);
  });

  it("스레드끼리 섞이지 않는다", () => {
    const memory = new ThreadMemory();
    memory.append("C1:1.1", "첫 스레드", "답1");
    memory.append("C1:2.2", "둘째 스레드", "답2");

    expect(memory.get("C1:1.1")).toHaveLength(2);
    expect(memory.get("C1:2.2")[0]?.content).toBe("둘째 스레드");
  });

  it("오래된 턴을 버려 한 스레드가 무한정 커지지 않게 한다", () => {
    const memory = new ThreadMemory(2);
    memory.append("C1:1.1", "질문1", "답1");
    memory.append("C1:1.1", "질문2", "답2");
    memory.append("C1:1.1", "질문3", "답3");

    expect(memory.get("C1:1.1").map((turn) => turn.content)).toEqual([
      "질문2",
      "답2",
      "질문3",
      "답3",
    ]);
  });

  it("스레드 수가 넘치면 가장 오래 쓰이지 않은 것부터 버린다", () => {
    const memory = new ThreadMemory(10, 2);
    memory.append("a", "질문", "답");
    memory.append("b", "질문", "답");
    memory.append("a", "다시 질문", "답"); // a 를 최근으로 끌어올린다
    memory.append("c", "질문", "답");

    expect(memory.get("b")).toEqual([]);
    expect(memory.get("a")).toHaveLength(4);
    expect(memory.get("c")).toHaveLength(2);
  });
});
