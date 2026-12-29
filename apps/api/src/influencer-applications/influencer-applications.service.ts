import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  MAX_REVIEW_URLS,
  OPTION_SELECTABLE_SUB_TYPES,
  POST_VIDEO_MAX_BYTES,
  publishWindowState,
  resolvePostingDeadline,
  SLOT_CONSUMING_STATUSES,
  SUB_TYPE_LABEL,
  SUB_TYPE_OPTION_LABEL,
  surveyAnswerIssues,
  SurveyAnswersSchema,
  usesOptionCountSplit,
  type ApplicationOption,
  type ApplicationProductOption,
  type ApplicationStatus,
  type AttachmentKind,
  type AttachmentUploadInput,
  type CampaignCategory,
  type CampaignSubType,
  type CrossPost,
  type CrossPostInput,
  type CrossPostPlatform,
  type InfluencerApplication,
  type PostVideoUploadInput,
  type RewardType,
  type SubmittedPost,
  type SurveyAnswers,
  type SurveyQuestion,
} from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";
import { VISIBLE_PUBLISHED_CAMPAIGN_WHERE } from "../campaigns/published-campaign";
import { audienceVisibleWhere } from "../campaigns/campaign-audience";
import { priorSelectionsOnExcluded } from "../campaigns/campaign-exclusion";
import {
  applyImagePrefix,
  SUBMISSION_VIDEO_PREFIX,
  UploadsService,
} from "../uploads/uploads.service";
import {
  deriveDisplayStage,
  deadlineFrom,
  insightDueAt,
} from "../influencer-campaigns/display-stage";
import {
  applicationRewardJpy,
  ensureSettlementForApplication,
} from "../settlements/ensure-settlement";
import { LineMessagingService } from "../influencer-auth/line-messaging.service";
import { LineDispatcherService } from "../line-templates/line-dispatcher.service";
import {
  categoryTriggerKey,
  DISPATCH_APPLICATION_INCLUDE,
} from "../line-templates/trigger-meta";
import { AuditService } from "../audit/audit.service";
import {
  parseApplicationProductOptions,
  parseCampaignProductOptions,
  selectProductOptions,
} from "../common/product-options";
import { parseSurveyQuestions } from "../common/survey-questions";
import { dropSupersededCancellations } from "./superseded-cancellations";

/** 응모 후 인플루언서가 직접 취소할 수 있는 기간(2일, 밀리초). */
const CANCEL_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

const SNS_SUB_TYPES: CampaignSubType[] = ["INSTAGRAM", "TIKTOK", "X", "YOUTUBE"];
/** 배송이 있어 수령 확인 단계를 거치는 카테고리. */
const RECEIPT_CONFIRM_CATEGORIES: CampaignCategory[] = [
  "SNS",
  "SIMPLE_REVIEW",
  "SURVEY",
];

type PostRow = {
  id: string;
  subType: CampaignSubType;
  url: string | null;
  extraUrls: string[];
  submissionData: unknown;
  submittedAt: Date;
  insightLikes: number | null;
  insightComments: number | null;
  insightShares: number | null;
  insightReposts: number | null;
  insightSaves: number | null;
  insightViews: number | null;
  insightReach: number | null;
  insightSubmittedAt: Date | null;
};

type AttachmentRow = {
  id: string;
  kind: AttachmentKind;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: Date;
};

type CrossPostRow = {
  id: string;
  platform: CrossPostPlatform;
  platformName: string | null;
  url: string;
  submittedAt: Date;
};

type ApplicationRow = {
  id: string;
  campaignId: string;
  status: ApplicationStatus;
  appliedAt: Date;
  reviewedAt: Date | null;
  trackingCarrier: string | null;
  trackingNumber: string | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  receivedAt: Date | null;
  completedAt: Date | null;
  subTypes: CampaignSubType[];
  options: { subType: CampaignSubType; option: string }[];
  productOptions: unknown;
  submissionReviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  submissionReviewedAt: Date | null;
  submissionRejections: { comment: string; rejectedAt: Date }[];
  orderNumber: string | null;
  orderSubmittedAt: Date | null;
  reviewSubmittedAt: Date | null;
  metaAdCode: string | null;
  /** 이 응모만의 확정 보수(0 = 무상). null 이면 캠페인 보수 규칙대로. */
  rewardOverrideJpy: number | null;
  posts: PostRow[];
  crossPosts: CrossPostRow[];
  /** 재제출 프리필용 — INCLUDE 가 REVIEW_SCREENSHOT·POST_VIDEO 만 담아 온다. */
  attachments: AttachmentRow[];
  settlement: {
    status: "PENDING" | "COMPLETED";
    amountJpy: number;
    completedAt: Date | null;
  } | null;
  campaign: {
    id: string;
    category: CampaignCategory;
    title: string;
    thumbnailUrl: string | null;
    rewardType: RewardType;
    rewardJpy: number;
    postingPeriodDays: number;
    insightPeriodDays: number;
    orderPeriodDays: number | null;
    videoSubmissionEnabled: boolean;
    metaAdCodeEnabled: boolean;
    publishStartAt: Date | null;
    publishEndAt: Date | null;
    /** 연결된 앙케이트(builder_surveys.id). FK 가 아니다 — null 이면 설문 없음. */
    surveyId: string | null;
    recruits: {
      subType: CampaignSubType;
      insightRequired: boolean;
      rewardJpy: number | null;
    }[];
  };
};

function toPost(row: PostRow): SubmittedPost {
  return {
    id: row.id,
    subType: row.subType,
    url: row.url,
    extraUrls: row.extraUrls,
    submissionData:
      row.submissionData &&
      typeof row.submissionData === "object" &&
      !Array.isArray(row.submissionData)
        ? (row.submissionData as Record<string, unknown>)
        : null,
    submittedAt: row.submittedAt.toISOString(),
    insightLikes: row.insightLikes,
    insightComments: row.insightComments,
    insightShares: row.insightShares,
    insightReposts: row.insightReposts,
    insightSaves: row.insightSaves,
    insightViews: row.insightViews,
    insightReach: row.insightReach,
    insightSubmittedAt: row.insightSubmittedAt
      ? row.insightSubmittedAt.toISOString()
      : null,
  };
}

function toCrossPost(row: CrossPostRow): CrossPost {
  return {
    id: row.id,
    platform: row.platform,
    platformName: row.platformName,
    url: row.url,
    submittedAt: row.submittedAt.toISOString(),
  };
}

