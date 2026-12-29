import {
  CAMPAIGN_STAGE_ORDER,
  CampaignStageSchema,
  EMPTY_CAMPAIGN_BOARD_FILTER,
  type AdminCampaignBoardResponse,
  type CampaignStage,
  type DailyActionAlertsResponse,
} from "@jsure/shared";

/**
 * 어드민 대시보드가 쓰는 집계를 그대로 부른다.
 *
 * 캠페인 "진행 상태" 는 deriveCampaignStage 가 정하는 4단계이고, "오늘 처리할 일" 은
 * 대시보드 알림이 세는 4가지다. 둘 다 코드에 정의가 있는데 봇이 모르면 SQL 로
 * 비슷한 걸 지어내고, 그 숫자는 화면과 다르다 — 담당자 이름으로 물었을 때 실제로
 * 왕복만 쓰다 답을 못 냈다.
 *
 * 돌려주는 것은 캠페인 제목과 단계, 그리고 건수뿐이다. 응모자 정보는 담지 않는다.
 */

/** 화면에 보이는 단계 이름. 봇이 영문 enum 을 그대로 말하지 않게 한다. */
const STAGE_LABEL: Record<CampaignStage, string> = {
  OPEN_PENDING: "오픈 대기",
  IN_PROGRESS: "진행 중",
  INSIGHT_COLLECTING: "인사이트 회수",
  SETTLEMENT_PENDING: "정산/종료 대기",
};

const ALERT_LABEL: Record<keyof DailyActionAlertsResponse, string> = {
  postOverdueCount: "투고 기한 초과",
  insightOverdueCount: "인사이트 기한 초과",
  deliveryUnconfirmedCount: "수령 확인 대기",
  withdrawalPendingCount: "탈퇴 신청 대기",
};

/** 한 번에 보여줄 캠페인 수. 넘으면 단계 건수로 답하게 한다. */
const MAX_ROWS = 20;

export type BoardSource = {
  board(
    filter: typeof EMPTY_CAMPAIGN_BOARD_FILTER,
  ): Promise<AdminCampaignBoardResponse>;
};

export type AlertSource = {
  counts(): Promise<DailyActionAlertsResponse>;
};

export type ManagerLookup = {
  findByName(name: string): Promise<{ id: string; name: string }[]>;
};

export function campaignBoardToolDescription(): string {
  return [
    "어드민 '진행 중 캠페인 실시간 현황' 과 같은 목록을 가져온다.",
    "",
    "캠페인의 진행 상태를 묻거나 담당자별 캠페인을 묻는 질문에는 **반드시** 이걸 쓴다.",
    "진행 상태는 응모 상태를 모아 코드가 판정하는 값이라 SQL 로는 같은 답이 안 나온다.",
    "",
    `단계: ${CAMPAIGN_STAGE_ORDER.map((stage) => `${stage}(${STAGE_LABEL[stage]})`).join(", ")}`,
    "",
    "manager_name 에 사람 이름을 주면 그 담당자의 캠페인만 본다. 묻는 사람 본인이면",
    "질문 앞에 적힌 어드민 id 를 manager_id 로 주는 편이 정확하다.",
    "stage 를 주면 그 단계만 본다. 비우면 전부.",
  ].join("\n");
}

export function dailyAlertsToolDescription(): string {
  return [
    "어드민 대시보드 '오늘 즉시 처리할 일' 건수를 가져온다.",
    "",
    "'오늘 처리해야 할 일', '지금 급한 거' 같은 질문에 쓴다. 무엇을 세는지가 화면에",
    "정해져 있으므로 직접 조합하지 않는다 — 조합하면 화면과 다른 목록이 나온다.",
    "",
    `세는 것: ${Object.values(ALERT_LABEL).join(", ")}`,
    "",
    "담당자별로는 나뉘지 않는다. 전사 기준이라고 밝히고 답할 것.",
  ].join("\n");
}

export async function runCampaignBoard(
  source: BoardSource,
  managers: ManagerLookup,
  input: { managerName?: string; managerId?: string; stage?: string },
): Promise<{ text: string; isError?: boolean }> {
  const stage = input.stage
    ? CampaignStageSchema.safeParse(input.stage)
    : null;
  if (stage && !stage.success) {
    return {
      text: `stage 가 올바르지 않다. ${CAMPAIGN_STAGE_ORDER.join(" / ")} 중 하나여야 한다.`,
      isError: true,
    };
  }

  const managerIds = await resolveManagerIds(managers, input);
  if ("error" in managerIds) return { text: managerIds.error, isError: true };

  const result = await source.board({
    ...EMPTY_CAMPAIGN_BOARD_FILTER,
    stage: stage?.success ? stage.data : null,
    managerIds: managerIds.ids,
  });

  const stageCounts = Object.fromEntries(
    CAMPAIGN_STAGE_ORDER.map((key) => [
      STAGE_LABEL[key],
      result.stageCounts[key],
    ]),
  );
  const rows = result.rows.slice(0, MAX_ROWS).map((row) => ({
    캠페인: row.title,
    진행상태: STAGE_LABEL[row.stage],
  }));

  return {
    text: JSON.stringify(
      {
        전체: result.total,
        단계별: stageCounts,
        목록: rows,
        ...(result.total > rows.length
          ? { 비고: `${rows.length}건만 담았다. 전부 필요하면 단계로 좁힐 것.` }
          : {}),
      },
      null,
      2,
    ),
  };
}

export async function runDailyAlerts(
  source: AlertSource,
): Promise<{ text: string }> {
  const counts = await source.counts();
  const labelled = Object.fromEntries(
    (Object.keys(ALERT_LABEL) as (keyof DailyActionAlertsResponse)[]).map(
      (key) => [ALERT_LABEL[key], counts[key]],
    ),
  );
  return { text: JSON.stringify(labelled, null, 2) };
}

async function resolveManagerIds(
  managers: ManagerLookup,
  input: { managerName?: string; managerId?: string },
): Promise<{ ids: string[] } | { error: string }> {
  if (input.managerId) return { ids: [input.managerId] };
  if (!input.managerName?.trim()) return { ids: [] };

  const found = await managers.findByName(input.managerName.trim());
  if (found.length === 0) {
    return { error: `'${input.managerName}' 이라는 담당자를 찾지 못했다.` };
  }
  // 동명이인이면 고르게 한다 — 아무나 집으면 남의 담당을 보여주게 된다.
  if (found.length > 1) {
    return {
      error: `'${input.managerName}' 으로 ${found.length}명이 나온다: ${found
        .map((manager) => manager.name)
        .join(", ")}. 정확한 이름을 다시 물을 것.`,
    };
  }
  return { ids: [found[0]!.id] };
}
