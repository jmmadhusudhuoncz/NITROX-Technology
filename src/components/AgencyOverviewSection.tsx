import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  Code2,
  Compass,
  Cpu,
  Globe,
  Layers,
  Lock,
  Megaphone,
  Palette,
  ShieldCheck,
  Sparkles,
  Target,
  Terminal,
  TrendingUp,
  Workflow,
  Zap,
} from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';
import { OptimizedImage } from './OptimizedImage';
import { TechnologyIcon } from './TechnologyIcon';
import { useLanguage } from '../context/LanguageContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  AboutAgencySkeleton,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
} from './NitroxSkeletons';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { sanitizeNavigationUrl } from '../utils/securityHardening';
import {
  createDefaultAboutAgencyContent,
  DEFAULT_ABOUT_SHOWCASE_IMAGE,
  getImageObjectPositionClass,
  resolveActiveAboutHeading,
  splitHeadingWithHighlight,
  type AboutAgencyCmsDocument,
  type AboutAgencyContent,
  type AboutIconKey,
} from '../utils/aboutAgencyCms';
import { STUDIO_SECTION_DEFAULT_VISUALS } from '../utils/visualAssetAudit';
import type { TeamMember, WebsiteSectionMedia } from '../types/database';

export interface OverviewDepartmentCardItem {
  id: string;
  short_code: string;
  name: string;
  lead_name: string;
  summary: string;
  core_capabilities: string[];
}

