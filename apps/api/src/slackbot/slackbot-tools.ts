import type { SlackbotPolicyService } from "./slackbot-policy.service";
import type { SlackbotQueryService } from "./slackbot-query.service";

/**
 * 모델에게 주는 지침과 툴 두 개의 실행부.
 *
 * MCP 서버(Claude Desktop·Claude Code 용)와 슬랙 봇이 같은 것을 쓴다. 한쪽만
 * 고쳐서 답이 갈리는 일을 막으려고 여기 한 곳에 둔다.
 */

export type ToolOutcome = { text: string; isError?: boolean };

/**
 * 쓰는 사람은 개발 지식이 없고, 답을 찾아가는 과정이 아니라 답을 원한다.
 * 그래서 두 가지를 강하게 못박는다 — (1) 과정을 쓰지 말 것, (2) 모르면 모른다고 할 것.
 * 특히 (2)가 중요하다. 컬럼 이름에서 업무 규칙을 유추하면 그럴듯하지만 틀린 답이
 * 나오는데, 개발자가 아닌 사람은 그 오류를 알아챌 방법이 없다.
 */
export function buildInstructions(categoryMenu: string, extra = ""): string {
  return [
    "J-SURE 인플루언서 캠페인 운영 데이터에 답하는 서버다.",
    "",
    "## 쓰는 사람",
    "개발 지식이 없는 운영 담당자다. SQL·컬럼명·테이블 구조를 모르고, 알 필요도 없다.",
    "질문에 대한 '답'을 원하지, 답을 찾아가는 과정을 보고 싶어하지 않는다.",
    "",
    "## 답변 형식",
    "- 결론부터 한 문장으로 쓴다. 숫자를 물었으면 숫자가 첫 문장에 나와야 한다.",
    "- 과정을 쓰지 않는다. 어떤 툴을 썼는지, 어떤 SQL 을 짰는지, 어느 뷰를 봤는지 말하지 않는다.",
    "- SQL·컬럼명·테이블명·상태 enum 원문(APPROVED 등)을 답에 넣지 않는다. 우리말로 바꿔 쓴다.",
    "- 목록은 5건 이하로. 더 많으면 개수만 말하고 '전부 볼까요?' 라고 묻는다.",
    "- 묻지 않은 것을 덧붙이지 않는다. 추가 분석 제안도 하지 않는다.",
    "",
    "## 모르면 모른다고 한다 — 가장 중요",
    "데이터나 정책 문서로 확인되지 않는 것은 추측하지 않는다. 다음 중 하나로 답한다:",
    "- 확인된 답",
    "- '알 수 없음' + 무엇이 없어서 알 수 없는지 한 줄",
    "- '해당 없음' (조회했으나 결과가 0건)",
    "",
    "컬럼 이름·상태값 이름에서 업무 규칙을 유추하지 않는다.",
    "예: status 가 COMPLETED 라고 해서 정산까지 끝났다고 단정하지 않는다.",
    "업무 규칙이 필요하면 policy 툴로 확인하고, 문서에 없으면 '알 수 없음' 이라고 답한다.",
    "쓰는 사람은 틀린 답을 검증할 방법이 없다. 틀린 답은 모르는 것보다 나쁘다.",
    "",
    "## 데이터 출처",
    "캠페인·응모·투고·정산의 현재 상태는 반드시 query 로 조회해 답한다.",
    "사람이 적어둔 메모·시트·대화는 누락과 번복이 있어 집계하면 실제와 다른 숫자가 나온다.",
    "그런 내용과 조회 결과가 다르면 조회 결과가 맞다.",
    "",
    "## 순서",
    "1. 상태의 의미·기한 계산·정산 기준처럼 업무 규칙이 걸린 질문이면 policy 를 먼저 호출한다.",
    "   단순 건수·목록 질문은 바로 query 로 간다 — 불필요한 왕복은 답을 늦춘다.",
    "2. query 로 조회한다. 결과가 100행을 넘으면 집계해서 다시 조회한다.",
    "3. 결론을 한국어로 한두 문장 쓴다.",
    "",
    "## 정책을 막연하게 물었을 때",
    "'운영 정책 알려줘', '무슨 규칙이 있어?' 처럼 범위가 넓은 질문에는 전부 설명하지 않는다.",
    "policy 를 인자 없이 호출해 카테고리 메뉴를 받고, 그대로 제시한 뒤 되묻는다.",
    "",
    "  어떤 정책을 알려드릴까요?",
    "  - 응모 (2건)",
    "  - 캠페인 (1건)",
    "  - 정산 (1건)",
    "",
    "사용자가 '응모 정책 알려줘' 라고 하면 policy 에 '응모' 를 넘긴다.",
    "문서가 여러 건이면 제목만 보여주고 다시 한 번 좁힌다. 한 건이면 바로 설명한다.",
    "본문을 그대로 붙여넣지 말고, 개발 용어를 걷어내 우리말로 풀어 설명한다.",
    "",
    "## 개인정보",
    "전화번호·주소·계좌·생년월일은 조회 자체가 불가능하다. 요청받으면 '조회할 수 없다'고 답하고",
    "어드민 화면에서 확인하도록 안내한다. 우회를 시도하지 않는다.",
    "이름은 마스킹된 형태(김**)로만 나온다. 구분이 필요하면 id 를 함께 제시한다.",
    "",
    "## 등록된 정책 카테고리",
    categoryMenu,
    extra,
  ]
    .join("\n")
    .trimEnd();
}

