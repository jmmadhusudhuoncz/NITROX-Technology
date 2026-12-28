import type {
  SiteSettings,
  HomeSectionConfigItem,
  CtaBlock,
} from '../types/database';
import {
  BASELINE_HOME_SECTIONS_CONFIG,
  BASELINE_CTA_BLOCKS,
  BASELINE_FOOTER_SETTINGS,
  resolveHomeSectionsConfig,
} from './agencyUpgrade';

const LEGACY_SEED_HERO_BADGE =
  'PROGRAMMING & SEO • 3D / GAME / UI-UX • MARKETING & GRAPHICS • PM & CYBERSECURITY';
const LEGACY_SEED_HERO_HEADLINE =
  'ENGINEERING SCALABLE DIGITAL PLATFORMS & 3D EXPERIENCES.';
const LEGACY_SEED_HERO_SUBHEADLINE =
  'NITROX Technology is a four-department international technology agency building full-stack web applications, technical SEO architectures, 3D & interactive game UI systems, brand growth campaigns, and security-hardened software.';
const LEGACY_SEED_PRIMARY_CTA = 'Order & Book a Project';
const LEGACY_SEED_SECONDARY_CTA = 'Explore Agency Work';
const LEGACY_SEED_COMPANY_OVERVIEW =
  'NITROX Technology is a multi-department international technology agency serving Bangladesh and global clients across Full-Stack Programming & Technical SEO, Creative / 3D / Game / UI-UX Direction, Digital Marketing & Graphic Design, and Project Management & Cybersecurity.';
const LEGACY_SEED_FOOTER_DESC = BASELINE_FOOTER_SETTINGS.agency_description;

function pickCustomOrDefault(
  liveValue: string | null | undefined,
  legacySeedValue: string,
  defaultDisplayValue: string
): string {
  const trimmed = (liveValue || '').trim();
  if (!trimmed) return defaultDisplayValue;
  if (trimmed === legacySeedValue) return defaultDisplayValue;
  return trimmed;
}

export interface ResolvedHomeHeroCopy {
  badge: string;
  headline: string;
  isDefaultHeadline: boolean;
  subheadline: string;
  primaryCtaText: string;
  primaryCtaHref: string;
  secondaryCtaText: string;
  secondaryCtaHref: string;
}

/**
 * Resolves live CMS Hero copy from Supabase `site_settings`.
 * Preserves the exact current visual design when legacy untouched seed values are active,
 * and immediately renders any Admin-saved edit live on the homepage.
 */
export function resolveHomeHeroCopy(settings: SiteSettings): ResolvedHomeHeroCopy {
  const badge = pickCustomOrDefault(
    settings.hero_badge,
    LEGACY_SEED_HERO_BADGE,
    'INTERNATIONAL CREATIVE TECHNOLOGY AGENCY'
  );
  const headline = pickCustomOrDefault(
    settings.hero_headline,
    LEGACY_SEED_HERO_HEADLINE,
    'Empowering Brands Through Creative Solutions'
  );
  const subheadline = pickCustomOrDefault(
    settings.hero_subheadline,
    LEGACY_SEED_HERO_SUBHEADLINE,
    'NITROX Technology is a full-service creative technology agency uniting software engineering, 3D & game systems, UI/UX design, and digital growth across four specialized departments.'
  );
  const primaryCtaText = pickCustomOrDefault(
    settings.hero_cta_primary_text,
    LEGACY_SEED_PRIMARY_CTA,
    'Order a Service & Request Quote'
  );
  const secondaryCtaText = pickCustomOrDefault(
    settings.hero_cta_secondary_text,
    LEGACY_SEED_SECONDARY_CTA,
    'Book a Department Specialist'
  );

  const rawPrimaryHref = (settings.hero_cta_primary_href || '').trim();
  const rawSecondaryHref = (settings.hero_cta_secondary_href || '').trim();
  const isUntouchedSecondaryHref =
    !rawSecondaryHref || rawSecondaryHref === '/projects' || rawSecondaryHref === '#section-services';

  return {
    badge,
    headline,
    isDefaultHeadline: headline === 'Empowering Brands Through Creative Solutions',
    subheadline,
    primaryCtaText,
    primaryCtaHref: rawPrimaryHref || '/order',
    secondaryCtaText,
    secondaryCtaHref: isUntouchedSecondaryHref ? '/order?mode=book' : rawSecondaryHref,
  };
}