export interface AgencyOverviewSectionProps {
  aboutAgencyCms?: AboutAgencyCmsDocument | null;
  previewContent?: AboutAgencyContent | null;
  isPreview?: boolean;
  aboutHeading?: {
    title: string;
    subtitle: string;
    isCustomTitle: boolean;
  };
  aboutContent?: {
    introduction: string;
    mission: string;
    vision: string;
    whatWeDo: string[];
  };
  aboutSectionMedia?: WebsiteSectionMedia | null;
  aboutSectionMediaUrl?: string | null;
  sectionMedia?: WebsiteSectionMedia[] | null | undefined;
  teamMembers?: TeamMember[];
  departments?: OverviewDepartmentCardItem[];
  onNavigate: (path: string) => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

const ABOUT_ICON_MAP: Record<AboutIconKey, React.ComponentType<{ className?: string }>> = {
  code: Code2,
  cpu: Cpu,
  layers: Layers,
  sparkles: Sparkles,
  trending: TrendingUp,
  shield: ShieldCheck,
  target: Target,
  compass: Compass,
  globe: Globe,
  terminal: Terminal,
  palette: Palette,
  megaphone: Megaphone,
  lock: Lock,
  boxes: Boxes,
  zap: Zap,
  workflow: Workflow,
};

function renderAboutIcon(icon: AboutIconKey, className = 'w-5 h-5') {
  const IconComp = ABOUT_ICON_MAP[icon] || Code2;
  return <IconComp className={className} aria-hidden="true" />;
}

function isCustomAdminSectionImage(media: WebsiteSectionMedia | null | undefined): boolean {
  if (!media || !media.media_url || media.media_type !== 'image') return false;
  const lower = media.media_url.trim().toLowerCase();
  if (
    !lower ||
    lower.includes('about_agency_collaboration') ||
    lower.includes('about_nitrox_lab') ||
    lower.includes('images.unsplash.com') ||
    lower.includes('unsplash.com/photo-')
  ) {
    return false;
  }
  return true;
}

export function AgencyOverviewSection({
  aboutAgencyCms,
  previewContent,
  isPreview = false,
  aboutSectionMedia,
  aboutSectionMediaUrl,
  onNavigate,
  isLoading = false,
  error = null,
  onRetry,
}: AgencyOverviewSectionProps) {
  const { t, languageCode } = useLanguage();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [imageError, setImageError] = useState(false);
  const [activePillarIdx, setActivePillarIdx] = useState(0);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [activeTechFilter, setActiveTechFilter] = useState<string | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const isTabVisible = useDocumentVisibility();
  const [isInViewport, setIsInViewport] = useState(false);

  const isSectionPublished = previewContent
    ? true
    : aboutAgencyCms
    ? aboutAgencyCms.is_published !== false
    : true;

  const content: AboutAgencyContent = useMemo(() => {
    if (previewContent) return previewContent;
    if (aboutAgencyCms?.published_content) return aboutAgencyCms.published_content;
    return createDefaultAboutAgencyContent();
  }, [previewContent, aboutAgencyCms]);

  // Reset image error state whenever Admin switches or replaces showcase image
  useEffect(() => {
    setImageError(false);
  }, [content.showcase_image.url, aboutSectionMediaUrl]);

  useEffect(() => {
    const el = sectionRef.current;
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
  }, []);

  const pillars = useMemo(
    () =>
      content.animated_pillars.length > 0
        ? content.animated_pillars
        : ['Engineering', 'Design', 'Digital Growth.'],
    [content.animated_pillars]
  );

  const motionPaused = prefersReducedMotion || !isInViewport || !isTabVisible;

  useEffect(() => {
    if (motionPaused || pillars.length <= 1) return;
    const timer = window.setInterval(() => {
      setActivePillarIdx((prev) => (prev + 1) % pillars.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [motionPaused, pillars.length]);

  const activeHeading = useMemo(() => resolveActiveAboutHeading(content), [content]);
  const headingParts = useMemo(
    () => splitHeadingWithHighlight(activeHeading.title, activeHeading.highlight_phrase),
    [activeHeading.title, activeHeading.highlight_phrase]
  );

  const visibleDepartments = useMemo(
    () =>
      [...content.departments]
        .filter((d) => d.is_visible)
        .sort((a, b) => a.display_order - b.display_order),
    [content.departments]
  );

  const visibleCapabilities = useMemo(
    () =>
      [...content.capabilities]
        .filter((c) => c.is_visible)
        .sort((a, b) => a.display_order - b.display_order),
    [content.capabilities]
  );

  const showcaseImageUrl = useMemo(() => {
    const cmsUrl = sanitizeImageSrc(content.showcase_image.url);
    if (cmsUrl && cmsUrl !== DEFAULT_ABOUT_SHOWCASE_IMAGE) {
      return cmsUrl;
    }
    if (isCustomAdminSectionImage(aboutSectionMedia)) {
      const legacyUrl =
        sanitizeImageSrc(aboutSectionMediaUrl) ||
        sanitizeImageSrc(aboutSectionMedia?.media_url);
      if (legacyUrl) return legacyUrl;
    }
    if (aboutSectionMedia && aboutSectionMedia.is_published === false) {
      return '';
    }
    return (
      cmsUrl ||
      DEFAULT_ABOUT_SHOWCASE_IMAGE ||
      STUDIO_SECTION_DEFAULT_VISUALS.about_agency ||
      ''
    );
  }, [content.showcase_image.url, aboutSectionMedia, aboutSectionMediaUrl]);

  const overviewLoadState = useSectionLoadState({
    isLoading: Boolean(isLoading) && !previewContent,
    hasData: Boolean(previewContent) || (!isLoading && !error),
    error: previewContent ? null : error,
  });

  if (overviewLoadState === 'pending') {
    return (
      <section
        id={isPreview ? undefined : 'section-about'}
        data-nav-section={isPreview ? undefined : '/about'}
        data-testid={isPreview ? 'about-cms-live-preview' : 'home-section-02-about'}
        className="relative scroll-mt-24 py-16 sm:py-24 bg-[#050814] text-[#FFFFFF] border-t border-[#164BFF]/25"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionPendingPlaceholder minHeightClass="min-h-[420px]" />
        </div>
      </section>
    );
  }

  if (overviewLoadState === 'skeleton') {
    return (
      <section
        id={isPreview ? undefined : 'section-about'}
        data-nav-section={isPreview ? undefined : '/about'}
        data-testid={isPreview ? 'about-cms-live-preview' : 'home-section-02-about'}
        className="relative scroll-mt-24 py-16 sm:py-24 bg-[#050814] text-[#FFFFFF] border-t border-[#164BFF]/25"
      >
        <AboutAgencySkeleton />
      </section>
    );
  }

  if (overviewLoadState === 'error' && onRetry) {
    return (
      <section
        id={isPreview ? undefined : 'section-about'}
        data-nav-section={isPreview ? undefined : '/about'}
        data-testid={isPreview ? 'about-cms-live-preview' : 'home-section-02-about'}
        className="relative scroll-mt-24 py-16 sm:py-24 bg-[#050814] text-[#FFFFFF] border-t border-[#164BFF]/25"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionErrorRetryCard
            title="Unable to Load Agency Overview"
            message={error}
            onRetry={onRetry}
            testId="about-section-error"
          />
        </div>
      </section>
    );
  }

  if (!isSectionPublished && !isPreview) {
    return null;
  }

  const objectPositionClass = getImageObjectPositionClass(
    content.showcase_image.object_position
  );

  const handleClosingCtaClick = () => {
    const href = (content.closing_cta_button_href || '/contact').trim();
    if (href.startsWith('#')) {
      const target = document.getElementById(href.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
        return;
      }
    }
    if (/^https:\/\//i.test(href)) {
      const safeExternal = sanitizeNavigationUrl(href, { allowExternal: true });
      if (safeExternal) {
        window.location.assign(safeExternal);
      }
      return;
    }
    onNavigate(href || '/contact');
  };

  return (
    <section
      ref={sectionRef}
      id={isPreview ? undefined : 'section-about'}
      data-nav-section={isPreview ? undefined : '/about'}
      data-testid={isPreview ? 'about-cms-live-preview' : 'home-section-02-about'}
      className={`relative scroll-mt-24 py-16 sm:py-24 bg-[#050814] text-[#FFFFFF] border-t border-[#164BFF]/25 overflow-hidden ${
        motionPaused ? 'nitrox-about-motion-paused' : ''
      }`}
    >
      {/* Subtle architectural Deep Navy -> Royal Blue radial illumination (no glass blur, no 3D clutter) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 42% at 82% 8%, rgba(22, 75, 255, 0.22) 0%, rgba(5, 8, 20, 0) 70%), radial-gradient(ellipse 46% 36% at 12% 92%, rgba(183, 255, 0, 0.06) 0%, rgba(5, 8, 20, 0) 68%)',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 sm:space-y-16">
        {/* ============================================================== */}
        {/* A. SECTION HEADER                                              */}
        {/* ============================================================== */}
        {content.visibility.show_header && (
          <ScrollReveal className="max-w-4xl space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-8 h-[2px] bg-[#B7FF00]" aria-hidden="true" />
              <span className="font-mono text-xs font-semibold tracking-[0.2em] uppercase text-[#B7FF00]">
                {languageCode === 'en' ? content.section_label : t('about.label')}
              </span>
            </div>

            <h2 className="font-display text-3xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.06] text-[#FFFFFF] text-balance">
              {languageCode === 'en' ? (
                <>
                  {headingParts.before}
                  {headingParts.highlight && (
                    <span className="relative inline-block text-[#B7FF00]">
                      <span>{headingParts.highlight}</span>
                      <span
                        aria-hidden="true"
                        className="nitrox-about-underline block h-[3px] w-full bg-gradient-to-r from-[#B7FF00] via-[#164BFF] to-transparent mt-1 rounded-full"
                      />
                    </span>
                  )}
                  {headingParts.after}
                </>
              ) : (
                t('about.heading')
              )}
            </h2>

            <p className="text-base sm:text-lg text-[#FFFFFF]/80 leading-relaxed max-w-3xl">
              {content.introduction}
            </p>

            {/* Animated Text Highlighting: Engineering • Design • Digital Growth. */}
            {content.visibility.show_pillars_strip && pillars.length > 0 && (
              <div
                data-testid="about-animated-pillars"
                className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[#164BFF]/25"
              >
                {pillars.map((pillar, idx) => {
                  const isHighlighted = prefersReducedMotion || idx === activePillarIdx;
                  return (
                    <React.Fragment key={`${pillar}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => setActivePillarIdx(idx)}
                        className={`relative py-1.5 text-sm sm:text-base font-display font-bold tracking-tight transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] rounded ${
                          isHighlighted
                            ? 'text-[#B7FF00]'
                            : 'text-[#FFFFFF]/65 hover:text-[#FFFFFF]'
                        }`}
                      >
                        <span>{pillar}</span>
                        <span
                          aria-hidden="true"
                          className={`block h-[2px] mt-1 rounded-full transition-transform duration-300 origin-left ${
                            isHighlighted
                              ? 'bg-[#B7FF00] scale-x-100'
                              : 'bg-[#164BFF]/40 scale-x-0'
                          }`}
                        />
                      </button>
                      {idx < pillars.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="text-[#164BFF] font-bold select-none"
                        >
                          •
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </ScrollReveal>
        )}

        {/* ============================================================== */}
        {/* B. MISSION & VISION (2 HORIZONTAL CARDS ON DESKTOP)            */}
        {/* ============================================================== */}
        {content.visibility.show_mission_vision && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <ScrollReveal delayMs={40} className="h-full">
              <article
                data-testid="about-mission-card"
                className="group relative h-full rounded-2xl bg-gradient-to-b from-[#0A1330] to-[#060B1D] border border-[#164BFF]/35 hover:border-[#B7FF00]/65 p-6 sm:p-8 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 active:scale-[0.99] overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="nitrox-about-border-glow pointer-events-none absolute top-0 left-6 right-6 h-[1.5px] bg-gradient-to-r from-transparent via-[#164BFF] to-transparent group-hover:via-[#B7FF00]"
                />
                <div className="flex items-center gap-3.5 mb-4">
                  <div className="w-11 h-11 rounded-xl bg-[#164BFF]/15 border border-[#164BFF]/45 group-hover:bg-[#164BFF] group-hover:border-[#164BFF] flex items-center justify-center text-[#B7FF00] group-hover:text-[#FFFFFF] transition-colors duration-200 shrink-0">
                    <Target className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <span className="block font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[#B7FF00]">
                      Purpose
                    </span>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-[#FFFFFF] tracking-tight">
                      {languageCode === 'en' ? content.mission_title : t('about.missionTitle')}
                    </h3>
                  </div>
                </div>
                <p className="text-sm sm:text-[15px] text-[#FFFFFF]/80 leading-relaxed">
                  {content.mission_text}
                </p>
              </article>
            </ScrollReveal>

            <ScrollReveal delayMs={100} className="h-full">
              <article
                data-testid="about-vision-card"
                className="group relative h-full rounded-2xl bg-gradient-to-b from-[#0A1330] to-[#060B1D] border border-[#164BFF]/35 hover:border-[#B7FF00]/65 p-6 sm:p-8 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 active:scale-[0.99] overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="nitrox-about-border-glow pointer-events-none absolute top-0 left-6 right-6 h-[1.5px] bg-gradient-to-r from-transparent via-[#B7FF00]/70 to-transparent"
                />
                <div className="flex items-center gap-3.5 mb-4">
                  <div className="w-11 h-11 rounded-xl bg-[#B7FF00]/12 border border-[#B7FF00]/40 group-hover:bg-[#B7FF00] group-hover:border-[#B7FF00] flex items-center justify-center text-[#B7FF00] group-hover:text-[#050814] transition-colors duration-200 shrink-0">
                    <Compass className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <span className="block font-mono text-[11px] font-semibold tracking-[0.16em] uppercase text-[#164BFF]">
                      Direction
                    </span>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-[#FFFFFF] tracking-tight">
                      {languageCode === 'en' ? content.vision_title : t('about.visionTitle')}
                    </h3>
                  </div>
                </div>
                <p className="text-sm sm:text-[15px] text-[#FFFFFF]/80 leading-relaxed">
                  {content.vision_text}
                </p>
              </article>
            </ScrollReveal>
          </div>
        )}

        {/* ============================================================== */}
        {/* C. AGENCY IMAGE SHOWCASE + FOUR SPECIALIZED DEPARTMENTS        */}
        {/* ============================================================== */}
        {(content.visibility.show_showcase_image || content.visibility.show_departments) && (
          <ScrollReveal delayMs={60}>
            <div
              data-testid="about-agency-showcase"
              className="rounded-2xl bg-[#070E24] border border-[#164BFF]/40 overflow-hidden"
            >
              {/* Large Admin-Managed Agency Image Panel */}
              {content.visibility.show_showcase_image && content.showcase_image.is_visible && (
                <div className="group relative aspect-[16/9] sm:aspect-[21/9.5] w-full bg-[#050814] overflow-hidden">
                  {showcaseImageUrl && !imageError ? (
                    <OptimizedImage
                      src={showcaseImageUrl}
                      alt={
                        content.showcase_image.alt_text ||
                        'NITROX Technology Agency Showcase'
                      }
                      width={1280}
                      height={720}
                      smoothReveal
                      withSkeleton
                      sizes="(max-width: 768px) 100vw, (max-width: 1280px) 92vw, 1216px"
                      referrerPolicy="no-referrer"
                      onError={() => setImageError(true)}
                      className={`w-full h-full object-cover ${objectPositionClass} transition-transform duration-500 ease-out group-hover:scale-[1.02]`}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B1C54] via-[#070F29] to-[#050814] p-8 text-center">
                      <span className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-[#B7FF00]">
                        NITROX TECHNOLOGY
                      </span>
                      <p className="font-display text-lg sm:text-2xl font-bold text-[#FFFFFF] mt-2">
                        {content.showcase_caption}
                      </p>
                    </div>
                  )}

                  {/* Measured Bottom Contrast Scrim */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/45 to-transparent"
                  />

                  {/* Caption Bar Anchored Over Scrim */}
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="space-y-1">
                      <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7FF00]">
                        Agency Structure
                      </span>
                      <h3 className="font-display text-xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
                        {content.showcase_caption}
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-[#FFFFFF]/75 tabular-nums whitespace-nowrap">
                      {visibleDepartments.length} Specialized{' '}
                      {visibleDepartments.length === 1 ? 'Department' : 'Departments'}
                    </span>
                  </div>
                </div>
              )}

              {/* Four Department Labels Strip */}
              {content.visibility.show_departments && visibleDepartments.length > 0 && (
                <div
                  data-testid="about-departments-strip"
                  className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-[#164BFF]/30 divide-y sm:divide-y-0 sm:divide-x divide-[#164BFF]/25`}
                >
                  {visibleDepartments.map((dept, idx) => {
                    const isSelected = selectedDeptId === dept.id;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        data-testid={`agency-department-card-${idx + 1}`}
                        onClick={() =>
                          setSelectedDeptId((prev) => (prev === dept.id ? null : dept.id))
                        }
                        aria-pressed={isSelected}
                        className={`group text-left p-5 sm:p-6 min-h-[44px] transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B7FF00] ${
                          isSelected
                            ? 'bg-[#164BFF]/20'
                            : 'bg-[#070E24] hover:bg-[#0C173B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="font-mono text-xs font-bold text-[#B7FF00] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors duration-200 ${
                              isSelected
                                ? 'bg-[#B7FF00] border-[#B7FF00] text-[#050814]'
                                : 'bg-[#164BFF]/15 border-[#164BFF]/40 text-[#FFFFFF] group-hover:border-[#B7FF00]/60 group-hover:text-[#B7FF00]'
                            }`}
                          >
                            {renderAboutIcon(dept.icon, 'w-4 h-4')}
                          </span>
                        </div>

                        <h4
                          className={`font-display text-base font-bold leading-snug transition-colors ${
                            isSelected
                              ? 'text-[#B7FF00]'
                              : 'text-[#FFFFFF] group-hover:text-[#B7FF00]'
                          }`}
                        >
                          {dept.name}
                        </h4>

                        {dept.description && (
                          <p className="text-xs sm:text-[13px] text-[#FFFFFF]/72 leading-relaxed mt-2">
                            {dept.description}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </ScrollReveal>
        )}

        {/* ============================================================== */}
        {/* D. AGENCY CAPABILITIES (4 ARCHITECTURAL ROWS + TECH CHIPS)     */}
        {/* ============================================================== */}
        {content.visibility.show_capabilities && visibleCapabilities.length > 0 && (
          <ScrollReveal delayMs={80}>
            <div data-testid="about-capabilities-panel" className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="block font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#B7FF00]">
                    {t('about.capabilitiesHeading')}
                  </span>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
                    {languageCode === 'en' ? 'Core Delivery Disciplines' : t('about.capabilitiesHeading')}
                  </h3>
                </div>
                {activeTechFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveTechFilter(null)}
                    className="self-start md:self-auto px-3.5 py-2 rounded-lg bg-[#164BFF]/20 hover:bg-[#164BFF]/35 border border-[#164BFF]/50 text-xs font-mono font-semibold text-[#FFFFFF] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Showing: {activeTechFilter} · Clear Filter
                  </button>
                )}
              </div>

              {/* Four Structured Capability Rows */}
              <div className="rounded-2xl border border-[#164BFF]/35 bg-[#070E24] divide-y divide-[#164BFF]/25 overflow-hidden">
                {visibleCapabilities.map((cap, idx) => {
                  const matchesFilter =
                    !activeTechFilter ||
                    cap.technologies.some(
                      (t) => t.toLowerCase() === activeTechFilter.toLowerCase()
                    );
                  return (
                    <div
                      key={cap.id}
                      data-testid={`about-capability-row-${idx + 1}`}
                      className={`grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start lg:items-center px-5 sm:px-7 py-6 transition-[opacity,background-color] duration-200 ${
                        matchesFilter
                          ? 'opacity-100 hover:bg-[#0B1536]'
                          : 'opacity-40 hover:opacity-75'
                      }`}
                    >
                      {/* Column 1: Index + Icon + Title */}
                      <div className="lg:col-span-4 flex items-center gap-4 min-w-0">
                        <span className="font-mono text-xs font-bold text-[#B7FF00] tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-[#164BFF]/18 border border-[#164BFF]/45 flex items-center justify-center text-[#FFFFFF] shrink-0">
                          {renderAboutIcon(cap.icon, 'w-5 h-5')}
                        </div>
                        <h4 className="font-display text-base sm:text-lg font-bold text-[#FFFFFF] tracking-tight">
                          {cap.title}
                        </h4>
                      </div>

                      {/* Column 2: Concrete Description */}
                      <p className="lg:col-span-5 text-sm text-[#FFFFFF]/78 leading-relaxed">
                        {cap.description}
                      </p>

                      {/* Column 3: Row Technologies */}
                      <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-2">
                        {cap.technologies.map((tech) => {
                          const isSelectedTech =
                            activeTechFilter?.toLowerCase() === tech.toLowerCase();
                          return (
                            <button
                              key={`${cap.id}-${tech}`}
                              type="button"
                              onClick={() =>
                                setActiveTechFilter((prev) =>
                                  prev?.toLowerCase() === tech.toLowerCase()
                                    ? null
                                    : tech
                                )
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                                isSelectedTech
                                  ? 'bg-[#B7FF00] text-[#050814] border-[#B7FF00] font-bold'
                                  : 'bg-[#050814] text-[#FFFFFF]/85 border-[#164BFF]/40 hover:border-[#B7FF00]/70 hover:text-[#FFFFFF]'
                              }`}
                            >
                              <TechnologyIcon name={tech} size={13} />
                              <span>{tech}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Verified Technology Stack Filter Strip */}
              {content.visibility.show_tech_chips && content.technologies.length > 0 && (
                <div
                  data-testid="about-technologies-bar"
                  className="pt-2 flex flex-wrap items-center gap-2.5"
                >
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FFFFFF]/55 mr-2">
                    Core Stack
                  </span>
                  {content.technologies.map((tech) => {
                    const isSelected =
                      activeTechFilter?.toLowerCase() === tech.toLowerCase();
                    return (
                      <button
                        key={tech}
                        type="button"
                        onClick={() =>
                          setActiveTechFilter((prev) =>
                            prev?.toLowerCase() === tech.toLowerCase() ? null : tech
                          )
                        }
                        aria-pressed={isSelected}
                        className={`inline-flex items-center gap-2 px-3 py-2 min-h-[36px] rounded-lg border text-xs font-mono transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                          isSelected
                            ? 'bg-[#164BFF] border-[#B7FF00] text-[#FFFFFF] font-bold'
                            : 'bg-[#080F26] border-[#164BFF]/35 text-[#FFFFFF]/88 hover:border-[#B7FF00]/70 hover:text-[#B7FF00]'
                        }`}
                      >
                        <TechnologyIcon name={tech} size={14} />
                        <span>{tech}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </ScrollReveal>
        )}

        {/* ============================================================== */}
        {/* E. CLOSING CTA                                                 */}
        {/* ============================================================== */}
        {content.visibility.show_closing_cta && (
          <ScrollReveal delayMs={100}>
            <div
              data-testid="about-closing-cta"
              className="rounded-2xl bg-gradient-to-r from-[#0A1436] via-[#112A75] to-[#081029] border border-[#164BFF]/55 px-6 sm:px-10 py-8 sm:py-9 flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="space-y-1.5 max-w-2xl">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FFFFFF] text-balance">
                  {content.closing_cta_title}
                </h3>
                {content.closing_cta_subtitle && (
                  <p className="text-sm sm:text-[15px] text-[#FFFFFF]/80 leading-relaxed">
                    {content.closing_cta_subtitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                data-testid="about-closing-cta-btn"
                onClick={handleClosingCtaClick}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[44px] rounded-xl bg-[#B7FF00] hover:bg-[#FFFFFF] text-[#050814] font-display text-sm font-extrabold tracking-wide whitespace-nowrap shrink-0 transition-[transform,background-color] duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]"
              >
                <span>
                  {languageCode === 'en'
                    ? content.closing_cta_button_label
                    : t('about.ctaOrder')}
                </span>
                <ArrowRight className="w-4 h-4 nitrox-rtl-flip" aria-hidden="true" />
              </button>
            </div>
          </ScrollReveal>
        )}
      </div>
    </section>
  );
}
