import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Star } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';
import { LOCAL_OPTIMIZED_IMAGE_VARIANTS } from '../data/optimizedMediaManifest';
import {
  computePortraitAutoFitTransform,
  getNextSpotlightIndex,
  resolveHeroSpotlightSettings,
  resolveHeroSpotlightSlides,
  type PortraitAutoFitResult,
  type ResolvedHeroSpotlightSlide,
} from '../utils/heroSpotlight';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { isCircularBadgeAvatar } from './TeamSection';
import { OptimizedImage } from './OptimizedImage';

export interface RobotDepartmentItem {
  id: string;
  short_code: string;
  name: string;
  lead_name: string;
  summary: string;
  core_capabilities: string[];
}

interface NitroxRobotShowcaseProps {
  departments: RobotDepartmentItem[];
  activeDepartmentId: string;
  onSelectDepartment: (id: string) => void;
  activeServicesCount: number;
  activeProjectsCount: number;
  onNavigate: (path: string) => void;
}

const DEFAULT_PORTRAIT_FIT: PortraitAutoFitResult = {
  isTransparentCutout: true,
  scale: 1,
  shiftXPct: 0,
  shiftYPct: 0,
};

const PORTRAIT_FIT_CACHE = new Map<string, PortraitAutoFitResult | null>();
const PORTRAIT_PROBE_INFLIGHT = new Map<string, Promise<PortraitAutoFitResult | null>>();

function resolveLightweightProbeUrl(rawSrc: string): string {
  if (rawSrc.startsWith('/assets/') || rawSrc.startsWith('/src/assets/')) {
    const clean = rawSrc.trim().split('?')[0].split('#')[0];
    const variant = LOCAL_OPTIMIZED_IMAGE_VARIANTS[clean];
    if (variant) {
      return variant.webpSm || variant.webp || rawSrc;
    }
  }
  return rawSrc;
}

function probePortraitAlphaBounds(
  rawSrc: string,
  stageAspect: number
): Promise<PortraitAutoFitResult | null> {
  if (PORTRAIT_FIT_CACHE.has(rawSrc)) {
    return Promise.resolve(PORTRAIT_FIT_CACHE.get(rawSrc) ?? null);
  }
  const existing = PORTRAIT_PROBE_INFLIGHT.get(rawSrc);
  if (existing) return existing;

  const probeSrc = resolveLightweightProbeUrl(rawSrc);

  const task = new Promise<PortraitAutoFitResult | null>((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const w = 72;
        const h = Math.max(1, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          PORTRAIT_FIT_CACHE.set(rawSrc, null);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;

        const alphaAt = (x: number, y: number) => data[(y * w + x) * 4 + 3];
        const cornerAlphas = [
          alphaAt(0, 0),
          alphaAt(w - 1, 0),
          alphaAt(2, 2),
          alphaAt(w - 3, 2),
        ];
        const hasTransparency = cornerAlphas.some((a) => a < 220);

        if (!hasTransparency) {
          const result = computePortraitAutoFitTransform(
            {
              hasTransparency: false,
              topFrac: 0,
              bottomFrac: 1,
              leftFrac: 0,
              rightFrac: 1,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
            },
            stageAspect
          );
          PORTRAIT_FIT_CACHE.set(rawSrc, result);
          resolve(result);
          return;
        }

        let minX = w;
        let maxX = 0;
        let minY = h;
        let maxY = 0;
        let found = false;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (alphaAt(x, y) > 24) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              found = true;
            }
          }
        }

        if (!found) {
          PORTRAIT_FIT_CACHE.set(rawSrc, null);
          resolve(null);
          return;
        }

        const result = computePortraitAutoFitTransform(
          {
            hasTransparency: true,
            topFrac: minY / h,
            bottomFrac: (maxY + 1) / h,
            leftFrac: minX / w,
            rightFrac: (maxX + 1) / w,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
          },
          stageAspect
        );
        PORTRAIT_FIT_CACHE.set(rawSrc, result);
        resolve(result);
      } catch {
        PORTRAIT_FIT_CACHE.set(rawSrc, null);
        resolve(null);
      }
    };
    img.onerror = () => {
      PORTRAIT_FIT_CACHE.set(rawSrc, null);
      resolve(null);
    };
    img.src = probeSrc;
  }).finally(() => {
    PORTRAIT_PROBE_INFLIGHT.delete(rawSrc);
  });

  PORTRAIT_PROBE_INFLIGHT.set(rawSrc, task);
  return task;
}

