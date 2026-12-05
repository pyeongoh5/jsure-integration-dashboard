import { useLayoutEffect, useRef } from "react";
import {
  SUB_TYPE_LABEL,
  type InfluencerCampaignCard,
  type CampaignSubType,
  type CampaignRecruit,
} from "@jsure/shared";
import { t } from "@i18n";
import { rewardRangeJpy, campaignRecruitClosure } from "../utils";
import styles from "./CampaignCard.module.css";

function categoryLabel(category: InfluencerCampaignCard["category"]): string {
  switch (category) {
    case "FAKE_PURCHASE":
      return t("campaign.category.fakePurchase");
    case "SIMPLE_REVIEW":
      return t("campaign.category.simpleReview");
    default:
      return t("campaign.category.sns");
  }
}

function snsChipClass(subType: CampaignSubType) {
  switch (subType) {
    case "INSTAGRAM":
      return styles.snsChipInstagram;
    case "TIKTOK":
      return styles.snsChipTiktok;
    case "X":
      return styles.snsChipX;
    case "YOUTUBE":
      return styles.snsChipYoutube;
    default:
      return undefined;
  }
}

const SNS_ICON: Record<CampaignSubType, string> = {
  INSTAGRAM: "fa-brands fa-instagram",
  TIKTOK: "fa-brands fa-tiktok",
  YOUTUBE: "fa-brands fa-youtube",
  X: "fa-brands fa-x-twitter",
  QOO10: "fa-solid fa-bag-shopping",
  LIPS: "fa-solid fa-heart",
  ATCOSME: "fa-solid fa-star",
  SURVEY: "fa-solid fa-clipboard-list",
};

const SNS_FOLLOWER_LABEL: Record<CampaignSubType, string> = {
  INSTAGRAM: t("campaign.card.followerLabel"),
  TIKTOK: t("campaign.card.followerLabel"),
  X: t("campaign.card.followerLabel"),
  YOUTUBE: t("campaign.card.subscriberLabel"),
  QOO10: t("campaign.card.followerLabel"),
  LIPS: t("campaign.card.followerLabel"),
  ATCOSME: t("campaign.card.followerLabel"),
  SURVEY: t("campaign.card.followerLabel"),
};

const INSTAGRAM_POST_TYPE_LABEL: Record<"FEED" | "REELS", string> = {
  FEED: t("campaign.card.instagramFeed"),
  REELS: t("campaign.card.instagramReels"),
};

const DAY_MS = 24 * 60 * 60 * 1000;

interface Props {
  card: InfluencerCampaignCard;
  onSelect: () => void;
}

function formatYen(v: number): string {
  return `¥${v.toLocaleString("ja-JP")}${t("campaign.card.yenSuffix")}`;
}

// 개별보수(PER_SUBTYPE)면 최소〜최대 범위로 표기.
function formatReward(card: InfluencerCampaignCard): string {
  const { min, max } = rewardRangeJpy(card);
  return min === max ? formatYen(min) : `${formatYen(min)}〜${formatYen(max)}`;
}

function stripHtml(html: string): string {
  // 카드 미리보기용 — 태그 제거 + 연속 공백 정리
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatDateRange(startIso: string, endIso: string): string {
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };
  return `${fmt(startIso)} — ${fmt(endIso)}`;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function daysUntil(endIso: string, now: Date): number {
  const end = new Date(endIso);
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY_MS));
}

const MARQUEE_SPEED_PX_PER_SEC = 15;
const MARQUEE_PAUSE_MS = 1500;

function condText(r: CampaignRecruit): string {
  // 앙케이트는 채널이 아니라 캠페인 종류 — 팔로워 조건 문구가 없다.
  if (r.subType === "SURVEY") {
    return t("campaign.category.survey"); // new
  }
  if (r.subType === "QOO10") {
    return SUB_TYPE_LABEL[r.subType];
  }
  if (r.subType === "LIPS" || r.subType === "ATCOSME") {
    return SUB_TYPE_LABEL[r.subType];
  }
  const base =
    r.minFollowers > 0
      ? `${SNS_FOLLOWER_LABEL[r.subType]} ${r.minFollowers.toLocaleString("ja-JP")}${t("campaign.card.followerMinSuffix")}`
      : `${SNS_FOLLOWER_LABEL[r.subType]} ${t("campaign.card.noLimit")}`;
  if (r.subType === "INSTAGRAM" && r.subTypeOptions.length > 0) {
    const types = r.subTypeOptions
      .filter(
        (option): option is "FEED" | "REELS" =>
          option === "FEED" || option === "REELS",
      )
      .map((postType) => INSTAGRAM_POST_TYPE_LABEL[postType])
      .join("・");
    if (types.length > 0) return `${base} ・ ${types}`;
  }
  return base;
}

