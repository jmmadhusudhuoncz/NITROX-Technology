import type {
  HeroSpotlightSettings,
  Project,
  TeamAvatarAdjust,
  TeamMember,
  TeamMemberSpotlightMeta,
  WebsiteSectionMedia,
} from '../types/database';
import {
  extractCanonicalTeamTokens,
  resolvePublicTeamDisplay,
  resolveTeamMemberAvatarUrl,
} from './agencyUpgrade';
import { findMemberProfileResolution } from './memberProfile';

export const DEFAULT_HERO_SPOTLIGHT_SETTINGS: HeroSpotlightSettings = {
  enabled: true,
  interval_ms: 6000,
  auto_rotate: true,
  pause_on_hover: true,
  greeting_text: 'Hello!',
};

export interface ResolvedHeroSpotlightSlide {
  id: string;
  memberId: string;
  specialistSlug: string;
  fullName: string;
  highlightedName: string;
  roleHeadline: string;
  departmentLabel: string;
  greetingText: string;
  quote: string;
  statValue: string;
  statLabel: string;
  experienceTitle: string;
  experienceSubtitle: string;
  starRating: number;
  skills: string[];
  tools: string[];
  avatarUrl: string | null;
  avatarAdjust: TeamAvatarAdjust | null;
  portfolioHref: string;
  hireHref: string;
  displayOrder: number;
}

export function resolveHeroSpotlightSettings(
  raw?: Partial<HeroSpotlightSettings> | null
): HeroSpotlightSettings {
  const intervalRaw = Number(raw?.interval_ms);
  // Upgrade legacy Turn 9 3000ms setting automatically to 6000ms (6s)
  const safeInterval =
    Number.isFinite(intervalRaw) &&
    intervalRaw >= 4000 &&
    intervalRaw <= 30000
      ? Math.round(intervalRaw)
      : DEFAULT_HERO_SPOTLIGHT_SETTINGS.interval_ms;

  return {
    enabled: raw?.enabled !== false,
    interval_ms: safeInterval,
    auto_rotate: raw?.auto_rotate !== false,
    pause_on_hover: raw?.pause_on_hover !== false,
    greeting_text:
      typeof raw?.greeting_text === 'string' && raw.greeting_text.trim()
        ? raw.greeting_text.trim()
        : DEFAULT_HERO_SPOTLIGHT_SETTINGS.greeting_text,
  };
}