export function NitroxRobotShowcase({
  departments,
  activeDepartmentId,
  onNavigate,
}: NitroxRobotShowcaseProps) {
  const { settings, teamMembers, sectionMedia, projects } = useSite();

  const spotlightConfig = useMemo(
    () => resolveHeroSpotlightSettings(settings.hero_spotlight_settings),
    [settings.hero_spotlight_settings]
  );

  const slides: ResolvedHeroSpotlightSlide[] = useMemo(
    () =>
      resolveHeroSpotlightSlides(
        teamMembers,
        sectionMedia,
        projects,
        spotlightConfig
      ),
    [teamMembers, sectionMedia, projects, spotlightConfig]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHoveredOrFocused, setIsHoveredOrFocused] = useState(false);
  const [isInViewport, setIsInViewport] = useState(true);
  const prefersReducedMotion = usePrefersReducedMotion();
  const isTabVisible = useDocumentVisibility();
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [autoFitMap, setAutoFitMap] = useState<Record<string, PortraitAutoFitResult>>({});

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setIsInViewport(entries[0].isIntersecting);
        }
      },
      { threshold: 0.08 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Clamp activeIndex if slides list shrinks from Admin edits/deletes
  useEffect(() => {
    if (slides.length > 0 && activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  // Keep synced when caller externally changes activeDepartmentId
  useEffect(() => {
    if (!activeDepartmentId || slides.length === 0) return;
    const matchedDept = departments.find((d) => d.id === activeDepartmentId);
    if (!matchedDept) return;
    const leadFirstWord = matchedDept.lead_name
      .replace(/^(Mr\.?|Ms\.?|Mrs\.?|Dr\.?|MD\.?)\s+/i, '')
      .split(/\s+/)[0]
      ?.toLowerCase();
    if (!leadFirstWord) return;
    const idx = slides.findIndex(
      (s) =>
        s.fullName.toLowerCase().includes(leadFirstWord) ||
        s.departmentLabel.toLowerCase().includes(matchedDept.name.toLowerCase())
    );
    if (idx >= 0 && idx !== activeIndex) {
      setActiveIndex(idx);
    }
    // Intentionally sync only when activeDepartmentId changes externally
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDepartmentId]);

  const activeSlide = slides[activeIndex] || slides[0];
  const safeAvatar = activeSlide?.avatarUrl
    ? sanitizeImageSrc(activeSlide.avatarUrl)
    : null;
  const activeAdjustFit = activeSlide?.avatarAdjust?.fit || 'auto';
  const skipAlphaProbe =
    !safeAvatar ||
    activeAdjustFit === 'circle' ||
    activeAdjustFit === 'cover' ||
    isCircularBadgeAvatar(safeAvatar);

  // Probe transparent cutout bounds during idle time using lightweight WebP variants & global cache
  useEffect(() => {
    if (!safeAvatar || skipAlphaProbe) return;
    if (autoFitMap[safeAvatar]) return;

    const cached = PORTRAIT_FIT_CACHE.get(safeAvatar);
    if (cached) {
      setAutoFitMap((prev) => ({ ...prev, [safeAvatar]: cached }));
      return;
    }
    if (cached === null) return;

    let cancelled = false;
    const runProbe = () => {
      void probePortraitAlphaBounds(safeAvatar, 400 / 350).then((res) => {
        if (!cancelled && res) {
          setAutoFitMap((prev) => ({ ...prev, [safeAvatar]: res }));
        }
      });
    };

    const winWithIdle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof winWithIdle.requestIdleCallback === 'function') {
      const idleId = winWithIdle.requestIdleCallback(runProbe, { timeout: 600 });
      return () => {
        cancelled = true;
        winWithIdle.cancelIdleCallback?.(idleId);
      };
    }

    const timer = window.setTimeout(runProbe, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [safeAvatar, skipAlphaProbe, autoFitMap]);

  const respectReducedMotion =
    settings.theme_settings?.respect_reduced_motion !== false;
  const shouldAutoRotate =
    spotlightConfig.enabled &&
    spotlightConfig.auto_rotate &&
    slides.length > 1 &&
    isInViewport &&
    isTabVisible &&
    !(spotlightConfig.pause_on_hover && isHoveredOrFocused) &&
    !(respectReducedMotion && prefersReducedMotion);

  // Automatic 6-second (configurable) department & member rotation
  useEffect(() => {
    if (!shouldAutoRotate) return;
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => getNextSpotlightIndex(prev, slides.length, 1));
    }, spotlightConfig.interval_ms);
    return () => window.clearTimeout(timer);
  }, [shouldAutoRotate, activeIndex, slides.length, spotlightConfig.interval_ms]);

  if (!spotlightConfig.enabled || slides.length === 0 || !activeSlide) {
    return null;
  }

  const imageBroken = Boolean(failedImages[activeSlide.memberId]);
  const adjust = activeSlide.avatarAdjust || {
    zoom: 1,
    offset_x: 0,
    offset_y: 0,
    fit: 'auto' as const,
  };

  const measuredFit = (safeAvatar && autoFitMap[safeAvatar]) || DEFAULT_PORTRAIT_FIT;
  const resolvedMode: 'cutout' | 'photo' | 'circle' =
    adjust.fit === 'circle' || (adjust.fit === 'auto' && isCircularBadgeAvatar(safeAvatar))
      ? 'circle'
      : adjust.fit === 'cover' || (adjust.fit === 'auto' && !measuredFit.isTransparentCutout)
      ? 'photo'
      : 'cutout';

  const cutoutStyle: React.CSSProperties = {
    transformOrigin: 'bottom center',
    transform: `translate3d(${measuredFit.shiftXPct}%, ${measuredFit.shiftYPct}%, 0) scale(${measuredFit.scale})`,
    transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  const initials = activeSlide.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const starCount = Math.min(5, Math.max(1, activeSlide.starRating));

  return (
    <div
      ref={containerRef}
      data-testid="hero-team-spotlight"
      onMouseEnter={() => spotlightConfig.pause_on_hover && setIsHoveredOrFocused(true)}
      onMouseLeave={() => setIsHoveredOrFocused(false)}
      onFocusCapture={() => spotlightConfig.pause_on_hover && setIsHoveredOrFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsHoveredOrFocused(false);
        }
      }}
      className="relative scroll-mt-24"
    >
      <div className="relative overflow-hidden rounded-[2rem] border border-white/12 bg-[#070C1D]/92 px-5 pt-7 pb-8 md:backdrop-blur-xl shadow-[0_26px_72px_rgba(5,8,20,0.82)] sm:px-8 lg:px-12 lg:pt-9 lg:pb-10">
        {/* Subtle NITROX Brand Radial Glow behind Semicircle (radial gradient, no CSS blur pass) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto h-80 w-80 rounded-full sm:h-[440px] sm:w-[440px]"
          style={{
            background:
              'radial-gradient(circle, rgba(22,75,255,0.22) 0%, rgba(22,75,255,0.06) 46%, rgba(7,12,29,0) 72%)',
          }}
        />

        {/* Top Header: Greeting Badge + Dynamic "I'm [Name], [Department Role]" */}
        <div className="relative z-20 flex flex-col items-center text-center">
          <div className="relative inline-flex items-center justify-center">
            <span
              data-testid="spotlight-greeting-badge"
              className="inline-flex items-center rounded-full border border-white/55 bg-[#050814]/80 px-4 py-1 text-xs font-semibold tracking-wide text-white shadow-sm"
            >
              {activeSlide.greetingText}
            </span>
            {/* Diagonal Neon Lime Burst Ticks */}
            <svg
              aria-hidden="true"
              viewBox="0 0 28 24"
              className="pointer-events-none -mt-5 -ml-1 h-5 w-6 text-[#B7FF00]"
              fill="none"
            >
              <path
                d="M4 17L9 7M11 19L20 10M15 21L24 18"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <h2
            key={activeSlide.memberId}
            data-testid="spotlight-headline"
            className="mt-3 max-w-3xl font-display text-3xl font-bold leading-[1.08] tracking-tight text-white transition-opacity duration-300 sm:text-5xl lg:text-[3.25rem]"
          >
            <span className="block">
              I&apos;m{' '}
              <span className="text-[#B7FF00]">{activeSlide.highlightedName},</span>
            </span>
            <span className="mt-1 block text-white">{activeSlide.roleHeadline}</span>
          </h2>
        </div>

        {/* 3-Column Editorial Stage matching Reference Composition */}
        <div className="relative z-10 mt-5 grid grid-cols-1 items-center gap-6 lg:mt-4 lg:grid-cols-12 lg:gap-6">
          {/* Left Wing: Quote + Factual Capability Metric */}
          <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:col-span-3 lg:items-start lg:text-left">
            <span
              aria-hidden="true"
              className="font-serif text-5xl leading-none text-[#B7FF00] select-none"
            >
              &ldquo;
            </span>
            <p
              data-testid="spotlight-quote"
              className="mt-1 max-w-xs text-sm leading-relaxed text-white/82"
            >
              {activeSlide.quote}
            </p>
            <div className="mt-5 border-l-2 border-[#B7FF00]/65 pl-3 text-left">
              <div
                data-testid="spotlight-stat-value"
                className="font-display text-2xl font-bold leading-none text-white tabular-nums sm:text-3xl"
              >
                {activeSlide.statValue}
              </div>
              <div
                data-testid="spotlight-stat-label"
                className="mt-1 text-xs font-semibold tracking-wide text-[#B7FF00]"
              >
                {activeSlide.statLabel}
              </div>
            </div>
          </div>

          {/* Centerpiece: Royal Blue Semicircle + Full Unclipped Auto-Fitted Member Portrait + Floating CTA Dock */}
          <div className="order-1 relative flex flex-col items-center justify-end lg:order-2 lg:col-span-6">
            <div className="relative flex h-[310px] w-full max-w-[440px] items-end justify-center sm:h-[355px] lg:h-[375px]">
              {/* NITROX Royal Blue Semicircle Pedestal */}
              <div
                aria-hidden="true"
                className="absolute bottom-6 left-1/2 h-[155px] w-[290px] -translate-x-1/2 rounded-t-full border-x-2 border-t-2 border-[#B7FF00]/60 bg-gradient-to-b from-[#2A62FF] via-[#164BFF] to-[#0A2696] shadow-[0_-10px_50px_rgba(22,75,255,0.45)] sm:h-[192px] sm:w-[360px] lg:h-[210px] lg:w-[400px]"
              />

              {/* Crisp Neon Lime Accent Star (Upper-Right of Semicircle) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 36 36"
                className="pointer-events-none absolute right-4 top-28 z-20 h-7 w-7 text-[#B7FF00] sm:right-8 sm:top-32"
                fill="none"
              >
                <path
                  d="M18 3L21.9 12.6L32 13.6L24.4 20.3L26.7 30.2L18 25L9.3 30.2L11.6 20.3L4 13.6L14.1 12.6L18 3Z"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
              </svg>

              {/* Curved Neon Lime Vector Arrow (Lower-Left pointing toward CTA Dock) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 70 64"
                className="pointer-events-none absolute bottom-10 left-2 z-20 h-14 w-16 text-[#B7FF00] sm:left-4"
                fill="none"
              >
                <path
                  d="M18 10C10 28 18 46 48 48"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M41 42L50 48.2L41.5 54.5"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              {/* Active Member Real Photo (100% Full Visibility — Zero Radial Mask / Zero Oval Clip) */}
              <div
                key={`portrait-${activeSlide.memberId}`}
                className="relative z-10 mb-6 flex items-end justify-center transition-opacity duration-300"
              >
                {safeAvatar && !imageBroken ? (
                  resolvedMode === 'circle' ? (
                    <div className="mb-8 h-[204px] w-[204px] overflow-hidden rounded-full border-2 border-[#B7FF00]/75 bg-[#0A1333] shadow-[0_18px_40px_rgba(5,8,20,0.65)] sm:h-[232px] sm:w-[232px] lg:h-[248px] lg:w-[248px]">
                      <OptimizedImage
                        src={safeAvatar}
                        alt={`${activeSlide.fullName} — ${activeSlide.departmentLabel}`}
                        width={248}
                        height={248}
                        sizes="(max-width: 640px) 204px, 248px"
                        loading="eager"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [activeSlide.memberId]: true,
                          }))
                        }
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                  ) : resolvedMode === 'photo' ? (
                    <div className="mb-4 h-[250px] w-[216px] overflow-hidden rounded-3xl border-2 border-[#B7FF00]/65 bg-[#0A1333] shadow-[0_20px_48px_rgba(5,8,20,0.72)] sm:h-[285px] sm:w-[248px] lg:h-[305px] lg:w-[266px]">
                      <OptimizedImage
                        src={safeAvatar}
                        alt={`${activeSlide.fullName} — ${activeSlide.departmentLabel}`}
                        width={266}
                        height={305}
                        sizes="(max-width: 640px) 220px, 266px"
                        loading="eager"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [activeSlide.memberId]: true,
                          }))
                        }
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                  ) : (
                    <div className="relative flex h-[282px] w-[300px] items-end justify-center overflow-visible sm:h-[322px] sm:w-[360px] lg:h-[346px] lg:w-[400px]">
                      <OptimizedImage
                        src={safeAvatar}
                        alt={`${activeSlide.fullName} — ${activeSlide.departmentLabel}`}
                        width={400}
                        height={350}
                        sizes="(max-width: 640px) 300px, 400px"
                        loading="eager"
                        referrerPolicy="no-referrer"
                        style={cutoutStyle}
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [activeSlide.memberId]: true,
                          }))
                        }
                        className="h-full w-full object-contain object-bottom drop-shadow-[0_14px_26px_rgba(5,8,20,0.52)]"
                      />
                    </div>
                  )
                ) : (
                  <div className="mb-8 flex h-[196px] w-[196px] items-center justify-center rounded-full border-2 border-[#B7FF00]/65 bg-gradient-to-br from-[#164BFF] to-[#050814] font-display text-5xl font-extrabold text-white shadow-[0_18px_40px_rgba(5,8,20,0.65)] sm:h-[224px] sm:w-[224px]">
                    {initials || 'NT'}
                  </div>
                )}
              </div>

              {/* Overlapping Dual Pill CTA Dock at Semicircle Baseline */}
              <div className="absolute bottom-0 left-1/2 z-30 -translate-x-1/2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#050814]/94 p-1.5 md:backdrop-blur-md shadow-[0_14px_38px_rgba(5,8,20,0.88)]">
                  <button
                    type="button"
                    data-testid="spotlight-portfolio-btn"
                    onClick={() => onNavigate(activeSlide.portfolioHref)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#B7FF00] px-5 py-2.5 text-sm font-bold text-[#050814] transition-colors hover:bg-[#c8ff33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    <span>Portfolio</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0" />
                  </button>
                  <button
                    type="button"
                    data-testid="spotlight-hire-btn"
                    onClick={() => onNavigate(activeSlide.hireHref)}
                    className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#164BFF] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#295bff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] cursor-pointer"
                  >
                    Hire Me
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Wing: 5 Neon Lime Stars + Department Authority Title + Hairline + Unboxed Keywords */}
          <div className="order-3 flex flex-col items-center text-center lg:col-span-3 lg:items-end lg:text-right">
            <div
              className="flex items-center gap-1"
              aria-label={`${starCount} out of 5 department rating`}
            >
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star
                  key={idx}
                  className={`h-4 w-4 ${
                    idx < starCount
                      ? 'fill-[#B7FF00] text-[#B7FF00]'
                      : 'text-white/20'
                  }`}
                />
              ))}
            </div>

            <div
              data-testid="spotlight-experience-title"
              className="mt-3 font-display text-2xl font-bold leading-tight text-white sm:text-[1.75rem]"
            >
              {activeSlide.experienceTitle}
            </div>
            <div
              data-testid="spotlight-experience-subtitle"
              className="mt-1 text-sm font-medium text-white/75"
            >
              {activeSlide.experienceSubtitle}
            </div>

            <div
              aria-hidden="true"
              className="my-3.5 h-[2px] w-36 bg-gradient-to-r from-transparent via-white/35 to-[#B7FF00]/75 lg:ml-auto"
            />

            <p className="max-w-[240px] text-xs leading-relaxed text-white/68">
              {(activeSlide.skills.length > 0
                ? activeSlide.skills
                : activeSlide.tools
              ).join(' · ')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
