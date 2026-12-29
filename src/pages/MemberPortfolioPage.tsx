import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Compass,
  ExternalLink,
  FolderGit2,
  Globe,
  GraduationCap,
  Layers,
  ListChecks,
  Mail,
  MessageCircle,
  Phone,
  Play,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
  UserCheck,
  Wrench,
  X,
  Eye,
  FileText,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  fetchTeamMemberFullProfileBySlug,
  submitContactEnquiry,
} from '../lib/cmsService';
import {
  extractCanonicalTeamTokens,
  resolveTeamMemberAvatarUrl,
} from '../utils/agencyUpgrade';
import {
  findMemberProfileResolution,
  resolveMemberCanonicalSlug,
  resolveMemberCredentialsByKind,
  resolveMemberExperiences,
  resolveMemberProjectsForDisplay,
  resolveMemberSectionVisibility,
  resolveMemberSkillsForDisplay,
  resolveMemberSocialLinksForDisplay,
} from '../utils/memberProfile';
import {
  resolveMemberPortfolioCertificates,
  type PortfolioCertificateDisplayItem,
} from '../utils/memberCertificates';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import { isCircularBadgeAvatar, resolveMemberAvatarAdjust } from '../components/TeamSection';
import { SocialPlatformIcon, TechnologyIcon } from '../components/TechnologyIcon';
import { OptimizedImage } from '../components/OptimizedImage';
import { MediaVideoPlayer } from '../components/MediaVideoPlayer';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDelayedSkeleton } from '../hooks/useDelayedSkeleton';
import {
  MemberPortfolioSkeleton,
  SectionPendingPlaceholder,
} from '../components/NitroxSkeletons';
import type { MemberSkillStatus, TeamMember } from '../types/database';

interface MemberPortfolioPageProps {
  slug: string;
  onNavigate: (path: string) => void;
  previewMember?: TeamMember | null;
  isAdminPreview?: boolean;
  onClosePreview?: () => void;
}

const SKILL_STATUS_STYLES: Record<MemberSkillStatus, string> = {
  Learning: 'border-white/25 bg-white/[0.06] text-white/85',
  Practicing: 'border-[#164BFF]/60 bg-[#164BFF]/20 text-white',
  'Building Projects': 'border-[#B7FF00]/50 bg-[#B7FF00]/12 text-[#B7FF00]',
  Experienced: 'border-[#B7FF00] bg-[#B7FF00] text-[#050814] font-bold',
};

