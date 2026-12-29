import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { InfluencerActivePopupListResponse } from "@jsure/shared";
import { listActivePopups } from "./api";

export function useActivePopups(): UseQueryResult<InfluencerActivePopupListResponse> {
  return useQuery({
    queryKey: ["influencer-popups-active"],
    queryFn: listActivePopups,
    staleTime: 60_000,
  });
}
