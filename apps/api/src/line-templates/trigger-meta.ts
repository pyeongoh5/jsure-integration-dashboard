import {
  isCommonLineTriggerKey,
  resolvePostingDeadline,
  type CampaignCategory,
  type CommonLineTriggerKey,
  type LineTemplateCategory,
  type LineTriggerKey,
  type TriggerVariable,
} from "@jsure/shared";
import type {
  CampaignApplication,
  Campaign,
  CampaignRecruit,
  Influencer,
  Settlement,
  SubmittedPost,
  SubmissionRejection,
} from "@prisma/client";
import {
  applicationRewardJpy,
  settlementAmounts,
} from "../settlements/ensure-settlement";

export type ApplicationWithRels = CampaignApplication & {
  campaign: Pick<
    Campaign,
    | "id"
    | "title"
    | "postingPeriodDays"
    | "rewardType"
    | "rewardJpy"
    | "productSummary"
    | "category"
    | "orderPeriodDays"
    | "publishStartAt"
    | "publishEndAt"
  > & {
    recruits: (Pick<
      CampaignRecruit,
      "subType" | "rewardJpy" | "productPriceJpy" | "productUrl"
    > & {
      options: { option: string; rewardJpy: number | null }[];
    })[];
  };
  influencer: Pick<Influencer, "id" | "name" | "lineUserId">;
  /** 응모가 선택한 서브타입 옵션 — 옵션별 보수 해석에 사용. */
  options: { subType: string; option: string }[];
};

export type DispatchContext = {
  application: ApplicationWithRels;
  post?: SubmittedPost | null;
  rejection?: SubmissionRejection | null;
  settlement?: Settlement | null;
  extra?: {
    resubmitDeadlineAt?: Date;
    finalDeadlineAt?: Date;
    remainingDays?: number;
  };
};

export type TriggerVariableWithResolver = TriggerVariable & {
  resolver: (ctx: DispatchContext) => string | null;
};

export type TriggerMetaEntry = {
  category: CampaignCategory;
  variables: TriggerVariableWithResolver[];
};

/**
 * 캠페인 응모 맥락 없이 인플루언서에게 직접 보내는 알림의 컨텍스트.
 * 응모가 없으므로 DispatchContext 와 모양이 다르고, 그래서 메타 표와 발송 경로를
 * 따로 둔다 (DispatchContext.application 을 optional 로 바꾸면 기존 캠페인 트리거
 * 50여 개의 resolver 가 전부 깨진다).
 */
export type CommonDispatchContext = {
  influencer: Pick<Influencer, "id" | "name" | "lineUserId">;
  withdrawal?: { rejectReason: string | null };
};

export type CommonTriggerVariableWithResolver = TriggerVariable & {
  resolver: (ctx: CommonDispatchContext) => string | null;
};

export type CommonTriggerMetaEntry = {
  category: "COMMON";
  variables: CommonTriggerVariableWithResolver[];
};

/** 캠페인 응모를 컨텍스트로 갖는 트리거 — TRIGGER_META 가 다루는 범위. */
export type CampaignLineTriggerKey = Exclude<LineTriggerKey, CommonLineTriggerKey>;

/**
 * Prisma include 형태 상수. 디스패치 컨텍스트에 필요한 캠페인/인플루언서 필드를
 * 5개 이상의 호출부에서 동일하게 사용하도록 하나의 상수로 통일한다.
 */
export const DISPATCH_APPLICATION_INCLUDE = {
  options: { select: { subType: true, option: true } },
  campaign: {
    select: {
      id: true,
      title: true,
      postingPeriodDays: true,
      rewardType: true,
      rewardJpy: true,
      productSummary: true,
      category: true,
      orderPeriodDays: true,
      publishStartAt: true,
      publishEndAt: true,
      recruits: {
        select: {
          subType: true,
          insightRequired: true,
          rewardJpy: true,
          productPriceJpy: true,
          productUrl: true,
          options: { select: { option: true, rewardJpy: true } },
        },
      },
    },
  },
  influencer: {
    select: {
      id: true,
      name: true,
      lineUserId: true,
    },
  },
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

function formatJstMonthDay(d: Date): string {
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
  }).formatToParts(d);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return `${month}月${day}日`;
}