function SnsChipList({ recruits }: { recruits: CampaignRecruit[] }) {
  const wrapRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const trackRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useLayoutEffect(() => {
    const wraps = wrapRefs.current;
    const tracks = trackRefs.current;
    const anims: Animation[] = [];

    const apply = () => {
      anims.forEach((a) => a.cancel());
      anims.length = 0;

      const deltas = wraps.map((wrap, i) => {
        const track = tracks[i];
        if (!wrap || !track) return 0;
        track.style.transform = "";
        return Math.max(0, track.scrollWidth - wrap.clientWidth);
      });
      const maxDelta = Math.max(0, ...deltas);
      if (maxDelta <= 1) return;

      const maxScrollMs = (maxDelta / MARQUEE_SPEED_PX_PER_SEC) * 1000;
      const total = maxScrollMs + MARQUEE_PAUSE_MS;
      const startTime = document.timeline.currentTime as number | null;

      deltas.forEach((delta, i) => {
        const track = tracks[i];
        if (!track || delta <= 1) return;
        const scrollMs = (delta / MARQUEE_SPEED_PX_PER_SEC) * 1000;
        const anim = track.animate(
          [
            { transform: "translateX(0)", offset: 0 },
            { transform: `translateX(${-delta}px)`, offset: scrollMs / total },
            { transform: `translateX(${-delta}px)`, offset: 1 },
          ],
          { duration: total, iterations: Infinity, easing: "linear" },
        );
        if (startTime !== null) anim.startTime = startTime;
        anims.push(anim);
      });
    };

    apply();
    const ro = new ResizeObserver(apply);
    wraps.forEach((w) => w && ro.observe(w));
    return () => {
      ro.disconnect();
      anims.forEach((a) => a.cancel());
    };
  }, [recruits]);

  wrapRefs.current.length = recruits.length;
  trackRefs.current.length = recruits.length;

  return (
    <div className={styles.sns}>
      {recruits.map((r, i) => (
        <span
          key={r.subType}
          className={`${styles.snsChip} ${snsChipClass(r.subType) ?? ""}`}
        >
          <i className={SNS_ICON[r.subType]} aria-hidden="true" />
          <span
            ref={(el) => {
              wrapRefs.current[i] = el;
            }}
            className={styles.snsCond}
          >
            <span
              ref={(el) => {
                trackRefs.current[i] = el;
              }}
              className={styles.snsCondTrack}
            >
              {condText(r)}
            </span>
          </span>
        </span>
      ))}
    </div>
  );
}

export function CampaignCard({ card, onSelect }: Props) {
  const dday = daysUntil(card.recruitEndAt, new Date());
  // 정원 마감(모집 완료). 상세 열람은 허용하되 뱃지·라벨로 표시. (ended 는 util 상 우선하므로 제외됨)
  const full = campaignRecruitClosure(card).reason === "full";
  // 예정(미시작) 캠페인만 진입 차단. 모집 종료·완료는 상세 열람 가능.
  const disabled = card.isUpcoming;
  return (
    <button
      type="button"
      className={`${styles.card}${card.isEnded ? ` ${styles.ended}` : ""}${
        card.isUpcoming ? ` ${styles.upcoming}` : ""
      }`}
      onClick={onSelect}
      disabled={disabled}
      aria-disabled={disabled}
    >
      <div
        className={styles.thumb}
        style={card.thumbnailUrl ? { backgroundImage: `url(${card.thumbnailUrl})` } : undefined}
      >
        {card.isNew && <div className={styles.new}>NEW</div>}
        {card.isEnded && <div className={styles.endedBadge}>{t("campaign.card.ended")}</div>}
        {full && <div className={styles.endedBadge}>{t("campaign.card.full")}</div>}
        {!card.isEnded && card.isUpcoming && (
          <div className={styles.upcomingBadge}>{t("campaign.card.upcoming")}</div>
        )}
      </div>

      <div className={styles.body}>
        <div className={styles.badgeRow}>
          <span
            className={styles.categoryBadge}
            data-category={card.category}
          >
            {categoryLabel(card.category)}
          </span>
          {card.isRestricted && (
            <span className={styles.restrictedBadge}>
              {t("campaign.card.restricted")}
            </span>
          )}
        </div>
        <h3 className={styles.title}>{card.title}</h3>
        <p className={styles.desc}>{stripHtml(card.productSummary)}</p>

        {card.recruits.length > 0 && <SnsChipList recruits={card.recruits} />}

        <div className={styles.meta}>
          <div className={styles.metaRow}>
            <i className="fa-regular fa-calendar" />
            <span>{formatDateRange(card.recruitStartAt, card.recruitEndAt)}</span>
          </div>
          <div className={styles.metaRow}>
            <i className="fa-solid fa-coins" />
            <span>{formatReward(card)}</span>
          </div>
        </div>

        <div className={styles.affix}>
          {/* 인기 척도 노출 방지: 응모 인원·달성률·진행 바 대신 총 모집정원만 표기 */}
          <div className={styles.progress}>
            {card.recruitCount > 0 && (
              <div className={styles.progressText}>
                {t("campaign.card.capacityLabel")} {card.recruitCount}
                {t("campaign.card.peopleSuffix")}
              </div>
            )}
          </div>
          {card.isEnded ? (
            <span className={`${styles.dday} ${styles.ddayEnded}`}>{t("campaign.card.ended")}</span>
          ) : card.isUpcoming ? (
            <span className={`${styles.dday} ${styles.ddayUpcoming}`}>
              {t("campaign.card.upcomingStart")} {formatShortDate(card.recruitStartAt)}
            </span>
          ) : full ? (
            <span className={`${styles.dday} ${styles.ddayEnded}`}>{t("campaign.card.full")}</span>
          ) : (
            <span className={`${styles.dday} ${dday <= 7 ? styles.ddayUrgent : ""}`}>
              D-{dday}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
