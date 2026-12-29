import { Injectable, NotFoundException } from "@nestjs/common";
import type {
  AdminPopupListResponse,
  CreatePopupRequest,
  PopupResponse,
  UpdatePopupRequest,
} from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";
import { UploadsService } from "../uploads/uploads.service";
import { derivePopupLinkUrl } from "../common/popup-link-url";

type PopupRow = {
  id: string;
  title: string;
  imageUrl: string | null;
  bodyText: string | null;
  linkType: "EXTERNAL" | "CAMPAIGN" | "NOTICE";
  linkUrl: string | null;
  campaignId: string | null;
  noticeId: string | null;
  isActive: boolean;
  priority: number;
  startAt: Date;
  endAt: Date;
  createdAt: Date;
  updatedAt: Date;
  author: { name: string | null } | null;
};

@Injectable()
export class AdminPopupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
  ) {}

  private async toResponse(row: PopupRow): Promise<PopupResponse> {
    return {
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
      authorName: row.author?.name ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async list(): Promise<AdminPopupListResponse> {
    const [rows, total] = await Promise.all([
      this.prisma.popup.findMany({
        orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
        include: { author: { select: { name: true } } },
      }),
      this.prisma.popup.count(),
    ]);
    const items = await Promise.all(rows.map((row) => this.toResponse(row)));
    return { items, total };
  }

  async get(id: string): Promise<PopupResponse> {
    const row = await this.prisma.popup.findUnique({
      where: { id },
      include: { author: { select: { name: true } } },
    });
    if (!row) throw new NotFoundException("팝업을 찾을 수 없습니다");
    return this.toResponse(row);
  }

  async create(
    authorId: string,
    input: CreatePopupRequest,
  ): Promise<PopupResponse> {
    const row = await this.prisma.popup.create({
      data: {
        title: input.title,
        imageUrl: input.imageUrl,
        bodyText: input.bodyText,
        linkType: input.linkType,
        linkUrl: input.linkUrl,
        campaignId: input.linkType === "CAMPAIGN" ? input.campaignId : null,
        noticeId: input.linkType === "NOTICE" ? input.noticeId : null,
        priority: input.priority,
        isActive: input.isActive,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        authorId,
      },
      include: { author: { select: { name: true } } },
    });
    return this.toResponse(row);
  }

  async update(id: string, input: UpdatePopupRequest): Promise<PopupResponse> {
    await this.ensureExists(id);
    const row = await this.prisma.popup.update({
      where: { id },
      data: {
        title: input.title,
        imageUrl: input.imageUrl,
        bodyText: input.bodyText,
        linkType: input.linkType,
        linkUrl: input.linkUrl,
        campaignId: input.linkType === "CAMPAIGN" ? input.campaignId : null,
        noticeId: input.linkType === "NOTICE" ? input.noticeId : null,
        priority: input.priority,
        isActive: input.isActive,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
      },
      include: { author: { select: { name: true } } },
    });
    return this.toResponse(row);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.prisma.popup.delete({ where: { id } });
  }

  async toggleActive(id: string): Promise<PopupResponse> {
    const existing = await this.prisma.popup.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException("팝업을 찾을 수 없습니다");
    const row = await this.prisma.popup.update({
      where: { id },
      data: { isActive: !existing.isActive },
      include: { author: { select: { name: true } } },
    });
    return this.toResponse(row);
  }

  private async ensureExists(id: string): Promise<void> {
    const exists = await this.prisma.popup.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException("팝업을 찾을 수 없습니다");
  }
}