function formatJpy(n: number): string {
  return new Intl.NumberFormat("ja-JP").format(n);
}

const influencerName: TriggerVariableWithResolver = {
  key: "influencerName",
  label: "인플루언서 이름",
  description: "신청자 인플루언서의 이름",
  sample: "山田花子",
  resolver: (ctx) => ctx.application.influencer.name ?? "",
};

const campaignTitle: TriggerVariableWithResolver = {
  key: "campaignTitle",
  label: "캠페인 제목",
  description: "신청한 캠페인의 제목",
  sample: "夏のコスメPRキャンペーン",
  resolver: (ctx) => ctx.application.campaign.title,
};

const campaignRewardJpy: TriggerVariableWithResolver = {
  key: "campaignRewardJpy",
  label: "보수액(엔)",
  description: "캠페인 보수 금액 (엔, 쉼표 포함) — 개별 보수 캠페인은 참여 서브타입 합산",
  sample: "15,000",
  resolver: (ctx) =>
    formatJpy(
      applicationRewardJpy(
        ctx.application.campaign,
        ctx.application.subTypes,
        ctx.application.options,
        ctx.application.rewardOverrideJpy,
      ),
    ),
};

const campaignPostingPeriodDays: TriggerVariableWithResolver = {
  key: "campaignPostingPeriodDays",
  label: "게시 기간(일)",
  description:
    "상품 수령 후 게시까지 허용 일수. 게시 기간이 설정된 캠페인에서는 실제 마감(게시 종료일)과 다를 수 있음 — 이 경우 postingDeadline 을 쓸 것",
  sample: "7",
  resolver: (ctx) => String(ctx.application.campaign.postingPeriodDays),
};

const campaignProductSummary: TriggerVariableWithResolver = {
  key: "campaignProductSummary",
  label: "상품 요약",
  description: "캠페인 상품 간단 설명",
  sample: "新発売のフェイスマスク",
  resolver: (ctx) => ctx.application.campaign.productSummary ?? "",
};

const trackingCarrier: TriggerVariableWithResolver = {
  key: "trackingCarrier",
  label: "배송업체",
  description: "발송 시 등록한 배송업체명",
  sample: "ヤマト運輸",
  resolver: (ctx) => ctx.application.trackingCarrier ?? "",
};

const trackingNumber: TriggerVariableWithResolver = {
  key: "trackingNumber",
  label: "추적번호",
  description: "배송업체에서 제공한 추적번호",
  sample: "1234-5678-9012",
  resolver: (ctx) => ctx.application.trackingNumber ?? "",
};

const applicationShippedDate: TriggerVariableWithResolver = {
  key: "applicationShippedDate",
  label: "발송일",
  description: "상품이 발송된 날짜 (JST 월/일)",
  sample: "7月10日",
  resolver: (ctx) =>
    ctx.application.shippedAt ? formatJstMonthDay(ctx.application.shippedAt) : "",
};

const applicationDeliveredDate: TriggerVariableWithResolver = {
  key: "applicationDeliveredDate",
  label: "배송완료일",
  description: "상품이 배송 완료된 날짜 (JST)",
  sample: "7月12日",
  resolver: (ctx) =>
    ctx.application.deliveredAt ? formatJstMonthDay(ctx.application.deliveredAt) : "",
};

const applicationReceivedDate: TriggerVariableWithResolver = {
  key: "applicationReceivedDate",
  label: "수령일",
  description: "인플루언서가 수령 확인한 날짜 (JST)",
  sample: "7月13日",
  resolver: (ctx) =>
    ctx.application.receivedAt ? formatJstMonthDay(ctx.application.receivedAt) : "",
};

