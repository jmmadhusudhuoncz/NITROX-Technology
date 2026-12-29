import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Code2,
  FolderGit2,
  Layers,
  ShoppingBag,
  Sliders,
  Sparkles,
  Tag,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { TechnologyIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { MediaVideoPlayer } from '../components/MediaVideoPlayer';
import { OptimizedImage } from '../components/OptimizedImage';
import { PromotionalAdSlot } from '../components/PromotionalAdOverlay';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceDetailSkeleton,
} from '../components/NitroxSkeletons';
import { resolveServiceShowcaseMedia } from '../utils/websiteMediaCms';
import {
  getPublishedCustomBlocksForPage,
  resolveWebsiteContent,
} from '../utils/websiteContentConfig';

interface ServiceDetailPageProps {
  slug: string;
  onNavigate: (path: string) => void;
}

export function ServiceDetailPage({ slug, onNavigate }: ServiceDetailPageProps) {
  const {
    services,
    sectionMedia,
    settings,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();
  const normalizedSlug =
    slug === 'seo-digital-marketing' ? 'seo' : slug;
  const serviceIdx = services.findIndex((s) => s.slug === normalizedSlug);
  const service =
    serviceIdx >= 0
      ? services[serviceIdx]
      : services.find((s) => s.slug === slug);
  const websiteContent = resolveWebsiteContent(settings);
  const serviceCustomBlocks = getPublishedCustomBlocksForPage(
    websiteContent,
    'services'
  );

  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [customNotes, setCustomNotes] = useState<string>('');

  const detailLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: !initialLoading && Boolean(service),
    error: dataError,
  });

  if (detailLoadState === 'pending') {
    return (
      <div className="min-h-[70vh] bg-[#FFFFFF] py-10 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <SectionPendingPlaceholder minHeightClass="min-h-[60vh]" />
        </div>
      </div>
    );
  }

  if (detailLoadState === 'skeleton') {
    return <ServiceDetailSkeleton />;
  }

  if (detailLoadState === 'error') {
    return (
      <div className="min-h-[70vh] bg-[#FFFFFF] flex items-center justify-center p-6 sm:p-10">
        <div className="max-w-lg w-full">
          <SectionErrorRetryCard
            title="Unable to Load Service Details"
            message={dataError || 'Could not reach Supabase to load this service specification.'}
            onRetry={() => void refreshBundle()}
            variant="light"
            testId="service-detail-error"
          />
        </div>
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-[70vh] bg-[#FFFFFF] text-[#050814] flex flex-col items-center justify-center p-8 text-center">
        <div className="rounded-3xl bg-[#164BFF] text-white p-8 space-y-4">
          <h1 className="font-display text-2xl font-extrabold text-white">
            Service Not Found
          </h1>
          <button
            type="button"
            onClick={() => onNavigate('/services')}
            className="px-5 py-2.5 rounded-full bg-[#B7FF00] text-[#050814] text-xs font-bold"
          >
            Back to Services
          </button>
        </div>
      </div>
    );
  }

  const coverImg = resolveServiceShowcaseMedia(
    service,
    serviceIdx >= 0 ? serviceIdx : 0,
    sectionMedia
  );

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Back button */}
        <button
          type="button"
          onClick={() => onNavigate('/services')}
          className="inline-flex items-center gap-2 text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All 16 Services</span>
        </button>

        {/* Royal Blue Hero Section */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[32px] bg-[#164BFF] text-white p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-[0_24px_65px_rgba(22, 75, 255,0.32)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
            />
            <div className="relative z-10 lg:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                {service.category_label || 'NITROX SERVICE SPECIFICATION'}
              </span>
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white leading-tight">
                {service.name}
              </h1>
              {service.tagline && (
                <p className="text-base font-semibold text-[#B7FF00]">
                  {service.tagline}
                </p>
              )}
              <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                {service.detailed_description || service.short_description}
              </p>

              {/* Starting Price & Delivery Estimate Pills */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center gap-3">
                  <Tag className="w-5 h-5 text-[#B7FF00] shrink-0" />
                  <div>
                    <p className="text-[10px] font-mono uppercase text-white/75">
                      Starting Price / Quote
                    </p>
                    <p className="font-mono text-sm font-extrabold text-[#B7FF00]">
                      {service.starting_price || 'Custom Quote'}
                    </p>
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center gap-3">
                  <Clock className="w-5 h-5 text-[#B7FF00] shrink-0" />
                  <div>
                    <p className="text-[10px] font-mono uppercase text-white/75">
                      Estimated Delivery
                    </p>
                    <p className="font-mono text-sm font-bold text-white">
                      {service.delivery_estimate || '1–3 Weeks'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `/order?service=${encodeURIComponent(service.name)}`
                    )
                  }
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-extrabold bg-[#B7FF00] text-[#050814] shadow-[0_12px_28px_rgba(183, 255, 0,0.35)] hover:bg-white transition-all"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Book This Service</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/projects')}
                  className="px-6 py-3.5 rounded-full text-sm font-semibold bg-[#050814]/70 border border-white/25 text-white hover:border-[#B7FF00] transition-colors"
                >
                  View Related Projects
                </button>
              </div>
            </div>

            <div className="relative z-10 lg:col-span-5">
              <div className="rounded-3xl bg-[#050814] border border-white/15 p-4 shadow-2xl space-y-3">
                {service.video_url ? (
                  <MediaVideoPlayer
                    videoUrl={service.video_url}
                    posterUrl={coverImg}
                    title={`${service.name} Demonstration Video`}
                    badgeLabel="SERVICE VIDEO"
                    aspectClassName="h-64"
                  />
                ) : coverImg ? (
                  <OptimizedImage
                    src={coverImg}
                    alt={service.name}
                    priority
                    withSkeleton
                    sizes="(max-width: 1024px) 100vw, 480px"
                    className="w-full h-64 object-cover rounded-2xl border border-white/15"
                  />
                ) : (
                  <div className="w-full h-64 rounded-2xl bg-[#050814] flex items-center justify-center text-[#B7FF00]">
                    <Layers className="w-12 h-12" />
                  </div>
                )}

                {service.project_examples && service.project_examples.length > 0 && (
                  <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/12 space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase text-[#B7FF00]">
                      <FolderGit2 className="w-3.5 h-3.5" />
                      <span>Related Agency Projects</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {service.project_examples.map((ex) => (
                        <span
                          key={ex}
                          className="px-2.5 py-0.5 rounded-md text-xs font-mono bg-white/10 border border-white/15 text-white"
                        >
                          {ex}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Deliverables & Technology Stack */}
        <ScrollReveal delayMs={70}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="editorial-card rounded-3xl p-6 space-y-4">
              <h2 className="font-display text-xl font-extrabold text-[#050814]">
                Key Deliverables
              </h2>
              <ul className="space-y-3">
                {(service.deliverables || []).map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-[#050814]/80"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#164BFF] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {Array.isArray(service.client_benefits) &&
                service.client_benefits.length > 0 && (
                  <div className="pt-4 border-t border-[#050814]/10 space-y-2.5">
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#164BFF]">
                      Client Benefits &amp; Outcomes
                    </h3>
                    <ul className="space-y-2">
                      {service.client_benefits.map((benefit) => (
                        <li
                          key={benefit}
                          className="flex items-start gap-2 text-xs sm:text-sm text-[#050814]/80"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#164BFF] shrink-0 mt-1" />
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>

            <div className="editorial-card rounded-3xl p-6 space-y-4 bg-[#F4F7FF]">
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-[#164BFF]" />
                <h2 className="font-display text-xl font-extrabold text-[#050814]">
                  Technologies &amp; Tools Used
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {(service.technologies || []).map((tech) => (
                  <span
                    key={tech}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold bg-white border border-[#050814]/10 text-[#050814]"
                  >
                    <TechnologyIcon name={tech} size={14} colored />
                    <span>{tech}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Process Steps */}
        {service.process_steps && service.process_steps.length > 0 && (
          <ScrollReveal delayMs={110}>
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-extrabold text-[#050814] uppercase">
                SERVICE EXECUTION WORKFLOW
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {service.process_steps.map((st) => (
                  <div
                    key={st.step}
                    className="editorial-card rounded-2xl p-5 space-y-2"
                  >
                    <span className="inline-block font-mono text-xs font-extrabold text-white bg-[#164BFF] px-2.5 py-1 rounded-lg">
                      STEP {st.step}
                    </span>
                    <h3 className="font-display text-lg font-extrabold text-[#050814]">
                      {st.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#050814]/75 leading-relaxed">
                      {st.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* Interactive Service Customization & Quotation Builder */}
        <ScrollReveal delayMs={130}>
          <div
            data-testid="service-customization-builder"
            className="rounded-[28px] bg-[#050814] text-white border-2 border-[#164BFF] p-6 sm:p-8 space-y-6 shadow-[0_24px_60px_rgba(5,8,20,0.22)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  <Sliders className="w-3.5 h-3.5" />
                  <span>INTERACTIVE SERVICE CUSTOMIZATION</span>
                </span>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white mt-1">
                  Customize Your {service.name} Scope
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#164BFF]/35 border border-[#164BFF] text-xs font-mono font-bold text-[#B7FF00] self-start sm:self-auto">
                Tailored Quotation Request
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Required Features Selector */}
              <div className="space-y-2.5">
                <span className="block text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  1. Select Required Deliverables &amp; Features
                </span>
                <div className="space-y-2">
                  {(service.deliverables || []).map((feat) => {
                    const checked = selectedFeatures.includes(feat);
                    return (
                      <button
                        key={feat}
                        type="button"
                        onClick={() =>
                          setSelectedFeatures((prev) =>
                            prev.includes(feat)
                              ? prev.filter((f) => f !== feat)
                              : [...prev, feat]
                          )
                        }
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#164BFF] border-[#B7FF00] text-white'
                            : 'bg-white/[0.04] border-white/12 text-white/80 hover:border-[#164BFF]'
                        }`}
                      >
                        <span className="line-clamp-1">{feat}</span>
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            checked ? 'text-[#B7FF00]' : 'text-white/25'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Add-Ons Selector */}
              <div className="space-y-2.5">
                <span className="block text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  2. Select Optional Agency Add-Ons
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    'Priority Sprint Delivery',
                    'Admin Panel CMS Integration',
                    'Technical SEO & Schema Setup',
                    '3D / Interactive Motion Assets',
                    'PostgreSQL RLS Security Audit',
                    'Post-Launch Support Package',
                  ].map((addon) => {
                    const active = selectedAddons.includes(addon);
                    return (
                      <button
                        key={addon}
                        type="button"
                        onClick={() =>
                          setSelectedAddons((prev) =>
                            prev.includes(addon)
                              ? prev.filter((a) => a !== addon)
                              : [...prev, addon]
                          )
                        }
                        className={`text-left px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-[#B7FF00] border-[#B7FF00] text-[#050814] font-extrabold'
                            : 'bg-white/[0.04] border-white/12 text-white/80 hover:border-[#164BFF]'
                        }`}
                      >
                        <span className="truncate">{addon}</span>
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? 'text-[#050814]' : 'text-white/25'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="service-custom-notes"
                className="block text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]"
              >
                3. Specific Customization Requirements (Optional)
              </label>
              <textarea
                id="service-custom-notes"
                rows={2}
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Describe any custom integrations, target platforms, or workflow requirements..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-[#164BFF]/50 text-xs sm:text-sm text-white placeholder-white/40 focus:outline-none focus:border-[#B7FF00]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
              <p className="text-xs text-white/70">
                Selected:{' '}
                <strong className="text-[#B7FF00]">
                  {selectedFeatures.length} features
                </strong>{' '}
                &amp;{' '}
                <strong className="text-[#B7FF00]">
                  {selectedAddons.length} add-ons
                </strong>
              </p>

              <button
                type="button"
                onClick={() => {
                  const params = new URLSearchParams();
                  params.set('service', service.slug);
                  if (selectedFeatures.length > 0) {
                    params.set('features', selectedFeatures.join(' | '));
                  }
                  if (selectedAddons.length > 0) {
                    params.set('addons', selectedAddons.join(' | '));
                  }
                  if (customNotes.trim()) {
                    params.set('notes', customNotes.trim());
                  }
                  onNavigate(`/order?${params.toString()}`);
                }}
                data-testid="order-customized-service-btn"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs sm:text-sm font-extrabold shadow-[0_10px_28px_rgba(183,255,0,0.35)] transition-all cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Order Customized Service</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </ScrollReveal>

        <PromotionalAdSlot
          placement={
            service.slug.toLowerCase().includes('graphic') ||
            (service.category_label || '').toLowerCase().includes('graphic')
              ? 'graphic_design_promotion'
              : 'service_page_promotion'
          }
          currentPath={`/services/${service.slug}`}
          onNavigate={onNavigate}
          variant="light"
        />
        {serviceCustomBlocks.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {serviceCustomBlocks.map((block) => (
              <div
                key={block.id}
                className="rounded-3xl bg-[#F4F7FF] border border-[#164BFF]/20 p-6 space-y-3"
              >
                {block.eyebrow && (
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#164BFF]">
                    {block.eyebrow}
                  </p>
                )}
                <h2 className="font-display text-xl font-extrabold text-[#050814]">
                  {block.title}
                </h2>
                <p className="text-sm text-[#050814]/80 leading-relaxed">
                  {block.body}
                </p>
                {block.cta_label && block.cta_href && (
                  <button
                    type="button"
                    onClick={() => onNavigate(block.cta_href!)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#164BFF] hover:text-[#050814]"
                  >
                    <span>{block.cta_label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
