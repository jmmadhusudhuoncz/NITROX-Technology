import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ExternalLink,
  Flame,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';
import {
  deactivateExpiredPromotionalCampaigns,
  syncReliableServerTime,
} from '../lib/campaignService';
import {
  computeCountdownParts,
  filterActivePublishedCampaigns,
  formatCampaignExpirationLabel,
  formatDiscountBadgeLabel,
  formatPromoMarqueeSegment,
  getPrimaryCountdownCampaign,
  resolveCampaignTargetUrls,
  resolveOfferPricingDisplay,
} from '../utils/promoCampaigns';
import {
  computeMarqueeDurationSec,
  computeMarqueeRepeatCount,
} from '../utils/marqueeHelper';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import type { PromotionalCampaign } from '../types/database';

interface PromoAnnouncementBarProps {
  onNavigate: (path: string) => void;
}

function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

interface PromoLiveCountdownProps {
  endDate: string;
  clockOffsetMs: number;
  isTabVisible: boolean;
  isInViewport: boolean;
  daysLabel: string;
  hoursLabel: string;
  minutesLabel: string;
  secondsLabel: string;
  expiredLabel: string;
}

const PromoLiveCountdown = memo(function PromoLiveCountdown({
  endDate,
  clockOffsetMs,
  isTabVisible,
  isInViewport,
  daysLabel,
  hoursLabel,
  minutesLabel,
  secondsLabel,
  expiredLabel,
}: PromoLiveCountdownProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
  }, [clockOffsetMs, endDate]);

  useEffect(() => {
    if (!isTabVisible || !isInViewport) return;
    setNowMs(Date.now() + clockOffsetMs);
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [clockOffsetMs, isTabVisible, isInViewport]);

  const countdown = computeCountdownParts(endDate, nowMs);

  const countdownUnits = [
    { key: 'days', value: padTwo(countdown.days), label: daysLabel },
    { key: 'hours', value: padTwo(countdown.hours), label: hoursLabel },
    { key: 'minutes', value: padTwo(countdown.minutes), label: minutesLabel },
    { key: 'seconds', value: padTwo(countdown.seconds), label: secondsLabel },
  ];

  return (
    <div
      data-testid="promo-live-countdown"
      aria-live="off"
      aria-label={
        countdown.isExpired
          ? 'Offer Expired'
          : `Offer ends in ${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes, and ${countdown.seconds} seconds`
      }
      className="flex items-center gap-1 sm:gap-1.5"
    >
      {countdown.isExpired ? (
        <span
          data-testid="promo-countdown-status-expired"
          className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-[#FF2020]/15 border border-[#FF2020] font-mono text-[11px] font-extrabold tracking-wider uppercase text-[#FF2020] whitespace-nowrap"
        >
          {expiredLabel}
        </span>
      ) : (
        countdownUnits.map((unit, idx) => (
          <React.Fragment key={unit.key}>
            {idx > 0 && (
              <span
                aria-hidden="true"
                className="text-[#164BFF] font-mono font-bold text-xs leading-none"
              >
                :
              </span>
            )}
            <div className="flex flex-col items-center justify-center rounded-lg bg-[#164BFF]/20 border border-[#164BFF]/80 px-1.5 sm:px-2 py-1 min-w-[38px] sm:min-w-[46px] leading-none">
              <span className="font-mono tabular-nums text-[12px] sm:text-[13px] font-extrabold text-[#FFD700]">
                {unit.value}
              </span>
              <span className="mt-0.5 font-mono text-[7px] sm:text-[7.5px] font-bold tracking-wider uppercase text-[#FFFFFF]/85">
                {unit.label}
              </span>
            </div>
          </React.Fragment>
        ))
      )}
    </div>
  );
});

const DealRemainingClock = memo(function DealRemainingClock({
  endDate,
  clockOffsetMs,
}: {
  endDate: string;
  clockOffsetMs: number;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [clockOffsetMs, endDate]);

  const offerCountdown = computeCountdownParts(endDate, nowMs);

  return (
    <span className="font-mono tabular-nums text-[#FFD700] font-bold">
      {padTwo(offerCountdown.days)}d {padTwo(offerCountdown.hours)}h{' '}
      {padTwo(offerCountdown.minutes)}m {padTwo(offerCountdown.seconds)}s left
    </span>
  );
});