export function MemberPortfolioPage({
  slug,
  onNavigate,
  previewMember = null,
  isAdminPreview = false,
  onClosePreview,
}: MemberPortfolioPageProps) {
  const { teamMembers, projects, certificates, sectionMedia, initialLoading } = useSite();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [remoteResolution, setRemoteResolution] = useState<{
    slugKey: string;
    loading: boolean;
    status: 'idle' | 'found' | 'unpublished' | 'not_found';
    member: TeamMember | null;
  }>({
    slugKey: slug,
    loading: !isAdminPreview,
    status: 'idle',
    member: null,
  });

  useEffect(() => {
    if (isAdminPreview && previewMember) {
      setRemoteResolution({
        slugKey: slug,
        loading: false,
        status: 'found',
        member: previewMember,
      });
      return;
    }

    let cancelled = false;
    setRemoteResolution((prev) => ({
      slugKey: slug,
      loading: true,
      status: prev.slugKey === slug ? prev.status : 'idle',
      member: prev.slugKey === slug ? prev.member : null,
    }));

    fetchTeamMemberFullProfileBySlug(slug, { includeUnpublished: false })
      .then((res) => {
        if (cancelled) return;
        setRemoteResolution({
          slugKey: slug,
          loading: false,
          status: res.status,
          member: res.member,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setRemoteResolution({
          slugKey: slug,
          loading: false,
          status: 'not_found',
          member: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [slug, isAdminPreview, previewMember]);

  const contextResolution = useMemo(
    () => findMemberProfileResolution(teamMembers, slug, { includeUnpublished: isAdminPreview }),
    [teamMembers, slug, isAdminPreview]
  );

  // Merge remote Supabase detail with SiteContext record; NEVER bypass unpublished status!
  const resolvedState = useMemo(() => {
    if (isAdminPreview && previewMember) {
      return { status: 'found' as const, member: previewMember };
    }

    if (remoteResolution.slugKey === slug) {
      if (remoteResolution.status === 'unpublished') {
        return { status: 'unpublished' as const, member: null };
      }
      if (remoteResolution.status === 'found' && remoteResolution.member) {
        if (contextResolution.status === 'unpublished') {
          return { status: 'unpublished' as const, member: null };
        }
        const merged: TeamMember = {
          ...(contextResolution.member || {}),
          ...remoteResolution.member,
          // Keep richer arrays if one source has structured records
          skill_items:
            remoteResolution.member.skill_items &&
            remoteResolution.member.skill_items.length > 0
              ? remoteResolution.member.skill_items
              : contextResolution.member?.skill_items || [],
          project_associations:
            remoteResolution.member.project_associations &&
            remoteResolution.member.project_associations.length > 0
              ? remoteResolution.member.project_associations
              : contextResolution.member?.project_associations || [],
          experiences:
            remoteResolution.member.experiences &&
            remoteResolution.member.experiences.length > 0
              ? remoteResolution.member.experiences
              : contextResolution.member?.experiences || [],
          education_entries:
            remoteResolution.member.education_entries &&
            remoteResolution.member.education_entries.length > 0
              ? remoteResolution.member.education_entries
              : contextResolution.member?.education_entries || [],
          social_link_items:
            remoteResolution.member.social_link_items &&
            remoteResolution.member.social_link_items.length > 0
              ? remoteResolution.member.social_link_items
              : contextResolution.member?.social_link_items || [],
        };
        return { status: 'found' as const, member: merged };
      }
    }

    if (contextResolution.status === 'unpublished') {
      return { status: 'unpublished' as const, member: null };
    }
    if (contextResolution.status === 'found' && contextResolution.member) {
      return { status: 'found' as const, member: contextResolution.member };
    }

    if (initialLoading || (remoteResolution.loading && remoteResolution.slugKey === slug)) {
      return { status: 'loading' as const, member: null };
    }

    return { status: 'not_found' as const, member: null };
  }, [isAdminPreview, previewMember, remoteResolution, slug, contextResolution, initialLoading]);

  const [imgBroken, setImgBroken] = useState(false);
  const [activeVideoProjectId, setActiveVideoProjectId] = useState<string | null>(null);
  const [activePreviewCert, setActivePreviewCert] =
    useState<PortfolioCertificateDisplayItem | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    setImgBroken(false);
    setActiveVideoProjectId(null);
    setActivePreviewCert(null);
    setSentOk(false);
    setSendError(null);
  }, [slug, previewMember?.id]);

  const showMemberSkeleton = useDelayedSkeleton(resolvedState.status === 'loading', 160);

  if (resolvedState.status === 'loading') {
    return showMemberSkeleton ? (
      <MemberPortfolioSkeleton />
    ) : (
      <div className="min-h-[70vh] bg-[#050814] py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <SectionPendingPlaceholder minHeightClass="min-h-[60vh]" />
        </div>
      </div>
    );
  }

  if (resolvedState.status === 'unpublished' || !resolvedState.member) {
    const isUnpublished = resolvedState.status === 'unpublished';
    return (
      <div
        data-testid="member-portfolio-unavailable"
        className="min-h-[72vh] bg-[#050814] text-white flex items-center justify-center px-4 py-20"
      >
        <div className="max-w-lg w-full rounded-3xl border border-white/15 bg-[#080E22] p-8 text-center space-y-5 shadow-[0_24px_60px_rgba(5,8,20,0.65)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#164BFF]/20 border border-[#164BFF]/45 text-[#B7FF00]">
            <UserCheck className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {isUnpublished ? 'Team Member Profile Unavailable' : 'Specialist Profile Not Found'}
          </h1>
          <p className="text-sm leading-relaxed text-white/75">
            {isUnpublished
              ? 'This team member profile is currently unpublished or restricted by NITROX Technology administrators.'
              : 'The requested NITROX Technology team member profile could not be found.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('/team')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#B7FF00] hover:bg-[#c8ff33] text-[#050814] text-xs font-extrabold transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Our Teams</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-5 py-2.5 rounded-full bg-[#164BFF] hover:bg-[#123FE0] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const member = resolvedState.member;
  const visibility = resolveMemberSectionVisibility(member);
  const avatarRaw = resolveTeamMemberAvatarUrl(member, sectionMedia);
  const safeAvatar = avatarRaw ? sanitizeImageSrc(avatarRaw) : null;
  const adjust = resolveMemberAvatarAdjust(member);
  const resolvedFit =
    adjust.fit === 'auto'
      ? isCircularBadgeAvatar(safeAvatar)
        ? 'circle'
        : 'contain'
      : adjust.fit;

  const memberSlug = resolveMemberCanonicalSlug(member);
  const spotlightMeta = member.spotlight_meta || member.social_links?._spotlight;
  const externalPortfolioUrl = sanitizeSafeUrl(
    member.portfolio_url ||
      member.social_links?.portfolio ||
      member.social_links?.website ||
      '',
    ''
  );
  const publicContactEmail = member.show_public_email
    ? (
        member.public_contact_email ||
        (typeof member.social_links?.email === 'string'
          ? member.social_links.email.replace(/^mailto:/i, '').trim()
          : '')
      ).trim()
    : '';
  const publicPhone = (member.public_phone || member.social_links?.phone || '').trim();
  const publicWhatsappRaw = (
    member.public_whatsapp ||
    member.social_links?.whatsapp ||
    ''
  ).trim();
  const publicWhatsappHref = publicWhatsappRaw
    ? publicWhatsappRaw.startsWith('http')
      ? sanitizeSafeUrl(publicWhatsappRaw, '')
      : `https://wa.me/${publicWhatsappRaw.replace(/[^\d]/g, '')}`
    : '';

  const skillItems = resolveMemberSkillsForDisplay(member);
  const memberProjects = resolveMemberProjectsForDisplay(member, projects);
  const verifiedSocialLinks = resolveMemberSocialLinksForDisplay(member);
  const experiences = resolveMemberExperiences(member);
  const educationItems = resolveMemberCredentialsByKind(member, 'education');
  const certificationItems = resolveMemberCredentialsByKind(member, 'certification');
  const mergedCertifications = resolveMemberPortfolioCertificates(
    member,
    certificationItems,
    certificates
  );
  const trainingItems = resolveMemberCredentialsByKind(member, 'training');
  const achievementItems = resolveMemberCredentialsByKind(member, 'achievement');

  const shortBioText = member.short_intro?.trim() || member.bio?.trim() || '';
  const fullBioText = member.full_bio?.trim() || (!member.short_intro ? '' : member.bio?.trim() || '');
  const focusList = (member.professional_focus || []).filter(Boolean);
  const responsibilitiesList = (member.responsibilities || []).filter(Boolean);
  const interestsList = (member.areas_of_interest || []).filter(Boolean);

  const hasAboutContent =
    Boolean(shortBioText || fullBioText || member.experience_summary?.trim()) ||
    focusList.length > 0 ||
    responsibilitiesList.length > 0 ||
    interestsList.length > 0;

  const hasSkillsContent =
    skillItems.length > 0 || (Array.isArray(member.tools) && member.tools.length > 0);

  const initials = member.full_name
    .split(/\s+/)
    .filter((p) => p && !/^(mr|ms|mrs|dr|md)\.?$/i.test(p))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || extractCanonicalTeamTokens(member.full_name)[0]?.slice(0, 2).toUpperCase() || 'NT';

  const motionClass = prefersReducedMotion
    ? ''
    : 'transition-all duration-200 ease-out';

  const handleSubmitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdminPreview) return;
    setSendError(null);
    if (!name.trim() || !email.includes('@') || !message.trim()) {
      setSendError('Please provide your name, a valid email address, and your message.');
      return;
    }

    setSending(true);
    const res = await submitContactEnquiry({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      subject: `[TEAM PROFILE INQUIRY] ${member.full_name} (${member.department})`,
      service_interest: `Specialist Profile Contact: ${member.full_name}`,
      message: message.trim(),
      privacy_consent: true,
    });
    setSending(false);

    if (!res.success) {
      setSendError(res.error || 'Could not send your message. Please try again.');
      return;
    }

    setSentOk(true);
    setName('');
    setEmail('');
    setPhone('');
    setMessage('');
  };

  return (
    <div
      data-testid="member-portfolio-page"
      className="min-h-screen bg-[#050814] text-white py-8 sm:py-12"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
        {isAdminPreview && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B7FF00]/60 bg-[#B7FF00]/10 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-[#B7FF00] font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                Admin Profile Preview ({member.is_published ? 'Published' : 'Unpublished Draft'}) — URL: /team/{memberSlug}
              </span>
            </div>
            {onClosePreview && (
              <button
                type="button"
                onClick={onClosePreview}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#B7FF00] px-3.5 py-1.5 font-bold text-[#050814] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Close Preview</span>
              </button>
            )}
          </div>
        )}

        {/* Top Navigation Bar */}
        {!isAdminPreview && (
          <nav
            aria-label="Member profile navigation"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <button
              type="button"
              data-testid="back-to-teams-btn"
              onClick={() => onNavigate('/team')}
              className={`inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#080E22] px-4 py-2 text-xs font-semibold text-white/90 hover:border-[#B7FF00] hover:text-[#B7FF00] cursor-pointer ${motionClass}`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Our Teams</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-white/60">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="hover:text-[#B7FF00] cursor-pointer"
              >
                Home
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() => onNavigate('/team')}
                className="hover:text-[#B7FF00] cursor-pointer"
              >
                Our Teams
              </button>
              <span>/</span>
              <span className="text-white/90 font-medium truncate max-w-[180px] sm:max-w-xs">
                {member.full_name}
              </span>
            </div>
          </nav>
        )}

        {/* 1. Profile Header */}
        <section className="rounded-3xl border border-[#164BFF]/40 bg-[#080E22] p-6 sm:p-9 lg:p-10 shadow-[0_24px_64px_rgba(5,8,20,0.65)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            {/* Portrait Stage */}
            <div className="lg:col-span-4 flex justify-center">
              <div className="relative flex h-[270px] w-[240px] sm:h-[296px] sm:w-[268px] items-end justify-center overflow-hidden rounded-3xl border border-[#164BFF]/50 bg-gradient-to-b from-[#164BFF] via-[#1036C7] to-[#08154D] px-3 pt-4">
                {safeAvatar && !imgBroken ? (
                  resolvedFit === 'circle' ? (
                    <div className="mb-7 h-[192px] w-[192px] overflow-hidden rounded-full border-2 border-[#B7FF00] bg-[#050814]">
                      <OptimizedImage
                        src={safeAvatar}
                        alt={`${member.full_name} — ${member.role_title}`}
                        sizes="220px"
                        priority
                        onError={() => setImgBroken(true)}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                  ) : resolvedFit === 'cover' ? (
                    <OptimizedImage
                      src={safeAvatar}
                      alt={`${member.full_name} — ${member.role_title}`}
                      sizes="268px"
                      priority
                      onError={() => setImgBroken(true)}
                      className="h-full w-full object-cover object-top rounded-2xl"
                    />
                  ) : (
                    <OptimizedImage
                      src={safeAvatar}
                      alt={`${member.full_name} — ${member.role_title}`}
                      sizes="268px"
                      priority
                      onError={() => setImgBroken(true)}
                      className="h-full w-full object-contain object-bottom"
                    />
                  )
                ) : (
                  <div className="mb-11 flex h-36 w-36 items-center justify-center rounded-full border-2 border-[#B7FF00] bg-[#050814] font-display text-4xl font-extrabold text-[#B7FF00]">
                    {initials}
                  </div>
                )}
              </div>
            </div>

            {/* Identity & Primary Actions */}
            <div className="lg:col-span-8 space-y-4 text-center lg:text-left">
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#164BFF] px-3 py-1 text-xs font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-[#B7FF00]" />
                  <span>{member.department}</span>
                </span>
                {member.member_status && (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#B7FF00]/40 bg-[#B7FF00]/10 px-3 py-1 text-xs font-medium text-[#B7FF00]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#B7FF00]" />
                    <span>{member.member_status}</span>
                  </span>
                )}
              </div>

              <h1
                data-testid="portfolio-member-name"
                className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white"
              >
                {member.full_name}
              </h1>

              <p className="text-base sm:text-lg font-semibold text-[#B7FF00]">
                {member.role_title}
              </p>

              {(shortBioText || spotlightMeta?.quote) && (
                <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-white/85 mx-auto lg:mx-0">
                  {shortBioText || spotlightMeta?.quote}
                </p>
              )}

              {/* Header Approved Social Links */}
              {visibility.social && verifiedSocialLinks.length > 0 && (
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
                  {verifiedSocialLinks.map((acc) => {
                    const isHttp = acc.url.startsWith('http');
                    return (
                      <a
                        key={acc.id}
                        href={acc.url}
                        target={isHttp ? '_blank' : undefined}
                        rel={isHttp ? 'noopener noreferrer' : undefined}
                        aria-label={`${member.full_name} on ${acc.label}`}
                        title={acc.label}
                        className={`inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#050814] hover:border-[#B7FF00] px-3 py-1.5 text-xs font-medium text-white/90 hover:text-white ${motionClass}`}
                      >
                        <SocialPlatformIcon platform={acc.platform} size={14} colored />
                        <span>{acc.label}</span>
                      </a>
                    );
                  })}
                </div>
              )}

              {/* Primary Header CTAs */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
                {visibility.projects && (
                  <a
                    href="#member-projects"
                    className={`inline-flex items-center gap-2 rounded-full bg-[#B7FF00] hover:bg-[#c8ff33] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#050814] ${motionClass}`}
                  >
                    <FolderGit2 className="h-4 w-4" />
                    <span>View Projects</span>
                  </a>
                )}

                {visibility.contact && (
                  <a
                    href="#member-contact-form"
                    className={`inline-flex items-center gap-2 rounded-full border border-[#164BFF] bg-[#164BFF]/20 hover:bg-[#164BFF] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white ${motionClass}`}
                  >
                    <Mail className="h-4 w-4 text-[#B7FF00]" />
                    <span>Contact Member</span>
                  </a>
                )}

                <button
                  type="button"
                  data-testid="portfolio-hire-me-btn"
                  onClick={() =>
                    !isAdminPreview &&
                    onNavigate(
                      `/order?mode=book&specialist=${encodeURIComponent(memberSlug)}`
                    )
                  }
                  className={`inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.04] hover:border-[#B7FF00] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white cursor-pointer ${motionClass}`}
                >
                  <ShoppingBag className="h-4 w-4 text-[#B7FF00]" />
                  <span>Book Specialist</span>
                </button>

                {externalPortfolioUrl && (
                  <a
                    href={externalPortfolioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="portfolio-external-url-btn"
                    className={`inline-flex items-center gap-2 rounded-full border border-[#B7FF00]/55 bg-[#B7FF00]/10 hover:bg-[#B7FF00] hover:text-[#050814] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#B7FF00] ${motionClass}`}
                  >
                    <Globe className="h-4 w-4" />
                    <span>External Portfolio</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. About Me & Focus Areas */}
        {visibility.about && hasAboutContent && (
          <section
            id="member-about"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <div className="lg:col-span-7 rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                <UserCheck className="h-4 w-4" />
                <span>About Me</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Background &amp; Overview
              </h2>
              {shortBioText && (
                <p className="text-sm sm:text-base leading-relaxed text-white/85">
                  {shortBioText}
                </p>
              )}
              {fullBioText && fullBioText !== shortBioText && (
                <p className="text-sm leading-relaxed text-white/75 whitespace-pre-line">
                  {fullBioText}
                </p>
              )}
              {member.experience_summary && (
                <div className="rounded-2xl border border-[#164BFF]/35 bg-[#0A1330] p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold text-[#B7FF00]">
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Department Focus Summary</span>
                  </div>
                  <p className="text-sm leading-relaxed text-white/85">
                    {member.experience_summary}
                  </p>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-3xl border border-[#164BFF]/35 bg-[#0A1330] p-6 sm:p-8 space-y-5">
              {focusList.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                    <Compass className="h-4 w-4" />
                    <span>Professional Focus</span>
                  </div>
                  <ul className="space-y-1.5 text-sm text-white/85">
                    {focusList.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#B7FF00] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {responsibilitiesList.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                    <ListChecks className="h-4 w-4" />
                    <span>Key Responsibilities</span>
                  </div>
                  <ul className="space-y-1.5 text-sm text-white/85">
                    {responsibilitiesList.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#164BFF] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {interestsList.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                    <Layers className="h-4 w-4" />
                    <span>Areas of Interest</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {interestsList.map((item, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg border border-white/15 bg-[#050814] px-3 py-1 text-xs text-white/85"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {focusList.length === 0 &&
                responsibilitiesList.length === 0 &&
                interestsList.length === 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                      <Briefcase className="h-4 w-4" />
                      <span>Role &amp; Division</span>
                    </div>
                    <p className="text-base font-bold text-white">{member.role_title}</p>
                    <p className="text-sm text-white/75">{member.department}</p>
                  </div>
                )}
            </div>
          </section>
        )}

        {/* Optional Specialist Introduction Video */}
        {member.intro_video_url && (
          <section className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-8">
            <MediaVideoPlayer
              videoUrl={member.intro_video_url}
              posterUrl={safeAvatar}
              title={`${member.full_name} — Department Showcase Video`}
              badgeLabel="SPECIALIST VIDEO"
              aspectClassName="aspect-video"
            />
          </section>
        )}

        {/* 3. Skills & Expertise (No percentage bars or synthetic scores) */}
        {visibility.skills && hasSkillsContent && (
          <section
            id="member-skills"
            data-testid="member-skills-section"
            className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-1">
              <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                Skills &amp; Expertise
              </p>
              <h2 className="font-display text-2xl font-bold text-white">
                Core Capabilities &amp; Tools
              </h2>
            </div>

            {skillItems.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {skillItems.map((sk) => (
                  <div
                    key={sk.id}
                    className={`rounded-2xl border border-white/12 bg-[#050814] p-4 space-y-2 hover:border-[#164BFF]/70 ${motionClass}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#080E22]">
                          <TechnologyIcon name={sk.skill_name} size={16} colored />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white truncate">
                            {sk.skill_name}
                          </h3>
                          <p className="text-[11px] text-white/60 truncate">
                            {sk.skill_category}
                          </p>
                        </div>
                      </div>

                      {sk.skill_status && (
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${SKILL_STATUS_STYLES[sk.skill_status]}`}
                        >
                          {sk.skill_status}
                        </span>
                      )}
                    </div>

                    {sk.skill_description && (
                      <p className="text-xs leading-relaxed text-white/75">
                        {sk.skill_description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {member.tools && member.tools.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-white/10">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-white/70">
                  <Wrench className="h-3.5 w-3.5 text-[#B7FF00]" />
                  <span>Software &amp; Engineering Tools</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {member.tools.map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#164BFF]/40 bg-[#164BFF]/15 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      <TechnologyIcon name={tool} size={14} colored />
                      <span>{tool}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* 4. Projects & Contributions */}
        {visibility.projects && (
          <section
            id="member-projects"
            data-testid="member-projects-section"
            className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                  Verified Agency Work
                </p>
                <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <FolderGit2 className="h-5 w-5 text-[#164BFF]" />
                  <span>Projects &amp; Contributions</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !isAdminPreview && onNavigate('/projects')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B7FF00] hover:underline cursor-pointer"
              >
                <span>Browse All Agency Projects</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {memberProjects.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {memberProjects.map((item) => {
                  const isVideoExpanded = activeVideoProjectId === item.id;
                  return (
                    <article
                      key={item.id}
                      className={`group rounded-2xl border border-white/12 bg-[#050814] overflow-hidden hover:border-[#B7FF00]/65 flex flex-col ${motionClass}`}
                    >
                      {item.thumbnail && (
                        <button
                          type="button"
                          onClick={() =>
                            !isAdminPreview && onNavigate(`/projects/${item.slug}`)
                          }
                          className="h-44 w-full overflow-hidden bg-[#0A1128] cursor-pointer text-left"
                        >
                          <OptimizedImage
                            src={item.thumbnail}
                            alt={item.title}
                            smoothReveal
                            withSkeleton
                            sizes="(max-width: 768px) 100vw, 360px"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}

                      <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-wider text-[#B7FF00]">
                              {item.category}
                            </span>
                            {item.memberRole && (
                              <span className="rounded bg-[#164BFF]/25 border border-[#164BFF]/40 px-2 py-0.5 text-[10px] font-semibold text-white">
                                {item.memberRole}
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-lg font-bold text-white">
                            <button
                              type="button"
                              onClick={() =>
                                !isAdminPreview && onNavigate(`/projects/${item.slug}`)
                              }
                              className="text-left hover:text-[#B7FF00] transition-colors cursor-pointer"
                            >
                              {item.title}
                            </button>
                          </h3>

                          {item.shortDescription && (
                            <p className="text-xs leading-relaxed text-white/75 line-clamp-2">
                              {item.shortDescription}
                            </p>
                          )}

                          {item.contribution && (
                            <p className="text-xs leading-relaxed text-white/85 rounded-xl bg-white/[0.04] border border-white/10 p-2.5">
                              <span className="font-semibold text-[#B7FF00]">
                                Contribution:{' '}
                              </span>
                              {item.contribution}
                            </p>
                          )}

                          {item.technologies.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {item.technologies.slice(0, 5).map((tech) => (
                                <span
                                  key={tech}
                                  className="rounded border border-white/10 bg-[#080E22] px-2 py-0.5 text-[10px] text-white/80"
                                >
                                  {tech}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-white/10 space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                !isAdminPreview && onNavigate(`/projects/${item.slug}`)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#164BFF] hover:bg-[#123FE0] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              <span>Case Study</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>

                            {item.demoUrl && (
                              <a
                                href={item.demoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] hover:border-[#B7FF00] px-3 py-1.5 text-xs font-medium text-white"
                              >
                                <ExternalLink className="h-3 w-3 text-[#B7FF00]" />
                                <span>Demo</span>
                              </a>
                            )}

                            {item.githubUrl && (
                              <a
                                href={item.githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] hover:border-[#B7FF00] px-3 py-1.5 text-xs font-medium text-white"
                              >
                                <SocialPlatformIcon platform="github" size={12} />
                                <span>GitHub</span>
                              </a>
                            )}

                            {item.videoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveVideoProjectId(isVideoExpanded ? null : item.id)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#B7FF00]/45 bg-[#B7FF00]/10 px-3 py-1.5 text-xs font-semibold text-[#B7FF00] cursor-pointer"
                              >
                                <Play className="h-3 w-3" />
                                <span>{isVideoExpanded ? 'Hide Video' : 'Video'}</span>
                              </button>
                            )}
                          </div>

                          {isVideoExpanded && item.videoUrl && (
                            <MediaVideoPlayer
                              videoUrl={item.videoUrl}
                              posterUrl={item.thumbnail}
                              title={`${item.title} Preview`}
                              badgeLabel="PROJECT DEMO"
                              aspectClassName="aspect-video"
                            />
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#050814] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-white/75">
                  No project links have been published for this member yet. Explore our verified agency portfolio library.
                </p>
                <button
                  type="button"
                  onClick={() => !isAdminPreview && onNavigate('/projects')}
                  className="px-4 py-2 rounded-full bg-[#164BFF] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Open Agency Projects
                </button>
              </div>
            )}
          </section>
        )}

        {/* 5. Optional Experience Section (Rendered ONLY when Admin adds records) */}
        {visibility.experience && experiences.length > 0 && (
          <section
            id="member-experience"
            className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
              <Briefcase className="h-4 w-4" />
              <span>Experience</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Professional Experience
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {experiences.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-2xl border border-white/12 bg-[#050814] p-5 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-white">{exp.role_title}</h3>
                      <p className="text-xs font-semibold text-[#B7FF00]">
                        {exp.organization}
                        {exp.location ? ` · ${exp.location}` : ''}
                      </p>
                    </div>
                    {(exp.period_label || exp.is_current) && (
                      <span className="rounded bg-[#164BFF]/20 border border-[#164BFF]/40 px-2.5 py-0.5 text-[11px] font-mono text-white/90">
                        {exp.period_label || 'Current'}
                      </span>
                    )}
                  </div>
                  {exp.description && (
                    <p className="text-xs leading-relaxed text-white/75">
                      {exp.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 6. Optional Education, Certifications, Training & Achievements (Rendered ONLY when populated) */}
        {(visibility.education && educationItems.length > 0) ||
        (visibility.certifications && mergedCertifications.length > 0) ||
        (visibility.training && trainingItems.length > 0) ||
        (visibility.achievements && achievementItems.length > 0) ? (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {visibility.education && educationItems.length > 0 && (
              <div className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                  <GraduationCap className="h-4 w-4" />
                  <span>Education</span>
                </div>
                <div className="space-y-3">
                  {educationItems.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-white/10 bg-[#050814] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{entry.title}</h3>
                        {entry.period_label && (
                          <span className="text-[11px] font-mono text-[#B7FF00]">
                            {entry.period_label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/80">{entry.institution}</p>
                      {entry.description && (
                        <p className="text-xs text-white/65 leading-relaxed">
                          {entry.description}
                        </p>
                      )}
                      {entry.credential_url && (
                        <a
                          href={entry.credential_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#B7FF00] hover:underline pt-1"
                        >
                          <span>View Credential</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.certifications && mergedCertifications.length > 0 && (
              <div className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                  <Award className="h-4 w-4" />
                  <span>Certifications</span>
                </div>
                <div className="space-y-3">
                  {mergedCertifications.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-white/10 bg-[#050814] p-4 space-y-2"
                    >
                      {entry.fileUrl && entry.fileType === 'image' && (
                        <button
                          type="button"
                          onClick={() => setActivePreviewCert(entry)}
                          className="w-full h-36 rounded-xl overflow-hidden bg-[#080E22] border border-white/10 cursor-pointer block"
                        >
                          <OptimizedImage
                            src={entry.fileUrl}
                            alt={entry.title}
                            smoothReveal
                            sizes="(max-width: 768px) 100vw, 420px"
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                          />
                        </button>
                      )}
                      {entry.fileUrl && entry.fileType === 'pdf' && (
                        <button
                          type="button"
                          onClick={() => setActivePreviewCert(entry)}
                          className="w-full h-24 rounded-xl bg-gradient-to-br from-[#080E22] to-[#164BFF]/40 border border-[#164BFF]/45 flex items-center justify-center gap-2 text-[#B7FF00] text-xs font-mono font-bold cursor-pointer hover:border-[#B7FF00]"
                        >
                          <FileText className="w-4 h-4" />
                          <span>PDF Certificate · Click to Preview</span>
                        </button>
                      )}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{entry.title}</h3>
                        {entry.periodLabel && (
                          <span className="text-[11px] font-mono text-[#B7FF00]">
                            {entry.periodLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/80">{entry.issuer}</p>
                      {(entry.credentialId || entry.expirationDate) && (
                        <p className="text-[11px] font-mono text-white/60">
                          {entry.credentialId ? `ID: ${entry.credentialId}` : ''}
                          {entry.credentialId && entry.expirationDate ? ' · ' : ''}
                          {entry.expirationDate ? `Expires: ${entry.expirationDate}` : ''}
                        </p>
                      )}
                      {entry.description && (
                        <p className="text-xs text-white/65 leading-relaxed">
                          {entry.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {entry.fileUrl && (
                          <button
                            type="button"
                            onClick={() => setActivePreviewCert(entry)}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B7FF00] text-[#050814] text-[11px] font-extrabold hover:bg-white transition-colors cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            <span>
                              {entry.fileType === 'pdf'
                                ? 'Preview PDF'
                                : 'Preview Certificate'}
                            </span>
                          </button>
                        )}
                        {entry.verificationUrl && (
                          <a
                            href={entry.verificationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#B7FF00] hover:underline"
                          >
                            <span>Verify Certificate</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.training && trainingItems.length > 0 && (
              <div className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                  <BookOpen className="h-4 w-4" />
                  <span>Training &amp; Workshops</span>
                </div>
                <div className="space-y-3">
                  {trainingItems.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-white/10 bg-[#050814] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{entry.title}</h3>
                        {entry.period_label && (
                          <span className="text-[11px] font-mono text-[#B7FF00]">
                            {entry.period_label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/80">{entry.institution}</p>
                      {entry.description && (
                        <p className="text-xs text-white/65 leading-relaxed">
                          {entry.description}
                        </p>
                      )}
                      {entry.credential_url && (
                        <a
                          href={entry.credential_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#B7FF00] hover:underline pt-1"
                        >
                          <span>View Program</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibility.achievements && achievementItems.length > 0 && (
              <div className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-7 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                  <Trophy className="h-4 w-4" />
                  <span>Achievements &amp; Recognition</span>
                </div>
                <div className="space-y-3">
                  {achievementItems.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-white/10 bg-[#050814] p-4 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{entry.title}</h3>
                        {entry.period_label && (
                          <span className="text-[11px] font-mono text-[#B7FF00]">
                            {entry.period_label}
                          </span>
                        )}
                      </div>
                      {entry.institution && (
                        <p className="text-xs text-white/80">{entry.institution}</p>
                      )}
                      {entry.description && (
                        <p className="text-xs text-white/65 leading-relaxed">
                          {entry.description}
                        </p>
                      )}
                      {entry.credential_url && (
                        <a
                          href={entry.credential_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#B7FF00] hover:underline pt-1"
                        >
                          <span>View Reference</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : null}

        {/* 7. Social Media & Verified Links Section */}
        {visibility.social && verifiedSocialLinks.length > 0 && (
          <section className="rounded-3xl border border-white/12 bg-[#080E22] p-6 sm:p-8 space-y-4">
            <div>
              <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                Social &amp; Public Profiles
              </p>
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Globe className="h-5 w-5 text-[#164BFF]" />
                <span>Connect with {member.full_name}</span>
              </h2>
            </div>

            <div className="flex flex-wrap gap-3">
              {verifiedSocialLinks.map((acc) => {
                const isHttp = acc.url.startsWith('http');
                return (
                  <a
                    key={acc.id}
                    href={sanitizeSafeUrl(acc.url)}
                    target={isHttp ? '_blank' : undefined}
                    rel={isHttp ? 'noopener noreferrer' : undefined}
                    className={`inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#050814] hover:border-[#B7FF00] px-4 py-2.5 text-xs font-semibold text-white ${motionClass}`}
                  >
                    <SocialPlatformIcon platform={acc.platform} size={15} colored />
                    <span>{acc.label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#B7FF00]" />
                  </a>
                );
              })}
            </div>
          </section>
        )}

        {/* 8. Direct Department Contact Form & Specialist Booking */}
        {visibility.contact && (
          <section
            id="member-contact-form"
            data-testid="member-portfolio-contact-form"
            className="rounded-3xl border border-[#164BFF]/50 bg-[#080E22] p-6 sm:p-9 space-y-6 scroll-mt-24"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#B7FF00]">
                Protected Specialist Desk
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                Contact {member.full_name}
              </h2>
              <p className="text-sm text-white/75">
                Send a message directly regarding {member.department} work, or book an official specialist consultation.
              </p>
            </div>

            {(publicContactEmail || publicPhone || publicWhatsappHref || externalPortfolioUrl) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {publicContactEmail && (
                  <a
                    href={`mailto:${publicContactEmail}`}
                    className="flex items-center gap-3 rounded-2xl border border-white/12 bg-[#050814] hover:border-[#B7FF00]/60 px-4 py-3 text-xs text-white transition-colors"
                  >
                    <Mail className="h-4 w-4 text-[#B7FF00] shrink-0" />
                    <span className="truncate">{publicContactEmail}</span>
                  </a>
                )}
                {publicPhone && (
                  <a
                    href={`tel:${publicPhone.replace(/[^\d+]/g, '')}`}
                    className="flex items-center gap-3 rounded-2xl border border-white/12 bg-[#050814] hover:border-[#B7FF00]/60 px-4 py-3 text-xs text-white transition-colors"
                  >
                    <Phone className="h-4 w-4 text-[#B7FF00] shrink-0" />
                    <span className="truncate">{publicPhone}</span>
                  </a>
                )}
                {publicWhatsappHref && (
                  <a
                    href={publicWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-2xl border border-white/12 bg-[#050814] hover:border-[#B7FF00]/60 px-4 py-3 text-xs text-white transition-colors"
                  >
                    <MessageCircle className="h-4 w-4 text-[#B7FF00] shrink-0" />
                    <span className="truncate">WhatsApp: {publicWhatsappRaw}</span>
                  </a>
                )}
              </div>
            )}

            {sentOk ? (
              <div className="rounded-2xl border border-[#B7FF00] bg-[#B7FF00]/10 p-6 flex items-start gap-3 text-sm text-white">
                <CheckCircle2 className="h-5 w-5 text-[#B7FF00] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-[#B7FF00]">
                    Message Sent Successfully
                  </p>
                  <p className="text-white/85">
                    Your inquiry for {member.full_name} ({member.department}) has been recorded and routed to our team desk.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitContact} className="space-y-4">
                {sendError && (
                  <p className="text-xs font-semibold text-red-400">{sendError}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-mono text-white/75 mb-1.5">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your Full Name"
                      className="w-full rounded-xl border border-white/15 bg-[#050814] px-4 py-2.5 text-sm text-white placeholder-white/40 focus:border-[#B7FF00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-white/75 mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-xl border border-white/15 bg-[#050814] px-4 py-2.5 text-sm text-white placeholder-white/40 focus:border-[#B7FF00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono text-white/75 mb-1.5">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+880..."
                      className="w-full rounded-xl border border-white/15 bg-[#050814] px-4 py-2.5 text-sm text-white placeholder-white/40 focus:border-[#B7FF00] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono text-white/75 mb-1.5">
                    Project or Message *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={`Write your message for ${member.full_name} (${member.department})...`}
                    className="w-full rounded-xl border border-white/15 bg-[#050814] px-4 py-3 text-sm text-white placeholder-white/40 focus:border-[#B7FF00] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      !isAdminPreview &&
                      onNavigate(
                        `/order?mode=book&specialist=${encodeURIComponent(memberSlug)}`
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.04] hover:border-[#B7FF00] px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <ShoppingBag className="h-3.5 w-3.5 text-[#B7FF00]" />
                    <span>Book Specialist Consultation</span>
                  </button>

                  <button
                    type="submit"
                    disabled={sending || isAdminPreview}
                    className="inline-flex items-center gap-2 rounded-full bg-[#B7FF00] hover:bg-[#c8ff33] px-6 py-3 text-xs sm:text-sm font-bold text-[#050814] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    <span>{sending ? 'Sending...' : 'Send Direct Message'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
      </div>

      {/* Inline Certificate Image / PDF Lightbox */}
      {activePreviewCert && (
        <div
          className="fixed inset-0 z-50 bg-[#050814]/88 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setActivePreviewCert(null)}
        >
          <div
            className="rounded-3xl bg-[#050814] text-white border border-[#164BFF]/50 max-w-3xl w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  {activePreviewCert.title}
                </h3>
                <p className="text-xs text-white/70">
                  {activePreviewCert.issuer}
                  {activePreviewCert.periodLabel
                    ? ` · Issued ${activePreviewCert.periodLabel}`
                    : ''}
                  {activePreviewCert.expirationDate
                    ? ` · Expires ${activePreviewCert.expirationDate}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePreviewCert(null)}
                aria-label="Close certificate preview"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activePreviewCert.fileUrl && (
              <div className="rounded-2xl overflow-hidden bg-black max-h-[65vh] flex items-center justify-center border border-white/10">
                {activePreviewCert.fileType === 'pdf' ? (
                  <iframe
                    src={activePreviewCert.fileUrl}
                    title={activePreviewCert.title}
                    className="w-full h-[60vh] bg-white"
                  />
                ) : (
                  <OptimizedImage
                    src={activePreviewCert.fileUrl}
                    alt={activePreviewCert.title}
                    priority
                    className="max-h-[60vh] w-auto object-contain"
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <span className="text-xs text-[#B7FF00] font-mono">
                {activePreviewCert.credentialId
                  ? `ID: ${activePreviewCert.credentialId}`
                  : 'Verified NITROX Credential'}
              </span>
              {activePreviewCert.fileUrl && (
                <a
                  href={activePreviewCert.fileUrl}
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
  );
}
