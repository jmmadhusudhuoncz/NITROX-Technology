import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Cpu,
  Database,
  Gamepad2,
  Globe,
  Layers,
  Layout,
  Palette,
  Rocket,
  Server,
  ShieldCheck,
  Sliders,
  Smartphone,
  Tag,
  TrendingUp,
  Video,
  X,
} from 'lucide-react';
import type { Service, WebsiteSectionMedia } from '../types/database';
import { OptimizedImage } from './OptimizedImage';
import { TechnologyIcon } from './TechnologyIcon';
import { ScrollReveal } from './ScrollReveal';
import { resolveServiceShowcaseMedia } from '../utils/websiteMediaCms';

interface HomeServicesGridProps {
  services: Service[];
  sectionMedia: WebsiteSectionMedia[];
  headingTitle: string;
  isCustomTitle: boolean;
  headingSubtitle: string;
  onNavigate: (path: string) => void;
  onRequestServiceQuote: (serviceName: string) => void;
}

function getServiceIcon(iconName?: string | null) {
  switch ((iconName || '').toLowerCase()) {
    case 'layout':
      return Layout;
    case 'server':
      return Server;
    case 'code':
    case 'code2':
    case 'terminal':
      return Code2;
    case 'cpu':
      return Cpu;
    case 'smartphone':
      return Smartphone;
    case 'gamepad':
    case 'gamepad2':
      return Gamepad2;
    case 'box':
      return Box;
    case 'braincircuit':
    case 'brain':
      return BrainCircuit;
    case 'palette':
    case 'pen-tool':
      return Palette;
    case 'layers':
      return Layers;
    case 'rocket':
      return Rocket;
    case 'cloud':
      return Cloud;
    case 'shieldcheck':
      return ShieldCheck;
    case 'database':
      return Database;
    case 'video':
      return Video;
    case 'trending-up':
    case 'trendingup':
    case 'megaphone':
      return TrendingUp;
    default:
      return Globe;
  }
}

function cleanCategoryLabel(raw?: string | null): string {
  if (!raw) return 'Technology Service';
  return raw.replace(/^[A-Z]\.\s*/i, '').trim();
}

