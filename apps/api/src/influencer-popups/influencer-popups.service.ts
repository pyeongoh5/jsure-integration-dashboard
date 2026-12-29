import { Injectable } from "@nestjs/common";
import type { InfluencerActivePopupListResponse, PopupResponse } from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";
import { UploadsService } from "../uploads/uploads.service";
import { derivePopupLinkUrl } from "../common/popup-link-url";

@Injectable()
export class InfluencerPopupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
  ) {}

  /** 현재 노출 기간(startAt ≤ now < endAt) 안에 있고 활성화된 팝업만, 우선순위 순으로. */
  async listActive(): Promise<InfluencerActivePopupListResponse> {
    const now = new Date();
    const rows = await this.prisma.popup.findMany({
      where: { isActive: true, startAt: { lte: now }, endAt: { gt: now } },
      orderBy: { priority: "asc" },
      take: 10,
    });
    const items: PopupResponse[] = await Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        title: row.title,
        imageUrl: await this.uploads.resolveCampaignThumbnailUrl(row.imageUrl),
        bodyText: row.bodyText,
        linkType: row.linkType,
        linkUrl: derivePopupLinkUrl(row),
        campaignId: row.campaignId,
        noticeId: row.noticeId,
        isActive: row.isActive,
        priority: row.priority,
        startAt: row.startAt.toISOString(),
        endAt: row.endAt.toISOString(),
        authorName: null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    );
    return { items };
  }
}
