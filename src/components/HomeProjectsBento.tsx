import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Layers,
  Play,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import type {
  Project,
  ProjectCategory,
  WebsiteSectionMedia,
} from '../types/database';
import { OptimizedImage } from './OptimizedImage';
import { OptimizedVideo } from './OptimizedVideo';
import { TechnologyIcon } from './TechnologyIcon';
import { ScrollReveal } from './ScrollReveal';
import { useLanguage } from '../context/LanguageContext';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import {
  computeAsymmetricProjectCardLayout,
  filterPublicProjectsByCategory,
  getActiveProjectFilterCategories,
  PROJECT_STATUS_META,
  resolveProjectCategoryLabel,
  resolveVerifiedExternalLink,
} from '../utils/projectShowcase';

import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ProjectGridSkeleton,
} from './NitroxSkeletons';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';

interface HomeProjectsBentoProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  sectionMedia?: WebsiteSectionMedia[];
  headingTitle?: string;
  isCustomTitle?: boolean;
  headingSubtitle?: string;
  onNavigate: (path: string) => void;
  showAllProjectsCta?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function HomeProjectsBento({
  projects,
  projectCategories = [],
  headingTitle,
  isCustomTitle = false,
  headingSubtitle,
  onNavigate,
  showAllProjectsCta = true,
  isLoading = false,
  error = null,
  onRetry,
}: HomeProjectsBentoProps) {
  const { t, languageCode } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<string>('All Projects');
  const [activeVideoProjectId, setActiveVideoProjectId] = useState<string | null>(null);
  const loadState = useSectionLoadState({
    isLoading,
    hasData: !isLoading && projects.length > 0,
    error,
  });

  const activeCategories = useMemo(
    () => getActiveProjectFilterCategories(projects, projectCategories),
    [projects, projectCategories]
  );

  // Keep selectedCategory valid if live CMS updates remove a category
  const effectiveCategory = useMemo(() => {
    if (activeCategories.some((c) => c.name === selectedCategory)) {
      return selectedCategory;
    }
    return 'All Projects';
  }, [activeCategories, selectedCategory]);

  const filteredProjects = useMemo(
    () => filterPublicProjectsByCategory(projects, effectiveCategory, projectCategories),
    [projects, effectiveCategory, projectCategories]
  );

  const getProjectCover = (project: Project): string | null => {
    const direct = sanitizeImageSrc(project.cover_image);
    if (direct) return direct;
    const poster = sanitizeImageSrc(project.video_poster_url);
    if (poster) return poster;
    const galleryFirst = Array.isArray(project.gallery_images)
      ? sanitizeImageSrc(project.gallery_images[0])
      : null;
    if (galleryFirst) return galleryFirst;
    return null;
  };

  const getDirectVideoUrl = (project: Project): string | null => {
    const direct =
      typeof project.video_url === 'string' && project.video_url.trim()
        ? project.video_url.trim()
        : null;
    if (direct) return direct;
    if (Array.isArray(project.video_urls) && project.video_urls[0]?.trim()) {
      return project.video_urls[0].trim();
    }
    return null;
  };

  const resolvedSubtitle =
    languageCode !== 'en'
      ? t('projects.subtitle')
      : headingSubtitle && headingSubtitle.trim() && !headingSubtitle.includes('3D Coverflow')
      ? headingSubtitle
      : t('projects.subtitle');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-9">
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-2.5 text-xs font-mono text-white/70">
            <span className="font-bold text-[#B7FF00]">
              {languageCode === 'en' ? '03' : ''}
            </span>
            {languageCode === 'en' && <span aria-hidden="true">/</span>}
            <span className="tracking-wide text-white/85">
              {languageCode === 'en' ? 'NITROX TECHNOLOGY WORK' : t('projects.label')}
            </span>
          </div>

          <h2 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight text-white leading-[1.08] text-balance">
            {languageCode !== 'en' ? (
              t('projects.heading')
            ) : isCustomTitle && headingTitle && headingTitle.trim() ? (
              headingTitle
            ) : (
              <>
                Featured <span className="text-[#B7FF00]">Projects</span>
              </>
            )}
          </h2>

          <p className="text-sm sm:text-base text-white/75 leading-relaxed max-w-xl">
            {resolvedSubtitle}
          </p>
        </div>

        {showAllProjectsCta && (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/projects')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#164BFF] hover:bg-[#2456FF] text-white text-xs sm:text-sm font-bold whitespace-nowrap transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
            >
              <span>{t('projects.browseLibrary')}</span>
              <ArrowUpRight className="w-4 h-4 text-[#B7FF00]" />
            </button>
          </div>
        )}
      </div>

      {/* Category Filter Bar — Displays ONLY Categories Containing Published Projects */}
      {loadState === 'ready' && activeCategories.length > 1 && (
        <div className="flex items-center justify-between gap-4 border-y border-white/10 py-3.5 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Filter projects by category"
            className="inline-flex items-center gap-1.5 min-w-max"
          >
            {activeCategories.map((cat) => {
              const active = cat.name === effectiveCategory;
              return (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedCategory(cat.name);
                    setActiveVideoProjectId(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                    active
                      ? 'bg-[#B7FF00] text-[#050814] font-bold'
                      : 'bg-white/[0.04] text-white/75 hover:text-white hover:bg-white/[0.09] border border-white/10'
                  }`}
                >
                  <span>
                    {cat.name === 'All Projects' ? t('projects.allProjects') : cat.name}
                  </span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[#050814]/75' : 'text-white/45'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Independent Section Loading / Empty / Retry / Ready States */}
      {loadState === 'pending' ? (
        <SectionPendingPlaceholder minHeightClass="min-h-[480px]" />
      ) : loadState === 'skeleton' ? (
        <ProjectGridSkeleton count={4} includeFilterBar testId="nitrox-skeleton-home-projects" />
      ) : loadState === 'error' && onRetry ? (
        <SectionErrorRetryCard
          title="Could not load featured projects"
          message={error}
          onRetry={onRetry}
          variant="dark"
          testId="home-projects-error"
        />
      ) : loadState === 'empty' ? (
        <SectionEmptyCard
          title="No published projects available yet"
          description="Published agency showcase projects will appear here as soon as they are released."
          variant="dark"
          testId="home-projects-empty"
        />
      ) : filteredProjects.length > 0 ? (
        <div
          data-testid="featured-projects-asymmetric-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-stretch"
        >
          {filteredProjects.map((project, idx) => {
            const layout = computeAsymmetricProjectCardLayout(idx, filteredProjects.length);
            const coverUrl = getProjectCover(project);
            const videoUrl = getDirectVideoUrl(project);
            const isPlayingVideo = activeVideoProjectId === project.id && Boolean(videoUrl);
            const categoryLabel = resolveProjectCategoryLabel(project, projectCategories);
            const statusMeta = PROJECT_STATUS_META[project.status] || {
              label: 'Completed',
              toneClass: 'text-[#B7FF00]',
            };
            const liveUrl =
              resolveVerifiedExternalLink(project.live_url) ||
              resolveVerifiedExternalLink(project.demo_url) ||
              resolveVerifiedExternalLink(project.demo_preview_url);
            const techList = Array.isArray(project.tech_stack) ? project.tech_stack : [];
            const maxVisibleTech = layout.isWide ? 6 : 4;

            return (
              <ScrollReveal
                key={project.id}
                delayMs={(idx % 3) * 40}
                className={`${layout.gridSpanClass} h-full min-w-0`}
              >
                <article
                  data-testid={`featured-project-card-${project.slug}`}
                  className="group relative h-full rounded-[22px] bg-[#0A1128] border border-white/12 hover:border-[#164BFF] overflow-hidden flex flex-col justify-between transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 shadow-[0_16px_44px_rgba(5,8,20,0.45)]"
                >
                  <div className="flex flex-col flex-1">
                    {/* Project Thumbnail / Optional On-Demand Video Preview */}
                    <div
                      onClick={() => onNavigate(`/projects/${project.slug}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onNavigate(`/projects/${project.slug}`);
                        }
                      }}
                      aria-label={`Open ${project.name} project details`}
                      className={`relative w-full overflow-hidden bg-[#070D20] cursor-pointer ${layout.aspectClass}`}
                    >
                      {isPlayingVideo && videoUrl ? (
                        <OptimizedVideo
                          src={videoUrl}
                          poster={coverUrl || undefined}
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : coverUrl ? (
                        <OptimizedImage
                          src={coverUrl}
                          alt={`${project.name} thumbnail`}
                          smoothReveal
                          withSkeleton
                          width={layout.isWide ? 760 : 480}
                          height={layout.isWide ? 428 : 300}
                          referrerPolicy="no-referrer"
                          sizes={
                            layout.isWide
                              ? '(max-width: 768px) 100vw, (max-width: 1280px) 60vw, 760px'
                              : '(max-width: 768px) 100vw, (max-width: 1280px) 45vw, 480px'
                          }
                          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B173D] via-[#070D22] to-[#050814] p-6 text-center">
                          <Layers className="w-9 h-9 text-[#164BFF] mb-2" />
                          <span className="font-display text-sm font-bold text-white/80">
                            {project.name}
                          </span>
                        </div>
                      )}

                      {/* Subtle bottom gradient for clean seam into card body */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0A1128] via-[#0A1128]/35 to-transparent"
                      />

                      {/* On-Demand Video Preview Toggle (only if Admin provided a video) */}
                      {videoUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveVideoProjectId((prev) =>
                              prev === project.id ? null : project.id
                            );
                          }}
                          aria-label={
                            isPlayingVideo
                              ? `Stop video preview for ${project.name}`
                              : `Play video preview for ${project.name}`
                          }
                          className="absolute top-3.5 right-3.5 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814]/90 hover:bg-[#164BFF] border border-white/20 text-white text-[11px] font-semibold md:backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                        >
                          {isPlayingVideo ? (
                            <>
                              <Square className="w-3 h-3 fill-[#B7FF00] text-[#B7FF00]" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 fill-[#B7FF00] text-[#B7FF00]" />
                              <span>{t('projects.preview')}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="p-5 sm:p-6 flex flex-col flex-1 space-y-3">
                      {/* Clean Unboxed Metadata Line (Category · Status · Year) */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-white/60">
                        <span className="text-[#B7FF00] font-semibold">{categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className={statusMeta.toneClass}>{statusMeta.label}</span>
                        {(project.completion_date || project.release_year) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {project.completion_date || project.release_year}
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-snug">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/projects/${project.slug}`)}
                          className="text-left hover:text-[#B7FF00] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                        >
                          {project.name}
                        </button>
                      </h3>

                      <p className="text-xs sm:text-sm text-white/75 leading-relaxed line-clamp-2">
                        {project.summary || project.tagline}
                      </p>

                      {/* Clean Unboxed Technology Stack List */}
                      {techList.length > 0 && (
                        <div className="pt-2 mt-auto flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] font-medium text-white/80">
                          {techList.slice(0, maxVisibleTech).map((tech) => (
                            <span
                              key={tech}
                              className="inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <TechnologyIcon name={tech} size={13} />
                              <span>{tech}</span>
                            </span>
                          ))}
                          {techList.length > maxVisibleTech && (
                            <span className="font-mono text-white/50 tabular-nums">
                              +{techList.length - maxVisibleTech} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="px-5 sm:px-6 py-4 border-t border-white/10 bg-[#070D20]/80 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/projects/${project.slug}`)}
                      data-testid={`view-project-details-${project.slug}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#2456FF] text-white text-xs font-bold whitespace-nowrap transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                    >
                      <span>{t('projects.viewDetails')}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#B7FF00] nitrox-rtl-flip" />
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {liveUrl && (
                        <a
                          href={liveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-white/90 text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          <span>{t('projects.liveDemo')}</span>
                          <ExternalLink className="w-3 h-3 text-[#B7FF00]" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate(`/projects/${project.slug}?customize=1`)}
                        aria-label={`Customize ${project.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B7FF00]/12 hover:bg-[#B7FF00] border border-[#B7FF00]/40 text-[#B7FF00] hover:text-[#050814] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{t('projects.customize')}</span>
                      </button>
                    </div>
                  </div>
                </article>
              </ScrollReveal>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#0A1128] border border-white/12 p-10 text-center space-y-3">
          <p className="text-sm font-bold text-white">
            No published projects found in this category.
          </p>
          <button
            type="button"
            onClick={() => setSelectedCategory('All Projects')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B7FF00] text-[#050814] text-xs font-bold cursor-pointer"
          >
            <span>Show All Projects</span>
          </button>
        </div>
      )}
    </div>
  );
}
