import { useMemo } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  Layers,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { OptimizedImage } from '../components/OptimizedImage';
import { resolveSectionSlotVisualUrl } from '../utils/visualAssetAudit';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';

interface ExperiencePageProps {
  onNavigate: (path: string) => void;
}

const EXPERIENCE_PHASE_FALLBACK_VISUALS = [
  '/assets/agency/about-agency.jpg',
  '/assets/agency/software-engineering.jpg',
  '/assets/agency/3d-game-studio.jpg',
  '/assets/agency/uiux-brand-design.jpg',
  '/assets/agency/robotics-cloud-network.jpg',
];

export function ExperiencePage({ onNavigate }: ExperiencePageProps) {
  const {
    experienceMilestones,
    achievements,
    sectionMedia,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();

  const heroBackdropUrl = useMemo(
    () =>
      resolveSectionSlotVisualUrl(
        'why_nitrox',
        'experience_hero',
        sectionMedia,
        '/assets/agency/experience-milestones.jpg'
      ),
    [sectionMedia]
  );

  const publishedMilestones = useMemo(
    () =>
      experienceMilestones
        .filter((m) => m.is_published)
        .sort((a, b) => a.display_order - b.display_order),
    [experienceMilestones]
  );

  const publishedAchievements = useMemo(
    () =>
      achievements
        .filter((a) => a.is_published)
        .sort((a, b) => a.display_order - b.display_order),
    [achievements]
  );

  const expLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: publishedMilestones.length > 0 || publishedAchievements.length > 0,
    error: dataError,
  });

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Royal Blue Hero Header */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[32px] bg-[#164BFF] text-white p-7 sm:p-10 shadow-[0_24px_65px_rgba(22, 75, 255,0.32)]">
            {heroBackdropUrl && (
              <OptimizedImage
                src={heroBackdropUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
            />
            <div className="relative z-10 space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                <span>AGENCY EXPERIENCE &amp; ENGINEERING PROGRESSION</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase text-white">
                AGENCY EXPERIENCE &amp; <span className="nitrox-highlight-word">MILESTONES.</span>
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-white/90">
                An honest chronological timeline of{' '}
                <strong className="text-white">NITROX Technology</strong>
                &apos;s technical progression—from foundational programming and
                multi-department formation to full-stack product engineering,
                interactive 3D/game design, SEO, cybersecurity, and hardware R&amp;D.
              </p>
            </div>
          </div>
        </ScrollReveal>

        {expLoadState === 'pending' ? (
          <SectionPendingPlaceholder minHeightClass="min-h-[320px]" />
        ) : expLoadState === 'skeleton' ? (
          <ServiceGridSkeleton
            columns={3}
            count={3}
            testId="nitrox-skeleton-experience"
          />
        ) : expLoadState === 'error' ? (
          <SectionErrorRetryCard
            title="Unable to load experience milestones"
            message={dataError}
            onRetry={() => void refreshBundle({ silent: false })}
            variant="light"
            testId="experience-error"
          />
        ) : expLoadState === 'empty' ? (
          <SectionEmptyCard
            title="No published experience milestones yet"
            description="Published agency milestones and achievements from the Admin Panel will appear here."
            variant="light"
            testId="experience-empty"
          />
        ) : (
          <>
            {/* Vertical & Connected Visual Timeline */}
            {publishedMilestones.length > 0 && (
              <section className="relative space-y-6">
                <div className="hidden md:block absolute left-8 top-6 bottom-6 w-1 bg-gradient-to-b from-[#164BFF] via-[#B7FF00] to-[#164BFF] rounded-full opacity-80" />

                {publishedMilestones.map((m, idx) => {
                  const phaseVisual =
                    m.image_url ||
                    EXPERIENCE_PHASE_FALLBACK_VISUALS[
                      idx % EXPERIENCE_PHASE_FALLBACK_VISUALS.length
                    ];
                  return (
                    <ScrollReveal key={m.id} delayMs={idx * 65}>
                      <div className="relative md:pl-24 transition-all">
                        {/* Timeline Node Badge */}
                        <div className="hidden md:flex absolute left-2.5 top-5 w-12 h-12 rounded-2xl bg-[#164BFF] border-2 border-[#B7FF00] text-white items-center justify-center shadow-lg z-10">
                          {idx === 0 ? (
                            <Compass className="w-5 h-5" />
                          ) : idx === 1 ? (
                            <Code2 className="w-5 h-5" />
                          ) : idx === 2 ? (
                            <Layers className="w-5 h-5" />
                          ) : idx === 3 ? (
                            <BrainCircuit className="w-5 h-5" />
                          ) : idx === 4 ? (
                            <Cpu className="w-5 h-5" />
                          ) : (
                            <Rocket className="w-5 h-5" />
                          )}
                        </div>

                        <div className="editorial-card rounded-3xl p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                          <div
                            className={
                              phaseVisual
                                ? 'lg:col-span-8 space-y-2.5'
                                : 'lg:col-span-12 space-y-2.5'
                            }
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-3 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#B7FF00] text-[#050814]">
                                {m.period_label}
                              </span>
                              <span className="px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#164BFF]/10 text-[#164BFF]">
                                {m.category}
                              </span>
                            </div>
                            <h2 className="font-display text-2xl font-extrabold text-[#050814]">
                              {m.title}
                            </h2>
                            <p className="text-xs sm:text-sm text-[#050814]/75 leading-relaxed">
                              {m.description}
                            </p>
                          </div>

                          {phaseVisual && (
                            <div className="lg:col-span-4">
                              <OptimizedImage
                                src={phaseVisual}
                                alt={m.title}
                                smoothReveal
                                withSkeleton
                                sizes="(max-width: 1024px) 100vw, 320px"
                                className="w-full h-36 object-cover rounded-2xl border border-[#050814]/10"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </ScrollReveal>
                  );
                })}
              </section>
            )}

            {/* Verified Achievements & Technical Milestones */}
            {publishedAchievements.length > 0 && (
              <section className="space-y-6 pt-4">
                <ScrollReveal>
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#050814] uppercase">
                        VERIFIED TECHNICAL MILESTONES &amp; ACHIEVEMENTS.
                      </h2>
                      <p className="text-sm text-[#050814]/70 mt-1">
                        Real project deliveries and multi-domain engineering milestones (fully editable in the Admin Panel).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/certificates')}
                      className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors shrink-0"
                    >
                      <span>View Verified Certificates</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </ScrollReveal>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {publishedAchievements.map((ach, idx) => (
                    <ScrollReveal key={ach.id} delayMs={idx * 75}>
                      <div className="h-full editorial-card rounded-3xl p-6 flex flex-col justify-between space-y-4">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#164BFF]/10 text-[#164BFF]">
                              {ach.category}
                            </span>
                            {ach.date_label && (
                              <span className="text-xs font-mono text-[#050814]/65">
                                {ach.date_label}
                              </span>
                            )}
                          </div>

                          {ach.metric_label && (
                            <p className="font-mono text-xs font-extrabold text-[#164BFF]">
                              {ach.metric_label}
                            </p>
                          )}

                          <h3 className="font-display text-lg font-extrabold text-[#050814]">
                            {ach.title}
                          </h3>
                          <p className="text-xs text-[#050814]/75 leading-relaxed">
                            {ach.description}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#050814]/10 flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#164BFF]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#164BFF]" />
                          <span>Verified NITROX Milestone</span>
                        </div>
                      </div>
                    </ScrollReveal>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Bottom CTA */}
        <ScrollReveal>
          <section className="rounded-3xl bg-[#164BFF] text-white p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-xl">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Want to Build the Next Milestone Together?
              </h2>
              <p className="text-xs sm:text-sm text-white/85 mt-1">
                Explore our portfolio, inspect official credentials, or reach out directly to start a collaboration.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/certificates')}
                className="px-5 py-2.5 rounded-full text-xs font-bold bg-white/15 border border-white/25 text-white hover:bg-white/25 transition-colors"
              >
                Certificates Vault
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/projects')}
                className="px-5 py-2.5 rounded-full text-xs font-bold bg-white/15 border border-white/25 text-white hover:bg-white/25 transition-colors"
              >
                View Projects
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full text-xs font-extrabold bg-[#B7FF00] text-[#050814] hover:bg-white transition-colors"
              >
                <span>Let&apos;s Talk</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </ScrollReveal>
      </div>
    </div>
  );
}
