import { useEffect, useMemo, useState } from "react";
import { foldForSearch } from "@jsure/shared";
import { listCampaigns } from "@/domains/campaign";
import { listNotices } from "@/domains/notice";

export type LinkTargetPickerResult = {
  id: string;
  title: string;
  thumbnailUrl?: string | null;
};

/** 캠페인/공지사항 후보 목록을 받아와 검색어로 거른다. 모달이 닫히면 상태를 비워 다음 오픈 때 새로 받는다. */
export function useLinkPickerCandidates(kind: "CAMPAIGN" | "NOTICE", open: boolean) {
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<LinkTargetPickerResult[] | null>(null);

  useEffect(() => {
    if (!open) {
      setCandidates(null);
      setQuery("");
      return;
    }
    let cancelled = false;
    (async () => {
      if (kind === "CAMPAIGN") {
        const campaigns = await listCampaigns();
        if (!cancelled) {
          setCandidates(
            campaigns.map((c) => ({ id: c.id, title: c.title, thumbnailUrl: c.thumbnailUrl })),
          );
        }
      } else {
        const notices = await listNotices();
        if (!cancelled) setCandidates(notices.items.map((n) => ({ id: n.id, title: n.title })));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, kind]);

  const filtered = useMemo(() => {
    if (!candidates) return [];
    const normalized = foldForSearch(query.trim());
    if (!normalized) return candidates;
    return candidates.filter((item) => foldForSearch(item.title).includes(normalized));
  }, [candidates, query]);

  return { query, setQuery, candidates, filtered };
}
