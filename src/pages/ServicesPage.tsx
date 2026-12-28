import React, { useState, useMemo } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  Layout,
  Layers,
  Code2,
  Smartphone,
  Database,
  BrainCircuit,
  Palette,
  PenTool,
  Box,
  Rocket,
  CheckCircle2,
  Sparkles,
  ShoppingBag,
  FolderGit2,
  Tag,
  Clock,
  Film,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { MediaVideoPlayer } from '../components/MediaVideoPlayer';
import { CreativeArrowGraphic } from '../components/AgencyMotion';
import { resolveServiceShowcaseMedia } from '../utils/websiteMediaCms';
import { OptimizedImage } from '../components/OptimizedImage';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';

interface ServicesPageProps {
  onNavigate: (path: string) => void;
}

function getServiceIcon(iconName: string): React.ComponentType<{ className?: string }> {
  const n = (iconName || '').toLowerCase();
  if (n.includes('layout')) return Layout;
  if (n.includes('layer')) return Layers;
  if (n.includes('phone') || n.includes('mobile')) return Smartphone;
  if (n.includes('data')) return Database;
  if (n.includes('brain')) return BrainCircuit;
  if (n.includes('palette')) return Palette;
  if (n.includes('pen')) return PenTool;
  if (n.includes('box')) return Box;
  if (n.includes('rocket')) return Rocket;
  if (n.includes('film') || n.includes('video')) return Film;
  return Code2;
}

