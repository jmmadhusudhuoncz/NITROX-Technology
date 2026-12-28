import { useMemo } from 'react';
import {
  MapPin,
  Sparkles,
  ExternalLink,
  Clock,
  ArrowRight,
  ShoppingBag,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { generateQrMatrix } from '../utils/qrCode';
import { SocialPlatformIcon } from '../components/TechnologyIcon';
import { ScrollReveal } from '../components/ScrollReveal';
import { CreativeArrowGraphic } from '../components/AgencyMotion';
import { ProjectInquiryForm } from '../components/ProjectInquiryForm';
import { sanitizeSafeUrl } from '../utils/svgSanitizer';
import {
  BASELINE_CONTACT_CHANNELS,
  sanitizePublicAgencyEmail,
} from '../data/baselineShowcase';

interface ContactPageProps {
  onNavigate: (path: string) => void;
}

export function ContactPage({ onNavigate }: ContactPageProps) {
  const { settings } = useSite();

  const activeChannels = useMemo(() => {
    const raw =
      settings.contact_channels && settings.contact_channels.length > 0
        ? settings.contact_channels
        : BASELINE_CONTACT_CHANNELS;
    return raw
      .filter((ch) => ch.is_enabled)
      .map((ch) =>
        ch.platform === 'email'
          ? {
              ...ch,
              value: sanitizePublicAgencyEmail(ch.value),
              url: `mailto:${sanitizePublicAgencyEmail(ch.value)}`,
              username: sanitizePublicAgencyEmail(ch.username),
            }
          : ch
      )
      .sort((a, b) => a.display_order - b.display_order);
  }, [settings.contact_channels]);

  const contactDisplayName = 'NITROX Technology Agency Desk';
  const contactEmail = sanitizePublicAgencyEmail(settings.contact_email);
  const contactWhatsapp =
    settings.whatsapp_number || settings.contact_phone || '+8801866075871';

  const qrMatrix = generateQrMatrix(
    `MECARD:N:${contactDisplayName};ORG:NITROX Technology;EMAIL:${contactEmail};TEL:${contactWhatsapp};;`
  );

  return (
    <div className="min-h-screen bg-[#F4F7FF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Royal Blue & Deep Navy Hero Header */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#050814] via-[#1035C7] to-[#164BFF] border-2 border-[#164BFF] text-white p-7 sm:p-10 lg:p-12 shadow-[0_24px_65px_rgba(8,13,32,0.35)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#B7FF00]/22 blur-[110px]"
            />
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-3xl">
                <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#B7FF00]">
                  <Sparkles className="w-3.5 h-3.5 text-[#B7FF00]" />
                  <span>OFFICIAL CONTACT &amp; PROJECT INQUIRY DESK</span>
                </div>
                <div className="flex items-center gap-4">
                  <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase text-white">
                    LET&apos;S BUILD SOMETHING{' '}
                    <span className="inline-block bg-[#B7FF00] text-[#050814] px-3 py-0.5 rounded-xl">
                      GREAT TOGETHER.
                    </span>
                  </h1>
                  <CreativeArrowGraphic
                    variant="lime"
                    className="hidden sm:block w-14 h-9 shrink-0"
                  />
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-white/90">
                  Submit a project inquiry directly into our live order system below, or reach
                  the <strong className="text-white">NITROX Technology</strong> desk via official
                  Email (<span className="text-[#B7FF00]">{contactEmail}</span>), WhatsApp (
                  <span className="text-[#B7FF00]">{contactWhatsapp}</span>), Facebook, GitHub, and X.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/order')}
                className="px-6 py-3.5 rounded-full bg-[#B7FF00] hover:bg-white text-[#050814] text-xs font-extrabold inline-flex items-center gap-2 transition-colors shrink-0 shadow-md"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Multi-Step Order Wizard</span>
              </button>
            </div>
          </div>
        </ScrollReveal>

        {/* Official Contact Information Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {activeChannels.map((ch, idx) => {
            const safeHref = sanitizeSafeUrl(ch.url);
            const isExternal = safeHref.startsWith('http');
            return (
              <ScrollReveal key={ch.id} delayMs={idx * 55}>
                <a
                  href={safeHref}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer' : undefined}
                  className="h-full rounded-2xl bg-[#050814] border border-[#164BFF]/45 p-4 flex flex-col justify-between gap-3 hover:-translate-y-0.5 hover:border-[#B7FF00] transition-all group shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-10 h-10 rounded-xl bg-[#164BFF]/30 group-hover:bg-[#B7FF00] group-hover:text-[#050814] transition-colors flex items-center justify-center shadow-sm">
                      <SocialPlatformIcon
                        platform={ch.icon_key || ch.platform}
                        size={19}
                        colored
                      />
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#B7FF00] opacity-75 group-hover:opacity-100" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                      {ch.label}
                    </p>
                    <p className="font-display text-[13px] font-extrabold text-white break-all leading-snug mt-0.5">
                      {ch.value}
                    </p>
                  </div>
                </a>
              </ScrollReveal>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: International-Friendly Project Inquiry & Order Form */}
          <ScrollReveal className="lg:col-span-8" delayMs={70}>
            <ProjectInquiryForm onNavigate={onNavigate} variant="light" />
          </ScrollReveal>

          {/* Right Column: Official Direct Channels Card + vCard QR Code */}
          <ScrollReveal className="lg:col-span-4 space-y-6" delayMs={120}>
            <div className="rounded-3xl bg-[#050814] text-white border-2 border-[#164BFF]/50 p-6 space-y-5 shadow-xl">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  OFFICIAL AGENCY DESK
                </span>
                <h2 className="font-display text-2xl font-extrabold text-white mt-1">
                  {contactDisplayName}
                </h2>
                <p className="text-xs text-white/75 mt-1">
                  NITROX Technology • Four Specialized Engineering &amp; Creative Divisions
                </p>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm">
                {activeChannels.map((ch) => {
                  const safeHref = sanitizeSafeUrl(ch.url);
                  const isExternal = safeHref.startsWith('http');
                  return (
                    <a
                      key={ch.id}
                      href={safeHref}
                      target={isExternal ? '_blank' : undefined}
                      rel={isExternal ? 'noopener noreferrer' : undefined}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#B7FF00]/50 transition-colors"
                    >
                      <SocialPlatformIcon
                        platform={ch.icon_key || ch.platform}
                        size={17}
                        colored
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-mono uppercase text-[#B7FF00]">
                          {ch.label}
                        </p>
                        <p className="text-xs sm:text-sm text-white truncate font-medium">
                          {ch.value}
                        </p>
                      </div>
                    </a>
                  );
                })}

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5">
                  <MapPin className="w-4 h-4 text-[#B7FF00] shrink-0" />
                  <span className="text-xs text-white/85">
                    {settings.contact_location || 'Bangladesh — Serving Global Clients'}
                  </span>
                </div>

                {settings.availability_status && (
                  <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#B7FF00]/12 border border-[#B7FF00]/40">
                    <Clock className="w-4 h-4 text-[#B7FF00] shrink-0" />
                    <span className="text-xs text-white font-medium">
                      {settings.availability_status}
                    </span>
                  </div>
                )}
              </div>

              {/* QR Code Card */}
              <div className="pt-4 border-t border-white/10 flex items-center gap-4">
                <div className="bg-white p-2 rounded-xl shrink-0">
                  <svg
                    viewBox="0 0 21 21"
                    className="w-20 h-20"
                    shapeRendering="crispEdges"
                    aria-label="NITROX Contact QR"
                  >
                    {qrMatrix.map((row, rIdx) =>
                      row.map((cell, cIdx) =>
                        cell ? (
                          <rect
                            key={`${rIdx}-${cIdx}`}
                            x={cIdx}
                            y={rIdx}
                            width={1}
                            height={1}
                            fill="#050814"
                          />
                        ) : null
                      )
                    )}
                  </svg>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-xs font-bold text-[#B7FF00]">
                    Instant vCard QR
                  </p>
                  <p className="text-[11px] text-white/75 leading-snug">
                    Scan to save {contactDisplayName} ({contactWhatsapp}) &amp;{' '}
                    NITROX Technologies contact details.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl bg-white text-[#050814] p-6 space-y-3 shadow-lg">
              <h3 className="font-display text-base font-extrabold text-[#050814]">
                Explore Before Reaching Out
              </h3>
              <p className="text-xs text-[#050814]/70 leading-relaxed">
                Review our project showcase or track an existing request using your Reference Code and private Tracking Secret.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/projects')}
                  className="px-4 py-2 rounded-full text-xs font-extrabold bg-[#050814] text-white hover:bg-[#B7FF00] hover:text-[#050814] transition-colors inline-flex items-center gap-1"
                >
                  <span>Projects</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/track')}
                  className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F4F7FF] border border-[#050814]/15 text-[#050814] hover:border-[#050814] transition-colors"
                >
                  Track Request
                </button>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </div>
  );
}