const postingDeadline: TriggerVariableWithResolver = {
  key: "postingDeadline",
  label: "게시 마감일",
  description:
    "게시 마감일 (JST). 캠페인에 게시 기간이 설정되면 그 종료일, 없으면 수령일 + postingPeriodDays",
  sample: "7月20日",
  resolver: (ctx) => {
    const deadline = resolvePostingDeadline({
      publishEndAt: ctx.application.campaign.publishEndAt,
      anchorAt: ctx.application.receivedAt,
      postingPeriodDays: ctx.application.campaign.postingPeriodDays,
    });
    return deadline ? formatJstMonthDay(deadline) : "";
  },
};

const rejectReason: TriggerVariableWithResolver = {
  key: "rejectReason",
  label: "반려 사유",
  description: "관리자가 입력한 반려 코멘트",
  sample: "必須ハッシュタグを追加してください",
  resolver: (ctx) => ctx.rejection?.comment ?? "",
};

const resubmitDeadline: TriggerVariableWithResolver = {
  key: "resubmitDeadline",
  label: "재제출 기한",
  description: "반려 후 재제출 마감일 (JST)",
  sample: "7月20日",
  resolver: (ctx) =>
    ctx.extra?.resubmitDeadlineAt ? formatJstMonthDay(ctx.extra.resubmitDeadlineAt) : "",
};

const finalDeadline: TriggerVariableWithResolver = {
  key: "finalDeadline",
  label: "최종 기한",
  description: "반려 리마인더의 최종 기한 (JST)",
  sample: "7月21日",
  resolver: (ctx) =>
    ctx.extra?.finalDeadlineAt ? formatJstMonthDay(ctx.extra.finalDeadlineAt) : "",
};

const remainingDays: TriggerVariableWithResolver = {
  key: "remainingDays",
  label: "남은 일수",
  description: "게시 마감까지 남은 일수",
  sample: "3",
  resolver: (ctx) => (ctx.extra?.remainingDays != null ? String(ctx.extra.remainingDays) : ""),
};

const rewardJpy: TriggerVariableWithResolver = {
  key: "rewardJpy",
  label: "정산 금액(엔)",
  description: "정산 금액 (엔, 쉼표 포함)",
  sample: "15,000",
  resolver: (ctx) => (ctx.settlement ? formatJpy(ctx.settlement.amountJpy) : ""),
};

function subTypeLabel(value: string): string {
  switch (value) {
    case "INSTAGRAM":
      return "Instagram";
    case "TIKTOK":
      return "TikTok";
    case "X":
      return "X";
    case "YOUTUBE":
      return "YouTube";
    case "QOO10":
      return "Qoo10";
    case "LIPS":
      return "LIPS";
    case "ATCOSME":
      return "@cosme";
    default:
      return value;
  }
}

/** 투고 타입 라벨. 인플루언서에게 그대로 노출되므로 일본어 표기를 쓴다. */
function subTypeOptionLabel(value: string): string {
  switch (value) {
    case "FEED":
      return "フィード";
    case "REELS":
      return "リール";
    case "LIPS":
      return "LIPS";
    case "ATCOSME":
      return "@cosme";
    default:
      return value;
  }
}

const subType: TriggerVariableWithResolver = {
  key: "subType",
  label: "서브타입",
  description: "応募したプラットフォームの表示ラベル",
  sample: "Qoo10",
  resolver: (ctx) => ctx.application.subTypes.map(subTypeLabel).join("・"),
};

const subTypeWithOption: TriggerVariableWithResolver = {
  key: "subTypeWithOption",
  label: "서브타입(투고 타입)",
  description: "応募したプラットフォームと投稿タイプ（フィード / リール）",
  sample: "Instagram（リール）",
  resolver: (ctx) => {
    // 옵션은 서브타입마다 여러 개일 수 있어 서브타입 기준으로 모은다.
    const optionsBySubType = new Map<string, string[]>();
    for (const entry of ctx.application.options) {
      const bucket = optionsBySubType.get(entry.subType) ?? [];
      bucket.push(subTypeOptionLabel(entry.option));
      optionsBySubType.set(entry.subType, bucket);
    }
    return ctx.application.subTypes
      .map((value) => {
        const options = optionsBySubType.get(value);
        const label = subTypeLabel(value);
        // 옵션이 없는 서브타입(TikTok 등)은 플랫폼명만.
        return options?.length ? `${label}（${options.join("・")}）` : label;
      })
      .join("・");
  },
};

