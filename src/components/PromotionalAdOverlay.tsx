import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, ExternalLink, X } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  recordPromotionalAdClick,
  recordPromotionalAdImpression,
} from '../lib/adsService';
import {
  getPopupContainerLayoutSpec,
  selectActiveAdsForPlacement,
  sanitizeAdDestinationUrl,
  type AdDismissalRecord,
  type AdPlacement,
  type PromotionalAd,
} from '../utils/adsManager';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { useSkeletonShimmerProfile } from '../hooks/useDelayedSkeleton';

const SESSION_SEEN_KEY = 'nitrox_ads_session_seen_v1';
const LAST_SEEN_24H_KEY = 'nitrox_ads_24h_seen_v1';

function readDismissalState(): AdDismissalRecord {
  const sessionSeenIds = new Set<string>();
  let lastSeen24hMap: Record<string, number> = {};

  if (typeof window === 'undefined') {
    return { sessionSeenIds, lastSeen24hMap };
  }

  try {
    const rawSess = window.sessionStorage.getItem(SESSION_SEEN_KEY);
    if (rawSess) {
      const parsed = JSON.parse(rawSess);
      if (Array.isArray(parsed)) {
        for (const id of parsed) sessionSeenIds.add(String(id));
      }
    }
  } catch {
    // Ignore restricted storage
  }

  try {
    const raw24h = window.localStorage.getItem(LAST_SEEN_24H_KEY);
    if (raw24h) {
      const parsed = JSON.parse(raw24h);
      if (parsed && typeof parsed === 'object') {
        lastSeen24hMap = parsed as Record<string, number>;
      }
    }
  } catch {
    // Ignore restricted storage
  }

  return { sessionSeenIds, lastSeen24hMap };
}

function persistAdDismissal(adId: string): void {
  if (typeof window === 'undefined' || !adId) return;
  try {
    const rawSess = window.sessionStorage.getItem(SESSION_SEEN_KEY);
    const list: string[] = rawSess ? JSON.parse(rawSess) : [];
    if (!list.includes(adId)) {
      list.push(adId);
      window.sessionStorage.setItem(SESSION_SEEN_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore
  }

  try {
    const raw24h = window.localStorage.getItem(LAST_SEEN_24H_KEY);
    const map: Record<string, number> = raw24h ? JSON.parse(raw24h) : {};
    map[adId] = Date.now();
    window.localStorage.setItem(LAST_SEEN_24H_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

function useResponsiveAdEnvironment() {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });

    let mq: MediaQueryList | null = null;
    const onMotionChange = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);

    if (typeof window.matchMedia === 'function') {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(mq.matches);
      mq.addEventListener?.('change', onMotionChange);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      mq?.removeEventListener?.('change', onMotionChange);
    };
  }, []);

  return { viewportWidth, prefersReducedMotion };
}

interface PromotionalAdPopupProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

/**
 * Non-blocking adaptive promotional popup overlay:
 * - Delayed after initial page load so first paint stays uninterrupted
 * - Strictly excludes /admin and /studio
 * - Mobile 91vw (max 420px), Desktop 440-520px, max-height 88svh
 * - Adapts seamlessly to 4:5, 9:16, 1:1, 16:9, or auto-detected image ratios via object-fit: contain
 * - 44x44px X close button + session/24h dismissal persistence + prefers-reduced-motion support
 */