export function ServicesPage({ onNavigate }: ServicesPageProps) {
  const { services, sectionMedia, initialLoading, dataError, refreshBundle } = useSite();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const publishedServicesCount = useMemo(
    () => services.filter((s) => s.is_published).length,
    [services]
  );

  const servicesLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && publishedServicesCount > 0,
    error: dataError,
  });

  const categories = [
    { id: 'all', label: `All Services${initialLoading ? '' : ` (${publishedServicesCount})`}` },
    { id: 'A. Development', label: 'A. Development' },
    { id: 'B. Design & Creative', label: 'B. Design & Creative' },
    { id: 'C. AI & Technology', label: 'C. AI & Technology' },
    { id: 'D. Digital Business', label: 'D. Digital Business' },
    { id: 'E. Engineering', label: 'E. Engineering' },
  ];

  const filteredServices = useMemo(() => {
    return services
      .filter((s) => s.is_published)
      .filter((s) => {
        if (activeFilter === 'all') return true;
        if (s.category_label && s.category_label === activeFilter) return true;
        const text = `${s.name} ${s.slug} ${s.short_description} ${s.category_label || ''}`.toLowerCase();
        if (activeFilter === 'A. Development')
          return (
            text.includes('frontend') ||
            text.includes('full-stack') ||
            text.includes('software') ||
            text.includes('android') ||
            text.includes('mobile') ||
            text.includes('backend') ||
            text.includes('api') ||
            text.includes('database')
          );
        if (activeFilter === 'B. Design & Creative')
          return (
            text.includes('ui/ux') ||
            text.includes('graphic') ||
            text.includes('branding') ||
            text.includes('3d') ||
            text.includes('game') ||
            text.includes('video')
          );
        if (activeFilter === 'C. AI & Technology')
          return (
            text.includes('ai') ||
            text.includes('machine') ||
            text.includes('cloud') ||
            text.includes('automation')
          );
        if (activeFilter === 'D. Digital Business')
          return text.includes('seo') || text.includes('marketing') || text.includes('growth');
        if (activeFilter === 'E. Engineering')
          return text.includes('robotics') || text.includes('embedded') || text.includes('engineering');
        return true;
      })
      .filter((s) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.short_description.toLowerCase().includes(q) ||
          (s.category_label || '').toLowerCase().includes(q) ||
          (s.technologies || []).some((t) => t.toLowerCase().includes(q))
        );
      });
  }, [services, activeFilter, searchQuery]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Royal Blue & Deep Navy Hero Header */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#050814] via-[#1035C7] to-[#164BFF] border-2 border-[#164BFF] text-white p-7 sm:p-10 lg:p-12 shadow-[0_24px_65px_rgba(8,13,32,0.3)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
            />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-mono font-bold tracking-[0.2em] uppercase text-[#B7FF00]">
                  <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>NITROX TECHNOLOGY · 16 SPECIALIZED AGENCY SERVICES</span>
                </div>
                <div className="flex items-center gap-4">
                  <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase text-white">
                    EXPERTISE THAT{' '}
                    <span className="inline-block bg-[#B7FF00] text-[#050814] px-3 py-0.5 rounded-xl">
                      BUILDS.
                    </span>
                  </h1>
                  <CreativeArrowGraphic
                    variant="lime"
                    className="hidden sm:block w-14 h-9 shrink-0"
                  />
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-white/90">
                  Explore our complete 16-service catalog spanning Frontend, Backend,
                  Full-Stack, Software, Android, 3D Game Development, 3D Modeling,
                  AI &amp; Machine Learning, Graphic Design, UI/UX Design, Robotics
                  Engineering, SEO, Digital Marketing, Database Management, Cloud
                  Computing, and Video Editing.
                </p>
              </div>

              {/* Search Box */}
              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#B7FF00]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 16 services or tools..."
                  aria-label="Search Services"
                  className="w-full pl-11 pr-4 py-3 rounded-full text-xs sm:text-sm bg-[#050814]/75 backdrop-blur-md border border-white/25 text-white placeholder-white/65 focus:outline-none focus:border-[#B7FF00] transition-colors"
                />
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Category Filter Tabs */}
        <ScrollReveal delayMs={60}>
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveFilter(cat.id)}
                className={`px-4 py-2.5 rounded-full text-xs font-mono font-bold transition-all duration-300 ${
                  activeFilter === cat.id
                    ? 'bg-[#164BFF] text-white shadow-[0_8px_20px_rgba(22,75,255,0.28)]'
                    : 'bg-[#F4F7FF] border border-[#164BFF]/20 text-[#050814] hover:border-[#164BFF]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </ScrollReveal>

        {/* Services Grid */}
        {servicesLoadState === 'pending' ? (
          <SectionPendingPlaceholder minHeightClass="min-h-[520px]" />
        ) : servicesLoadState === 'skeleton' ? (
          <ServiceGridSkeleton columns={3} count={6} testId="services-page-skeleton" />
        ) : servicesLoadState === 'error' ? (
          <SectionErrorRetryCard
            title="Unable to Load Services"
            message={dataError || 'Could not retrieve services from Supabase.'}
            onRetry={() => void refreshBundle()}
            variant="light"
            testId="services-page-error"
          />
        ) : servicesLoadState === 'empty' ? (
          <SectionEmptyCard
            title="No Published Services Yet"
            description="Agency services will appear here once published from the NITROX Admin Studio."
            variant="light"
            testId="services-page-empty"
          />
        ) : filteredServices.length === 0 ? (
          <SectionEmptyCard
            title="No services match your filter"
            description="Try clearing your search keyword or switching back to All Services."
            actionLabel="Reset Filter"
            onAction={() => {
              setActiveFilter('all');
              setSearchQuery('');
            }}
            variant="light"
            testId="services-page-filter-empty"
          />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredServices.map((srv, idx) => {
            const IconComp = getServiceIcon(srv.icon_name);
            const coverImg = resolveServiceShowcaseMedia(srv, idx, sectionMedia);
            return (
              <ScrollReveal key={srv.id} delayMs={(idx % 3) * 75}>
                <div className="h-full editorial-card rounded-3xl overflow-hidden flex flex-col justify-between group hover:-translate-y-1 transition-all duration-300">
                  <div>
                    {/* Cover Image or Optional Demonstration Video */}
                    {srv.video_url ? (
                      <div className="p-3 pb-0">
                        <MediaVideoPlayer
                          videoUrl={srv.video_url}
                          posterUrl={coverImg}
                          title={`${srv.name} Demonstration`}
                          badgeLabel="SERVICE DEMO"
                          aspectClassName="h-44"
                        />
                      </div>
                    ) : coverImg ? (
                      <div
                        onClick={() => onNavigate(`/services/${srv.slug}`)}
                        className="relative h-44 bg-[#050814] overflow-hidden cursor-pointer"
                      >
                        <OptimizedImage
                          src={coverImg}
                          alt={srv.name}
                          smoothReveal
                          withSkeleton
                          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 390px"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050814]/85 via-transparent to-transparent" />
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                          {srv.category_label && (
                            <span className="font-mono text-[10px] font-bold text-[#B7FF00] bg-[#050814]/90 px-3 py-1 rounded-full border border-white/15">
                              {srv.category_label}
                            </span>
                          )}
                          <span className="font-mono text-xs font-extrabold text-[#050814] bg-[#B7FF00] px-2.5 py-1 rounded-full">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div
                        onClick={() => onNavigate(`/services/${srv.slug}`)}
                        className="relative h-32 bg-gradient-to-br from-[#0B173D] via-[#081230] to-[#050814] overflow-hidden cursor-pointer flex items-center justify-center"
                      >
                        <IconComp className="w-8 h-8 text-[#164BFF]/60" />
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                          {srv.category_label && (
                            <span className="font-mono text-[10px] font-bold text-[#B7FF00] bg-[#050814]/90 px-3 py-1 rounded-full border border-white/15">
                              {srv.category_label}
                            </span>
                          )}
                          <span className="font-mono text-xs font-extrabold text-[#050814] bg-[#B7FF00] px-2.5 py-1 rounded-full">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-11 h-11 rounded-2xl bg-[#164BFF] text-white flex items-center justify-center shadow-md group-hover:bg-[#B7FF00] group-hover:text-[#050814] transition-colors">
                          <IconComp className="w-5 h-5" />
                        </div>
                        {!coverImg && (
                          <div className="flex items-center gap-1.5">
                            {srv.category_label && (
                              <span className="font-mono text-[10px] font-bold text-[#164BFF] bg-[#164BFF]/10 px-2.5 py-1 rounded-full">
                                {srv.category_label}
                              </span>
                            )}
                            <span className="font-mono text-xs font-extrabold text-[#050814] bg-[#B7FF00] px-2.5 py-1 rounded-full">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <h2
                          onClick={() => onNavigate(`/services/${srv.slug}`)}
                          className="font-display text-xl font-extrabold text-[#050814] group-hover:text-[#164BFF] transition-colors cursor-pointer"
                        >
                          {srv.name}
                        </h2>
                        <p className="text-xs sm:text-sm text-[#050814]/70 mt-1.5 leading-relaxed">
                          {srv.short_description}
                        </p>
                      </div>

                      {/* Deliverables */}
                      {srv.deliverables && srv.deliverables.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#164BFF]">
                            Deliverables
                          </p>
                          <ul className="space-y-1.5">
                            {srv.deliverables.slice(0, 3).map((del) => (
                              <li
                                key={del}
                                className="flex items-start gap-2 text-xs text-[#050814]/80"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#164BFF] shrink-0 mt-0.5" />
                                <span>{del}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Related Projects */}
                      {srv.project_examples && srv.project_examples.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <p className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#050814]/60">
                            <FolderGit2 className="w-3 h-3 text-[#164BFF]" />
                            <span>Related Projects</span>
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {srv.project_examples.map((ex) => (
                              <span
                                key={ex}
                                className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]"
                              >
                                {ex}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-4 border-t border-[#050814]/8 space-y-3.5 bg-[#F4F7FF]/60">
                    {/* Starting Price & Delivery Estimate */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-white border border-[#050814]/10 rounded-xl p-2.5">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#050814]/60">
                          <Tag className="w-3 h-3 text-[#164BFF]" />
                          <span>Starting Price</span>
                        </span>
                        <p className="font-mono text-xs font-extrabold text-[#164BFF] mt-0.5 truncate">
                          {srv.starting_price || 'Custom Quote'}
                        </p>
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#050814]/60">
                          <Clock className="w-3 h-3 text-[#164BFF]" />
                          <span>Delivery Estimate</span>
                        </span>
                        <p className="font-mono text-xs font-bold text-[#050814] mt-0.5 truncate">
                          {srv.delivery_estimate || '1–3 Weeks'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(srv.technologies || []).slice(0, 4).map((tech) => (
                        <span
                          key={tech}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-white text-[#050814] border border-[#050814]/10"
                        >
                          <TechnologyIcon name={tech} size={12} colored />
                          <span>{tech}</span>
                        </span>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(
                            `/order?service=${encodeURIComponent(srv.name)}`
                          )
                        }
                        className="px-3 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#164BFF] text-[#050814] hover:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Book Service</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/services/${srv.slug}`)}
                        className="px-3 py-2.5 rounded-xl bg-white hover:bg-[#050814] border border-[#050814]/15 text-[#050814] hover:text-white text-xs font-mono font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <span>Details</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
        )}
      </div>
    </div>
  );
}
