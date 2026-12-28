import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { Project, CarouselSettings } from '../types/database';
import {
  computeCoverflowStyle,
  getNextCoverflowIndex,
  stepCoverflowIndex,
  type CarouselDirection,
} from '../utils/coverflowMath';
import { BASELINE_CAROUSEL_SETTINGS } from '../data/baselineShowcase';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import { useSite } from '../context/SiteContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { resolveFeaturedProjectFallbackCovers } from '../utils/websiteMediaCms';
import { TechnologyIcon } from './TechnologyIcon';
import { OptimizedImage } from './OptimizedImage';

interface ProjectCoverflowCarouselProps {
  projects: Project[];
  settings?: CarouselSettings;
  onSelectProject: (slug: string) => void;
  variant?: 'dark' | 'light';
  showToolbarControls?: boolean;
}

export function ProjectCoverflowCarousel({
  projects,
  settings = BASELINE_CAROUSEL_SETTINGS,
  onSelectProject,
  variant = 'dark',
  showToolbarControls = true,
}: ProjectCoverflowCarouselProps) {
  const { sectionMedia } = useSite();
  const fallbackCovers = React.useMemo(
    () => resolveFeaturedProjectFallbackCovers(sectionMedia),
    [sectionMedia]
  );
  const total = projects.length;
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(settings.autoplay ?? true);
  const [isHovered, setIsHovered] = useState(false);
  const [isInViewport, setIsInViewport] = useState(true);
  const reducedMotion = usePrefersReducedMotion();
  const isTabVisible = useDocumentVisibility();
  const isMobile = useIsMobileViewport();
  const [direction, setDirection] = useState<CarouselDirection>(
    settings.direction || 'ltr'
  );
  const [speedMs, setSpeedMs] = useState<number>(settings.speed_ms || 4200);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);

  // Keep activeIndex in bounds when filtered projects change
  useEffect(() => {
    if (total > 0 && activeIndex >= total) {
      setActiveIndex(0);
    }
  }, [total, activeIndex]);

  // Stop animation automatically when off-screen using IntersectionObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => stepCoverflowIndex(prev, -1, total));
  }, [total]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => stepCoverflowIndex(prev, 1, total));
  }, [total]);

  useEffect(() => {
    if (!isPlaying || total <= 1 || reducedMotion || !isInViewport || !isTabVisible) return;
    if ((settings.pause_on_hover ?? true) && isHovered) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => getNextCoverflowIndex(prev, total, direction));
    }, Math.max(2000, speedMs));

    return () => window.clearInterval(timer);
  }, [
    isPlaying,
    isHovered,
    isInViewport,
    isTabVisible,
    reducedMotion,
    total,
    direction,
    speedMs,
    settings.pause_on_hover,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    } else if (e.key === ' ') {
      e.preventDefault();
      setIsPlaying((p) => !p);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    dragStartXRef.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragStartXRef.current === null) return;
    const deltaX = e.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (Math.abs(deltaX) > 40) {
      if (deltaX > 0) {
        handlePrev();
      } else {
        handleNext();
      }
    }
  };

  if (total === 0) return null;

  const isDark = variant === 'dark';

  return (
    <div
      ref={containerRef}
      data-testid="project-3d-orbital-carousel"
      className="relative select-none outline-none"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      aria-roledescription="carousel"
      aria-label="3D Orbital Rotating Project Carousel"
    >
      {/* Top Interactive Controls Bar */}
      <div
        className={`flex flex-wrap items-center gap-3 mb-5 px-1 ${
          showToolbarControls ? 'justify-between' : 'justify-end'
        }`}
      >
        {showToolbarControls && (
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B7FF00] shadow-[0_0_10px_rgba(183,255,0,0.75)]" />
            <span
              className={`text-xs font-mono font-bold tracking-wider uppercase ${
                isDark ? 'text-white/90' : 'text-[#164BFF]'
              }`}
            >
              3D ORBITAL PROJECT CAROUSEL · {activeIndex + 1} / {total} · DRAG OR SWIPE TO ROTATE
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {showToolbarControls && (
            <>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? 'Pause Carousel' : 'Resume Carousel'}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#081232] border-[#164BFF]/50 text-white hover:border-[#B7FF00]'
                    : 'bg-[#FFFFFF] border-[#050814]/15 text-[#050814] hover:border-[#164BFF]'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#B7FF00]" />
                    <span>Pause Orbit</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-[#B7FF00]" />
                    <span>Auto Rotate</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDirection((d) => (d === 'ltr' ? 'rtl' : 'ltr'))}
                title="Toggle Orbital Rotation Direction"
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-mono font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#081232] border-[#164BFF]/50 text-white hover:border-[#B7FF00]'
                    : 'bg-[#FFFFFF] border-[#050814]/15 text-[#050814] hover:border-[#164BFF]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#B7FF00]" />
                <span>{direction === 'ltr' ? 'L→R' : 'R→L'}</span>
              </button>

              <select
                aria-label="Carousel Autoplay Speed"
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold border focus:outline-none ${
                  isDark
                    ? 'bg-[#081232] border-[#164BFF]/50 text-white focus:border-[#B7FF00]'
                    : 'bg-[#FFFFFF] border-[#050814]/15 text-[#050814] focus:border-[#164BFF]'
                }`}
              >
                <option value={3000}>Fast (3.0s)</option>
                <option value={4500}>Smooth (4.5s)</option>
                <option value={6500}>Slow (6.5s)</option>
              </select>
            </>
          )}

          <div className="flex items-center gap-1.5 ml-1">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous Project Card"
              data-testid="carousel-prev-btn"
              className="w-9 h-9 rounded-full bg-[#164BFF] hover:bg-[#B7FF00] text-white hover:text-[#050814] flex items-center justify-center transition-colors shadow-md cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next Project Card"
              data-testid="carousel-next-btn"
              className="w-9 h-9 rounded-full bg-[#164BFF] hover:bg-[#B7FF00] text-white hover:text-[#050814] flex items-center justify-center transition-colors shadow-md cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 3D Orbital Perspective Stage (Displays 3 cards side-by-side on desktop) */}
      <div
        className="relative w-full h-[450px] sm:h-[480px] flex items-center justify-center overflow-hidden py-4"
        style={{
          perspective: `${settings.perspective_px || 1400}px`,
        }}
      >
        {/* Ambient Royal Blue & Neon Lime Orbital Ring Floor Glow (radial gradient, no CSS blur pass) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[460px] sm:w-[760px] h-32 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(22,75,255,0.22) 0%, rgba(183,255,0,0.14) 42%, rgba(5,8,20,0) 72%)',
          }}
        />

        {projects.map((project, index) => {
          const style = computeCoverflowStyle(index, activeIndex, total, {
            isMobile,
            spacingPx: isMobile ? 190 : 330,
            maxVisibleOffset: 2,
          });
          const numberLabel = String(index + 1).padStart(2, '0');
          const safeCover =
            sanitizeImageSrc(project.cover_image) ||
            (fallbackCovers.length > 0
              ? fallbackCovers[index % fallbackCovers.length]
              : '') ||
            '';
          const liveDemoHref = project.live_url
            ? sanitizeSafeUrl(project.live_url)
            : '';
          const hasValidLiveDemo = Boolean(
            liveDemoHref && liveDemoHref.startsWith('http')
          );

          return (
            <article
              key={project.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${numberLabel} ${project.name}`}
              data-testid={`project-showcase-card-${project.slug}`}
              data-active-slide={style.isActive ? 'true' : 'false'}
              onClick={() => {
                if (style.isActive) {
                  onSelectProject(project.slug);
                } else {
                  setActiveIndex(index);
                }
              }}
              className={`absolute w-[285px] sm:w-[360px] lg:w-[390px] h-[415px] sm:h-[440px] rounded-[28px] transition-[transform,opacity,border-color,box-shadow] duration-500 ease-out cursor-pointer flex flex-col justify-between overflow-hidden ${
                style.isActive
                  ? 'border-2 border-[#B7FF00] shadow-[0_28px_70px_rgba(22,75,255,0.55)] bg-gradient-to-b from-[#0C1D54] via-[#081338] to-[#050814]'
                  : 'border border-[#164BFF]/45 shadow-[0_18px_40px_rgba(5,8,20,0.75)] bg-[#070F2B]/95 hover:border-[#B7FF00]/70'
              }`}
              style={{
                transform: `translate3d(${style.translateX}px, 0px, ${style.translateZ}px) rotateY(${style.rotateY}deg) scale(${style.scale})`,
                opacity: style.opacity,
                zIndex: style.zIndex,
                pointerEvents: style.isVisible ? 'auto' : 'none',
                transformStyle: 'preserve-3d',
                willChange: style.isVisible ? 'transform' : 'auto',
              }}
            >
              {/* Top Thumbnail & Badges */}
              <div>
                <div className="relative h-44 sm:h-48 w-full overflow-hidden bg-[#050814] border-b border-white/10">
                  {safeCover ? (
                    <OptimizedImage
                      src={safeCover}
                      alt={project.name}
                      width={780}
                      height={440}
                      smoothReveal
                      sizes="(max-width: 640px) 285px, 390px"
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B173D] via-[#070E24] to-[#050814] px-4 text-center">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#B7FF00]/75">
                        NITROX Showcase
                      </span>
                      <span className="font-display text-sm font-bold text-white/80 mt-1 line-clamp-1">
                        {project.name}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/25 to-transparent" />

                  {/* Category + Project Status Badges */}
                  <div className="absolute top-3 inset-x-3.5 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#164BFF] text-white font-mono text-[10px] font-extrabold uppercase tracking-wider shadow-sm truncate max-w-[190px]">
                      {project.category_name || 'Agency Project'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#B7FF00] text-[#050814] font-mono text-[10px] font-extrabold uppercase shadow-sm">
                      {project.status || 'Completed'}
                    </span>
                  </div>

                  {/* Ordinal Badge + Video Indicator */}
                  <div className="absolute bottom-2.5 inset-x-3.5 flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[#050814]/85 border border-white/15 font-mono text-[10px] font-extrabold text-[#B7FF00]">
                      #{numberLabel}
                    </span>
                    {project.video_url && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#050814]/85 border border-[#164BFF]/60 text-[10px] font-bold text-[#B7FF00]">
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Video Demo</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Project Name, Short Description & Technologies */}
                <div className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                      {project.name}
                    </h3>
                    {style.isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-[#B7FF00]/15 border border-[#B7FF00]/50 text-[#B7FF00] font-mono text-[9px] font-extrabold uppercase shrink-0">
                        Active
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-white/75 line-clamp-2 leading-relaxed">
                    {project.summary || project.description || project.tagline}
                  </p>

                  {project.tech_stack && project.tech_stack.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {project.tech_stack.slice(0, 4).map((tech) => (
                        <span
                          key={tech}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.07] border border-white/12 text-[10px] font-semibold text-white/90"
                        >
                          <TechnologyIcon name={tech} size={10} colored />
                          <span>{tech}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Footer: View Details + Live Demo (when available) */}
              <div className="px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#050814]/80 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectProject(project.slug);
                  }}
                  data-testid={`carousel-view-details-${project.slug}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#164BFF] hover:bg-[#B7FF00] text-white hover:text-[#050814] text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <span>View Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {hasValidLiveDemo ? (
                  <a
                    href={liveDemoHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    data-testid={`carousel-live-demo-${project.slug}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors"
                  >
                    <span>Live Demo</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectProject(project.slug);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/15 text-white/85 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <span>Case Study</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Orbital Pagination Indicators */}
      <div className="flex items-center justify-center gap-2 mt-3">
        {projects.map((p, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Select project ${idx + 1}: ${p.name}`}
              className={`h-2.5 rounded-full transition-[width,background-color] duration-200 cursor-pointer ${
                active
                  ? 'w-8 bg-[#B7FF00] shadow-[0_0_12px_rgba(183,255,0,0.65)]'
                  : 'w-2.5 bg-white/25 hover:bg-[#164BFF]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
