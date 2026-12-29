import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { CreatePopupDto } from "./dto/create-popup.dto";
import { UpdatePopupDto } from "./dto/update-popup.dto";
import type { Popup } from "@prisma/client";

@Injectable()
export class PopupsService {
  constructor(private prisma: PrismaService) {}

  // 현재 활성 팝업 조회 (클라이언트용)
  async findActive(now = new Date()): Promise<Popup[]> {
    return this.prisma.popup.findMany({
      where: {
        isActive: true,
        startAt: { lte: now },
        endAt: { gt: now },
      },
      orderBy: { priority: "asc" },
      take: 10,
    });
  }

  // 모든 팝업 조회 (어드민용, 페이지네이션)
  async findAll(skip = 0, take = 10) {
    const [popups, total] = await Promise.all([
      this.prisma.popup.findMany({
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: { author: { select: { id: true, name: true } } },
      }),
      this.prisma.popup.count(),
    ]);
    return { popups, total };
  }

  // 팝업 생성
  async create(authorId: string, dto: CreatePopupDto): Promise<Popup> {
    return this.prisma.popup.create({
      data: {
        title: dto.title,
        bodyText: dto.bodyText,
        imageUrl: dto.imageUrl,
        linkType: dto.linkType,
        linkUrl: dto.linkUrl,
        campaignId: dto.campaignId,
        noticeId: dto.noticeId,
        startAt: dto.startAt,
        endAt: dto.endAt,
        priority: dto.priority ?? 0,
        authorId,
      },
    });
  }

  // 팝업 수정
  async update(id: string, dto: UpdatePopupDto): Promise<Popup> {
    return this.prisma.popup.update({
      where: { id },
      data: {
        title: dto.title,
        bodyText: dto.bodyText,
        imageUrl: dto.imageUrl,
        linkType: dto.linkType,
        linkUrl: dto.linkUrl,
        campaignId: dto.campaignId,
        noticeId: dto.noticeId,
        startAt: dto.startAt,
        endAt: dto.endAt,
        priority: dto.priority,
        isActive: dto.isActive ?? undefined,
      },
    });
  }

  // 팝업 삭제
  async delete(id: string): Promise<Popup> {
    return this.prisma.popup.delete({ where: { id } });
  }

  // 팝업 활성화/비활성화 토글
  async toggleActive(id: string): Promise<Popup> {
    const popup = await this.prisma.popup.findUnique({ where: { id } });
    if (!popup) throw new BadRequestException("팝업을 찾을 수 없습니다");
    return this.prisma.popup.update({
      where: { id },
      data: { isActive: !popup.isActive },
    });
  }
}