const HOMEPAGE_ID_ALIASES: Record<string, string[]> = {
  hero: ['hero', 'homepage_hero'],
  homepage_hero: ['hero', 'homepage_hero'],
  about_agency: ['about_agency', 'agency_overview', 'agency_intro'],
  agency_overview: ['about_agency', 'agency_overview', 'agency_intro'],
  agency_intro: ['about_agency', 'agency_overview', 'agency_intro'],
  featured_projects: ['featured_projects', 'project_showcase'],
  project_showcase: ['featured_projects', 'project_showcase'],
  our_services: ['our_services', 'core_services', 'services_overview'],
  core_services: ['our_services', 'core_services', 'services_overview'],
  services_overview: ['our_services', 'core_services', 'services_overview'],
  teams: ['teams', 'agency_team', 'team_preview', 'team'],
  agency_team: ['teams', 'agency_team', 'team_preview', 'team'],
  team_preview: ['teams', 'agency_team', 'team_preview', 'team'],
  team: ['teams', 'agency_team', 'team_preview', 'team'],
  contact_section: ['contact_section', 'contact_inquiry', 'contact_cta'],
  contact_inquiry: ['contact_section', 'contact_inquiry', 'contact_cta'],
  contact_cta: ['contact_section', 'contact_inquiry', 'contact_cta'],
};

function expandCandidateIds(candidateIds: string[]): string[] {
  const expanded = new Set<string>();
  for (const id of candidateIds) {
    expanded.add(id);
    for (const alias of HOMEPAGE_ID_ALIASES[id] || []) {
      expanded.add(alias);
    }
  }
  return Array.from(expanded);
}

/**
 * Checks whether a homepage section is published according to `settings.home_sections_config`.
 * Supports mapping Admin 7-section IDs cleanly to the live homepage sections.
 */
export function isHomeSectionPublished(
  homeSectionsConfig: HomeSectionConfigItem[] | undefined | null,
  candidateIds: string[]
): boolean {
  const expanded = expandCandidateIds(candidateIds);
  // Check raw config directly first for non-canonical test IDs (e.g. 'testimonials')
  if (Array.isArray(homeSectionsConfig)) {
    const rawMatch = homeSectionsConfig.find((s) => expanded.includes(s.id));
    if (rawMatch) {
      return rawMatch.is_published !== false;
    }
  }
  const resolved = resolveHomeSectionsConfig(homeSectionsConfig);
  const matched = resolved.find((s) => expanded.includes(s.id));
  if (!matched) return true;
  return matched.is_published !== false;
}

/**
 * Resolves custom Admin title/subtitle overrides from `home_sections_config`
 * while preserving default homepage headings when untouched.
 */
export function resolveHomeSectionHeading(
  homeSectionsConfig: HomeSectionConfigItem[] | undefined | null,
  candidateIds: string[],
  defaultTitle: string,
  defaultSubtitle: string
): { title: string; subtitle: string; isCustomTitle: boolean } {
  const expanded = expandCandidateIds(candidateIds);
  const resolved = resolveHomeSectionsConfig(homeSectionsConfig);
  const matched = resolved.find((s) => expanded.includes(s.id));
  const baseline = BASELINE_HOME_SECTIONS_CONFIG.find((s) => expanded.includes(s.id));

  const customTitle =
    matched &&
    matched.title &&
    matched.title.trim() &&
    matched.title.trim() !== baseline?.title
      ? matched.title.trim()
      : null;

  const customSubtitle =
    matched &&
    matched.subtitle &&
    matched.subtitle.trim() &&
    matched.subtitle.trim() !== baseline?.subtitle
      ? matched.subtitle.trim()
      : null;

  return {
    title: customTitle || defaultTitle,
    subtitle: customSubtitle || defaultSubtitle,
    isCustomTitle: Boolean(customTitle),
  };
}

export type CanonicalHomeMainSectionId =
  | 'hero'
  | 'about_agency'
  | 'featured_projects'
  | 'our_services'
  | 'teams'
  | 'contact_section';

/**
 * Returns the ordered, published main homepage sections (1–6 before Footer),
 * honoring Admin section ordering and visibility toggles while strictly excluding extra sections.
 */