function toResponse(row: ApplicationRow): InfluencerApplication {
  const deadlineAnchor =
    row.campaign.category === "FAKE_PURCHASE"
      ? row.orderSubmittedAt
      : row.receivedAt;
  const deadline = resolvePostingDeadline({
    publishEndAt: row.campaign.publishEndAt,
    anchorAt: deadlineAnchor,
    postingPeriodDays: row.campaign.postingPeriodDays,
  });
  // 가구매 주문 마감 — 승인일 + 캠페인 orderPeriodDays. 마감 미설정이면 null.
  const orderDeadline = deadlineFrom(row.reviewedAt, row.campaign.orderPeriodDays);
  const insightDue = insightDueAt(
    row.submissionReviewedAt,
    row.campaign.insightPeriodDays,
  );
  const settlement = row.settlement
    ? {
        status: row.settlement.status,
        amountJpy: row.settlement.amountJpy,
        completedAt: row.settlement.completedAt
          ? row.settlement.completedAt.toISOString()
          : null,
      }
    : null;
  const latestRejection =
    row.submissionReviewStatus === "REJECTED"
      ? row.submissionRejections[0] ?? null
      : null;
  return {
    id: row.id,
    campaignId: row.campaignId,
    campaignCategory: row.campaign.category,
    campaignTitle: row.campaign.title,
    campaignThumbnailUrl: row.campaign.thumbnailUrl,
    rewardJpy: applicationRewardJpy(
      row.campaign,
      row.subTypes,
      row.options,
      row.rewardOverrideJpy,
    ),
    status: row.status,
    displayStage: deriveDisplayStage({
      status: row.status,
      category: row.campaign.category,
      receivedAt: row.receivedAt,
      submissionReviewStatus: row.submissionReviewStatus,
      submissionReviewedAt: row.submissionReviewedAt,
      insightPeriodDays: row.campaign.insightPeriodDays,
      settlementStatus: row.settlement?.status ?? null,
      posts: row.posts.map((post) => ({
        insightSubmittedAt: post.insightSubmittedAt,
        insightRequired:
          row.campaign.recruits.find(
            (recruit) => recruit.subType === post.subType,
          )?.insightRequired ?? true,
      })),
    }),
    appliedAt: row.appliedAt.toISOString(),
    trackingCarrier: row.trackingCarrier,
    trackingNumber: row.trackingNumber,
    shippedAt: row.shippedAt ? row.shippedAt.toISOString() : null,
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
    receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    subTypes: row.subTypes,
    selectedOptions: row.options.map((entry) => ({
      subType: entry.subType,
      option: entry.option,
    })),
    productOptions: parseApplicationProductOptions(row.productOptions),
    submissionReviewStatus: row.submissionReviewStatus,
    lastRejectionComment: latestRejection ? latestRejection.comment : null,
    posts: row.posts.map(toPost),
    // presign 이 필요해 resolveResponse 가 채운다 — 여기선 자리만 잡는다.
    attachments: [],
    crossPosts: row.crossPosts.map(toCrossPost),
    postingPeriodDays: row.campaign.postingPeriodDays,
    postingDeadlineAt: deadline ? deadline.toISOString() : null,
    publishStartAt: row.campaign.publishStartAt
      ? row.campaign.publishStartAt.toISOString()
      : null,
    publishEndAt: row.campaign.publishEndAt
      ? row.campaign.publishEndAt.toISOString()
      : null,
    settlement,
    orderNumber: row.orderNumber,
    orderSubmittedAt: row.orderSubmittedAt ? row.orderSubmittedAt.toISOString() : null,
    orderDeadlineAt: orderDeadline ? orderDeadline.toISOString() : null,
    reviewSubmittedAt: row.reviewSubmittedAt ? row.reviewSubmittedAt.toISOString() : null,
    insightDueAt: insightDue ? insightDue.toISOString() : null,
    // resolveResponse 가 builderSurvey/builderSurveyResponse 를 따로 조회해
    // 채운다 — 여기선 자리만 잡는다.
    survey: null,
    surveyAnswers: null,
    videoSubmissionEnabled: row.campaign.videoSubmissionEnabled,
    metaAdCodeEnabled: row.campaign.metaAdCodeEnabled,
    metaAdCode: row.metaAdCode,
  };
}

const INCLUDE = {
  posts: true,
  // 반려 후 재제출 시 기존 스크린샷·동영상을 그대로 되살리기 위한 것 — 다른 kind 는
  // 재제출 화면이 없어 내려줄 이유가 없다.
  attachments: {
    where: { kind: { in: ["REVIEW_SCREENSHOT", "POST_VIDEO"] as AttachmentKind[] } },
    orderBy: { uploadedAt: "asc" as const },
  },
  crossPosts: {
    orderBy: { submittedAt: "asc" as const },
  },
  options: {
    select: { subType: true, option: true },
  },
  submissionRejections: {
    orderBy: { rejectedAt: "desc" as const },
    take: 1,
    select: { comment: true, rejectedAt: true },
  },
  settlement: {
    select: { status: true, amountJpy: true, completedAt: true },
  },
  campaign: {
    select: {
      id: true,
      category: true,
      title: true,
      thumbnailUrl: true,
      rewardType: true,
      rewardJpy: true,
      orderPeriodDays: true,
      postingPeriodDays: true,
      insightPeriodDays: true,
      publishStartAt: true,
      publishEndAt: true,
      surveyId: true,
      videoSubmissionEnabled: true,
      metaAdCodeEnabled: true,
      recruits: {
        select: {
          subType: true,
          insightRequired: true,
          rewardJpy: true,
          options: {
            select: { option: true, recruitCount: true, rewardJpy: true },
          },
        },
      },
    },
  },
} as const;

