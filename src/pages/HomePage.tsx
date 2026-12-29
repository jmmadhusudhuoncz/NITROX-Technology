import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Code2,
  Cpu,
  Gamepad2,
  Globe,
  Layers,
  Mail,
  Palette,
  Phone,
  Play,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Video,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import { SocialPlatformIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { TeamSection } from '../components/TeamSection';
import { HomeProjectsBento } from '../components/HomeProjectsBento';
import { HeroHandsStage } from '../components/HeroHandsStage';
import { NitroxRobotShowcase } from '../components/NitroxRobotShowcase';
import { AgencyOverviewSection } from '../components/AgencyOverviewSection';
import { ProjectInquiryForm } from '../components/ProjectInquiryForm';
import { OptimizedImage } from '../components/OptimizedImage';
import { OptimizedVideo } from '../components/OptimizedVideo';
import { PromotionalAdSlot } from '../components/PromotionalAdOverlay';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import {
  BASELINE_CONTACT_CHANNELS,
  sanitizePublicAgencyEmail,
} from '../data/baselineShowcase';
import {
  resolvePrimarySectionMedia,
  resolveSectionMediaUrlForViewport,
  resolveServiceShowcaseMedia,
} from '../utils/websiteMediaCms';
import { isCustomSiteVideoAnimation } from '../utils/videoAnimation';
import {
  resolveHomeHeroCopy,
  resolveHomeAboutDescription,
  resolveHomeSectionHeading,
  resolveOrderedHomeMainSections,
  type CanonicalHomeMainSectionId,
} from '../utils/publicContentSync';
import { resolveHomeAboutContent } from '../utils/homeAgencyLayout';
import {
  getPublishedCustomBlocksForPage,
  resolveWebsiteContent,
} from '../utils/websiteContentConfig';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import {
  HeroMetricsSkeleton,
  HeroShowcaseSkeleton,
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

function getServiceIconComponent(iconName?: string | null) {
  switch ((iconName || '').toLowerCase()) {
    case 'code':
    case 'terminal':
      return Code2;
    case 'layers':
      return Layers;
    case 'smartphone':
      return Smartphone;
    case 'gamepad':
    case 'box':
      return Gamepad2;
    case 'palette':
    case 'pen-tool':
      return Palette;
    case 'video':
      return Video;
    case 'cpu':
      return Cpu;
    case 'trending-up':
    case 'megaphone':
    case 'share-2':
      return TrendingUp;
    default:
      return Globe;
  }
}

export function HomePage({ onNavigate }: HomePageProps) {
  const {
    settings,
    services,
    projects,
    projectCategories: liveProjectCategories,
    departments: liveDepartments,
    teamMembers,
    videoAnimations,
    sectionMedia,
    aboutAgencyCms,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();
  const { t, languageCode } = useLanguage();
  const isMobileViewport = useIsMobileViewport();

  const heroCopy = useMemo(() => resolveHomeHeroCopy(settings), [settings]);
  const aboutDescription = useMemo(() => resolveHomeAboutDescription(settings), [settings]);
  const aboutContent = useMemo(() => resolveHomeAboutContent(settings), [settings]);
  const websiteContent = useMemo(() => resolveWebsiteContent(settings), [settings]);
  const homeCustomBlocks = useMemo(
    () => getPublishedCustomBlocksForPage(websiteContent, 'home'),
    [websiteContent]
  );
  const orderedMainSections = useMemo(
    () => resolveOrderedHomeMainSections(settings.home_sections_config),
    [settings.home_sections_config]
  );

  const aboutHeading = useMemo(
    () =>
      resolveHomeSectionHeading(
        settings.home_sections_config,
        ['agency_overview', 'about_agency'],
        'Turning Complex Ideas Into Measurable Impact.',
        aboutDescription
      ),
    [settings.home_sections_config, aboutDescription]
  );
  const projectsHeading = useMemo(
    () =>
      resolveHomeSectionHeading(
        settings.home_sections_config,
        ['featured_projects', 'project_showcase'],
        'Featured Projects',
        'Explore our work, development expertise and creative solutions.'
      ),
    [settings.home_sections_config]
  );
  const servicesHeading = useMemo(
    () =>
      resolveHomeSectionHeading(
        settings.home_sections_config,
        ['core_services', 'our_services'],
        'Comprehensive Technology Solutions.',
        'Every service is delivered by our specialized engineering, 3D, design, and marketing teams with transparent milestones and custom project quotations.'
      ),
    [settings.home_sections_config]
  );
  const contactHeading = useMemo(
    () =>
      resolveHomeSectionHeading(
        settings.home_sections_config,
        ['contact_inquiry', 'contact_section'],
        "Let's Work Together.",
        'Have a project in mind? Send a message to our international agency desk, or submit a guest service order or booking with instant private request tracking.'
      ),
    [settings.home_sections_config]
  );

  const heroSectionMedia = useMemo(() => {
    const primary = resolvePrimarySectionMedia('homepage_hero', sectionMedia);
    const customHeroAnim = videoAnimations.find(
      (v) => v.section === 'home' && v.is_enabled && isCustomSiteVideoAnimation(v)
    );
    if (customHeroAnim) {
      const animUpdated = Date.parse(customHeroAnim.updated_at || '') || 0;
      const primaryUpdated = Date.parse(primary?.updated_at || '') || 0;
      if (!primary || animUpdated > primaryUpdated) {
        return {
          id: customHeroAnim.id,
          section_key: 'homepage_hero' as const,
          slot_key: 'background',
          title: customHeroAnim.title,
          alt_text: customHeroAnim.title,
          media_type: 'video' as const,
          media_url: customHeroAnim.video_url,
          mobile_media_url: customHeroAnim.mobile_video_url || null,
          thumbnail_url:
            customHeroAnim.poster_url || customHeroAnim.fallback_image_url || null,
          is_published: true,
          is_primary: true,
          display_order: customHeroAnim.display_order || 1,
          created_at: customHeroAnim.created_at,
          updated_at: customHeroAnim.updated_at,
        };
      }
    }
    return primary;
  }, [sectionMedia, videoAnimations]);
  const aboutSectionMedia = useMemo(
    () => resolvePrimarySectionMedia('about_agency', sectionMedia),
    [sectionMedia]
  );
  const contactSectionMedia = useMemo(
    () => resolvePrimarySectionMedia('contact_section', sectionMedia),
    [sectionMedia]
  );

  const heroSectionMediaUrl = resolveSectionMediaUrlForViewport(heroSectionMedia, isMobileViewport);
  const aboutSectionMediaUrl = resolveSectionMediaUrlForViewport(aboutSectionMedia, isMobileViewport);
  const contactSectionMediaUrl = resolveSectionMediaUrlForViewport(contactSectionMedia, isMobileViewport);

  const [selectedServiceGroup, setSelectedServiceGroup] = useState<string>('All Services');
  const [activeShowcaseDeptId, setActiveShowcaseDeptId] = useState<string>('dept-1');

  const publishedServices = useMemo(
    () =>
      services
        .filter((s) => s.is_published)
        .sort((a, b) => a.display_order - b.display_order),
    [services]
  );

  const publishedProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          p.is_published !== false &&
          !p.is_hidden &&
          p.publish_status !== 'draft' &&
          p.status !== 'archived'
      ),
    [projects]
  );

  const serviceGroups = useMemo(() => {
    const groups = new Set<string>(['All Services']);
    publishedServices.forEach((s) => {
      if (s.category_label) groups.add(s.category_label);
    });
    return Array.from(groups);
  }, [publishedServices]);

  const filteredServices = useMemo(() => {
    if (selectedServiceGroup === 'All Services') return publishedServices;
    return publishedServices.filter((s) => s.category_label === selectedServiceGroup);
  }, [publishedServices, selectedServiceGroup]);

  const heroMetricsState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && (!dataError || publishedServices.length > 0 || publishedProjects.length > 0),
    error: dataError,
  });

  const showcaseState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && (!dataError || publishedServices.length > 0 || publishedProjects.length > 0),
    error: dataError,
  });

  const servicesSectionState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && publishedServices.length > 0,
    error: dataError,
  });

  const departments = useMemo(() => {
    const slotDefs = [
      {
        slotId: 'dept-1',
        shortCode: 'DEPT 01',
        roleKey: 'super_admin',
        defaultLead: 'Mr. Madhu Sudhuon Barman',
        match: (d: { id?: string; slug?: string; name?: string }) =>
          /madhu|program|seo|engineer/i.test(`${d.id || ''} ${d.slug || ''} ${d.name || ''}`),
      },
      {
        slotId: 'dept-2',
        shortCode: 'DEPT 02',
        roleKey: 'creative_admin',
        defaultLead: 'Mr. Jibon Barman',
        match: (d: { id?: string; slug?: string; name?: string }) =>
          /jibon|creative|3d|game|ui/i.test(`${d.id || ''} ${d.slug || ''} ${d.name || ''}`),
      },
      {
        slotId: 'dept-3',
        shortCode: 'DEPT 03',
        roleKey: 'marketing_admin',
        defaultLead: 'Mr. Rocky Chondor Dash',
        match: (d: { id?: string; slug?: string; name?: string }) =>
          /rocky|market|graphic|brand/i.test(`${d.id || ''} ${d.slug || ''} ${d.name || ''}`),
      },
      {
        slotId: 'dept-4',
        shortCode: 'DEPT 04',
        roleKey: 'project_admin',
        defaultLead: 'MD Bayazid Bostame',
        match: (d: { id?: string; slug?: string; name?: string }) =>
          /bayazid|cyber|security|project.?manage|pm/i.test(`${d.id || ''} ${d.slug || ''} ${d.name || ''}`),
      },
    ];

    if (Array.isArray(liveDepartments) && liveDepartments.length > 0) {
      const usedIds = new Set<string>();
      const ordered = slotDefs
        .map((slot) => {
          const found = liveDepartments.find((d) => !usedIds.has(d.id) && slot.match(d));
          if (!found) return null;
          usedIds.add(found.id);
          const leadMember = teamMembers.find((tm) => tm.admin_role_key === slot.roleKey);
          return {
            id: slot.slotId,
            short_code: slot.shortCode,
            name: found.name,
            lead_name: leadMember?.full_name || slot.defaultLead,
            summary: found.description || '',
            core_capabilities: Array.isArray(found.capabilities)
              ? found.capabilities.filter((cap): cap is string => typeof cap === 'string')
              : [],
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const extras = liveDepartments
        .filter((d) => !usedIds.has(d.id))
        .map((d, idx) => ({
          id: d.id || `dept-${ordered.length + idx + 1}`,
          short_code: `DEPT 0${ordered.length + idx + 1}`,
          name: d.name,
          lead_name: d.tagline || d.active_focus || 'NITROX Division',
          summary: d.description || '',
          core_capabilities: Array.isArray(d.capabilities)
            ? d.capabilities.filter((cap): cap is string => typeof cap === 'string')
            : [],
        }));

      if (ordered.length > 0 || extras.length > 0) {
        return [...ordered, ...extras];
      }
    }
    return [];
  }, [liveDepartments, teamMembers]);

  const contactEmail = sanitizePublicAgencyEmail(settings.contact_email);
  const contactWhatsapp =
    settings.whatsapp_number || settings.contact_phone || '+8801866075871';

  const activeChannels = useMemo(() => {
    const raw =
      settings.contact_channels && settings.contact_channels.length > 0
        ? settings.contact_channels
        : BASELINE_CONTACT_CHANNELS;
    return raw
      .filter((ch) => ch.is_enabled && ch.platform !== 'email')
      .sort((a, b) => a.display_order - b.display_order);
  }, [settings.contact_channels]);

  const renderMainSection = (sectionId: CanonicalHomeMainSectionId) => {
    switch (sectionId) {
      case 'hero':
        return (
      <section
        id="section-home"
        data-nav-section="/"
        data-testid="home-section-01-hero"
        className="relative scroll-mt-24 pt-5 pb-10 sm:pt-7 sm:pb-12 lg:pt-6 lg:pb-10 overflow-hidden bg-[#050814]"
      >
        {/* Optional Admin-managed Hero Backdrop Media (Preserves Website Media Manager sync) */}
        {heroSectionMedia && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-15"
          >
            {heroSectionMedia.media_type === 'video' ? (
              <OptimizedVideo
                src={heroSectionMediaUrl || heroSectionMedia.media_url}
                poster={sanitizeImageSrc(heroSectionMedia.thumbnail_url) || undefined}
                ambient
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <OptimizedImage
                src={
                  sanitizeImageSrc(heroSectionMediaUrl) ||
                  heroSectionMediaUrl ||
                  heroSectionMedia.media_url
                }
                alt={heroSectionMedia.alt_text || 'NITROX Hero Backdrop'}
                priority
                width={1600}
                height={900}
                sizes="100vw"
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-[#050814]/85 via-[#050814]/75 to-[#050814]" />
          </div>
        )}

        {/* Technology-Inspired Architectural Perspective Grid + Brand Ambient Lighting */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 nitrox-hero-tech-backdrop"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse 62% 54% at 50% 42%, rgba(22,75,255,0.24) 0%, rgba(22,75,255,0.08) 46%, rgba(5,8,20,0) 75%)',
          }}
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          {/* Upper Editorial Typography & Action Block (Clear Readability — Zero Overlap With Hands) */}
          <div className="max-w-4xl mx-auto text-center space-y-4 sm:space-y-4 lg:space-y-4 nitrox-hero-text-enter">
            <div className="inline-flex items-center justify-center gap-3">
              <span className="w-7 h-[1.5px] bg-[#B7FF00]/80 rounded-full" />
              <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-[0.22em] uppercase text-[#B7FF00]">
                {languageCode === 'en' ? heroCopy.badge : t('hero.badge')}
              </span>
              <span className="w-7 h-[1.5px] bg-[#B7FF00]/80 rounded-full" />
            </div>

            <h1 className="font-display text-[32px] sm:text-5xl lg:text-[56px] font-extrabold tracking-tight leading-[1.05] text-white text-balance">
              {heroCopy.isDefaultHeadline ? (
                <>
                  Empowering Brands Through{' '}
                  <span className="text-[#B7FF00]">Creative Solutions</span>
                </>
              ) : (
                heroCopy.headline
              )}
            </h1>

            <p className="text-sm sm:text-base lg:text-[17px] text-white/78 max-w-2xl mx-auto leading-relaxed">
              {heroCopy.subheadline}
            </p>

            {/* Existing Hero Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(heroCopy.primaryCtaHref)}
                data-testid="hero-start-project-cta"
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] font-display text-xs sm:text-sm font-extrabold tracking-wide whitespace-nowrap shadow-[0_12px_32px_rgba(183,255,0,0.34)] hover:-translate-y-0.5 transition-[transform,background-color] duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>
                  {languageCode === 'en' ? heroCopy.primaryCtaText : t('hero.ctaOrder')}
                </span>
                <ArrowRight className="w-4 h-4 nitrox-rtl-flip" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (heroCopy.secondaryCtaHref.startsWith('#')) {
                    const el = document.getElementById(heroCopy.secondaryCtaHref.slice(1));
                    if (el) {
                      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      return;
                    }
                  }
                  if (heroCopy.secondaryCtaHref.startsWith('/')) {
                    onNavigate(heroCopy.secondaryCtaHref);
                    return;
                  }
                  onNavigate('/order?mode=book');
                }}
                data-testid="hero-explore-services-cta"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full nitrox-glass-surface hover:bg-[#164BFF]/35 border border-[#164BFF]/55 hover:border-[#B7FF00] text-white font-display text-xs sm:text-sm font-bold whitespace-nowrap transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
              >
                <span>
                  {languageCode === 'en' ? heroCopy.secondaryCtaText : t('hero.ctaBook')}
                </span>
                <ArrowUpRight className="w-4 h-4 text-[#B7FF00]" />
              </button>
            </div>
          </div>

          {/* Main Visual Centerpiece: Animated Human Hand Reaching Toward Futuristic 3D Robotic Hand */}
          <div className="mt-4 sm:mt-5 lg:mt-4">
            <HeroHandsStage />
          </div>

          {/* Understated Live Agency Facts Strip (Zero Fabricated Claims) */}
          {heroMetricsState === 'pending' ? (
            <SectionPendingPlaceholder minHeightClass="min-h-[38px]" />
          ) : heroMetricsState === 'skeleton' ? (
            <HeroMetricsSkeleton />
          ) : heroMetricsState === 'error' ? null : (
            <div
              data-testid="hero-metrics-strip"
              className="mt-1 pt-4 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-6 gap-y-2 text-xs sm:text-[13px] font-mono text-white/70"
            >
              <span className="inline-flex items-center gap-2">
                <strong className="text-white font-bold tabular-nums">
                  {publishedServices.length}
                </strong>
                <span>{t('hero.statServices')}</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-white/25">
                ·
              </span>
              <span className="inline-flex items-center gap-2">
                <strong className="text-[#B7FF00] font-bold tabular-nums">
                  {departments.length}
                </strong>
                <span>{t('hero.statDepartments')}</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-white/25">
                ·
              </span>
              <span className="inline-flex items-center gap-2">
                <strong className="text-white font-bold tabular-nums">
                  {publishedProjects.length}
                </strong>
                <span>{t('hero.statShowcases')}</span>
              </span>
            </div>
          )}

          {/* Interactive Robot Technology Showcase & Glassmorphism Division Deck inside Home Hero */}
          <div className="mt-16 sm:mt-20 lg:mt-24">
            {showcaseState === 'pending' ? (
              <SectionPendingPlaceholder minHeightClass="min-h-[420px]" />
            ) : showcaseState === 'skeleton' ? (
              <HeroShowcaseSkeleton />
            ) : showcaseState === 'error' ? (
              <SectionErrorRetryCard
                title="Could not load department spotlight"
                message={dataError}
                onRetry={() => void refreshBundle({ silent: false })}
                variant="dark"
                testId="hero-showcase-error"
              />
            ) : (
              <NitroxRobotShowcase
                departments={departments}
                activeDepartmentId={activeShowcaseDeptId}
                onSelectDepartment={setActiveShowcaseDeptId}
                activeServicesCount={publishedServices.length}
                activeProjectsCount={publishedProjects.length}
                onNavigate={onNavigate}
              />
            )}
          </div>
        </div>
      </section>
        );
      case 'about_agency':
        return (
          <AgencyOverviewSection
            aboutAgencyCms={aboutAgencyCms}
            aboutHeading={aboutHeading}
            aboutContent={aboutContent}
            aboutSectionMedia={aboutSectionMedia}
            aboutSectionMediaUrl={aboutSectionMediaUrl}
            sectionMedia={sectionMedia}
            teamMembers={teamMembers}
            departments={departments}
            onNavigate={onNavigate}
            isLoading={initialLoading}
            error={dataError}
            onRetry={() => void refreshBundle({ silent: false })}
          />
        );
      case 'featured_projects':
        return (
          <section
            id="section-projects"
            data-nav-section="/projects"
            data-testid="home-section-03-projects"
            className="relative scroll-mt-24 py-16 sm:py-22 border-t border-white/10 bg-[#050814]"
          >
            <HomeProjectsBento
              projects={projects}
              projectCategories={liveProjectCategories}
              sectionMedia={sectionMedia}
              headingTitle={projectsHeading.title}
              isCustomTitle={projectsHeading.isCustomTitle}
              headingSubtitle={projectsHeading.subtitle}
              onNavigate={onNavigate}
              showAllProjectsCta
              isLoading={initialLoading}
              error={dataError}
              onRetry={() => void refreshBundle({ silent: false })}
            />
          </section>
        );
      case 'our_services':
        return (
      <section
        id="section-services"
        data-nav-section="/services"
        data-testid="home-section-04-services"
        className="relative scroll-mt-24 py-14 sm:py-20 border-t border-white/10 agency-dark-surface"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2.5">
                <span className="w-7 h-[2.5px] bg-[#B7FF00] rounded-full" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  {languageCode === 'en'
                    ? `04 · Our Services${
                        servicesSectionState === 'ready'
                          ? ` (${publishedServices.length} Agency Services)`
                          : ''
                      }`
                    : t('services.label')}
                </span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.08]">
                {languageCode !== 'en' ? (
                  t('services.heading')
                ) : servicesHeading.isCustomTitle ? (
                  servicesHeading.title
                ) : (
                  <>
                    Comprehensive Technology{' '}
                    <span className="text-[#B7FF00]">Solutions.</span>
                  </>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                {languageCode === 'en' ? servicesHeading.subtitle : t('services.subtitle')}
              </p>
            </div>

            {/* Category Filter Pills (Rendered only when services data is ready) */}
            {servicesSectionState === 'ready' && serviceGroups.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {serviceGroups.map((group) => {
                  const active = group === selectedServiceGroup;
                  return (
                    <button
                      key={group}
                      type="button"
                      onClick={() => setSelectedServiceGroup(group)}
                      className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition-colors duration-200 cursor-pointer ${
                        active
                          ? 'bg-[#B7FF00] text-[#050814] shadow-[0_8px_20px_rgba(183,255,0,0.28)]'
                          : 'nitrox-glass-card text-white/80 hover:text-white'
                      }`}
                    >
                      {group === 'All Services' ? t('services.allServices') : group}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* All Agency Services Glass Grid (Independent Section Loading Lifecycle) */}
          {servicesSectionState === 'pending' ? (
            <SectionPendingPlaceholder minHeightClass="min-h-[420px]" />
          ) : servicesSectionState === 'skeleton' ? (
            <ServiceGridSkeleton
              columns={4}
              count={8}
              testId="nitrox-skeleton-home-services"
            />
          ) : servicesSectionState === 'error' ? (
            <SectionErrorRetryCard
              title="Could not load services catalog"
              message={dataError}
              onRetry={() => void refreshBundle({ silent: false })}
              variant="dark"
              testId="home-services-error"
            />
          ) : servicesSectionState === 'empty' ? (
            <SectionEmptyCard
              title="No published services available"
              description="Agency service offerings will appear here once published in the Admin Panel."
              variant="dark"
              testId="home-services-empty"
            />
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredServices.map((service, idx) => {
              const IconComponent = getServiceIconComponent(service.icon_name);
              const photoSrc = resolveServiceShowcaseMedia(service, idx, sectionMedia);

              return (
                <ScrollReveal key={service.id} delayMs={(idx % 4) * 40} className="h-full">
                  <article
                    data-testid={`home-service-card-${service.slug}`}
                    className="group rounded-[24px] nitrox-glass-card overflow-hidden flex flex-col justify-between h-full hover:-translate-y-1"
                  >
                    <div>
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#070E24]">
                        {photoSrc ? (
                          <OptimizedImage
                            src={photoSrc}
                            alt={service.name}
                            smoothReveal
                            withSkeleton
                            width={640}
                            height={360}
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 310px"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0B173D] via-[#081230] to-[#050814]">
                            <IconComponent className="w-9 h-9 text-[#164BFF]/60" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/35 to-transparent" />

                        <div className="absolute top-3 left-3 w-9 h-9 rounded-xl bg-[#164BFF] text-[#B7FF00] flex items-center justify-center shadow-md border border-white/20">
                          <IconComponent className="w-4 h-4" />
                        </div>

                        <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-[#050814]/85 border border-white/15 text-[#B7FF00] font-mono text-[10px] font-extrabold">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>

                        {service.category_label && (
                          <span className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-md bg-[#050814]/90 border border-[#164BFF]/45 text-[10px] font-mono font-bold text-[#B7FF00] uppercase">
                            {service.category_label}
                          </span>
                        )}
                      </div>

                      <div className="p-4 sm:p-5 space-y-2">
                        <h3 className="font-display text-base font-extrabold text-white group-hover:text-[#B7FF00] transition-colors leading-snug">
                          {service.name}
                        </h3>
                        <p className="text-xs text-white/75 leading-relaxed line-clamp-2">
                          {service.short_description || service.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 py-3.5 border-t border-white/10 bg-[#050814]/50 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/services/${service.slug}`)}
                        className="text-xs font-extrabold text-white/90 hover:text-[#B7FF00] inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <span>{t('services.exploreService')}</span>
                        <ArrowRight className="w-3.5 h-3.5 nitrox-rtl-flip" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(`/order?service=${encodeURIComponent(service.slug)}`)
                        }
                        data-testid={`service-order-btn-${service.slug}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-[11px] font-extrabold shadow-sm transition-colors duration-200 cursor-pointer"
                      >
                        <ShoppingBag className="w-3 h-3" />
                        <span>{t('services.orderService')}</span>
                      </button>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
          )}
        </div>
      </section>
        );
      case 'teams':
        return (
      <section
        id="section-team"
        data-nav-section="/team"
        data-testid="home-section-05-team"
        className="relative scroll-mt-24 py-16 sm:py-24 border-t border-white/10 agency-dark-surface"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TeamSection
            variant="blue"
            surface="dark"
            onNavigate={onNavigate}
            showHeader
            showBanner={false}
            compactPreview
          />
        </div>
      </section>
        );
      case 'contact_section':
        return (
      <section
        id="section-contact"
        data-nav-section="/contact"
        data-testid="home-section-06-contact"
        className="relative scroll-mt-24 py-14 sm:py-20 border-t border-white/10 agency-dark-surface"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left Column (5 cols): Official Agency Contact Desk */}
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2.5">
                <span className="w-7 h-[2.5px] bg-[#B7FF00] rounded-full" />
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  {languageCode === 'en' ? '06 · Get in Touch' : t('contact.label')}
                </span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.08] text-white">
                {languageCode !== 'en' ? (
                  t('contact.heading')
                ) : contactHeading.isCustomTitle ? (
                  contactHeading.title
                ) : (
                  <>
                    Let&apos;s Work{' '}
                    <span className="text-[#B7FF00]">Together.</span>
                  </>
                )}
              </h2>

              <p className="text-xs sm:text-base text-white/80 leading-relaxed">
                {languageCode === 'en' ? contactHeading.subtitle : t('contact.subtitle')}
              </p>

              {/* Official Contact Glass Cards */}
              <div className="space-y-3 pt-1">
                <a
                  href={`mailto:${contactEmail}`}
                  className="p-4 rounded-2xl nitrox-glass-card flex items-center gap-3.5 transition-colors duration-200"
                >
                  <span className="w-11 h-11 rounded-xl bg-[#B7FF00] text-[#050814] flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono uppercase tracking-widest text-[#B7FF00]">
                      Official Agency Email
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-white truncate">
                      {contactEmail}
                    </p>
                  </div>
                </a>

                <a
                  href={`https://wa.me/${contactWhatsapp.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 rounded-2xl nitrox-glass-card flex items-center gap-3.5 transition-colors duration-200"
                >
                  <span className="w-11 h-11 rounded-xl bg-[#B7FF00] text-[#050814] flex items-center justify-center shrink-0">
                    <Phone className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono uppercase tracking-widest text-[#B7FF00]">
                      Official Contact / WhatsApp Desk
                    </p>
                    <p className="text-xs sm:text-sm font-mono font-bold text-white">
                      {contactWhatsapp}
                    </p>
                  </div>
                </a>
              </div>

              {/* Social Media Channels */}
              <div className="pt-2 space-y-2.5">
                <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                  Official Agency Channels
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {activeChannels.map((ch) => {
                    const safeHref = sanitizeSafeUrl(ch.url);
                    const isExt = safeHref.startsWith('http');
                    return (
                      <a
                        key={ch.id}
                        href={safeHref}
                        target={isExt ? '_blank' : undefined}
                        rel={isExt ? 'noopener noreferrer' : undefined}
                        aria-label={ch.label}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full nitrox-glass-card hover:bg-[#B7FF00] text-white hover:text-[#050814] text-xs font-semibold transition-colors duration-200"
                      >
                        <SocialPlatformIcon
                          platform={ch.icon_key || ch.platform}
                          size={13}
                          colored
                        />
                        <span>{ch.label}</span>
                      </a>
                    );
                  })}
                </div>
              </div>

              {contactSectionMedia && (
                <div className="rounded-2xl overflow-hidden border border-[#164BFF]/40 bg-[#07112B]">
                  {contactSectionMedia.media_type === 'video' ? (
                    <OptimizedVideo
                      src={contactSectionMediaUrl || contactSectionMedia.media_url}
                      poster={sanitizeImageSrc(contactSectionMedia.thumbnail_url) || undefined}
                      ambient
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full h-36 object-cover"
                    />
                  ) : (
                    <OptimizedImage
                      src={
                        sanitizeImageSrc(contactSectionMediaUrl) ||
                        contactSectionMediaUrl ||
                        contactSectionMedia.media_url
                      }
                      alt={contactSectionMedia.alt_text || contactSectionMedia.title}
                      smoothReveal
                      width={480}
                      height={192}
                      sizes="(max-width: 1024px) 100vw, 480px"
                      className="w-full h-36 object-cover"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Right Column (7 cols): Validated Contact & Project Inquiry Form Connected to Supabase */}
            <div className="lg:col-span-7">
              <ProjectInquiryForm onNavigate={onNavigate} variant="dark" />
            </div>
          </div>
        </div>
      </section>
        );
      default:
        return null;
    }
  };

  return (
    <div className="relative bg-[#050814] text-white overflow-hidden">
      {orderedMainSections.map((sectionId) => (
        <React.Fragment key={sectionId}>{renderMainSection(sectionId)}</React.Fragment>
      ))}
      {homeCustomBlocks.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {homeCustomBlocks.map((block) => (
              <div
                key={block.id}
                className="rounded-3xl bg-[#07112B] border border-[#164BFF]/40 p-6 space-y-3"
              >
                {block.eyebrow && (
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                    {block.eyebrow}
                  </p>
                )}
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                  {block.title}
                </h2>
                <p className="text-sm text-white/80 leading-relaxed">{block.body}</p>
                {block.cta_label && block.cta_href && (
                  <button
                    type="button"
                    onClick={() => onNavigate(block.cta_href!)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B7FF00] hover:text-white cursor-pointer"
                  >
                    <span>{block.cta_label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      <PromotionalAdSlot
        placement="homepage_campaign"
        currentPath="/"
        onNavigate={onNavigate}
        variant="dark"
        wrapperClassName="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8"
      />
    </div>
  );
}
