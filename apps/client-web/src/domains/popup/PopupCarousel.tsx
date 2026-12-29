import { useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { PopupResponse } from "@jsure/shared";
import { Button, Checkbox } from "@/components/ui";
import { t } from "@i18n";
import { useActivePopups } from "./hooks";
import { usePopupHide } from "./usePopupHide";
import styles from "./PopupCarousel.module.css";

const SWIPE_THRESHOLD_PX = 30;

function isInternalLink(url: string): boolean {
  return url.startsWith("/");
}

export function PopupCarousel() {
  const { data } = useActivePopups();
  const { shouldHide, hideForDay } = usePopupHide();
  const navigate = useNavigate();

  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hideChecked, setHideChecked] = useState(false);
  const touchStartX = useRef(0);

  const visible = useMemo<PopupResponse[]>(() => {
    if (!data?.items) return [];
    return data.items.filter((popup) => !shouldHide(popup.id) && !dismissedIds.has(popup.id));
  }, [data, shouldHide, dismissedIds]);

  const isVisible = visible.length > 0;

  /** 바텀시트가 떠 있는 동안 뒤 페이지가 같이 스크롤되지 않도록 잠근다. */
  useEffect(() => {
    if (!isVisible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isVisible]);

  /**
   * 스와이프 시점에 이미지가 이미 떠 있도록 전체 팝업 이미지를 미리 받아둔다.
   * 받아두지 않으면 넘길 때마다 새 이미지가 로드되는 동안 이전 프레임이 남아 보인다.
   */
  useEffect(() => {
    if (!data?.items) return;
    const images = data.items
      .map((item) => item.imageUrl)
      .filter((url): url is string => !!url)
      .map((url) => {
        const img = new Image();
        img.src = url;
        return img;
      });
    return () => {
      images.forEach((img) => {
        img.src = "";
      });
    };
  }, [data]);

  if (!isVisible) return null;

  const index = Math.min(currentIndex, visible.length - 1);
  const popup = visible[index];
  if (!popup) return null;
  const popupId = popup.id;
  const popupLinkUrl = popup.linkUrl;

  function goTo(nextIndex: number) {
    const total = visible.length;
    setCurrentIndex(((nextIndex % total) + total) % total);
    setHideChecked(false);
  }

  function dismissCurrent() {
    if (hideChecked) hideForDay(popupId);
    setDismissedIds((prev) => new Set(prev).add(popupId));
    setHideChecked(false);
  }

  function handleReadMore() {
    if (hideChecked) hideForDay(popupId);
    setDismissedIds((prev) => new Set(prev).add(popupId));
    if (popupLinkUrl) {
      if (isInternalLink(popupLinkUrl)) navigate(popupLinkUrl);
      else window.open(popupLinkUrl, "_blank", "noopener,noreferrer");
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartX.current = event.touches[0]?.clientX ?? 0;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (Math.abs(diff) < SWIPE_THRESHOLD_PX) return;
    if (diff > 0) goTo(index + 1);
    else goTo(index - 1);
  }

  return (
    <div className={styles.overlay}>
      <div
        className={styles.sheet}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className={styles.handle} />
        {popup.imageUrl && (
          <img
            key={popup.id}
            src={popup.imageUrl}
            alt={popup.title}
            className={styles.image}
            decoding="async"
          />
        )}
        <div className={styles.content}>
          <div className={styles.title}>{popup.title}</div>
          {popup.bodyText && <div className={styles.body}>{popup.bodyText}</div>}
        </div>
        <div className={styles.controls}>
          <Checkbox
            label={t("popup.hideToday")}
            checked={hideChecked}
            onChange={setHideChecked}
          />
          <div className={styles.buttons}>
            <Button variant="secondary" onClick={dismissCurrent}>
              {t("popup.close")}
            </Button>
            {popup.linkUrl && (
              <Button variant="primary" onClick={handleReadMore}>
                {t("popup.readMore")}
              </Button>
            )}
          </div>
        </div>
        {visible.length > 1 && (
          <div className={styles.dots}>
            {visible.map((item, dotIndex) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.dot} ${dotIndex === index ? styles.dotActive : ""}`}
                aria-label={`${dotIndex + 1}`}
                onClick={() => goTo(dotIndex)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