function cleanDisplayFirstName(fullName: string): string {
  const stripped = fullName
    .replace(/^(Mr\.?|Ms\.?|Mrs\.?|Dr\.?|MD\.?|Engr\.?)\s+/i, '')
    .trim();
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]} ${words[1]}`;
  }
  return stripped || fullName;
}

function resolveDefaultDepartmentHeadline(member: TeamMember): string {
  const dept = (member.department || '').trim();
  const lowerDept = dept.toLowerCase();
  if (lowerDept.includes('marketing')) {
    return 'Marketing & Graphic Design Lead';
  }
  if (lowerDept.includes('programming') || lowerDept.includes('seo')) {
    return 'Software & SEO Lead';
  }
  if (lowerDept.includes('3d') || lowerDept.includes('game') || lowerDept.includes('ui/ux')) {
    return '3D, Game & UI/UX Founder';
  }
  if (lowerDept.includes('cybersecurity') || lowerDept.includes('project management')) {
    return 'PM & Cybersecurity Lead';
  }
  return member.role_title?.trim() || dept || 'Department Specialist';
}

function resolveDefaultExperienceTitle(member: TeamMember): string {
  const dept = (member.department || '').trim();
  const lowerDept = dept.toLowerCase();
  if (lowerDept.includes('marketing')) return 'Marketing & Graphics';
  if (lowerDept.includes('programming') || lowerDept.includes('seo')) return 'Software & SEO';
  if (lowerDept.includes('3d') || lowerDept.includes('game') || lowerDept.includes('ui/ux')) {
    return '3D & UI/UX';
  }
  if (lowerDept.includes('cybersecurity') || lowerDept.includes('project management')) {
    return 'PM & Security';
  }
  return dept || 'Agency Specialist';
}

function truncateCleanSentence(text: string, maxLen = 135): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen).trim();
  const lastSpace = sliced.lastIndexOf(' ');
  return `${lastSpace > 60 ? sliced.slice(0, lastSpace) : sliced}…`;
}

export function resolveMemberPortfolioHref(
  member: TeamMember,
  slug: string,
  meta?: TeamMemberSpotlightMeta | null
): string {
  if (meta?.portfolio_url && meta.portfolio_url.trim()) {
    return meta.portfolio_url.trim();
  }
  return `/team/${encodeURIComponent(slug || member.id)}`;
}

export function findTeamMemberBySlug(
  members: TeamMember[],
  slugOrId: string
): TeamMember | null {
  const directResolution = findMemberProfileResolution(members || [], slugOrId);
  if (directResolution.status === 'unpublished') {
    return null;
  }
  if (directResolution.member) {
    return directResolution.member;
  }
  if (!members || members.length === 0) {
    const { publishedMembers } = resolvePublicTeamDisplay(members || []);
    return findMemberProfileResolution(publishedMembers, slugOrId).member;
  }
  return null;
}

export function resolveHeroSpotlightSlides(
  members: TeamMember[],
  sectionMedia: WebsiteSectionMedia[],
  _projects: Project[],
  rawSettings?: Partial<HeroSpotlightSettings> | null
): ResolvedHeroSpotlightSlide[] {
  const settings = resolveHeroSpotlightSettings(rawSettings);
  const { publishedMembers } = resolvePublicTeamDisplay(members);

  return publishedMembers
    .filter((member) => {
      const meta = member.spotlight_meta || member.social_links?._spotlight;
      return meta?.enabled !== false;
    })
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99))
    .map((member, idx) => {
      const meta = member.spotlight_meta || member.social_links?._spotlight || null;
      const slug =
        member.specialist_slug?.trim().toLowerCase() ||
        extractCanonicalTeamTokens(member.full_name)[0] ||
        member.full_name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-') ||
        member.id;

      const skills = Array.isArray(member.skills) ? member.skills.filter(Boolean) : [];
      const tools = Array.isArray(member.tools) ? member.tools.filter(Boolean) : [];
      const capabilityCount = skills.length > 0 ? skills.length : tools.length || 1;

      const rawQuote =
        (meta?.quote && meta.quote.trim()) ||
        (member.experience_summary && member.experience_summary.trim()) ||
        (member.bio && member.bio.trim()) ||
        `${member.full_name} leads ${member.department || 'specialized engineering'} delivery at NITROX Technology.`;

      const rawStars = Number(meta?.star_rating);
      const starRating =
        Number.isFinite(rawStars) && rawStars >= 1 && rawStars <= 5
          ? Math.round(rawStars)
          : 5;

      const avatarUrl = resolveTeamMemberAvatarUrl(member, sectionMedia);
      const avatarAdjust =
        member.avatar_adjust || member.social_links?._avatar_adjust || null;

      return {
        id: `spotlight-${member.id}-${idx}`,
        memberId: member.id,
        specialistSlug: slug,
        fullName: member.full_name,
        highlightedName:
          (meta?.highlighted_name && meta.highlighted_name.trim()) ||
          cleanDisplayFirstName(member.full_name),
        roleHeadline:
          (meta?.role_headline && meta.role_headline.trim()) ||
          resolveDefaultDepartmentHeadline(member),
        departmentLabel: member.department || 'NITROX Department',
        greetingText:
          (meta?.greeting_text && meta.greeting_text.trim()) || settings.greeting_text,
        quote: truncateCleanSentence(rawQuote, 145),
        statValue:
          (meta?.stat_value && meta.stat_value.trim()) || `${capabilityCount}+`,
        statLabel:
          (meta?.stat_label && meta.stat_label.trim()) ||
          (skills.length > 0 ? 'Core Capabilities' : 'Specialized Tools'),
        experienceTitle:
          (meta?.experience_title && meta.experience_title.trim()) ||
          resolveDefaultExperienceTitle(member),
        experienceSubtitle:
          (meta?.experience_subtitle && meta.experience_subtitle.trim()) ||
          member.role_title ||
          'Department Lead',
        starRating,
        skills: skills.slice(0, 4),
        tools: tools.slice(0, 4),
        avatarUrl,
        avatarAdjust,
        portfolioHref: resolveMemberPortfolioHref(member, slug, meta),
        hireHref:
          (meta?.hire_url && meta.hire_url.trim()) ||
          `/order?mode=book&specialist=${encodeURIComponent(slug)}`,
        displayOrder: member.display_order || idx + 1,
      };
    });
}

export function getNextSpotlightIndex(
  currentIndex: number,
  totalSlides: number,
  step = 1
): number {
  if (totalSlides <= 0) return 0;
  const normalized = ((currentIndex + step) % totalSlides + totalSlides) % totalSlides;
  return normalized;
}

export interface PortraitAlphaBounds {
  hasTransparency: boolean;
  topFrac: number;
  bottomFrac: number;
  leftFrac: number;
  rightFrac: number;
  naturalWidth: number;
  naturalHeight: number;
}

export interface PortraitAutoFitResult {
  isTransparentCutout: boolean;
  scale: number;
  shiftXPct: number;
  shiftYPct: number;
}

/**
 * Computes a safe bottom-anchored scale & shift for transparent portrait cutouts
 * so images with extra empty headroom (e.g. 30-40% empty PNG space above the head)
 * scale smoothly to match other team members without EVER clipping head or shoulders.
 */
export function computePortraitAutoFitTransform(
  bounds: PortraitAlphaBounds,
  stageAspect = 400 / 350
): PortraitAutoFitResult {
  if (!bounds.hasTransparency || bounds.naturalWidth <= 0 || bounds.naturalHeight <= 0) {
    return {
      isTransparentCutout: false,
      scale: 1,
      shiftXPct: 0,
      shiftYPct: 0,
    };
  }

  const contentH = Math.max(0.35, Math.min(1, bounds.bottomFrac - bounds.topFrac));
  const contentW = Math.max(0.35, Math.min(1, bounds.rightFrac - bounds.leftFrac));
  const imgAspect = bounds.naturalWidth / bounds.naturalHeight;

  // When rendered with object-contain inside stageAspect:
  // If imgAspect <= stageAspect, renH = 1 and renW = imgAspect / stageAspect
  const renderedWidthRatio = imgAspect <= stageAspect ? imgAspect / stageAspect : 1;
  const renderedHeightRatio = imgAspect <= stageAspect ? 1 : stageAspect / imgAspect;

  const targetVerticalFill = 0.93;
  const scaleForHeight = targetVerticalFill / (contentH * renderedHeightRatio);
  const maxScaleForWidth = 0.96 / (contentW * renderedWidthRatio);

  const safeScale = Number(
    Math.min(1.38, Math.max(1, Math.min(scaleForHeight, maxScaleForWidth))).toFixed(3)
  );

  const contentCenterX = (bounds.leftFrac + bounds.rightFrac) / 2;
  const rawShiftX = (0.5 - contentCenterX) * 100;
  const shiftXPct = Number(Math.max(-8, Math.min(8, rawShiftX)).toFixed(2));

  const rawShiftY = (1 - bounds.bottomFrac) * 100;
  const shiftYPct = Number(Math.max(0, Math.min(12, rawShiftY)).toFixed(2));

  return {
    isTransparentCutout: true,
    scale: safeScale,
    shiftXPct,
    shiftYPct,
  };
}

