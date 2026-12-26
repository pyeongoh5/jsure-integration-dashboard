import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  APPLICANT_EXPORT_MAX_ROWS,
  SLOT_CONSUMING_STATUSES,
  SUB_TYPE_OPTION_LABEL,
  snsProfileUrlOrNull,
  type AddressCountry,
  type Gender,
  residenceOf,
  type AdminActivityLog,
  bankLabel,
  formatTitleWithTags,
  type AdminApplicantPageResponse,
  type AdminApplication,
  type AdminSettlement,
  type AdminSubmission,
  type AdminSubmissionPageResponse,
  type AdminSubmissionSurveyResponse,
  type SubmissionFilter,
  type AdminUpdateInsightRequest,
  type ApplicantExportResponse,
  type ApplicantExportRow,
  type ApplicantFilter,
  type ApplicationStatus,
  type ApprovedApplicantExportResponse,
  type AttachmentKind,
  type CampaignCategory,
  type CampaignSubType,
  type CancelReasonCategory,
  type CrossPostPlatform,
  APPLICANT_ACTION_REQUIRED_VIEW_STATUSES,
  EMPTY_APPLICANT_FILTER,
  parseSubmissionFilterParams,
  SurveyAnswersSchema,
  SurveyQuestionsSchema,
} from "@jsure/shared";
import {
  FORCE_CANCEL_BLOCK_MESSAGE,
  forceCancelBlockedReason,
} from "./force-cancel";
import {
  RESTORE_CANCEL_BLOCK_MESSAGE,
  restoreCancelBlockedReason,
} from "./restore-cancel";
import { shipTriggerKey } from "./ship-trigger";
import { priorSelectionsOnExcluded } from "../campaigns/campaign-exclusion";

/** 배송 단계를 갖는 카테고리 — 발송·배송완료 조작이 열린다. 가구매는 배송이 없다. */
const SHIPPING_CATEGORIES: CampaignCategory[] = ["SNS", "SIMPLE_REVIEW", "SURVEY"];
import {
  buildInsightChanges,
  buildInsightUpdateData,
  type InsightSnapshot,
} from "./insight-edit";
import {
  APPLICANT_FROM_SQL,
  applicantCursorSql,
  buildApplicantWhereSql,
} from "./applicant-filter.sql";
import {
  SUBMISSION_FROM_SQL,
  buildSubmissionWhereSql,
  submissionCursorSql,
} from "./submission-filter.sql";
import { bucketMonthlyCounts, monthStartUtc9 } from "./monthly-counts";
import { PrismaService } from "../prisma/prisma.service";
import { parseApplicationProductOptions } from "../common/product-options";
import { INFLUENCER_TAG_INCLUDE, toTagLabels } from "../influencers/influencer-tags";
import { toActivityLog } from "../audit/application-activity";
import { influencerActivityEntries } from "../audit/influencer-activity";
import { POST_REJECTION_RESUBMIT_DAYS } from "../common/resubmit-deadline";
import { PUBLISHED_CAMPAIGN_WHERE } from "../campaigns/published-campaign";
import { LineMessagingService } from "../influencer-auth/line-messaging.service";
import { LineDispatcherService } from "../line-templates/line-dispatcher.service";
import {
  DISPATCH_APPLICATION_INCLUDE,
  campaignCompletedTriggerKeyFor,
  categoryTriggerKey,
} from "../line-templates/trigger-meta";
import { R2Service } from "../r2/r2.service";
import {
  ensureSettlementForApplication,
  markApplicationsCompleted,
  settlementAmounts,
} from "../settlements/ensure-settlement";
import { AuditService } from "../audit/audit.service";
import { UploadsService } from "../uploads/uploads.service";
import type { AuditActor } from "../audit/audit.service";

const DAY_MS = 24 * 60 * 60 * 1000;

type AdminApplicationRow = {
  id: string;
  status: ApplicationStatus;
  appliedAt: Date;
  reviewedAt: Date | null;
  rejectReason: string | null;
  trackingCarrier: string | null;
  trackingNumber: string | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  receivedAt: Date | null;
  completedAt: Date | null;
  subTypes: CampaignSubType[];
  options: { subType: CampaignSubType; option: string }[];
  productOptions: unknown;
  orderNumber: string | null;
  actualPaymentJpy: number | null;
  rewardOverrideJpy: number | null;
  orderSubmittedAt: Date | null;
  reviewSubmittedAt: Date | null;
  campaign: { id: string; title: string; category: CampaignCategory };
  influencer: {
    id: string;
    name: string;
    email: string;
    flaggedAt: Date | null;
    addressCountry: AddressCountry;
    postalCode: string;
    gender: Gender | null;
    tagAssignments: { tag: { label: string } }[];
    snsAccounts: { snsType: string; handle: string; followerCount: number }[];
  };
};

function toResponse(row: AdminApplicationRow): AdminApplication {
  return {
    id: row.id,
    status: row.status,
    appliedAt: row.appliedAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    rejectReason: row.rejectReason,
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
    orderNumber: row.orderNumber,
    actualPaymentJpy: row.actualPaymentJpy,
    rewardOverrideJpy: row.rewardOverrideJpy,
    orderSubmittedAt: row.orderSubmittedAt ? row.orderSubmittedAt.toISOString() : null,
    reviewSubmittedAt: row.reviewSubmittedAt ? row.reviewSubmittedAt.toISOString() : null,
    campaign: row.campaign,
    influencer: {
      id: row.influencer.id,
      name: row.influencer.name,
      email: row.influencer.email,
      flagged: row.influencer.flaggedAt !== null,
      tags: toTagLabels(row.influencer.tagAssignments),
      residence: residenceOf(row.influencer),
      gender: row.influencer.gender,
      snsAccounts: row.influencer.snsAccounts.map((account) => ({
        snsType:
          account.snsType as AdminApplication["influencer"]["snsAccounts"][number]["snsType"],
        handle: account.handle,
        followerCount: account.followerCount,
      })),
    },
  };
}

const SUB_TYPE_LABEL: Record<CampaignSubType, string> = {
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  X: "X",
  YOUTUBE: "YouTube",
  QOO10: "Qoo10",
  LIPS: "LIPS",
  ATCOSME: "@cosme",
  SURVEY: "アンケート",
};

const APPLICATION_INCLUDE = {
  options: { select: { subType: true, option: true } },
  campaign: { select: { id: true, title: true, category: true } },
  influencer: {
    select: {
      id: true,
      name: true,
      email: true,
      flaggedAt: true,
      // 거주지 판정(residenceOf)에 필요한 두 컬럼. 주소 전체는 목록에 쓰지 않는다.
      addressCountry: true,
      postalCode: true,
      gender: true,
      tagAssignments: INFLUENCER_TAG_INCLUDE,
      snsAccounts: {
        select: { snsType: true, handle: true, followerCount: true },
        orderBy: { snsType: "asc" as const },
      },
    },
  },
} as const;

