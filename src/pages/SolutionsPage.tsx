import { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Box,
  TrendingUp,
  ShieldCheck,
  Sparkles,
  ShoppingBag,
  Layers,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { OptimizedImage } from '../components/OptimizedImage';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { resolveSectionSlotVisualUrl } from '../utils/visualAssetAudit';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';

interface SolutionsPageProps {
  onNavigate: (path: string) => void;
}

const SOLUTION_ICONS: Record<string, typeof Code2> = {
  Code2,
  Box,
  TrendingUp,
  ShieldCheck,
  Layers,
};

const SOLUTION_FALLBACK_VISUALS = [
  '/assets/agency/software-engineering.jpg',
  '/assets/agency/3d-game-studio.jpg',
  '/assets/agency/uiux-brand-design.jpg',
  '/assets/agency/robotics-cloud-network.jpg',
];

export function SolutionsPage({ onNavigate }: SolutionsPageProps) {
  const { solutions, sectionMedia, initialLoading, dataError, refreshBundle } = useSite();
  const solutionsBackdropUrl = useMemo(
    () =>
      resolveSectionSlotVisualUrl(
        'why_nitrox',
        'solutions_hero',
        sectionMedia,
        '/assets/agency/business-solutions.jpg'
      ),
    [sectionMedia]
  );

  const publishedSolutions = useMemo(() => {
    const raw = Array.isArray(solutions) ? solutions : [];
    return raw
      .filter((s) => s.is_published)
      .sort((a, b) => a.display_order - b.display_order);
  }, [solutions]);

  const solutionsLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: publishedSolutions.length > 0,
    error: dataError,
  });

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Royal Blue Hero */}
        <ScrollReveal>
          <section className="relative overflow-hidden rounded-[32px] bg-[#164BFF] text-white p-7 sm:p-11 space-y-5 shadow-[0_24px_65px_rgba(22, 75, 255,0.32)]">
            {solutionsBackdropUrl && (
              <OptimizedImage
                src={solutionsBackdropUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-15"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
            />
            <div className="relative z-10 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                <span>NITROX TECHNOLOGY · BUSINESS SOLUTIONS HUB</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase text-white max-w-4xl leading-[1.06]">
                TURNKEY BUSINESS <span className="nitrox-highlight-word">SOLUTIONS</span> &amp; DIGITAL ARCHITECTURES.
              </h1>
              <p className="text-sm sm:text-base text-white/90 max-w-3xl leading-relaxed">
                Structured, production-ready agency solution packages spanning enterprise
                web platforms, 3D &amp; game visualization, SEO &amp; brand growth engines,
                and cybersecurity governance—led by our four specialized departments.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/order')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-extrabold bg-[#B7FF00] text-[#050814] shadow-[0_10px_24px_rgba(183, 255, 0,0.35)] hover:bg-white transition-all"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Order a Solution Package</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/services')}
                  className="px-6 py-3 rounded-full text-sm font-semibold bg-[#050814]/70 border border-white/25 text-white hover:border-[#B7FF00] transition-colors"
                >
                  Compare All Services
                </button>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* Solutions Grid */}
        {solutionsLoadState === 'pending' ? (
          <SectionPendingPlaceholder minHeightClass="min-h-[320px]" />
        ) : solutionsLoadState === 'skeleton' ? (
          <ServiceGridSkeleton
            columns={3}
            count={4}
            testId="nitrox-skeleton-solutions"
          />
        ) : solutionsLoadState === 'error' ? (
          <SectionErrorRetryCard
            title="Unable to load solution packages"
            message={dataError}
            onRetry={() => void refreshBundle({ silent: false })}
            variant="light"
            testId="solutions-error"
          />
        ) : solutionsLoadState === 'empty' ? (
          <SectionEmptyCard
            title="No published business solutions yet"
            description="Published turnkey solution packages will appear here once added in the Admin Panel."
            variant="light"
            testId="solutions-empty"
          />
        ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {publishedSolutions.map((sol, idx) => {
            const Icon = SOLUTION_ICONS[sol.icon_name] || Layers;
            const solutionVisual =
              sol.cover_image ||
              SOLUTION_FALLBACK_VISUALS[idx % SOLUTION_FALLBACK_VISUALS.length];
            const solutionAudience = sol.target_audience || sol.specialist_name;
            const solutionSummary = sol.description || sol.summary;
            const deliverablesList =
              sol.key_deliverables && sol.key_deliverables.length > 0
                ? sol.key_deliverables
                : sol.deliverables || [];

            return (
              <ScrollReveal key={sol.id} delayMs={idx * 75}>
                <div className="h-full editorial-card rounded-3xl overflow-hidden flex flex-col justify-between">
                  <div>
                    {solutionVisual && (
                      <div className="relative h-40 bg-[#050814] overflow-hidden">
                        <OptimizedImage
                          src={solutionVisual}
                          alt={sol.title}
                          smoothReveal
                          withSkeleton
                          sizes="(max-width: 768px) 100vw, 580px"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050814]/85 via-transparent to-transparent" />
                        <span className="absolute top-3 right-3 px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#050814]/85 text-[#B7FF00] border border-white/15">
                          {sol.department}
                        </span>
                      </div>
                    )}

                    <div className="p-6 sm:p-8 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#164BFF] text-white flex items-center justify-center shadow-md">
                          <Icon className="w-6 h-6" />
                        </div>
                        {!solutionVisual && (
                          <span className="px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#164BFF]/10 text-[#164BFF]">
                            {sol.department}
                          </span>
                        )}
                      </div>

                      <div>
                        {solutionAudience && (
                          <p className="text-xs font-mono font-bold text-[#164BFF]">
                            Lead / Scope: {solutionAudience}
                          </p>
                        )}
                        <h2 className="font-display text-2xl font-extrabold text-[#050814] mt-1">
                          {sol.title}
                        </h2>
                        <p className="text-sm font-semibold text-[#164BFF] mt-1">
                          {sol.tagline}
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm text-[#050814]/75 leading-relaxed">
                        {solutionSummary}
                      </p>

                      {deliverablesList.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <p className="text-[11px] font-mono font-bold uppercase text-[#164BFF]">
                            Included Solution Deliverables
                          </p>
                          <ul className="space-y-1.5">
                            {deliverablesList.map((deliv) => (
                              <li
                                key={deliv}
                                className="flex items-start gap-2 text-xs sm:text-sm text-[#050814]/80"
                              >
                                <CheckCircle2 className="w-4 h-4 text-[#164BFF] shrink-0 mt-0.5" />
                                <span>{deliv}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-6 sm:px-8 pb-6 sm:pb-8 pt-5 border-t border-[#050814]/10 space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {(sol.technologies || []).map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]"
                        >
                          <TechnologyIcon name={t} size={12} colored />
                          <span>{t}</span>
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate('/team')}
                        className="text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors"
                      >
                        Meet Department Lead →
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(
                            `/order?service=${encodeURIComponent(sol.title)}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B7FF00] hover:bg-[#164BFF] text-[#050814] hover:text-white text-xs font-extrabold transition-colors"
                      >
                        <span>Request Quotation</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </section>
        )}
      </div>
    </div>
  );
}