/** 참여 서브타입에 해당하는 recruit 중 가구매(QOO10) 모집 정보. */
function qooRecruit(ctx: DispatchContext) {
  return ctx.application.campaign.recruits.find(
    (recruit) => recruit.subType === "QOO10",
  );
}

const productPriceJpy: TriggerVariableWithResolver = {
  key: "productPriceJpy",
  label: "상품가격(엔)",
  description: "サブタイプごとの商品価格 (エン、カンマ入り)",
  sample: "3,000",
  resolver: (ctx) => {
    const price = qooRecruit(ctx)?.productPriceJpy;
    return price != null ? formatJpy(price) : "";
  },
};

const productUrl: TriggerVariableWithResolver = {
  key: "productUrl",
  label: "상품 URL",
  description: "商品ページのリンク",
  sample: "https://qoo10.jp/g/...",
  resolver: (ctx) => qooRecruit(ctx)?.productUrl ?? "",
};

const totalSettlementJpy: TriggerVariableWithResolver = {
  key: "totalSettlementJpy",
  label: "정산 예상액(엔)",
  description: "報酬 + 商品価格 の合計 (エン、カンマ入り)",
  sample: "8,000",
  resolver: (ctx) => {
    const { rewardAmountJpy, productRefundJpy } = settlementAmounts(
      ctx.application.campaign,
      ctx.application.subTypes,
      ctx.application.options,
      { actualPaymentJpy: ctx.application.actualPaymentJpy },
      ctx.application.rewardOverrideJpy,
    );
    return formatJpy(rewardAmountJpy + productRefundJpy);
  },
};

const orderNumber: TriggerVariableWithResolver = {
  key: "orderNumber",
  label: "주문번호",
  description: "インフルエンサーが提出した注文番号",
  sample: "ORD-20260703-0001",
  resolver: (ctx) => ctx.application.orderNumber ?? "",
};

const orderSubmittedDate: TriggerVariableWithResolver = {
  key: "orderSubmittedDate",
  label: "주문 제출일",
  description: "注文情報を提出した日 (JST 月日)",
  sample: "7月3日",
  resolver: (ctx) =>
    ctx.application.orderSubmittedAt ? formatJstMonthDay(ctx.application.orderSubmittedAt) : "",
};

const reviewDeadline: TriggerVariableWithResolver = {
  key: "reviewDeadline",
  label: "리뷰 마감일",
  description:
    "レビュー提出期限 (JST). 게시 기간이 설정되면 그 종료일, 없으면 orderSubmittedAt + postingPeriodDays",
  sample: "7月17日",
  resolver: (ctx) => {
    const deadline = resolvePostingDeadline({
      publishEndAt: ctx.application.campaign.publishEndAt,
      anchorAt: ctx.application.orderSubmittedAt,
      postingPeriodDays: ctx.application.campaign.postingPeriodDays,
    });
    return deadline ? formatJstMonthDay(deadline) : "";
  },
};

const orderDeadline: TriggerVariableWithResolver = {
  key: "orderDeadline",
  label: "주문 마감일",
  description: "注文期限 (承認日 + キャンペーンの注文期限日数)",
  sample: "7月10日",
  resolver: (ctx) => {
    const { reviewedAt } = ctx.application;
    const { orderPeriodDays } = ctx.application.campaign;
    if (!reviewedAt || orderPeriodDays == null) return "";
    return formatJstMonthDay(new Date(reviewedAt.getTime() + orderPeriodDays * DAY_MS));
  },
};

