import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { useSkeletonShimmerProfile } from '../hooks/useDelayedSkeleton';

export interface SkeletonBlockProps {
  className?: string;
  accent?: 'none' | 'blue' | 'lime';
}

/**
 * Core NITROX Dark Navy shimmer block with subtle Royal Blue / Neon Lime accents.
 */
export function SkeletonBlock({
  className = '',
  accent = 'blue',
}: SkeletonBlockProps) {
  const { shimmerClass } = useSkeletonShimmerProfile();
  const borderClass =
    accent === 'lime'
      ? 'border border-[#B7FF00]/25'
      : accent === 'blue'
      ? 'border border-[#164BFF]/25'
      : 'border border-white/10';

  return (
    <div
      aria-hidden="true"
      className={`${shimmerClass} ${borderClass} bg-[#0E183B] ${className}`}
    />
  );
}

/**
 * Silent layout-reserving container used strictly during the < 160ms anti-flash window
 * so fast responses resolve cleanly with zero skeleton flash and zero CLS.
 */
export function SectionPendingPlaceholder({
  minHeightClass = 'min-h-[280px]',
  testId = 'nitrox-pending-placeholder',
}: {
  minHeightClass?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-hidden="true"
      className={`w-full ${minHeightClass}`}
    />
  );
}

