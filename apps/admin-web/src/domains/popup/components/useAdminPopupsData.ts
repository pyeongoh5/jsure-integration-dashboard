import { useCallback, useEffect, useState } from "react";
import type { PopupResponse } from "@jsure/shared";
import { listPopups } from "../api";
import { useT } from "@/lib/i18n";

type State = {
  popups: PopupResponse[];
  loading: boolean;
  error: string | null;
};

export function useAdminPopupsData() {
  const t = useT();
  const [state, setState] = useState<State>({
    popups: [],
    loading: true,
    error: null,
  });

  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const response = await listPopups();
      setState({ popups: response.items, loading: false, error: null });
    } catch (error) {
      setState({
        popups: [],
        loading: false,
        error:
          error instanceof Error
            ? error.message
            : t("domains.popup.errors.listLoadFailed"),
      });
    }
  }, [t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}