const reviewUrl: TriggerVariableWithResolver = {
  key: "reviewUrl",
  label: "리뷰 URL",
  description: "提出されたレビューURL",
  sample: "https://www.cosme.net/...",
  resolver: (ctx) => ctx.post?.url ?? "",
};

const BASE_VARS: TriggerVariableWithResolver[] = [
  influencerName,
  campaignTitle,
  campaignRewardJpy,
  campaignPostingPeriodDays,
  campaignProductSummary,
  // 참여 서브타입은 어느 트리거에서든 응모에서 바로 구할 수 있어 공통으로 둔다.
  subType,
  subTypeWithOption,
];

function withBase(...extra: TriggerVariableWithResolver[]): TriggerVariableWithResolver[] {
  return [...BASE_VARS, ...extra];
}

export const TRIGGER_META: Record<CampaignLineTriggerKey, TriggerMetaEntry> = {
  SNS_APPLICATION_APPLIED: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_APPLICATION_APPROVED: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_APPLICATION_REJECTED: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_APPLICATION_SHIPPED: {
    category: "SNS",
    variables: withBase(trackingCarrier, trackingNumber, applicationShippedDate),
  },
  // 송장 채번 전 선발송 — 번호가 없으므로 번호 변수를 주지 않는다
  SNS_APPLICATION_SHIPPED_TRACKING_PENDING: {
    category: "SNS",
    variables: withBase(applicationShippedDate),
  },
  // 사후 송장 등록 안내 — 번호가 비어 있다가 처음 채워진 시점에만 나간다
  SNS_APPLICATION_TRACKING_REGISTERED: {
    category: "SNS",
    variables: withBase(trackingCarrier, trackingNumber, applicationShippedDate),
  },
  SNS_APPLICATION_DELIVERED: {
    category: "SNS",
    variables: withBase(
      trackingCarrier,
      trackingNumber,
      applicationShippedDate,
      applicationDeliveredDate,
    ),
  },
  SNS_APPLICATION_DELIVERY_REMINDER: {
    category: "SNS",
    // 같은 배송 건을 다시 안내하므로 배송 완료 트리거와 변수를 맞춘다.
    variables: withBase(
      trackingCarrier,
      trackingNumber,
      applicationShippedDate,
      applicationDeliveredDate,
    ),
  },
  SNS_APPLICATION_RECEIPT_CONFIRMED: {
    category: "SNS",
    variables: withBase(applicationDeliveredDate, applicationReceivedDate, postingDeadline),
  },
  SNS_POST_SUBMITTED: {
    category: "SNS",
    variables: withBase(applicationReceivedDate, postingDeadline),
  },
  SNS_POST_DEADLINE_REMINDER: {
    category: "SNS",
    variables: withBase(remainingDays, postingDeadline),
  },
  SNS_POST_FINAL_DEADLINE_REMINDER: {
    category: "SNS",
    // 같은 마감을 더 긴급한 톤으로 다시 안내하므로 3일 전 트리거와 변수를 맞춘다.
    variables: withBase(remainingDays, postingDeadline),
  },
  SNS_POST_OVERDUE_REMINDER: {
    category: "SNS",
    // 마감이 이미 지난 시점이라 남은 일수는 의미가 없어 제공하지 않는다.
    variables: withBase(postingDeadline),
  },
  SNS_POST_APPROVED: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_POST_REJECTED: {
    category: "SNS",
    variables: withBase(rejectReason, resubmitDeadline),
  },
  SNS_POST_REJECTION_REMINDER: {
    category: "SNS",
    variables: withBase(rejectReason, finalDeadline),
  },
  SNS_INSIGHT_REMINDER: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_INSIGHT_SUBMITTED: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_INSIGHT_OVERDUE_REMINDER: {
    category: "SNS",
    variables: withBase(),
  },
  SNS_SETTLEMENT_COMPLETED: {
    category: "SNS",
    variables: withBase(rewardJpy),
  },
  SNS_CAMPAIGN_COMPLETED: {
    category: "SNS",
    variables: withBase(),
  },
  FAKE_PURCHASE_APPLICATION_APPLIED: {
    category: "FAKE_PURCHASE",
    variables: withBase(productPriceJpy, productUrl, totalSettlementJpy),
  },
  FAKE_PURCHASE_APPLICATION_APPROVED: {
    category: "FAKE_PURCHASE",
    variables: withBase(productPriceJpy, productUrl, totalSettlementJpy),
  },
  FAKE_PURCHASE_APPLICATION_REJECTED: {
    category: "FAKE_PURCHASE",
    variables: withBase(rejectReason),
  },
  FAKE_PURCHASE_ORDER_DEADLINE_REMINDER: {
    category: "FAKE_PURCHASE",
    // "지금 여기서 주문하세요"가 목적이라 상품 링크·가격을 함께 제공한다.
    variables: withBase(productUrl, productPriceJpy, orderDeadline, remainingDays),
  },
  FAKE_PURCHASE_ORDER_EXPIRED: {
    category: "FAKE_PURCHASE",
    variables: withBase(orderDeadline),
  },
  FAKE_PURCHASE_ORDER_SUBMITTED: {
    category: "FAKE_PURCHASE",
    variables: withBase(orderNumber, orderSubmittedDate, reviewDeadline),
  },
  FAKE_PURCHASE_REVIEW_SUBMITTED: {
    category: "FAKE_PURCHASE",
    variables: withBase(reviewUrl),
  },
  FAKE_PURCHASE_REVIEW_APPROVED: {
    category: "FAKE_PURCHASE",
    variables: withBase(reviewUrl, totalSettlementJpy),
  },
  FAKE_PURCHASE_REVIEW_REJECTED: {
    category: "FAKE_PURCHASE",
    variables: withBase(reviewUrl, rejectReason),
  },
  FAKE_PURCHASE_REVIEW_DEADLINE_REMINDER: {
    category: "FAKE_PURCHASE",
    variables: withBase(reviewDeadline, remainingDays),
  },
  FAKE_PURCHASE_REVIEW_FINAL_DEADLINE_REMINDER: {
    category: "FAKE_PURCHASE",
    variables: withBase(reviewDeadline, remainingDays),
  },
  FAKE_PURCHASE_REVIEW_OVERDUE_REMINDER: {
    category: "FAKE_PURCHASE",
    variables: withBase(reviewDeadline),
  },
  FAKE_PURCHASE_SETTLEMENT_COMPLETED: {
    category: "FAKE_PURCHASE",
    variables: withBase(totalSettlementJpy),
  },
  SIMPLE_REVIEW_APPLICATION_APPLIED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(),
  },
  SIMPLE_REVIEW_APPLICATION_APPROVED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(postingDeadline),
  },
  SIMPLE_REVIEW_APPLICATION_REJECTED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(rejectReason),
  },
  SIMPLE_REVIEW_APPLICATION_SHIPPED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(trackingCarrier, trackingNumber, applicationShippedDate),
  },
  SIMPLE_REVIEW_APPLICATION_SHIPPED_TRACKING_PENDING: {
    category: "SIMPLE_REVIEW",
    variables: withBase(applicationShippedDate),
  },
  SIMPLE_REVIEW_APPLICATION_TRACKING_REGISTERED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(trackingCarrier, trackingNumber, applicationShippedDate),
  },
  SIMPLE_REVIEW_APPLICATION_DELIVERED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(
      trackingCarrier,
      trackingNumber,
      applicationShippedDate,
      applicationDeliveredDate,
    ),
  },
  SIMPLE_REVIEW_APPLICATION_DELIVERY_REMINDER: {
    category: "SIMPLE_REVIEW",
    variables: withBase(
      trackingCarrier,
      trackingNumber,
      applicationShippedDate,
      applicationDeliveredDate,
    ),
  },
  SIMPLE_REVIEW_APPLICATION_RECEIPT_CONFIRMED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(applicationDeliveredDate, applicationReceivedDate, postingDeadline),
  },
  SIMPLE_REVIEW_SUBMITTED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(reviewUrl),
  },
  SIMPLE_REVIEW_DEADLINE_REMINDER: {
    category: "SIMPLE_REVIEW",
    variables: withBase(remainingDays, postingDeadline),
  },
  SIMPLE_REVIEW_FINAL_DEADLINE_REMINDER: {
    category: "SIMPLE_REVIEW",
    variables: withBase(remainingDays, postingDeadline),
  },
  SIMPLE_REVIEW_OVERDUE_REMINDER: {
    category: "SIMPLE_REVIEW",
    variables: withBase(postingDeadline),
  },
  SIMPLE_REVIEW_APPROVED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(reviewUrl),
  },
  SIMPLE_REVIEW_REJECTED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(reviewUrl, rejectReason, resubmitDeadline),
  },
  SIMPLE_REVIEW_REJECTION_REMINDER: {
    category: "SIMPLE_REVIEW",
    variables: withBase(rejectReason, finalDeadline),
  },
  SIMPLE_REVIEW_SETTLEMENT_COMPLETED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(rewardJpy),
  },
  SIMPLE_REVIEW_CAMPAIGN_COMPLETED: {
    category: "SIMPLE_REVIEW",
    variables: withBase(),
  },
  // 앙케이트: 검수 단계가 없어 제출물 승인·반려 트리거가 없고, postingDeadline 은
  // 게시 기한이 아니라 앙케이트 작성 기한(수령 확인 + postingPeriodDays)을 가리킨다.
  SURVEY_APPLICATION_APPLIED: {
    category: "SURVEY",
    variables: withBase(),
  },
  SURVEY_APPLICATION_APPROVED: {
    category: "SURVEY",
    variables: withBase(postingDeadline),
  },
  SURVEY_APPLICATION_REJECTED: {
    category: "SURVEY",
    variables: withBase(rejectReason),
  },
  SURVEY_APPLICATION_SHIPPED: {
    category: "SURVEY",
    variables: withBase(trackingCarrier, trackingNumber, applicationShippedDate),
  },
  SURVEY_APPLICATION_SHIPPED_TRACKING_PENDING: {
    category: "SURVEY",
    variables: withBase(applicationShippedDate),
  },
  SURVEY_APPLICATION_TRACKING_REGISTERED: {
    category: "SURVEY",
    variables: withBase(trackingCarrier, trackingNumber, applicationShippedDate),
  },
  SURVEY_APPLICATION_DELIVERED: {
    category: "SURVEY",
    variables: withBase(
      trackingCarrier,
      trackingNumber,
      applicationShippedDate,
      applicationDeliveredDate,
    ),
  },
  SURVEY_APPLICATION_DELIVERY_REMINDER: {
    category: "SURVEY",
    variables: withBase(
      trackingCarrier,
      trackingNumber,
      applicationShippedDate,
      applicationDeliveredDate,
    ),
  },
  SURVEY_APPLICATION_RECEIPT_CONFIRMED: {
    category: "SURVEY",
    variables: withBase(
      applicationDeliveredDate,
      applicationReceivedDate,
      postingDeadline,
    ),
  },
  SURVEY_SUBMITTED: {
    category: "SURVEY",
    variables: withBase(),
  },
  SURVEY_DEADLINE_REMINDER: {
    category: "SURVEY",
    variables: withBase(remainingDays, postingDeadline),
  },
  SURVEY_FINAL_DEADLINE_REMINDER: {
    category: "SURVEY",
    variables: withBase(remainingDays, postingDeadline),
  },
  SURVEY_OVERDUE_REMINDER: {
    category: "SURVEY",
    variables: withBase(postingDeadline),
  },
  SURVEY_SETTLEMENT_COMPLETED: {
    category: "SURVEY",
    variables: withBase(rewardJpy),
  },
  SURVEY_CAMPAIGN_COMPLETED: {
    category: "SURVEY",
    variables: withBase(),
  },
};