export function SectionEmptyCard({
  title,
  description,
  actionLabel,
  onAction,
  variant = 'dark',
  testId = 'nitrox-section-empty',
}: {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  variant?: 'dark' | 'light';
  testId?: string;
}) {
  const isLight = variant === 'light';
  return (
    <div
      data-testid={testId}
      className={`rounded-2xl border p-8 sm:p-10 text-center space-y-3 ${
        isLight
          ? 'bg-[#F7F9FC] border-[#164BFF]/20 text-[#050814]'
          : 'bg-[#080E22] border-[#164BFF]/25 text-white'
      }`}
    >
      <div
        className={`w-11 h-11 rounded-xl mx-auto flex items-center justify-center ${
          isLight
            ? 'bg-[#164BFF]/10 text-[#164BFF]'
            : 'bg-[#164BFF]/20 border border-[#164BFF]/40 text-[#B7FF00]'
        }`}
      >
        <Inbox className="w-5 h-5" />
      </div>
      <h3 className="font-display text-base font-bold">{title}</h3>
      {description && (
        <p
          className={`text-xs sm:text-sm max-w-md mx-auto leading-relaxed ${
            isLight ? 'text-[#475569]' : 'text-white/70'
          }`}
        >
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors cursor-pointer"
          >
            <span>{actionLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function SectionErrorRetryCard({
  title = 'Unable to load records right now',
  message,
  onRetry,
  variant = 'dark',
  testId = 'nitrox-section-error',
}: {
  title?: string;
  message?: string | null;
  onRetry: () => void;
  variant?: 'dark' | 'light';
  testId?: string;
}) {
  const isLight = variant === 'light';
  return (
    <div
      role="alert"
      data-testid={testId}
      className={`rounded-2xl border p-8 text-center space-y-3 ${
        isLight
          ? 'bg-white border-red-200 text-[#050814]'
          : 'bg-[#080E22] border-[#164BFF]/35 text-white'
      }`}
    >
      <div className="w-11 h-11 rounded-xl mx-auto flex items-center justify-center bg-[#164BFF]/15 border border-[#164BFF]/35 text-[#B7FF00]">
        <AlertCircle className="w-5 h-5 text-[#B7FF00]" />
      </div>
      <h3 className="font-display text-base font-bold">{title}</h3>
      {message && (
        <p
          className={`text-xs max-w-md mx-auto leading-relaxed ${
            isLight ? 'text-[#475569]' : 'text-white/75'
          }`}
        >
          {message}
        </p>
      )}
      <div className="pt-1">
        <button
          type="button"
          onClick={onRetry}
          data-testid={`${testId}-retry-btn`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#164BFF] hover:bg-[#0E35C4] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#B7FF00]" />
          <span>Retry</span>
        </button>
      </div>
    </div>
  );
}

/**
 * Full-page dark-navy NITROX route transition skeleton (replaces minimalist dot/text loader).
 */
export function NitroxRouteSkeleton({ label = 'Loading page...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      data-testid="nitrox-skeleton-route"
      className="min-h-[72vh] w-full bg-[#050814] text-white py-12 sm:py-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="rounded-[28px] bg-[#080E22] border border-[#164BFF]/25 p-7 sm:p-10 space-y-5">
          <SkeletonBlock className="h-4 w-48 rounded-full" accent="lime" />
          <SkeletonBlock className="h-10 sm:h-12 w-3/4 max-w-xl rounded-xl" />
          <SkeletonBlock className="h-4 w-full max-w-2xl rounded-lg" accent="none" />
          <SkeletonBlock className="h-4 w-2/3 max-w-xl rounded-lg" accent="none" />
          <div className="flex flex-wrap gap-3 pt-2">
            <SkeletonBlock className="h-10 w-36 rounded-full" accent="lime" />
            <SkeletonBlock className="h-10 w-32 rounded-full" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-[22px] bg-[#080E22] border border-[#164BFF]/20 overflow-hidden p-5 space-y-4"
            >
              <SkeletonBlock className="w-full aspect-[16/10] rounded-xl" />
              <SkeletonBlock className="h-3.5 w-28 rounded-full" accent="lime" />
              <SkeletonBlock className="h-6 w-4/5 rounded-lg" />
              <SkeletonBlock className="h-3.5 w-full rounded-md" accent="none" />
              <SkeletonBlock className="h-3.5 w-3/4 rounded-md" accent="none" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Hero Facts Metrics Strip Skeleton — prevents fake baseline numbers from appearing during initial fetch.
 */
export function HeroMetricsSkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-hero-metrics"
      aria-label="Loading live agency metrics"
      className="mt-1 pt-4 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-6 gap-y-2"
    >
      <SkeletonBlock className="h-5 w-32 rounded-full" />
      <SkeletonBlock className="h-5 w-36 rounded-full" accent="lime" />
      <SkeletonBlock className="h-5 w-32 rounded-full" />
    </div>
  );
}

/**
 * Matches NitroxRobotShowcase 3-column editorial spotlight layout.
 */
export function HeroShowcaseSkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-hero-showcase"
      aria-label="Loading department spotlight"
      className="relative overflow-hidden rounded-[2rem] border border-[#164BFF]/25 bg-[#070C1D]/92 px-5 pt-7 pb-8 sm:px-8 lg:px-12 lg:pt-9 lg:pb-10"
    >
      <div className="flex flex-col items-center space-y-3">
        <SkeletonBlock className="h-6 w-28 rounded-full" accent="lime" />
        <SkeletonBlock className="h-10 sm:h-12 w-72 sm:w-96 rounded-xl" />
        <SkeletonBlock className="h-7 w-64 sm:w-80 rounded-xl" />
      </div>

      <div className="mt-6 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="order-2 lg:order-1 lg:col-span-3 space-y-3">
          <SkeletonBlock className="h-4 w-full rounded-md" accent="none" />
          <SkeletonBlock className="h-4 w-5/6 rounded-md" accent="none" />
          <SkeletonBlock className="h-12 w-32 rounded-xl" accent="lime" />
        </div>
        <div className="order-1 lg:order-2 lg:col-span-6 flex flex-col items-center justify-end">
          <SkeletonBlock className="h-[290px] sm:h-[340px] w-full max-w-[380px] rounded-t-full rounded-b-3xl" />
        </div>
        <div className="order-3 lg:col-span-3 space-y-3 lg:items-end flex flex-col items-center">
          <SkeletonBlock className="h-4 w-28 rounded-full" accent="lime" />
          <SkeletonBlock className="h-7 w-40 rounded-lg" />
          <SkeletonBlock className="h-4 w-48 rounded-md" accent="none" />
        </div>
      </div>
    </div>
  );
}

/**
 * Matches AgencyOverviewSection 2-column About + 4 department cards layout.
 */
export function AboutAgencySkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-about"
      aria-label="Loading about agency overview"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-4">
          <SkeletonBlock className="h-4 w-44 rounded-full" accent="lime" />
          <SkeletonBlock className="h-10 w-4/5 rounded-xl" />
          <SkeletonBlock className="h-4 w-full rounded-md" accent="none" />
          <SkeletonBlock className="h-4 w-5/6 rounded-md" accent="none" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <SkeletonBlock className="h-28 rounded-2xl" />
            <SkeletonBlock className="h-28 rounded-2xl" accent="lime" />
          </div>
        </div>
        <div className="lg:col-span-6">
          <SkeletonBlock className="w-full aspect-[16/10] rounded-3xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBlock key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

/**
 * Matches HomeProjectsBento & PortfolioPage 12-col asymmetric card spans & aspect ratios.
 */
export function ProjectGridSkeleton({
  count = 4,
  includeFilterBar = true,
  testId = 'nitrox-skeleton-projects',
}: {
  count?: number;
  includeFilterBar?: boolean;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-label="Loading featured projects"
      className="space-y-6"
    >
      {includeFilterBar && (
        <div className="flex flex-wrap items-center gap-2 border-y border-white/10 py-3.5">
          <SkeletonBlock className="h-9 w-28 rounded-lg" accent="lime" />
          <SkeletonBlock className="h-9 w-32 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
          <SkeletonBlock className="h-9 w-24 rounded-lg" />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-stretch">
        {Array.from({ length: count }).map((_, idx) => {
          const isLeadWide = idx === 0;
          const spanClass = isLeadWide
            ? 'md:col-span-2 lg:col-span-7'
            : idx === 1
            ? 'md:col-span-1 lg:col-span-5'
            : 'md:col-span-1 lg:col-span-4';
          const aspectClass = isLeadWide ? 'aspect-[16/9]' : 'aspect-[16/10]';

          return (
            <div
              key={idx}
              className={`${spanClass} rounded-[22px] bg-[#080E22] border border-[#164BFF]/25 overflow-hidden flex flex-col justify-between`}
            >
              <div>
                <SkeletonBlock className={`w-full ${aspectClass} rounded-none border-0 border-b border-[#164BFF]/20`} />
                <div className="p-5 sm:p-6 space-y-3">
                  <SkeletonBlock className="h-3.5 w-40 rounded-full" accent="lime" />
                  <SkeletonBlock className="h-7 w-4/5 rounded-lg" />
                  <SkeletonBlock className="h-4 w-full rounded-md" accent="none" />
                  <SkeletonBlock className="h-4 w-2/3 rounded-md" accent="none" />
                  <div className="flex flex-wrap gap-2 pt-2">
                    <SkeletonBlock className="h-5 w-16 rounded-md" />
                    <SkeletonBlock className="h-5 w-20 rounded-md" />
                    <SkeletonBlock className="h-5 w-14 rounded-md" />
                  </div>
                </div>
              </div>
              <div className="px-5 sm:px-6 py-4 border-t border-white/10 bg-[#050814]/60 flex items-center justify-between">
                <SkeletonBlock className="h-9 w-28 rounded-lg" />
                <SkeletonBlock className="h-9 w-24 rounded-lg" accent="lime" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Matches ProjectDetailPage hero + gallery + development info sections.
 */
export function ProjectDetailSkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-project-detail"
      aria-label="Loading project details"
      className="min-h-screen bg-[#050814] text-white py-10 sm:py-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="flex items-center justify-between border-b border-white/10 pb-5">
          <SkeletonBlock className="h-6 w-44 rounded-lg" />
          <SkeletonBlock className="h-10 w-44 rounded-xl" accent="lime" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <SkeletonBlock className="h-4 w-48 rounded-full" accent="lime" />
            <SkeletonBlock className="h-12 w-4/5 rounded-xl" />
            <SkeletonBlock className="h-5 w-3/5 rounded-lg" />
            <SkeletonBlock className="h-24 w-full rounded-2xl" accent="none" />
            <div className="flex flex-wrap gap-3">
              <SkeletonBlock className="h-11 w-44 rounded-xl" accent="lime" />
              <SkeletonBlock className="h-11 w-36 rounded-xl" />
            </div>
          </div>
          <div className="lg:col-span-5 space-y-3">
            <SkeletonBlock className="w-full aspect-[16/10] rounded-2xl" />
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <SkeletonBlock key={i} className="aspect-[16/10] rounded-lg" />
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#080E22] border border-[#164BFF]/25 p-6 sm:p-8 space-y-6">
          <SkeletonBlock className="h-7 w-72 rounded-lg" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <SkeletonBlock key={i} className="h-36 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Matches HomePage (4-col dark cards) and ServicesPage (3-col cards with media top + pricing strip).
 */
export function ServiceGridSkeleton({
  columns = 4,
  count = 8,
  testId = 'nitrox-skeleton-services',
}: {
  columns?: 3 | 4;
  count?: number;
  testId?: string;
}) {
  const gridClass =
    columns === 3
      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
      : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5';

  return (
    <div
      data-testid={testId}
      aria-label="Loading services"
      className={gridClass}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[24px] bg-[#080E22] border border-[#164BFF]/25 overflow-hidden flex flex-col justify-between"
        >
          <div>
            <SkeletonBlock className="aspect-[16/9] w-full rounded-none border-0 border-b border-[#164BFF]/20" />
            <div className="p-4 sm:p-5 space-y-2.5">
              <SkeletonBlock className="h-5 w-4/5 rounded-lg" />
              <SkeletonBlock className="h-3.5 w-full rounded-md" accent="none" />
              <SkeletonBlock className="h-3.5 w-3/4 rounded-md" accent="none" />
            </div>
          </div>
          <div className="px-4 py-3.5 border-t border-white/10 bg-[#050814]/60 flex items-center justify-between gap-2">
            <SkeletonBlock className="h-5 w-24 rounded-md" />
            <SkeletonBlock className="h-8 w-24 rounded-full" accent="lime" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Matches ServiceDetailPage hero + deliverables + tech grid.
 */
export function ServiceDetailSkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-service-detail"
      aria-label="Loading service specification"
      className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <SkeletonBlock className="h-5 w-44 rounded-lg" />
        <div className="rounded-[32px] bg-[#080E22] border border-[#164BFF]/35 p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <SkeletonBlock className="h-4 w-48 rounded-full" accent="lime" />
            <SkeletonBlock className="h-11 w-4/5 rounded-xl" />
            <SkeletonBlock className="h-4 w-full rounded-md" accent="none" />
            <SkeletonBlock className="h-4 w-5/6 rounded-md" accent="none" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <SkeletonBlock className="h-16 rounded-2xl" />
              <SkeletonBlock className="h-16 rounded-2xl" />
            </div>
          </div>
          <div className="lg:col-span-5">
            <SkeletonBlock className="h-64 w-full rounded-3xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <SkeletonBlock className="h-56 rounded-3xl" />
          <SkeletonBlock className="h-56 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Matches TeamSection exact 4-column desktop / horizontal mobile track with aspect-[4/4.6] portrait slots.
 */
export function TeamGridSkeleton({
  testId = 'nitrox-skeleton-team',
}: {
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-label="Loading leadership team"
      className="max-w-[1140px] mx-auto"
    >
      <div className="flex md:grid md:grid-cols-4 gap-4 lg:gap-5 overflow-x-auto md:overflow-visible pb-3 -mx-2 px-2 md:mx-0 md:px-0 nitrox-hide-scrollbar">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="w-[260px] sm:w-[268px] md:w-full shrink-0 md:shrink flex flex-col justify-between"
          >
            <div>
              <div className="relative w-full aspect-[4/4.6] rounded-tl-[30px] rounded-b-xl bg-[#080E22] border border-[#164BFF]/30 overflow-hidden p-3 flex flex-col justify-end">
                <SkeletonBlock className="w-full h-full rounded-xl" />
                <div className="mt-3 space-y-1.5">
                  <SkeletonBlock className="h-4 w-3/4 rounded-md" />
                  <SkeletonBlock className="h-3 w-1/2 rounded-md" accent="lime" />
                </div>
              </div>
              <div className="pt-2.5 space-y-2">
                <SkeletonBlock className="h-8 w-full rounded-md" accent="none" />
                <SkeletonBlock className="h-8 w-5/6 rounded-md" accent="none" />
                <div className="grid grid-cols-2 gap-1.5">
                  <SkeletonBlock className="h-[22px] rounded" />
                  <SkeletonBlock className="h-[22px] rounded" />
                </div>
              </div>
            </div>
            <div className="mt-2.5 pt-2.5 border-t border-[#164BFF]/20 h-[38px] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <SkeletonBlock className="w-6 h-6 rounded-full" />
                <SkeletonBlock className="w-6 h-6 rounded-full" />
              </div>
              <div className="flex items-center gap-1.5">
                <SkeletonBlock className="h-6 w-14 rounded-md" />
                <SkeletonBlock className="h-6 w-14 rounded-md" accent="lime" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Matches MemberPortfolioPage dark hero + profile detail cards.
 */
export function MemberPortfolioSkeleton() {
  return (
    <div
      data-testid="member-portfolio-loading"
      aria-label="Loading specialist portfolio"
      className="min-h-[70vh] bg-[#050814] text-white py-14 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-5xl mx-auto space-y-6">
        <SkeletonBlock className="h-9 w-40 rounded-full" />
        <div className="rounded-3xl bg-[#080E22] border border-[#164BFF]/30 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 flex justify-center">
            <SkeletonBlock className="w-52 h-60 rounded-3xl" />
          </div>
          <div className="md:col-span-8 space-y-4">
            <SkeletonBlock className="h-5 w-36 rounded-full" accent="lime" />
            <SkeletonBlock className="h-10 w-3/4 rounded-xl" />
            <SkeletonBlock className="h-4 w-full rounded-md" accent="none" />
            <SkeletonBlock className="h-4 w-5/6 rounded-md" accent="none" />
            <div className="flex flex-wrap gap-3 pt-2">
              <SkeletonBlock className="h-10 w-36 rounded-full" accent="lime" />
              <SkeletonBlock className="h-10 w-32 rounded-full" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <SkeletonBlock className="h-48 rounded-3xl" />
          <SkeletonBlock className="h-48 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}

/**
 * Matches ReviewsPage testimonial & project feedback cards.
 */
export function ReviewsSectionSkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-reviews"
      aria-label="Loading verified client reviews"
      className="space-y-6"
    >
      <SkeletonBlock className="h-8 w-64 rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-3xl bg-[#080E22] border border-[#164BFF]/25 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <SkeletonBlock className="w-6 h-6 rounded-md" accent="lime" />
              <SkeletonBlock className="w-24 h-4 rounded-full" accent="lime" />
            </div>
            <SkeletonBlock className="h-4 w-full rounded-md" accent="none" />
            <SkeletonBlock className="h-4 w-5/6 rounded-md" accent="none" />
            <SkeletonBlock className="h-4 w-2/3 rounded-md" accent="none" />
            <div className="pt-4 border-t border-white/10 space-y-1.5">
              <SkeletonBlock className="h-4 w-32 rounded-md" />
              <SkeletonBlock className="h-3 w-44 rounded-md" accent="none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Matches SpecialistDirectorySection cards inside /order?mode=book.
 */
export function SpecialistDirectorySkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-specialists"
      aria-label="Loading specialist directory"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {[0, 1, 2, 3, 4, 5].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-[#080E22] border border-[#164BFF]/25 p-4 space-y-3"
        >
          <div className="flex items-center gap-3">
            <SkeletonBlock className="w-14 h-14 rounded-2xl shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-3/4 rounded-md" />
              <SkeletonBlock className="h-3 w-1/2 rounded-md" accent="lime" />
            </div>
          </div>
          <SkeletonBlock className="h-3.5 w-full rounded-md" accent="none" />
          <SkeletonBlock className="h-3.5 w-4/5 rounded-md" accent="none" />
          <div className="grid grid-cols-2 gap-2 pt-2">
            <SkeletonBlock className="h-9 rounded-xl" />
            <SkeletonBlock className="h-9 rounded-xl" accent="lime" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Matches ClientPortalPage tracking result card while verifying & loading request status.
 */
export function ClientPortalTrackerSkeleton() {
  return (
    <div
      data-testid="nitrox-skeleton-client-tracker"
      aria-label="Loading request status and timeline"
      className="space-y-6"
    >
      <div className="rounded-[24px] bg-[#080E22] border border-[#164BFF]/35 p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-7 w-32 rounded-lg" accent="lime" />
              <SkeletonBlock className="h-7 w-28 rounded-lg" />
            </div>
            <SkeletonBlock className="h-7 w-64 rounded-lg" />
          </div>
          <SkeletonBlock className="h-10 w-36 rounded-xl" accent="lime" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SkeletonBlock className="h-24 rounded-xl" />
          <SkeletonBlock className="h-24 rounded-xl" />
          <SkeletonBlock className="h-24 rounded-xl" accent="lime" />
        </div>
        <SkeletonBlock className="h-3 w-full rounded-full" accent="lime" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SkeletonBlock className="h-56 rounded-[24px]" />
        <SkeletonBlock className="h-56 rounded-[24px]" />
      </div>
    </div>
  );
}

/**
 * Admin Panel: KPI Stat Cards Skeleton (dark navy rounded cards with Royal Blue & Neon Lime accents).
 */
export function AdminKpiGridSkeleton({
  count = 4,
  columnsClass = 'grid-cols-2 lg:grid-cols-4',
  testId = 'nitrox-skeleton-admin-kpi',
}: {
  count?: number;
  columnsClass?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-label="Loading analytics summary"
      className={`grid ${columnsClass} gap-4`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-[#080E22] border border-[#164BFF]/25 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3.5 w-28 rounded-md" accent="none" />
            <SkeletonBlock className="w-5 h-5 rounded-md" accent="lime" />
          </div>
          <SkeletonBlock className="h-8 w-20 rounded-lg" accent="lime" />
          <SkeletonBlock className="h-3 w-32 rounded-md" accent="none" />
        </div>
      ))}
    </div>
  );
}

/**
 * Admin Panel: Structured Dark-Navy Table Skeleton matching data rows.
 */
export function AdminTableSkeleton({
  rows = 6,
  columns = 5,
  testId = 'nitrox-skeleton-admin-table',
}: {
  rows?: number;
  columns?: number;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-label="Loading records table"
      className="rounded-xl bg-[#080E22] border border-[#164BFF]/25 overflow-hidden p-4 space-y-3"
    >
      <div className="grid gap-3 pb-3 border-b border-white/10" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }).map((_, c) => (
          <SkeletonBlock key={c} className="h-4 w-3/4 rounded-md" accent="lime" />
        ))}
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="grid gap-3 py-2 border-b border-white/5 last:border-b-0 items-center"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, c) => (
              <SkeletonBlock
                key={c}
                className={`h-4 rounded-md ${c === 0 ? 'w-5/6' : 'w-2/3'}`}
                accent={c === 0 ? 'blue' : 'none'}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Admin Panel: Dark-Navy Media / Cards Grid Skeleton.
 */
export function AdminCardsGridSkeleton({
  count = 6,
  columnsClass = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  testId = 'nitrox-skeleton-admin-cards',
}: {
  count?: number;
  columnsClass?: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-label="Loading cards"
      className={`grid ${columnsClass} gap-4`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-[#080E22] border border-[#164BFF]/25 p-4 space-y-3"
        >
          <SkeletonBlock className="h-36 w-full rounded-xl" />
          <SkeletonBlock className="h-4 w-2/3 rounded-md" accent="lime" />
          <SkeletonBlock className="h-3.5 w-full rounded-md" accent="none" />
          <div className="flex items-center justify-between pt-1">
            <SkeletonBlock className="h-7 w-20 rounded-lg" />
            <SkeletonBlock className="h-7 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Admin Panel: Split List + Detail Workbench Skeleton (Orders, Custom Requests, Enquiries, Tasks).
 */
export function AdminSplitWorkbenchSkeleton({
  testId = 'nitrox-skeleton-admin-workbench',
}: {
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      aria-label="Loading workbench"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      <div className="lg:col-span-5 rounded-2xl bg-[#080E22] border border-[#164BFF]/25 p-4 space-y-3">
        <SkeletonBlock className="h-9 w-full rounded-xl" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-xl bg-[#050814]/80 border border-white/10 p-3.5 space-y-2">
            <div className="flex justify-between gap-2">
              <SkeletonBlock className="h-4 w-24 rounded-md" accent="lime" />
              <SkeletonBlock className="h-4 w-20 rounded-md" />
            </div>
            <SkeletonBlock className="h-4 w-3/4 rounded-md" accent="none" />
            <SkeletonBlock className="h-3 w-1/2 rounded-md" accent="none" />
          </div>
        ))}
      </div>
      <div className="lg:col-span-7 rounded-2xl bg-[#080E22] border border-[#164BFF]/25 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="space-y-2">
            <SkeletonBlock className="h-5 w-40 rounded-md" accent="lime" />
            <SkeletonBlock className="h-7 w-64 rounded-lg" />
          </div>
          <SkeletonBlock className="h-9 w-28 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SkeletonBlock className="h-16 rounded-xl" />
          <SkeletonBlock className="h-16 rounded-xl" />
          <SkeletonBlock className="h-16 rounded-xl" />
        </div>
        <SkeletonBlock className="h-40 rounded-xl" accent="none" />
      </div>
    </div>
  );
}

/**
 * Admin Panel: Module Suspense Fallback & Auth Verification Shell.
 */
export function AdminModuleShellSkeleton({
  fullScreen = false,
  testId = 'nitrox-skeleton-admin-shell',
}: {
  fullScreen?: boolean;
  testId?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading NITROX Admin workspace"
      data-testid={testId}
      className={
        fullScreen
          ? 'min-h-screen bg-[#050814] p-6 sm:p-10'
          : 'rounded-2xl bg-[#050814] border border-[#164BFF]/25 p-5 sm:p-6'
      }
    >
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="rounded-xl bg-[#080E22] border border-[#164BFF]/30 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-36 rounded-full" accent="lime" />
            <SkeletonBlock className="h-7 w-64 rounded-lg" />
          </div>
          <SkeletonBlock className="h-9 w-32 rounded-xl" accent="lime" />
        </div>
        <AdminKpiGridSkeleton count={4} testId={`${testId}-kpi`} />
        <AdminTableSkeleton rows={5} columns={4} testId={`${testId}-table`} />
      </div>
    </div>
  );
}
