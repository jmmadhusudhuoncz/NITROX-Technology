import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Github,
  Layers,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { OptimizedImage } from '../components/OptimizedImage';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  ProjectGridSkeleton,
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import {
  computeAsymmetricProjectCardLayout,
  filterPublicProjectsByCategory,
  getActiveProjectFilterCategories,
  isPubliclyVisibleProject,
  PROJECT_STATUS_META,
  resolveProjectCategoryLabel,
  resolveVerifiedExternalLink,
} from '../utils/projectShowcase';

interface PortfolioPageProps {
  onNavigate: (path: string) => void;
}

export function PortfolioPage({ onNavigate }: PortfolioPageProps) {
  const {
    projects,
    projectCategories,
    demoProjects,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Projects');

  const visibleProjects = useMemo(
    () =>
      projects
        .filter(isPubliclyVisibleProject)
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
    [projects]
  );

  const activeCategories = useMemo(
    () => getActiveProjectFilterCategories(visibleProjects, projectCategories),
    [visibleProjects, projectCategories]
  );

  const effectiveCategory = useMemo(
    () =>
      activeCategories.some((c) => c.name === selectedCategory)
        ? selectedCategory
        : 'All Projects',
    [activeCategories, selectedCategory]
  );

  const filteredProjects = useMemo(() => {
    const byCategory = filterPublicProjectsByCategory(
      visibleProjects,
      effectiveCategory,
      projectCategories
    );
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byCategory;
    return byCategory.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.summary || '').toLowerCase().includes(q) ||
        resolveProjectCategoryLabel(p, projectCategories).toLowerCase().includes(q) ||
        (p.tech_stack || []).some((t) => t.toLowerCase().includes(q))
    );
  }, [visibleProjects, effectiveCategory, projectCategories, searchQuery]);

  const portfolioLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && visibleProjects.length > 0,
    error: dataError,
  });

  const publishedDemos = useMemo(
    () =>
      demoProjects.filter((d) => {
        if (!d.is_published) return false;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          d.title.toLowerCase().includes(q) ||
          (d.short_description || '').toLowerCase().includes(q) ||
          (d.technologies || []).some((t) => t.toLowerCase().includes(q))
        );
      }),
    [demoProjects, searchQuery]
  );

  return (
    <div className="min-h-screen bg-[#050814] text-white py-12 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Clean Modern Corporate Header (No 3D Coverflow) */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/10 pb-8">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2.5 text-xs font-mono text-white/70">
              <span className="font-bold text-[#B7FF00]">NITROX TECHNOLOGY</span>
              <span aria-hidden="true">/</span>
              <span>PROJECT ARCHIVE</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06] text-balance">
              Featured <span className="text-[#B7FF00]">Projects</span>
            </h1>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed">
              Explore our work, development expertise and creative solutions. Click any project
              for complete development breakdowns, galleries, demos, and customization requests.
            </p>
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#B7FF00]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects or technology..."
              aria-label="Search Projects"
              className="w-full pl-11 pr-4 py-3 rounded-xl text-sm bg-[#0A1128] border border-white/15 text-white placeholder-white/50 focus:outline-none focus:border-[#164BFF] focus:ring-2 focus:ring-[#164BFF]/40 transition-colors"
            />
          </div>
        </div>

        {portfolioLoadState === 'pending' ? (
          <SectionPendingPlaceholder minHeightClass="min-h-[520px]" />
        ) : portfolioLoadState === 'skeleton' ? (
          <ProjectGridSkeleton count={6} testId="portfolio-projects-skeleton" />
        ) : portfolioLoadState === 'error' ? (
          <SectionErrorRetryCard
            title="Unable to Load Projects"
            message={dataError || 'Could not retrieve project records from Supabase.'}
            onRetry={() => void refreshBundle()}
            testId="portfolio-projects-error"
          />
        ) : portfolioLoadState === 'empty' ? (
          <SectionEmptyCard
            title="No Published Projects Yet"
            description="Published agency case studies and interactive project builds will appear here once added."
            testId="portfolio-projects-empty"
          />
        ) : (
          <>
            {/* Category Filter Tabs (Only Categories Containing Published Projects) */}
            {activeCategories.length > 1 && (
              <div className="overflow-x-auto pb-1">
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
                        onClick={() => setSelectedCategory(cat.name)}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B7FF00] text-[#050814] font-bold'
                            : 'bg-[#0A1128] text-white/75 hover:text-white border border-white/12 hover:border-[#164BFF]'
                        }`}
                      >
                        <span>{cat.name}</span>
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

            {/* Asymmetric Project Grid */}
            {filteredProjects.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-stretch">
            {filteredProjects.map((project, idx) => {
              const layout = computeAsymmetricProjectCardLayout(idx, filteredProjects.length);
              const coverUrl =
                sanitizeImageSrc(project.cover_image) ||
                sanitizeImageSrc(project.video_poster_url) ||
                (Array.isArray(project.gallery_images)
                  ? sanitizeImageSrc(project.gallery_images[0])
                  : null);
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

              return (
                <ScrollReveal
                  key={project.id}
                  delayMs={(idx % 3) * 40}
                  className={`${layout.gridSpanClass} h-full min-w-0`}
                >
                  <article className="group h-full rounded-[22px] bg-[#0A1128] border border-white/12 hover:border-[#164BFF] overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-1">
                    <div className="flex flex-col flex-1">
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
                        className={`relative w-full overflow-hidden bg-[#070D20] cursor-pointer ${layout.aspectClass}`}
                      >
                        {coverUrl ? (
                          <OptimizedImage
                            src={coverUrl}
                            alt={`${project.name} thumbnail`}
                            smoothReveal
                            withSkeleton
                            referrerPolicy="no-referrer"
                            sizes={
                              layout.isWide
                                ? '(max-width: 768px) 100vw, (max-width: 1280px) 60vw, 760px'
                                : '(max-width: 768px) 100vw, (max-width: 1280px) 45vw, 480px'
                            }
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0B173D] to-[#050814] p-6 text-center">
                            <Layers className="w-8 h-8 text-[#164BFF] mb-2" />
                            <span className="font-display text-sm font-bold text-white/80">
                              {project.name}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="p-5 sm:p-6 flex flex-col flex-1 space-y-3">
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

                        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight leading-snug">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/projects/${project.slug}`)}
                            className="text-left hover:text-[#B7FF00] transition-colors cursor-pointer"
                          >
                            {project.name}
                          </button>
                        </h2>

                        <p className="text-xs sm:text-sm text-white/75 leading-relaxed line-clamp-2">
                          {project.summary || project.tagline}
                        </p>

                        {techList.length > 0 && (
                          <div className="pt-2 mt-auto flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] font-medium text-white/80">
                            {techList.slice(0, layout.isWide ? 6 : 4).map((tech) => (
                              <span
                                key={tech}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <TechnologyIcon name={tech} size={13} />
                                <span>{tech}</span>
                              </span>
                            ))}
                            {techList.length > (layout.isWide ? 6 : 4) && (
                              <span className="font-mono text-white/50 tabular-nums">
                                +{techList.length - (layout.isWide ? 6 : 4)} more
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-5 sm:px-6 py-4 border-t border-white/10 bg-[#070D20]/80 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/projects/${project.slug}`)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#2456FF] text-white text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <span>View Project Details</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#B7FF00]" />
                      </button>

                      <div className="flex items-center gap-2">
                        {liveUrl && (
                          <a
                            href={liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            <span>Live Demo</span>
                            <ExternalLink className="w-3 h-3 text-[#B7FF00]" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate(`/projects/${project.slug}?customize=1`)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B7FF00]/12 hover:bg-[#B7FF00] border border-[#B7FF00]/40 text-[#B7FF00] hover:text-[#050814] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Customize</span>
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
            <p className="text-sm font-bold text-white">No projects match your current filter.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All Projects');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-lg bg-[#B7FF00] text-[#050814] text-xs font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
          </>
        )}

        {/* Optional Concept Demonstrations if published */}
        {!initialLoading && publishedDemos.length > 0 && (
          <section className="pt-8 border-t border-white/10 space-y-6">
            <div className="space-y-1.5">
              <span className="text-xs font-mono font-bold text-[#B7FF00]">
                ARCHITECTURE DEMONSTRATIONS
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                Interactive Concept Demos
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {publishedDemos.map((demo) => {
                const cover = sanitizeImageSrc(demo.cover_image || demo.preview_image);
                const live = resolveVerifiedExternalLink(demo.demo_url);
                const repo = resolveVerifiedExternalLink(demo.github_url);
                return (
                  <div
                    key={demo.id}
                    className="rounded-2xl bg-[#0A1128] border border-white/12 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-mono text-white/60">
                        <span className="text-[#B7FF00] font-semibold">{demo.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{demo.badge_text || 'Concept Demo'}</span>
                      </div>

                      {cover && (
                        <div className="aspect-video rounded-xl overflow-hidden bg-[#070D20]">
                          <OptimizedImage
                            src={cover}
                            alt={demo.title}
                            smoothReveal
                            withSkeleton
                            referrerPolicy="no-referrer"
                            sizes="(max-width: 768px) 100vw, 560px"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      <h3 className="font-display text-xl font-extrabold text-white">
                        {demo.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                        {demo.full_description || demo.short_description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {live && (
                          <a
                            href={live}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-white"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#B7FF00]" />
                            <span>Live Demo</span>
                          </a>
                        )}
                        {repo && (
                          <a
                            href={repo}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-white"
                          >
                            <Github className="w-3.5 h-3.5 text-[#B7FF00]" />
                            <span>GitHub</span>
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(`/order?demo=${encodeURIComponent(demo.slug || demo.title)}`)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#164BFF] hover:bg-[#2456FF] text-white text-xs font-bold cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#B7FF00]" />
                        <span>Commission Similar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
