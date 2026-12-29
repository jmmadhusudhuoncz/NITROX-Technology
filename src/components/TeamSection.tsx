import React, { useEffect, useMemo, useRef } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Globe,
  FolderGit2,
  ShoppingBag,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { useLanguage } from '../context/LanguageContext';
import { SocialPlatformIcon } from './TechnologyIcon';
import { ScrollReveal } from './ScrollReveal';
import {
  resolvePublicTeamDisplay,
  resolveTeamMemberAvatarUrl,
} from '../utils/agencyUpgrade';
import { resolveMemberCanonicalSlug } from '../utils/memberProfile';
import { resolvePublishedSectionMediaList } from '../utils/websiteMediaCms';
import { sanitizeImageSrc, sanitizeSafeUrl } from '../utils/svgSanitizer';
import { OptimizedImage } from './OptimizedImage';
import { OptimizedVideo } from './OptimizedVideo';
import {
  SectionEmptyCard,
  SectionErrorRetryCard,
  SectionPendingPlaceholder,
  TeamGridSkeleton,
} from './NitroxSkeletons';
import { useSectionLoadState } from '../hooks/useDelayedSkeleton';
import type { TeamAvatarAdjust, TeamMember } from '../types/database';

interface TeamSectionProps {
  variant?: 'editorial' | 'dark-glass' | 'blue';
  surface?: 'dark' | 'light';
  onNavigate?: (path: string) => void;
  showHeader?: boolean;
  showBanner?: boolean;
  compactPreview?: boolean;
}

const DEFAULT_AVATAR_ADJUST: TeamAvatarAdjust = {
  zoom: 1,
  offset_x: 0,
  offset_y: 0,
  fit: 'auto',
};

function getSocialEntries(member: TeamMember) {
  const entries: Array<{ key: string; label: string; url: string }> = [];
  const socials = (member.social_links || {}) as Record<string, unknown>;

  const github =
    (typeof socials.github === 'string' && socials.github) || member.github_url;
  const linkedin =
    (typeof socials.linkedin === 'string' && socials.linkedin) || member.linkedin_url;

  if (typeof socials.facebook === 'string' && socials.facebook) {
    entries.push({ key: 'facebook', label: 'Facebook', url: socials.facebook });
  }
  if (github) entries.push({ key: 'github', label: 'GitHub', url: github });
  if (linkedin) entries.push({ key: 'linkedin', label: 'LinkedIn', url: linkedin });
  if (typeof socials.youtube === 'string' && socials.youtube) {
    entries.push({ key: 'youtube', label: 'YouTube', url: socials.youtube });
  }
  if (typeof socials.x === 'string' && socials.x) {
    entries.push({ key: 'x', label: 'X', url: socials.x });
  }
  if (typeof socials.website === 'string' && socials.website) {
    entries.push({ key: 'website', label: 'Website', url: socials.website });
  }

  return entries;
}

export function isCircularBadgeAvatar(src: string | null): boolean {
  if (!src) return false;
  return src.includes('file_00000000e8cc820791aafc9a70da8413');
}

export function resolveMemberAvatarAdjust(member: TeamMember): TeamAvatarAdjust {
  const raw = member.avatar_adjust || member.social_links?._avatar_adjust;
  if (!raw) return DEFAULT_AVATAR_ADJUST;
  return {
    zoom: typeof raw.zoom === 'number' && Number.isFinite(raw.zoom) ? raw.zoom : 1,
    offset_x:
      typeof raw.offset_x === 'number' && Number.isFinite(raw.offset_x)
        ? raw.offset_x
        : 0,
    offset_y:
      typeof raw.offset_y === 'number' && Number.isFinite(raw.offset_y)
        ? raw.offset_y
        : 0,
    fit: raw.fit || 'auto',
  };
}