export function PromotionalAdPopup({
  currentPath,
  onNavigate,
}: PromotionalAdPopupProps) {
  const { promotionalAds } = useSite();
  const { viewportWidth, prefersReducedMotion } = useResponsiveAdEnvironment();
  const { shimmerClass } = useSkeletonShimmerProfile();
  const [readyToShow, setReadyToShow] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [measuredDims, setMeasuredDims] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [loadedPosterKeys, setLoadedPosterKeys] = useState<Record<string, boolean>>({});
  const [failedPosterKeys, setFailedPosterKeys] = useState<Record<string, boolean>>({});
  const impressedIdsRef = useRef<Set<string>>(new Set());

  const isAdminRoute =
    currentPath === '/admin' ||
    currentPath.startsWith('/admin/') ||
    currentPath === '/studio' ||
    currentPath.startsWith('/studio/');

  useEffect(() => {
    if (isAdminRoute) {
      setReadyToShow(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setReadyToShow(true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [isAdminRoute]);

  const activePopupAd = useMemo<PromotionalAd | null>(() => {
    if (isAdminRoute || !readyToShow || promotionalAds.length === 0) return null;
    const stored = readDismissalState();
    for (const id of dismissedIds) {
      stored.sessionSeenIds.add(id);
    }

    const candidates = selectActiveAdsForPlacement({
      ads: promotionalAds,
      placement: 'first_visit_popup',
      pathname: currentPath,
      viewportWidth,
      dismissal: stored,
    });
    return candidates[0] || null;
  }, [promotionalAds, currentPath, isAdminRoute, readyToShow, dismissedIds, viewportWidth]);

  useEffect(() => {
    if (!activePopupAd) return;
    if (!impressedIdsRef.current.has(activePopupAd.id)) {
      impressedIdsRef.current.add(activePopupAd.id);
      void recordPromotionalAdImpression(activePopupAd.id);
    }
  }, [activePopupAd]);

  const handleClose = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (!activePopupAd) return;
      persistAdDismissal(activePopupAd.id);
      setDismissedIds((prev) =>
        prev.includes(activePopupAd.id) ? prev : [...prev, activePopupAd.id]
      );
    },
    [activePopupAd]
  );

  useEffect(() => {
    if (!activePopupAd) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePopupAd, handleClose]);

  if (!activePopupAd || typeof document === 'undefined') return null;

  const safePoster = sanitizeImageSrc(activePopupAd.poster_url);
  if (!safePoster) return null;

  const posterKey = `${activePopupAd.id}:${safePoster}`;
  if (failedPosterKeys[posterKey]) return null;
  const isPosterLoaded = Boolean(loadedPosterKeys[posterKey]);

  const destCheck = sanitizeAdDestinationUrl(activePopupAd.destination_url);
  const safeDestination = destCheck.ok ? destCheck.url : null;
  const isExternal = Boolean(safeDestination && /^https?:\/\//i.test(safeDestination));

  const naturalOverride = measuredDims[activePopupAd.id];
  const layoutSpec = getPopupContainerLayoutSpec({
    display_format: activePopupAd.display_format,
    poster_width: naturalOverride?.width || activePopupAd.poster_width,
    poster_height: naturalOverride?.height || activePopupAd.poster_height,
  });

  const hasDescription = Boolean(activePopupAd.description?.trim());
  const hasCta = Boolean(safeDestination);
  const reservedChromeRem = hasCta ? (hasDescription ? 11.25 : 9.0) : hasDescription ? 7.75 : 5.75;
  const posterStageMaxHeight = `calc(88svh - ${reservedChromeRem}rem)`;
  const posterStageMaxWidth = `calc((88svh - ${reservedChromeRem}rem) * ${layoutSpec.aspectRatio.toFixed(4)})`;

  const handleInternalNavigate = () => {
    if (!safeDestination || isExternal) return;
    void recordPromotionalAdClick(activePopupAd.id);
    persistAdDismissal(activePopupAd.id);
    setDismissedIds((prev) =>
      prev.includes(activePopupAd.id) ? prev : [...prev, activePopupAd.id]
    );
    onNavigate(safeDestination);
  };

  const markPosterLoaded = (imgEl: HTMLImageElement) => {
    setLoadedPosterKeys((prev) => (prev[posterKey] ? prev : { ...prev, [posterKey]: true }));
    if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      setMeasuredDims((prev) => {
        const cur = prev[activePopupAd.id];
        if (
          cur &&
          cur.width === imgEl.naturalWidth &&
          cur.height === imgEl.naturalHeight
        ) {
          return prev;
        }
        return {
          ...prev,
          [activePopupAd.id]: {
            width: imgEl.naturalWidth,
            height: imgEl.naturalHeight,
          },
        };
      });
    }
  };

  const posterImageNode = (
    <img
      ref={(el) => {
        if (el && el.complete && el.naturalWidth > 0 && !loadedPosterKeys[posterKey]) {
          markPosterLoaded(el);
        }
      }}
      src={safePoster}
      alt={activePopupAd.title}
      onLoad={(e) => markPosterLoaded(e.currentTarget)}
      onError={() => {
        setFailedPosterKeys((prev) => (prev[posterKey] ? prev : { ...prev, [posterKey]: true }));
      }}
      className={`block w-full h-full object-contain select-none ${
        prefersReducedMotion ? '' : 'transition-opacity duration-300'
      } ${isPosterLoaded ? 'opacity-100' : 'opacity-0'}`}
      loading="eager"
      decoding="async"
    />
  );

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Advertisement: ${activePopupAd.title}`}
      data-testid="promotional-ad-popup"
      data-ad-format={layoutSpec.resolvedFormat}
      data-device-visibility={activePopupAd.device_visibility}
      className={`fixed inset-0 z-[95] bg-[#050814]/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 ${
        prefersReducedMotion ? '' : 'transition-opacity duration-200'
      }`}
      onClick={(e) => handleClose(e)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="promotional-ad-card"
        className={`relative ${layoutSpec.mobileWidthClass} ${layoutSpec.desktopWidthClass} max-h-[88svh] flex flex-col rounded-2xl bg-[#0B122B] border border-[#164BFF]/55 shadow-[0_28px_80px_rgba(5,8,20,0.78)] overflow-hidden`}
      >
        {/* Top Bar with >= 44px accessible X Close button */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2 border-b border-white/10 bg-[#0B122B]">
          <span className="inline-flex items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-white/70">
            <span className="w-1.5 h-1.5 rounded-full bg-[#B7FF00]" aria-hidden="true" />
            Sponsored · Promotion
          </span>
          <button
            type="button"
            onClick={(e) => handleClose(e)}
            aria-label="Close advertisement"
            data-testid="promotional-ad-close-btn"
            className="min-w-[44px] min-h-[44px] -my-1.5 -mr-2 rounded-xl text-white/85 hover:text-[#050814] hover:bg-[#B7FF00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scroll-safe Body wrapping Aspect-Adapted Poster + Compact Footer */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col">
          <div className="w-full bg-gradient-to-b from-[#070C1E] via-[#050814] to-[#070C1E] flex items-center justify-center overflow-hidden">
            <div
              data-testid="promotional-ad-poster-stage"
              style={{
                aspectRatio: layoutSpec.aspectCssValue,
                maxHeight: posterStageMaxHeight,
                maxWidth: posterStageMaxWidth,
              }}
              className="relative w-full mx-auto flex items-center justify-center overflow-hidden"
            >
              {!isPosterLoaded && (
                <div
                  aria-hidden="true"
                  data-testid="promotional-ad-poster-shimmer"
                  className={`pointer-events-none absolute inset-0 border border-[#164BFF]/25 ${shimmerClass}`}
                />
              )}
              {safeDestination ? (
                isExternal ? (
                  <a
                    href={safeDestination}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={activePopupAd.title}
                    onClick={() => {
                      void recordPromotionalAdClick(activePopupAd.id);
                      persistAdDismissal(activePopupAd.id);
                    }}
                    className="block w-full h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                  >
                    {posterImageNode}
                  </a>
                ) : (
                  <button
                    type="button"
                    aria-label={activePopupAd.title}
                    onClick={handleInternalNavigate}
                    className="block w-full h-full p-0 border-0 bg-transparent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                  >
                    {posterImageNode}
                  </button>
                )
              ) : (
                posterImageNode
              )}
            </div>
          </div>

          <div className="shrink-0 px-4 py-3.5 sm:px-5 sm:py-4 space-y-2.5 bg-[#0B122B] border-t border-white/10">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-white leading-snug">
                {activePopupAd.title}
              </h2>
              {hasDescription && (
                <p className="mt-1 text-xs text-white/75 leading-relaxed line-clamp-2">
                  {activePopupAd.description}
                </p>
              )}
            </div>

            {safeDestination && (
              <div className="pt-0.5">
                {isExternal ? (
                  <a
                    href={safeDestination}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="promotional-ad-cta-link"
                    onClick={() => {
                      void recordPromotionalAdClick(activePopupAd.id);
                      persistAdDismissal(activePopupAd.id);
                      setDismissedIds((prev) =>
                        prev.includes(activePopupAd.id) ? prev : [...prev, activePopupAd.id]
                      );
                    }}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors"
                  >
                    <span>{activePopupAd.cta_label || 'Explore Offer'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    data-testid="promotional-ad-cta-btn"
                    onClick={handleInternalNavigate}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors cursor-pointer"
                  >
                    <span>{activePopupAd.cta_label || 'Explore Offer'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface PromotionalAdSlotProps {
  placement: AdPlacement;
  currentPath: string;
  onNavigate: (path: string) => void;
  variant?: 'dark' | 'light';
  wrapperClassName?: string;
}

/**
 * Optional inline advertisement card for specific page placements
 * (`homepage_campaign`, `project_page_promotion`, `graphic_design_promotion`, `service_page_promotion`).
 * Adapts smoothly to the uploaded poster aspect ratio and honors device visibility.
 */
export function PromotionalAdSlot({
  placement,
  currentPath,
  onNavigate,
  variant = 'dark',
  wrapperClassName,
}: PromotionalAdSlotProps) {
  const { promotionalAds } = useSite();
  const { viewportWidth, prefersReducedMotion } = useResponsiveAdEnvironment();
  const { shimmerClass } = useSkeletonShimmerProfile();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [loadedPosterKeys, setLoadedPosterKeys] = useState<Record<string, boolean>>({});
  const [failedPosterKeys, setFailedPosterKeys] = useState<Record<string, boolean>>({});
  const impressedIdsRef = useRef<Set<string>>(new Set());

  const activeAd = useMemo<PromotionalAd | null>(() => {
    if (promotionalAds.length === 0) return null;
    const stored = readDismissalState();
    for (const id of dismissedIds) {
      stored.sessionSeenIds.add(id);
    }
    const candidates = selectActiveAdsForPlacement({
      ads: promotionalAds,
      placement,
      pathname: currentPath,
      viewportWidth,
      dismissal: stored,
    });
    return candidates[0] || null;
  }, [promotionalAds, placement, currentPath, viewportWidth, dismissedIds]);

  useEffect(() => {
    if (!activeAd) return;
    if (!impressedIdsRef.current.has(activeAd.id)) {
      impressedIdsRef.current.add(activeAd.id);
      void recordPromotionalAdImpression(activeAd.id);
    }
  }, [activeAd]);

  if (!activeAd) return null;
  const safePoster = sanitizeImageSrc(activeAd.poster_url);
  if (!safePoster) return null;
  const slotPosterKey = `${activeAd.id}:${safePoster}`;
  if (failedPosterKeys[slotPosterKey]) return null;
  const isSlotPosterLoaded = Boolean(loadedPosterKeys[slotPosterKey]);

  const destCheck = sanitizeAdDestinationUrl(activeAd.destination_url);
  const safeDestination = destCheck.ok ? destCheck.url : null;
  const isExternal = Boolean(safeDestination && /^https?:\/\//i.test(safeDestination));

  const layoutSpec = getPopupContainerLayoutSpec({
    display_format: activeAd.display_format,
    poster_width: activeAd.poster_width,
    poster_height: activeAd.poster_height,
  });

  const isLight = variant === 'light';
  const isLandscape = layoutSpec.resolvedFormat === '16:9';

  const content = (
    <aside
      aria-label={`Sponsored promotion: ${activeAd.title}`}
      data-testid={`promotional-ad-slot-${placement}`}
      data-ad-format={layoutSpec.resolvedFormat}
      className={`rounded-2xl border overflow-hidden ${
        isLight
          ? 'bg-[#F4F7FF] border-[#164BFF]/25 text-[#050814]'
          : 'bg-[#0A1128] border-[#164BFF]/40 text-white'
      }`}
    >
      <div className="p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
        <div
          style={{ aspectRatio: layoutSpec.aspectCssValue }}
          className={`relative w-full ${
            isLandscape ? 'sm:w-64' : 'sm:w-44'
          } max-h-64 rounded-xl bg-[#050814] overflow-hidden shrink-0 border border-white/10 flex items-center justify-center`}
        >
          {!isSlotPosterLoaded && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 border border-[#164BFF]/25 ${shimmerClass}`}
            />
          )}
          <img
            ref={(el) => {
              if (el && el.complete && el.naturalWidth > 0 && !loadedPosterKeys[slotPosterKey]) {
                setLoadedPosterKeys((prev) =>
                  prev[slotPosterKey] ? prev : { ...prev, [slotPosterKey]: true }
                );
              }
            }}
            src={safePoster}
            alt={activeAd.title}
            onLoad={() => {
              setLoadedPosterKeys((prev) =>
                prev[slotPosterKey] ? prev : { ...prev, [slotPosterKey]: true }
              );
            }}
            onError={() => {
              setFailedPosterKeys((prev) =>
                prev[slotPosterKey] ? prev : { ...prev, [slotPosterKey]: true }
              );
            }}
            loading="lazy"
            decoding="async"
            className={`w-full h-full object-contain ${
              prefersReducedMotion ? '' : 'transition-opacity duration-300'
            } ${isSlotPosterLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-mono uppercase tracking-[0.14em] font-semibold ${
                isLight ? 'text-[#164BFF]' : 'text-[#B7FF00]'
              }`}
            >
              Sponsored · Advertisement
            </span>
            <button
              type="button"
              onClick={() => {
                persistAdDismissal(activeAd.id);
                setDismissedIds((prev) => [...prev, activeAd.id]);
              }}
              aria-label="Hide promotion"
              className={`min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center cursor-pointer ${
                isLight
                  ? 'text-[#050814]/65 hover:bg-[#050814]/10'
                  : 'text-white/70 hover:bg-white/10'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h3 className="font-display text-lg sm:text-xl font-extrabold leading-snug">
            {activeAd.title}
          </h3>
          {activeAd.description && (
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isLight ? 'text-[#334155]' : 'text-white/75'
              }`}
            >
              {activeAd.description}
            </p>
          )}

          {safeDestination && (
            <div className="pt-1">
              {isExternal ? (
                <a
                  href={safeDestination}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void recordPromotionalAdClick(activeAd.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors"
                >
                  <span>{activeAd.cta_label || 'Learn More'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    void recordPromotionalAdClick(activeAd.id);
                    onNavigate(safeDestination);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <span>{activeAd.cta_label || 'Learn More'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return wrapperClassName ? <div className={wrapperClassName}>{content}</div> : content;
}
