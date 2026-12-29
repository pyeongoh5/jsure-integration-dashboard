import { z } from "zod";

export const PopupLinkTypeEnum = z.enum(["EXTERNAL", "CAMPAIGN", "NOTICE"]);
export type PopupLinkType = z.infer<typeof PopupLinkTypeEnum>;

export const CreatePopupRequestSchema = z.object({
  title: z.string().min(1),
  bodyText: z.string().optional(),
  imageUrl: z.string().optional(),
  linkType: PopupLinkTypeEnum,
  linkUrl: z.string().optional(),
  campaignId: z.string().optional(),
  noticeId: z.string().optional(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  priority: z.number().int().default(0),
});

export type CreatePopupRequest = z.infer<typeof CreatePopupRequestSchema>;

export const UpdatePopupRequestSchema = CreatePopupRequestSchema.partial();
export type UpdatePopupRequest = z.infer<typeof UpdatePopupRequestSchema>;

export const PopupResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  bodyText: z.string().nullable(),
  imageUrl: z.string().nullable(),
  linkType: PopupLinkTypeEnum,
  linkUrl: z.string().nullable(),
  isActive: z.boolean(),
  priority: z.number(),
  startAt: z.date(),
  endAt: z.date(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type PopupResponse = z.infer<typeof PopupResponseSchema>;

export const PopupListResponseSchema = z.object({
  popups: PopupResponseSchema.array(),
  total: z.number(),
});

export type PopupListResponse = z.infer<typeof PopupListResponseSchema>;

// 클라이언트용: 현재 활성 팝업 조회 응답
export const ActivePopupsResponseSchema = z.object({
  popups: PopupResponseSchema.array(),
});

export type ActivePopupsResponse = z.infer<typeof ActivePopupsResponseSchema>;