@Injectable()
export class AdminApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly line: LineMessagingService,
    private readonly dispatcher: LineDispatcherService,
    private readonly r2: R2Service,
    private readonly audit: AuditService,
    private readonly uploads: UploadsService,
  ) {}

  private async fetch(id: string): Promise<AdminApplication> {
    const row = await this.prisma.campaignApplication.findUnique({
      where: { id },
      include: APPLICATION_INCLUDE,
    });
    if (!row) throw new NotFoundException("Application not found");
    return toResponse(row);
  }

  /**
   * 응모 승인. rewardOverrideJpy 로 이 응모만의 확정 보수를 함께 정한다
   * (0 = 무상 참여). undefined 면 응모 시점 값 — 인플루언서가 밝힌 무상 희망 —
   * 을 그대로 확정하고, null 이면 캠페인 보수 규칙으로 되돌린다.
   */
  async approve(
    id: string,
    actor: AuditActor,
    rewardOverrideJpy?: number | null,
  ): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
      include: {
        ...DISPATCH_APPLICATION_INCLUDE,
        campaign: {
          select: {
            ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
            category: true,
            recruits: {
              select: {
                subType: true,
                recruitCount: true,
                rewardJpy: true,
                productPriceJpy: true,
                productUrl: true,
                options: {
                  select: {
                    option: true,
                    recruitCount: true,
                    rewardJpy: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (existing.status !== "APPLIED") {
      throw new BadRequestException(`Cannot approve from status ${existing.status}`);
    }

    // 참여 서브타입 중 하나라도 모집 인원이 초과되면 승인 불가 (부분 승인 없음).
    for (const subType of existing.subTypes) {
      const recruit = existing.campaign.recruits.find(
        (candidate) => candidate.subType === subType,
      );
      const recruitCount = recruit?.recruitCount ?? 0;
      const approvedCount = await this.prisma.campaignApplication.count({
        where: {
          campaignId: existing.campaignId,
          subTypes: { has: subType },
          status: { in: SLOT_CONSUMING_STATUSES },
        },
      });
      if (approvedCount >= recruitCount) {
        throw new BadRequestException(
          `${SUB_TYPE_LABEL[subType]} 모집 인원(${recruitCount}명)이 모두 충족되어 승인할 수 없습니다`,
        );
      }

      // 옵션별 정원 분리 recruit 이면 응모가 선택한 옵션의 정원도 체크.
      const optionQuotas = (recruit?.options ?? []).filter(
        (option) => option.recruitCount !== null,
      );
      if (optionQuotas.length === 0) continue;
      const selected = existing.options.find(
        (entry) => entry.subType === subType,
      );
      if (!selected) continue; // 옵션 미선택 레거시 응모 — 서브타입 정원만 적용
      const quota = optionQuotas.find(
        (option) => option.option === selected.option,
      );
      if (!quota) continue;
      const optionApprovedCount = await this.prisma.campaignApplication.count({
        where: {
          campaignId: existing.campaignId,
          status: { in: SLOT_CONSUMING_STATUSES },
          options: { some: { subType, option: selected.option } },
        },
      });
      if (optionApprovedCount >= (quota.recruitCount ?? 0)) {
        throw new BadRequestException(
          `${SUB_TYPE_LABEL[subType]} ${SUB_TYPE_OPTION_LABEL[selected.option] ?? selected.option} 모집 인원(${quota.recruitCount}명)이 모두 충족되어 승인할 수 없습니다`,
        );
      }
    }

    // 참여 제외 캠페인에 이미 선정된 사람은 승인하지 않는다.
    // 응모 시점 가드는 단방향(B→A)이라, A·B 양쪽에 응모해 둔 사람은 어느 쪽도 아직
    // 선정 전이라 둘 다 통과한다. 여기서 양방향으로 보기 때문에 승인 순서와 무관하게
    // 먼저 승인된 쪽이 남고 나중 쪽이 막힌다.
    // ponytail: 동시 승인 경합은 막지 않는다(위 정원 가드와 같은 수준). 승인은 한 건씩
    // 누르는 작업이라, 필요해지면 응모 행 잠금으로 직렬화한다.
    const priorSelections = await priorSelectionsOnExcluded(this.prisma, {
      campaignId: existing.campaignId,
      influencerId: existing.influencerId,
      bidirectional: true,
    });
    const conflict = priorSelections[0];
    if (conflict) {
      throw new BadRequestException(
        `참여 제외 관계인 "${conflict.campaignTitle}" 캠페인에 이미 선정된 인플루언서라 승인할 수 없습니다`,
      );
    }

    // 승인 시점의 보수 조건이 곧 확정값. 지정이 없으면 응모 시점 값을 그대로 둔다.
    const confirmedRewardOverrideJpy =
      rewardOverrideJpy === undefined
        ? existing.rewardOverrideJpy
        : rewardOverrideJpy;
    await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: "APPROVED",
        reviewedAt: new Date(),
        reviewedById: actor.id,
        rejectReason: null,
        rewardOverrideJpy: confirmedRewardOverrideJpy,
      },
    });
    await this.audit.record({
      action: "APPLICATION_APPROVE",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
      metadata: { rewardOverrideJpy: confirmedRewardOverrideJpy },
    });
    const approveTriggerKey = categoryTriggerKey(
      existing.campaign.category,
      "APPLICATION_APPROVED",
    );
    // 승인 안내 템플릿이 정산 예상액을 쓰므로, 방금 확정한 보수를 반영해 보낸다.
    void this.dispatcher.dispatch(approveTriggerKey, {
      application: {
        ...existing,
        rewardOverrideJpy: confirmedRewardOverrideJpy,
      },
    });
    return this.fetch(id);
  }

  async reject(
    id: string,
    actor: AuditActor,
    reason: string,
  ): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
      include: {
        ...DISPATCH_APPLICATION_INCLUDE,
        campaign: {
          select: {
            ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
            category: true,
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (existing.status !== "APPLIED") {
      throw new BadRequestException(`Cannot reject from status ${existing.status}`);
    }
    await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: "REJECTED",
        reviewedAt: new Date(),
        reviewedById: actor.id,
        rejectReason: reason.trim() || null,
      },
    });
    await this.audit.record({
      action: "APPLICATION_REJECT",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
      metadata: { reason: reason.trim() },
    });
    const rejectTriggerKey = categoryTriggerKey(
      existing.campaign.category,
      "APPLICATION_REJECTED",
    );
    void this.dispatcher.dispatch(rejectTriggerKey, { application: existing });

    return this.fetch(id);
  }

  async undo(id: string, actor: AuditActor): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (existing.status !== "APPROVED" && existing.status !== "REJECTED") {
      throw new BadRequestException(`Cannot undo from status ${existing.status}`);
    }
    await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: "APPLIED",
        reviewedAt: null,
        reviewedById: null,
        rejectReason: null,
      },
    });
    // undo 는 reviewedById 를 null 로 소거하므로 이전 검토자를 로그에 보존한다.
    await this.audit.record({
      action: "APPLICATION_REVIEW_UNDO",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
      metadata: {
        previousStatus: existing.status,
        previousReviewerId: existing.reviewedById,
      },
    });
    return this.fetch(id);
  }

  async ship(
    id: string,
    actor: AuditActor,
    trackingCarrier: string,
    trackingNumber: string,
  ): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
      include: {
        ...DISPATCH_APPLICATION_INCLUDE,
        campaign: {
          select: {
            ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
            category: true,
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (!SHIPPING_CATEGORIES.includes(existing.campaign.category)) {
      throw new BadRequestException("이 카테고리 캠페인에서는 발송 조작을 사용할 수 없습니다");
    }
    // APPROVED = 배송 시작, SHIPPED = 사후 송장 등록(선발송으로 번호 없이 나간 건).
    // 송장 채번이 늦어도 출고 사실을 먼저 알리기 위해 두 경로를 모두 연다.
    const isLateTrackingEntry = existing.status === "SHIPPED";
    if (existing.status !== "APPROVED" && !isLateTrackingEntry) {
      throw new BadRequestException(`현재 상태(${existing.status})에서는 발송 처리를 할 수 없습니다`);
    }
    const number = trackingNumber.trim();
    if (isLateTrackingEntry && !number) {
      throw new BadRequestException("운송장 번호를 입력하세요");
    }

    // 갱신 결과를 그대로 디스패치 컨텍스트로 쓴다 — existing 은 발송 처리 전
    // 스냅샷이라 shippedAt 이 비어 있고, 그대로 넘기면 템플릿의 발송일 변수가
    // 빈 문자열로 치환된다.
    const shipped = await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: "SHIPPED",
        trackingCarrier,
        trackingNumber: number,
        // 사후 등록은 출고 시각을 바꾸지 않는다 — 실제 출고는 이미 일어났다
        ...(isLateTrackingEntry ? {} : { shippedAt: new Date() }),
      },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    await this.audit.record({
      action: "APPLICATION_SHIP",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
      metadata: {
        trackingCarrier,
        trackingNumber: number,
        ...(isLateTrackingEntry ? { lateTrackingEntry: true } : {}),
      },
    });

    const triggerKey = shipTriggerKey({
      category: existing.campaign.category,
      isLateTrackingEntry,
      hadTrackingNumber: Boolean(existing.trackingNumber?.trim()),
      hasTrackingNumber: Boolean(number),
    });
    if (triggerKey) {
      void this.dispatcher.dispatch(triggerKey, { application: shipped });
    }
    return this.fetch(id);
  }

  async deliver(id: string, actor: AuditActor): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
      include: {
        ...DISPATCH_APPLICATION_INCLUDE,
        campaign: {
          select: {
            ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
            category: true,
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (!SHIPPING_CATEGORIES.includes(existing.campaign.category)) {
      throw new BadRequestException("이 카테고리 캠페인에서는 배송 조작을 사용할 수 없습니다");
    }
    if (existing.status !== "SHIPPED") {
      throw new BadRequestException(`현재 상태(${existing.status})에서는 배송 완료 처리를 할 수 없습니다`);
    }
    // ship() 과 같은 이유로 갱신 결과를 쓴다 — existing 에는 deliveredAt 이 없다.
    const delivered = await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: "DELIVERED",
        deliveredAt: new Date(),
      },
      include: DISPATCH_APPLICATION_INCLUDE,
    });
    await this.audit.record({
      action: "APPLICATION_DELIVER",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
    });
    const deliveredTriggerKey = categoryTriggerKey(
      existing.campaign.category,
      "APPLICATION_DELIVERED",
    );
    void this.dispatcher.dispatch(deliveredTriggerKey, { application: delivered });
    return this.fetch(id);
  }

  /** 대시보드 "월별 캠페인 응모 추이" — 최근 windowMonths 개월을 UTC+9 월 기준으로 집계 */
  async monthlyCounts(windowMonths: number): Promise<{ month: string; count: number }[]> {
    const now = new Date();
    const rows = await this.prisma.campaignApplication.findMany({
      where: { appliedAt: { gte: monthStartUtc9(now, windowMonths - 1) } },
      select: { appliedAt: true },
    });
    return bucketMonthlyCounts(
      rows.map((row) => row.appliedAt),
      now,
      windowMonths,
    );
  }

  async counts(campaignId?: string): Promise<Record<ApplicationStatus, number>> {
    const grouped = await this.prisma.campaignApplication.groupBy({
      by: ["status"],
      where: campaignId ? { campaignId } : undefined,
      _count: { _all: true },
    });
    const out: Record<ApplicationStatus, number> = {
      APPLIED: 0,
      APPROVED: 0,
      SHIPPED: 0,
      DELIVERED: 0,
      COMPLETED: 0,
      REJECTED: 0,
      CANCELLED: 0,
      ORDER_SUBMITTED: 0,
      REVIEW_SUBMITTED: 0,
    };
    for (const g of grouped) {
      out[g.status as ApplicationStatus] = g._count._all;
    }
    return out;
  }

  /**
   * 제출물 검토 목록 한 페이지.
   *
   * 화면의 모든 필터를 SQL 에서 처리하고 reviewSubmittedAt 내림차순 커서로 페이징한다.
   * 정산 흐름에 들어간 건(검수 승인 + 정산 레코드 존재)은 상태 규칙 표에 없어
   * 자동으로 빠진다 — 정산 관리 페이지가 다룬다.
   *
   * 예전엔 필터도 페이징도 없이 전량(1,918건 / 4.95MB)을 내려보내고 화면이 걸렀다.
   * 그중 94%가 버려지는 데이터라 VPN 으로 들어오는 현지 담당자는 10초 타임아웃이 났다.
   */
  async listSubmissionsPage(
    filter: SubmissionFilter,
    cursor: string | null,
    limit: number,
  ): Promise<AdminSubmissionPageResponse> {
    const where = buildSubmissionWhereSql(filter);
    const cursorCondition = cursor
      ? Prisma.sql`AND ${submissionCursorSql(cursor)}`
      : Prisma.empty;

    const [idRows, countRows] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT a.id ${SUBMISSION_FROM_SQL}
        WHERE ${where} ${cursorCondition}
        ORDER BY a."reviewSubmittedAt" DESC NULLS LAST, a.id DESC
        LIMIT ${limit + 1}
      `,
      this.prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*)::bigint AS count ${SUBMISSION_FROM_SQL}
        WHERE ${where}
      `,
    ]);

    const hasMore = idRows.length > limit;
    const pageIds = idRows.slice(0, limit).map((row) => row.id);
    // 둘 다 pageIds 에만 의존하고 서로 무관해 동시에 보낸다.
    // builderSurveyResponse.applicationId 는 FK 가 아니다(toSubmissionResponse 와 동일한
    // 사유) — 페이지 전체를 한 번에 조회해 행마다 조회하지 않는다.
    const [rows, surveyResponses] = await Promise.all([
      this.prisma.campaignApplication.findMany({
        where: { id: { in: pageIds } },
        include: SUBMISSION_INCLUDE,
      }),
      this.prisma.builderSurveyResponse.findMany({
        where: { applicationId: { in: pageIds } },
        select: { applicationId: true, questionsSnapshot: true, answers: true, submittedAt: true },
      }),
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered = pageIds.flatMap((id) => {
      const row = byId.get(id);
      return row ? [row] : [];
    });
    const surveyResponseByApplicationId = new Map(
      surveyResponses.map((surveyResponse) => [surveyResponse.applicationId, surveyResponse]),
    );

    return {
      submissions: await Promise.all(
        ordered.map((row) =>
          toSubmissionResponse(
            row,
            this.r2,
            surveyResponseByApplicationId.get(row.id) ?? null,
          ),
        ),
      ),
      nextCursor: hasMore ? (pageIds[pageIds.length - 1] ?? null) : null,
      total: Number(countRows[0]?.count ?? 0),
    };
  }

  /**
   * 특정 submittedPost 의 첨부 이미지에 대해 presigned GET URL 을 즉시 발급.
   * 인사이트 모달을 여는 시점에 호출되어, 목록에서 받아온 만료된 URL 대신 신선한 URL 을 받는다.
   */
  async listSubmittedPostAttachments(postId: string) {
    const post = await this.prisma.submittedPost.findUnique({
      where: { id: postId },
      select: { id: true },
    });
    if (!post) throw new NotFoundException("Post not found");
    const rows = await this.prisma.attachment.findMany({
      where: { postId },
      orderBy: { uploadedAt: "asc" },
    });
    // 투고 동영상만 만료 없는 공유 URL 로 나간다 — 그 분기는 uploads 가 쥐고 있다.
    return this.uploads.toAttachmentResponses(rows);
  }

  /**
   * 특정 CampaignApplication 의 첨부 이미지에 대해 presigned GET URL 을 발급.
   * 주문 명세서/리뷰 스크린샷을 통합 조회할 때 사용.
   */
  async listApplicationAttachments(applicationId: string) {
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      select: { id: true },
    });
    if (!application) throw new NotFoundException("Application not found");
    const rows = await this.prisma.attachment.findMany({
      where: { applicationId },
      orderBy: { uploadedAt: "asc" },
    });
    // 투고 동영상만 만료 없는 공유 URL 로 나간다 — 그 분기는 uploads 가 쥐고 있다.
    return this.uploads.toAttachmentResponses(rows);
  }

  /**
   * 인플루언서가 제출한 인사이트의 오기입 보정 — 수치·게시물 URL·스크린샷.
   * 검토/정산 상태와 무관하게 허용한다(사후 발견한 오타도 고쳐야 하므로).
   * 리포트 지표는 조회 시점에 합산되므로 별도 재계산 없이 즉시 반영된다.
   */
  async updateInsight(
    postId: string,
    body: AdminUpdateInsightRequest,
    actor: AuditActor,
  ): Promise<AdminSubmission> {
    const post = await this.prisma.submittedPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        subType: true,
        applicationId: true,
        url: true,
        insightSubmittedAt: true,
        insightLikes: true,
        insightComments: true,
        insightShares: true,
        insightReposts: true,
        insightSaves: true,
        insightViews: true,
        insightReach: true,
        application: { select: { campaignId: true } },
      },
    });
    if (!post) throw new NotFoundException("게시물을 찾을 수 없습니다");
    if (post.insightSubmittedAt === null) {
      throw new BadRequestException("인사이트가 제출되지 않은 게시물입니다");
    }

    const before: InsightSnapshot = {
      url: post.url,
      insightLikes: post.insightLikes,
      insightComments: post.insightComments,
      insightShares: post.insightShares,
      insightReposts: post.insightReposts,
      insightSaves: post.insightSaves,
      insightViews: post.insightViews,
      insightReach: post.insightReach,
    };
    const data = buildInsightUpdateData(before, body);
    const addAttachments = body.addAttachments ?? [];
    const removeAttachmentIds = body.removeAttachmentIds ?? [];

    // 첨부 추가를 먼저 — R2 검증에서 실패하면 수치는 손대지 않은 상태로 끝난다.
    if (addAttachments.length > 0) {
      await this.uploads.attachInsightUploads(postId, addAttachments);
    }
    if (removeAttachmentIds.length > 0) {
      // ponytail: R2 객체는 남긴다 — 오삭제 복구 여지를 남기는 쪽이 낫다.
      // 스토리지가 문제되면 objectKey 기준 정리 배치를 붙인다.
      await this.prisma.attachment.deleteMany({
        where: { id: { in: removeAttachmentIds }, postId },
      });
    }
    if (Object.keys(data).length > 0) {
      // insightSubmittedAt 은 인플루언서의 제출 시각이라 보정에서 건드리지 않는다.
      await this.prisma.submittedPost.update({ where: { id: postId }, data });
    }

    const changes = buildInsightChanges(before, data);
    if (addAttachments.length > 0) {
      changes.push(`스크린샷 추가 ${addAttachments.length}건`);
    }
    if (removeAttachmentIds.length > 0) {
      changes.push(`스크린샷 삭제 ${removeAttachmentIds.length}건`);
    }
    if (changes.length > 0) {
      await this.audit.record({
        action: "SUBMISSION_INSIGHT_UPDATE",
        actor,
        applicationId: post.applicationId,
        campaignId: post.application.campaignId,
        metadata: { subType: post.subType, changes },
      });
    }

    return this.fetchSubmission(post.applicationId);
  }

  /**
   * 응모 강제 취소 — 단계와 무관하게 참여를 끝낸다.
   *
   * 인플루언서 취소(응모 후 2일, APPLIED 한정)와 달리 운영자가 어느 단계에서든
   * 부를 수 있다. 정산이 생성된 뒤에는 막는다 — 회계 기록과 어긋나기 때문이다.
   *
   * 제출물·첨부는 지우지 않는다. 나중에 분쟁이 생기면 어떤 URL 을 냈는지 확인해야 한다.
   * 상태만 CANCELLED 로 바뀌면 슬롯이 풀리고 리포트·검수·응모자 목록에서 함께 빠진다.
   * 인플루언서에게 자동 안내는 보내지 않는다 — 사정이 건마다 달라 운영자가 개별 연락한다.
   */
  async forceCancel(
    id: string,
    actor: AuditActor,
    reason: { category: CancelReasonCategory; detail: string },
  ): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        campaignId: true,
        influencerId: true,
        settlement: { select: { id: true } },
      },
    });
    if (!existing) throw new NotFoundException("응모를 찾을 수 없습니다");

    const blocked = forceCancelBlockedReason({
      status: existing.status,
      hasSettlement: existing.settlement !== null,
    });
    if (blocked) {
      throw new BadRequestException(FORCE_CANCEL_BLOCK_MESSAGE[blocked]);
    }

    await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelReasonCategory: reason.category,
        cancelReasonDetail: reason.detail,
      },
    });
    // 로그에도 사유를 남긴다 — 컬럼은 되돌리면 비워지지만 이력은 남아야 한다.
    await this.audit.record({
      action: "APPLICATION_FORCE_CANCEL",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
      influencerId: existing.influencerId,
      metadata: {
        previousStatus: existing.status,
        reasonCategory: reason.category,
        reason: reason.detail,
      },
    });
    return this.fetch(id);
  }

  /**
   * 강제 취소 되돌리기 — 취소 시 감사 로그에 남긴 previousStatus 로 복원한다.
   *
   * 강제 취소는 status 만 바꾸므로 반려 사유·검토 시각 등은 그대로 남아 있다.
   * 따라서 status 를 되돌리는 것만으로 취소 직전 상태가 완전히 복원된다.
   */
  async restoreFromForceCancel(
    id: string,
    actor: AuditActor,
  ): Promise<AdminApplication> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        campaignId: true,
        influencerId: true,
        settlement: { select: { id: true } },
      },
    });
    if (!existing) throw new NotFoundException("응모를 찾을 수 없습니다");

    const cancelLog = await this.prisma.adminActivityLog.findFirst({
      where: { applicationId: id, action: "APPLICATION_FORCE_CANCEL" },
      orderBy: { createdAt: "desc" },
      select: { metadata: true },
    });
    const previousStatus =
      (cancelLog?.metadata as { previousStatus?: string } | null)
        ?.previousStatus ?? null;

    const blocked = restoreCancelBlockedReason({
      status: existing.status,
      hasSettlement: existing.settlement !== null,
      previousStatus,
    });
    if (blocked) {
      throw new BadRequestException(RESTORE_CANCEL_BLOCK_MESSAGE[blocked]);
    }

    await this.prisma.campaignApplication.update({
      where: { id },
      data: {
        status: previousStatus as ApplicationStatus,
        // 더 이상 취소 상태가 아니므로 사유를 비운다. 이력은 감사 로그에 남는다.
        cancelReasonCategory: null,
        cancelReasonDetail: null,
      },
    });
    await this.audit.record({
      action: "APPLICATION_RESTORE",
      actor,
      applicationId: id,
      campaignId: existing.campaignId,
      influencerId: existing.influencerId,
      metadata: { restoredStatus: previousStatus },
    });
    return this.fetch(id);
  }

  /**
   * 제출물 전체 승인 — 응모 단위.
   *
   * 가구매는 운영자가 영수증과 대조해 상품 환급액을 조정할 수 있다. 조정액은
   * 이 승인으로 생성되는 Settlement 에 확정액으로 박히고, 인플루언서 제출값
   * (application.actualPaymentJpy)은 대조 이력으로 그대로 남는다.
   */
  async approveSubmission(
    applicationId: string,
    actor: AuditActor,
    productRefundOverride?: number,
  ): Promise<AdminSubmission> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      select: { id: true, campaignId: true, campaign: { select: { category: true } } },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (
      productRefundOverride !== undefined &&
      existing.campaign.category !== "FAKE_PURCHASE"
    ) {
      throw new BadRequestException("상품 환급액은 가구매 캠페인에서만 조정할 수 있습니다");
    }
    await this.prisma.campaignApplication.update({
      where: { id: applicationId },
      data: {
        submissionReviewStatus: "APPROVED",
        submissionReviewedAt: new Date(),
        submissionReviewedById: actor.id,
      },
    });
    await this.audit.record({
      action: "SUBMISSION_APPROVE",
      actor,
      applicationId,
      campaignId: existing.campaignId,
    });
    // 인사이트가 이미 제출돼 있던 경우, 승인 시점에 자동 정산.
    const { autoCompleted, createdSettlementId } =
      await ensureSettlementForApplication(
        this.prisma,
        applicationId,
        productRefundOverride,
      );
    if (createdSettlementId) {
      // 어드민 승인의 부수효과 — 액터는 승인자지만 "직접 정산 버튼을 눌렀다"와
      // 구분되도록 origin 은 CASCADE.
      await this.audit.record({
        action: autoCompleted
          ? "SETTLEMENT_AUTO_COMPLETE"
          : "SETTLEMENT_CREATE",
        origin: "CASCADE",
        actor,
        applicationId,
        campaignId: existing.campaignId,
        settlementId: createdSettlementId,
      });
    }
    const refreshed = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: {
        ...DISPATCH_APPLICATION_INCLUDE,
        campaign: {
          select: {
            ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
            category: true,
          },
        },
        settlement: true,
      },
    });
    if (refreshed) {
      const category = refreshed.campaign.category;
      // 총액 0원 정산은 생성 즉시 완료 — 입금 안내가 포함된 승인 메시지는
      // 생략하고 무보수 캠페인 종료 안내만 발송한다.
      const completedTriggerKey = campaignCompletedTriggerKeyFor(category);
      if (autoCompleted && completedTriggerKey) {
        void this.dispatcher.dispatch(completedTriggerKey, {
          application: refreshed,
          settlement: refreshed.settlement,
        });
      } else {
        const approveTriggerKey =
          category === "FAKE_PURCHASE"
            ? "FAKE_PURCHASE_REVIEW_APPROVED"
            : category === "SIMPLE_REVIEW"
              ? "SIMPLE_REVIEW_APPROVED"
              : "SNS_POST_APPROVED";
        void this.dispatcher.dispatch(approveTriggerKey, {
          application: refreshed,
          settlement: refreshed.settlement,
        });
      }
    }
    return this.fetchSubmission(applicationId);
  }

  /** 제출물 전체 반려 — 응모 단위. 인플루언서는 수정 후 전체 재제출한다. */
  async rejectSubmission(
    applicationId: string,
    actor: AuditActor,
    comment: string,
  ): Promise<AdminSubmission> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: {
        ...DISPATCH_APPLICATION_INCLUDE,
        campaign: {
          select: {
            ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
            category: true,
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Application not found");
    const rejectedAt = new Date();
    await this.prisma.$transaction([
      this.prisma.campaignApplication.update({
        where: { id: applicationId },
        data: {
          submissionReviewStatus: "REJECTED",
          submissionReviewedAt: rejectedAt,
          submissionReviewedById: actor.id,
        },
      }),
      this.prisma.submissionRejection.create({
        data: {
          applicationId,
          comment,
          rejectedById: actor.id,
          rejectedAt,
        },
      }),
    ]);
    await this.audit.record({
      action: "SUBMISSION_REJECT",
      actor,
      applicationId,
      campaignId: existing.campaignId,
      metadata: { reason: comment },
    });
    const resubmitDeadlineAt = new Date(
      rejectedAt.getTime() + POST_REJECTION_RESUBMIT_DAYS * DAY_MS,
    );
    const rejectPostTriggerKey =
      existing.campaign.category === "FAKE_PURCHASE"
        ? "FAKE_PURCHASE_REVIEW_REJECTED"
        : existing.campaign.category === "SIMPLE_REVIEW"
          ? "SIMPLE_REVIEW_REJECTED"
          : "SNS_POST_REJECTED";
    void this.dispatcher.dispatch(rejectPostTriggerKey, {
      application: existing,
      rejection: { comment } as never,
      extra: { resubmitDeadlineAt },
    });
    return this.fetchSubmission(applicationId);
  }

  async undoSubmissionReview(
    applicationId: string,
    actor: AuditActor,
  ): Promise<AdminSubmission> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: { posts: { select: { insightSubmittedAt: true } } },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (existing.submissionReviewStatus === "PENDING") {
      throw new BadRequestException("이미 검토 대기 상태입니다");
    }
    if (existing.posts.some((post) => post.insightSubmittedAt !== null)) {
      throw new BadRequestException("인사이트가 제출된 검토는 되돌릴 수 없습니다");
    }
    await this.prisma.campaignApplication.update({
      where: { id: applicationId },
      data: {
        submissionReviewStatus: "PENDING",
        submissionReviewedAt: null,
        submissionReviewedById: null,
      },
    });
    // 검토 취소는 submissionReviewedById 를 소거하므로 이전 검토자를 보존한다.
    await this.audit.record({
      action: "SUBMISSION_REVIEW_UNDO",
      actor,
      applicationId,
      campaignId: existing.campaignId,
      metadata: {
        previousStatus: existing.submissionReviewStatus,
        previousReviewerId: existing.submissionReviewedById,
      },
    });
    return this.fetchSubmission(applicationId);
  }

  /** 승인된 제출물을 인사이트 제출 여부와 무관하게 수동 정산 등록. */
  async settleSubmission(
    applicationId: string,
    actor: AuditActor,
  ): Promise<AdminSubmission> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: {
        options: { select: { subType: true, option: true } },
        settlement: { select: { id: true } },
        influencer: {
          select: {
            bankAccount: {
              select: {
                bankCountry: true,
                bankCode: true,
                bankName: true,
                branchName: true,
                branchCode: true,
                accountNumber: true,
                accountHolder: true,
                invoiceRegistrationNumber: true,
              },
            },
          },
        },
        campaign: {
          select: {
            category: true,
            rewardType: true,
            rewardJpy: true,
            recruits: {
              select: {
                subType: true,
                rewardJpy: true,
                productPriceJpy: true,
                options: { select: { option: true, rewardJpy: true } },
              },
            },
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("Application not found");
    if (existing.submissionReviewStatus !== "APPROVED") {
      throw new BadRequestException("승인된 초안만 정산할 수 있습니다");
    }
    const { rewardAmountJpy, productRefundJpy } = settlementAmounts(
      existing.campaign,
      existing.subTypes,
      existing.options,
      { actualPaymentJpy: existing.actualPaymentJpy },
      existing.rewardOverrideJpy,
    );
    const amountJpy = rewardAmountJpy + productRefundJpy;
    // 총액 0원이면 정산 대기 없이 즉시 완료 처리 (ensure-settlement 와 동일 규칙).
    const autoCompleted = !existing.settlement && amountJpy === 0;
    // Settlement row 생성 (idempotent: 이미 있으면 그대로 유지)
    // 생성 시점 계좌를 스냅샷 — 이후 계좌 변경과 무관하게 입금 계좌 기록 보존.
    const created = await this.prisma.settlement.upsert({
      where: { applicationId },
      create: {
        applicationId,
        amountJpy,
        rewardAmountJpy,
        productRefundJpy,
        status: autoCompleted ? "COMPLETED" : "PENDING",
        completedAt: autoCompleted ? new Date() : null,
        // 이 경로의 자동완료는 어드민이 등록 버튼을 눌러 일어났으므로
        // 상태 컬럼에도 완료자를 남긴다 (기존엔 공백이었다).
        completedById: autoCompleted ? actor.id : null,
        bankCountry: existing.influencer.bankAccount?.bankCountry ?? null,
        bankCode: existing.influencer.bankAccount?.bankCode ?? null,
        bankName: existing.influencer.bankAccount?.bankName ?? null,
        branchName: existing.influencer.bankAccount?.branchName ?? null,
        branchCode: existing.influencer.bankAccount?.branchCode ?? null,
        accountNumber: existing.influencer.bankAccount?.accountNumber ?? null,
        accountHolder:
          existing.influencer.bankAccount?.accountHolder ?? null,
        invoiceRegistrationNumber:
          existing.influencer.bankAccount?.invoiceRegistrationNumber ?? null,
      },
      update: {},
      select: { id: true },
    });
    // 0엔 즉시완료는 캠페인 종료 — 응모 상태도 함께 넘긴다.
    if (autoCompleted) {
      await markApplicationsCompleted(this.prisma, [applicationId], new Date());
    }
    // 어드민이 누른 액션은 '등록' 하나다. 0엔 즉시완료는 그 결과이므로
    // 별도 행으로 남기지 않고 metadata 로 표기한다.
    await this.audit.record({
      action: "SETTLEMENT_REGISTER",
      actor,
      applicationId,
      campaignId: existing.campaignId,
      settlementId: created.id,
      metadata: { amountJpy, autoCompleted },
    });
    const completedTriggerKey = campaignCompletedTriggerKeyFor(
      existing.campaign.category,
    );
    if (autoCompleted && completedTriggerKey) {
      const refreshed = await this.prisma.campaignApplication.findUnique({
        where: { id: applicationId },
        include: { ...DISPATCH_APPLICATION_INCLUDE, settlement: true },
      });
      if (refreshed) {
        void this.dispatcher.dispatch(completedTriggerKey, {
          application: refreshed as never,
          settlement: refreshed.settlement,
        });
      }
    }
    return this.fetchSubmission(applicationId);
  }

  /** 응모 단건 제출물 조회 — 정산 화면에서 정산 이후 제출물/인사이트 열람용. */
  async getSubmission(applicationId: string): Promise<AdminSubmission> {
    return this.fetchSubmission(applicationId);
  }

  /**
   * 응모건 활동 타임라인. 어드민 액션은 감사 로그 행에서, 인플루언서 액션은
   * 응모의 타임스탬프 컬럼에서 합성해 시간순으로 합친다 — 합성 덕분에 감사 로그
   * 계측 이전 응모도 인플루언서 흐름이 보인다.
   *
   * (applicationId, createdAt) 인덱스 range scan 이라 테이블 총량과 무관하다.
   * 응모당 수십 건 수준이라 페이지네이션 없이 전량 반환.
   */
  async listActivity(applicationId: string): Promise<AdminActivityLog[]> {
    const existing = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      select: {
        appliedAt: true,
        orderSubmittedAt: true,
        receivedAt: true,
        posts: {
          select: {
            subType: true,
            submittedAt: true,
            insightSubmittedAt: true,
          },
        },
      },
    });
    if (!existing) throw new NotFoundException("응모를 찾을 수 없습니다");
    const rows = await this.prisma.adminActivityLog.findMany({
      where: { applicationId },
      select: {
        id: true,
        action: true,
        origin: true,
        actorId: true,
        actorName: true,
        metadata: true,
        createdAt: true,
      },
    });
    return [...rows.map(toActivityLog), ...influencerActivityEntries(existing)]
      .sort((left, right) => (left.createdAt < right.createdAt ? 1 : -1));
  }

  private async fetchSubmission(applicationId: string): Promise<AdminSubmission> {
    const row = await this.prisma.campaignApplication.findUnique({
      where: { id: applicationId },
      include: SUBMISSION_INCLUDE,
    });
    if (!row) throw new NotFoundException("Application not found");
    // builderSurveyResponse.applicationId 는 FK 가 아니다(1차 설계 §7, 빌더 서버 분리 대비) —
    // relation include 대신 별도 조회. admin-applications 는 이 역방향 참조를 쓰는
    // 네 번째 지점이다(기존 허용 지점: campaigns·influencer-applications·admin-reports).
    const surveyResponse = await this.prisma.builderSurveyResponse.findUnique({
      where: { applicationId },
      select: { questionsSnapshot: true, answers: true, submittedAt: true },
    });
    return toSubmissionResponse(row, this.r2, surveyResponse);
  }

  /**
   * Settlement 테이블 기반 정산 목록.
   * month(JST) 필터는 Settlement.createdAt(정산 등록일) 기준으로 PENDING/COMPLETED 모두에 적용.
   */
  async listSettlements(month?: string): Promise<AdminSettlement[]> {
    const where = month ? buildMonthWhere(month) : {};
    const rows = await this.prisma.settlement.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: {
        application: {
          select: {
            id: true,
            subTypes: true,
            posts: {
              select: {
                id: true,
                url: true,
                extraUrls: true,
                subType: true,
                submittedAt: true,
                insightSubmittedAt: true,
                insightLikes: true,
                insightComments: true,
                insightShares: true,
                insightReposts: true,
                insightSaves: true,
                insightViews: true,
                insightReach: true,
              },
              orderBy: { subType: "asc" as const },
            },
            campaign: { select: { id: true, title: true, category: true, tags: true } },
            influencer: {
              select: {
                id: true,
                name: true,
                snsAccounts: {
                  select: { snsType: true, handle: true },
                },
                bankAccount: {
                  select: {
                    bankCountry: true,
                    bankName: true,
                    bankCode: true,
                    branchName: true,
                    branchCode: true,
                    accountNumber: true,
                    accountHolder: true,
                    invoiceRegistrationNumber: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    return rows.map((row) => toSettlementResponse(row));
  }

  /**
   * 가구매 정산 건의 상품 환급액 수정. 입금 전(PENDING)에만 허용하고
   * 총액은 보수 + 수정된 환급액으로 다시 계산한다.
   */
  async updateSettlementRefund(
    actor: AuditActor,
    settlementId: string,
    productRefundJpy: number,
  ): Promise<{ productRefundJpy: number; amountJpy: number }> {
    const existing = await this.prisma.settlement.findUnique({
      where: { id: settlementId },
      select: {
        status: true,
        rewardAmountJpy: true,
        productRefundJpy: true,
        applicationId: true,
        application: {
          select: { campaignId: true, campaign: { select: { category: true } } },
        },
      },
    });
    if (!existing) throw new NotFoundException("정산 건을 찾을 수 없습니다");
    if (existing.status !== "PENDING") {
      throw new BadRequestException("완료된 정산은 환급액을 수정할 수 없습니다");
    }
    if (existing.application.campaign.category !== "FAKE_PURCHASE") {
      throw new BadRequestException(
        "가구매 캠페인 정산만 환급액을 수정할 수 있습니다",
      );
    }
    const amountJpy = existing.rewardAmountJpy + productRefundJpy;
    await this.prisma.settlement.update({
      where: { id: settlementId },
      data: { productRefundJpy, amountJpy },
    });
    await this.audit.record({
      action: "SETTLEMENT_REFUND_UPDATE",
      actor,
      applicationId: existing.applicationId,
      campaignId: existing.application.campaignId,
      settlementId,
      metadata: {
        before: existing.productRefundJpy,
        after: productRefundJpy,
        amountJpy,
      },
    });
    return { productRefundJpy, amountJpy };
  }

  /** PENDING Settlement 건수. 사이드바 뱃지용. */
  async pendingSettlementCount(): Promise<{ count: number }> {
    const count = await this.prisma.settlement.count({
      where: { status: "PENDING" },
    });
    return { count };
  }

  /**
   * 어드민이 지금 처리해야 하는 응모 수 — 응모자 관리 목록 전체(7,950건 같은 수)가
   * 아니라 승인대기·승인·배송전·배송중 3개 view-status 만 센다. 나머지는 응모자 쪽
   * 행동을 기다리거나 이미 종료된 건이라 사이드바 배지 의미(지금 처리할 일이 몇 건인가)에
   * 안 맞는다. 목록과 같은 WHERE 빌더(buildApplicantWhereSql)를 그대로 써서
   * view-status 규칙표가 바뀌어도 같이 움직인다.
   */
  async appliedCount(): Promise<{ count: number }> {
    const where = buildApplicantWhereSql({
      ...EMPTY_APPLICANT_FILTER,
      viewStatuses: [...APPLICANT_ACTION_REQUIRED_VIEW_STATUSES],
    });
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count ${APPLICANT_FROM_SQL}
      WHERE ${where}
    `;
    return { count: Number(rows[0]?.count ?? 0) };
  }

  /**
   * 검토 페이지의 테이블 로우 수와 동일.
   *
   * 목록과 같은 WHERE 를 그대로 쓴다. 조건을 따로 적어두면 한쪽만 바뀌어 배지와
   * 화면이 어긋나는데, 실제로 벌어졌다 — 배지 114 / 목록 111. 취소된 응모를
   * 배지만 세고, 검수 상태가 PENDING·REJECTED 인 정산 진입분을 목록만 세고 있었다.
   */
  async pendingReviewCount(): Promise<{ count: number }> {
    const where = buildSubmissionWhereSql(parseSubmissionFilterParams({}));
    const rows = await this.prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count ${SUBMISSION_FROM_SQL}
      WHERE ${where}
    `;
    return { count: Number(rows[0]?.count ?? 0) };
  }

  /** PENDING Settlement 들을 COMPLETED 로. ids 가 비어있으면 모든 PENDING 대상. */
  async completeSettlements(
    actor: AuditActor,
    ids?: string[],
  ): Promise<{ completedCount: number }> {
    const where = {
      status: "PENDING" as const,
      ...(ids && ids.length > 0 ? { id: { in: ids } } : {}),
    };
    const targets = await this.prisma.settlement.findMany({
      where,
      include: {
        application: {
          include: {
            ...DISPATCH_APPLICATION_INCLUDE,
            campaign: {
              select: {
                ...DISPATCH_APPLICATION_INCLUDE.campaign.select,
                category: true,
              },
            },
          },
        },
      },
    });
    const now = new Date();
    await this.prisma.settlement.updateMany({
      where,
      data: {
        status: "COMPLETED",
        completedAt: now,
        completedById: actor.id,
      },
    });
    // 정산 완료 = 캠페인 종료. 응모 상태도 COMPLETED 로 넘긴다.
    await markApplicationsCompleted(
      this.prisma,
      targets.map((target) => target.applicationId),
      now,
    );
    // 정산 건당 1행. applicationId 를 함께 넣어 응모 타임라인이 단일 인덱스
    // 쿼리로 정산 이력까지 커버하게 한다.
    await this.audit.recordMany(
      targets.map((target) => ({
        action: "SETTLEMENT_COMPLETE" as const,
        actor,
        applicationId: target.applicationId,
        campaignId: target.application.campaignId,
        settlementId: target.id,
        metadata: { batchSize: targets.length, amountJpy: target.amountJpy },
      })),
    );
    for (const target of targets) {
      const category = target.application.campaign.category;
      if (target.amountJpy > 0) {
        const settlementTriggerKey = categoryTriggerKey(
          category,
          "SETTLEMENT_COMPLETED",
        );
        void this.dispatcher.dispatch(settlementTriggerKey, {
          application: target.application as never,
          settlement: target,
        });
      } else {
        // 0엔 정산(무보수)은 정산 안내 대신 무보수 캠페인 종료 안내만 발송.
        const campaignCompletedTriggerKey =
          campaignCompletedTriggerKeyFor(category);
        if (campaignCompletedTriggerKey) {
          void this.dispatcher.dispatch(campaignCompletedTriggerKey, {
            application: target.application as never,
            settlement: target,
          });
        }
      }
    }
    return { completedCount: targets.length };
  }

  /**
   * 캠페인 응모 승인자(APPROVED 이상 단계) 명단을 export 용으로 반환.
   * APPLIED/REJECTED/CANCELLED 는 발송 대상이 아니므로 제외.
   * 응답 데이터엔 phone/주소 등 PII 가 포함되므로 다른 list 응답과 분리해 두었다.
   */
  async exportApprovedApplicants(
    campaignId: string,
  ): Promise<ApprovedApplicantExportResponse> {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, ...PUBLISHED_CAMPAIGN_WHERE },
      select: { id: true, title: true },
    });
    if (!campaign) throw new NotFoundException("Campaign not found");

    const rows = await this.prisma.campaignApplication.findMany({
      where: {
        campaignId,
        status: { in: SLOT_CONSUMING_STATUSES },
      },
      orderBy: { appliedAt: "desc" },
      select: {
        id: true,
        subTypes: true,
        options: { select: { subType: true, option: true } },
        productOptions: true,
        appliedAt: true,
        influencer: {
          select: {
            id: true,
            name: true,
            nameKana: true,
            phone: true,
            postalCode: true,
            prefecture: true,
            city: true,
            addressLine1: true,
            addressLine2: true,
            snsAccounts: {
              select: { snsType: true, handle: true },
            },
          },
        },
      },
    });

    return {
      campaignTitle: campaign.title,
      rows: rows.map((row) => ({
        applicationId: row.id,
        influencerId: row.influencer.id,
        name: row.influencer.name,
        nameKana: row.influencer.nameKana,
        channels: buildExportChannels(row),
        productOptions: parseApplicationProductOptions(row.productOptions),
        phone: row.influencer.phone,
        postalCode: row.influencer.postalCode,
        address: joinAddress(row.influencer),
        appliedAt: row.appliedAt.toISOString(),
      })),
    };
  }

  /**
   * 응모자 관리 목록 한 페이지.
   * 화면의 모든 필터를 SQL 에서 처리하고 appliedAt 내림차순 커서로 페이징한다.
   * 팔로워 합계 조건은 Prisma where 로 표현할 수 없어 id 선별만 raw SQL 로 하고,
   * 상세 로딩은 기존 include 를 그대로 재사용한다.
   */
  async listApplicantsPage(
    filter: ApplicantFilter,
    cursor: string | null,
    limit: number,
  ): Promise<AdminApplicantPageResponse> {
    const where = buildApplicantWhereSql(filter);
    const cursorCondition = cursor
      ? Prisma.sql`AND ${applicantCursorSql(cursor)}`
      : Prisma.empty;

    const [idRows, countRows] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT a.id ${APPLICANT_FROM_SQL}
        WHERE ${where} ${cursorCondition}
        ORDER BY a."appliedAt" DESC, a.id DESC
        LIMIT ${limit + 1}
      `,
      this.prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*)::bigint AS count ${APPLICANT_FROM_SQL}
        WHERE ${where}
      `,
    ]);

    const hasMore = idRows.length > limit;
    const pageIds = idRows.slice(0, limit).map((row) => row.id);
    const rows = await this.prisma.campaignApplication.findMany({
      where: { id: { in: pageIds } },
      include: APPLICATION_INCLUDE,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));

    return {
      applications: pageIds.flatMap((id) => {
        const row = byId.get(id);
        return row ? [toResponse(row)] : [];
      }),
      nextCursor: hasMore ? (pageIds[pageIds.length - 1] ?? null) : null,
      total: Number(countRows[0]?.count ?? 0),
    };
  }

  /**
   * 응모자 관리 CSV 내보내기 — 목록과 완전히 같은 필터를 쓰되 페이지가 아니라 전체를 반환한다.
   * phone/주소 등 PII 를 포함하므로 목록 응답과 분리해 둔다.
   */
  async exportApplicants(
    filter: ApplicantFilter,
  ): Promise<ApplicantExportResponse> {
    const where = buildApplicantWhereSql(filter);
    const idRows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT a.id ${APPLICANT_FROM_SQL}
      WHERE ${where}
      ORDER BY a."appliedAt" DESC, a.id DESC
      LIMIT ${APPLICANT_EXPORT_MAX_ROWS + 1}
    `;
    const truncated = idRows.length > APPLICANT_EXPORT_MAX_ROWS;
    const ids = idRows
      .slice(0, APPLICANT_EXPORT_MAX_ROWS)
      .map((row) => row.id);

    const rows = await this.prisma.campaignApplication.findMany({
      where: { id: { in: ids } },
      select: APPLICANT_EXPORT_SELECT,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));

    return {
      rows: ids.flatMap((id) => {
        const row = byId.get(id);
        return row ? [toApplicantExportRow(row)] : [];
      }),
      truncated,
    };
  }
}

type ExportChannelRow = {
  subTypes: CampaignSubType[];
  options: { subType: CampaignSubType; option: string }[];
  influencer: { snsAccounts: { snsType: string; handle: string }[] };
};

/** 참여 서브타입별 SNS 정보. 응모가 고른 옵션(피드/릴스)까지 함께 담는다. */
function buildExportChannels(row: ExportChannelRow) {
  return row.subTypes.map((subType) => {
    const snsAccount = row.influencer.snsAccounts.find(
      (account) => account.snsType === subType,
    );
    const handle = snsAccount?.handle ?? "";
    // SNS 계열 (INSTAGRAM/TIKTOK/X/YOUTUBE) 만 프로필 URL 을 만든다.
    const profileUrl = snsProfileUrlOrNull(subType, handle) ?? "";
    const selectedOption =
      row.options.find((entry) => entry.subType === subType)?.option ?? null;
    return { subType, option: selectedOption, snsHandle: handle, profileUrl };
  });
}

function joinAddress(influencer: {
  prefecture: string;
  city: string;
  addressLine1: string;
  addressLine2: string;
}): string {
  return [
    influencer.prefecture,
    influencer.city,
    influencer.addressLine1,
    influencer.addressLine2,
  ]
    .filter((part) => part && part.length > 0)
    .join(" ");
}

const APPLICANT_EXPORT_SELECT = {
  id: true,
  subTypes: true,
  options: { select: { subType: true, option: true } },
  productOptions: true,
  appliedAt: true,
  status: true,
  receivedAt: true,
  rejectReason: true,
  campaign: { select: { id: true, title: true, category: true } },
  influencer: {
    select: {
      id: true,
      name: true,
      nameKana: true,
      phone: true,
      addressCountry: true,
      postalCode: true,
      prefecture: true,
      city: true,
      addressLine1: true,
      addressLine2: true,
      gender: true,
      memo: true,
      snsAccounts: {
        select: { snsType: true, handle: true, followerCount: true },
      },
      memos: {
        orderBy: { createdAt: "desc" as const },
        select: { comment: true },
      },
    },
  },
} as const;

type ApplicantExportPrismaRow = {
  id: string;
  subTypes: CampaignSubType[];
  options: { subType: CampaignSubType; option: string }[];
  productOptions: unknown;
  appliedAt: Date;
  status: ApplicationStatus;
  receivedAt: Date | null;
  rejectReason: string | null;
  campaign: { id: string; title: string; category: CampaignCategory };
  influencer: {
    id: string;
    name: string;
    nameKana: string | null;
    phone: string;
    addressCountry: AddressCountry;
    postalCode: string;
    prefecture: string;
    city: string;
    addressLine1: string;
    addressLine2: string;
    gender: Gender | null;
    memo: string | null;
    snsAccounts: { snsType: string; handle: string; followerCount: number }[];
    memos: { comment: string }[];
  };
};

function toApplicantExportRow(
  row: ApplicantExportPrismaRow,
): ApplicantExportRow {
  // 담당자 메모는 최신순으로 이어붙인다. 구 단일 memo 필드는 목록이 비었을 때만 폴백.
  const memos = row.influencer.memos.map((entry) => entry.comment);
  const memo =
    memos.length > 0 ? memos.join(" | ") : (row.influencer.memo ?? "");
  return {
    applicationId: row.id,
    influencerId: row.influencer.id,
    name: row.influencer.name,
    nameKana: row.influencer.nameKana,
    channels: buildExportChannels(row),
    productOptions: parseApplicationProductOptions(row.productOptions),
    phone: row.influencer.phone,
    postalCode: row.influencer.postalCode,
    address: joinAddress(row.influencer),
    appliedAt: row.appliedAt.toISOString(),
    campaignId: row.campaign.id,
    campaignTitle: row.campaign.title,
    campaignCategory: row.campaign.category,
    status: row.status,
    receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    followers: row.influencer.snsAccounts
      .filter((account) =>
        row.subTypes.includes(account.snsType as CampaignSubType),
      )
      .reduce((sum, account) => sum + account.followerCount, 0),
    memo,
    rejectReason: row.rejectReason,
    residence: residenceOf(row.influencer),
    gender: row.influencer.gender,
  };
}

const SUBMISSION_INCLUDE = {
  options: { select: { subType: true, option: true } },
  posts: {
    orderBy: { subType: "asc" as const },
    include: {
      attachments: {
        orderBy: { uploadedAt: "asc" as const },
        select: {
          id: true,
          kind: true,
          objectKey: true,
          contentType: true,
          sizeBytes: true,
          uploadedAt: true,
        },
      },
    },
  },
  crossPosts: {
    orderBy: { submittedAt: "asc" as const },
  },
  settlement: {
    select: {
      id: true,
      status: true,
      amountJpy: true,
      createdAt: true,
      completedAt: true,
    },
  },
  submissionRejections: {
    orderBy: { rejectedAt: "desc" as const },
    select: { id: true, comment: true, rejectedAt: true },
  },
  campaign: {
    select: { id: true, title: true, category: true, thumbnailUrl: true, rewardJpy: true },
  },
  influencer: {
    select: {
      id: true,
      name: true,
      flaggedAt: true,
      tagAssignments: INFLUENCER_TAG_INCLUDE,
      snsAccounts: {
        select: {
          snsType: true,
          handle: true,
          followerCount: true,
        },
        orderBy: { snsType: "asc" as const },
      },
    },
  },
} as const;

type SubmissionRow = {
  id: string;
  status: ApplicationStatus;
  subTypes: CampaignSubType[];
  options: { subType: CampaignSubType; option: string }[];
  orderNumber: string | null;
  actualPaymentJpy: number | null;
  reviewSubmittedAt: Date | null;
  metaAdCode: string | null;
  submissionReviewStatus: "PENDING" | "APPROVED" | "REJECTED";
  submissionReviewedAt: Date | null;
  posts: {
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
    attachments: {
      id: string;
      kind: AttachmentKind;
      objectKey: string;
      contentType: string;
      sizeBytes: number;
      uploadedAt: Date;
    }[];
  }[];
  crossPosts: {
    id: string;
    platform: CrossPostPlatform;
    platformName: string | null;
    url: string;
    submittedAt: Date;
  }[];
  settlement: {
    id: string;
    status: "PENDING" | "COMPLETED";
    amountJpy: number;
    createdAt: Date;
    completedAt: Date | null;
  } | null;
  submissionRejections: { id: string; comment: string; rejectedAt: Date }[];
  campaign: {
    id: string;
    title: string;
    category: CampaignCategory;
    thumbnailUrl: string | null;
    rewardJpy: number;
  };
  influencer: {
    id: string;
    name: string;
    flaggedAt: Date | null;
    tagAssignments: { tag: { label: string } }[];
    snsAccounts: {
      snsType: string;
      handle: string;
      followerCount: number;
    }[];
  };
};

/** builderSurveyResponse 행에서 검수 팝업이 필요로 하는 컬럼만. */
type SurveyResponseRow = {
  questionsSnapshot: unknown;
  answers: unknown;
  submittedAt: Date;
} | null;

/**
 * 응모자가 낸 앙케이트 응답을 응답 모양으로. 문항·답은 DB 에 Json 으로 저장돼 있어
 * zod 로 다시 파싱해 모양을 보증한다(쓰는 쪽은 Task 4 의 influencer-applications 서비스).
 *
 * safeParse 로 실패를 삼키고 null 을 돌려준다 — resolveThumbnail 과 같은 이유로,
 * 응답 하나가 깨졌다고(schemaVersion 이 다른 옛 스냅샷 등) 검토 목록/상세 응답
 * 전체가 500 이 되면 안 된다. 그 행은 섹션이 안 그려질 뿐 나머지는 멀쩡하다.
 */
function toSurveyResponseField(
  surveyResponseRow: SurveyResponseRow,
): AdminSubmissionSurveyResponse | null {
  if (!surveyResponseRow) return null;
  const questionsSnapshot = SurveyQuestionsSchema.safeParse(
    surveyResponseRow.questionsSnapshot,
  );
  const answers = SurveyAnswersSchema.safeParse(surveyResponseRow.answers);
  if (!questionsSnapshot.success || !answers.success) return null;
  return {
    questionsSnapshot: questionsSnapshot.data,
    answers: answers.data,
    submittedAt: surveyResponseRow.submittedAt.toISOString(),
  };
}

/**
 * 썸네일 표시용 URL. presign 실패(R2 미설정·일시 장애)를 삼켜 null 을 돌려준다 —
 * 썸네일 하나 때문에 검토 목록 응답 전체가 500 이 되면 안 된다.
 */
async function resolveThumbnail(raw: string | null, r2: R2Service): Promise<string | null> {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const publicUrl = r2.publicUrl(raw);
  if (publicUrl) return publicUrl;
  try {
    return await r2.presignGet(raw, 86400);
  } catch {
    return null;
  }
}

async function toSubmissionResponse(
  row: SubmissionRow,
  r2: R2Service,
  surveyResponseRow: SurveyResponseRow,
): Promise<AdminSubmission> {
  const campaignThumbnailUrl = await resolveThumbnail(
    row.campaign.thumbnailUrl,
    r2,
  );
  return {
    id: row.id,
    status: row.status,
    subTypes: row.subTypes,
    selectedOptions: row.options.map((entry) => ({
      subType: entry.subType,
      option: entry.option,
    })),
    orderNumber: row.orderNumber,
    actualPaymentJpy: row.actualPaymentJpy,
    reviewSubmittedAt: row.reviewSubmittedAt
      ? row.reviewSubmittedAt.toISOString()
      : null,
    metaAdCode: row.metaAdCode,
    submissionReviewStatus: row.submissionReviewStatus,
    submissionReviewedAt: row.submissionReviewedAt
      ? row.submissionReviewedAt.toISOString()
      : null,
    rejectionHistory: row.submissionRejections.map((rejection) => ({
      id: rejection.id,
      comment: rejection.comment,
      rejectedAt: rejection.rejectedAt.toISOString(),
    })),
    posts: row.posts.map((post) => ({
      id: post.id,
      subType: post.subType,
      url: post.url,
      extraUrls: post.extraUrls,
      submissionData:
        post.submissionData &&
        typeof post.submissionData === "object" &&
        !Array.isArray(post.submissionData)
          ? (post.submissionData as Record<string, unknown>)
          : null,
      submittedAt: post.submittedAt.toISOString(),
      insightLikes: post.insightLikes,
      insightComments: post.insightComments,
      insightShares: post.insightShares,
      insightReposts: post.insightReposts,
      insightSaves: post.insightSaves,
      insightViews: post.insightViews,
      insightReach: post.insightReach,
      insightSubmittedAt: post.insightSubmittedAt
        ? post.insightSubmittedAt.toISOString()
        : null,
      // viewUrl 은 presigned URL 의 만료 시간이 짧아 목록 시점에서 발급하면
      // 모달을 여는 시점에 이미 만료되어 있을 수 있다. 실제 보기 시점에
      // 별도 엔드포인트로 발급한다.
      attachments: post.attachments.map((attachment) => ({
        id: attachment.id,
        kind: attachment.kind,
        objectKey: attachment.objectKey,
        contentType: attachment.contentType,
        sizeBytes: attachment.sizeBytes,
        uploadedAt: attachment.uploadedAt.toISOString(),
        viewUrl: null,
      })),
    })),
    crossPosts: row.crossPosts.map((crossPost) => ({
      id: crossPost.id,
      platform: crossPost.platform,
      platformName: crossPost.platformName,
      url: crossPost.url,
      submittedAt: crossPost.submittedAt.toISOString(),
    })),
    surveyResponse: toSurveyResponseField(surveyResponseRow),
    settlement: row.settlement
      ? {
          id: row.settlement.id,
          status: row.settlement.status,
          amountJpy: row.settlement.amountJpy,
          createdAt: row.settlement.createdAt.toISOString(),
          completedAt: row.settlement.completedAt
            ? row.settlement.completedAt.toISOString()
            : null,
        }
      : null,
    campaign: {
      id: row.campaign.id,
      category: row.campaign.category,
      title: row.campaign.title,
      thumbnailUrl: campaignThumbnailUrl,
      rewardJpy: row.campaign.rewardJpy,
    },
    influencer: {
      id: row.influencer.id,
      name: row.influencer.name,
      flagged: row.influencer.flaggedAt !== null,
      tags: toTagLabels(row.influencer.tagAssignments),
      snsAccounts: row.influencer.snsAccounts.map((account) => ({
        snsType:
          account.snsType as AdminSubmission["influencer"]["snsAccounts"][number]["snsType"],
        handle: account.handle,
        followerCount: account.followerCount,
      })),
    },
  };
}

type SettlementRow = {
  id: string;
  applicationId: string;
  amountJpy: number;
  rewardAmountJpy: number;
  productRefundJpy: number;
  status: "PENDING" | "COMPLETED";
  createdAt: Date;
  completedAt: Date | null;
  bankCountry: AddressCountry | null;
  bankCode: string | null;
  bankName: string | null;
  branchName: string | null;
  branchCode: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
  invoiceRegistrationNumber: string | null;
  application: {
    id: string;
    subTypes: CampaignSubType[];
    posts: {
      id: string;
      url: string | null;
      extraUrls: string[];
      subType: CampaignSubType;
      submittedAt: Date;
      insightSubmittedAt: Date | null;
      insightLikes: number | null;
      insightComments: number | null;
      insightShares: number | null;
      insightReposts: number | null;
      insightSaves: number | null;
      insightViews: number | null;
      insightReach: number | null;
    }[];
    campaign: {
      id: string;
      title: string;
      category: CampaignCategory;
      tags: string[];
    };
    influencer: {
      id: string;
      name: string;
      snsAccounts: { snsType: string; handle: string }[];
      bankAccount: {
        bankCountry: AddressCountry;
        bankName: string;
        bankCode: string;
        branchName: string;
        branchCode: string;
        accountNumber: string;
        accountHolder: string;
        invoiceRegistrationNumber: string | null;
      } | null;
    };
  };
};

function toSettlementResponse(row: SettlementRow): AdminSettlement {
  const matchingAccount = row.application.influencer.snsAccounts.find(
    (account) => row.application.subTypes.includes(account.snsType as CampaignSubType),
  );
  // 정산 생성 시점 스냅샷 우선. 스냅샷 도입 전 정산 건은 현재 계좌로 fallback.
  const fallbackAccount = row.application.influencer.bankAccount;
  const bankAccount =
    row.bankCode !== null && row.accountNumber !== null
      ? {
          // 스냅샷 도입 전 행은 bankCountry 가 없다 — 당시엔 일본 계좌뿐이었다.
          bankCountry: row.bankCountry ?? "JP",
          // 스냅샷에 박힌 옛 이름 대신 코드로 찾은 현재 명칭 (상호 변경 대응)
          bankName: bankLabel(row.bankCountry ?? "JP", row.bankCode, row.bankName ?? ""),
          bankCode: row.bankCode,
          branchName: row.branchName ?? "",
          branchCode: row.branchCode ?? "",
          accountNumber: row.accountNumber,
          accountHolder: row.accountHolder ?? "",
          invoiceRegistrationNumber: row.invoiceRegistrationNumber,
        }
      : fallbackAccount && {
          ...fallbackAccount,
          bankName: bankLabel(
            fallbackAccount.bankCountry,
            fallbackAccount.bankCode,
            fallbackAccount.bankName,
          ),
        };
  return {
    id: row.id,
    applicationId: row.applicationId,
    amountJpy: row.amountJpy,
    rewardAmountJpy: row.rewardAmountJpy,
    productRefundJpy: row.productRefundJpy,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    influencer: {
      id: row.application.influencer.id,
      name: row.application.influencer.name,
      handle: matchingAccount?.handle ?? "",
      snsAccounts: row.application.influencer.snsAccounts.map((account) => ({
        snsType:
          account.snsType as AdminSettlement["influencer"]["snsAccounts"][number]["snsType"],
        handle: account.handle,
      })),
      bankAccount,
    },
    campaign: {
      id: row.application.campaign.id,
      category: row.application.campaign.category,
      // 어드민 정산 화면·CSV 전용 응답이므로 제목 앞에 어드민 태그를 붙여 내려준다.
      title: formatTitleWithTags(
        row.application.campaign.tags,
        row.application.campaign.title,
      ),
    },
    posts: row.application.posts.map((post) => ({
      id: post.id,
      url: post.url,
      extraUrls: post.extraUrls,
      subType: post.subType,
      submittedAt: post.submittedAt.toISOString(),
      insightSubmittedAt: post.insightSubmittedAt
        ? post.insightSubmittedAt.toISOString()
        : null,
      insightLikes: post.insightLikes,
      insightComments: post.insightComments,
      insightShares: post.insightShares,
      insightReposts: post.insightReposts,
      insightSaves: post.insightSaves,
      insightViews: post.insightViews,
      insightReach: post.insightReach,
    })),
  };
}

/** "YYYY-MM" (JST) → Settlement where 절: Settlement.createdAt(정산 등록일)이 해당 월 범위. */
function buildMonthWhere(monthStr: string):
  | {
      createdAt: { gte: Date; lt: Date };
    }
  | Record<string, never> {
  const m = monthStr.match(/^(\d{4})-(\d{2})$/);
  if (!m) return {};
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return {};
  const start = new Date(`${monthStr}-01T00:00:00+09:00`);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const end = new Date(`${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00+09:00`);
  return {
    createdAt: { gte: start, lt: end },
  };
}