const commonInfluencerName: CommonTriggerVariableWithResolver = {
  key: "influencerName",
  label: "인플루언서 이름",
  description: "インフルエンサー名",
  sample: "山田花子",
  resolver: (ctx) => ctx.influencer.name,
};

const withdrawalRejectReason: CommonTriggerVariableWithResolver = {
  key: "rejectReason",
  label: "반려 사유",
  description: "退会申請が差し戻された理由",
  sample: "未精算の報酬が残っているため",
  resolver: (ctx) => ctx.withdrawal?.rejectReason ?? "",
};

export const COMMON_TRIGGER_META: Record<
  CommonLineTriggerKey,
  CommonTriggerMetaEntry
> = {
  COMMON_WITHDRAWAL_APPROVED: {
    category: "COMMON",
    variables: [commonInfluencerName],
  },
  COMMON_WITHDRAWAL_REJECTED: {
    category: "COMMON",
    variables: [commonInfluencerName, withdrawalRejectReason],
  },
};

/**
 * 캠페인 트리거의 메타. 공통 트리거를 넘기면 undefined 다 — 컨텍스트 모양이 달라
 * 같은 표에 담을 수 없기 때문이다. 공통 트리거는 getCommonMeta 를 쓴다.
 * (트리거 키를 문자열 조합으로 만드는 호출부가 있어 조회 실패가 실제로 가능하다.)
 */
