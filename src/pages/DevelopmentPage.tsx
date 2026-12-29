import { useState, useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  FileText,
  Palette,
  Code2,
  ShieldCheck,
  Rocket,
  Wrench,
  Sparkles,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { BASELINE_DEVELOPMENT_STEPS } from '../data/baselineShowcase';
import { resolveSectionSlotVisualUrl } from '../utils/visualAssetAudit';
import { resolveWebsiteContent } from '../utils/websiteContentConfig';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';

interface DevelopmentPageProps {
  onNavigate: (path: string) => void;
}

const STEP_ICONS = [Compass, FileText, Palette, Code2, ShieldCheck, Rocket, Wrench];

const DEV_MODULE_FALLBACK_VISUALS = [
  '/assets/agency/software-engineering.jpg',
  '/assets/agency/3d-game-studio.jpg',
  '/assets/agency/uiux-brand-design.jpg',
  '/assets/agency/robotics-cloud-network.jpg',
];

export function DevelopmentPage({ onNavigate }: DevelopmentPageProps) {
  const { developmentSections, settings, sectionMedia, initialLoading, dataError, refreshBundle } = useSite();
  const websiteCopy = useMemo(() => resolveWebsiteContent(settings), [settings]);
  const devLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: developmentSections.length > 0,
    error: dataError,
  });
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const devHeroImage = useMemo(
    () =>
      resolveSectionSlotVisualUrl(
        'why_nitrox',
        'development_hero',
        sectionMedia,
        '/assets/agency/working-process.jpg'
      ),
    [sectionMedia]
  );

  const workflowStages = useMemo(() => {
    const raw =
      settings.development_steps && settings.development_steps.length > 0
        ? settings.development_steps
        : BASELINE_DEVELOPMENT_STEPS;
    return raw.map((st, idx) => ({
      ...st,
      icon: STEP_ICONS[idx % STEP_ICONS.length],
    }));
  }, [settings.development_steps]);

  const activeStage = workflowStages[activeStageIdx] || workflowStages[0];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Royal Blue Hero */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[32px] bg-[#164BFF] text-white p-7 sm:p-10 lg:p-12 shadow-[0_24px_65px_rgba(22, 75, 255,0.32)]">
            {devHeroImage && (
              <OptimizedImage
                src={devHeroImage}
                alt=""
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
            />
            <div className="relative z-10 space-y-4 max-w-3xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                <span>{websiteCopy.development_eyebrow}</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase text-white">
                FROM IDEA TO{' '}
                <span className="nitrox-highlight-word">WORKING PRODUCT.</span>
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-white/90">
                Every NITROX Technology project follows our structured{' '}
                {workflowStages.length}-stage engineering workflow—ensuring architectural
                clarity, database security, and responsive visual polish at every step.
              </p>
            </div>
          </div>
        </ScrollReveal>

        {/* Connected Visual Timeline + Animated Progress Path */}
        <ScrollReveal delayMs={70}>
          <section className="space-y-8">
            <div className="relative">
              <div className="hidden lg:block absolute top-8 left-10 right-10 h-1.5 bg-[#050814]/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#164BFF] to-[#B7FF00] transition-all duration-500"
                  style={{
                    width: `${((activeStageIdx + 1) / Math.max(1, workflowStages.length)) * 100}%`,
                  }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 relative z-10">
                {workflowStages.map((stage, idx) => {
                  const StageIcon = stage.icon;
                  const isSelected = idx === activeStageIdx;
                  const isCompleted = idx <= activeStageIdx;
                  return (
                    <button
                      key={stage.id || stage.step_number}
                      type="button"
                      onClick={() => setActiveStageIdx(idx)}
                      className={`rounded-2xl p-4 text-left lg:text-center flex flex-col lg:items-center transition-all duration-300 ${
                        isSelected
                          ? 'bg-[#164BFF] text-white border-2 border-[#B7FF00] shadow-[0_12px_32px_rgba(22, 75, 255,0.34)] -translate-y-1'
                          : 'editorial-card hover:border-[#164BFF]'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center mb-2.5 font-mono text-xs font-extrabold transition-all ${
                          isSelected
                            ? 'bg-[#B7FF00] text-[#050814]'
                            : isCompleted
                            ? 'bg-[#164BFF]/15 text-[#164BFF]'
                            : 'bg-[#F4F7FF] text-[#050814]/60'
                        }`}
                      >
                        <StageIcon className="w-5 h-5" />
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          isSelected ? 'text-[#B7FF00]' : 'text-[#164BFF]'
                        }`}
                      >
                        STAGE {stage.step_number}
                      </span>
                      <h2
                        className={`font-display text-base font-extrabold mt-0.5 ${
                          isSelected ? 'text-white' : 'text-[#050814]'
                        }`}
                      >
                        {stage.title}
                      </h2>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Stage Inspector Card */}
            {activeStage && (
              <div className="rounded-3xl bg-[#050814] text-white border border-[#164BFF]/45 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-2xl">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="px-3 py-1 rounded-full text-xs font-mono font-extrabold bg-[#B7FF00] text-[#050814]">
                      STAGE {activeStage.step_number}
                    </span>
                    <span className="text-xs font-mono font-bold text-[#B7FF00] uppercase">
                      {activeStage.tag}
                    </span>
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {activeStage.step_number} • {activeStage.title}
                  </h3>
                  <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                    {activeStage.summary}
                  </p>
                </div>

                <div className="lg:col-span-5 bg-white/[0.06] rounded-2xl p-5 border border-[#164BFF]/50 space-y-3">
                  <p className="text-xs font-mono font-bold uppercase text-[#B7FF00]">
                    Stage {activeStage.step_number} Outputs &amp; Checkpoints
                  </p>
                  <ul className="space-y-2">
                    {(activeStage.deliverables || []).map((d) => (
                      <li
                        key={d}
                        className="flex items-center gap-2 text-xs sm:text-sm font-medium text-white"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#B7FF00] shrink-0" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </section>
        </ScrollReveal>

        {/* Development Capabilities & Architecture Sections */}
        <section className="space-y-6">
          <ScrollReveal>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#050814] uppercase">
                ENGINEERING DOMAINS &amp; ARCHITECTURE.
              </h2>
              <p className="text-sm text-[#050814]/70 mt-1">
                Technical capabilities powering NITROX Technology digital products.
              </p>
            </div>
          </ScrollReveal>

          {devLoadState === 'pending' ? (
            <SectionPendingPlaceholder minHeightClass="min-h-[260px]" />
          ) : devLoadState === 'skeleton' ? (
            <ServiceGridSkeleton
              columns={3}
              count={4}
              testId="nitrox-skeleton-development-sections"
            />
          ) : devLoadState === 'error' ? (
            <SectionErrorRetryCard
              title="Unable to load engineering domains"
              message={dataError}
              onRetry={() => void refreshBundle({ silent: false })}
              variant="light"
              testId="development-sections-error"
            />
          ) : devLoadState === 'empty' ? (
            <SectionEmptyCard
              title="No published engineering domains yet"
              description="Published development modules from the Admin Panel will appear here."
              variant="light"
              testId="development-sections-empty"
            />
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {developmentSections.map((sec, idx) => {
              const moduleVisual =
                sec.image_url ||
                DEV_MODULE_FALLBACK_VISUALS[idx % DEV_MODULE_FALLBACK_VISUALS.length];
              return (
              <ScrollReveal key={sec.id} delayMs={(idx % 2) * 85}>
                <div className="h-full editorial-card rounded-3xl overflow-hidden flex flex-col justify-between">
                  <div>
                    {moduleVisual && (
                      <div className="relative h-40 bg-[#050814] overflow-hidden">
                        <OptimizedImage
                          src={moduleVisual}
                          alt={sec.title}
                          smoothReveal
                          withSkeleton
                          sizes="(max-width: 768px) 100vw, 580px"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050814]/80 via-transparent to-transparent" />
                        <span className="absolute top-3 left-3 font-mono text-xs font-extrabold text-white bg-[#164BFF] px-3 py-1 rounded-full shadow">
                          MODULE {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>
                    )}
                    <div className="p-6 space-y-3">
                      {!moduleVisual && (
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-extrabold text-white bg-[#164BFF] px-3 py-1 rounded-full">
                            MODULE {String(idx + 1).padStart(2, '0')}
                          </span>
                        </div>
                      )}
                      <h3 className="font-display text-xl font-extrabold text-[#050814]">
                        {sec.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#050814]/75 leading-relaxed">
                        {sec.full_description || sec.short_description}
                      </p>

                    {sec.highlights && sec.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {sec.highlights.map((h) => (
                          <li
                            key={h}
                            className="flex items-start gap-2 text-xs text-[#050814]/80"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#164BFF] shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    </div>
                  </div>

                  <div className="px-6 pb-6 flex flex-wrap gap-1.5 pt-3 border-t border-[#050814]/10">
                    {(sec.technologies || []).map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]"
                      >
                        <TechnologyIcon name={t} size={12} colored />
                        <span>{t}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </ScrollReveal>
              );
            })}
          </div>
          )}
        </section>

        {/* Bottom CTA */}
        <ScrollReveal>
          <section className="rounded-3xl bg-[#164BFF] text-white p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-extrabold text-white">
                Ready to Move From Stage 01 Discover to Production Launch?
              </h2>
              <p className="text-xs sm:text-sm text-white/85">
                Submit your project brief and timeline to start engineering with NITROX Technology.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="shrink-0 inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-extrabold bg-[#B7FF00] text-[#050814] hover:bg-white transition-all"
            >
              <span>Start Discovery</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        </ScrollReveal>
      </div>
    </div>
  );
}
