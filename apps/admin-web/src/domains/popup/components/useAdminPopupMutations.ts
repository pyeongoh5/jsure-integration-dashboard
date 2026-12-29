import { useCallback, useState } from "react";
import type {
  CreatePopupRequest,
  PopupResponse,
  UpdatePopupRequest,
} from "@jsure/shared";
import { createPopup, deletePopup, togglePopup, updatePopup } from "../api";
import { useT } from "@/lib/i18n";

type Options = {
  onMutated?: () => void | Promise<void>;
};

export function useAdminPopupMutations({ onMutated }: Options = {}) {
  const t = useT();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = useCallback(
    async (input: CreatePopupRequest): Promise<PopupResponse | null> => {
      setPendingId("__create__");
      setError(null);
      try {
        const result = await createPopup(input);
        await onMutated?.();
        return result;
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : t("domains.popup.errors.saveFailed"),
        );
        return null;
      } finally {
        setPendingId(null);
      }
    },
    [onMutated, t],
  );

  const update = useCallback(
    async (
      id: string,
      input: UpdatePopupRequest,
    ): Promise<PopupResponse | null> => {
      setPendingId(id);
      setError(null);
      try {
        const result = await updatePopup(id, input);
        await onMutated?.();
        return result;
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : t("domains.popup.errors.saveFailed"),
        );
        return null;
      } finally {
        setPendingId(null);
      }
    },
    [onMutated, t],
  );

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      setPendingId(id);
      setError(null);
      try {
        await deletePopup(id);
        await onMutated?.();
        return true;
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : t("domains.popup.errors.deleteFailed"),
        );
        return false;
      } finally {
        setPendingId(null);
      }
    },
    [onMutated, t],
  );

  const toggle = useCallback(
    async (id: string): Promise<boolean> => {
      setPendingId(id);
      setError(null);
      try {
        await togglePopup(id);
        await onMutated?.();
        return true;
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : t("domains.popup.errors.toggleFailed"),
        );
        return false;
      } finally {
        setPendingId(null);
      }
    },
    [onMutated, t],
  );

  return { create, update, remove, toggle, pendingId, error };
}