export function HomeServicesGrid({
  services,
  sectionMedia,
  headingTitle,
  isCustomTitle,
  headingSubtitle,
  onNavigate,
  onRequestServiceQuote,
}: HomeServicesGridProps) {
  const [selectedGroup, setSelectedGroup] = useState<string>('All');
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [selectedCustomOptions, setSelectedCustomOptions] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedService) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedService(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedService]);

  const categoryGroups = useMemo(() => {
    const groups = new Set<string>(['All']);
    services.forEach((s) => {
      if (s.category_label) {
        groups.add(cleanCategoryLabel(s.category_label));
      }
    });
    return Array.from(groups);
  }, [services]);

  const filteredServices = useMemo(() => {
    if (selectedGroup === 'All') return services;
    return services.filter(
      (s) => cleanCategoryLabel(s.category_label) === selectedGroup
    );
  }, [services, selectedGroup]);

  const openServiceModal = (service: Service) => {
    setSelectedService(service);
    setSelectedCustomOptions([]);
  };

  const toggleCustomOption = (label: string) => {
    setSelectedCustomOptions((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      {/* Section Header + Category Filters */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-mono text-white/65">
            <span className="font-bold text-[#B7FF00]">04</span>
            <span aria-hidden="true">·</span>
            <span>Our Services</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-white leading-[1.08] text-balance">
            {isCustomTitle ? (
              headingTitle
            ) : (
              <>
                Comprehensive Technology{' '}
                <span className="text-[#B7FF00]">Services.</span>
              </>
            )}
          </h2>
          <p className="text-sm sm:text-[15px] text-white/75 leading-relaxed max-w-xl">
            {headingSubtitle}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter services by discipline"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0A1330]/90 border border-white/10 self-start lg:self-auto"
        >
          {categoryGroups.map((group) => {
            const active = group === selectedGroup;
            return (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedGroup(group)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] ${
                  active
                    ? 'bg-[#B7FF00] text-[#050814]'
                    : 'text-white/75 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {group}
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive 3-Column Visual Service Cards Grid (15 Services = 5 Complete Rows on Desktop) */}
      <div
        data-testid="home-services-grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
      >
        {filteredServices.map((service, idx) => {
          const IconComponent = getServiceIcon(service.icon_name);
          const photoSrc = resolveServiceShowcaseMedia(service, idx, sectionMedia);
          const categoryText = cleanCategoryLabel(service.category_label);

          return (
            <ScrollReveal key={service.id} delayMs={(idx % 3) * 35} className="h-full min-w-0">
              <article
                data-testid={`home-service-card-${service.slug}`}
                className="group rounded-[22px] nitrox-glass-card overflow-hidden flex flex-col justify-between h-full"
              >
                <div>
                  {/* Visual Cover Frame */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#081230]">
                    {photoSrc ? (
                      <OptimizedImage
                        src={photoSrc}
                        alt={service.name}
                        smoothReveal
                        referrerPolicy="no-referrer"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0B173D] via-[#081230] to-[#050814]">
                        <IconComponent className="w-10 h-10 text-[#164BFF]/55" />
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/30 to-transparent"
                    />

                    {/* Crisp Icon Mark */}
                    <div className="absolute top-3.5 left-3.5 w-10 h-10 rounded-xl bg-[#164BFF] text-[#B7FF00] flex items-center justify-center shadow-lg border border-white/20">
                      <IconComponent className="w-4.5 h-4.5" />
                    </div>
                  </div>

                  {/* Content Body */}
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-white/55 tabular-nums">
                      <span className="text-[#B7FF00] font-semibold">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{categoryText}</span>
                    </div>

                    <h3 className="font-display text-lg font-extrabold text-white group-hover:text-[#B7FF00] transition-colors leading-snug">
                      {service.name}
                    </h3>

                    <p className="text-xs sm:text-[13px] text-white/75 leading-relaxed line-clamp-2">
                      {service.short_description || service.tagline}
                    </p>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="px-5 py-3.5 border-t border-white/10 bg-[#050814]/45 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openServiceModal(service)}
                    data-testid={`service-details-btn-${service.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90 hover:text-[#B7FF00] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00] rounded"
                  >
                    <span>Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRequestServiceQuote(service.name)}
                    data-testid={`service-quote-btn-${service.slug}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span>Get Quote</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            </ScrollReveal>
          );
        })}
      </div>

      {/* Service Detail Modal (Portaled above sticky header) */}
      {selectedService &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedService.name} Service Details`}
            data-testid="home-service-detail-modal"
            className="fixed inset-0 z-[80] bg-[#050814]/92 md:backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setSelectedService(null)}
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-[28px] bg-[#070D22] border border-[#164BFF]/60 text-white shadow-[0_32px_90px_rgba(5,8,20,0.95)] p-6 sm:p-8 space-y-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 text-xs font-mono text-white/60">
                  <span className="text-[#B7FF00] font-bold">
                    {cleanCategoryLabel(selectedService.category_label)}
                  </span>
                  {selectedService.delivery_estimate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Est. {selectedService.delivery_estimate}</span>
                    </>
                  )}
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {selectedService.name}
                </h3>
                {selectedService.tagline && (
                  <p className="text-sm text-[#B7FF00] font-semibold">
                    {selectedService.tagline}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedService(null)}
                aria-label="Close service details"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-[#B7FF00] text-white hover:text-[#050814] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-white/85 leading-relaxed">
              {selectedService.detailed_description || selectedService.short_description}
            </p>

            {/* Quote & Delivery Info (Configured by Admin) */}
            {(selectedService.starting_price || selectedService.delivery_estimate) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {selectedService.starting_price && (
                  <div className="rounded-2xl bg-[#0B1538] border border-white/10 p-4 flex items-center gap-3">
                    <Tag className="w-4.5 h-4.5 text-[#B7FF00] shrink-0" />
                    <div>
                      <div className="text-[11px] font-mono text-white/55">Pricing Model</div>
                      <div className="text-sm font-bold text-white">
                        {selectedService.starting_price}
                      </div>
                    </div>
                  </div>
                )}
                {selectedService.delivery_estimate && (
                  <div className="rounded-2xl bg-[#0B1538] border border-white/10 p-4 flex items-center gap-3">
                    <Clock className="w-4.5 h-4.5 text-[#B7FF00] shrink-0" />
                    <div>
                      <div className="text-[11px] font-mono text-white/55">
                        Typical Delivery Window
                      </div>
                      <div className="text-sm font-bold text-white">
                        {selectedService.delivery_estimate}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Deliverables & Interactive Customization Scope */}
            {Array.isArray(selectedService.deliverables) &&
              selectedService.deliverables.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#B7FF00]">
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Deliverables &amp; Selectable Scope Options</span>
                    </div>
                    <span className="text-[11px] text-white/55">
                      Optional: click items to include in quote
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedService.deliverables.map((item) => {
                      const active = selectedCustomOptions.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleCustomOption(item)}
                          aria-pressed={active}
                          className={`text-left p-3 rounded-xl border text-xs sm:text-[13px] flex items-start gap-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#164BFF]/30 border-[#B7FF00] text-white'
                              : 'bg-[#0B1538]/70 border-white/10 text-white/85 hover:border-[#164BFF]/70'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              active ? 'text-[#B7FF00]' : 'text-white/40'
                            }`}
                          />
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {Array.isArray(selectedService.client_benefits) &&
              selectedService.client_benefits.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <h4 className="text-xs font-mono font-bold text-[#B7FF00]">
                    Client Benefits &amp; Expected Outcomes
                  </h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedService.client_benefits.map((benefit) => (
                      <li
                        key={benefit}
                        className="flex items-start gap-2 text-xs text-white/85 bg-[#0B1538]/60 border border-white/10 rounded-xl p-2.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#B7FF00] shrink-0 mt-0.5" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {/* Technologies */}
            {Array.isArray(selectedService.technologies) &&
              selectedService.technologies.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <h4 className="text-xs font-mono font-bold text-white/65">
                    Technologies &amp; Tooling
                  </h4>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {selectedService.technologies.map((tech) => (
                      <span
                        key={tech}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-white/90"
                      >
                        <TechnologyIcon name={tech} size={14} colored />
                        <span>{tech}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

            {/* Process Steps */}
            {Array.isArray(selectedService.process_steps) &&
              selectedService.process_steps.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <h4 className="text-xs font-mono font-bold text-white/65">Delivery Process</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {selectedService.process_steps.map((ps) => (
                      <div
                        key={ps.step + ps.title}
                        className="rounded-xl bg-[#0B1538]/75 border border-white/10 p-3.5 space-y-1"
                      >
                        <div className="font-mono text-[11px] font-bold text-[#B7FF00] tabular-nums">
                          {ps.step}
                        </div>
                        <div className="text-xs font-bold text-white">{ps.title}</div>
                        <p className="text-[11px] text-white/70 leading-relaxed">
                          {ps.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Footer Actions */}
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const slug = selectedService.slug;
                  setSelectedService(null);
                  onNavigate(`/services/${slug}`);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <span>Open Full Service Page</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#B7FF00]" />
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const name = selectedService.name;
                    setSelectedService(null);
                    onRequestServiceQuote(name);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B7FF00] hover:bg-[#C8FF33] text-[#050814] text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
                >
                  <span>Request Service / Get Quote</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          </div>,
          document.body
        )}
    </div>
  );
}
