import {
  InfluencerActivePopupListResponseSchema,
  type InfluencerActivePopupListResponse,
} from "@jsure/shared";
import { api } from "@/lib/api";

export async function listActivePopups(): Promise<InfluencerActivePopupListResponse> {
  const res = await api.get("/influencer/popups/active");
  return InfluencerActivePopupListResponseSchema.parse(res.data);
}
