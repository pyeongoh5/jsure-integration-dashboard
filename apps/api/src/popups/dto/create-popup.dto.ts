import type { CreatePopupRequest } from "@jsure/shared";

export class CreatePopupDto implements Omit<CreatePopupRequest, "priority"> {
  title!: string;
  bodyText?: string;
  imageUrl?: string;
  linkType!: "EXTERNAL" | "CAMPAIGN" | "NOTICE";
  linkUrl?: string;
  campaignId?: string;
  noticeId?: string;
  startAt!: Date;
  endAt!: Date;
  priority: number = 0;
}
