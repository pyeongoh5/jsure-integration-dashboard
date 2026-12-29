import type { UpdatePopupRequest } from "@jsure/shared";

export class UpdatePopupDto implements Partial<UpdatePopupRequest> {
  title?: string;
  bodyText?: string;
  imageUrl?: string;
  linkType?: "EXTERNAL" | "CAMPAIGN" | "NOTICE";
  linkUrl?: string;
  campaignId?: string;
  noticeId?: string;
  startAt?: Date;
  endAt?: Date;
  priority?: number;
  isActive?: boolean;
}