/**
 * Sticky Promotional Announcement & Live Event Countdown Bar.
 *
 * Strictly scoped 5-colour promotional palette:
 * - Jet Black:   #050505 (Main background & dark button text)
 * - Royal Blue:  #164BFF (Borders, countdown unit containers, separators & hover highlights)
 * - Fire Red:    #FF2020 (FLASH SALE & urgent/EXPIRED badges)
 * - Gold Yellow: #FFD700 (Discount percentages, countdown digits, discounted price & CTA background)
 * - Pure White:  #FFFFFF (Announcement text, headings & countdown labels)
 */
export function PromoAnnouncementBar({ onNavigate }: PromoAnnouncementBarProps) {
  const {
    promotionalCampaigns,
    serverClockOffsetMs,
    services,
    projects,
    settings,
    refreshBundle,
  } = useSite();
  const { t } = useLanguage();

  const [stickyTopPx, setStickyTopPx] = useState<number>(76);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(serverClockOffsetMs);
  const [evaluationNowMs, setEvaluationNowMs] = useState<number>(
    () => Date.now() + serverClockOffsetMs
  );
  const [dealsOpen, setDealsOpen] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const isTabVisible = useDocumentVisibility();
  const [isInViewport, setIsInViewport] = useState(true);
  const [recentlyExpiredCampaign, setRecentlyExpiredCampaign] =
    useState<PromotionalCampaign | null>(null);
  const [brokenBanners, setBrokenBanners] = useState<Record<string, boolean>>({});

  const barContainerRef = useRef<HTMLDivElement | null>(null);
  const deactivatedIdsRef = useRef<Set<string>>(new Set());
  const prevActiveCampaignsRef = useRef<PromotionalCampaign[]>([]);

  // Keep server clock offset synced with bundle and authoritative server time
  useEffect(() => {
    setClockOffsetMs(serverClockOffsetMs);
    setEvaluationNowMs(Date.now() + serverClockOffsetMs);
  }, [serverClockOffsetMs]);

  useEffect(() => {
    let active = true;
    void syncReliableServerTime().then((res) => {
      if (active) {
        setClockOffsetMs(res.offsetMs);
        setEvaluationNowMs(Date.now() + res.offsetMs);
      }
    });
    return () => {
      active = false;
    };
  }, [promotionalCampaigns.length]);

  // Pause marquee + timer automatically when bar leaves viewport
  useEffect(() => {
    const el = barContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setIsInViewport(entries[0].isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [promotionalCampaigns.length]);

  // Measure exact Navigation header height so sticky bar remains attached right below Navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const headerEl = document.querySelector<HTMLElement>(
      '[data-testid="floating-glass-header"]'
    );
    if (!headerEl) return;

    const syncTop = () => {
      const rect = headerEl.getBoundingClientRect();
      if (rect.height > 0) {
        setStickyTopPx(Math.ceil(rect.height) + 4);
      }
    };
    syncTop();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncTop);
      observer.observe(headerEl);
    }
    window.addEventListener('resize', syncTop, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncTop);
    };
  }, []);

  const activeCampaigns = useMemo(
    () => filterActivePublishedCampaigns(promotionalCampaigns, evaluationNowMs),
    [promotionalCampaigns, evaluationNowMs]
  );

  const primaryCampaign = useMemo(
    () => getPrimaryCountdownCampaign(activeCampaigns, evaluationNowMs),
    [activeCampaigns, evaluationNowMs]
  );

  // Schedule expiration check only at the next active campaign end boundary (zero 1Hz root re-renders!)
  useEffect(() => {
    if (activeCampaigns.length === 0) return;
    const currentNow = Date.now() + clockOffsetMs;
    let earliestRemaining = Number.POSITIVE_INFINITY;
    for (const c of activeCampaigns) {
      const endMs = Date.parse(c.end_date);
      if (Number.isFinite(endMs)) {
        earliestRemaining = Math.min(earliestRemaining, endMs - currentNow);
      }
    }
    if (!Number.isFinite(earliestRemaining)) return;

    const delayMs = Math.min(60_000, Math.max(250, earliestRemaining + 120));
    const timer = window.setTimeout(() => {
      setEvaluationNowMs(Date.now() + clockOffsetMs);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [activeCampaigns, clockOffsetMs, evaluationNowMs]);

  // Detect live expiration transition: stop countdown, display EXPIRED, auto-deactivate in Supabase
  useEffect(() => {
    const prevActive = prevActiveCampaignsRef.current;
    const activeIdSet = new Set(activeCampaigns.map((c) => c.id));
    const newlyExpired = prevActive.filter(
      (c) => !activeIdSet.has(c.id) && Date.parse(c.end_date) <= evaluationNowMs
    );

    if (newlyExpired.length > 0) {
      const unnotified = newlyExpired.filter(
        (c) => !deactivatedIdsRef.current.has(c.id)
      );
      if (unnotified.length > 0) {
        unnotified.forEach((c) => deactivatedIdsRef.current.add(c.id));
        if (activeCampaigns.length === 0) {
          setRecentlyExpiredCampaign(unnotified[0]);
          setDealsOpen(false);
        }
        void deactivateExpiredPromotionalCampaigns().then(() => {
          void refreshBundle({ silent: true });
        });
      }
    }

    if (activeCampaigns.length > 0 && recentlyExpiredCampaign) {
      setRecentlyExpiredCampaign(null);
    }

    prevActiveCampaignsRef.current = activeCampaigns;
  }, [activeCampaigns, evaluationNowMs, recentlyExpiredCampaign, refreshBundle]);

  // Close Discount Panel on outside click or Escape key
  useEffect(() => {
    if (!dealsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        barContainerRef.current &&
        !barContainerRef.current.contains(e.target as Node)
      ) {
        setDealsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDealsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dealsOpen]);

  const marqueeItems = useMemo(
    () =>
      activeCampaigns.map((campaign) => ({
        id: campaign.id,
        ...formatPromoMarqueeSegment(campaign),
      })),
    [activeCampaigns]
  );

  const { repeatedMarqueeItems, marqueeDurationSec } = useMemo(() => {
    if (marqueeItems.length === 0) {
      return { repeatedMarqueeItems: [], marqueeDurationSec: 28 };
    }
    const chars = marqueeItems.reduce(
      (acc, item) =>
        acc +
        item.badgeLabel.length +
        item.discountLabel.length +
        item.announcementCopy.length,
      0
    );
    const repeatCount = computeMarqueeRepeatCount({
      itemCount: marqueeItems.length,
      estimatedTextChars: chars,
    });
    const list: Array<(typeof marqueeItems)[number] & { repKey: string }> = [];
    for (let r = 0; r < repeatCount; r++) {
      for (const item of marqueeItems) {
        list.push({ ...item, repKey: `${r}-${item.id}` });
      }
    }
    const halfPx = repeatCount * (marqueeItems.length * 140 + Math.max(20, chars) * 7.5);
    return {
      repeatedMarqueeItems: list,
      marqueeDurationSec: computeMarqueeDurationSec(halfPx),
    };
  }, [marqueeItems]);

  // Strict integrity rule: never render hardcoded promotional offers or fake countdowns
  if (activeCampaigns.length === 0 && !recentlyExpiredCampaign) {
    return null;
  }

  const isExpiredState = activeCampaigns.length === 0 && Boolean(recentlyExpiredCampaign);
  const animationsDisabled =
    prefersReducedMotion || settings.theme_settings?.enable_animations === false;
  const marqueeMotionPaused = !isTabVisible || !isInViewport;

  const handleDealNavigate = (href: string) => {
    setDealsOpen(false);
    onNavigate(href);
  };

  return (
    <div
      ref={barContainerRef}
      data-testid="promo-announcement-bar"
      style={{ top: `${stickyTopPx}px`, overflowAnchor: 'none' }}
      className={`sticky z-40 mt-2 pb-1 px-3 sm:px-6 lg:px-8 ${
        marqueeMotionPaused ? 'nitrox-promo-motion-paused' : ''
      }`}
      role="region"
      aria-label="Promotional Offers and Live Event Countdown"
    >
      <div className="max-w-7xl mx-auto relative">
        {/* Main Jet Black (#050505) Promotional Bar with Subtle Royal Blue (#164BFF) Border & Refined Shadow */}
        <div className="relative rounded-2xl lg:rounded-full bg-[#050505] border border-[#164BFF]/70 shadow-[0_12px_28px_-10px_rgba(5,5,5,0.92),0_4px_18px_-8px_rgba(22,75,255,0.35)] px-2.5 sm:px-4 py-2">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-4 min-w-0">
            {/* 1. Continuous Left-to-Right Animated Announcement (Isolated from 1s countdown re-renders) */}
            <div className="flex items-center gap-2 min-w-0 w-full lg:flex-1 overflow-hidden">
              {isExpiredState ? (
                <div
                  data-testid="promo-expired-notice"
                  className="flex items-center gap-2 min-w-0 text-xs sm:text-[13px] text-[#FFFFFF] truncate"
                >
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF2020] text-[#FFFFFF] font-mono text-[10px] font-extrabold tracking-wider uppercase shrink-0">
                    EXPIRED
                  </span>
                  <span aria-hidden="true" className="text-[#164BFF] font-bold">
                    —
                  </span>
                  <span className="truncate text-[#FFFFFF]/90">
                    {recentlyExpiredCampaign?.title} has ended and been automatically deactivated.
                  </span>
                </div>
              ) : animationsDisabled ? (
                <div className="min-w-0 flex-1 truncate text-xs sm:text-[13px] text-[#FFFFFF]">
                  {marqueeItems.map((item, idx) => (
                    <span key={item.id} className="inline-flex items-center gap-1.5">
                      {idx > 0 && (
                        <span aria-hidden="true" className="mx-2 text-[#164BFF] font-bold">
                          |
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FF2020] text-[#FFFFFF] font-mono text-[10px] font-extrabold tracking-wider uppercase">
                        <Flame className="w-3 h-3 shrink-0" />
                        <span>{item.badgeLabel}</span>
                      </span>
                      <span aria-hidden="true" className="text-[#164BFF] font-bold">
                        —
                      </span>
                      <span className="font-display font-extrabold text-[#FFD700]">
                        {item.discountLabel}
                      </span>
                      <span aria-hidden="true" className="text-[#164BFF] font-bold">
                        —
                      </span>
                      <span className="font-medium text-[#FFFFFF]">{item.announcementCopy}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <div
                  data-testid="promo-marquee-viewport"
                  className="nitrox-promo-marquee-viewport nitrox-promo-marquee-mask min-w-0 flex-1 overflow-hidden"
                  tabIndex={0}
                  aria-label="Active promotional announcements"
                >
                  <div
                    className="nitrox-promo-marquee-track items-center"
                    style={{ animationDuration: `${marqueeDurationSec}s` }}
                  >
                    {[0, 1].map((dupIndex) => (
                      <div
                        key={dupIndex}
                        aria-hidden={dupIndex === 1 ? 'true' : undefined}
                        className="flex items-center shrink-0 pr-8 sm:pr-12 gap-6 sm:gap-10"
                      >
                        {repeatedMarqueeItems.map((item) => (
                          <div
                            key={`${dupIndex}-${item.repKey}`}
                            className="flex items-center gap-2 whitespace-nowrap text-[11.5px] sm:text-[13px] leading-none"
                          >
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF2020] text-[#FFFFFF] font-mono text-[10px] font-extrabold tracking-wider uppercase">
                              <Flame className="w-3 h-3 shrink-0" />
                              <span>{item.badgeLabel}</span>
                            </span>
                            <span aria-hidden="true" className="text-[#164BFF] font-bold">
                              —
                            </span>
                            <span className="font-display font-extrabold tracking-tight text-[#FFD700]">
                              {item.discountLabel}
                            </span>
                            <span aria-hidden="true" className="text-[#164BFF] font-bold">
                              —
                            </span>
                            <span className="font-medium text-[#FFFFFF]">
                              {item.announcementCopy}
                            </span>
                            <span
                              aria-hidden="true"
                              className="ml-4 sm:ml-6 text-[#164BFF] font-bold"
                            >
                              •
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Live Server-Synced Countdown + 3. Prominent VIEW ALL DEALS CTA */}
            <div className="flex items-center justify-between lg:justify-end gap-2 sm:gap-3 shrink-0">
              {primaryCampaign ? (
                <PromoLiveCountdown
                  endDate={primaryCampaign.end_date}
                  clockOffsetMs={clockOffsetMs}
                  isTabVisible={isTabVisible}
                  isInViewport={isInViewport}
                  daysLabel={t('promo.days')}
                  hoursLabel={t('promo.hours')}
                  minutesLabel={t('promo.minutes')}
                  secondsLabel={t('promo.seconds')}
                  expiredLabel={t('promo.expired')}
                />
              ) : (
                <div
                  data-testid="promo-live-countdown"
                  aria-live="off"
                  aria-label="Offer Expired"
                  className="flex items-center gap-1 sm:gap-1.5"
                >
                  <span
                    data-testid="promo-countdown-status-expired"
                    className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-[#FF2020]/15 border border-[#FF2020] font-mono text-[11px] font-extrabold tracking-wider uppercase text-[#FF2020] whitespace-nowrap"
                  >
                    {t('promo.expired')}
                  </span>
                </div>
              )}

              {!isExpiredState ? (
                <button
                  type="button"
                  data-testid="promo-view-deals-btn"
                  aria-expanded={dealsOpen}
                  aria-controls="nitrox-view-deals-popover"
                  onClick={() => setDealsOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 min-h-[34px] sm:min-h-[36px] rounded-full bg-[#FFD700] text-[#050505] border border-[#FFD700] hover:border-[#164BFF] hover:ring-2 hover:ring-[#164BFF]/60 text-[10.5px] sm:text-xs font-extrabold tracking-wide uppercase transition-[border-color,box-shadow,transform] duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]"
                >
                  <span>{dealsOpen ? t('promo.closeDeals') : t('promo.viewDeals')}</span>
                  <ArrowRight
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      dealsOpen ? 'rotate-90' : ''
                    }`}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Dismiss expired promotion notice"
                  onClick={() => setRecentlyExpiredCampaign(null)}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#164BFF]/20 hover:bg-[#164BFF]/40 border border-[#164BFF]/60 text-[#FFFFFF] transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 4. Premium Responsive Discount Panel (Strict 5-Colour Hierarchy) */}
        {dealsOpen && !isExpiredState && (
          <div
            id="nitrox-view-deals-popover"
            data-testid="promo-deals-popover"
            role="dialog"
            aria-label="Active NITROX Promotional Deals"
            className="absolute right-0 mt-2 w-full sm:w-[660px] lg:w-[760px] max-h-[76vh] overflow-y-auto rounded-2xl bg-[#050505] border border-[#164BFF] shadow-[0_24px_56px_rgba(5,5,5,0.95),0_8px_28px_-10px_rgba(22,75,255,0.45)] p-4 sm:p-5 text-[#FFFFFF]"
          >
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#164BFF]/40">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FF2020] text-[#FFFFFF] font-mono text-[10px] font-extrabold tracking-wider uppercase whitespace-nowrap shrink-0">
                    <Flame className="w-3 h-3" />
                    <span>{t('promo.flashSale')}</span>
                  </span>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#FFFFFF] tracking-tight">
                    {t('promo.activeDeals')}
                  </h2>
                </div>
                <p className="text-xs text-[#FFFFFF]/70 mt-1">
                  {activeCampaigns.length}{' '}
                  {activeCampaigns.length === 1 ? 'active offer' : 'active offers'} ·
                  Every discount is validated server-side against Supabase before checkout.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDealsOpen(false)}
                aria-label="Close deals panel"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#164BFF]/15 hover:bg-[#164BFF]/35 border border-[#164BFF]/60 text-[#FFFFFF] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {activeCampaigns.map((campaign) => {
                const targets = resolveCampaignTargetUrls(campaign, services, projects);
                const pricing = resolveOfferPricingDisplay(
                  campaign,
                  targets.matchedServices,
                  evaluationNowMs
                );
                const safeBanner =
                  campaign.banner_image_url && !brokenBanners[campaign.id]
                    ? sanitizeImageSrc(campaign.banner_image_url)
                    : null;

                return (
                  <article
                    key={campaign.id}
                    data-testid={`promo-deal-card-${campaign.id}`}
                    className="rounded-xl bg-[#050505] border border-[#164BFF]/45 hover:border-[#164BFF] transition-colors p-3.5 sm:p-4"
                  >
                    <div className="flex flex-col sm:flex-row gap-3.5">
                      {/* Optional Uploaded Promotional Banner Thumbnail */}
                      {safeBanner && (
                        <div className="sm:w-36 h-24 sm:h-auto rounded-lg overflow-hidden bg-[#050505] border border-[#164BFF]/40 shrink-0">
                          <img
                            src={safeBanner}
                            alt={campaign.title}
                            width={240}
                            height={160}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenBanners((prev) => ({ ...prev, [campaign.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-2.5">
                        {/* Header Row: Campaign Title + Urgent Discount Badge */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FF2020] text-[#FFFFFF] font-mono text-[9.5px] font-extrabold tracking-wider uppercase shrink-0">
                              URGENT OFFER
                            </span>
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#FFFFFF] leading-snug">
                              {campaign.title}
                            </h3>
                          </div>
                          <span className="font-display text-sm sm:text-base font-extrabold text-[#FFD700] whitespace-nowrap">
                            {formatDiscountBadgeLabel(campaign)}
                          </span>
                        </div>

                        {/* Service or Project Name Row */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#FFFFFF]/80">
                          <span className="font-semibold text-[#FFFFFF]">
                            Service / Project:
                          </span>
                          {targets.matchedServices.length === 0 &&
                          targets.matchedProjects.length === 0 ? (
                            <span className="text-[#FFFFFF]/85">{targets.scopeSummary}</span>
                          ) : (
                            <>
                              {targets.matchedServices.map((srv, idx) => (
                                <React.Fragment key={srv.id}>
                                  {idx > 0 && (
                                    <span aria-hidden="true" className="text-[#164BFF] font-bold">
                                      ·
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDealNavigate(`/services/${srv.slug}`)
                                    }
                                    className="text-[#FFD700] hover:underline font-semibold cursor-pointer"
                                  >
                                    {srv.name}
                                  </button>
                                </React.Fragment>
                              ))}
                              {targets.matchedProjects.map((proj, idx) => (
                                <React.Fragment key={proj.id}>
                                  {(idx > 0 || targets.matchedServices.length > 0) && (
                                    <span aria-hidden="true" className="text-[#164BFF] font-bold">
                                      ·
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDealNavigate(`/projects/${proj.slug}`)
                                    }
                                    className="text-[#FFFFFF] hover:text-[#FFD700] hover:underline font-semibold cursor-pointer"
                                  >
                                    {proj.name}
                                  </button>
                                </React.Fragment>
                              ))}
                            </>
                          )}
                        </div>

                        {/* Original Price vs Discounted Price Strip */}
                        <div
                          data-testid={`promo-deal-pricing-${campaign.id}`}
                          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg bg-[#164BFF]/12 border border-[#164BFF]/40 px-3 py-2"
                        >
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="text-[11px] uppercase tracking-wider font-mono text-[#FFFFFF]/65">
                              Original:{' '}
                              <span
                                className={
                                  pricing.hasNumericPrice
                                    ? 'line-through text-[#FFFFFF]/70 font-semibold'
                                    : 'text-[#FFFFFF]/85 font-semibold'
                                }
                              >
                                {pricing.originalPriceLabel}
                              </span>
                            </span>
                            <span aria-hidden="true" className="text-[#164BFF] font-bold">
                              →
                            </span>
                            <span className="text-[11px] uppercase tracking-wider font-mono text-[#FFFFFF]/75">
                              Discounted:{' '}
                              <span className="text-sm font-mono font-extrabold text-[#FFD700]">
                                {pricing.discountedPriceLabel}
                              </span>
                            </span>
                          </div>
                          <span className="text-[11px] font-mono font-semibold text-[#FFFFFF]/80">
                            {pricing.savingsNote}
                          </span>
                        </div>

                        {/* Offer Expiration & Live Remaining Time */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#FFFFFF]/75">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3.5 h-3.5 text-[#164BFF]" />
                            <span>
                              Expires {formatCampaignExpirationLabel(campaign.end_date)}
                            </span>
                          </span>
                          <span aria-hidden="true" className="text-[#164BFF] font-bold">
                            ·
                          </span>
                          <DealRemainingClock
                            endDate={campaign.end_date}
                            clockOffsetMs={clockOffsetMs}
                          />
                        </div>

                        {/* Deal Action Buttons: View Details & Order Now */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleDealNavigate(targets.detailsHref)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#164BFF]/15 hover:bg-[#164BFF]/35 border border-[#164BFF] text-[#FFFFFF] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <span>{t('promo.viewTarget')}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDealNavigate(targets.orderHref)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFD700] text-[#050505] border border-[#FFD700] hover:border-[#164BFF] hover:ring-2 hover:ring-[#164BFF]/55 text-xs font-extrabold transition-[border-color,box-shadow,transform] whitespace-nowrap cursor-pointer"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>{t('promo.claimOffer')}</span>
                            <ArrowRight className="w-3.5 h-3.5 nitrox-rtl-flip" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