/** 슬랙은 마크다운 표를 렌더링하지 않는다. 봇 경로에서만 덧붙인다. */
export const SLACK_FORMAT_NOTE = [
  "",
  "## 슬랙 출력",
  "슬랙 메시지로 나간다. 표·헤딩(#)·굵은 글씨 문법은 깨지므로 쓰지 않는다.",
  "여러 건은 `-` 로 시작하는 짧은 줄로 나열한다. 3~4줄을 넘기지 않는다.",
].join("\n");

export function policyToolDescription(categoryMenu: string): string {
  return [
    "J-SURE 운영의 업무 규칙(정책) 문서를 읽는다.",
    "상태값의 의미, 기한 계산, 정산 규칙처럼 데이터만 봐서는 알 수 없는 것을 답할 때 먼저 읽는다.",
    "",
    "topic 을 비우면 카테고리 메뉴를 돌려준다. 사용자가 '운영 정책 알려줘' 처럼",
    "막연하게 물었을 때는 이 메뉴를 그대로 제시하고 어떤 것을 볼지 되묻는다.",
    "카테고리 이름을 주면 그 안의 문서 목록을, 문서 slug 나 구체적인 질문을 주면 본문을 돌려준다.",
    "",
    "카테고리:",
    categoryMenu,
  ].join("\n");
}

export function queryToolDescription(schemaDoc: string): string {
  return [
    "J-SURE 인플루언서 캠페인 운영 데이터를 SQL 로 조회한다.",
    "캠페인 모집·마감, 응모 현황, 투고와 인사이트, 정산 상태, 탈퇴 신청 등을 답할 때 쓴다.",
    "운영 현황의 유일한 근거다.",
    "",
    "규칙:",
    "- SELECT 만 가능하다. 쓰기는 DB 에서 막혀 있다.",
    "- 스키마 접두사 없이 뷰 이름만 쓴다 (search_path 가 botview 로 고정돼 있다).",
    "- 개인정보(전화번호·주소·계좌·생년월일)는 애초에 존재하지 않는다. 요청받아도 조회할 수 없다.",
    "- 인플루언서 실명은 name_masked 로만 제공된다. 특정이 필요하면 id 를 함께 제시할 것.",
    "- 결과는 최대 100행이다. 목록이 길어질 것 같으면 count·group by 로 집계할 것.",
    "- 금액은 JPY 기준이다.",
    "",
    "사용 가능한 뷰:",
    "",
    schemaDoc || "(스키마를 읽지 못했다. 먼저 간단한 질의로 확인할 것.)",
  ].join("\n");
}

export function runPolicyTool(
  policy: SlackbotPolicyService,
  topic?: string,
): ToolOutcome {
  if (!topic?.trim()) {
    return {
      text: [
        "아래는 카테고리 목록이다. 사용자에게 그대로 제시하고 어떤 정책을 볼지 되물을 것.",
        "카테고리 전체 내용을 한꺼번에 풀어놓지 말 것.",
        "",
        policy.categoryMenu(),
      ].join("\n"),
    };
  }

  const found = policy.lookup(topic);
  if (found.kind === "none") {
    return {
      text: [
        "관련 정책 문서가 없다. 이 주제는 아직 문서화되지 않았으므로 추측해서 답하지 말 것.",
        "'알 수 없음' 으로 답하고 아래 카테고리 중 하나를 안내할 것.",
        "",
        policy.categoryMenu(),
      ].join("\n"),
    };
  }
  if (found.kind === "list") {
    return {
      text: [
        "이 카테고리에는 아래 문서들이 있다. 사용자에게 제목만 제시하고 어떤 것을 볼지 되물을 것.",
        "",
        found.text,
      ].join("\n"),
    };
  }
  return { text: found.text };
}

export async function runQueryTool(
  query: SlackbotQueryService,
  sql?: string,
): Promise<ToolOutcome> {
  if (!sql) return { text: "sql 인자가 비어 있다.", isError: true };
  try {
    const result = await query.run(sql);
    return {
      text: JSON.stringify(
        {
          rows: result.rows,
          rowCount: result.rowCount,
          ...(result.note ? { note: result.note } : {}),
        },
        null,
        2,
      ),
    };
  } catch (error) {
    // 에러를 그대로 돌려줘야 모델이 SQL 을 고쳐 재시도할 수 있다.
    const message = error instanceof Error ? error.message : String(error);
    return { text: `질의 실패: ${message}`, isError: true };
  }
}