export function resolveOrderedHomeMainSections(
  homeSectionsConfig: HomeSectionConfigItem[] | undefined | null
): CanonicalHomeMainSectionId[] {
  const resolved = resolveHomeSectionsConfig(homeSectionsConfig);
  const mainIds = new Set<CanonicalHomeMainSectionId>([
    'hero',
    'about_agency',
    'featured_projects',
    'our_services',
    'teams',
    'contact_section',
  ]);
  const ordered = resolved
    .filter((s) => mainIds.has(s.id as CanonicalHomeMainSectionId) && s.is_published !== false)
    .map((s) => s.id as CanonicalHomeMainSectionId);
  return ordered.length > 0 ? ordered : Array.from(mainIds);
}

/**
 * Resolves the homepage About overview description from live `site_settings.company_overview`.
 */
export function resolveHomeAboutDescription(settings: SiteSettings): string {
  return pickCustomOrDefault(
    settings.company_overview,
    LEGACY_SEED_COMPANY_OVERVIEW,
    'NITROX Technology operates through four specialized departments working in sync—combining full-stack software engineering, 3D and interactive UI/UX design, brand & performance marketing, and structured project governance.'
  );
}

/**
 * Resolves the homepage bottom CTA block from live `site_settings.cta_blocks`.
 */
export function resolveHomePrimaryCtaBlock(settings: SiteSettings): {
  visible: boolean;
  eyebrow: string;
  headline: string;
  isDefaultHeadline: boolean;
  description: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
} {
  const blocks: CtaBlock[] =
    Array.isArray(settings.cta_blocks) && settings.cta_blocks.length > 0
      ? settings.cta_blocks
      : BASELINE_CTA_BLOCKS;
  const homeBlock = blocks.find((b) => b.placement === 'home') || blocks[0];
  const baseBlock = BASELINE_CTA_BLOCKS[0];

  if (homeBlock && homeBlock.is_published === false) {
    return {
      visible: false,
      eyebrow: '08 · READY TO LAUNCH',
      headline: "Let's Build Something Exceptional.",
      isDefaultHeadline: true,
      description: '',
      primaryLabel: 'Start Your Project',
      primaryHref: '/order',
      secondaryLabel: 'Contact Our Team',
      secondaryHref: '#section-contact',
    };
  }

  const eyebrow = pickCustomOrDefault(
    homeBlock?.eyebrow,
    baseBlock.eyebrow,
    '08 · READY TO LAUNCH'
  );
  const headline = pickCustomOrDefault(
    homeBlock?.headline,
    baseBlock.headline,
    "Let's Build Something Exceptional."
  );
  const description = pickCustomOrDefault(
    homeBlock?.description,
    baseBlock.description,
    'Start your project in minutes with our guided 6-step ordering flow or speak directly with our four department heads for a tailored architecture & quotation.'
  );
  const primaryLabel = pickCustomOrDefault(
    homeBlock?.primary_label,
    baseBlock.primary_label,
    'Start Your Project'
  );
  const secondaryLabel = pickCustomOrDefault(
    homeBlock?.secondary_label,
    baseBlock.secondary_label || '',
    'Contact Our Team'
  );

  return {
    visible: true,
    eyebrow,
    headline,
    isDefaultHeadline: headline === "Let's Build Something Exceptional.",
    description,
    primaryLabel,
    primaryHref: (homeBlock?.primary_href || '/order').trim() || '/order',
    secondaryLabel,
    secondaryHref:
      homeBlock?.secondary_href && homeBlock.secondary_href !== baseBlock.secondary_href
        ? homeBlock.secondary_href
        : '#section-contact',
  };
}

/**
 * Resolves live CMS Footer copy from `site_settings` and `footer_settings`.
 */
export function resolveLiveFooterCopy(settings: SiteSettings): {
  brandTitle: string;
  description: string;
  copyrightLine: string;
} {
  const brandTitle = (settings.brand_name || 'NITROX Technology').trim() || 'NITROX Technology';
  const description = pickCustomOrDefault(
    settings.footer_settings?.agency_description,
    LEGACY_SEED_FOOTER_DESC,
    'International creative technology agency delivering full-stack web platforms, mobile apps, 3D interactive systems, UI/UX design, and digital growth across four specialized departments.'
  );
  const rawCopyright = (
    settings.footer_settings?.copyright_text ||
    settings.footer_text ||
    'NITROX Technology. All rights reserved.'
  ).trim();
  const copyrightLine = rawCopyright.startsWith('©')
    ? rawCopyright
    : `© ${new Date().getFullYear()} ${rawCopyright}`;

  return {
    brandTitle,
    description,
    copyrightLine,
  };
}