export function TeamSection({
  surface = 'dark',
  onNavigate,
  showHeader = true,
  showBanner = true,
  compactPreview = false,
}: TeamSectionProps) {
  const { teamMembers, projects, sectionMedia, initialLoading, dataError, refreshBundle } =
    useSite();
  const { t, languageCode } = useLanguage();
  const { publishedMembers } = useMemo(
    () => resolvePublicTeamDisplay(teamMembers),
    [teamMembers]
  );
  const loadState = useSectionLoadState({
    isLoading: initialLoading,
    hasData:
      !initialLoading &&
      publishedMembers.length > 0 &&
      (!dataError || teamMembers.length > 0),
    error: dataError,
  });
  const teamSectionMedia = useMemo(
    () => resolvePublishedSectionMediaList('teams', sectionMedia),
    [sectionMedia]
  );
  const teamBannerMedia = useMemo(
    () =>
      teamSectionMedia.find(
        (m) => m.slot_key === 'banner' || m.slot_key === 'gallery'
      ),
    [teamSectionMedia]
  );

  const projectsByMemberId = useMemo(() => {
    const map = new Map<string, typeof projects>();
    const pubProjects = projects.filter((p) => p.is_published);
    for (const member of publishedMembers) {
      const slugSet = new Set(member.project_slugs || []);
      const lowerName = member.full_name.toLowerCase();
      map.set(
        member.id,
        pubProjects.filter(
          (p) =>
            p.assigned_team_member_id === member.id ||
            slugSet.has(p.slug) ||
            p.assigned_member_name?.toLowerCase().includes(lowerName)
        )
      );
    }
    return map;
  }, [publishedMembers, projects]);

  const resolveMemberCmsAvatar = (member: TeamMember): string | null =>
    resolveTeamMemberAvatarUrl(member, sectionMedia);
  const didApplyDeepLinkRef = useRef(false);
  const isLight = surface === 'light';

  const navigateToMemberProfile = (member: TeamMember) => {
    const slug = resolveMemberCanonicalSlug(member);
    const targetPath = `/team/${encodeURIComponent(slug)}`;
    if (onNavigate) {
      onNavigate(targetPath);
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', targetPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // Redirect legacy ?member=<slug> deep links to dedicated /team/:slug profile pages
  useEffect(() => {
    if (didApplyDeepLinkRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const memberSlug = params.get('member')?.trim().toLowerCase();
    if (!memberSlug) {
      didApplyDeepLinkRef.current = true;
      return;
    }
    const matched = publishedMembers.find(
      (m) =>
        m.specialist_slug?.toLowerCase() === memberSlug ||
        resolveMemberCanonicalSlug(m) === memberSlug ||
        m.id.toLowerCase() === memberSlug ||
        m.full_name.toLowerCase().includes(memberSlug)
    );
    if (matched) {
      didApplyDeepLinkRef.current = true;
      const targetPath = `/team/${encodeURIComponent(resolveMemberCanonicalSlug(matched))}`;
      if (onNavigate) {
        onNavigate(targetPath);
      } else {
        window.history.replaceState({}, '', targetPath);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  }, [publishedMembers, onNavigate]);

  const renderMemberCard = (member: TeamMember, idx: number) => {
    const safeAvatar = resolveMemberCmsAvatar(member);
    const adjust = resolveMemberAvatarAdjust(member);
    const resolvedFit =
      adjust.fit === 'auto'
        ? isCircularBadgeAvatar(safeAvatar)
          ? 'circle'
          : 'contain'
        : adjust.fit;

    const avatarVars = {
      '--avatar-scale': String(adjust.zoom),
      '--avatar-x': `${adjust.offset_x}%`,
      '--avatar-y': `${adjust.offset_y}%`,
    } as React.CSSProperties;

    const initials = member.full_name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
    const socialEntries = getSocialEntries(member);

    const memberProjects = projectsByMemberId.get(member.id) || [];

    const memberBio = (member.bio || member.experience_summary || '').trim();

    return (
      <ScrollReveal
        key={member.id}
        delayMs={idx * 50}
        className="w-[260px] sm:w-[268px] md:w-full shrink-0 md:shrink snap-center md:snap-align-none flex flex-col h-full min-w-0"
      >
        <article
          data-testid={`team-card-${member.specialist_slug || idx + 1}`}
          className="group flex flex-col justify-between w-full h-full min-w-0"
        >
          <div className="flex flex-col flex-1 min-w-0">
            {/* Signature Vertical-Pillar Portrait Card — Locked Uniform Aspect Ratio & Dimensions */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => navigateToMemberProfile(member)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigateToMemberProfile(member);
                }
              }}
              aria-label={`View ${member.full_name} profile details`}
              className="relative w-full aspect-[4/4.6] shrink-0 overflow-hidden cursor-pointer transition-transform duration-300 group-hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
            >
              {/* Left Vertical Accent Pillar (#164BFF Royal Blue with rounded top-left corner) */}
              <div
                aria-hidden="true"
                className="absolute left-0 top-0 bottom-0 w-[56%] rounded-tl-[30px] bg-gradient-to-b from-[#164BFF] via-[#1342E3] to-[#0B2BAE] shadow-[0_12px_28px_rgba(22,75,255,0.26)] ring-1 ring-inset ring-white/15 group-hover:ring-[#B7FF00]/75 transition-shadow duration-300 overflow-hidden"
              >
                <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-[#B7FF00] via-[#B7FF00]/55 to-transparent opacity-85" />

                {/* Vertical Outlined Typography matching the reference card */}
                <span className="nitrox-team-pillar-text pointer-events-none select-none absolute left-1.5 sm:left-2 top-4 font-display text-[28px] md:text-[24px] lg:text-[31px] xl:text-[35px] font-black tracking-tight leading-none">
                  Directors
                </span>
              </div>

              {/* Subtle right-side structural framing on dark section */}
              {!isLight && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 top-[14%] bottom-0 w-[44%] bg-gradient-to-b from-white/[0.03] via-white/[0.015] to-[#164BFF]/18 border-r border-t border-white/[0.08]"
                />
              )}

              {/* Quick Profile Trigger */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigateToMemberProfile(member);
                }}
                aria-label={`Inspect ${member.full_name} profile`}
                title={`View ${member.full_name} profile`}
                className={`absolute top-2 right-2 z-30 w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-200 cursor-pointer ${
                  isLight
                    ? 'bg-[#050814]/8 hover:bg-[#164BFF] text-[#050814] hover:text-white border border-[#164BFF]/20'
                    : 'bg-white/10 hover:bg-[#B7FF00] text-white hover:text-[#050814] border border-white/15'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>

              {/* Adjustable Portrait Layer */}
              <div className="relative z-10 w-full h-full flex items-end justify-center pointer-events-none overflow-hidden">
                {safeAvatar ? (
                  resolvedFit === 'circle' ? (
                    <div className="w-full h-full flex items-center justify-center pb-10 pt-3 px-3">
                      <OptimizedImage
                        src={safeAvatar}
                        alt={`${member.full_name} — ${member.department || member.role_title}`}
                        width={320}
                        height={320}
                        sizes="(max-width: 640px) 160px, 210px"
                        preferSmall
                        referrerPolicy="no-referrer"
                        style={avatarVars}
                        className="w-[78%] aspect-square object-cover nitrox-circular-avatar-clip nitrox-adjustable-avatar drop-shadow-[0_12px_20px_rgba(5,8,20,0.4)]"
                      />
                    </div>
                  ) : resolvedFit === 'cover' ? (
                    <OptimizedImage
                      src={safeAvatar}
                      alt={`${member.full_name} — ${member.department || member.role_title}`}
                      width={400}
                      height={460}
                      sizes="(max-width: 640px) 180px, 240px"
                      preferSmall
                      referrerPolicy="no-referrer"
                      style={avatarVars}
                      className="w-full h-full object-cover object-top nitrox-adjustable-avatar"
                    />
                  ) : (
                    <OptimizedImage
                      src={safeAvatar}
                      alt={`${member.full_name} — ${member.department || member.role_title}`}
                      width={400}
                      height={460}
                      sizes="(max-width: 640px) 180px, 240px"
                      preferSmall
                      referrerPolicy="no-referrer"
                      style={avatarVars}
                      className="w-[94%] h-[90%] object-contain object-bottom nitrox-adjustable-avatar drop-shadow-[0_10px_20px_rgba(5,8,20,0.38)]"
                    />
                  )
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-display font-extrabold text-2xl text-white">
                    {initials || 'NT'}
                  </div>
                )}
              </div>

              {/* Bottom Royal Blue Gradient Scrim fading seamlessly into the pillar */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[44%] bg-gradient-to-t from-[#164BFF] via-[#164BFF]/92 via-42% to-transparent"
              />

              {/* Compact Name & Designation Overlay */}
              <div className="absolute inset-x-0 bottom-0 z-30 px-3 pb-2.5 pt-8 text-left">
                <h3 className="font-display text-[13px] sm:text-sm font-extrabold text-white leading-tight truncate drop-shadow-[0_1px_6px_rgba(5,8,20,0.35)]">
                  {member.full_name}
                </h3>
                <p className="text-[10px] sm:text-[11px] font-semibold text-[#B7FF00] mt-0.5 leading-snug truncate">
                  {member.department || member.role_title}
                </p>
              </div>

              {/* Neon Lime Bottom Edge Accent */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 z-30 h-[2.5px] bg-[#B7FF00] origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300"
              />
            </div>

            {/* Uniform Fixed-Height Content Slots (Guarantees Identical Card Height & Row Alignment) */}
            <div className="pt-2.5 flex flex-col gap-2 text-left min-w-0">
              <div className="h-[34px] overflow-hidden">
                <p
                  data-testid={`team-bio-${member.specialist_slug || idx + 1}`}
                  className={`text-[11px] leading-[17px] line-clamp-2 ${
                    isLight ? 'text-[#334155]' : 'text-white/75'
                  }`}
                >
                  {memberBio || '\u00A0'}
                </p>
              </div>

              <div className="h-[34px] overflow-hidden">
                {member.skills && member.skills.length > 0 ? (
                  <p
                    data-testid={`team-skills-${member.specialist_slug || idx + 1}`}
                    className={`text-[11px] leading-[17px] line-clamp-2 ${
                      isLight ? 'text-[#475569]' : 'text-white/65'
                    }`}
                  >
                    <span className={`font-semibold ${isLight ? 'text-[#164BFF]' : 'text-[#B7FF00]'}`}>
                      Focus:{' '}
                    </span>
                    {member.skills.slice(0, 4).join(' · ')}
                  </p>
                ) : (
                  <span className="sr-only">No focus skills listed</span>
                )}
              </div>

              {/* Uniform Single-Row Project Chips Slot (Never Wraps Unevenly) */}
              <div className="h-[24px] grid grid-cols-2 gap-1.5 items-center">
                {memberProjects.slice(0, 2).map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => onNavigate?.(`/projects/${proj.slug}`)}
                    title={proj.name}
                    className={`w-full min-w-0 h-[22px] inline-flex items-center gap-1 px-1.5 rounded text-[9.5px] font-bold transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-[#F4F7FF] hover:bg-[#164BFF] text-[#050814] hover:text-white'
                        : 'bg-white/10 hover:bg-[#164BFF] text-white'
                    }`}
                  >
                    <FolderGit2 className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{proj.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Uniform Fixed-Height Socials + Profile & Book Row */}
          <div
            className={`mt-2.5 pt-2.5 border-t h-[38px] shrink-0 flex items-center justify-between gap-1.5 ${
              isLight ? 'border-[#164BFF]/15' : 'border-white/10'
            }`}
          >
            <div className="flex items-center gap-1 shrink-0 min-h-[24px]">
              {socialEntries.slice(0, 2).map((item) => {
                const safeHref = sanitizeSafeUrl(item.url);
                const isExt = safeHref.startsWith('http');
                return (
                  <a
                    key={item.key}
                    href={safeHref}
                    target={isExt ? '_blank' : undefined}
                    rel={isExt ? 'noopener noreferrer' : undefined}
                    aria-label={`${member.full_name} on ${item.label}`}
                    title={item.label}
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                      isLight
                        ? 'bg-[#F4F7FF] hover:bg-[#164BFF] text-[#050814] hover:text-white border border-[#164BFF]/15'
                        : 'bg-white/10 hover:bg-[#164BFF] text-white border border-white/10'
                    }`}
                  >
                    {item.key === 'website' ? (
                      <Globe className="w-2.5 h-2.5" />
                    ) : (
                      <SocialPlatformIcon platform={item.key} size={10} />
                    )}
                  </a>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => navigateToMemberProfile(member)}
                data-testid={`team-member-details-btn-${member.specialist_slug || idx + 1}`}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isLight
                    ? 'text-[#050814] hover:text-[#164BFF] hover:bg-[#F4F7FF]'
                    : 'text-white/85 hover:text-white hover:bg-white/10'
                }`}
              >
                Profile
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      `/order?mode=book&specialist=${encodeURIComponent(
                        member.specialist_slug || member.id
                      )}`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B7FF00] hover:bg-[#c8ff33] text-[#050814] text-[10px] font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShoppingBag className="w-2.5 h-2.5" />
                  <span>Book</span>
                </button>
              )}
            </div>
          </div>
        </article>
      </ScrollReveal>
    );
  };

  return (
    <div
      data-testid="our-teams-section"
      className={`relative ${isLight ? 'text-[#050814]' : 'text-white'}`}
    >
      <div className="space-y-8 sm:space-y-9">
        {/* Centered Editorial Header matching Reference Image */}
        {showHeader && (
          <div className="text-center max-w-xl mx-auto space-y-2">
            <p
              className={`text-[11px] font-mono font-bold uppercase tracking-[0.2em] ${
                isLight ? 'text-[#164BFF]' : 'text-[#B7FF00]'
              }`}
            >
              {languageCode === 'en' ? 'Our Teams · NITROX Technology' : t('team.label')}
            </p>
            <h2
              className={`font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-[1.1] text-balance ${
                isLight ? 'text-[#050814]' : 'text-white'
              }`}
            >
              {languageCode === 'en' ? (
                <>
                  Meet Our{' '}
                  <span className={isLight ? 'text-[#164BFF]' : 'text-[#B7FF00]'}>
                    Leadership Team
                  </span>
                </>
              ) : (
                t('team.heading')
              )}
            </h2>
          </div>
        )}

        {/* Optional Published Team Studio Banner (Managed via Website Media Manager -> Teams) */}
        {showBanner && teamBannerMedia && (
          <div className="max-w-4xl mx-auto rounded-3xl overflow-hidden border border-[#164BFF]/40 shadow-[0_18px_42px_rgba(5,8,20,0.4)]">
            {teamBannerMedia.media_type === 'video' ? (
              <OptimizedVideo
                src={teamBannerMedia.media_url}
                poster={sanitizeImageSrc(teamBannerMedia.thumbnail_url) || undefined}
                ambient
                autoPlay
                muted
                loop
                playsInline
                className="w-full max-h-64 object-cover"
              />
            ) : (
              <OptimizedImage
                src={sanitizeImageSrc(teamBannerMedia.media_url) || teamBannerMedia.media_url}
                alt={teamBannerMedia.alt_text || teamBannerMedia.title}
                smoothReveal
                width={896}
                height={256}
                sizes="(max-width: 768px) 100vw, 896px"
                className="w-full max-h-64 object-cover"
              />
            )}
          </div>
        )}

        {/* Desktop (>= 768px): Uniform 4-Column Equal-Size Grid | Mobile (< 768px): Equal-Size Horizontal Snap Track */}
        <div className="max-w-[1140px] mx-auto">
          {loadState === 'pending' ? (
            <SectionPendingPlaceholder minHeightClass="min-h-[360px]" />
          ) : loadState === 'skeleton' ? (
            <TeamGridSkeleton />
          ) : loadState === 'error' ? (
            <SectionErrorRetryCard
              title="Could not load team directory"
              message={dataError}
              onRetry={() => void refreshBundle({ silent: false })}
              variant={isLight ? 'light' : 'dark'}
              testId="team-section-error"
            />
          ) : loadState === 'empty' ? (
            <SectionEmptyCard
              title="No published team members found"
              description="Agency leadership profiles will appear here once published in the Admin Panel."
              variant={isLight ? 'light' : 'dark'}
              testId="team-section-empty"
            />
          ) : (
            <>
              <div
                data-testid="teams-card-track"
                className="flex md:grid md:grid-cols-4 md:auto-rows-fr gap-4 lg:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none pb-3 -mx-2 px-2 md:mx-0 md:px-0 items-stretch nitrox-hide-scrollbar"
              >
                {publishedMembers.map((member, idx) => renderMemberCard(member, idx))}
              </div>
              <p
                className={`mt-1 text-center text-[10px] font-mono uppercase tracking-widest md:hidden ${
                  isLight ? 'text-[#475569]' : 'text-white/50'
                }`}
              >
                Swipe horizontally to view all 4 department directors
              </p>
            </>
          )}
        </div>

        {/* Centered Agency Team Bio & Action Footer matching Reference Layout */}
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <p
            className={`text-xs sm:text-[13px] leading-relaxed ${
              isLight ? 'text-[#475569]' : 'text-white/75'
            }`}
          >
            NITROX Technology unites four dedicated department directors across Full-Stack
            Programming &amp; Technical SEO, 3D Modeling, Game &amp; UI/UX Design, Brand
            Marketing &amp; Graphic Design, and Project Management &amp; Cybersecurity to deliver
            reliable digital products worldwide.
          </p>

          {onNavigate && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              {compactPreview ? (
                <button
                  type="button"
                  onClick={() => onNavigate('/team')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#B7FF00] hover:bg-[#c8ff33] text-[#050814] text-xs font-extrabold shadow-[0_10px_24px_rgba(183,255,0,0.26)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t('nav.teams')}</span>
                  <ArrowRight className="w-3.5 h-3.5 nitrox-rtl-flip" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('/order?mode=book')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#164BFF] hover:bg-[#123FE0] text-white text-xs font-extrabold shadow-[0_10px_24px_rgba(22,75,255,0.26)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t('hero.ctaBook')}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#B7FF00]" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
