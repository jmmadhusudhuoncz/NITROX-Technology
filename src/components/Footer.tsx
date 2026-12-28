import { useMemo } from 'react';
import { Mail, Phone, ArrowUpRight, X } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import { SocialPlatformIcon } from './TechnologyIcon';
import { FooterLanguageSelector } from './FooterLanguageSelector';
import { generateQrMatrix } from '../utils/qrCode';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import {
  resolvePrimarySectionMedia,
  resolveSectionMediaUrlForViewport,
} from '../utils/websiteMediaCms';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { BASELINE_CONTACT_CHANNELS, sanitizePublicAgencyEmail } from '../data/baselineShowcase';
import { BASELINE_FOOTER_SETTINGS } from '../utils/agencyUpgrade';
import { resolveLiveFooterCopy } from '../utils/publicContentSync';
import { OptimizedImage } from './OptimizedImage';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { settings, sectionMedia } = useSite();
  const { t } = useLanguage();
  const isMobileViewport = useIsMobileViewport();
  const footerMedia = useMemo(
    () => resolvePrimarySectionMedia('footer', sectionMedia),
    [sectionMedia]
  );
  const customFooterLogo = useMemo(() => {
    if (!footerMedia || footerMedia.media_type !== 'image') return null;
    const resolved = resolveSectionMediaUrlForViewport(footerMedia, isMobileViewport);
    const safe = sanitizeImageSrc(resolved);
    if (!safe || safe === '/assets/nitrox-logo-official.png') return null;
    return safe;
  }, [footerMedia, isMobileViewport]);

  const footerCfg = useMemo(
    () => ({
      ...BASELINE_FOOTER_SETTINGS,
      ...(settings.footer_settings || {}),
    }),
    [settings.footer_settings]
  );

  const footerCopy = useMemo(() => resolveLiveFooterCopy(settings), [settings]);
  const agencyDisplayName = footerCopy.brandTitle;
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

  const quickLinks = useMemo(
    () => [
      { label: t('nav.home'), href: '/' },
      { label: t('nav.about'), href: '/about' },
      { label: t('nav.projects'), href: '/projects' },
      { label: t('nav.services'), href: '/services' },
      { label: t('nav.teams'), href: '/team' },
      { label: t('nav.contact'), href: '/contact' },
    ],
    [t]
  );

  const serviceLinks = useMemo(
    () => [
      { label: 'Full-Stack Development', href: '/services/full-stack-web-development' },
      { label: 'Android Development', href: '/services/android-development' },
      { label: '3D Game Development', href: '/services/3d-game-development' },
      { label: 'UI/UX Design', href: '/services/ui-ux-design' },
      { label: 'AI & Machine Learning', href: '/services/ai-machine-learning' },
      { label: 'SEO & Digital Marketing', href: '/services/seo-digital-marketing' },
      { label: 'Cloud Computing', href: '/services/cloud-computing' },
      { label: t('nav.getQuote'), href: '/order' },
    ],
    [t]
  );

  const qrMatrix = useMemo(
    () =>
      generateQrMatrix(
        `MECARD:N:${agencyDisplayName};ORG:NITROX Technology;EMAIL:${contactEmail};TEL:${contactWhatsapp};;`
      ),
    [agencyDisplayName, contactEmail, contactWhatsapp]
  );

  return (
    <footer
      aria-label="NITROX Technology Site Footer"
      data-testid="professional-agency-footer"
      className="relative overflow-x-clip text-[#050814]"
    >
      {/* Upper Neon Lime (#B7FF00) Band matching the Official NITROX Agency Identity */}
      <div className="relative bg-[#B7FF00] text-[#050814] pt-12 pb-7 sm:pt-14 sm:pb-8">
        {/* Diagonal Royal Blue (#164BFF) Accent Stripes on Left and Right Edges */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -left-8 top-0 bottom-0 w-16 bg-gradient-to-b from-[#164BFF] to-[#050814] -skew-x-12 opacity-90 hidden sm:block" />
          <div className="absolute -right-8 top-0 bottom-0 w-16 bg-gradient-to-b from-[#164BFF] to-[#050814] -skew-x-12 opacity-90 hidden sm:block" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 items-start">
            {/* Column 1: NITROX Technology Wordmark + Short Agency Intro + Social Media */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  aria-label="NITROX Technology Home"
                  className="text-left group focus-visible:outline-none cursor-pointer flex items-center gap-3"
                >
                  {customFooterLogo && (
                    <OptimizedImage
                      src={customFooterLogo}
                      alt={footerMedia?.alt_text || 'NITROX Technology Brand Emblem'}
                      preferSmall
                      width={110}
                      height={40}
                      sizes="110px"
                      className="h-10 w-auto max-w-[110px] object-contain rounded-lg bg-[#050814] p-1"
                    />
                  )}
                  <div>
                    <div className="font-display font-black text-3xl sm:text-4xl tracking-tight leading-none text-[#050814]">
                      NITROX
                    </div>
                    <div className="text-xs sm:text-sm font-bold tracking-[0.2em] text-[#050814]/85 mt-0.5">
                      Technology
                    </div>
                  </div>
                </button>

                <div className="hidden sm:block w-px h-10 bg-[#050814]/20" />

                <p className="text-xs sm:text-sm font-extrabold text-[#050814] leading-snug">
                  {t('footer.taglineLine1')}
                  <br />
                  {t('footer.taglineLine2')}
                </p>
              </div>

              <p className="text-xs font-semibold text-[#050814]/85 leading-relaxed max-w-sm">
                {footerCopy.description}
              </p>

              {/* Social Media Links */}
              <div className="pt-1 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#050814]/80">
                  {t('footer.followUs')}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeChannels.slice(0, 6).map((ch) => {
                    const safeHref = sanitizeSafeUrl(ch.url);
                    const isExt = safeHref.startsWith('http');
                    return (
                      <a
                        key={ch.id}
                        href={safeHref}
                        target={isExt ? '_blank' : undefined}
                        rel={isExt ? 'noopener noreferrer' : undefined}
                        aria-label={`${ch.label} (${ch.value})`}
                        title={`${ch.label}: ${ch.value}`}
                        className="w-9 h-9 rounded-full bg-[#050814] text-[#B7FF00] hover:bg-[#164BFF] hover:text-white flex items-center justify-center transition-colors shadow-sm"
                      >
                        <SocialPlatformIcon
                          platform={ch.icon_key || ch.platform}
                          size={15}
                        />
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Column 2: Navigation */}
            <div className="lg:col-span-2 space-y-2.5">
              <h3 className="text-xs sm:text-sm font-extrabold text-[#050814]">
                {t('footer.navigation')}
              </h3>
              <ul className="grid grid-cols-2 sm:grid-cols-1 gap-1.5 text-xs font-semibold text-[#050814]/85">
                {quickLinks.map((item) => (
                  <li key={item.href}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.href)}
                      className="hover:text-[#164BFF] hover:underline transition-colors text-left cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3: Services */}
            <div className="lg:col-span-3 space-y-2.5">
              <h3 className="text-xs sm:text-sm font-extrabold text-[#050814]">
                {t('footer.agencyServices')}
              </h3>
              <ul className="space-y-1.5 text-xs font-semibold text-[#050814]/85">
                {serviceLinks.map((svc) => (
                  <li key={svc.href}>
                    <button
                      type="button"
                      onClick={() => onNavigate(svc.href)}
                      className="inline-flex items-center gap-1 hover:text-[#164BFF] hover:underline transition-colors text-left cursor-pointer"
                    >
                      <span>{svc.label}</span>
                      <ArrowUpRight className="w-3 h-3 opacity-60" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 4: Official Contact Info + Compact vCard QR */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs sm:text-sm font-extrabold text-[#050814]">
                {t('footer.contactInfo')}
              </h3>
              <div className="space-y-2 text-xs sm:text-sm font-bold text-[#050814]">
                <a
                  href={`mailto:${contactEmail}`}
                  className="flex items-center gap-2.5 hover:text-[#164BFF] transition-colors"
                >
                  <Mail className="w-4 h-4 shrink-0 text-[#050814]" />
                  <span className="break-all">{contactEmail}</span>
                </a>
                <a
                  href={`https://wa.me/${contactWhatsapp.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 hover:text-[#164BFF] transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0 text-[#050814]" />
                  <span className="font-mono">{contactWhatsapp}</span>
                </a>
              </div>

              {footerCfg.show_qr_card && (
                <div className="inline-flex items-center gap-2.5 pt-1">
                  <div className="bg-white p-1 rounded-lg border border-[#050814]/15 shrink-0">
                    <svg
                      viewBox="0 0 21 21"
                      className="w-8 h-8"
                      shapeRendering="crispEdges"
                      aria-label="NITROX Technology Agency vCard QR"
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
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#050814]/75">
                    {t('footer.vcardQr')}
                  </span>
                </div>
              )}
            </div>
          </div>
          {/* Integrated Footer Utility Row inside the main Neon Lime Footer (Legal Buttons + Language Switcher) */}
          <div className="mt-8 pt-5 border-t border-[#050814]/15 flex flex-col sm:flex-row items-center justify-between gap-3">
            <nav
              aria-label="Legal Navigation"
              className="flex flex-wrap items-center justify-center sm:justify-start gap-2"
            >
              <button
                type="button"
                onClick={() => onNavigate('/privacy-policy')}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#050814]/10 hover:bg-[#050814] border border-[#050814]/20 hover:border-[#050814] text-[#050814] hover:text-[#B7FF00] text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]"
              >
                {t('footer.privacy')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/terms')}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#050814]/10 hover:bg-[#050814] border border-[#050814]/20 hover:border-[#050814] text-[#050814] hover:text-[#B7FF00] text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]"
              >
                {t('footer.terms')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/refund-policy')}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-[#050814]/10 hover:bg-[#050814] border border-[#050814]/20 hover:border-[#050814] text-[#050814] hover:text-[#B7FF00] text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF]"
              >
                {t('footer.refund')}
              </button>
            </nav>

            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 shrink-0">
              <FooterLanguageSelector />
            </div>
          </div>
        </div>
      </div>

      {/* Slim Bottom Deep Navy (#050814) Copyright & Discreet Admin X Bar */}
      <div className="bg-[#050814] text-white/75 py-3.5 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-medium">
          <p className="text-center sm:text-start">
            {footerCopy.copyrightLine}
          </p>

          <div className="flex items-center justify-center sm:justify-end gap-1.5">
            <span className="text-white/75">{t('footer.engineeredBy')}</span>
            <button
              type="button"
              data-testid="footer-admin-x-btn"
              onClick={() => onNavigate('/admin')}
              aria-label={t('footer.adminAccess')}
              title="NITROX Admin Portal"
              className="w-5 h-5 inline-flex items-center justify-center rounded text-white/30 hover:text-[#B7FF00] hover:bg-white/[0.06] transition-colors select-none shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#B7FF00] cursor-pointer"
            >
              <X className="w-[11px] h-[11px]" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
