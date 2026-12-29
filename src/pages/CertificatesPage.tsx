import { useState, useMemo } from 'react';
import {
  Award,
  Calendar,
  ExternalLink,
  FileText,
  ShieldCheck,
  Sparkles,
  X,
  Eye,
  UserCheck,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { ScrollReveal } from '../components/ScrollReveal';
import { OptimizedImage } from '../components/OptimizedImage';
import { resolveSectionSlotVisualUrl } from '../utils/visualAssetAudit';
import { withBasePath } from '../utils/basePath';
import { resolveMemberCanonicalSlug } from '../utils/memberProfile';
import {
  filterCertificatesByMember,
  resolveCertificateHolderMember,
} from '../utils/memberCertificates';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  ServiceGridSkeleton,
} from '../components/NitroxSkeletons';
import type { Certificate } from '../types/database';

interface CertificatesPageProps {
  onNavigate: (path: string) => void;
}

const CERTIFICATE_CATEGORIES = [
  'All',
  'Programming',
  'Frontend',
  'Backend',
  'AI / ML',
  'Design',
  'Robotics',
  'Space Engineering',
  'Academic',
];

function resolveDirectFileHref(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (rawUrl.startsWith('/assets/')) return withBasePath(rawUrl);
  return rawUrl;
}

export function CertificatesPage({ onNavigate }: CertificatesPageProps) {
  const {
    certificates,
    teamMembers,
    sectionMedia,
    initialLoading,
    dataError,
    refreshBundle,
  } = useSite();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedMemberKey, setSelectedMemberKey] = useState<string>('all');
  const [activeCertificate, setActiveCertificate] = useState<Certificate | null>(
    null
  );

  const heroBackdropUrl = useMemo(
    () =>
      resolveSectionSlotVisualUrl(
        'why_nitrox',
        'certificates_hero',
        sectionMedia,
        '/assets/agency/credentials-vault.jpg'
      ),
    [sectionMedia]
  );

  const publishedCertificates = useMemo(
    () =>
      certificates
        .filter((c) => c.is_published !== false)
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
    [certificates]
  );

  const memberFilterOptions = useMemo(() => {
    const holders = new Map<string, string>();
    for (const cert of publishedCertificates) {
      const matched = resolveCertificateHolderMember(cert, teamMembers);
      if (matched) {
        holders.set(matched.id, matched.full_name);
      } else if (cert.team_member_name) {
        const key = cert.team_member_slug || cert.team_member_name;
        holders.set(key, cert.team_member_name);
      }
    }
    return Array.from(holders.entries()).map(([key, label]) => ({
      key,
      label,
    }));
  }, [publishedCertificates, teamMembers]);

  const filteredCertificates = useMemo(() => {
    const byMember = filterCertificatesByMember(
      publishedCertificates,
      teamMembers,
      selectedMemberKey
    );
    if (selectedCategory === 'All') return byMember;
    return byMember.filter(
      (c) => (c.category || '').toLowerCase() === selectedCategory.toLowerCase()
    );
  }, [publishedCertificates, teamMembers, selectedMemberKey, selectedCategory]);

  const certLoadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData: publishedCertificates.length > 0,
    error: dataError,
  });

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#050814] py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Royal Blue Hero Header */}
        <ScrollReveal>
          <div className="relative overflow-hidden rounded-[32px] bg-[#164BFF] text-white p-7 sm:p-10 lg:p-12 shadow-[0_24px_65px_rgba(22, 75, 255,0.32)]">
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
                <span>VERIFIED CREDENTIALS &amp; CERTIFICATIONS</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase text-white">
                CERTIFICATES &amp;{' '}
                <span className="nitrox-highlight-word">CREDENTIALS.</span>
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-white/90">
                In keeping with NITROX Technology&apos;s strict authenticity rule, only
                verified technical certifications, accreditations, and image or PDF
                credentials uploaded by our leadership administration are published here—never
                fabricated records.
              </p>
            </div>
          </div>
        </ScrollReveal>

        {/* Category Filter Tabs (+ Member Holder Filter when member certificates exist) */}
        <ScrollReveal delayMs={60}>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {CERTIFICATE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 rounded-full text-xs font-mono font-bold transition-all duration-300 ${
                    selectedCategory === cat
                      ? 'bg-[#164BFF] text-white shadow-sm'
                      : 'bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]/80 hover:border-[#164BFF] hover:text-[#164BFF]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {memberFilterOptions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#050814]/60 mr-1">
                  Team Member:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMemberKey('all')}
                  className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors ${
                    selectedMemberKey === 'all'
                      ? 'bg-[#050814] text-[#B7FF00]'
                      : 'bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]/75 hover:border-[#164BFF]'
                  }`}
                >
                  All Holders
                </button>
                {memberFilterOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSelectedMemberKey(opt.key)}
                    className={`px-3 py-1 rounded-full text-[11px] font-mono font-bold transition-colors ${
                      selectedMemberKey === opt.key
                        ? 'bg-[#050814] text-[#B7FF00]'
                        : 'bg-[#F4F7FF] border border-[#050814]/10 text-[#050814]/75 hover:border-[#164BFF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </ScrollReveal>

        {/* Certificates Grid or Honest Empty State */}
        {certLoadState === 'pending' ? (
          <SectionPendingPlaceholder minHeightClass="min-h-[280px]" />
        ) : certLoadState === 'skeleton' ? (
          <ServiceGridSkeleton
            columns={3}
            count={3}
            testId="nitrox-skeleton-certificates"
          />
        ) : certLoadState === 'error' ? (
          <SectionErrorRetryCard
            title="Unable to load certificates"
            message={dataError}
            onRetry={() => void refreshBundle({ silent: false })}
            variant="light"
            testId="certificates-error"
          />
        ) : filteredCertificates.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCertificates.map((cert, idx) => {
              const isPdf =
                cert.file_type === 'pdf' ||
                /\.pdf(\?.*)?$/i.test(cert.file_url || '');
              return (
                <ScrollReveal key={cert.id} delayMs={(idx % 3) * 75}>
                  <div className="h-full editorial-card rounded-3xl p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#164BFF]/10 text-[#164BFF]">
                          {cert.category}
                        </span>
                        {cert.issue_date && (
                          <span className="text-xs font-mono text-[#050814]/65">
                            Issued {cert.issue_date}
                          </span>
                        )}
                      </div>

                      {cert.file_url && !isPdf && cert.file_type === 'image' && (
                        <div
                          onClick={() => setActiveCertificate(cert)}
                          className="h-44 rounded-2xl overflow-hidden bg-[#050814] border border-[#050814]/10 cursor-pointer"
                        >
                          <OptimizedImage
                            src={cert.file_url}
                            alt={cert.title}
                            smoothReveal
                            sizes="(max-width: 768px) 100vw, 390px"
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                      )}

                      {cert.file_url && isPdf && (
                        <button
                          type="button"
                          onClick={() => setActiveCertificate(cert)}
                          className="w-full h-36 rounded-2xl bg-gradient-to-br from-[#050814] via-[#0B1740] to-[#164BFF] border border-[#164BFF]/40 p-4 flex flex-col items-center justify-center gap-2 text-white hover:border-[#B7FF00] transition-colors cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-xl bg-[#B7FF00] text-[#050814] flex items-center justify-center shadow-md">
                            <FileText className="w-5 h-5" />
                          </div>
                          <span className="text-[11px] font-mono font-extrabold uppercase tracking-wider text-[#B7FF00]">
                            PDF Certificate • Click to Preview
                          </span>
                        </button>
                      )}

                      <h2 className="font-display text-xl font-extrabold text-[#050814]">
                        {cert.title}
                      </h2>
                      <p className="text-xs font-semibold text-[#164BFF]">
                        Issued by {cert.issuing_organization}
                      </p>

                      {(() => {
                        const holder = resolveCertificateHolderMember(
                          cert,
                          teamMembers
                        );
                        const holderName =
                          holder?.full_name || cert.team_member_name;
                        const holderSlug = holder
                          ? resolveMemberCanonicalSlug(holder)
                          : cert.team_member_slug || '';
                        if (!holderName) return null;
                        return holderSlug ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/team/${holderSlug}`)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#050814]/5 hover:bg-[#164BFF]/10 border border-[#050814]/10 text-[11px] font-mono font-semibold text-[#050814] cursor-pointer transition-colors"
                          >
                            <UserCheck className="w-3 h-3 text-[#164BFF]" />
                            <span>{holderName}</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#050814]/5 border border-[#050814]/10 text-[11px] font-mono font-semibold text-[#050814]">
                            <UserCheck className="w-3 h-3 text-[#164BFF]" />
                            <span>{holderName}</span>
                          </div>
                        );
                      })()}

                      {(cert.credential_id || cert.expiration_date) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#050814]/65">
                          {cert.credential_id && (
                            <span>Credential ID: {cert.credential_id}</span>
                          )}
                          {cert.expiration_date && (
                            <span className="inline-flex items-center gap-1 text-[#050814]/75 font-semibold">
                              <Calendar className="w-3 h-3 text-[#164BFF]" />
                              <span>Expires: {cert.expiration_date}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {cert.description && (
                        <p className="text-xs text-[#050814]/75 leading-relaxed">
                          {cert.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#050814]/10 flex items-center justify-between gap-2">
                      {cert.file_url ? (
                        <button
                          type="button"
                          onClick={() => setActiveCertificate(cert)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-mono font-extrabold bg-[#B7FF00] text-[#050814] hover:bg-[#164BFF] hover:text-white transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isPdf ? 'Preview PDF' : 'Preview Certificate'}</span>
                        </button>
                      ) : (
                        <span className="text-xs font-mono text-[#050814]/65">
                          Verified Record
                        </span>
                      )}

                      {cert.verification_url && (
                        <a
                          href={cert.verification_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#164BFF] hover:text-[#050814] transition-colors"
                        >
                          <span>Verify</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        ) : publishedCertificates.length > 0 && (selectedCategory !== 'All' || selectedMemberKey !== 'all') ? (
          <SectionEmptyCard
            title="No certificates match the active filter"
            description="Switch back to All Categories and All Holders to view all verified agency and specialist certifications."
            actionLabel="Show All Certificates"
            onAction={() => {
              setSelectedCategory('All');
              setSelectedMemberKey('all');
            }}
            variant="light"
            testId="certificates-filter-empty"
          />
        ) : (
          <ScrollReveal delayMs={80}>
            <div
              data-testid="certificates-vault-empty"
              className="rounded-3xl bg-[#F4F7FF] border border-[#050814]/10 p-8 sm:p-12 text-center max-w-3xl mx-auto space-y-5"
            >
              <div className="w-16 h-16 rounded-3xl bg-[#164BFF] text-[#B7FF00] flex items-center justify-center mx-auto shadow-lg">
                <Award className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase bg-[#164BFF]/10 text-[#164BFF]">
                  AUTHENTICITY COMMITMENT • ZERO FABRICATED CREDENTIALS
                </span>
                <h2 className="font-display text-2xl font-extrabold text-[#050814] pt-1">
                  Certificate Vault Ready for Official Uploads
                </h2>
                <p className="text-xs sm:text-sm text-[#050814]/75 max-w-xl mx-auto leading-relaxed">
                  We never display placeholder or fabricated credentials. Official
                  course certificates, technical certifications, and PDF/image awards
                  verified and published by{' '}
                  <strong className="text-[#050814]">NITROX Technology</strong>{' '}
                  automatically appear here with full live preview, issue/expiration
                  dates, and external verification links.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/skills')}
                  className="px-6 py-2.5 rounded-full text-xs font-extrabold bg-[#B7FF00] text-[#050814] hover:bg-[#164BFF] hover:text-white transition-colors"
                >
                  Explore Technical Skills
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/experience')}
                  className="px-6 py-2.5 rounded-full text-xs font-semibold bg-white border border-[#050814]/15 text-[#050814] hover:border-[#164BFF] transition-colors"
                >
                  View Engineering Journey
                </button>
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* Lightbox / PDF Preview Modal */}
        {activeCertificate && (
          <div
            className="fixed inset-0 z-50 bg-[#050814]/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setActiveCertificate(null)}
          >
            <div
              className="rounded-3xl bg-[#050814] text-white border border-[#164BFF]/50 max-w-3xl w-full p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-white">
                    {activeCertificate.title}
                  </h3>
                  <p className="text-xs text-white/70">
                    {activeCertificate.issuing_organization}
                    {activeCertificate.issue_date ? ` · Issued ${activeCertificate.issue_date}` : ''}
                    {activeCertificate.expiration_date ? ` · Expires ${activeCertificate.expiration_date}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCertificate(null)}
                  aria-label="Close certificate preview"
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeCertificate.file_url && (
                <div className="rounded-2xl overflow-hidden bg-black max-h-[65vh] flex items-center justify-center border border-white/10">
                  {activeCertificate.file_type === 'pdf' ||
                  /\.pdf(\?.*)?$/i.test(activeCertificate.file_url) ? (
                    <iframe
                      src={resolveDirectFileHref(activeCertificate.file_url)}
                      title={activeCertificate.title}
                      className="w-full h-[60vh] bg-white"
                    />
                  ) : (
                    <OptimizedImage
                      src={activeCertificate.file_url}
                      alt={activeCertificate.title}
                      priority
                      className="max-h-[60vh] w-auto object-contain"
                    />
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex items-center gap-2 text-xs text-[#B7FF00] font-mono">
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {activeCertificate.credential_id
                      ? `ID: ${activeCertificate.credential_id}`
                      : 'Verified NITROX Credential'}
                  </span>
                </div>
                {activeCertificate.file_url && (
                  <a
                    href={resolveDirectFileHref(activeCertificate.file_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold bg-[#B7FF00] text-[#050814]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Open Original File</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