export function getMeta(triggerKey: LineTriggerKey): TriggerMetaEntry | undefined {
  if (isCommonLineTriggerKey(triggerKey)) return undefined;
  return TRIGGER_META[triggerKey];
}

export function getCommonMeta(
  triggerKey: CommonLineTriggerKey,
): CommonTriggerMetaEntry {
  return COMMON_TRIGGER_META[triggerKey];
}

/** 트리거가 속한 템플릿 탭. 트리거 키만으로 결정된다. */
export function triggerCategory(triggerKey: LineTriggerKey): LineTemplateCategory {
  return isCommonLineTriggerKey(triggerKey)
    ? COMMON_TRIGGER_META[triggerKey].category
    : TRIGGER_META[triggerKey].category;
}

/**
 * 카테고리 공통 단계(응모·승인·발송·수령확인·정산 등)의 트리거 키.
 * 키 이름이 `<카테고리>_<접미사>` 규칙을 따르므로 접두사만 갈아끼운다.
 * 그 카테고리에 존재하는 접미사만 넘기는 것은 호출부 책임이다.
 */
export function categoryTriggerKey(
  category: CampaignCategory,
  suffix: string,
): LineTriggerKey {
  return `${category}_${suffix}` as LineTriggerKey;
}

/**
 * 카테고리별 "무보수 캠페인 종료 안내" 트리거 키.
 * 가구매는 상품 환급이 항상 있어 무보수가 불가능하므로 해당 트리거가 없다(null).
 */
export function campaignCompletedTriggerKeyFor(
  category: CampaignCategory,
): LineTriggerKey | null {
  if (category === "FAKE_PURCHASE") return null;
  return categoryTriggerKey(category, "CAMPAIGN_COMPLETED");
}

export function listTriggersForCategory(
  category: LineTemplateCategory,
): LineTriggerKey[] {
  if (category === "COMMON") {
    return Object.keys(COMMON_TRIGGER_META) as CommonLineTriggerKey[];
  }
  return (Object.keys(TRIGGER_META) as CampaignLineTriggerKey[]).filter(
    (triggerKey) => TRIGGER_META[triggerKey].category === category,
  );
}

/** resolver 를 떼어낸 변수 목록 — 어드민 화면과 본문 검증이 쓴다. */
export function publicVariables(triggerKey: LineTriggerKey): TriggerVariable[] {
  const variables = isCommonLineTriggerKey(triggerKey)
    ? COMMON_TRIGGER_META[triggerKey].variables
    : TRIGGER_META[triggerKey].variables;
  return variables.map(({ resolver: _resolver, ...rest }) => rest);
}