@Injectable()
export class InfluencerApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
    private readonly line: LineMessagingService,
    private readonly dispatcher: LineDispatcherService,
    private readonly audit: AuditService,
  ) {}

  /**
   * `preloadedSurvey`/`preloadedSurveyAnswers` 를 주면 그 값을 그대로 쓰고
   * (목록 조회의 일괄 조회 결과, 혹은 방금 저장한 응답), 주지 않으면(단건 조회)
   * 그 자리에서 조회한다. 설문이 없으면(response.survey === null) 답도 존재할
   * 수 없으므로 조회 자체를 생략한다.
   */
  private async resolveResponse(
    row: ApplicationRow,
    preloadedSurvey?: InfluencerApplication["survey"],
    preloadedSurveyAnswers?: SurveyAnswers | null,
  ): Promise<InfluencerApplication> {
    const response = toResponse(row);
    response.campaignThumbnailUrl =
      await this.uploads.resolveCampaignThumbnailUrl(
        response.campaignThumbnailUrl,
      );
    response.attachments = await this.uploads.toAttachmentResponses(
      row.attachments,
    );
    response.survey =
      preloadedSurvey !== undefined
        ? preloadedSurvey
        : await this.resolveSurvey(row.campaign.surveyId);
    response.surveyAnswers =
      response.survey === null
        ? null
        : preloadedSurveyAnswers !== undefined
          ? preloadedSurveyAnswers
          : await this.resolveSurveyAnswers(row.id);
    return response;
  }

  /**
   * 캠페인에 연결된 앙케이트 본문. relation 이 없으므로(1차 §7 격리 규칙)
   * `builderSurvey.findUnique` 로 따로 읽는다. surveyId 가 없으면 조회 자체를
   * 생략한다 — 설문 미연결 캠페인은 추가 쿼리가 전혀 없어야 한다.
   */
  private async resolveSurvey(
    surveyId: string | null,
  ): Promise<InfluencerApplication["survey"]> {
    if (!surveyId) return null;
    const survey = await this.prisma.builderSurvey.findUnique({
      where: { id: surveyId },
      select: { id: true, title: true, description: true, questions: true },
    });
    if (!survey) return null;
    const questions = parseSurveyQuestions(survey.questions, surveyId);
    if (questions === null) return null;
    return {
      id: survey.id,
      title: survey.title,
      description: survey.description,
      questions,
    };
  }

  /** 목록용 설문 일괄 조회 — 응모마다 조회하면 N+1 이라 distinct id 로 한 번에 읽는다. */
  private async surveysByIds(
    surveyIds: string[],
  ): Promise<Map<string, NonNullable<InfluencerApplication["survey"]>>> {
    const surveyBySurveyId = new Map<
      string,
      NonNullable<InfluencerApplication["survey"]>
    >();
    const uniqueSurveyIds = [...new Set(surveyIds)];
    if (uniqueSurveyIds.length === 0) return surveyBySurveyId;
    const surveys = await this.prisma.builderSurvey.findMany({
      where: { id: { in: uniqueSurveyIds } },
      select: { id: true, title: true, description: true, questions: true },
    });
    for (const survey of surveys) {
      const questions = parseSurveyQuestions(survey.questions, survey.id);
      if (questions === null) continue;
      surveyBySurveyId.set(survey.id, {
        id: survey.id,
        title: survey.title,
        description: survey.description,
        questions,
      });
    }
    return surveyBySurveyId;
  }

  /**
   * 이 응모가 이미 제출한 앙케이트 답(재제출 프리필용). `builderSurveyResponse`
   * 는 applicationId 가 유니크라 조회 1건이다. 답이 없거나(아직 미제출) 저장된
   * 값의 모양이 깨졌으면 null — 프리필을 건너뛸 뿐 제출 자체를 막지 않는다.
   */
  private async resolveSurveyAnswers(
    applicationId: string,
  ): Promise<SurveyAnswers | null> {
    const surveyResponse = await this.prisma.builderSurveyResponse.findUnique({
      where: { applicationId },
      select: { answers: true },
    });
    if (!surveyResponse) return null;
    const answers = SurveyAnswersSchema.safeParse(surveyResponse.answers);
    return answers.success ? answers.data : null;
  }

  /** 목록용 설문 답 일괄 조회 — 응모마다 조회하면 N+1 이라 applicationId 로 한 번에 읽는다. */
  private async surveyAnswersByApplicationIds(
    applicationIds: string[],
  ): Promise<Map<string, SurveyAnswers>> {
    const answersByApplicationId = new Map<string, SurveyAnswers>();
    if (applicationIds.length === 0) return answersByApplicationId;
    const surveyResponses = await this.prisma.builderSurveyResponse.findMany({
      where: { applicationId: { in: applicationIds } },
      select: { applicationId: true, answers: true },
    });
    for (const surveyResponse of surveyResponses) {
      const answers = SurveyAnswersSchema.safeParse(surveyResponse.answers);
      if (answers.success) {
        answersByApplicationId.set(surveyResponse.applicationId, answers.data);
      }
    }
    return answersByApplicationId;
  }

  async listForInfluencer(
    influencerId: string,
  ): Promise<InfluencerApplication[]> {
    // 취소한 응모도 본인에게는 이력으로 보여준다. 단 같은 캠페인에 다시 응모해
    // 진행 중인 건이 있으면 그 캠페인의 취소 행은 뺀다 — "취소됨"과 "응모중"이
    // 나란히 보이면 지금 상태가 무엇인지 읽히지 않는다.
    const rows = dropSupersededCancellations(
      await this.prisma.campaignApplication.findMany({
        where: { influencerId },
        orderBy: { appliedAt: "desc" },
        include: INCLUDE,
      }),
    );
    const surveyIds = rows
      .map((row) => row.campaign.surveyId)
      .filter((surveyId): surveyId is string => surveyId !== null);
    const surveyBySurveyId = await this.surveysByIds(surveyIds);
    // 설문이 연결된 응모만 답을 조회한다 — 미연결 응모까지 모두 조회하면 쓸모없는 질의다.
    const applicationIdsWithSurvey = rows
      .filter((row) => row.campaign.surveyId !== null)
      .map((row) => row.id);
    const answersByApplicationId = await this.surveyAnswersByApplicationIds(
      applicationIdsWithSurvey,
    );
    return Promise.all(
      rows.map((row) =>
        this.resolveResponse(
          row,
          row.campaign.surveyId
            ? (surveyBySurveyId.get(row.campaign.surveyId) ?? null)
            : null,
          answersByApplicationId.get(row.id) ?? null,
        ),
      ),
    );
  }

  async getForInfluencer(
    influencerId: string,
    applicationId: string,
    // submitInsights 가 검증 과정에서 이미 읽은 설문/방금 저장한 답을 넘기면
    // 같은 것을 또 조회하지 않는다 — 생략하면(다른 호출부는 전부 생략) 평소처럼
    // 직접 읽는다.
    preloadedSurvey?: InfluencerApplication["survey"],
    preloadedSurveyAnswers?: SurveyAnswers | null,
  ): Promise<InfluencerApplication> {
    const row = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: INCLUDE,
    });
    if (!row) throw new NotFoundException("Application not found");
    if (row.influencerId !== influencerId) throw new ForbiddenException();
    // 취소된 응모도 그대로 돌려준다 — 목록(listForInfluencer)이 재응모 불가 이력으로
    // 노출하고 상세 화면에도 안내(cancelledNotice)가 준비돼 있다. 여기서만 숨기면
    // 목록에 보이는 카드를 눌렀을 때 404 가 난다.
    return this.resolveResponse(row, preloadedSurvey, preloadedSurveyAnswers);
  }

  async create(
    influencerId: string,
    campaignId: string,
    subTypesInput: CampaignSubType[],
    optionsInput: ApplicationOption[],
    productOptionsInput: ApplicationProductOption[],
    attachmentsInput: AttachmentUploadInput[] = [],
    /**
     * 보수 없이 제품 제공만으로 참여하겠다는 의사. 금액이 아니라 boolean 으로만
     * 받는다 — 인플루언서가 자기 보수 금액을 정할 수 있으면 안 된다.
     */
    freeParticipation = false,
  ): Promise<InfluencerApplication> {
    let subTypes = subTypesInput;
    const now = new Date();

    // 탈퇴 승인 대기 중에는 새 응모를 받지 않는다. 받으면 승인 시점에 진행 중인
    // 캠페인이 되살아나 "제품만 받고 탈퇴"가 가능해진다 — 신청 시점의 검증이
    // 승인 시점까지 유효하도록 입구를 막는 쪽이 확실하다.
    const pendingWithdrawal = await this.prisma.influencerWithdrawal.findFirst({
      where: { influencerId, decision: "PENDING" },
      select: { id: true },
    });
    if (pendingWithdrawal) {
      throw new BadRequestException({
        code: "WITHDRAWAL_PENDING",
        message: "탈퇴 승인 대기 중에는 응모할 수 없습니다",
      });
    }

    const campaign = await this.prisma.campaign.findFirst({
      where: {
        id: campaignId,
        ...VISIBLE_PUBLISHED_CAMPAIGN_WHERE,
        ...audienceVisibleWhere(influencerId),
      },
      include: {
        recruits: {
          select: {
            subType: true,
            minFollowers: true,
            recruitCount: true,
            subTypeOptions: true,
            isRequired: true,
            options: { select: { option: true, recruitCount: true } },
          },
        },
      },
    });
    if (!campaign) {
      throw new BadRequestException({
        code: "CAMPAIGN_NOT_FOUND",
        message: "캠페인을 찾을 수 없습니다",
      });
    }
    if (campaign.closedAt || campaign.recruitEndAt < now) {
      throw new BadRequestException({
        code: "OUT_OF_RECRUIT_PERIOD",
        message: "모집 기간이 아닙니다",
      });
    }
    if (campaign.recruitStartAt > now) {
      throw new BadRequestException({
        code: "OUT_OF_RECRUIT_PERIOD",
        message: "모집이 아직 시작되지 않았습니다",
      });
    }

    // 총정원 마감 차단은 아래 서브타입·옵션별 가드가 담당한다. (헤드카운트 vs
    // 사람 수 비교는 전부-선택 캠페인에서 남은 슬롯이 있어도 조기 차단했다.
    // 필수 서브타입은 모든 응모에 포함되므로, 필수 마감 = 서브타입 가드에서 차단.)

    if (campaign.category === "FAKE_PURCHASE") {
      subTypes = ["QOO10"];
    } else if (campaign.category === "SURVEY") {
      // 앙케이트는 채널 선택이 없다 — 요청이 무엇을 보냈든 전용 축 하나로 고정한다.
      subTypes = ["SURVEY"];
    } else if (campaign.category === "SIMPLE_REVIEW") {
      const recruitSubTypes = campaign.recruits.map((recruit) => recruit.subType);
      const invalidSubTypes = subTypes.filter(
        (subType) => !recruitSubTypes.includes(subType),
      );
      if (invalidSubTypes.length > 0) {
        throw new BadRequestException({
          code: "SUBTYPE_CATEGORY_MISMATCH",
          message: "이 캠페인에서 모집하지 않는 서브타입이 포함되어 있습니다",
        });
      }
    } else {
      const invalidSubTypes = subTypes.filter(
        (subType) => !SNS_SUB_TYPES.includes(subType),
      );
      if (invalidSubTypes.length > 0) {
        throw new BadRequestException({
          code: "SUBTYPE_CATEGORY_MISMATCH",
          message: "선택한 SNS 는 이 캠페인에서 모집하지 않습니다",
        });
      }
    }

    // 필수 서브타입은 응모 요청에 반드시 포함되어야 한다. UI 는 자동 선택·잠금하지만
    // API 직접 호출 우회를 방지하기 위한 서버 측 방어. FAKE_PURCHASE 는 refine 에서
    // isRequired=true 를 이미 금지하므로 자동으로 빈 집합이 된다.
    const requiredSubTypes = campaign.recruits
      .filter((recruit) => recruit.isRequired)
      .map((recruit) => recruit.subType as CampaignSubType);
    const missingRequired = requiredSubTypes.filter(
      (subType) => !subTypes.includes(subType),
    );
    if (missingRequired.length > 0) {
      throw new BadRequestException({
        code: "REQUIRED_SUBTYPE_MISSING",
        message: "필수 참여 서브타입이 응모에 포함되지 않았습니다",
      });
    }

    // SNS 캠페인은 채널 중복 응모를 막는다 — 필수 서브타입은 그대로 전부
    // 포함하되(기존 복수 필수 캠페인 호환), 필수 외 추가 선택은 허용하지 않는다.
    // 필수가 없는(선택형) 캠페인은 정확히 1개만 고를 수 있다.
    if (campaign.category === "SNS") {
      if (requiredSubTypes.length === 0) {
        if (subTypes.length !== 1) {
          throw new BadRequestException({
            code: "SUBTYPE_LIMIT_EXCEEDED",
            message: "서브타입은 1개만 선택할 수 있습니다",
          });
        }
      } else {
        const extraSubTypes = subTypes.filter(
          (subType) => !requiredSubTypes.includes(subType),
        );
        if (extraSubTypes.length > 0) {
          throw new BadRequestException({
            code: "SUBTYPE_LIMIT_EXCEEDED",
            message: "필수 서브타입 외에는 추가로 선택할 수 없습니다",
          });
        }
      }
    }

    // 선택한 서브타입 중 개별 정원이 찬 게 있으면 응모 차단.
    // 필수 서브타입은 모든 응모에 포함되므로 필수 마감 시 여기서 함께 차단된다.
    for (const subType of subTypes) {
      const recruit = campaign.recruits.find((r) => r.subType === subType);
      if (!recruit) continue;
      const subTypeApprovedCount = await this.prisma.campaignApplication.count({
        where: {
          campaignId,
          subTypes: { has: subType },
          status: { in: SLOT_CONSUMING_STATUSES },
        },
      });
      if (subTypeApprovedCount >= recruit.recruitCount) {
        throw new BadRequestException({
          code: "SUBTYPE_FULL",
          message: `${SUB_TYPE_LABEL[subType]} 모집이 마감되었습니다`,
        });
      }
    }

    // 옵션별 정원 분리(FEED/REELS 등)를 쓰는 recruit 은 서브타입 정원이 남아 있어도
    // 선택한 옵션이 이미 찼을 수 있다. 옵션 단위로 따로 막는다.
    for (const selected of optionsInput) {
      const recruit = campaign.recruits.find(
        (candidate) => candidate.subType === selected.subType,
      );
      if (!recruit || !usesOptionCountSplit(recruit)) continue;
      const optionRecruit = recruit.options.find(
        (option) => option.option === selected.option,
      );
      if (!optionRecruit?.recruitCount) continue;
      const optionApprovedCount = await this.prisma.campaignApplication.count({
        where: {
          campaignId,
          status: { in: SLOT_CONSUMING_STATUSES },
          options: { some: { subType: selected.subType, option: selected.option } },
        },
      });
      if (optionApprovedCount >= optionRecruit.recruitCount) {
        throw new BadRequestException({
          code: "OPTION_FULL",
          message: `${SUB_TYPE_LABEL[selected.subType]} ${
            SUB_TYPE_OPTION_LABEL[selected.option] ?? selected.option
          } 모집이 마감되었습니다`,
        });
      }
    }

    // 다시 응모할 수 있는 건 "본인이 승인 전에 취소한" 응모뿐이다 — 무상으로
    // 응모했다가 유상으로 바꾸려는 경우가 실제로 있어서다. 어드민이 사유를 남겨
    // 걷어낸 건(강제 취소)은 다시 들어올 수 없어야 하므로 여기서 함께 막는다.
    //
    // 둘을 가르는 건 cancelReasonCategory 다. 강제 취소는 사유가 필수 입력이고
    // (forceCancel), 본인 취소는 사유를 남기지 않는다(cancel) — 그래서 사유가
    // 비어 있는 취소만 본인 취소다. 본인 취소에 사유를 받게 되면 이 판정이 조용히
    // 무너지므로 그때는 취소 시점 상태를 따로 기록해야 한다.
    //
    // "진행 중인 응모는 캠페인당 1건"은 DB 도 부분 유니크 인덱스
    // (campaign_applications_one_active_per_influencer)로 막는다. 강제 취소 건의
    // 재응모 차단은 데이터 정합성이 아니라 운영 정책이라 여기서만 본다.
    const existing = await this.prisma.campaignApplication.findFirst({
      where: {
        campaignId,
        influencerId,
        OR: [
          { status: { not: "CANCELLED" } },
          { status: "CANCELLED", cancelReasonCategory: { not: null } },
        ],
      },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException({
        code: "ALREADY_APPLIED",
        message: "이미 응모한 캠페인입니다",
      });
    }

    // 제외 캠페인에 선정된 이력이 있으면 SNS 와 무관하게 응모 자체를 막는다.
    // 응모만 하고 선정되지 않은(대기·반려·취소) 경우는 응모 허용.
    const priorSelections = await priorSelectionsOnExcluded(this.prisma, {
      campaignId,
      influencerId,
      bidirectional: false,
    });
    if (priorSelections.length > 0) {
      throw new BadRequestException({
        code: "EXCLUDED_BY_PREVIOUS_APPLICATION",
        message: "참여 제외 캠페인에 이미 선정된 이력이 있어 응모할 수 없습니다",
      });
    }

    if (campaign.category === "SNS") {
      const influencerSns = await this.prisma.influencerSnsAccount.findMany({
        where: { influencerId },
      });
      const minFollowersBySubType = new Map(
        campaign.recruits.map((recruit) => [recruit.subType, recruit.minFollowers]),
      );
      const followerByMySubType = new Map(
        influencerSns.map((account) => [
          account.snsType as CampaignSubType,
          account.followerCount,
        ]),
      );

      const qualifyingSubTypes = Array.from(minFollowersBySubType.entries())
        .filter(([subType, min]) => {
          const followerCount = followerByMySubType.get(subType);
          return followerCount !== undefined && followerCount >= min;
        })
        .map(([subType]) => subType);

      if (qualifyingSubTypes.length === 0) {
        throw new BadRequestException({
          code: "SNS_MISMATCH",
          message: "대상 SNS 응모 조건을 만족하는 계정이 없습니다",
        });
      }

      const qualifyingSet = new Set(qualifyingSubTypes);
      // 필수 서브타입이 자격 조건을 만족하지 않으면 응모 자체 불가 — 코드를 별도로
      // 구분해 프론트에서 안내 문구를 달리 노출한다.
      const requiredNotQualified = requiredSubTypes.filter(
        (subType) => !qualifyingSet.has(subType),
      );
      if (requiredNotQualified.length > 0) {
        throw new BadRequestException({
          code: "REQUIRED_SUBTYPE_NOT_QUALIFIED",
          message: "필수 참여 서브타입의 자격 조건을 만족하지 않습니다",
        });
      }
      const invalid = subTypes.filter((subType) => !qualifyingSet.has(subType));
      if (invalid.length > 0) {
        throw new BadRequestException({
          code: "SNS_NOT_QUALIFIED",
          message: "응모 조건을 만족하지 않는 SNS 가 포함되어 있습니다",
        });
      }
    }

    // 옵션 선택형 서브타입(INSTAGRAM)은 캠페인이 허용한 subTypeOptions(FEED/REELS)
    // 중 정확히 1개를 선택해야 한다. 참여하지 않는 서브타입의 옵션은 버린다.
    const normalizedOptions = optionsInput.filter((entry) =>
      subTypes.includes(entry.subType),
    );
    for (const subType of OPTION_SELECTABLE_SUB_TYPES) {
      if (!subTypes.includes(subType)) continue;
      const selected = normalizedOptions.filter(
        (entry) => entry.subType === subType,
      );
      if (selected.length !== 1) {
        throw new BadRequestException({
          code: "SUBTYPE_OPTION_REQUIRED",
          message: "게시물 타입(피드/릴스) 을 선택해주세요",
        });
      }
      const recruit = campaign.recruits.find(
        (candidate) => candidate.subType === subType,
      );
      if (!recruit || !recruit.subTypeOptions.includes(selected[0]!.option)) {
        throw new BadRequestException({
          code: "SUBTYPE_OPTION_NOT_ALLOWED",
          message: "선택한 게시물 타입은 이 캠페인에서 모집하지 않습니다",
        });
      }
    }
    // 선택형이 아닌 서브타입의 옵션 입력은 허용하지 않는다.
    const unexpected = normalizedOptions.filter(
      (entry) =>
        !OPTION_SELECTABLE_SUB_TYPES.includes(entry.subType),
    );
    if (unexpected.length > 0) {
      throw new BadRequestException({
        code: "SUBTYPE_OPTION_NOT_ALLOWED",
        message: "옵션을 선택할 수 없는 서브타입이 포함되어 있습니다",
      });
    }

    const productOptions = selectProductOptions(
      parseCampaignProductOptions(campaign.productOptions),
      productOptionsInput,
    );

    // 앙케이트 캠페인은 응모 시 이미지 첨부가 필수다 — 무엇을 올릴지는 캠페인 본문에 적힌다.
    if (campaign.category === "SURVEY" && attachmentsInput.length < 1) {
      throw new BadRequestException({
        code: "APPLY_IMAGE_REQUIRED",
        message: "응모 이미지를 1장 이상 첨부해주세요",
      });
    }
    // 접두사에 인플루언서 id 가 들어 있어, 남이 올린 객체를 가로채 첨부할 수 없다.
    await this.uploads.verifyAttachmentUploads(
      attachmentsInput,
      applyImagePrefix(influencerId),
    );

    const row = await this.prisma.campaignApplication.create({
      data: {
        campaignId,
        influencerId,
        subTypes,
        status: "APPLIED",
        productOptions,
        // 무상 희망은 0원 지정으로만 번역한다. 확정은 어드민 승인 시점이다.
        rewardOverrideJpy: freeParticipation ? 0 : null,
        attachments:
          attachmentsInput.length > 0
            ? {
                create: attachmentsInput.map((attachment) => ({
                  kind: "APPLY_IMAGE" as const,
                  objectKey: attachment.objectKey,
                  contentType: attachment.contentType,
                  sizeBytes: attachment.sizeBytes,
                })),
              }
            : undefined,
        options:
          normalizedOptions.length > 0
            ? {
                create: normalizedOptions.map((entry) => ({
                  subType: entry.subType,
                  option: entry.option,
                })),
              }
            : undefined,
      },
      include: INCLUDE,
    });

    const created = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: row.id },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    const triggerKey = categoryTriggerKey(
      campaign.category,
      "APPLICATION_APPLIED",
    );
    void this.dispatcher.dispatch(triggerKey, { application: created });
    return this.resolveResponse(row);
  }

  async cancel(
    influencerId: string,
    applicationId: string,
  ): Promise<InfluencerApplication> {
    const app = await this.assertOwned(influencerId, applicationId);
    if (app.status !== "APPLIED") {
      throw new BadRequestException({
        code: "CANCEL_NOT_ALLOWED",
        message: "승인 이후에는 취소할 수 없습니다",
      });
    }
    // 응모 후 2일 이내에만 취소 가능. 이 시점이 지나면 취소 불가.
    const elapsedMs = Date.now() - app.appliedAt.getTime();
    if (elapsedMs > CANCEL_WINDOW_MS) {
      throw new BadRequestException({
        code: "CANCEL_WINDOW_EXPIRED",
        message: "응모 후 2일이 지나 취소할 수 없습니다",
      });
    }
    const updated = await this.prisma.campaignApplication.update({
      where: { id: applicationId },
      data: { status: "CANCELLED" },
      include: INCLUDE,
    });
    return this.resolveResponse(updated);
  }

  async confirmReceipt(
    influencerId: string,
    applicationId: string,
  ): Promise<InfluencerApplication> {
    const app = await this.assertOwnedWithCampaign(influencerId, applicationId);
    if (!RECEIPT_CONFIRM_CATEGORIES.includes(app.campaign.category)) {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "이 카테고리 캠페인에서는 사용할 수 없습니다",
      });
    }
    if (app.status !== "SHIPPED" && app.status !== "DELIVERED") {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "발송 중 또는 배송 완료 상태에서만 수령 확인이 가능합니다",
      });
    }
    if (app.receivedAt) {
      throw new BadRequestException({
        code: "ALREADY_RECEIVED",
        message: "이미 수령 확인이 완료된 응모입니다",
      });
    }
    const updated = await this.prisma.campaignApplication.update({
      where: { id: applicationId },
      data: { receivedAt: new Date() },
      include: INCLUDE,
    });
    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    const receiptTriggerKey = categoryTriggerKey(
      app.campaign.category,
      "APPLICATION_RECEIPT_CONFIRMED",
    );
    void this.dispatcher.dispatch(receiptTriggerKey, {
      application: refreshed,
    });
    return this.resolveResponse(updated);
  }

  /**
   * SNS 게시물 URL 일괄 제출 — 참여한 모든 SNS 서브타입의 URL 을 한 번에 제출한다.
   * 제출 시 상태가 REVIEW_SUBMITTED 로 전환되고, 검토 상태는 PENDING 으로 리셋된다.
   */
  async submitSubmission(
    influencerId: string,
    applicationId: string,
    posts: { subType: CampaignSubType; url: string }[],
    crossPosts: CrossPostInput[],
    videos: PostVideoUploadInput[] = [],
    metaAdCode?: string,
  ): Promise<InfluencerApplication> {
    const app = await this.assertOwnedWithCampaign(influencerId, applicationId);
    if (app.campaign.category !== "SNS") {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "SNS 캠페인에서만 사용할 수 있습니다",
      });
    }
    if (!app.receivedAt) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "수령 확인 후에만 게시물 URL 을 제출할 수 있습니다",
      });
    }
    const isFirstSubmission =
      app.status === "SHIPPED" || app.status === "DELIVERED";
    const isResubmission =
      app.status === "REVIEW_SUBMITTED" &&
      app.submissionReviewStatus !== "APPROVED";
    if (!isFirstSubmission && !isResubmission) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "현재 상태에서는 게시물 URL 을 제출할 수 없습니다",
      });
    }
    this.assertPublishStarted(app.campaign);

    const submittedSubTypes = new Set(posts.map((post) => post.subType));
    const participating = new Set(app.subTypes);
    const missing = app.subTypes.filter(
      (subType) => !submittedSubTypes.has(subType),
    );
    const extra = posts.filter((post) => !participating.has(post.subType));
    if (missing.length > 0 || extra.length > 0) {
      throw new BadRequestException({
        code: "SNS_NOT_SELECTED",
        message: "참여한 모든 SNS 의 게시물 URL 을 한 번에 제출해주세요",
      });
    }

    // 추가 공유는 응모하지 않은 플랫폼 전용 — 참여 서브타입과 겹치면 본 투고와 중복된다.
    const duplicated = crossPosts.find((crossPost) =>
      participating.has(crossPost.platform as CampaignSubType),
    );
    if (duplicated) {
      throw new BadRequestException({
        code: "CROSS_POST_DUPLICATE",
        message: "이미 참여 중인 플랫폼입니다",
      });
    }

    // 캠페인에서 끈 항목은 화면에 입력란이 없다 — 그래도 직접 호출될 수 있으므로
    // 서버에서 한 번 더 막는다.
    if (videos.length > 0 && !app.campaign.videoSubmissionEnabled) {
      throw new BadRequestException({
        code: "VIDEO_SUBMISSION_DISABLED",
        message: "이 캠페인은 동영상·사진 파일을 받지 않습니다",
      });
    }
    const trimmedMetaAdCode = metaAdCode?.trim() ?? "";
    if (trimmedMetaAdCode.length > 0 && !app.campaign.metaAdCodeEnabled) {
      throw new BadRequestException({
        code: "META_AD_CODE_DISABLED",
        message: "이 캠페인은 META 광고코드를 받지 않습니다",
      });
    }
    // 파트너십 광고코드는 Instagram 게시물에서만 발급된다 — 다른 SNS 로만 참여한
    // 응모자에게는 입력란 자체가 없다.
    if (trimmedMetaAdCode.length > 0 && !app.subTypes.includes("INSTAGRAM")) {
      throw new BadRequestException({
        code: "META_AD_CODE_NOT_INSTAGRAM",
        message: "META 광고코드는 Instagram 참여자만 제출할 수 있습니다",
      });
    }
    await this.uploads.verifyAttachmentUploads(
      videos,
      SUBMISSION_VIDEO_PREFIX,
      POST_VIDEO_MAX_BYTES,
    );

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      for (const post of posts) {
        await tx.submittedPost.upsert({
          where: {
            applicationId_subType: { applicationId, subType: post.subType },
          },
          create: { applicationId, subType: post.subType, url: post.url },
          update: { url: post.url, submittedAt: now },
        });
      }
      // 제출한 내용으로 통째 교체 — 폼에서 지운 행은 그대로 사라진다.
      await tx.crossPost.deleteMany({ where: { applicationId } });
      if (crossPosts.length > 0) {
        await tx.crossPost.createMany({
          data: crossPosts.map((crossPost) => ({
            applicationId,
            platform: crossPost.platform,
            platformName: crossPost.platformName ?? null,
            url: crossPost.url,
            submittedAt: now,
          })),
        });
      }
      // 동영상도 추가 공유와 같이 제출 내용으로 통째 교체 — 폼에서 지운 파일은 사라진다.
      // (R2 객체 자체는 남지만 참조가 끊겨 어디에도 노출되지 않는다.)
      // 기능이 꺼진 캠페인은 애초에 붙은 동영상이 없으므로 건드리지 않는다.
      if (app.campaign.videoSubmissionEnabled) {
        await tx.attachment.deleteMany({
          where: { applicationId, kind: "POST_VIDEO" },
        });
        if (videos.length > 0) {
          await tx.attachment.createMany({
            data: videos.map((video) => ({
              kind: "POST_VIDEO" as const,
              applicationId,
              objectKey: video.objectKey,
              contentType: video.contentType,
              sizeBytes: video.sizeBytes,
            })),
            skipDuplicates: true,
          });
        }
      }
      await tx.campaignApplication.update({
        where: { id: applicationId },
        data: {
          status: "REVIEW_SUBMITTED",
          reviewSubmittedAt: now,
          submissionReviewStatus: "PENDING",
          submissionReviewedAt: null,
          submissionReviewedById: null,
          metaAdCode: trimmedMetaAdCode.length > 0 ? trimmedMetaAdCode : null,
        },
      });
    });

    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    void this.dispatcher.dispatch("SNS_POST_SUBMITTED", {
      application: refreshed,
    });

    return this.getForInfluencer(influencerId, applicationId);
  }

  /**
   * SNS 인사이트 일괄 제출 — 참여한 모든 SNS 서브타입의 지표를 한 번에 제출한다.
   */
  async submitInsights(
    influencerId: string,
    applicationId: string,
    insights: {
      subType: CampaignSubType;
      likes: number;
      comments: number;
      shares: number;
      reposts: number;
      saves: number;
      views: number;
      reach: number;
      attachments?: AttachmentUploadInput[];
    }[],
    surveyAnswers?: SurveyAnswers,
  ): Promise<InfluencerApplication> {
    const app = await this.assertOwnedWithCampaign(influencerId, applicationId);
    if (app.campaign.category !== "SNS") {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "SNS 캠페인에서만 사용할 수 있습니다",
      });
    }
    const existingPosts = await this.prisma.submittedPost.findMany({
      where: { applicationId },
      select: { id: true, subType: true },
    });
    const postBySubType = new Map(
      existingPosts.map((post) => [post.subType, post]),
    );
    const submittedSubTypes = new Set(insights.map((insight) => insight.subType));
    const missing = app.subTypes.filter(
      (subType) => !submittedSubTypes.has(subType),
    );
    if (missing.length > 0) {
      throw new BadRequestException({
        code: "INSIGHT_INCOMPLETE",
        message: "참여한 모든 SNS 의 인사이트를 한 번에 제출해주세요",
      });
    }
    for (const insight of insights) {
      if (!postBySubType.has(insight.subType)) {
        throw new BadRequestException({
          code: "POST_NOT_SUBMITTED",
          message: "먼저 게시물 URL 을 제출해주세요",
        });
      }
    }

    // 지표 저장보다 앞에서 끝나야 한다 — 검증 실패 시 지표도 함께 저장하지 않는다.
    const validatedSurvey = await this.validateSurveyAnswers(
      app.campaign.surveyId,
      surveyAnswers,
    );

    const now = new Date();
    for (const insight of insights) {
      const post = postBySubType.get(insight.subType)!;
      await this.prisma.submittedPost.update({
        where: { id: post.id },
        data: {
          insightLikes: insight.likes,
          insightComments: insight.comments,
          insightShares: insight.shares,
          insightReposts: insight.reposts,
          insightSaves: insight.saves,
          insightViews: insight.views,
          insightReach: insight.reach,
          insightSubmittedAt: now,
        },
      });
      if (insight.attachments && insight.attachments.length > 0) {
        await this.uploads.attachInsightUploads(post.id, insight.attachments);
      }
    }
    if (validatedSurvey) {
      await this.prisma.builderSurveyResponse.upsert({
        where: { applicationId },
        create: {
          applicationId,
          surveyId: validatedSurvey.surveyId,
          questionsSnapshot: validatedSurvey.questions,
          answers: validatedSurvey.answers,
        },
        update: {
          surveyId: validatedSurvey.surveyId,
          questionsSnapshot: validatedSurvey.questions,
          answers: validatedSurvey.answers,
        },
      });
    }
    // 제출물이 이미 승인된 상태라면 인사이트 제출 시점에 자동 정산.
    const { autoCompleted, createdSettlementId } =
      await ensureSettlementForApplication(this.prisma, applicationId);
    if (createdSettlementId) {
      // 인플루언서 행동이 유발한 자동 처리 — 과거의 승인자에게 귀속하지 않고
      // actorId 없이 SYSTEM 으로 남긴다.
      await this.audit.record({
        action: autoCompleted
          ? "SETTLEMENT_AUTO_COMPLETE"
          : "SETTLEMENT_CREATE",
        origin: "SYSTEM",
        applicationId,
        settlementId: createdSettlementId,
        metadata: { triggeredBy: "INSIGHT_SUBMITTED" },
      });
    }

    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: { ...DISPATCH_APPLICATION_INCLUDE, settlement: true },
    });
    // 같은 인플루언서 대상 메시지는 디스패처가 호출 순서대로 직렬 발송한다.
    void this.dispatcher.dispatch("SNS_INSIGHT_SUBMITTED", {
      application: refreshed,
    });
    // 총액 0원 정산은 생성 즉시 완료 — 무보수 종료 안내를 이어서 발송 (SNS 경로).
    if (autoCompleted) {
      void this.dispatcher.dispatch("SNS_CAMPAIGN_COMPLETED", {
        application: refreshed,
        settlement: refreshed.settlement,
      });
    }

    return this.getForInfluencer(
      influencerId,
      applicationId,
      validatedSurvey?.survey,
      validatedSurvey?.answers,
    );
  }

  async submitOrder(
    influencerId: string,
    applicationId: string,
    orderNumber: string,
    actualPaymentJpy: number,
    receipts: AttachmentUploadInput[],
  ): Promise<InfluencerApplication> {
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: { campaign: { select: { category: true } } },
    });
    if (!application) throw new NotFoundException("Application not found");
    if (application.influencerId !== influencerId) {
      throw new ForbiddenException();
    }
    if (application.campaign.category !== "FAKE_PURCHASE") {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "가구매 리뷰 캠페인에서만 사용할 수 있습니다",
      });
    }
    if (
      application.status !== "APPROVED" &&
      application.status !== "ORDER_SUBMITTED"
    ) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "현재 상태에서는 주문 정보를 제출할 수 없습니다",
      });
    }
    const trimmedOrderNumber = orderNumber.trim();
    if (trimmedOrderNumber.length === 0) {
      throw new BadRequestException({
        code: "ORDER_NUMBER_REQUIRED",
        message: "주문번호를 입력해주세요",
      });
    }
    if (!Number.isInteger(actualPaymentJpy) || actualPaymentJpy <= 0) {
      throw new BadRequestException({
        code: "ACTUAL_PAYMENT_REQUIRED",
        message: "실제 결제 금액을 입력해주세요",
      });
    }
    if (receipts.length < 1) {
      throw new BadRequestException({
        code: "RECEIPT_REQUIRED",
        message: "주문 명세 스크린샷을 1장 이상 제출해주세요",
      });
    }

    await this.uploads.verifyAttachmentUploads(receipts, "attachments/");

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.attachment.deleteMany({
        where: { applicationId, kind: "ORDER_RECEIPT" },
      });
      await tx.attachment.createMany({
        data: receipts.map((receipt) => ({
          kind: "ORDER_RECEIPT" as const,
          applicationId,
          postId: null,
          objectKey: receipt.objectKey,
          contentType: receipt.contentType,
          sizeBytes: receipt.sizeBytes,
        })),
        skipDuplicates: true,
      });
      await tx.campaignApplication.update({
        where: { id: applicationId },
        data: {
          orderNumber: trimmedOrderNumber,
          actualPaymentJpy,
          orderSubmittedAt: now,
          status: "ORDER_SUBMITTED",
        },
      });
    });

    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    void this.dispatcher.dispatch("FAKE_PURCHASE_ORDER_SUBMITTED", {
      application: refreshed,
    });
    return this.getForInfluencer(influencerId, applicationId);
  }

  async submitReview(
    influencerId: string,
    applicationId: string,
    screenshots: AttachmentUploadInput[],
    reviewUrls: Partial<Record<"LIPS" | "ATCOSME", string>>,
  ): Promise<InfluencerApplication> {
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: {
        campaign: {
          select: {
            category: true,
            publishStartAt: true,
            publishEndAt: true,
            recruits: {
              select: { subType: true, subTypeOptions: true },
            },
          },
        },
        posts: { select: { id: true } },
      },
    });
    if (!application) throw new NotFoundException("Application not found");
    if (application.influencerId !== influencerId) {
      throw new ForbiddenException();
    }
    if (application.campaign.category !== "FAKE_PURCHASE") {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "가구매 리뷰 캠페인에서만 사용할 수 있습니다",
      });
    }

    const existingPost = application.posts[0] ?? null;
    const isResubmission =
      application.status === "REVIEW_SUBMITTED" &&
      application.submissionReviewStatus === "REJECTED";
    const isFirstSubmission = application.status === "ORDER_SUBMITTED";

    if (!isFirstSubmission && !isResubmission) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "현재 상태에서는 리뷰를 제출할 수 없습니다",
      });
    }
    this.assertPublishStarted(application.campaign);

    const qooRecruit = application.campaign.recruits.find(
      (recruit) => recruit.subType === "QOO10",
    );
    const requiredChannels = (qooRecruit?.subTypeOptions ?? []).filter(
      (option): option is "LIPS" | "ATCOSME" =>
        option === "LIPS" || option === "ATCOSME",
    );
    const requiredChannelSet = new Set<"LIPS" | "ATCOSME">(requiredChannels);

    const normalizedReviewUrls: Partial<Record<"LIPS" | "ATCOSME", string>> = {};
    for (const channel of ["LIPS", "ATCOSME"] as const) {
      const rawValue = reviewUrls[channel];
      if (rawValue === undefined) continue;
      const trimmed = rawValue.trim();
      if (trimmed.length === 0) continue;
      if (!requiredChannelSet.has(channel)) {
        throw new BadRequestException({
          code: "REVIEW_URL_NOT_REQUESTED",
          message: "이 캠페인에서 요구하지 않는 리뷰 URL 이 포함되어 있습니다",
        });
      }
      normalizedReviewUrls[channel] = trimmed;
    }
    for (const channel of requiredChannels) {
      if (!normalizedReviewUrls[channel]) {
        throw new BadRequestException({
          code: "REVIEW_URL_REQUIRED",
          message: "리뷰 URL 을 입력해주세요",
        });
      }
    }

    // Qoo10 기본 2장 + 요구 채널(LIPS/@cosme)당 1장
    const requiredScreenshotCount = 2 + requiredChannels.length;
    if (screenshots.length < requiredScreenshotCount) {
      throw new BadRequestException({
        code: "REVIEW_SCREENSHOTS_REQUIRED",
        message: `리뷰 스크린샷을 ${requiredScreenshotCount}장 이상 제출해주세요`,
      });
    }

    await this.uploads.verifyAttachmentUploads(screenshots, "attachments/");

    const now = new Date();
    const submissionData = { reviewUrls: normalizedReviewUrls };

    const postId = await this.prisma.$transaction(async (tx) => {
      let currentPostId: string;
      if (existingPost) {
        await tx.submittedPost.update({
          where: { id: existingPost.id },
          data: {
            url: null,
            submissionData,
            submittedAt: now,
          },
        });
        await tx.attachment.deleteMany({
          where: { postId: existingPost.id, kind: "REVIEW_SCREENSHOT" },
        });
        currentPostId = existingPost.id;
      } else {
        const created = await tx.submittedPost.create({
          data: {
            applicationId,
            subType: "QOO10",
            url: null,
            submissionData,
            submittedAt: now,
          },
        });
        currentPostId = created.id;
      }
      await tx.attachment.createMany({
        data: screenshots.map((screenshot) => ({
          kind: "REVIEW_SCREENSHOT" as const,
          applicationId,
          postId: currentPostId,
          objectKey: screenshot.objectKey,
          contentType: screenshot.contentType,
          sizeBytes: screenshot.sizeBytes,
        })),
        skipDuplicates: true,
      });
      await tx.campaignApplication.update({
        where: { id: applicationId },
        data: {
          reviewSubmittedAt: now,
          status: "REVIEW_SUBMITTED",
          submissionReviewStatus: "PENDING",
          submissionReviewedAt: null,
          submissionReviewedById: null,
        },
      });
      return currentPostId;
    });

    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    const post = await this.prisma.submittedPost.findUnique({
      where: { id: postId },
    });
    void this.dispatcher.dispatch("FAKE_PURCHASE_REVIEW_SUBMITTED", {
      application: refreshed,
      post,
    });
    return this.getForInfluencer(influencerId, applicationId);
  }

  /**
   * 단순 리뷰(SIMPLE_REVIEW) 리뷰 일괄 제출.
   * 참여한 모든 서브타입(LIPS/ATCOSME)의 리뷰 URL 을 한 번에 제출하고,
   * 스크린샷은 응모 공용으로 첨부한다. 최초 제출 또는 반려 후 재제출을 지원.
   */
  async submitSimpleReview(
    influencerId: string,
    applicationId: string,
    reviews: { subType: CampaignSubType; urls: string[] }[],
    screenshots: AttachmentUploadInput[],
  ): Promise<InfluencerApplication> {
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: {
        campaign: {
          select: { category: true, publishStartAt: true, publishEndAt: true },
        },
        posts: { select: { id: true, subType: true } },
      },
    });
    if (!application) throw new NotFoundException("Application not found");
    if (application.influencerId !== influencerId) {
      throw new ForbiddenException();
    }
    if (application.campaign.category !== "SIMPLE_REVIEW") {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "단순 리뷰 캠페인에서만 사용할 수 있습니다",
      });
    }

    if (!application.receivedAt) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "수령 확인 후에만 리뷰를 제출할 수 있습니다",
      });
    }
    const isResubmission =
      application.status === "REVIEW_SUBMITTED" &&
      application.submissionReviewStatus === "REJECTED";
    const isFirstSubmission =
      application.status === "SHIPPED" || application.status === "DELIVERED";
    if (!isFirstSubmission && !isResubmission) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "현재 상태에서는 리뷰를 제출할 수 없습니다",
      });
    }
    this.assertPublishStarted(application.campaign);

    const submittedSubTypes = new Set(reviews.map((review) => review.subType));
    const participating = new Set(application.subTypes);
    const missing = application.subTypes.filter(
      (subType) => !submittedSubTypes.has(subType),
    );
    const extra = reviews.filter(
      (review) => !participating.has(review.subType),
    );
    if (missing.length > 0 || extra.length > 0) {
      throw new BadRequestException({
        code: "REVIEW_URL_REQUIRED",
        message: "참여한 모든 리뷰 채널의 URL 을 한 번에 제출해주세요",
      });
    }
    const normalizedReviews = reviews.map((review) => {
      const urls = review.urls.map((url) => url.trim()).filter(Boolean);
      if (urls.length < 1) {
        throw new BadRequestException({
          code: "REVIEW_URL_REQUIRED",
          message: "참여한 모든 리뷰 채널의 URL 을 한 번에 제출해주세요",
        });
      }
      if (urls.length > MAX_REVIEW_URLS) {
        throw new BadRequestException({
          code: "REVIEW_URL_TOO_MANY",
          message: `리뷰 URL 은 최대 ${MAX_REVIEW_URLS}개까지 제출할 수 있습니다`,
        });
      }
      // 같은 URL 을 두 번 내면 어드민이 리뷰 개수를 잘못 세게 된다.
      if (new Set(urls).size !== urls.length) {
        throw new BadRequestException({
          code: "REVIEW_URL_DUPLICATE",
          message: "같은 리뷰 URL 을 중복해서 제출할 수 없습니다",
        });
      }
      for (const url of urls) {
        if (!/^https:\/\//i.test(url)) {
          throw new BadRequestException({
            code: "REVIEW_URL_INVALID",
            message: "https:// 로 시작하는 URL 을 입력해주세요",
          });
        }
      }
      return { subType: review.subType, urls };
    });
    if (screenshots.length < 1) {
      throw new BadRequestException({
        code: "REVIEW_SCREENSHOTS_REQUIRED",
        message: "리뷰 스크린샷을 1장 이상 제출해주세요",
      });
    }

    await this.uploads.verifyAttachmentUploads(screenshots, "attachments/");

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      for (const review of normalizedReviews) {
        await tx.submittedPost.upsert({
          where: {
            applicationId_subType: {
              applicationId,
              subType: review.subType,
            },
          },
          create: {
            applicationId,
            subType: review.subType,
            url: review.urls[0],
            extraUrls: review.urls.slice(1),
            submittedAt: now,
          },
          update: {
            url: review.urls[0],
            extraUrls: review.urls.slice(1),
            submittedAt: now,
          },
        });
      }
      // 스크린샷은 응모 공용(post 미지정)으로 교체 저장.
      await tx.attachment.deleteMany({
        where: { applicationId, kind: "REVIEW_SCREENSHOT" },
      });
      await tx.attachment.createMany({
        data: screenshots.map((screenshot) => ({
          kind: "REVIEW_SCREENSHOT" as const,
          applicationId,
          postId: null,
          objectKey: screenshot.objectKey,
          contentType: screenshot.contentType,
          sizeBytes: screenshot.sizeBytes,
        })),
        skipDuplicates: true,
      });
      await tx.campaignApplication.update({
        where: { id: applicationId },
        data: {
          status: "REVIEW_SUBMITTED",
          reviewSubmittedAt: now,
          submissionReviewStatus: "PENDING",
          submissionReviewedAt: null,
          submissionReviewedById: null,
        },
      });
    });

    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    void this.dispatcher.dispatch("SIMPLE_REVIEW_SUBMITTED", {
      application: refreshed,
    });
    return this.getForInfluencer(influencerId, applicationId);
  }

  /**
   * 앙케이트(SURVEY) 캠페인의 앙케이트 제출. 검수 단계가 없으므로 제출이 곧 참여 완료다.
   * 작성 기한은 수령 확인 + campaign.postingPeriodDays 이며, 지나면 제출만 막힌다
   * (상태는 그대로 두고 운영자가 판단한다).
   */
  async submitSurvey(
    influencerId: string,
    applicationId: string,
    surveyAnswers: SurveyAnswers,
  ): Promise<InfluencerApplication> {
    const app = await this.assertOwnedWithCampaign(influencerId, applicationId);
    if (app.campaign.category !== "SURVEY") {
      throw new BadRequestException({
        code: "CATEGORY_MISMATCH",
        message: "앙케이트 캠페인에서만 사용할 수 있습니다",
      });
    }
    if (app.status !== "SHIPPED" && app.status !== "DELIVERED") {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "현재 상태에서는 앙케이트를 제출할 수 없습니다",
      });
    }
    if (!app.receivedAt) {
      throw new BadRequestException({
        code: "INVALID_TRANSITION",
        message: "수령 확인 후에만 앙케이트를 제출할 수 있습니다",
      });
    }
    const deadline = resolvePostingDeadline({
      publishEndAt: app.campaign.publishEndAt,
      anchorAt: app.receivedAt,
      postingPeriodDays: app.campaign.postingPeriodDays,
    });
    if (deadline && deadline.getTime() < Date.now()) {
      throw new BadRequestException({
        code: "SURVEY_DEADLINE_PASSED",
        message: "앙케이트 작성 기한이 지났습니다",
      });
    }

    const validatedSurvey = await this.validateSurveyAnswers(
      app.campaign.surveyId,
      surveyAnswers,
    );
    if (!validatedSurvey) {
      throw new BadRequestException({
        code: "SURVEY_NOT_LINKED",
        message: "이 캠페인에는 앙케이트가 연결되어 있지 않습니다",
      });
    }

    // 검수가 없으니 제출과 동시에 승인된 제출물로 간주한다 — 정산 생성 조건
    // (제출물 APPROVED)을 그대로 재사용하기 위한 상태다.
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.builderSurveyResponse.upsert({
        where: { applicationId },
        create: {
          applicationId,
          surveyId: validatedSurvey.surveyId,
          questionsSnapshot: validatedSurvey.questions,
          answers: validatedSurvey.answers,
        },
        update: {
          surveyId: validatedSurvey.surveyId,
          questionsSnapshot: validatedSurvey.questions,
          answers: validatedSurvey.answers,
        },
      });
      await tx.campaignApplication.update({
        where: { id: applicationId },
        data: {
          status: "COMPLETED",
          reviewSubmittedAt: now,
          completedAt: now,
          submissionReviewStatus: "APPROVED",
          submissionReviewedAt: now,
        },
      });
    });

    const { autoCompleted, createdSettlementId } =
      await ensureSettlementForApplication(this.prisma, applicationId);
    if (createdSettlementId) {
      await this.audit.record({
        action: autoCompleted
          ? "SETTLEMENT_AUTO_COMPLETE"
          : "SETTLEMENT_CREATE",
        origin: "SYSTEM",
        applicationId,
        settlementId: createdSettlementId,
        metadata: { triggeredBy: "SURVEY_SUBMITTED" },
      });
    }

    const refreshed = await this.prisma.campaignApplication.findUniqueOrThrow({
      where: { id: applicationId },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    void this.dispatcher.dispatch("SURVEY_SUBMITTED", {
      application: refreshed,
    });
    return this.getForInfluencer(influencerId, applicationId);
  }

  /**
   * 캠페인에 연결된 앙케이트 응답을 검증한다. 설문 미연결 캠페인은 surveyAnswers 를
   * 조용히 무시한다 — 운영자가 방금 설문을 뗀 타이밍에 제출이 들어올 수 있다.
   *
   * surveyId 가 가리키는 설문이 실제로 없거나(오염된 참조) 문항이 비어 있을 때도
   * 같은 "설문 없음"으로 취급한다 — campaigns 서비스는 surveyId 유효성을 검증하지
   * 않으므로(별도 범위) 이 상태가 실제로 생길 수 있다. 여기서 REQUIRED 를 던지면
   * resolveSurvey(GET)는 이미 null 을 내려 화면에 설문 폼이 뜨지 않는데 제출만
   * 막혀 인플루언서가 영구히 제출 불가 상태에 갇힌다 — GET 과 같은 기준("설문이
   * 실제로 해석되는가")을 써야 이 잠금이 생기지 않는다.
   */
  private async validateSurveyAnswers(
    surveyId: string | null,
    surveyAnswers: SurveyAnswers | undefined,
  ): Promise<{
    surveyId: string;
    questions: SurveyQuestion[];
    answers: SurveyAnswers;
    // title/description 까지 함께 읽어두면 제출 끝의 getForInfluencer 가 같은
    // 설문을 또 조회하지 않아도 된다(I2) — select 를 questions 만으로 좁히는
    // 대신 이 한 번의 조회로 응답 조립까지 겸한다.
    survey: NonNullable<InfluencerApplication["survey"]>;
  } | null> {
    if (!surveyId) return null;
    const survey = await this.prisma.builderSurvey.findUnique({
      where: { id: surveyId },
      select: { title: true, description: true, questions: true },
    });
    if (!survey) return null;
    // SurveyQuestionsSchema(.min(1) + id 중복 검증) 대신 느슨한 배열 스키마를
    // 쓰는 것은 의도된 선택이다 — 운영자 설정 실수로 문항이 비정상이어도 500 이
    // 아니라 아래에서 "설문 없음"으로 조용히 넘어가게 하기 위해서다.
    const questions = parseSurveyQuestions(survey.questions, surveyId);
    if (questions === null || questions.length === 0) return null;
    if (!surveyAnswers) {
      throw new BadRequestException({
        code: "SURVEY_ANSWERS_REQUIRED",
        message: "앙케이트에 응답해주세요",
      });
    }
    const issues = surveyAnswerIssues(questions, surveyAnswers);
    if (issues.length > 0) {
      throw new BadRequestException({
        code: "SURVEY_ANSWERS_INVALID",
        message: "앙케이트 응답을 확인해주세요",
      });
    }
    return {
      surveyId,
      questions,
      answers: surveyAnswers,
      survey: {
        id: surveyId,
        title: survey.title,
        description: survey.description,
        questions,
      },
    };
  }

  private async assertOwned(influencerId: string, applicationId: string) {
    const app = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
    });
    if (!app) throw new NotFoundException("Application not found");
    if (app.influencerId !== influencerId) throw new ForbiddenException();
    return app;
  }

  private async assertOwnedWithCampaign(
    influencerId: string,
    applicationId: string,
  ) {
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: {
        campaign: {
          select: {
            category: true,
            publishStartAt: true,
            publishEndAt: true,
            postingPeriodDays: true,
            surveyId: true,
            videoSubmissionEnabled: true,
            metaAdCodeEnabled: true,
          },
        },
      },
    });
    if (!application) throw new NotFoundException("Application not found");
    if (application.influencerId !== influencerId) throw new ForbiddenException();
    return application;
  }

  /**
   * 게시(투고) 기간 시작 전 제출을 막는다. 종료 후는 막지 않는다 —
   * 이미 게시된 URL 을 수집하지 못하면 검토·정산이 멈춘다.
   */
  private assertPublishStarted(campaign: {
    publishStartAt: Date | null;
    publishEndAt: Date | null;
  }): void {
    const state = publishWindowState({
      publishStartAt: campaign.publishStartAt,
      publishEndAt: campaign.publishEndAt,
      now: new Date(),
    });
    if (state === "BEFORE") {
      throw new BadRequestException({
        code: "PUBLISH_NOT_STARTED",
        message: "게시 기간 시작 전에는 제출할 수 없습니다",
      });
    }
  }
}
