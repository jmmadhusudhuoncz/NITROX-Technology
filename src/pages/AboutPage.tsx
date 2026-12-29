import {
  ArrowRight,
  Code2,
  Globe,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
  Compass,
  CheckCircle2,
  Workflow,
  Users,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { CreativeArrowGraphic } from '../components/AgencyMotion';
import { BASELINE_ABOUT_AGENCY_PILLARS } from '../utils/agencyUpgrade';
import {
  resolvePrimarySectionMedia,
  resolveSectionMediaUrlForViewport,
} from '../utils/websiteMediaCms';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { sanitizeImageSrc } from '../utils/svgSanitizer';
import { OptimizedImage } from '../components/OptimizedImage';
import { OptimizedVideo } from '../components/OptimizedVideo';
import {
  nitroxCover,
  BASELINE_DEVELOPMENT_STEPS,
} from '../data/baselineShowcase';
import {
  resolveSectionSlotVisualUrl,
  STUDIO_SECTION_DEFAULT_VISUALS,
} from '../utils/visualAssetAudit';
import { resolveWebsiteContent } from '../utils/websiteContentConfig';
import { SectionEmptyCard } from '../components/NitroxSkeletons';

interface AboutPageProps {
  onNavigate: (path: string) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  const { settings, departments, sectionMedia, initialLoading } = useSite();
  const isMobileViewport = useIsMobileViewport();
  const aboutHeroMedia = resolvePrimarySectionMedia('about_agency', sectionMedia);
  const aboutHeroMediaUrl = resolveSectionMediaUrlForViewport(aboutHeroMedia, isMobileViewport);
  const fallbackAboutVisual = resolveSectionSlotVisualUrl(
    'about_agency',
    'primary',
    sectionMedia,
    nitroxCover || STUDIO_SECTION_DEFAULT_VISUALS.about_agency || ''
  );
  const workingProcessVisualUrl = resolveSectionSlotVisualUrl(
    'about_agency',
    'working_process',
    sectionMedia,
    '/assets/agency/working-process.jpg'
  );
  const websiteContent = resolveWebsiteContent(settings);

  const pillars = {
    ...BASELINE_ABOUT_AGENCY_PILLARS,
    ...(settings.about_agency_pillars || {}),
  };

  const workingProcess =
    settings.development_steps && settings.development_steps.length > 0
      ? settings.development_steps
      : BASELINE_DEVELOPMENT_STEPS;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 sm:space-y-20">
        {/* 1. PILLAR 1: AGENCY INTRODUCTION — ROYAL BLUE & DEEP NAVY HERO */}
        <ScrollReveal>
          <section className="relative overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-10 items-center bg-gradient-to-br from-[#050814] via-[#1035C7] to-[#164BFF] border-2 border-[#164BFF] text-white rounded-[32px] p-7 sm:p-12 shadow-[0_24px_65px_rgba(8,13,32,0.35)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/20 blur-[110px]"
            />
            <div className="relative z-10 lg:col-span-7 space-y-5">
              <div className="flex items-center gap-2.5 text-xs font-mono font-bold tracking-[0.2em] uppercase text-[#B7FF00]">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#B7FF00]" />
                <span>01 • ABOUT NITROX TECHNOLOGY AGENCY</span>
              </div>

              <div className="relative">
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.05] uppercase text-white">
                  INTERNATIONAL TECHNOLOGY{' '}
                  <br />
                  <span className="inline-block bg-[#B7FF00] text-[#050814] px-3 py-0.5 rounded-xl mt-1">
                    ENGINEERING
                  </span>{' '}
                  AGENCY.
                </h1>
                <CreativeArrowGraphic
                  variant="lime"
                  className="hidden sm:block w-14 h-9 mt-2"
                />
              </div>

              <p className="text-base sm:text-lg leading-relaxed text-white/90">
                {pillars.agency_introduction || settings.company_overview}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {[
                  { label: 'Core Departments', value: '4 Divisions' },
                  { label: 'Core Capabilities', value: 'Web · 3D · SEO · Security' },
                  { label: 'Client Operations', value: 'Global & Remote' },
                  { label: 'Request Tracker', value: 'Live Order & Milestones' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl p-3.5 bg-[#050814]/70 backdrop-blur-md border border-white/20"
                  >
                    <p className="font-display text-sm sm:text-base font-extrabold text-[#B7FF00]">
                      {stat.value}
                    </p>
                    <p className="text-[11px] font-mono text-white/85 mt-0.5">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/order')}
                  className="px-6 py-3 rounded-full text-sm font-extrabold bg-[#B7FF00] text-[#050814] shadow-[0_12px_28px_rgba(183,255,0,0.35)] hover:bg-white transition-all"
                >
                  Order or Book a Project
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/team')}
                  className="px-6 py-3 rounded-full text-sm font-semibold bg-[#050814]/80 backdrop-blur-md border border-white/25 text-white hover:border-[#B7FF00] transition-colors inline-flex items-center gap-2"
                >
                  <Users className="w-4 h-4 text-[#B7FF00]" />
                  <span>Meet Our 4-Department Team</span>
                </button>
              </div>
            </div>

            {/* Right Agency Multi-Department Platform Visual */}
            <div className="relative z-10 lg:col-span-5 flex items-center justify-center">
              <div className="w-full rounded-3xl bg-[#050814]/90 border-2 border-white/20 p-4 space-y-3 shadow-2xl">
                <div className="aspect-[16/11] rounded-2xl overflow-hidden bg-[#101A3B] border border-white/15">
                  {aboutHeroMedia?.media_type === 'video' && (aboutHeroMediaUrl || aboutHeroMedia.media_url) ? (
                    <OptimizedVideo
                      src={aboutHeroMediaUrl || aboutHeroMedia.media_url}
                      poster={sanitizeImageSrc(aboutHeroMedia.thumbnail_url) || fallbackAboutVisual || undefined}
                      ambient
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (aboutHeroMediaUrl && sanitizeImageSrc(aboutHeroMediaUrl)) || fallbackAboutVisual ? (
                    <OptimizedImage
                      src={
                        (aboutHeroMediaUrl && sanitizeImageSrc(aboutHeroMediaUrl)) ||
                        fallbackAboutVisual
                      }
                      alt={
                        aboutHeroMedia?.alt_text ||
                        'NITROX Technology Agency Multi-Department Engineering Visual'
                      }
                      priority
                      sizes="(max-width: 1024px) 100vw, 480px"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="rounded-2xl bg-[#164BFF]/25 border border-[#164BFF]/50 px-5 py-3.5 text-center">
                  <p className="font-display text-sm font-extrabold text-white uppercase">
                    NITROX TECHNOLOGY AGENCY
                  </p>
                  <p className="text-[11px] font-mono text-[#B7FF00]">
                    Software · 3D &amp; Game · UI/UX · Marketing · Cybersecurity
                  </p>
                </div>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* 1B. OUR STORY */}
        <ScrollReveal delayMs={40}>
          <section className="rounded-3xl bg-[#F4F7FF] border border-[#050814]/10 p-6 sm:p-10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#164BFF]">
                  OUR STORY • HOW NITROX TECHNOLOGY EVOLVED
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#050814] mt-1">
                  FROM ENGINEERING LAB TO 4-DEPARTMENT INTERNATIONAL AGENCY.
                </h2>
              </div>
              <span className="px-4 py-1.5 rounded-full text-xs font-mono font-bold bg-[#164BFF] text-white shrink-0">
                4 Specialized Divisions
              </span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#050814]/80">
              NITROX Technology was founded with a singular conviction: high-contrast visual design and rigorous software engineering belong under one roof. What began as focused full-stack web, 3D modeling, and embedded electronics R&amp;D expanded into a structured four-department technology agency uniting Programming &amp; SEO, Creative &amp; 3D/Game/UI-UX Design, Digital Marketing &amp; Brand Graphics, and Project Management &amp; Cybersecurity. Today, every client project is executed with transparent milestone tracking, row-level database security, and direct specialist collaboration.
            </p>
          </section>
        </ScrollReveal>

        {/* 2. PILLAR 2 & 3: MISSION, VISION & BUSINESS GOALS */}
        <section className="space-y-6">
          <ScrollReveal>
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#164BFF]">
                02 &amp; 03 • DIRECTION &amp; OBJECTIVES
              </span>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#050814] mt-1">
                MISSION, VISION &amp; BUSINESS GOALS.
              </h2>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <ScrollReveal delayMs={0}>
              <div className="h-full editorial-card rounded-3xl p-6 space-y-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#164BFF] text-white">
                  <Target className="w-5 h-5" />
                </div>
                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#164BFF]">
                  OUR MISSION
                </span>
                <h3 className="font-display text-xl font-extrabold text-[#050814]">
                  {websiteContent.mission_heading || 'Mission Statement'}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[#050814]/75">
                  {pillars.mission_statement || settings.mission_statement || websiteContent.mission_body}
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={80}>
              <div className="h-full editorial-card rounded-3xl p-6 space-y-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#164BFF] text-white">
                  <Compass className="w-5 h-5" />
                </div>
                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#164BFF]">
                  OUR VISION
                </span>
                <h3 className="font-display text-xl font-extrabold text-[#050814]">
                  {websiteContent.vision_heading || 'Vision Statement'}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[#050814]/75">
                  {pillars.vision_statement || settings.vision_statement || websiteContent.vision_body}
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={160}>
              <div className="h-full rounded-3xl bg-[#164BFF] text-white p-6 space-y-3 shadow-lg">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#B7FF00] text-[#050814]">
                  <Rocket className="w-5 h-5" />
                </div>
                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  DELIVERED GOALS &amp; ROADMAP
                </span>
                <h3 className="font-display text-xl font-extrabold text-white">
                  Current Operations &amp; Strategic Direction
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm text-white/90">
                  {(pillars.business_goals || []).map((goal, idx) => (
                    <li key={`goal-${idx}`} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#B7FF00] shrink-0 mt-0.5" />
                      <span>{typeof goal === 'string' ? goal : String(goal)}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-white/15 space-y-1.5">
                  <span className="block text-[10px] font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                    Near-Term R&amp;D Roadmap
                  </span>
                  <p className="text-[11px] sm:text-xs text-white/85 leading-relaxed">
                    Expanding automated CI/CD observability, AI-assisted engineering workflows, and hardware-to-cloud telemetry connectors while preserving honest delivery scope.
                  </p>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 3. PILLAR 4: WHAT WE DO (CORE CAPABILITIES & DEPARTMENTS) */}
        <section className="space-y-6">
          <ScrollReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#164BFF]">
                  04 • WHAT WE DO
                </span>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#050814] mt-1">
                  CORE AGENCY CAPABILITIES &amp; DIVISIONS.
                </h2>
                <p className="text-sm mt-1 text-[#050814]/70">
                  End-to-end engineering, 3D visual creation, brand marketing, and cybersecurity governance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/solutions')}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors"
              >
                <span>Explore Business Solutions</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(pillars.what_we_do || []).map((item, idx) => (
              <ScrollReveal key={`what-${idx}`} delayMs={idx * 60}>
                <div className="rounded-2xl bg-[#F4F7FF] p-5 flex items-start gap-3.5 border border-[#050814]/10 hover:border-[#164BFF] transition-colors">
                  <div className="w-9 h-9 rounded-xl bg-[#164BFF] text-white flex items-center justify-center shrink-0 font-mono text-xs font-bold">
                    0{idx + 1}
                  </div>
                  <p className="text-xs sm:text-sm text-[#050814]/85 leading-relaxed">
                    {typeof item === 'string' ? item : String(item)}
                  </p>
                </div>
              </ScrollReveal>
            ))}
          </div>

          {departments.length === 0 && !initialLoading ? (
            <SectionEmptyCard
              title="No agency departments published yet"
              description="Departments configured in the Admin Panel will appear here."
              variant="light"
              testId="about-departments-empty"
            />
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {departments.map((dept, idx) => (
              <ScrollReveal key={dept.id} delayMs={idx * 75}>
                <div className="h-full editorial-card rounded-3xl p-6 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#164BFF]/10 text-[#164BFF]">
                        {dept.active_focus || 'Active Division'}
                      </span>
                      <Code2 className="w-5 h-5 text-[#164BFF]" />
                    </div>
                    <h3 className="font-display text-xl font-extrabold text-[#050814]">
                      {dept.name}
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#050814]/75">
                      {dept.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {(dept.technologies || []).map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]"
                      >
                        <TechnologyIcon name={t} size={12} colored />
                        <span>{t}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
          )}
        </section>

        {/* 4. PILLAR 5: WHY CHOOSE US — DEEP BLACK & ROYAL BLUE BLOCK */}
        <ScrollReveal>
          <section className="rounded-3xl bg-[#050814] border border-[#164BFF]/45 text-white p-6 sm:p-10 space-y-6 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#B7FF00]">
                  05 • WHY CHOOSE NITROX TECHNOLOGY
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-1 uppercase">
                  WHY GLOBAL CLIENTS PARTNER WITH US.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/team')}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#B7FF00] hover:underline"
              >
                <span>Inspect Our 4 Specialists</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(pillars.why_choose_us || []).map((reason, idx) => {
                const isObj = reason && typeof reason === 'object';
                const title = isObj
                  ? (reason as { title: string; description: string }).title
                  : `Advantage 0${idx + 1}`;
                const desc = isObj
                  ? (reason as { title: string; description: string }).description
                  : String(reason);
                return (
                  <div
                    key={`why-${idx}-${title}`}
                    className="bg-white/[0.04] border border-white/12 hover:border-[#B7FF00]/60 rounded-2xl p-5 flex items-start gap-3.5 transition-colors"
                  >
                    <ShieldCheck className="w-5 h-5 text-[#B7FF00] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="text-xs font-display font-bold uppercase text-[#B7FF00]">
                        {title}
                      </span>
                      <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                        {desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </ScrollReveal>

        {/* 5. PILLAR 6: OUR WORKING PROCESS */}
        <section className="space-y-6">
          <ScrollReveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-[0.18em] text-[#164BFF]">
                  06 • OUR WORKING PROCESS
                </span>
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#050814] mt-1">
                  HOW WE EXECUTE FROM BRIEF TO LAUNCH.
                </h2>
                <p className="text-sm text-[#050814]/70 mt-1 max-w-2xl">
                  {pillars.working_process_summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/development')}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors"
              >
                <span>Open Full Development Workflow</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </ScrollReveal>

          {workingProcessVisualUrl && (
            <ScrollReveal delayMs={40}>
              <div className="relative rounded-3xl overflow-hidden bg-[#050814] border border-[#164BFF]/35 aspect-[21/7] min-h-[160px] shadow-xl">
                <OptimizedImage
                  src={workingProcessVisualUrl}
                  alt="NITROX Technology 7-Stage Agency Engineering & Delivery Process"
                  priority
                  smoothReveal
                  withSkeleton
                  sizes="(max-width: 768px) 100vw, 1216px"
                  className="w-full h-full object-cover opacity-80"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050814]/90 via-[#050814]/55 to-transparent"
                />
                <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-end sm:justify-center max-w-xl space-y-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                    7-Stage Production Discipline
                  </span>
                  <h3 className="font-display text-lg sm:text-2xl font-extrabold text-white">
                    Structured Milestones, Clear Checkpoints &amp; Trackable Delivery
                  </h3>
                  <p className="text-xs text-white/80 hidden sm:block">
                    Every project moves transparently through discovery, database schema architecture, design, engineering, QA security review, launch, and maintenance.
                  </p>
                </div>
              </div>
            </ScrollReveal>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {workingProcess.slice(0, 6).map((step, idx) => (
              <ScrollReveal key={step.id || step.step_number} delayMs={idx * 65}>
                <div className="h-full editorial-card rounded-3xl p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-lg bg-[#164BFF] text-white font-mono text-xs font-extrabold">
                      STEP {step.step_number}
                    </span>
                    <span className="text-[10px] font-mono font-bold uppercase text-[#164BFF]">
                      {step.tag}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[#050814]">
                    {step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#050814]/75 leading-relaxed">
                    {step.summary}
                  </p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Bottom Agency Standards Bar */}
        <section className="space-y-6 pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                icon: ShieldCheck,
                title: 'Zero Fabricated Claims',
                desc: 'Every capability, project, and specialist profile showcased on this platform represents real development work or clearly labeled R&D.',
              },
              {
                icon: Workflow,
                title: 'Role-Segregated Security',
                desc: 'Four dedicated department leads and row-level PostgreSQL security protecting every client order and deliverable.',
              },
              {
                icon: Globe,
                title: 'International Agency Delivery',
                desc: 'Serving clients locally and globally with structured quotations, milestone tracking, and downloadable handoff packages.',
              },
            ].map((item, idx) => {
              const ItemIcon = item.icon;
              return (
                <ScrollReveal key={item.title} delayMs={idx * 75}>
                  <div className="h-full rounded-2xl bg-[#F4F7FF] border border-[#050814]/10 p-5 space-y-2 hover:border-[#164BFF] transition-colors">
                    <ItemIcon className="w-5 h-5 text-[#164BFF]" />
                    <h3 className="font-display text-base font-extrabold text-[#050814]">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#050814]/75">
                      {item.desc}
                    </p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>

          <div className="rounded-3xl bg-[#050814] text-white border border-[#164BFF]/40 p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                EXPLORE FULL AGENCY CAPABILITIES
              </span>
              <p className="font-display text-lg sm:text-xl font-extrabold text-white">
                Inspect Our Tech Ecosystem, Milestones &amp; Official Credentials
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('/skills')}
                className="px-4 py-2 rounded-full text-xs font-mono font-bold bg-[#164BFF] text-white hover:bg-[#B7FF00] hover:text-[#050814] transition-colors"
              >
                Tech Ecosystem
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/experience')}
                className="px-4 py-2 rounded-full text-xs font-mono font-bold bg-white/10 border border-white/20 text-white hover:border-[#B7FF00] transition-colors"
              >
                Experience &amp; Milestones
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/certificates')}
                className="px-4 py-2 rounded-full text-xs font-mono font-bold bg-[#B7FF00] text-[#050814] hover:bg-white transition-colors"
              >
                Certificates Vault
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
