import { z } from "zod";

const IsoDateTime = z.string().datetime({ offset: true });

export const PopupLinkTypeSchema = z.enum(["EXTERNAL", "CAMPAIGN", "NOTICE"]);
export type PopupLinkType = z.infer<typeof PopupLinkTypeSchema>;

export const PopupResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  imageUrl: z.string().nullable(),
  bodyText: z.string().nullable(),
  linkType: PopupLinkTypeSchema,
  linkUrl: z.string().nullable(),
  campaignId: z.string().nullable(),
  noticeId: z.string().nullable(),
  isActive: z.boolean(),
  priority: z.number().int(),
  startAt: IsoDateTime,
  endAt: IsoDateTime,
  authorName: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type PopupResponse = z.infer<typeof PopupResponseSchema>;

export const AdminPopupListResponseSchema = z.object({
  items: z.array(PopupResponseSchema),
  total: z.number().int().nonnegative(),
});
export type AdminPopupListResponse = z.infer<
  typeof AdminPopupListResponseSchema
>;

export const CreatePopupRequestSchema = z
  .object({
    title: z.string().min(1, "필수 입력").max(200),
    imageUrl: z.string().optional(),
    bodyText: z.string().max(2000).optional(),
    linkType: PopupLinkTypeSchema,
    linkUrl: z.string().optional(),
    campaignId: z.string().optional(),
    noticeId: z.string().optional(),
    priority: z.number().int().default(0),
    isActive: z.boolean().default(false),
    startAt: IsoDateTime,
    endAt: IsoDateTime,
  })
  .refine((d) => new Date(d.startAt) < new Date(d.endAt), {
    path: ["endAt"],
    message: "종료일은 시작일 이후여야 합니다",
  })
  .refine((d) => d.linkType !== "EXTERNAL" || !!d.linkUrl, {
    path: ["linkUrl"],
    message: "외부 링크 URL을 입력해 주세요",
  })
  .refine((d) => d.linkType !== "CAMPAIGN" || !!d.campaignId, {
    path: ["campaignId"],
    message: "연결할 캠페인을 선택해 주세요",
  })
  .refine((d) => d.linkType !== "NOTICE" || !!d.noticeId, {
    path: ["noticeId"],
    message: "연결할 공지사항을 선택해 주세요",
  });
export type CreatePopupRequest = z.infer<typeof CreatePopupRequestSchema>;

export const UpdatePopupRequestSchema = CreatePopupRequestSchema;
export type UpdatePopupRequest = z.infer<typeof UpdatePopupRequestSchema>;

export const TogglePopupResponseSchema = PopupResponseSchema;

export const InfluencerActivePopupListResponseSchema = z.object({
  items: z.array(PopupResponseSchema),
});
export type InfluencerActivePopupListResponse = z.infer<
  typeof InfluencerActivePopupListResponseSchema
>;
