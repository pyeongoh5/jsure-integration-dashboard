import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PopupForm, type PopupFormValue, useAdminPopupMutations, getPopup } from "@/domains/popup";
import { getCampaign } from "@/domains/campaign";
import { getNotice } from "@/domains/notice";
import { useT } from "@/lib/i18n";
import styles from "./Popups.module.css";

type Mode = "create" | "edit";

type Props = {
  mode: Mode;
};

function defaultStartAt(): string {
  return new Date().toISOString();
}

function defaultEndAt(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toISOString();
}

export function PopupEdit({ mode }: Props) {
  const t = useT();
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  const popupId = params.id;

  const [initial, setInitial] = useState<PopupFormValue | null>(
    mode === "create"
      ? {
          title: "",
          linkType: "EXTERNAL",
          priority: 0,
          isActive: false,
          startAt: defaultStartAt(),
          endAt: defaultEndAt(),
        }
      : null,
  );
  const [initialLinkTargetTitle, setInitialLinkTargetTitle] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { create, update, pendingId, error } = useAdminPopupMutations();

  useEffect(() => {
    if (mode !== "edit" || !popupId) return;
    let cancelled = false;
    (async () => {
      try {
        const popup = await getPopup(popupId);
        if (cancelled) return;
        setInitial({
          title: popup.title,
          imageUrl: popup.imageUrl ?? undefined,
          bodyText: popup.bodyText ?? undefined,
          linkType: popup.linkType,
          linkUrl: popup.linkUrl ?? undefined,
          campaignId: popup.campaignId ?? undefined,
          noticeId: popup.noticeId ?? undefined,
          priority: popup.priority,
          isActive: popup.isActive,
          startAt: popup.startAt,
          endAt: popup.endAt,
        });
        if (popup.linkType === "CAMPAIGN" && popup.campaignId) {
          const campaign = await getCampaign(popup.campaignId);
          if (!cancelled) setInitialLinkTargetTitle(campaign.title);
        } else if (popup.linkType === "NOTICE" && popup.noticeId) {
          const notice = await getNotice(popup.noticeId);
          if (!cancelled) setInitialLinkTargetTitle(notice.title);
        }
      } catch (caught) {
        if (cancelled) return;
        setLoadError(
          caught instanceof Error ? caught.message : t("domains.popup.errors.loadFailed"),
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, popupId, t]);

  async function handleSubmit(value: PopupFormValue) {
    const payload = {
      title: value.title,
      imageUrl: value.imageUrl,
      bodyText: value.bodyText,
      linkType: value.linkType,
      linkUrl: value.linkUrl,
      campaignId: value.campaignId,
      noticeId: value.noticeId,
      priority: value.priority,
      isActive: value.isActive,
      startAt: value.startAt,
      endAt: value.endAt,
    };
    if (mode === "create") {
      const result = await create(payload);
      if (result) navigate("/popups");
    } else if (popupId) {
      const result = await update(popupId, payload);
      if (result) navigate("/popups");
    }
  }

  if (loadError) {
    return (
      <div className={styles.edit}>
        <div className={styles.editTitle}>
          {mode === "create" ? t("pages.popups.createTitle") : t("pages.popups.editTitle")}
        </div>
        <div>{loadError}</div>
      </div>
    );
  }

  if (!initial) {
    return (
      <div className={styles.edit}>
        <div className={styles.editTitle}>{t("common.loading")}</div>
      </div>
    );
  }

  return (
    <div className={styles.edit}>
      <div className={styles.editTitle}>
        {mode === "create" ? t("pages.popups.createTitle") : t("pages.popups.editTitle")}
      </div>
      <PopupForm
        initial={initial}
        initialLinkTargetTitle={initialLinkTargetTitle}
        busy={pendingId !== null}
        error={error}
        submitLabel={
          mode === "create" ? t("pages.popups.submitPublish") : t("pages.popups.submitSave")
        }
        onSubmit={handleSubmit}
        onCancel={() => navigate("/popups")}
      />
    </div>
  );
}
