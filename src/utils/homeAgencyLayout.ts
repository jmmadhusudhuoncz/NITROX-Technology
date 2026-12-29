import type { SiteSettings } from '../types/database';
import { BASELINE_ABOUT_AGENCY_PILLARS } from './agencyUpgrade';
import { resolveHomeHeroCopy, resolveHomeAboutDescription } from './publicContentSync';

export const HOMEPAGE_CANONICAL_SECTION_IDS = [
  'section-home',
  'section-about',
  'section-projects',
  'section-services',
  'section-team',
  'section-contact',
] as const;

export const HOMEPAGE_REQUIRED_SERVICE_NAMES = [
  'Frontend Development',
  'Backend Development',
  'Full-Stack Development',
  '3D Game Development',
  '3D Modeling',
  'AI & Machine Learning',
  'Graphic Design',
  'UI/UX Design',
  'Robotics Engineering',
  'Android Development',
  'Digital Marketing',
  'SEO',
  'Database Management',
  'Cloud Computing',
  'Software Development',
  'Video Editing',
] as const;

export interface ResolvedAgencyHeroPresentation {
  eyebrow: string;
  headline: string;
  isDefaultHeadline: boolean;
  subheadline: string;
  primaryCtaText: string;
  primaryCtaHref: string;
  secondaryCtaText: string;
  secondaryCtaHref: string;
}

const DEFAULT_LEGACY_HERO_HEADLINE = 'Empowering Brands Through Creative Solutions';

/**
 * Resolves live CMS Hero copy for the redesigned NITROX Business Agency Homepage.
 * Uses clean agency-focused defaults when untouched, while immediately honoring
 * any custom Admin Panel edits saved to Supabase `site_settings`.
 */
export function resolveAgencyHeroPresentation(
  settings: SiteSettings
): ResolvedAgencyHeroPresentation {
  const base = resolveHomeHeroCopy(settings);

  const isDefaultHeadline =
    base.isDefaultHeadline || base.headline === DEFAULT_LEGACY_HERO_HEADLINE;
  const headline = isDefaultHeadline
    ? 'Engineering Digital Platforms, 3D Systems & Brand Growth.'
    : base.headline;

  return {
    eyebrow: base.badge || 'Business Technology Agency',
    headline,
    isDefaultHeadline,
    subheadline: base.subheadline,
    primaryCtaText: base.primaryCtaText,
    primaryCtaHref: base.primaryCtaHref,
    secondaryCtaText: base.secondaryCtaText,
    secondaryCtaHref: base.secondaryCtaHref,
  };
}

export interface ResolvedHomeAboutContent {
  introduction: string;
  mission: string;
  vision: string;
  whatWeDo: string[];
}

/**
 * Extracts factual, CMS-synchronized About content (Introduction, Mission, Vision, What We Do)
 * without fabricating statistics, certifications, or unverified claims.
 */
export function resolveHomeAboutContent(settings: SiteSettings): ResolvedHomeAboutContent {
  const pillars = settings.about_agency_pillars;

  const introduction =
    pillars?.agency_introduction?.trim() ||
    resolveHomeAboutDescription(settings) ||
    BASELINE_ABOUT_AGENCY_PILLARS.agency_introduction;

  const mission =
    settings.mission_statement?.trim() ||
    pillars?.mission_statement?.trim() ||
    BASELINE_ABOUT_AGENCY_PILLARS.mission_statement;

  const vision =
    settings.vision_statement?.trim() ||
    pillars?.vision_statement?.trim() ||
    BASELINE_ABOUT_AGENCY_PILLARS.vision_statement;

  const whatWeDo =
    Array.isArray(pillars?.what_we_do) && pillars.what_we_do.length > 0
      ? pillars.what_we_do.filter((item) => typeof item === 'string' && item.trim().length > 0)
      : BASELINE_ABOUT_AGENCY_PILLARS.what_we_do;

  return {
    introduction,
    mission,
    vision,
    whatWeDo,
  };
}

/**
 * Computes gap-free responsive 12-column Bento Grid span classes so desktop rows
 * always show 2 or more projects side by side with an intentional asymmetric hierarchy
 * and zero orphaned trailing gaps.
 */
export function computeBentoCardSpanClass(index: number, total: number): string {
  if (total <= 1) {
    return 'md:col-span-2 lg:col-span-12';
  }
  if (total === 2) {
    return index === 0 ? 'md:col-span-1 lg:col-span-7' : 'md:col-span-1 lg:col-span-5';
  }

  // First row: asymmetric 7 + 5 marquee pair
  if (index === 0) return 'md:col-span-1 lg:col-span-7';
  if (index === 1) return 'md:col-span-1 lg:col-span-5';

  const remaining = total - 2;
  const relIndex = index - 2;

  // If 1 item remains after the first pair, pair the last 2 rows as 6+6 or expand cleanly
  if (remaining === 1) {
    return 'md:col-span-2 lg:col-span-12';
  }
  if (remaining === 2) {
    return relIndex === 0 ? 'md:col-span-1 lg:col-span-5' : 'md:col-span-1 lg:col-span-7';
  }
  if (remaining === 3) {
    return 'md:col-span-1 lg:col-span-4';
  }
  if (remaining === 4) {
    // Two balanced asymmetric pairs: (5 + 7) then (7 + 5)
    const pattern = [
      'md:col-span-1 lg:col-span-5',
      'md:col-span-1 lg:col-span-7',
      'md:col-span-1 lg:col-span-7',
      'md:col-span-1 lg:col-span-5',
    ];
    return pattern[relIndex] || 'md:col-span-1 lg:col-span-6';
  }

  // For 5+ remaining items, fill rows of 3 (col-span-4) and balance any final 1-2 items cleanly
  const remainderOfThree = remaining % 3;
  const tailStart = remaining - remainderOfThree;

  if (remainderOfThree === 1 && relIndex >= remaining - 4) {
    // Turn last 4 items into 2 balanced pairs (6 + 6)
    return 'md:col-span-1 lg:col-span-6';
  }
  if (remainderOfThree === 2 && relIndex >= tailStart) {
    return relIndex === tailStart
      ? 'md:col-span-1 lg:col-span-7'
      : 'md:col-span-1 lg:col-span-5';
  }

  return 'md:col-span-1 lg:col-span-4';
}
