import { supabase, isSupabaseConfigured } from './supabaseClient';
import { uploadGuestReferenceAttachment } from './guestOrderService';
import {
  escapePostgrestLikePattern,
  sanitizeEmailForPostgrestFilter,
  sanitizeOrderCodeForQuery,
} from '../utils/securityHardening';
import { dedupeQuery, invalidateQueryCache } from '../utils/queryCache';
import type {
  SiteSettings,
  NavigationItem,
  PageRecord,
  PageSection,
  ServiceCategory,
  Service,
  AgencySolution,
  Department,
  ProjectCategory,
  Project,
  ProjectAttachment,
  CaseStudy,
  AppRelease,
  TeamMember,
  TeamMemberSkillItem,
  TeamMemberProjectAssociation,
  TeamMemberExperienceEntry,
  TeamMemberCredentialEntry,
  TeamMemberSocialLinkItem,
  Testimonial,
  FaqCategory,
  FaqItem,
  JobOpening,
  PricingPlan,
  ContactEnquiry,
  ActivityLog,
  SkillCategory,
  Skill,
  DevelopmentSection,
  DemoProject,
  OrbitStackSettings,
  Certificate,
  ExperienceMilestone,
  Achievement,
  SiteVideoAnimation,
  ServiceOrder,
  OrderReferenceFile,
  OrderMessage,
  OrderDeliverable,
  AdminRoleAllowlistItem,
  QuotationStatus,
  SpecialistBooking,
  SpecialistBookingStatus,
  RobotSupportConfig,
  AssetLibraryItem,
  WebsiteMediaSectionKey,
  WebsiteSectionMedia,
  PromotionalCampaign,
  PromotionalAd,
} from '../types/database';
import {
  fetchPublicPromotionalCampaigns,
  verifyServerCampaignDiscount,
} from './campaignService';
import { fetchPublicPromotionalAds } from './adsService';
import { fetchPublicAboutAgencyCms } from './aboutAgencyService';
import {
  createDefaultAboutAgencyDocument,
  type AboutAgencyCmsDocument,
} from '../utils/aboutAgencyCms';
import {
  sanitizeText,
  validateEnquiryInput,
  isOrderEligibleForReview,
  type EnquiryPayloadInput,
} from '../utils/validation';
import {
  BASELINE_VIDEO_ANIMATIONS,
  normalizeVideoAnimationRow,
} from '../utils/videoAnimation';
import {
  BASELINE_SKILL_CATEGORIES,
  BASELINE_SKILLS,
  BASELINE_DEVELOPMENT_SECTIONS,
  BASELINE_PROJECTS,
  BASELINE_CASE_STUDIES,
  BASELINE_DEMO_PROJECTS,
  BASELINE_SERVICES,
  BASELINE_SOLUTIONS,
  BASELINE_DEPARTMENTS,
  BASELINE_FAQS,
  BASELINE_ORBIT_SETTINGS,
  BASELINE_CERTIFICATES,
  BASELINE_EXPERIENCE_MILESTONES,
  BASELINE_ACHIEVEMENTS,
  BASELINE_CAROUSEL_SETTINGS,
  BASELINE_CONTACT_CHANNELS,
  BASELINE_THEME_SETTINGS,
  BASELINE_CONTACT_FORM_SETTINGS,
  BASELINE_DEVELOPMENT_STEPS,
  BASELINE_PRIVACY_POLICY,
  BASELINE_TERMS_CONDITIONS,
  founderPortrait,
  sanitizePublicAgencyEmail,
} from '../data/baselineShowcase';
import {
  BASELINE_ABOUT_AGENCY_PILLARS,
  BASELINE_ADMIN_ROLE_ALLOWLIST,
  BASELINE_ANIMATION_SETTINGS,
  BASELINE_CTA_BLOCKS,
  BASELINE_FOOTER_SETTINGS,
  BASELINE_HOME_SECTIONS_CONFIG,
  BASELINE_ROBOT_SUPPORT_CONFIG,
  BASELINE_TEAM_MEMBERS,
  generateBookingCode,
  generateOrderCode,
  normalizeTeamMemberRow,
  resolveAgencyNavigation,
  resolveHomeSectionsConfig,
  REQUIRED_AGENCY_NAV_ORDER,
} from '../utils/agencyUpgrade';
import {
  WEBSITE_MEDIA_BUCKET,
  resolveWebsiteMediaUrl,
  stripRemovedDemoAssetUrl,
  isRemovedDemoAssetPath,
  uploadMediaWithFallback,
  deleteMediaFromStorage,
} from '../utils/storageHelper';
import {
  normalizeRowFromLiveDb,
  getLocalTableOverrides,
  getDeletedRecordIds,
  getLocalSiteSettingsOverride,
  saveAdaptiveSiteSettings,
  broadcastCmsUpdate,
  executeAdaptiveUpsert,
  executeAdaptiveDelete,
  setLiveSchemaCapabilities,
  isTableAvailableInLiveDb,
  markTableMissingInLiveDb,
  isUuidString,
} from '../utils/schemaAdapter';
import {
  BASELINE_WEBSITE_SECTION_MEDIA,
  BASELINE_GLOBAL_MEDIA_ASSETS,
  inferMediaTypeFromMimeOrUrl,
  normalizeWebsiteMediaSectionKey,
  isMediaUrlReferencedElsewhere,
  type UsageLookupSources,
} from '../utils/websiteMediaCms';
import {
  appendAssetVersionHistory,
  STUDIO_CURATED_SECTION_MEDIA,
  type AssetVersionHistoryEntry,
} from '../utils/visualAssetAudit';
import { normalizeOrderStatusPair } from '../utils/adminRbac';
import {
  DEFAULT_HERO_SPOTLIGHT_SETTINGS,
  resolveHeroSpotlightSettings,
} from '../utils/heroSpotlight';
import {
  findMemberProfileResolution,
  resolveMemberCanonicalSlug,
  type MemberProfileResolution,
} from '../utils/memberProfile';
import {
  BASELINE_WEBSITE_CONTENT,
  resolveWebsiteContent,
} from '../utils/websiteContentConfig';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'default-settings',
  brand_name: 'NITROX Technology',
  founder_name: 'Jibon',
  contact_display_name: 'NITROX Technology Agency',
  logo_url: '/assets/nitrox-logo-official.png',
  hero_image_url: '',
  founder_image_url: '',
  tagline: 'INTERNATIONAL TECHNOLOGY & DIGITAL ENGINEERING AGENCY.',
  hero_badge:
    'PROGRAMMING & SEO • 3D / GAME / UI-UX • MARKETING & GRAPHICS • PM & CYBERSECURITY',
  hero_headline: 'ENGINEERING SCALABLE DIGITAL PLATFORMS & 3D EXPERIENCES.',
  hero_subheadline:
    'NITROX Technology is a four-department international technology agency building full-stack web applications, technical SEO architectures, 3D & interactive game UI systems, brand growth campaigns, and security-hardened software.',
  hero_cta_primary_text: 'Order & Book a Project',
  hero_cta_primary_href: '/order',
  hero_cta_secondary_text: 'Explore Agency Work',
  hero_cta_secondary_href: '/projects',
  company_overview:
    'NITROX Technology is a multi-department international technology agency serving Bangladesh and global clients across Full-Stack Programming & Technical SEO, Creative / 3D / Game / UI-UX Direction, Digital Marketing & Graphic Design, and Project Management & Cybersecurity.',
  mission_statement:
    'To engineer high-performance digital platforms, immersive 3D and interactive experiences, and security-hardened software systems that accelerate measurable business growth.',
  vision_statement:
    'To set an international standard for collaborative multi-department digital engineering where software, 3D creativity, brand strategy, and cybersecurity operate under one unified roof.',
  about_agency_pillars: BASELINE_ABOUT_AGENCY_PILLARS,
  contact_email: 'nitroxtechnologybd@gmail.com',
  contact_phone: '+8801866075871',
  contact_location: 'Bangladesh (Serving Local & International Clients)',
  whatsapp_number: '+8801866075871',
  whatsapp_url: 'https://wa.me/8801866075871',
  availability_status: 'Accepting New Agency Orders & Enterprise Bookings',
  social_links: {
    github: 'https://github.com/jmmadhusudhuoncz',
    github_username: 'jmmadhusudhuoncz',
    facebook: 'https://www.facebook.com/share/1J5C83bF3j/',
    x: 'https://x.com/jmmadhusudhuonc',
    x_username: '@jmmadhusudhuonc',
  },
  contact_channels: BASELINE_CONTACT_CHANNELS,
  contact_form_settings: BASELINE_CONTACT_FORM_SETTINGS,
  theme_settings: BASELINE_THEME_SETTINGS,
  animation_settings: BASELINE_ANIMATION_SETTINGS,
  cta_blocks: BASELINE_CTA_BLOCKS,
  footer_settings: BASELINE_FOOTER_SETTINGS,
  development_steps: BASELINE_DEVELOPMENT_STEPS,
  home_sections_config: BASELINE_HOME_SECTIONS_CONFIG,
  privacy_policy_content: BASELINE_PRIVACY_POLICY,
  terms_conditions_content: BASELINE_TERMS_CONDITIONS,
  seo_defaults: {
    meta_title: 'NITROX Technology — International Software, 3D, Design & Cybersecurity Agency',
    meta_description:
      'Official platform of NITROX Technology. Four specialized agency departments delivering Full-Stack Programming & SEO, 3D/Game/UI-UX Design, Marketing & Graphic Design, and Project Management & Cybersecurity.',
    og_image: '/assets/nitrox-logo-official.png',
    keywords: [
      'NITROX Technology',
      'Technology Agency',
      'Full-Stack Web Development',
      'Technical SEO',
      '3D Modeling & Game UI',
      'Graphic Design & Digital Marketing',
      'Cybersecurity & RLS',
      'Supabase Agency',
    ],
  },
  carousel_settings: BASELINE_CAROUSEL_SETTINGS,
  robot_support_config: BASELINE_ROBOT_SUPPORT_CONFIG,
  hero_spotlight_settings: DEFAULT_HERO_SPOTLIGHT_SETTINGS,
  website_content: BASELINE_WEBSITE_CONTENT,
  footer_text: 'NITROX Technology. All rights reserved.',
  updated_at: new Date().toISOString(),
};

export const DEFAULT_NAVIGATION: NavigationItem[] = REQUIRED_AGENCY_NAV_ORDER.map(
  (item, idx) => ({
    id: `nav-${idx + 1}`,
    label: item.label,
    href: item.href,
    location: 'both',
    display_order: idx + 1,
    is_published: true,
    is_external: false,
    created_at: new Date().toISOString(),
  })
);

export interface PublicBundle {
  settings: SiteSettings;
  navigation: NavigationItem[];
  pages: PageRecord[];
  pageSections: PageSection[];
  serviceCategories: ServiceCategory[];
  services: Service[];
  solutions: AgencySolution[];
  departments: Department[];
  projectCategories: ProjectCategory[];
  projects: Project[];
  caseStudies: CaseStudy[];
  appReleases: AppRelease[];
  teamMembers: TeamMember[];
  testimonials: Testimonial[];
  faqCategories: FaqCategory[];
  faqs: FaqItem[];
  jobOpenings: JobOpening[];
  pricingPlans: PricingPlan[];
  skillCategories: SkillCategory[];
  skills: Skill[];
  orbitSettings: OrbitStackSettings;
  developmentSections: DevelopmentSection[];
  demoProjects: DemoProject[];
  certificates: Certificate[];
  experienceMilestones: ExperienceMilestone[];
  achievements: Achievement[];
  videoAnimations: SiteVideoAnimation[];
  sectionMedia: WebsiteSectionMedia[];
  mediaAssets: AssetLibraryItem[];
  promotionalCampaigns: PromotionalCampaign[];
  promotionalAds: PromotionalAd[];
  aboutAgencyCms: AboutAgencyCmsDocument;
  serverClockOffsetMs: number;
  schemaStatus: {
    connected: boolean;
    missingTables: boolean;
    errorMessage?: string;
    fetchFailed?: boolean;
  };
}

let cachedSchemaState: {
  checked: boolean;
  connected: boolean;
  hasUpgradedSchema: boolean;
  errorMessage?: string;
} = {
  checked: false,
  connected: false,
  hasUpgradedSchema: false,
};

export async function checkSchemaStatus(forceRefresh = false): Promise<{
  connected: boolean;
  missingTables: boolean;
  hasUpgradedSchema: boolean;
  errorMessage?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      connected: false,
      missingTables: false,
      hasUpgradedSchema: false,
      errorMessage: 'Supabase credentials are not configured.',
    };
  }

  if (cachedSchemaState.checked && !forceRefresh) {
    return {
      connected: cachedSchemaState.connected,
      missingTables: false,
      hasUpgradedSchema: cachedSchemaState.hasUpgradedSchema,
      errorMessage: cachedSchemaState.errorMessage,
    };
  }

  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('setting_key, setting_value')
      .limit(50);

    if (error) {
      cachedSchemaState = {
        checked: true,
        connected: false,
        hasUpgradedSchema: false,
        errorMessage: error.message,
      };
      return {
        connected: false,
        missingTables: true,
        hasUpgradedSchema: false,
        errorMessage: error.message,
      };
    }

    const rows = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    const capRow = rows.find((r) => r.setting_key === 'nitrox_schema_capabilities');
    const caps =
      capRow?.setting_value && typeof capRow.setting_value === 'object'
        ? (capRow.setting_value as Record<string, unknown>)
        : null;

    if (caps) {
      setLiveSchemaCapabilities(caps);
    }

    const hasUpgradedSchema = Boolean(
      caps &&
        caps.website_section_media === true &&
        caps.service_orders === true &&
        caps.specialist_bookings === true
    );

    cachedSchemaState = {
      checked: true,
      connected: true,
      hasUpgradedSchema,
    };

    return {
      connected: true,
      missingTables: false,
      hasUpgradedSchema,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown database error';
    return {
      connected: false,
      missingTables: false,
      hasUpgradedSchema: false,
      errorMessage: msg,
    };
  }
}

function normalizeNavRow(row: Record<string, unknown>, idx: number): NavigationItem {
  return {
    id: String(row.id || `nav-${idx}`),
    label: String(row.label || 'Link'),
    href: String(row.href || row.url || '/'),
    location: ((row.location as NavigationItem['location']) || 'both'),
    display_order: typeof row.display_order === 'number' ? row.display_order : idx + 1,
    is_published: row.is_published !== false,
    is_external: Boolean(row.is_external),
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

function normalizeServiceRow(row: Record<string, unknown>, idx: number): Service {
  const name = String(row.name || row.title || 'Service');
  const slug = String(row.slug || `service-${idx}`);
  const baseMatch = BASELINE_SERVICES.find(
    (s) => s.slug === slug || s.name.toLowerCase() === name.toLowerCase()
  );
  return {
    id: String(row.id || baseMatch?.id || `srv-${idx}`),
    category_id: row.category_id ? String(row.category_id) : baseMatch?.category_id || null,
    category_label: row.category_label
      ? String(row.category_label)
      : baseMatch?.category_label || 'A. Development',
    name,
    slug,
    tagline: row.tagline ? String(row.tagline) : baseMatch?.tagline || null,
    short_description: String(row.short_description || baseMatch?.short_description || ''),
    detailed_description: row.detailed_description
      ? String(row.detailed_description)
      : row.full_description
      ? String(row.full_description)
      : baseMatch?.detailed_description || null,
    icon_name: String(row.icon_name || row.icon || baseMatch?.icon_name || 'Code2'),
    cover_image:
      'cover_image' in row
        ? stripRemovedDemoAssetUrl(row.cover_image ? String(row.cover_image) : null)
        : stripRemovedDemoAssetUrl(baseMatch?.cover_image || null),
    video_url:
      'video_url' in row
        ? stripRemovedDemoAssetUrl(row.video_url ? String(row.video_url) : null)
        : stripRemovedDemoAssetUrl(baseMatch?.video_url || null),
    deliverables: Array.isArray(row.deliverables) && row.deliverables.length > 0
      ? (row.deliverables as string[])
      : Array.isArray(row.features) && row.features.length > 0
      ? (row.features as string[])
      : baseMatch?.deliverables || [],
    client_benefits:
      Array.isArray(row.client_benefits) && row.client_benefits.length > 0
        ? (row.client_benefits as string[])
        : baseMatch?.client_benefits || [],
    project_examples:
      Array.isArray(row.project_examples) && row.project_examples.length > 0
        ? (row.project_examples as string[])
        : baseMatch?.project_examples || [],
    starting_price: row.starting_price
      ? String(row.starting_price)
      : baseMatch?.starting_price || 'Custom Quote',
    delivery_estimate: row.delivery_estimate
      ? String(row.delivery_estimate)
      : baseMatch?.delivery_estimate || '1–2 Weeks',
    technologies:
      Array.isArray(row.technologies) && row.technologies.length > 0
        ? (row.technologies as string[])
        : baseMatch?.technologies || [],
    process_steps: Array.isArray(row.process_steps) && row.process_steps.length > 0
      ? (row.process_steps as Service['process_steps'])
      : baseMatch?.process_steps || [],
    cta_label: String(
      row.cta_label && row.cta_label !== 'Order Service'
        ? row.cta_label
        : baseMatch?.cta_label || 'Book This Service'
    ),
    cta_href: String(row.cta_href || `/order?service=${encodeURIComponent(name)}`),
    display_order: typeof row.display_order === 'number' ? row.display_order : idx + 1,
    is_featured: Boolean(row.is_featured ?? baseMatch?.is_featured ?? true),
    is_published: row.is_published !== false,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function sanitizePersonalPortfolioText(text: string): string {
  return text
    .replace(/NITROX Technologies/gi, 'NITROX Technology')
    .replace(/Personal Developer Portfolio/gi, 'NITROX 3D & Interactive Game HUD System')
    .replace(/Interactive Personal Engineering Portfolio for Founder[^.]*\./gi, 'Tactical Sci-Fi Game HUD, 3D Hard-Surface Assets & Interactive UI System.')
    .replace(/created by founder JM Madhu Sudhuon CZ/gi, 'engineered by the NITROX Technology multi-department team');
}

function normalizeProjectRow(row: Record<string, unknown>, idx: number): Project {
  const rawSlug = String(row.slug || `project-${idx}`);
  const isLegacyPersonalPortfolio =
    rawSlug === 'personal-developer-portfolio' ||
    String(row.name || '').toLowerCase().includes('personal developer portfolio');

  const baselineMatch = isLegacyPersonalPortfolio
    ? BASELINE_PROJECTS.find((p) => p.slug === 'nitrox-3d-interactive-showcase')
    : BASELINE_PROJECTS.find(
        (p) =>
          p.slug === rawSlug ||
          p.name.toLowerCase() === String(row.name || '').toLowerCase()
      );

  if (isLegacyPersonalPortfolio && baselineMatch) {
    return baselineMatch;
  }

  const name = sanitizePersonalPortfolioText(
    String(row.name || row.title || baselineMatch?.name || 'Project')
  );
  const summary = sanitizePersonalPortfolioText(
    String(row.summary || row.short_description || baselineMatch?.summary || '')
  );

  const hasGalleryCol =
    Array.isArray(row.gallery_images) ||
    'gallery_images' in row ||
    (typeof row.id === 'string' && isUuidString(row.id));
  const rawGallery = Array.isArray(row.gallery_images)
    ? (row.gallery_images as string[])
    : hasGalleryCol
    ? []
    : baselineMatch?.gallery_images || [];
  const galleryImages = rawGallery
    .map((u) => stripRemovedDemoAssetUrl(typeof u === 'string' ? u : ''))
    .filter((u): u is string => Boolean(u));

  const attachments = Array.isArray(row.attachments) && row.attachments.length > 0
    ? (row.attachments as ProjectAttachment[])
    : baselineMatch?.attachments || [];

  return {
    id: String(row.id || baselineMatch?.id || `proj-${idx}`),
    category_id: row.category_id ? String(row.category_id) : baselineMatch?.category_id || null,
    category_name: row.category_name
      ? String(row.category_name)
      : baselineMatch?.category_name || 'Agency Project',
    name,
    slug: rawSlug,
    tagline: sanitizePersonalPortfolioText(
      String(row.tagline || baselineMatch?.tagline || summary)
    ),
    summary,
    description: sanitizePersonalPortfolioText(
      row.description
        ? String(row.description)
        : row.full_description
        ? String(row.full_description)
        : baselineMatch?.description || summary
    ),
    problem_statement: row.problem_statement
      ? String(row.problem_statement)
      : baselineMatch?.problem_statement || null,
    solution_architecture: row.solution_architecture
      ? String(row.solution_architecture)
      : baselineMatch?.solution_architecture || null,
    key_outcomes:
      Array.isArray(row.key_outcomes) && row.key_outcomes.length > 0
        ? (row.key_outcomes as string[])
        : baselineMatch?.key_outcomes || [],
    features:
      Array.isArray(row.features) && row.features.length > 0
        ? (row.features as string[])
        : baselineMatch?.features || [],
    tech_stack:
      Array.isArray(row.tech_stack) && row.tech_stack.length > 0
        ? (row.tech_stack as string[])
        : Array.isArray(row.technologies) && row.technologies.length > 0
        ? (row.technologies as string[])
        : baselineMatch?.tech_stack || [],
    status: ((row.status || row.project_status || 'live') as Project['status']),
    objectives: row.objectives ? String(row.objectives) : null,
    completion_date: row.completion_date ? String(row.completion_date) : null,
    development_process: row.development_process ? String(row.development_process) : null,
    frontend_technologies: Array.isArray(row.frontend_technologies)
      ? (row.frontend_technologies as string[])
      : [],
    backend_technologies: Array.isArray(row.backend_technologies)
      ? (row.backend_technologies as string[])
      : [],
    database_technologies: Array.isArray(row.database_technologies)
      ? (row.database_technologies as string[])
      : [],
    frameworks_libraries: Array.isArray(row.frameworks_libraries)
      ? (row.frameworks_libraries as string[])
      : [],
    tools_software: Array.isArray(row.tools_software)
      ? (row.tools_software as string[])
      : [],
    development_skills: Array.isArray(row.development_skills)
      ? (row.development_skills as string[])
      : [],
    integrations: Array.isArray(row.integrations)
      ? (row.integrations as string[])
      : [],
    responsive_support: row.responsive_support ? String(row.responsive_support) : null,
    security_features: Array.isArray(row.security_features)
      ? (row.security_features as string[])
      : [],
    project_results: Array.isArray(row.project_results)
      ? (row.project_results as string[])
      : [],
    performance_notes: row.performance_notes ? String(row.performance_notes) : null,
    client_region: row.client_region
      ? String(row.client_region)
      : baselineMatch?.client_region || 'Global',
    release_year: row.release_year ? String(row.release_year) : baselineMatch?.release_year || '2025',
    cover_image:
      'cover_image' in row || (typeof row.id === 'string' && isUuidString(row.id))
        ? stripRemovedDemoAssetUrl(row.cover_image ? String(row.cover_image) : null)
        : stripRemovedDemoAssetUrl(baselineMatch?.cover_image || null),
    gallery_images: galleryImages,
    design_previews: Array.isArray(row.design_previews)
      ? (row.design_previews as string[])
          .map((u) => stripRemovedDemoAssetUrl(typeof u === 'string' ? u : ''))
          .filter((u): u is string => Boolean(u))
      : [],
    video_url:
      'video_url' in row || (typeof row.id === 'string' && isUuidString(row.id))
        ? stripRemovedDemoAssetUrl(row.video_url ? String(row.video_url) : null)
        : stripRemovedDemoAssetUrl(baselineMatch?.video_url || null),
    video_poster_url: row.video_poster_url
      ? stripRemovedDemoAssetUrl(String(row.video_poster_url))
      : null,
    youtube_url: row.youtube_url ? String(row.youtube_url) : null,
    video_urls: Array.isArray(row.video_urls)
      ? (row.video_urls as string[])
          .map((u) => stripRemovedDemoAssetUrl(typeof u === 'string' ? u : ''))
          .filter((u): u is string => Boolean(u))
      : [],
    demo_preview_url: row.demo_preview_url
      ? String(row.demo_preview_url)
      : baselineMatch?.demo_preview_url || null,
    live_url: row.live_url ? String(row.live_url) : baselineMatch?.live_url || null,
    demo_url: row.demo_url ? String(row.demo_url) : baselineMatch?.demo_url || null,
    github_url: row.github_url
      ? String(row.github_url)
      : baselineMatch?.github_url || null,
    download_url: row.download_url
      ? String(row.download_url)
      : baselineMatch?.download_url || null,
    assigned_team_member_id: row.assigned_team_member_id
      ? String(row.assigned_team_member_id)
      : baselineMatch?.assigned_team_member_id || 'team-madhu',
    assigned_member_name: row.assigned_member_name
      ? String(row.assigned_member_name)
      : baselineMatch?.assigned_member_name || 'Madhu',
    assigned_department: row.assigned_department
      ? String(row.assigned_department)
      : baselineMatch?.assigned_department || 'Programming & SEO',
    attachments,
    client_review_quote: row.client_review_quote
      ? String(row.client_review_quote)
      : null,
    client_review_author: row.client_review_author
      ? String(row.client_review_author)
      : null,
    client_review_role: row.client_review_role
      ? String(row.client_review_role)
      : null,
    client_review_rating:
      typeof row.client_review_rating === 'number'
        ? row.client_review_rating
        : null,
    display_order: typeof row.display_order === 'number' ? row.display_order : idx + 1,
    is_featured: row.is_featured !== false,
    is_published: row.is_published !== false,
    is_hidden: Boolean(row.is_hidden),
    publish_status:
      row.publish_status === 'draft' || row.is_published === false ? 'draft' : 'published',
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function normalizeCaseStudyRow(row: Record<string, unknown>, idx: number): CaseStudy {
  const rawSlug = String(row.slug || `case-study-${idx + 1}`);
  const baselineMatch = BASELINE_CASE_STUDIES.find(
    (cs) => cs.id === String(row.id || '') || cs.slug === rawSlug
  );

  const rawImpact = row.measurable_impact;
  let measurableImpact: Array<{ metric: string; label: string }> = [];
  if (Array.isArray(rawImpact)) {
    measurableImpact = rawImpact
      .map((entry) => {
        if (entry && typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          const metric = String(obj.metric || '').trim();
          const label = String(obj.label || '').trim();
          if (metric || label) return { metric: metric || 'Highlight', label: label || metric };
          return null;
        }
        const str = String(entry || '').trim();
        if (!str) return null;
        const [left, ...rest] = str.split('|');
        const right = rest.join('|').trim();
        return right
          ? { metric: left.trim(), label: right }
          : { metric: 'Highlight', label: left.trim() };
      })
      .filter((x): x is { metric: string; label: string } => Boolean(x));
  } else if (baselineMatch) {
    measurableImpact = baselineMatch.measurable_impact;
  }

  return {
    id: String(row.id || baselineMatch?.id || `cs-${idx + 1}`),
    project_id: row.project_id
      ? String(row.project_id)
      : baselineMatch?.project_id || null,
    title: sanitizePersonalPortfolioText(
      String(row.title || baselineMatch?.title || 'Technical Case Study')
    ),
    slug: rawSlug,
    client_industry: String(
      row.client_industry || baselineMatch?.client_industry || 'Technology & Digital Engineering'
    ),
    executive_summary: sanitizePersonalPortfolioText(
      String(row.executive_summary || baselineMatch?.executive_summary || '')
    ),
    architecture_overview: sanitizePersonalPortfolioText(
      String(row.architecture_overview || baselineMatch?.architecture_overview || '')
    ),
    engineering_challenges: sanitizePersonalPortfolioText(
      String(row.engineering_challenges || baselineMatch?.engineering_challenges || '')
    ),
    measurable_impact: measurableImpact,
    cover_image: row.cover_image
      ? resolveWebsiteMediaUrl(String(row.cover_image), WEBSITE_MEDIA_BUCKET) || null
      : stripRemovedDemoAssetUrl(baselineMatch?.cover_image || null),
    is_published: row.is_published !== false,
    created_at: String(row.created_at || baselineMatch?.created_at || new Date().toISOString()),
  };
}

function normalizeSolutionRow(row: Record<string, unknown>, idx: number): AgencySolution {
  const normalized = normalizeRowFromLiveDb('agency_solutions', row);
  const summary = String(normalized.summary || normalized.description || '');
  const deliverables = Array.isArray(normalized.deliverables)
    ? (normalized.deliverables as string[])
    : Array.isArray(normalized.key_deliverables)
    ? (normalized.key_deliverables as string[])
    : [];
  const specialistName = String(
    normalized.specialist_name || normalized.target_audience || 'Madhu'
  );
  const targetAudience = String(normalized.target_audience || specialistName);
  const coverImage = normalized.cover_image
    ? resolveWebsiteMediaUrl(String(normalized.cover_image), WEBSITE_MEDIA_BUCKET) || null
    : null;

  return {
    id: String(normalized.id || `sol-${idx + 1}`),
    title: String(normalized.title || 'Agency Solution'),
    slug: String(normalized.slug || `solution-${idx + 1}`),
    department: String(normalized.department || 'Programming & SEO'),
    specialist_name: specialistName,
    target_audience: targetAudience,
    tagline: String(normalized.tagline || ''),
    summary,
    description: summary,
    problem_solved: String(normalized.problem_solved || ''),
    deliverables,
    key_deliverables: deliverables,
    technologies: Array.isArray(normalized.technologies)
      ? (normalized.technologies as string[])
      : [],
    icon_name: String(normalized.icon_name || 'Layers'),
    cover_image: coverImage,
    cta_label: String(normalized.cta_label || 'Order This Solution'),
    display_order:
      typeof normalized.display_order === 'number'
        ? normalized.display_order
        : Number(normalized.display_order) || idx + 1,
    is_featured: normalized.is_featured !== false,
    is_published: normalized.is_published !== false,
  };
}

function normalizeCertificateRow(row: Record<string, unknown>, idx: number): Certificate {
  const normalized = normalizeRowFromLiveDb('certificates', row);
  const fileUrl =
    typeof normalized.file_url === 'string' && normalized.file_url.trim()
      ? resolveWebsiteMediaUrl(normalized.file_url, WEBSITE_MEDIA_BUCKET) || null
      : null;
  const urlStr = fileUrl || '';
  const isPdf = urlStr.startsWith('data:application/pdf') || /\.pdf(\?.*)?$/i.test(urlStr);
  const fileType: Certificate['file_type'] = isPdf
    ? 'pdf'
    : normalized.file_type === 'pdf' || normalized.file_type === 'link' || normalized.file_type === 'image'
    ? normalized.file_type
    : !urlStr && normalized.verification_url
    ? 'link'
    : 'image';

  return {
    id: String(normalized.id || `cert-${idx + 1}`),
    title: String(normalized.title || 'Verified Certificate'),
    issuing_organization: String(
      normalized.issuing_organization || 'Accredited Organization'
    ),
    category: String(normalized.category || 'Programming'),
    issue_date: normalized.issue_date ? String(normalized.issue_date) : null,
    expiration_date: normalized.expiration_date ? String(normalized.expiration_date) : null,
    credential_id: normalized.credential_id ? String(normalized.credential_id) : null,
    file_url: fileUrl,
    file_type: fileType,
    verification_url: normalized.verification_url
      ? String(normalized.verification_url)
      : null,
    description: normalized.description ? String(normalized.description) : null,
    team_member_id: normalized.team_member_id
      ? String(normalized.team_member_id)
      : null,
    team_member_name: normalized.team_member_name
      ? String(normalized.team_member_name)
      : null,
    team_member_slug: normalized.team_member_slug
      ? String(normalized.team_member_slug)
      : null,
    display_order:
      typeof normalized.display_order === 'number'
        ? normalized.display_order
        : Number(normalized.display_order) || idx + 1,
    is_published: normalized.is_published !== false,
    created_at: String(normalized.created_at || new Date().toISOString()),
    updated_at: String(
      normalized.updated_at || normalized.created_at || new Date().toISOString()
    ),
  };
}

function normalizeDevelopmentSectionRow(
  row: Record<string, unknown>,
  idx: number
): DevelopmentSection {
  const normalized = normalizeRowFromLiveDb('development_sections', row);
  return {
    id: String(normalized.id || `dev-${idx + 1}`),
    title: String(normalized.title || 'Engineering Module'),
    slug: String(normalized.slug || `dev-module-${idx + 1}`),
    short_description: String(normalized.short_description || ''),
    full_description: normalized.full_description
      ? String(normalized.full_description)
      : null,
    icon: String(normalized.icon || 'Code2'),
    image_url: normalized.image_url
      ? resolveWebsiteMediaUrl(String(normalized.image_url), WEBSITE_MEDIA_BUCKET) || null
      : null,
    technologies: Array.isArray(normalized.technologies)
      ? (normalized.technologies as string[])
      : [],
    highlights: Array.isArray(normalized.highlights)
      ? (normalized.highlights as string[])
      : [],
    display_order:
      typeof normalized.display_order === 'number'
        ? normalized.display_order
        : Number(normalized.display_order) || idx + 1,
    is_published: normalized.is_published !== false,
    created_at: String(normalized.created_at || new Date().toISOString()),
  };
}

function normalizeExperienceMilestoneRow(
  row: Record<string, unknown>,
  idx: number
): ExperienceMilestone {
  const normalized = normalizeRowFromLiveDb('experience_milestones', row);
  return {
    id: String(normalized.id || `exp-${idx + 1}`),
    title: String(normalized.title || 'Agency Milestone'),
    period_label: String(normalized.period_label || 'Phase'),
    description: String(normalized.description || ''),
    category: String(normalized.category || 'Engineering'),
    icon: String(normalized.icon || 'Compass'),
    image_url: normalized.image_url
      ? resolveWebsiteMediaUrl(String(normalized.image_url), WEBSITE_MEDIA_BUCKET) || null
      : null,
    display_order:
      typeof normalized.display_order === 'number'
        ? normalized.display_order
        : Number(normalized.display_order) || idx + 1,
    is_published: normalized.is_published !== false,
    created_at: String(normalized.created_at || new Date().toISOString()),
    updated_at: String(normalized.updated_at || normalized.created_at || new Date().toISOString()),
  };
}

function normalizeAchievementRow(row: Record<string, unknown>, idx: number): Achievement {
  return {
    id: String(row.id || `ach-${idx + 1}`),
    title: String(row.title || 'Agency Milestone'),
    category: String(row.category || 'Technical Milestone'),
    metric_label: row.metric_label ? String(row.metric_label) : null,
    description: String(row.description || ''),
    date_label: row.date_label ? String(row.date_label) : null,
    icon: String(row.icon || 'Award'),
    is_verified: row.is_verified !== false,
    display_order:
      typeof row.display_order === 'number'
        ? row.display_order
        : Number(row.display_order) || idx + 1,
    is_published: row.is_published !== false,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function mergePostgresAndKvRows<T extends { id: string }>(
  tableName: string,
  dbRes: { data: unknown[] | null; error: { code?: string; message: string } | null } | null,
  kvCollections: Map<string, Record<string, unknown>[]>,
  remoteDeletedIds: Map<string, Set<string>>,
  normalizer: (row: Record<string, unknown>, idx: number) => T
): T[] {
  const deleted = remoteDeletedIds.get(tableName);
  let dbRows: Record<string, unknown>[] = [];
  if (dbRes) {
    if (
      dbRes.error &&
      (dbRes.error.code === 'PGRST205' ||
        dbRes.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb(tableName);
    } else if (!dbRes.error && Array.isArray(dbRes.data)) {
      dbRows = dbRes.data as Record<string, unknown>[];
    }
  }

  const kvRows = kvCollections.get(tableName) || [];
  const byId = new Map<string, T>();

  // KV fallback first so authoritative live Postgres rows take precedence when both exist
  kvRows.forEach((raw, idx) => {
    const item = normalizer(raw, idx);
    if (item.id && !deleted?.has(item.id)) {
      byId.set(item.id, item);
    }
  });
  dbRows.forEach((raw, idx) => {
    const item = normalizer(raw, idx);
    if (item.id && !deleted?.has(item.id)) {
      byId.set(item.id, item);
    }
  });

  return Array.from(byId.values());
}

function normalizeTestimonialRow(row: Record<string, unknown>, idx: number): Testimonial {
  return {
    id: String(row.id || `test-${idx}`),
    author_name: String(row.author_name || row.client_name || 'Verified Client'),
    author_role: String(row.author_role || 'Partner'),
    company_name: String(row.company_name || ''),
    country: row.country ? String(row.country) : null,
    project_name: row.project_name ? String(row.project_name) : null,
    avatar_url: row.avatar_url ? String(row.avatar_url) : null,
    quote: String(row.quote || ''),
    rating: typeof row.rating === 'number' ? row.rating : null,
    project_reference: row.project_reference ? String(row.project_reference) : null,
    display_order: typeof row.display_order === 'number' ? row.display_order : idx + 1,
    is_published: row.is_published !== false,
  };
}

function normalizeEnquiryRow(row: Record<string, unknown>): ContactEnquiry {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    email: String(row.email || ''),
    phone: row.phone ? String(row.phone) : null,
    company: row.company ? String(row.company) : null,
    subject: row.subject ? String(row.subject) : null,
    service_interest: row.service_interest ? String(row.service_interest) : null,
    project_type: row.project_type ? String(row.project_type) : null,
    budget_range: row.budget_range ? String(row.budget_range) : null,
    project_timeline: row.project_timeline ? String(row.project_timeline) : null,
    message: String(row.message || ''),
    attachment_url: row.attachment_url ? String(row.attachment_url) : null,
    attachment_name: row.attachment_name ? String(row.attachment_name) : null,
    privacy_consent: row.privacy_consent !== false,
    is_important: Boolean(row.is_important),
    status: ((row.status || row.enquiry_status || 'new') as ContactEnquiry['status']),
    internal_notes: row.internal_notes ? String(row.internal_notes) : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

/**
 * Cleans legacy first-person personal portfolio fields from older DB site_settings seeds
 * so general website sections always present as NITROX Technology Business Agency.
 */
function sanitizeAgencySettings(rawSettings: SiteSettings): SiteSettings {
  const isLegacyPersonalSubheadline =
    !rawSettings.hero_subheadline ||
    /I’m JM|I'm JM|founder of NITROX/i.test(rawSettings.hero_subheadline);
  const isLegacyPersonalBadge =
    !rawSettings.hero_badge ||
    /FRONTEND DEVELOPER • SOFTWARE DEVELOPER/i.test(rawSettings.hero_badge);
  const isLegacyPersonalOverview =
    !rawSettings.company_overview ||
    /founded by JM Madhu Sudhuon/i.test(rawSettings.company_overview);
  const isLegacyPrimaryCta =
    !rawSettings.hero_cta_primary_text ||
    /View My Projects/i.test(rawSettings.hero_cta_primary_text);

  const cleanEmail = sanitizePublicAgencyEmail(rawSettings.contact_email);
  const cleanPhone =
    !rawSettings.contact_phone || rawSettings.contact_phone.includes('1700-000000')
      ? DEFAULT_SITE_SETTINGS.contact_phone
      : rawSettings.contact_phone;
  const cleanWhatsapp =
    !rawSettings.whatsapp_number || rawSettings.whatsapp_number.includes('1700000000')
      ? DEFAULT_SITE_SETTINGS.whatsapp_number
      : rawSettings.whatsapp_number;

  return {
    ...DEFAULT_SITE_SETTINGS,
    ...rawSettings,
    brand_name: rawSettings.brand_name || 'NITROX Technology',
    contact_display_name: rawSettings.contact_display_name || 'NITROX Technology Agency',
    logo_url: resolveWebsiteMediaUrl(
      rawSettings.logo_url || DEFAULT_SITE_SETTINGS.logo_url,
      WEBSITE_MEDIA_BUCKET
    ),
    hero_image_url:
      rawSettings.hero_image_url !== undefined
        ? resolveWebsiteMediaUrl(rawSettings.hero_image_url, WEBSITE_MEDIA_BUCKET) || ''
        : resolveWebsiteMediaUrl(DEFAULT_SITE_SETTINGS.hero_image_url, WEBSITE_MEDIA_BUCKET) || '',
    founder_image_url:
      rawSettings.founder_image_url !== undefined
        ? resolveWebsiteMediaUrl(rawSettings.founder_image_url, WEBSITE_MEDIA_BUCKET) || ''
        : resolveWebsiteMediaUrl(DEFAULT_SITE_SETTINGS.founder_image_url, WEBSITE_MEDIA_BUCKET) || '',
    hero_badge: isLegacyPersonalBadge
      ? DEFAULT_SITE_SETTINGS.hero_badge
      : rawSettings.hero_badge,
    hero_headline:
      !rawSettings.hero_headline ||
      /BUILDING INTELLIGENT DIGITAL EXPERIENCES/i.test(rawSettings.hero_headline)
        ? DEFAULT_SITE_SETTINGS.hero_headline
        : rawSettings.hero_headline,
    hero_subheadline: isLegacyPersonalSubheadline
      ? DEFAULT_SITE_SETTINGS.hero_subheadline
      : rawSettings.hero_subheadline,
    hero_cta_primary_text: isLegacyPrimaryCta
      ? DEFAULT_SITE_SETTINGS.hero_cta_primary_text
      : rawSettings.hero_cta_primary_text,
    hero_cta_primary_href: isLegacyPrimaryCta
      ? '/order'
      : rawSettings.hero_cta_primary_href || '/order',
    company_overview: isLegacyPersonalOverview
      ? DEFAULT_SITE_SETTINGS.company_overview
      : rawSettings.company_overview,
    about_agency_pillars: {
      ...BASELINE_ABOUT_AGENCY_PILLARS,
      ...(rawSettings.about_agency_pillars || {}),
    },
    contact_email: cleanEmail,
    contact_phone: cleanPhone,
    whatsapp_number: cleanWhatsapp,
    whatsapp_url:
      rawSettings.whatsapp_url ||
      `https://wa.me/${cleanWhatsapp.replace(/[^\d]/g, '')}`,
    social_links: {
      ...DEFAULT_SITE_SETTINGS.social_links,
      ...(rawSettings.social_links || {}),
    },
    contact_channels:
      Array.isArray(rawSettings.contact_channels) &&
      rawSettings.contact_channels.length > 0
        ? rawSettings.contact_channels
        : BASELINE_CONTACT_CHANNELS,
    contact_form_settings: {
      ...BASELINE_CONTACT_FORM_SETTINGS,
      ...(rawSettings.contact_form_settings || {}),
    },
    theme_settings: {
      ...BASELINE_THEME_SETTINGS,
      ...(rawSettings.theme_settings || {}),
    },
    animation_settings: {
      ...BASELINE_ANIMATION_SETTINGS,
      ...(rawSettings.animation_settings || {}),
    },
    cta_blocks:
      Array.isArray(rawSettings.cta_blocks) && rawSettings.cta_blocks.length > 0
        ? rawSettings.cta_blocks
        : BASELINE_CTA_BLOCKS,
    footer_settings: {
      ...BASELINE_FOOTER_SETTINGS,
      ...(rawSettings.footer_settings || {}),
      agency_description:
        rawSettings.footer_settings?.agency_description ||
        BASELINE_FOOTER_SETTINGS.agency_description,
      copyright_text:
        rawSettings.footer_settings?.copyright_text ||
        'NITROX Technology. All rights reserved.',
    },
    development_steps:
      Array.isArray(rawSettings.development_steps) &&
      rawSettings.development_steps.length > 0
        ? rawSettings.development_steps
        : BASELINE_DEVELOPMENT_STEPS,
    home_sections_config: resolveHomeSectionsConfig(rawSettings.home_sections_config),
    privacy_policy_content:
      rawSettings.privacy_policy_content || BASELINE_PRIVACY_POLICY,
    terms_conditions_content:
      rawSettings.terms_conditions_content || BASELINE_TERMS_CONDITIONS,
    carousel_settings: {
      ...BASELINE_CAROUSEL_SETTINGS,
      ...(rawSettings.carousel_settings || {}),
    },
    robot_support_config: {
      ...BASELINE_ROBOT_SUPPORT_CONFIG,
      ...(rawSettings.robot_support_config || {}),
      mascot_video_url:
        stripRemovedDemoAssetUrl(rawSettings.robot_support_config?.mascot_video_url) ||
        stripRemovedDemoAssetUrl(BASELINE_ROBOT_SUPPORT_CONFIG.mascot_video_url) ||
        '',
      knowledge_items:
        Array.isArray(rawSettings.robot_support_config?.knowledge_items) &&
        rawSettings.robot_support_config!.knowledge_items.length > 0
          ? rawSettings.robot_support_config!.knowledge_items
          : BASELINE_ROBOT_SUPPORT_CONFIG.knowledge_items,
      support_videos:
        Array.isArray(rawSettings.robot_support_config?.support_videos) &&
        rawSettings.robot_support_config!.support_videos.length > 0
          ? rawSettings.robot_support_config!.support_videos.filter(
              (v) => Boolean(stripRemovedDemoAssetUrl(v?.video_url))
            )
          : BASELINE_ROBOT_SUPPORT_CONFIG.support_videos,
    },
    hero_spotlight_settings: resolveHeroSpotlightSettings(
      rawSettings.hero_spotlight_settings
    ),
    language_config: rawSettings.language_config || null,
    website_content: resolveWebsiteContent(rawSettings),
  };
}

function applyRemoteOverlaysAndDeletes<T extends { id: string }>(
  table: string,
  baseRows: T[],
  remoteDeletedMap?: Map<string, Set<string>>,
  remoteExtMap?: Map<string, Record<string, Record<string, unknown>>>,
  normalizer?: (row: Record<string, unknown>, idx: number) => T,
  onlyPublished = true
): T[] {
  const deletedIds = new Set<string>(
    remoteDeletedMap?.get(table) ? Array.from(remoteDeletedMap.get(table)!) : []
  );
  // Offline-only fallback when Supabase is not configured
  if (!isSupabaseConfigured) {
    for (const id of getDeletedRecordIds(table)) {
      deletedIds.add(id);
    }
  }

  const extByRecordId = remoteExtMap?.get(table) || {};
  const localOverrides = !isSupabaseConfigured ? getLocalTableOverrides(table) : [];

  const byId = new Map<string, T>();
  baseRows.forEach((item, idx) => {
    const id = String(item.id || `${table}-${idx}`);
    if (deletedIds.has(id)) return;
    const ext = extByRecordId[id];
    if (ext && typeof ext === 'object') {
      const mergedRaw = normalizeRowFromLiveDb(table, {
        ...(item as unknown as Record<string, unknown>),
        ...ext,
        id,
      });
      byId.set(
        id,
        normalizer ? normalizer(mergedRaw, idx) : (mergedRaw as unknown as T)
      );
    } else {
      byId.set(id, item);
    }
  });

  localOverrides.forEach((rawOverride, idx) => {
    const id = String(rawOverride.id || '');
    if (!id || deletedIds.has(id)) return;
    const existing = byId.get(id);
    const mergedRaw = {
      ...(existing ? (existing as unknown as Record<string, unknown>) : {}),
      ...normalizeRowFromLiveDb(table, rawOverride),
    };
    const normalized = normalizer
      ? normalizer(mergedRaw, idx)
      : (mergedRaw as unknown as T);
    byId.set(id, normalized);
  });

  let list = Array.from(byId.values());
  if (onlyPublished) {
    list = list.filter((item) => {
      const rec = item as unknown as Record<string, unknown>;
      if ('is_published' in rec && rec.is_published === false) return false;
      if ('is_enabled' in rec && rec.is_enabled === false) return false;
      return true;
    });
  }
  return list;
}

export async function fetchPublicBundle(): Promise<PublicBundle> {
  const localSettingsOverride = !isSupabaseConfigured ? getLocalSiteSettingsOverride() : null;
  const initialSettings = localSettingsOverride
    ? sanitizeAgencySettings({
        ...DEFAULT_SITE_SETTINGS,
        ...localSettingsOverride,
      } as SiteSettings)
    : DEFAULT_SITE_SETTINGS;

  const emptyBundle: PublicBundle = {
    settings: initialSettings,
    navigation: DEFAULT_NAVIGATION,
    pages: [],
    pageSections: [],
    serviceCategories: [],
    services: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes('services', BASELINE_SERVICES, undefined, undefined, normalizeServiceRow)
      : [],
    solutions: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes('agency_solutions', BASELINE_SOLUTIONS, undefined, undefined, normalizeSolutionRow)
      : [],
    departments: !isSupabaseConfigured ? BASELINE_DEPARTMENTS : [],
    projectCategories: [],
    projects: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes('projects', BASELINE_PROJECTS, undefined, undefined, normalizeProjectRow)
      : [],
    caseStudies: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes('case_studies', BASELINE_CASE_STUDIES, undefined, undefined, normalizeCaseStudyRow)
      : [],
    appReleases: [],
    teamMembers: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes('team_members', BASELINE_TEAM_MEMBERS, undefined, undefined, normalizeTeamMemberRow)
      : [],
    testimonials: applyRemoteOverlaysAndDeletes('testimonials', [], undefined, undefined, normalizeTestimonialRow),
    faqCategories: [],
    faqs: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('faqs', BASELINE_FAQS) : [],
    jobOpenings: [],
    pricingPlans: [],
    skillCategories: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('skill_categories', BASELINE_SKILL_CATEGORIES) : [],
    skills: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('skills', BASELINE_SKILLS) : [],
    orbitSettings: BASELINE_ORBIT_SETTINGS,
    developmentSections: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('development_sections', BASELINE_DEVELOPMENT_SECTIONS) : [],
    demoProjects: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('demo_projects', BASELINE_DEMO_PROJECTS) : [],
    certificates: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('certificates', BASELINE_CERTIFICATES) : [],
    experienceMilestones: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('experience_milestones', BASELINE_EXPERIENCE_MILESTONES) : [],
    achievements: !isSupabaseConfigured ? applyRemoteOverlaysAndDeletes('achievements', BASELINE_ACHIEVEMENTS) : [],
    videoAnimations: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes('site_video_animations', BASELINE_VIDEO_ANIMATIONS, undefined, undefined, normalizeVideoAnimationRow)
      : [],
    sectionMedia: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes(
          'website_section_media',
          BASELINE_WEBSITE_SECTION_MEDIA,
          undefined,
          undefined,
          normalizeWebsiteSectionMediaRow,
          false
        ).filter((item) => item.is_deleted !== true)
      : [],
    mediaAssets: !isSupabaseConfigured
      ? applyRemoteOverlaysAndDeletes(
          'asset_library',
          BASELINE_GLOBAL_MEDIA_ASSETS,
          undefined,
          undefined,
          normalizeAssetLibraryItemRow,
          false
        ).filter((item) => item.is_deleted !== true)
      : [],
    promotionalCampaigns: [],
    promotionalAds: [],
    aboutAgencyCms: createDefaultAboutAgencyDocument(),
    serverClockOffsetMs: 0,
    schemaStatus: {
      connected: false,
      missingTables: false,
    },
  };

  if (!isSupabaseConfigured || !supabase) {
    return emptyBundle;
  }

  return dedupeQuery('public_bundle', async () => {
    const client = supabase;
    if (!client) return emptyBundle;
    try {
      const [
        settingsRes,
      navRes,
      servicesRes,
      deptsRes,
      projectsRes,
      projectCategoriesRes,
      testimonialsRes,
      faqsRes,
      teamRes,
      assetLibraryRes,
    ] = await Promise.all([
      client.from('site_settings').select('*'),
      client.from('navigation_items').select('*'),
      client.from('services').select('*'),
      client.from('departments').select('*'),
      client.from('projects').select('*'),
      client.from('project_categories').select('*'),
      client.from('testimonials').select('*'),
      client.from('faqs').select('*'),
      client.from('team_members').select('*'),
      client.from('asset_library').select('*'),
    ]);

    const coreConnectionFailed = Boolean(
      settingsRes.error && servicesRes.error && projectsRes.error
    );
    if (coreConnectionFailed) {
      return {
        ...emptyBundle,
        services: [],
        projects: [],
        teamMembers: [],
        testimonials: [],
        departments: [],
        schemaStatus: {
          connected: false,
          missingTables: false,
          errorMessage:
            settingsRes.error?.message ||
            servicesRes.error?.message ||
            projectsRes.error?.message ||
            'Could not reach Supabase.',
          fetchFailed: true,
        },
      };
    }

    const settingsRows = (settingsRes.data as Record<string, unknown>[] | null) || [];
    const navRows = (navRes.data as Record<string, unknown>[] | null) || [];
    const srvRows = (servicesRes.data as Record<string, unknown>[] | null) || [];
    const deptRows = (deptsRes.data as Record<string, unknown>[] | null) || [];
    const projRows = (projectsRes.data as Record<string, unknown>[] | null) || [];
    const projCatRows =
      !projectCategoriesRes.error && Array.isArray(projectCategoriesRes.data)
        ? (projectCategoriesRes.data as Record<string, unknown>[])
        : [];
    const testRows = (testimonialsRes.data as Record<string, unknown>[] | null) || [];
    const faqRows = (faqsRes.data as Record<string, unknown>[] | null) || [];
    const teamRows = (teamRes.data as Record<string, unknown>[] | null) || [];
    const hasAuthoritativeAssetLibraryDb =
      !assetLibraryRes.error && Array.isArray(assetLibraryRes.data);
    const dbAssetLibraryRows = hasAuthoritativeAssetLibraryDb
      ? (assetLibraryRes.data as Record<string, unknown>[])
      : [];

    // Extract key-value collections, remote deletion tombstones, extended column overlays & schema capabilities
    const kvCollections = new Map<string, Record<string, unknown>[]>();
    const remoteDeletedIds = new Map<string, Set<string>>();
    const remoteExtOverlays = new Map<string, Record<string, Record<string, unknown>>>();
    let kvGlobalSettings: Record<string, unknown> | null = null;
    let flatSettingsRow: Record<string, unknown> | null = null;
    let schemaCaps: Record<string, unknown> | null = null;

    for (const sRow of settingsRows) {
      if (typeof sRow.setting_key === 'string') {
        if (
          sRow.setting_key === 'nitrox_schema_capabilities' &&
          sRow.setting_value &&
          typeof sRow.setting_value === 'object'
        ) {
          schemaCaps = sRow.setting_value as Record<string, unknown>;
          setLiveSchemaCapabilities(schemaCaps);
        } else if (
          sRow.setting_key === 'global_site_settings' &&
          sRow.setting_value &&
          typeof sRow.setting_value === 'object'
        ) {
          kvGlobalSettings = sRow.setting_value as Record<string, unknown>;
        } else if (sRow.setting_key.startsWith('cms_collection_') && Array.isArray(sRow.setting_value)) {
          const tableName = sRow.setting_key.replace('cms_collection_', '');
          kvCollections.set(tableName, sRow.setting_value as Record<string, unknown>[]);
        } else if (sRow.setting_key.startsWith('cms_deleted_ids_') && Array.isArray(sRow.setting_value)) {
          const tableName = sRow.setting_key.replace('cms_deleted_ids_', '');
          remoteDeletedIds.set(tableName, new Set(sRow.setting_value.map(String)));
        } else if (
          sRow.setting_key.startsWith('cms_ext_') &&
          sRow.setting_value &&
          typeof sRow.setting_value === 'object' &&
          !Array.isArray(sRow.setting_value)
        ) {
          const tableName = sRow.setting_key.replace('cms_ext_', '');
          remoteExtOverlays.set(
            tableName,
            sRow.setting_value as Record<string, Record<string, unknown>>
          );
        }
      }
      if ('brand_name' in sRow && sRow.brand_name) {
        flatSettingsRow = sRow;
      }
    }

    // Populate schema status cache directly from this single site_settings response (eliminates sequential waterfall)
    const connectedFromSettings = !settingsRes.error;
    const hasUpgradedSchema = Boolean(
      schemaCaps &&
        schemaCaps.website_section_media === true &&
        schemaCaps.service_orders === true &&
        schemaCaps.specialist_bookings === true
    );
    cachedSchemaState = {
      checked: true,
      connected: connectedFromSettings,
      hasUpgradedSchema,
      errorMessage: settingsRes.error?.message,
    };

    // Launch all optional/secondary fetches concurrently in a single Promise.all (eliminates sequential waterfall)
    const shouldQuerySectionMedia = isTableAvailableInLiveDb('website_section_media');
    const shouldQueryVideoAnims = isTableAvailableInLiveDb('site_video_animations');
    const shouldQuerySkillCats = isTableAvailableInLiveDb('skill_categories');
    const shouldQuerySkills = isTableAvailableInLiveDb('skills');
    const shouldQueryOrbit = isTableAvailableInLiveDb('orbit_stack_settings');
    const shouldQueryDevSections = isTableAvailableInLiveDb('development_sections');
    const shouldQueryDemoProjects = isTableAvailableInLiveDb('demo_projects');
    const shouldQueryCertificates = isTableAvailableInLiveDb('certificates');
    const shouldQueryExperience = isTableAvailableInLiveDb('experience_milestones');
    const shouldQueryAchievements = isTableAvailableInLiveDb('achievements');
    const shouldQuerySolutions = isTableAvailableInLiveDb('agency_solutions');
    const shouldQueryCaseStudies = isTableAvailableInLiveDb('case_studies');

    const [
      sectionMediaRes,
      animRes,
      promo,
      adsList,
      aboutCms,
      skillCatsRes,
      skillsRes,
      orbitRes,
      devSectionsRes,
      demoProjectsRes,
      certificatesRes,
      experienceRes,
      achievementsRes,
      solutionsRes,
      caseStudiesRes,
    ] = await Promise.all([
      shouldQuerySectionMedia
        ? client.from('website_section_media').select('*')
        : Promise.resolve(null),
      shouldQueryVideoAnims
        ? client
            .from('site_video_animations')
            .select('*')
            .order('display_order', { ascending: true })
        : Promise.resolve(null),
      fetchPublicPromotionalCampaigns(
        kvCollections.get('promotional_campaigns') || null
      ),
      fetchPublicPromotionalAds(kvCollections.get('promotional_ads') || null),
      fetchPublicAboutAgencyCms(settingsRows),
      shouldQuerySkillCats
        ? client.from('skill_categories').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQuerySkills
        ? client.from('skills').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQueryOrbit
        ? client.from('orbit_stack_settings').select('*').limit(1)
        : Promise.resolve(null),
      shouldQueryDevSections
        ? client.from('development_sections').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQueryDemoProjects
        ? client.from('demo_projects').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQueryCertificates
        ? client.from('certificates').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQueryExperience
        ? client.from('experience_milestones').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQueryAchievements
        ? client.from('achievements').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQuerySolutions
        ? client.from('agency_solutions').select('*').order('display_order', { ascending: true })
        : Promise.resolve(null),
      shouldQueryCaseStudies
        ? client.from('case_studies').select('*').order('created_at', { ascending: false })
        : Promise.resolve(null),
    ]);

    let dbSectionMediaRows: Record<string, unknown>[] = [];
    let hasAuthoritativeSectionMediaDb = false;
    if (sectionMediaRes) {
      if (sectionMediaRes.error) {
        if (
          sectionMediaRes.error.code === 'PGRST205' ||
          sectionMediaRes.error.message.toLowerCase().includes('could not find the table')
        ) {
          markTableMissingInLiveDb('website_section_media');
        }
      } else if (Array.isArray(sectionMediaRes.data)) {
        dbSectionMediaRows = sectionMediaRes.data as Record<string, unknown>[];
        hasAuthoritativeSectionMediaDb = true;
      }
    }

    // Authoritative Supabase settings (NEVER overridden by stale browser localStorage)
    const settings = sanitizeAgencySettings({
      ...DEFAULT_SITE_SETTINGS,
      ...(flatSettingsRow || {}),
      ...(kvGlobalSettings || {}),
    } as SiteSettings);

    const skillCategories = mergePostgresAndKvRows<SkillCategory>(
      'skill_categories',
      skillCatsRes,
      kvCollections,
      remoteDeletedIds,
      (raw, i) => ({
        ...(raw as unknown as SkillCategory),
        id: String(raw.id || `cat-${i + 1}`),
        display_order: typeof raw.display_order === 'number' ? raw.display_order : Number(raw.display_order) || i + 1,
        is_published: raw.is_published !== false,
      })
    );

    const rawSkillList = mergePostgresAndKvRows<Skill>(
      'skills',
      skillsRes,
      kvCollections,
      remoteDeletedIds,
      (raw, i) => {
        const norm = normalizeRowFromLiveDb('skills', raw);
        return {
          ...(norm as unknown as Skill),
          id: String(norm.id || `sk-${i + 1}`),
          learning_status:
            (norm.learning_status as Skill['learning_status']) ||
            (norm.level_label as Skill['learning_status']) ||
            'Actively Used',
          assigned_members: Array.isArray(norm.assigned_members) ? (norm.assigned_members as string[]) : [],
          related_projects: Array.isArray(norm.related_projects) ? (norm.related_projects as string[]) : [],
          display_order: typeof norm.display_order === 'number' ? norm.display_order : Number(norm.display_order) || i + 1,
          is_published: norm.is_published !== false,
        };
      }
    );

    const skills = rawSkillList.filter((sk) => !/gemini|google ai studio/i.test(sk.name || ''));

    let orbitSettings = BASELINE_ORBIT_SETTINGS;
    if (orbitRes?.error && (orbitRes.error.code === 'PGRST205' || orbitRes.error.message.toLowerCase().includes('could not find the table'))) {
      markTableMissingInLiveDb('orbit_stack_settings');
    }
    const dbOrbitRow = !orbitRes?.error && Array.isArray(orbitRes?.data) && orbitRes.data[0]
      ? (orbitRes.data[0] as OrbitStackSettings)
      : null;
    const kvOrbitList = kvCollections.get('orbit_stack_settings');
    const rawOrbit = dbOrbitRow || ((Array.isArray(kvOrbitList) && kvOrbitList[0] ? kvOrbitList[0] : null) as OrbitStackSettings | null);
    if (rawOrbit) {
      orbitSettings = {
        ...BASELINE_ORBIT_SETTINGS,
        ...rawOrbit,
        section_title:
          !rawOrbit.section_title ||
          rawOrbit.section_title.includes('TOOLS & TECHNOLOGIES')
            ? "TOOLS FOR WHAT'S NEXT."
            : rawOrbit.section_title,
        section_subtitle:
          !rawOrbit.section_subtitle ||
          rawOrbit.section_subtitle.includes('four-department technology stack')
            ? 'The technologies, creative software and engineering tools powering our work.'
            : rawOrbit.section_subtitle,
        core_subtitle: 'TECHNOLOGY',
      };
    }

    const developmentSections = mergePostgresAndKvRows<DevelopmentSection>(
      'development_sections',
      devSectionsRes,
      kvCollections,
      remoteDeletedIds,
      normalizeDevelopmentSectionRow
    );

    const demoProjects = mergePostgresAndKvRows<DemoProject>(
      'demo_projects',
      demoProjectsRes,
      kvCollections,
      remoteDeletedIds,
      (raw, i) => ({
        ...(normalizeRowFromLiveDb('demo_projects', raw) as unknown as DemoProject),
        id: String(raw.id || `demo-${i + 1}`),
        display_order: typeof raw.display_order === 'number' ? raw.display_order : Number(raw.display_order) || i + 1,
        is_published: raw.is_published !== false,
      })
    );

    const certificates = mergePostgresAndKvRows<Certificate>(
      'certificates',
      certificatesRes,
      kvCollections,
      remoteDeletedIds,
      normalizeCertificateRow
    );

    const experienceMilestones = mergePostgresAndKvRows<ExperienceMilestone>(
      'experience_milestones',
      experienceRes,
      kvCollections,
      remoteDeletedIds,
      normalizeExperienceMilestoneRow
    );

    const achievements = mergePostgresAndKvRows<Achievement>(
      'achievements',
      achievementsRes,
      kvCollections,
      remoteDeletedIds,
      normalizeAchievementRow
    );

    let videoAnimations: SiteVideoAnimation[] = [];
    if (animRes) {
      if (!animRes.error && Array.isArray(animRes.data)) {
        videoAnimations = (animRes.data as Record<string, unknown>[])
          .map((row, i) => normalizeVideoAnimationRow(row, i))
          .filter((item) => Boolean(stripRemovedDemoAssetUrl(item.video_url)));
      } else if (
        animRes.error &&
        (animRes.error.code === 'PGRST205' ||
          animRes.error.message.toLowerCase().includes('could not find the table'))
      ) {
        markTableMissingInLiveDb('site_video_animations');
        if (kvCollections.has('site_video_animations')) {
          videoAnimations = (kvCollections.get('site_video_animations') || [])
            .map((row, i) => normalizeVideoAnimationRow(row, i))
            .filter((item) => Boolean(stripRemovedDemoAssetUrl(item.video_url)));
        }
      } else if (kvCollections.has('site_video_animations')) {
        videoAnimations = (kvCollections.get('site_video_animations') || [])
          .map((row, i) => normalizeVideoAnimationRow(row, i))
          .filter((item) => Boolean(stripRemovedDemoAssetUrl(item.video_url)));
      }
    } else if (kvCollections.has('site_video_animations')) {
      videoAnimations = (kvCollections.get('site_video_animations') || [])
        .map((row, i) => normalizeVideoAnimationRow(row, i))
        .filter((item) => Boolean(stripRemovedDemoAssetUrl(item.video_url)));
    }

    const solutions = mergePostgresAndKvRows<AgencySolution>(
      'agency_solutions',
      solutionsRes,
      kvCollections,
      remoteDeletedIds,
      normalizeSolutionRow
    );

    const caseStudies = mergePostgresAndKvRows<CaseStudy>(
      'case_studies',
      caseStudiesRes,
      kvCollections,
      remoteDeletedIds,
      normalizeCaseStudyRow
    );

    const baseServices =
      srvRows.length > 0
        ? srvRows.map((r, i) => normalizeServiceRow(normalizeRowFromLiveDb('services', r), i))
        : [];

    const baseProjects =
      projRows.length > 0
        ? projRows.map((r, i) => normalizeProjectRow(normalizeRowFromLiveDb('projects', r), i))
        : [];

    const baseTeam =
      teamRows.length > 0
        ? teamRows.map((r, i) => normalizeTeamMemberRow(normalizeRowFromLiveDb('team_members', r), i))
        : [];

    const baseDepartments =
      deptRows.length > 0
        ? (deptRows as unknown as Department[])
        : [];

    const baseFaqs =
      faqRows.length > 0
        ? (faqRows as unknown as FaqItem[]).map((f) => ({
            ...f,
            question: sanitizePersonalPortfolioText(f.question),
            answer: sanitizePersonalPortfolioText(f.answer),
          }))
        : [];

    return {
      ...emptyBundle,
      settings,
      navigation: resolveAgencyNavigation(
        applyRemoteOverlaysAndDeletes(
          'navigation_items',
          navRows.map((r, i) => normalizeNavRow(normalizeRowFromLiveDb('navigation_items', r), i)),
          remoteDeletedIds,
          remoteExtOverlays,
          normalizeNavRow
        )
      ),
      services: applyRemoteOverlaysAndDeletes(
        'services',
        baseServices,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeServiceRow
      ).sort((a, b) => a.display_order - b.display_order),
      solutions: applyRemoteOverlaysAndDeletes(
        'agency_solutions',
        solutions,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeSolutionRow
      ).sort((a, b) => a.display_order - b.display_order),
      departments: applyRemoteOverlaysAndDeletes(
        'departments',
        baseDepartments,
        remoteDeletedIds,
        remoteExtOverlays
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      projectCategories: applyRemoteOverlaysAndDeletes(
        'project_categories',
        projCatRows.map((c, i) => ({
          id: String(c.id || `cat-${i + 1}`),
          name: String(c.name || 'Category'),
          slug: String(c.slug || `category-${i + 1}`),
          description: c.description ? String(c.description) : null,
          technologies: Array.isArray(c.technologies) ? (c.technologies as string[]) : [],
          display_order: typeof c.display_order === 'number' ? c.display_order : i + 1,
          is_published: c.is_published !== false,
        })),
        remoteDeletedIds,
        remoteExtOverlays
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      projects: applyRemoteOverlaysAndDeletes(
        'projects',
        baseProjects,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeProjectRow
      ).sort((a, b) => a.display_order - b.display_order),
      caseStudies: applyRemoteOverlaysAndDeletes(
        'case_studies',
        caseStudies,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeCaseStudyRow
      ),
      teamMembers: applyRemoteOverlaysAndDeletes(
        'team_members',
        baseTeam,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeTeamMemberRow
      ).sort((a, b) => a.display_order - b.display_order),
      testimonials: applyRemoteOverlaysAndDeletes(
        'testimonials',
        testRows.map((r, i) => normalizeTestimonialRow(normalizeRowFromLiveDb('testimonials', r), i)),
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeTestimonialRow
      ),
      faqs: applyRemoteOverlaysAndDeletes('faqs', baseFaqs, remoteDeletedIds, remoteExtOverlays),
      skillCategories: applyRemoteOverlaysAndDeletes(
        'skill_categories',
        skillCategories,
        remoteDeletedIds,
        remoteExtOverlays
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      skills: applyRemoteOverlaysAndDeletes(
        'skills',
        skills,
        remoteDeletedIds,
        remoteExtOverlays
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      orbitSettings,
      developmentSections: applyRemoteOverlaysAndDeletes(
        'development_sections',
        developmentSections,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeDevelopmentSectionRow
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      demoProjects: applyRemoteOverlaysAndDeletes(
        'demo_projects',
        demoProjects,
        remoteDeletedIds,
        remoteExtOverlays
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      certificates: applyRemoteOverlaysAndDeletes(
        'certificates',
        certificates,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeCertificateRow
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      experienceMilestones: applyRemoteOverlaysAndDeletes(
        'experience_milestones',
        experienceMilestones,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeExperienceMilestoneRow
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      achievements: applyRemoteOverlaysAndDeletes(
        'achievements',
        achievements,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeAchievementRow
      ).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
      videoAnimations: applyRemoteOverlaysAndDeletes(
        'site_video_animations',
        videoAnimations,
        remoteDeletedIds,
        remoteExtOverlays,
        normalizeVideoAnimationRow
      ),
      sectionMedia: resolveMergedWebsiteSectionMedia(
        dbSectionMediaRows,
        kvCollections.get('website_section_media') || [],
        hasAuthoritativeSectionMediaDb,
        remoteDeletedIds,
        remoteExtOverlays
      ),
      mediaAssets: resolveMergedGlobalMediaAssets(
        dbAssetLibraryRows,
        kvCollections.get('asset_library') || [],
        remoteDeletedIds,
        remoteExtOverlays,
        hasAuthoritativeAssetLibraryDb
      ),
      promotionalCampaigns: promo.campaigns,
      promotionalAds: adsList,
      aboutAgencyCms: aboutCms,
      serverClockOffsetMs: promo.serverOffsetMs,
      schemaStatus: {
        connected: connectedFromSettings,
        missingTables: false,
        errorMessage: settingsRes.error?.message,
      },
    };
  } catch (err) {
    return {
      ...emptyBundle,
      services: [],
      projects: [],
      teamMembers: [],
      testimonials: [],
      departments: [],
      schemaStatus: {
        connected: false,
        missingTables: false,
        errorMessage: err instanceof Error ? err.message : 'Failed to fetch CMS bundle',
        fetchFailed: true,
      },
    };
  }
  }, 6000);
}

let lastSubmissionFingerprint = '';
let lastSubmissionTimestamp = 0;

async function dispatchNonBlockingEnquiryNotification(params: {
  clientName: string;
  clientEmail: string;
  clientPhone?: string | null;
  country?: string | null;
  companyName?: string | null;
  serviceOrSubject: string;
  budgetRange?: string | null;
  deadlineOrTimeline?: string | null;
  projectDescription: string;
}): Promise<void> {
  try {
    const res = await fetch('/api/guest/notify-enquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok && (ct.includes('application/json') || ct.includes('+json'))) {
      return;
    }
  } catch {
    // Express /api may not be running in static deployments; fall back to Supabase Edge Function
  }

  try {
    const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const rawAnon = (
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      import.meta.env.VITE_SUPABASE_ANON_KEY ||
      ''
    ).trim();
    if (!rawUrl || !rawAnon) return;
    await fetch(`${rawUrl}/functions/v1/notify-admin-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: rawAnon,
        Authorization: `Bearer ${rawAnon}`,
      },
      body: JSON.stringify({
        eventType: 'contact_enquiry',
        ...params,
      }),
    });
  } catch {
    // Never block or reject the client enquiry on email dispatch issues
  }
}

export async function submitContactEnquiry(input: EnquiryPayloadInput): Promise<{
  success: boolean;
  error?: string;
}> {
  const validation = validateEnquiryInput(input);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0];
    return { success: false, error: firstError || 'Invalid enquiry input.' };
  }

  const fingerprint = `${input.email.trim().toLowerCase()}::${input.message.trim().slice(0, 60)}`;
  const now = Date.now();
  if (fingerprint === lastSubmissionFingerprint && now - lastSubmissionTimestamp < 15000) {
    return {
      success: false,
      error: 'Your enquiry was just submitted. Please wait a moment before sending another.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Database service is not configured.',
    };
  }

  const cleanName = sanitizeText(input.name, 120);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanPhone = input.phone ? sanitizeText(input.phone, 40) : null;
  const cleanCountry = input.country ? sanitizeText(input.country, 100) : null;
  const cleanCompany = input.company ? sanitizeText(input.company, 120) : null;
  const cleanSubject = input.subject ? sanitizeText(input.subject, 200) : null;
  const cleanService = input.service_interest ? sanitizeText(input.service_interest, 120) : null;
  const cleanType = input.project_type ? sanitizeText(input.project_type, 120) : null;
  const cleanBudget = input.budget_range ? sanitizeText(input.budget_range, 100) : null;
  const cleanTimeline = input.project_timeline ? sanitizeText(input.project_timeline, 100) : null;
  const cleanMessage = sanitizeText(input.message, 4000);
  const messageWithCountry =
    cleanCountry && !cleanMessage.toLowerCase().includes('country:')
      ? `${cleanMessage}\n\nCountry: ${cleanCountry}`
      : cleanMessage;

  let authenticatedClientUid: string | null = null;
  try {
    const { data: userData } = await supabase.auth.getUser();
    authenticatedClientUid = userData?.user?.id || null;
  } catch {
    authenticatedClientUid = null;
  }

  const notifyPayload = {
    clientName: cleanName,
    clientEmail: cleanEmail,
    clientPhone: cleanPhone,
    country: cleanCountry,
    companyName: cleanCompany,
    serviceOrSubject: cleanSubject || cleanService || 'Agency Project Inquiry',
    budgetRange: cleanBudget,
    deadlineOrTimeline: cleanTimeline,
    projectDescription: messageWithCountry,
  };

  const status = await checkSchemaStatus();

  if (status.hasUpgradedSchema) {
    const basePayload: Record<string, unknown> = {
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      company: cleanCompany,
      subject: cleanSubject || cleanService || 'Agency Project Inquiry',
      service_interest: cleanService,
      project_type: cleanType,
      budget_range: cleanBudget,
      project_timeline: cleanTimeline,
      message: messageWithCountry,
      attachment_url: input.attachment_url || null,
      attachment_name: input.attachment_name ? sanitizeText(input.attachment_name, 200) : null,
      privacy_consent: input.privacy_consent !== false,
      status: 'new',
    };

    const insertRes = await supabase
      .from('contact_enquiries')
      .insert(
        authenticatedClientUid
          ? { ...basePayload, client_user_id: authenticatedClientUid }
          : basePayload
      );

    if (
      insertRes.error &&
      authenticatedClientUid &&
      insertRes.error.message.toLowerCase().includes('client_user_id')
    ) {
      const retryRes = await supabase.from('contact_enquiries').insert(basePayload);
      if (!retryRes.error) {
        lastSubmissionFingerprint = fingerprint;
        lastSubmissionTimestamp = now;
        void dispatchNonBlockingEnquiryNotification(notifyPayload);
        return { success: true };
      }
    } else if (!insertRes.error) {
      lastSubmissionFingerprint = fingerprint;
      lastSubmissionTimestamp = now;
      void dispatchNonBlockingEnquiryNotification(notifyPayload);
      return { success: true };
    }
  }

  const metadataLines = [
    cleanCountry ? `Country: ${cleanCountry}` : '',
    cleanCompany ? `Company: ${cleanCompany}` : '',
    cleanService ? `Service Required: ${cleanService}` : '',
    cleanType ? `Project Type: ${cleanType}` : '',
    cleanBudget ? `Budget Range: ${cleanBudget}` : '',
    cleanTimeline ? `Timeline: ${cleanTimeline}` : '',
    input.attachment_url ? `Attachment: ${input.attachment_name || input.attachment_url}` : '',
  ].filter(Boolean);

  const enrichedMessage =
    metadataLines.length > 0
      ? `${cleanMessage}\n\n---\n${metadataLines.join('\n')}`
      : cleanMessage;

  const { error: legacyErr } = await supabase.from('contact_enquiries').insert({
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    subject: cleanSubject || cleanService || 'NITROX Technology Inquiry',
    message: enrichedMessage,
  });

  if (legacyErr) {
    return { success: false, error: legacyErr.message };
  }

  lastSubmissionFingerprint = fingerprint;
  lastSubmissionTimestamp = now;
  void dispatchNonBlockingEnquiryNotification(notifyPayload);
  return { success: true };
}

export async function uploadEnquiryAttachment(file: File): Promise<{
  path?: string;
  error?: string;
}> {
  const res = await uploadGuestReferenceAttachment(file);
  if (!res.ok) {
    return { error: res.error || 'Private attachment upload failed.' };
  }
  return { path: res.attachment.storagePath };
}

/* ============================================================================
   AGENCY ORDER & BOOKING ENGINE + CLIENT PORTAL CRUD
   ============================================================================ */

const LOCAL_ORDERS_KEY = 'nitrox_agency_orders_v1';
const LOCAL_BOOKINGS_KEY = 'nitrox_agency_bookings_v1';
const LOCAL_MESSAGES_KEY = 'nitrox_agency_order_messages_v1';
const LOCAL_DELIVERABLES_KEY = 'nitrox_agency_order_deliverables_v1';
const LOCAL_ROBOT_CONFIG_KEY = 'nitrox_robot_support_config_v1';

function readLocalStore<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocalStore<T>(key: string, items: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export interface CreateServiceOrderInput {
  client_user_id?: string | null;
  client_name: string;
  client_email: string;
  client_phone?: string;
  client_company?: string;
  company_name?: string;
  service_id?: string | null;
  service_name: string;
  demo_project_id?: string | null;
  demo_project_name?: string | null;
  demo_project_slug?: string | null;
  similar_project_name?: string | null;
  similar_project_slug?: string | null;
  preferred_specialist_id?: string | null;
  preferred_specialist_name?: string | null;
  preferred_department?: string | null;
  project_title: string;
  project_details: string;
  reference_files?: OrderReferenceFile[];
  budget_range?: string;
  deadline_target?: string;
  deadline_label?: string;
  request_quotation?: boolean;
  quotation_requested?: boolean;
  campaign_id?: string | null;
}

export async function submitServiceOrder(input: CreateServiceOrderInput): Promise<{
  success: boolean;
  order_code?: string;
  order?: ServiceOrder;
  error?: string;
}> {
  const cleanName = sanitizeText(input.client_name || '', 120);
  const cleanEmail = (input.client_email || '').trim().toLowerCase();
  const cleanTitle = sanitizeText(input.project_title || '', 180);
  const cleanDetails = sanitizeText(input.project_details || '', 4000);

  if (!cleanName || !cleanEmail.includes('@') || !cleanTitle || !cleanDetails) {
    return {
      success: false,
      error: 'Please fill in your name, valid email, project title, and project details.',
    };
  }

  const orderCode = generateOrderCode();
  const nowIso = new Date().toISOString();

  const newOrder: ServiceOrder = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ord-${Date.now()}`,
    order_code: orderCode,
    client_user_id: input.client_user_id || null,
    client_name: cleanName,
    client_email: cleanEmail,
    client_phone: input.client_phone ? sanitizeText(input.client_phone, 40) : null,
    client_company: input.client_company ? sanitizeText(input.client_company, 120) : null,
    service_id: input.service_id || null,
    service_name: sanitizeText(input.service_name || 'Custom Agency Project', 140),
    demo_project_id: input.demo_project_id || null,
    demo_project_name: input.demo_project_name || null,
    similar_project_name: input.similar_project_name || null,
    preferred_specialist_id: input.preferred_specialist_id || null,
    preferred_specialist_name: input.preferred_specialist_name || 'Agency Auto-Assign',
    preferred_department: input.preferred_department || 'Multi-Department',
    project_title: cleanTitle,
    project_details: cleanDetails,
    reference_files: input.reference_files || [],
    budget_range: input.budget_range || null,
    deadline_target: input.deadline_target || input.deadline_label || null,
    request_quotation: input.request_quotation !== false,
    status: 'submitted',
    progress_percent: 15,
    quotation_amount: null,
    quotation_currency: 'USD',
    quotation_notes: null,
    quotation_status: 'pending',
    created_at: nowIso,
    updated_at: nowIso,
  };

  const localOrders = readLocalStore<ServiceOrder>(LOCAL_ORDERS_KEY);

  if (isSupabaseConfigured && supabase) {
    const authenticatedOrder: ServiceOrder = {
      ...newOrder,
      client_user_id: input.client_user_id || null,
    };

    // Server-side verification of promotional campaign ID (NEVER trust client discount numbers)
    let verifiedCampaignId: string | null = null;
    let verifiedCampaignNote = '';
    if (input.campaign_id && input.campaign_id.trim()) {
      const check = await verifyServerCampaignDiscount({
        campaignId: input.campaign_id.trim(),
        baseAmount: 100,
        serviceId: input.service_id || null,
        serviceName: input.service_name,
        projectId: input.demo_project_id || null,
        projectSlug: input.similar_project_slug || input.demo_project_slug || null,
        projectTitle: input.similar_project_name || input.demo_project_name || null,
      });
      if (check.valid && check.campaignId) {
        verifiedCampaignId = check.campaignId;
        verifiedCampaignNote = `\n\nVerified Promotional Offer: ${check.campaignTitle || check.campaignId} (${check.savingsLabel})`;
      }
    }

    const finalProjectDetails = verifiedCampaignNote
      ? `${authenticatedOrder.project_details}${verifiedCampaignNote}`
      : authenticatedOrder.project_details;

    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('service_orders')) {
      const baseInsertPayload: Record<string, unknown> = {
        order_code: authenticatedOrder.order_code,
        client_user_id: authenticatedOrder.client_user_id,
        client_name: authenticatedOrder.client_name,
        client_email: authenticatedOrder.client_email,
        client_phone: authenticatedOrder.client_phone,
        client_company: authenticatedOrder.client_company,
        service_id: authenticatedOrder.service_id,
        service_name: authenticatedOrder.service_name,
        demo_project_id: authenticatedOrder.demo_project_id,
        demo_project_name: authenticatedOrder.demo_project_name,
        similar_project_name: authenticatedOrder.similar_project_name,
        preferred_specialist_id: authenticatedOrder.preferred_specialist_id,
        preferred_specialist_name: authenticatedOrder.preferred_specialist_name,
        preferred_department: authenticatedOrder.preferred_department,
        project_title: authenticatedOrder.project_title,
        project_details: finalProjectDetails,
        reference_files: authenticatedOrder.reference_files,
        budget_range: authenticatedOrder.budget_range,
        deadline_target: authenticatedOrder.deadline_target,
        request_quotation: authenticatedOrder.request_quotation,
        status: authenticatedOrder.status,
        progress_percent: authenticatedOrder.progress_percent,
        quotation_status: authenticatedOrder.quotation_status,
      };

      const insertPayload =
        verifiedCampaignId && isUuidString(verifiedCampaignId)
          ? { ...baseInsertPayload, campaign_id: verifiedCampaignId }
          : baseInsertPayload;

      let insertRes = await supabase
        .from('service_orders')
        .insert(insertPayload)
        .select('*')
        .maybeSingle();

      // If remote service_orders hasn't run Migration 023 yet, retry cleanly without campaign_id column
      if (
        insertRes.error &&
        'campaign_id' in insertPayload &&
        insertRes.error.message.toLowerCase().includes('campaign_id')
      ) {
        insertRes = await supabase
          .from('service_orders')
          .insert(baseInsertPayload)
          .select('*')
          .maybeSingle();
      }

      const { data, error } = insertRes;

      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.message.toLowerCase().includes('could not find the table')
        ) {
          markTableMissingInLiveDb('service_orders');
        } else {
          return { success: false, error: error.message };
        }
      } else if (data) {
        const savedOrder = data as ServiceOrder;
        const updatedLocal = [
          savedOrder,
          ...localOrders.filter((o) => o.order_code !== savedOrder.order_code),
        ];
        writeLocalStore(LOCAL_ORDERS_KEY, updatedLocal);
        return { success: true, order_code: savedOrder.order_code, order: savedOrder };
      }
    }

    // If 009 table is not migrated yet on remote DB, record in contact_enquiries and fail honestly if that fails
    const enquiryFallback = await submitContactEnquiry({
      name: authenticatedOrder.client_name,
      email: authenticatedOrder.client_email,
      phone: authenticatedOrder.client_phone || undefined,
      company: authenticatedOrder.client_company || undefined,
      subject: `[ORDER ${authenticatedOrder.order_code}] ${authenticatedOrder.project_title}`,
      service_interest: authenticatedOrder.service_name,
      project_type: `Specialist: ${authenticatedOrder.preferred_specialist_name} (${authenticatedOrder.preferred_department})`,
      budget_range: authenticatedOrder.budget_range || undefined,
      project_timeline: authenticatedOrder.deadline_target || undefined,
      message: `${authenticatedOrder.project_details}\n\nReference Demo/Project: ${
        authenticatedOrder.demo_project_name || authenticatedOrder.similar_project_name || 'N/A'
      }\nQuotation Requested: ${authenticatedOrder.request_quotation ? 'Yes' : 'No'}`,
      privacy_consent: true,
    });
    if (!enquiryFallback.success) {
      return {
        success: false,
        error: enquiryFallback.error || 'Could not save service order to Supabase.',
      };
    }
    writeLocalStore(LOCAL_ORDERS_KEY, [authenticatedOrder, ...localOrders]);
    return {
      success: true,
      order_code: authenticatedOrder.order_code,
      order: authenticatedOrder,
    };
  }

  writeLocalStore(LOCAL_ORDERS_KEY, [newOrder, ...localOrders]);
  return { success: true, order_code: newOrder.order_code, order: newOrder };
}

function resolveUserIdAndEmailArgs(
  arg1?: string | null,
  arg2?: string | null
): { cleanUserId: string; cleanEmail: string } {
  const a1 = (arg1 || '').trim();
  const a2 = (arg2 || '').trim();
  let cleanUserId = '';
  let cleanEmail = '';

  if (a1.includes('@')) {
    cleanEmail = a1.toLowerCase();
  } else if (a1 && a1 !== 'session-client') {
    cleanUserId = a1;
  }

  if (a2.includes('@')) {
    cleanEmail = a2.toLowerCase();
  } else if (a2 && a2 !== 'session-client' && !cleanUserId) {
    cleanUserId = a2;
  }

  return { cleanUserId, cleanEmail };
}

export async function fetchClientOrders(
  userIdOrEmail?: string | null,
  emailOrUserId?: string | null
): Promise<ServiceOrder[]> {
  const { cleanUserId, cleanEmail } = resolveUserIdAndEmailArgs(
    userIdOrEmail,
    emailOrUserId
  );

  const localOrders = readLocalStore<ServiceOrder>(LOCAL_ORDERS_KEY).filter(
    (o) =>
      (cleanUserId && o.client_user_id === cleanUserId) ||
      (cleanEmail && o.client_email?.toLowerCase() === cleanEmail)
  );

  if (!isSupabaseConfigured || !supabase || (!cleanUserId && !cleanEmail)) {
    return localOrders;
  }

  await checkSchemaStatus();
  if (!isTableAvailableInLiveDb('service_orders')) {
    return localOrders;
  }

  const safeFilterEmail = sanitizeEmailForPostgrestFilter(cleanEmail);
  let query = supabase
    .from('service_orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (cleanUserId && safeFilterEmail && isUuidOrderId(cleanUserId)) {
    const escapedEmail = escapePostgrestLikePattern(safeFilterEmail);
    query = query.or(
      `client_user_id.eq.${cleanUserId},client_email.ilike.${escapedEmail}`
    );
  } else if (cleanUserId && isUuidOrderId(cleanUserId)) {
    query = query.eq('client_user_id', cleanUserId);
  } else if (safeFilterEmail) {
    query = query.ilike('client_email', escapePostgrestLikePattern(safeFilterEmail));
  } else {
    return localOrders;
  }

  const { data, error } = await query;

  if (error || !data) {
    if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
      markTableMissingInLiveDb('service_orders');
    }
    return localOrders;
  }

  const dbOrders = (data as ServiceOrder[]).filter(
    (o) =>
      (cleanUserId && o.client_user_id === cleanUserId) ||
      (cleanEmail && o.client_email?.toLowerCase() === cleanEmail)
  );
  const byCode = new Map<string, ServiceOrder>();
  for (const o of localOrders) byCode.set(o.order_code, o);
  for (const o of dbOrders) byCode.set(o.order_code, o);

  return Array.from(byCode.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function lookupClientOrderByCode(
  orderCode: string,
  clientEmail?: string | null
): Promise<ServiceOrder | null> {
  const cleanCode = sanitizeText(orderCode || '', 40).toUpperCase();
  const cleanEmail = (clientEmail || '').trim().toLowerCase();
  if (!cleanCode) return null;

  const localMatch = readLocalStore<ServiceOrder>(LOCAL_ORDERS_KEY).find(
    (o) => o.order_code.toUpperCase() === cleanCode
  );

  if (!isSupabaseConfigured || !supabase) {
    return localMatch || null;
  }

  try {
    if (cleanEmail) {
      const { data: rpcRow, error: rpcErr } = await supabase.rpc(
        'lookup_service_order_by_code',
        {
          p_order_code: cleanCode,
          p_client_email: cleanEmail,
        }
      );
      if (!rpcErr && rpcRow) {
        const rowObj = Array.isArray(rpcRow) ? rpcRow[0] : rpcRow;
        if (rowObj && rowObj.order_code) {
          return rowObj as ServiceOrder;
        }
      }
    }

    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('service_orders')) {
      const safeOrderCode = sanitizeOrderCodeForQuery(cleanCode);
      if (!safeOrderCode) {
        return localMatch || null;
      }
      const safeFilterEmail = sanitizeEmailForPostgrestFilter(cleanEmail);
      let query = supabase
        .from('service_orders')
        .select('*')
        .ilike('order_code', escapePostgrestLikePattern(safeOrderCode));
      if (safeFilterEmail) {
        query = query.ilike('client_email', escapePostgrestLikePattern(safeFilterEmail));
      }
      const { data, error } = await query.maybeSingle();
      if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
        markTableMissingInLiveDb('service_orders');
      } else if (!error && data) {
        return data as ServiceOrder;
      }
    }
  } catch {
    // Fall back to local match
  }

  return localMatch || null;
}

export async function fetchAllServiceOrdersAdmin(): Promise<ServiceOrder[]> {
  const localOrders = readLocalStore<ServiceOrder>(LOCAL_ORDERS_KEY);
  if (!isSupabaseConfigured || !supabase) return localOrders;

  return dedupeQuery('admin:service_orders', async () => {
    const client = supabase;
    if (!client) return localOrders;
    await checkSchemaStatus();
    if (!isTableAvailableInLiveDb('service_orders')) return localOrders;

    const { data, error } = await client
      .from('service_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) {
      if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
        markTableMissingInLiveDb('service_orders');
      }
      return localOrders;
    }

    const byCode = new Map<string, ServiceOrder>();
    for (const o of localOrders) byCode.set(o.order_code, o);
    for (const o of data as ServiceOrder[]) byCode.set(o.order_code, o);

    return Array.from(byCode.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, 8000);
}

export interface CreateSpecialistBookingInput {
  client_user_id?: string | null;
  client_name: string;
  client_email: string;
  client_phone?: string;
  company_name?: string;
  specialist_id: string;
  specialist_name: string;
  specialist_department?: string;
  department?: string;
  specialist_email?: string;
  consultation_type: string;
  preferred_date: string;
  preferred_time: string;
  timezone?: string;
  meeting_details?: string;
  project_summary?: string;
  budget_range?: string;
}

export async function submitSpecialistBooking(
  input: CreateSpecialistBookingInput
): Promise<{
  success: boolean;
  booking_code?: string;
  booking?: SpecialistBooking;
  error?: string;
}> {
  const cleanName = sanitizeText(input.client_name || '', 120);
  const cleanEmail = (input.client_email || '').trim().toLowerCase();
  const cleanType = sanitizeText(input.consultation_type || '', 140);
  const cleanDate = sanitizeText(input.preferred_date || '', 40);
  const cleanTime = sanitizeText(input.preferred_time || '', 40);
  const cleanDetails = sanitizeText(
    input.meeting_details || input.project_summary || '',
    3000
  );
  const cleanDepartment = sanitizeText(
    input.specialist_department || input.department || 'Creative & Design',
    120
  );

  if (!cleanName || !cleanEmail.includes('@') || !cleanType || !cleanDate || !cleanTime || !cleanDetails) {
    return {
      success: false,
      error: 'Please complete your name, valid email, consultation type, date, time, and meeting details.',
    };
  }

  const cleanSpecialistName = sanitizeText(input.specialist_name, 120);
  const localBookings = readLocalStore<SpecialistBooking>(LOCAL_BOOKINGS_KEY);

  // Double-booking prevention check (local store)
  const hasLocalConflict = localBookings.some(
    (b) =>
      (b.specialist_id === input.specialist_id ||
        b.specialist_name.toLowerCase() === cleanSpecialistName.toLowerCase()) &&
      b.preferred_date === cleanDate &&
      b.preferred_time === cleanTime &&
      b.status !== 'Cancelled'
  );
  if (hasLocalConflict) {
    return {
      success: false,
      error: `${cleanSpecialistName} is already booked on ${cleanDate} at ${cleanTime}. Please choose another available date or time slot.`,
    };
  }

  // Double-booking prevention check (Supabase specialist_bookings table)
  if (isSupabaseConfigured && supabase) {
    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('specialist_bookings')) {
      const { data: existingSlot, error: slotErr } = await supabase
        .from('specialist_bookings')
        .select('id, status')
        .eq('specialist_id', input.specialist_id)
        .eq('preferred_date', cleanDate)
        .eq('preferred_time', cleanTime)
        .not('status', 'in', '("Cancelled","Rejected")')
        .limit(1);

      if (slotErr && (slotErr.code === 'PGRST205' || slotErr.message.toLowerCase().includes('could not find the table'))) {
        markTableMissingInLiveDb('specialist_bookings');
      } else if (existingSlot && existingSlot.length > 0) {
        return {
          success: false,
          error: `${cleanSpecialistName} is already booked on ${cleanDate} at ${cleanTime}. Please choose another available date or time slot.`,
        };
      }
    }
  }

  const bookingCode = generateBookingCode();
  const nowIso = new Date().toISOString();

  const newBooking: SpecialistBooking = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `bk-${Date.now()}`,
    booking_code: bookingCode,
    client_user_id: input.client_user_id || null,
    client_name: cleanName,
    client_email: cleanEmail,
    client_phone: input.client_phone ? sanitizeText(input.client_phone, 40) : null,
    company_name: input.company_name ? sanitizeText(input.company_name, 120) : null,
    specialist_id: input.specialist_id,
    specialist_name: cleanSpecialistName,
    specialist_department: cleanDepartment,
    department: cleanDepartment,
    specialist_email: (input.specialist_email || 'jmmadhusudhuoncz@gmail.com').trim(),
    consultation_type: cleanType,
    preferred_date: cleanDate,
    preferred_time: cleanTime,
    timezone: input.timezone || 'UTC+6 (Bangladesh Standard Time)',
    meeting_details: cleanDetails,
    project_summary: cleanDetails,
    budget_range: input.budget_range ? sanitizeText(input.budget_range, 120) : null,
    status: 'Pending',
    admin_notes: null,
    meeting_link: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (isSupabaseConfigured && supabase) {
    const authenticatedBooking: SpecialistBooking = {
      ...newBooking,
      client_user_id: input.client_user_id || null,
    };

    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('specialist_bookings')) {
      const { data, error } = await supabase
        .from('specialist_bookings')
        .insert({
          booking_code: authenticatedBooking.booking_code,
          client_user_id: authenticatedBooking.client_user_id,
          client_name: authenticatedBooking.client_name,
          client_email: authenticatedBooking.client_email,
          client_phone: authenticatedBooking.client_phone,
          company_name: authenticatedBooking.company_name,
          specialist_id: authenticatedBooking.specialist_id,
          specialist_name: authenticatedBooking.specialist_name,
          specialist_department: authenticatedBooking.specialist_department,
          specialist_email: authenticatedBooking.specialist_email,
          consultation_type: authenticatedBooking.consultation_type,
          preferred_date: authenticatedBooking.preferred_date,
          preferred_time: authenticatedBooking.preferred_time,
          timezone: authenticatedBooking.timezone,
          meeting_details: authenticatedBooking.meeting_details,
          status: authenticatedBooking.status,
        })
        .select('*')
        .maybeSingle();

      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.message.toLowerCase().includes('could not find the table')
        ) {
          markTableMissingInLiveDb('specialist_bookings');
        } else {
          return { success: false, error: error.message };
        }
      } else if (data) {
        const saved = data as SpecialistBooking;
        writeLocalStore(LOCAL_BOOKINGS_KEY, [
          saved,
          ...localBookings.filter((b) => b.booking_code !== saved.booking_code),
        ]);
        return { success: true, booking_code: saved.booking_code, booking: saved };
      }
    }

    const fallbackBooking = await submitContactEnquiry({
      name: authenticatedBooking.client_name,
      email: authenticatedBooking.client_email,
      phone: authenticatedBooking.client_phone || undefined,
      company: authenticatedBooking.company_name || undefined,
      subject: `[SPECIALIST BOOKING ${authenticatedBooking.booking_code}] ${authenticatedBooking.specialist_name} — ${authenticatedBooking.consultation_type}`,
      service_interest: `Specialist Booking: ${authenticatedBooking.specialist_name} (${authenticatedBooking.specialist_department})`,
      project_type: authenticatedBooking.consultation_type,
      project_timeline: `${authenticatedBooking.preferred_date} at ${authenticatedBooking.preferred_time} (${authenticatedBooking.timezone})`,
      message: `${authenticatedBooking.meeting_details}\n\nAssigned Specialist Email: ${authenticatedBooking.specialist_email}`,
      privacy_consent: true,
    });
    if (!fallbackBooking.success) {
      return {
        success: false,
        error: fallbackBooking.error || 'Could not confirm specialist booking in Supabase.',
      };
    }
    writeLocalStore(LOCAL_BOOKINGS_KEY, [authenticatedBooking, ...localBookings]);
    return {
      success: true,
      booking_code: authenticatedBooking.booking_code,
      booking: authenticatedBooking,
    };
  }

  writeLocalStore(LOCAL_BOOKINGS_KEY, [newBooking, ...localBookings]);
  return { success: true, booking_code: newBooking.booking_code, booking: newBooking };
}

export async function fetchClientBookings(
  userIdOrEmail?: string | null,
  emailOrUserId?: string | null
): Promise<SpecialistBooking[]> {
  const { cleanUserId, cleanEmail } = resolveUserIdAndEmailArgs(
    userIdOrEmail,
    emailOrUserId
  );
  const localBookings = readLocalStore<SpecialistBooking>(LOCAL_BOOKINGS_KEY).filter(
    (b) =>
      (cleanUserId && b.client_user_id === cleanUserId) ||
      (cleanEmail && b.client_email?.toLowerCase() === cleanEmail)
  );

  if (!isSupabaseConfigured || !supabase || (!cleanUserId && !cleanEmail)) {
    return localBookings;
  }

  await checkSchemaStatus();
  if (!isTableAvailableInLiveDb('specialist_bookings')) {
    return localBookings;
  }

  const safeFilterEmail = sanitizeEmailForPostgrestFilter(cleanEmail);
  let query = supabase
    .from('specialist_bookings')
    .select('*')
    .order('created_at', { ascending: false });

  if (cleanUserId && safeFilterEmail && isUuidOrderId(cleanUserId)) {
    const escapedEmail = escapePostgrestLikePattern(safeFilterEmail);
    query = query.or(
      `client_user_id.eq.${cleanUserId},client_email.ilike.${escapedEmail}`
    );
  } else if (cleanUserId && isUuidOrderId(cleanUserId)) {
    query = query.eq('client_user_id', cleanUserId);
  } else if (safeFilterEmail) {
    query = query.ilike('client_email', escapePostgrestLikePattern(safeFilterEmail));
  } else {
    return localBookings;
  }

  const { data, error } = await query;

  if (error || !data) {
    if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
      markTableMissingInLiveDb('specialist_bookings');
    }
    return localBookings;
  }

  const dbBookings = (data as SpecialistBooking[]).filter(
    (b) =>
      (cleanUserId && b.client_user_id === cleanUserId) ||
      (cleanEmail && b.client_email?.toLowerCase() === cleanEmail)
  );

  const byCode = new Map<string, SpecialistBooking>();
  for (const b of localBookings) byCode.set(b.booking_code, b);
  for (const b of dbBookings) byCode.set(b.booking_code, b);

  return Array.from(byCode.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function fetchAllSpecialistBookingsAdmin(): Promise<SpecialistBooking[]> {
  const localBookings = readLocalStore<SpecialistBooking>(LOCAL_BOOKINGS_KEY);
  if (!isSupabaseConfigured || !supabase) return localBookings;

  return dedupeQuery('admin:specialist_bookings', async () => {
    const client = supabase;
    if (!client) return localBookings;
    await checkSchemaStatus();
    if (!isTableAvailableInLiveDb('specialist_bookings')) return localBookings;

    const { data, error } = await client
      .from('specialist_bookings')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) {
      if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
        markTableMissingInLiveDb('specialist_bookings');
      }
      return localBookings;
    }

    const byCode = new Map<string, SpecialistBooking>();
    for (const b of localBookings) byCode.set(b.booking_code, b);
    for (const b of data as SpecialistBooking[]) byCode.set(b.booking_code, b);

    return Array.from(byCode.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, 8000);
}

export async function updateSpecialistBookingPatch(
  bookingId: string,
  patch: {
    status?: SpecialistBookingStatus;
    admin_notes?: string | null;
    meeting_link?: string | null;
  }
): Promise<{ ok: boolean; success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const localBookings = readLocalStore<SpecialistBooking>(LOCAL_BOOKINGS_KEY);
  const updatedLocal = localBookings.map((b) =>
    b.id === bookingId ? { ...b, ...patch, updated_at: nowIso } : b
  );
  writeLocalStore(LOCAL_BOOKINGS_KEY, updatedLocal);

  if (isSupabaseConfigured && supabase && isUuidOrderId(bookingId)) {
    const { error } = await supabase
      .from('specialist_bookings')
      .update({ ...patch, updated_at: nowIso })
      .eq('id', bookingId);
    if (error && !error.message.includes('specialist_bookings')) {
      return { ok: false, success: false, error: error.message };
    }
  }
  invalidateQueryCache('admin:specialist_bookings');
  await logStudioActivity('update', 'specialist_bookings', bookingId);
  return { ok: true, success: true };
}

export function loadLocalRobotSupportConfig(): RobotSupportConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_ROBOT_CONFIG_KEY);
    return raw ? (JSON.parse(raw) as RobotSupportConfig) : null;
  } catch {
    return null;
  }
}

export async function saveRobotSupportConfig(
  config: RobotSupportConfig
): Promise<{ ok: boolean; success: boolean; error?: string }> {
  const saveRes = await saveAdaptiveSiteSettings({ robot_support_config: config });
  if (!saveRes.success) {
    return { ok: false, success: false, error: saveRes.error || 'Failed to save assistant configuration.' };
  }
  await logStudioActivity('update', 'robot_support_config', 'assistant');
  return { ok: true, success: true };
}

function isUuidOrderId(orderId: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    (orderId || '').trim()
  );
}

const DEMO_ORDER_BASELINE_MESSAGES: OrderMessage[] = [
  {
    id: 'demo-msg-1',
    order_id: 'demo-order-nx-2025',
    sender_user_id: null,
    sender_name: 'Jibon — Creative / 3D / Game / UI/UX Lead',
    sender_role: 'admin',
    message:
      'Welcome to the NITROX Technology Client Portal! We have uploaded Milestone 1 & 2 deliverables (3D Scene Package ZIP, React Source Code repository link, and Figma UI/UX Design Spec) below and issued your commercial quotation for review.',
    created_at: new Date(Date.now() - 3600 * 1000 * 12).toISOString(),
  },
];

const DEMO_ORDER_BASELINE_DELIVERABLES: OrderDeliverable[] = [
  {
    id: 'demo-del-1',
    order_id: 'demo-order-nx-2025',
    title: 'NITROX 3D Product Configurator Release Bundle (.zip)',
    file_type: 'zip',
    file_url: 'https://github.com/jmmadhusudhuoncz/NITROX/archive/refs/heads/main.zip',
    file_size_label: '24.8 MB',
    version_label: 'v1.2-rc1',
    uploaded_by_name: 'Jibon (Creative & 3D Lead)',
    created_at: new Date(Date.now() - 3600 * 1000 * 6).toISOString(),
  },
  {
    id: 'demo-del-2',
    order_id: 'demo-order-nx-2025',
    title: 'Full-Stack React + Supabase Source Code Repository',
    file_type: 'source_code',
    file_url: 'https://github.com/jmmadhusudhuoncz/NITROX',
    file_size_label: 'Git Repo',
    version_label: 'v1.2',
    uploaded_by_name: 'Madhu (Programming & SEO Lead)',
    created_at: new Date(Date.now() - 3600 * 1000 * 10).toISOString(),
  },
  {
    id: 'demo-del-3',
    order_id: 'demo-order-nx-2025',
    title: 'UI/UX Glassmorphic Design Tokens & Component Spec',
    file_type: 'design_file',
    file_url: 'https://github.com/jmmadhusudhuoncz/NITROX',
    file_size_label: '8.4 MB',
    version_label: 'v1.0',
    uploaded_by_name: 'Rocky (Marketing & Graphics Lead)',
    created_at: new Date(Date.now() - 3600 * 1000 * 18).toISOString(),
  },
];

export async function updateServiceOrderPatch(
  orderId: string,
  patch: Partial<ServiceOrder>
): Promise<{ ok: boolean; success: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const statusFields: ReturnType<typeof normalizeOrderStatusPair> | null =
    patch.status !== undefined || patch.order_status !== undefined
      ? normalizeOrderStatusPair({
          status: patch.status,
          order_status: patch.order_status,
        })
      : null;

  const normalizedPatch: Partial<ServiceOrder> = {
    ...patch,
    ...(statusFields
      ? {
          status: statusFields.status as ServiceOrder['status'],
          order_status: statusFields.order_status,
        }
      : {}),
  };

  const localOrders = readLocalStore<ServiceOrder>(LOCAL_ORDERS_KEY);
  const updatedLocal = localOrders.map((o) =>
    o.id === orderId ? { ...o, ...normalizedPatch, updated_at: nowIso } : o
  );
  writeLocalStore(LOCAL_ORDERS_KEY, updatedLocal);

  if (isSupabaseConfigured && supabase && isUuidOrderId(orderId)) {
    const dbPayload: Record<string, unknown> = {
      ...normalizedPatch,
      updated_at: nowIso,
    };

    let { error } = await supabase
      .from('service_orders')
      .update(dbPayload)
      .eq('id', orderId);

    // If live table lacks optional columns like `order_status` or `internal_notes`, retry with core DB columns
    if (
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        error.message.includes('column'))
    ) {
      const corePayload: Record<string, unknown> = {
        updated_at: nowIso,
      };
      if (normalizedPatch.status !== undefined) corePayload.status = normalizedPatch.status;
      if (normalizedPatch.progress_percent !== undefined)
        corePayload.progress_percent = normalizedPatch.progress_percent;
      if (normalizedPatch.quotation_amount !== undefined)
        corePayload.quotation_amount = normalizedPatch.quotation_amount;
      if (normalizedPatch.quotation_currency !== undefined)
        corePayload.quotation_currency = normalizedPatch.quotation_currency;
      if (normalizedPatch.quotation_notes !== undefined)
        corePayload.quotation_notes = normalizedPatch.quotation_notes;
      if (normalizedPatch.quotation_status !== undefined)
        corePayload.quotation_status = normalizedPatch.quotation_status;
      if (normalizedPatch.preferred_specialist_name !== undefined)
        corePayload.preferred_specialist_name = normalizedPatch.preferred_specialist_name;
      if (normalizedPatch.preferred_department !== undefined)
        corePayload.preferred_department = normalizedPatch.preferred_department;

      const retryRes = await supabase
        .from('service_orders')
        .update(corePayload)
        .eq('id', orderId);
      error = retryRes.error;
    }

    if (error && !error.message.includes('service_orders')) {
      return { ok: false, success: false, error: error.message };
    }

    // Opportunistically synchronize quotation record in `public.quotations` if table exists
    if (
      isTableAvailableInLiveDb('quotations') &&
      (normalizedPatch.quotation_amount !== undefined ||
        normalizedPatch.quotation_status !== undefined)
    ) {
      try {
        await supabase.from('quotations').upsert(
          {
            order_id: orderId,
            amount: normalizedPatch.quotation_amount ?? 0,
            currency: normalizedPatch.quotation_currency || 'USD',
            notes: normalizedPatch.quotation_notes || null,
            status: normalizedPatch.quotation_status || 'sent',
            updated_at: nowIso,
          },
          { onConflict: 'order_id' }
        );
      } catch {
        // Non-blocking if public.quotations is not present
      }
    }
  }
  invalidateQueryCache('admin:service_orders');
  await logStudioActivity('update', 'service_orders', orderId);
  return { ok: true, success: true };
}

export async function submitClientReview(input: {
  author_name: string;
  author_role?: string;
  company_name?: string;
  quote: string;
  rating?: number;
  order_code?: string;
}): Promise<{ ok: boolean; success: boolean; error?: string }> {
  const cleanAuthor = sanitizeText(input.author_name || '', 100);
  const cleanQuote = sanitizeText(input.quote || '', 1200);
  const cleanRole = sanitizeText(input.author_role || 'Verified Client', 100);
  const cleanCompany = sanitizeText(input.company_name || '', 120);
  const cleanOrderCode = sanitizeText(input.order_code || '', 40).toUpperCase();
  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));

  if (cleanAuthor.length < 2) {
    return { ok: false, success: false, error: 'Please enter your name (at least 2 characters).' };
  }
  if (cleanQuote.length < 10) {
    return {
      ok: false,
      success: false,
      error: 'Please enter a review message of at least 10 characters.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, success: true };
  }

  const verifiedCompanyLabel = cleanOrderCode
    ? [cleanCompany, `Ref: ${cleanOrderCode}`].filter(Boolean).join(' · ')
    : cleanCompany;

  const { error } = await supabase.from('testimonials').insert({
    author_name: cleanAuthor,
    author_role: cleanRole,
    company_name: verifiedCompanyLabel || null,
    quote: cleanQuote,
    rating: cleanRating,
    is_featured: false,
    is_published: false, // Pending admin moderation before public display
    display_order: 99,
  });

  if (error) {
    const errText = (error.message || '').toLowerCase();
    if (error.code === '42703' || error.code === 'PGRST204' || errText.includes('column')) {
      const legacyInsert = await supabase.from('testimonials').insert({
        client_name: cleanAuthor,
        company_name: verifiedCompanyLabel || cleanRole || null,
        message: cleanQuote,
        rating: cleanRating,
        avatar_url: null,
        display_order: 99,
        is_published: false,
      });
      if (!legacyInsert.error) {
        return { ok: true, success: true };
      }
      return { ok: false, success: false, error: legacyInsert.error.message };
    }
    return { ok: false, success: false, error: error.message };
  }
  return { ok: true, success: true };
}

export async function updateClientQuotationStatus(
  orderId: string,
  quotationStatus: QuotationStatus
): Promise<{ ok: boolean; success: boolean; error?: string }> {
  return updateServiceOrderPatch(orderId, {
    quotation_status: quotationStatus,
    status: quotationStatus === 'accepted' ? 'in_progress' : 'under_review',
  });
}

export async function fetchOrderMessages(orderId: string): Promise<OrderMessage[]> {
  const localMsgs = readLocalStore<OrderMessage>(LOCAL_MESSAGES_KEY).filter(
    (m) => m.order_id === orderId
  );

  const fallbackWithDemo =
    !isSupabaseConfigured && orderId === 'demo-order-nx-2025'
      ? [...DEMO_ORDER_BASELINE_MESSAGES, ...localMsgs]
      : localMsgs;

  if (!isSupabaseConfigured || !supabase || !isUuidOrderId(orderId)) {
    return fallbackWithDemo;
  }

  await checkSchemaStatus();
  if (!isTableAvailableInLiveDb('order_messages')) return fallbackWithDemo;

  const { data, error } = await supabase
    .from('order_messages')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true });

  if (error || !data) {
    if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
      markTableMissingInLiveDb('order_messages');
    }
    return fallbackWithDemo;
  }
  return data as OrderMessage[];
}

export async function sendOrderMessage(input: {
  order_id: string;
  sender_user_id?: string | null;
  sender_name: string;
  sender_role: 'client' | 'admin';
  message: string;
  attachment_url?: string | null;
  attachment_name?: string | null;
}): Promise<{ ok: boolean; success: boolean; message?: OrderMessage; error?: string }> {
  const cleanMsg = sanitizeText(input.message || '', 2500);
  if (!cleanMsg) return { ok: false, success: false, error: 'Message cannot be empty.' };

  const newMsg: OrderMessage = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `msg-${Date.now()}`,
    order_id: input.order_id,
    sender_user_id: input.sender_user_id || null,
    sender_name: sanitizeText(input.sender_name || 'User', 80),
    sender_role: input.sender_role,
    message: cleanMsg,
    attachment_url: input.attachment_url || null,
    attachment_name: input.attachment_name || null,
    created_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase && isUuidOrderId(input.order_id)) {
    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('order_messages')) {
      const { data, error } = await supabase
        .from('order_messages')
        .insert({
          order_id: newMsg.order_id,
          sender_user_id: newMsg.sender_user_id,
          sender_name: newMsg.sender_name,
          sender_role: newMsg.sender_role,
          message: newMsg.message,
        })
        .select('*')
        .maybeSingle();
      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.message.toLowerCase().includes('could not find the table')
        ) {
          markTableMissingInLiveDb('order_messages');
        } else {
          return { ok: false, success: false, error: error.message };
        }
      } else if (data) {
        const localMsgs = readLocalStore<OrderMessage>(LOCAL_MESSAGES_KEY);
        writeLocalStore(LOCAL_MESSAGES_KEY, [...localMsgs, data as OrderMessage]);
        return { ok: true, success: true, message: data as OrderMessage };
      }
    }
  }

  const localMsgs = readLocalStore<OrderMessage>(LOCAL_MESSAGES_KEY);
  writeLocalStore(LOCAL_MESSAGES_KEY, [...localMsgs, newMsg]);
  return { ok: true, success: true, message: newMsg };
}

/**
 * Marks unread incoming client messages on an authorized order as read.
 * Protected in PostgreSQL by trg_protect_order_messages_immutability so only is_read/read_at change.
 */
export async function markOrderMessagesAsRead(
  orderId: string
): Promise<{ ok: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const localMsgs = readLocalStore<OrderMessage>(LOCAL_MESSAGES_KEY);
  let touchedLocal = false;
  const nextLocal = localMsgs.map((m) => {
    if (m.order_id === orderId && m.sender_role === 'client' && !m.is_read) {
      touchedLocal = true;
      return { ...m, is_read: true, read_at: nowIso };
    }
    return m;
  });
  if (touchedLocal) {
    writeLocalStore(LOCAL_MESSAGES_KEY, nextLocal);
  }

  if (isSupabaseConfigured && supabase && isUuidOrderId(orderId)) {
    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('order_messages')) {
      const { error } = await supabase
        .from('order_messages')
        .update({ is_read: true, read_at: nowIso })
        .eq('order_id', orderId)
        .eq('sender_role', 'client')
        .eq('is_read', false);
      if (error) {
        if (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table')) {
          markTableMissingInLiveDb('order_messages');
          return { ok: true };
        }
        return { ok: false, error: error.message };
      }
    }
  }
  return { ok: true };
}

export async function fetchOrderDeliverables(orderId: string): Promise<OrderDeliverable[]> {
  const localItems = readLocalStore<OrderDeliverable>(LOCAL_DELIVERABLES_KEY).filter(
    (d) => d.order_id === orderId
  );

  const fallbackWithDemo =
    !isSupabaseConfigured && orderId === 'demo-order-nx-2025'
      ? [...localItems, ...DEMO_ORDER_BASELINE_DELIVERABLES]
      : localItems;

  if (!isSupabaseConfigured || !supabase || !isUuidOrderId(orderId)) {
    return fallbackWithDemo;
  }

  await checkSchemaStatus();
  if (!isTableAvailableInLiveDb('order_deliverables')) return fallbackWithDemo;

  const { data, error } = await supabase
    .from('order_deliverables')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });

  if (error || !data) {
    if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
      markTableMissingInLiveDb('order_deliverables');
    }
    return fallbackWithDemo;
  }
  return data as OrderDeliverable[];
}

export async function createOrderDeliverable(
  input: Omit<OrderDeliverable, 'id' | 'created_at'>
): Promise<{ ok: boolean; success: boolean; deliverable?: OrderDeliverable; error?: string }> {
  const item: OrderDeliverable = {
    ...input,
    file_type: input.file_type || input.file_kind || 'zip',
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `del-${Date.now()}`,
    created_at: new Date().toISOString(),
  };

  const localItems = readLocalStore<OrderDeliverable>(LOCAL_DELIVERABLES_KEY);
  writeLocalStore(LOCAL_DELIVERABLES_KEY, [item, ...localItems]);

  if (isSupabaseConfigured && supabase && isUuidOrderId(item.order_id)) {
    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('order_deliverables')) {
      const { data, error } = await supabase
        .from('order_deliverables')
        .insert({
          order_id: item.order_id,
          title: item.title,
          file_type: item.file_type,
          file_url: item.file_url,
          storage_bucket: item.storage_bucket || null,
          storage_path: item.storage_path || null,
          file_size_label: item.file_size_label || null,
          version_label: item.version_label || 'v1.0',
          uploaded_by_name: item.uploaded_by_name || 'NITROX Admin',
        })
        .select('*')
        .maybeSingle();

      if (!error && data) {
        return { ok: true, success: true, deliverable: data as OrderDeliverable };
      }
    }
  }

  return { ok: true, success: true, deliverable: item };
}

export async function fetchAdminRoleAllowlist(): Promise<AdminRoleAllowlistItem[]> {
  if (!isSupabaseConfigured || !supabase) return BASELINE_ADMIN_ROLE_ALLOWLIST;
  return dedupeQuery('admin:role_allowlist', async () => {
    const client = supabase;
    if (!client) return BASELINE_ADMIN_ROLE_ALLOWLIST;
    await checkSchemaStatus();
    if (!isTableAvailableInLiveDb('admin_role_allowlist')) return BASELINE_ADMIN_ROLE_ALLOWLIST;
    const { data, error } = await client
      .from('admin_role_allowlist')
      .select('*')
      .order('created_at', { ascending: true });
    if (error || !data || data.length === 0) {
      if (error && (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))) {
        markTableMissingInLiveDb('admin_role_allowlist');
      }
      return BASELINE_ADMIN_ROLE_ALLOWLIST;
    }
    return data as AdminRoleAllowlistItem[];
  }, 20000);
}

export async function saveAdminRoleAllowlistItem(
  item: AdminRoleAllowlistItem
): Promise<{ ok: boolean; success: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, success: false, error: 'Supabase is not configured.' };
  }
  const cleanEmail = item.email.trim().toLowerCase();
  const payload = {
    email: cleanEmail,
    member_name: item.member_name.trim(),
    department: item.department.trim(),
    role: item.role,
    is_active: item.is_active,
    notes: item.notes || null,
    updated_at: new Date().toISOString(),
  };

  const isExistingUuid =
    item.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id);

  const { error } = isExistingUuid
    ? await supabase.from('admin_role_allowlist').update(payload).eq('id', item.id)
    : await supabase
        .from('admin_role_allowlist')
        .upsert(payload, { onConflict: 'email' });

  if (error) {
    return { ok: false, success: false, error: error.message };
  }
  invalidateQueryCache('admin:role_allowlist');
  await logStudioActivity('update', 'admin_role_allowlist', cleanEmail);
  return { ok: true, success: true };
}

export async function logStudioActivity(
  action: string,
  entityType: string,
  entityId?: string,
  details: Record<string, unknown> = {}
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    // Use local cached session to avoid a blocking /auth/v1/user network round trip per admin action
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    await supabase.from('activity_logs').insert({
      actor_id: user?.id ?? null,
      actor_email: user?.email ?? null,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      details,
    });
    invalidateQueryCache('admin:activity_logs');
  } catch {
    // Non-blocking audit log
  }
}

export async function fetchTableRowsWithStatus<T>(
  table: string,
  orderColumn = 'display_order',
  ascending = true
): Promise<{ rows: T[]; error: string | null }> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      rows: [],
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    };
  }
  const KV_BACKED_VIRTUAL_TABLES = new Set([
    'skill_categories',
    'skills',
    'orbit_stack_settings',
    'development_sections',
    'demo_projects',
    'case_studies',
    'certificates',
    'experience_milestones',
    'achievements',
    'site_video_animations',
    'agency_solutions',
    'order_messages',
    'order_deliverables',
    'admin_role_allowlist',
    'website_section_media',
  ]);
  const UPGRADED_ONLY_TABLES = new Set([
    ...KV_BACKED_VIRTUAL_TABLES,
    'service_orders',
    'specialist_bookings',
  ]);

  const cacheKey = `table:${table}:${orderColumn}:${ascending}`;
  return dedupeQuery(cacheKey, async () => {
    const client = supabase;
    if (!client) {
      return {
        rows: [],
        error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
      };
    }

  try {
    let rawList: Record<string, unknown>[] = [];
    await checkSchemaStatus();
    let tableNotFound = !isTableAvailableInLiveDb(table);

    const deletedKey = `cms_deleted_ids_${table}`;
    const extKey = `cms_ext_${table}`;
    const collectionKey = `cms_collection_${table}`;

    // Batch site_settings reads into ONE single `.in(...)` query in parallel with the primary table query
    const [tableQueryRes, batchedSettingsRes] = await Promise.all([
      !tableNotFound
        ? client.from(table).select('*').order(orderColumn, { ascending })
        : Promise.resolve(null),
      client
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', [deletedKey, extKey, collectionKey]),
    ]);

    if (tableQueryRes) {
      const { data, error } = tableQueryRes;
      if (error) {
        const errMsg = error.message || '';
        if (
          error.code === 'PGRST205' ||
          errMsg.toLowerCase().includes('could not find the table')
        ) {
          markTableMissingInLiveDb(table);
          tableNotFound = true;
        } else {
          const fallback = await client.from(table).select('*');
          if (fallback.error) {
            const fbMsg = fallback.error.message || '';
            if (
              fallback.error.code === 'PGRST205' ||
              fbMsg.toLowerCase().includes('could not find the table')
            ) {
              markTableMissingInLiveDb(table);
              tableNotFound = true;
            } else {
              return {
                rows: [],
                error: `Could not load public.${table}: ${fbMsg}`,
              };
            }
          } else {
            rawList = (fallback.data as Record<string, unknown>[]) ?? [];
          }
        }
      } else {
        rawList = (data as Record<string, unknown>[]) ?? [];
      }
    }

    const remoteDeletedSet = new Set<string>();
    let remoteExtObj: Record<string, Record<string, unknown>> = {};
    let kvCollectionRows: Record<string, unknown>[] | null = null;

    if (Array.isArray(batchedSettingsRes?.data)) {
      for (const item of batchedSettingsRes.data as Array<{
        setting_key?: string;
        setting_value?: unknown;
      }>) {
        if (item.setting_key === deletedKey && Array.isArray(item.setting_value)) {
          item.setting_value.forEach((v) => remoteDeletedSet.add(String(v)));
        } else if (
          item.setting_key === extKey &&
          item.setting_value &&
          typeof item.setting_value === 'object' &&
          !Array.isArray(item.setting_value)
        ) {
          remoteExtObj = item.setting_value as Record<string, Record<string, unknown>>;
        } else if (item.setting_key === collectionKey && Array.isArray(item.setting_value)) {
          kvCollectionRows = item.setting_value as Record<string, unknown>[];
        }
      }
    }

    // If table hasn't been created in DB yet, use the pre-batched site_settings KV collection (or reconstruct from cms_ext_*)
    if (tableNotFound) {
      if (kvCollectionRows) {
        rawList = kvCollectionRows;
      } else if (Object.keys(remoteExtObj).length > 0) {
        rawList = Object.entries(remoteExtObj)
          .filter(([id]) => !remoteDeletedSet.has(id))
          .map(([id, payload]) => ({ id, ...payload }));
      }
    }

    const normalizedList = rawList.map((r, idx) => {
      const id = String(r.id || '');
      const ext = id && remoteExtObj[id] ? remoteExtObj[id] : {};
      const norm = normalizeRowFromLiveDb(table, { ...r, ...ext });
      if (table === 'contact_enquiries') {
        return normalizeEnquiryRow(norm) as unknown as Record<string, unknown>;
      }
      if (table === 'services') {
        return normalizeServiceRow(norm, idx) as unknown as Record<string, unknown>;
      }
      return norm;
    });

    const byId = new Map<string, Record<string, unknown>>();

    for (const item of normalizedList) {
      const id = String(item.id || '');
      if (id && !remoteDeletedSet.has(id)) {
        byId.set(id, item);
      }
    }

    const mergedRows = Array.from(byId.values());
    mergedRows.sort((a, b) => {
      const valA = a[orderColumn];
      const valB = b[orderColumn];
      if (typeof valA === 'number' && typeof valB === 'number') {
        return ascending ? valA - valB : valB - valA;
      }
      const strA = String(valA ?? '');
      const strB = String(valB ?? '');
      return ascending ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });

    return {
      rows: mergedRows as unknown as T[],
      error: null,
    };
  } catch (err) {
    return {
      rows: [],
      error:
        err instanceof Error
          ? `Failed loading public.${table}: ${err.message}`
          : `Failed loading public.${table}.`,
    };
  }
  }, 8000);
}

export async function fetchAllTableRows<T>(
  table: string,
  orderColumn = 'display_order',
  ascending = true
): Promise<T[]> {
  const { rows } = await fetchTableRowsWithStatus<T>(table, orderColumn, ascending);
  return rows;
}

export async function fetchRecentActivityLogs(limit = 30): Promise<ActivityLog[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  const safeLimit = Math.min(Math.max(1, limit), 100);
  return dedupeQuery(`admin:activity_logs:${safeLimit}`, async () => {
    const client = supabase;
    if (!client) return [];
    const { data } = await client
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(safeLimit);
    return (data ?? []) as ActivityLog[];
  }, 6000);
}

export function exportEnquiriesToCsv(enquiries: ContactEnquiry[]): string {
  const headers = [
    'ID',
    'Date',
    'Status',
    'Important',
    'Name',
    'Email',
    'Phone',
    'Company',
    'Service Required',
    'Budget Range',
    'Timeline',
    'Message',
    'Internal Notes',
  ];
  const escapeCsv = (val: unknown) => {
    const raw = String(val ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    const str = neutralized.replace(/"/g, '""');
    return `"${str}"`;
  };
  const rows = enquiries.map((e) =>
    [
      e.id,
      e.created_at,
      e.status,
      e.is_important ? 'YES' : 'NO',
      e.name,
      e.email,
      e.phone || '',
      e.company || '',
      e.service_interest || e.subject || '',
      e.budget_range || '',
      e.project_timeline || '',
      e.message,
      e.internal_notes || '',
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [headers.map(escapeCsv).join(','), ...rows].join('\n');
}

/* ============================================================================
   COMPLETE WEBSITE MEDIA CMS HELPERS (GLOBAL LIBRARY & 10-SECTION CONTROLS)
   ============================================================================ */

export function normalizeWebsiteSectionMediaRow(
  row: Record<string, unknown>,
  idx = 0
): WebsiteSectionMedia {
  const sectionKey =
    normalizeWebsiteMediaSectionKey(String(row.section_key || '')) || 'homepage_hero';
  const mediaUrl = resolveWebsiteMediaUrl(
    String(row.media_url || row.public_url || ''),
    String(row.bucket_name || WEBSITE_MEDIA_BUCKET)
  );
  const mediaType =
    row.media_type === 'image' ||
    row.media_type === 'video' ||
    row.media_type === 'document' ||
    row.media_type === 'other'
      ? row.media_type
      : inferMediaTypeFromMimeOrUrl(
          row.mime_type ? String(row.mime_type) : undefined,
          mediaUrl
        );

  const bucketName = String(row.bucket_name || WEBSITE_MEDIA_BUCKET);
  return {
    id: String(row.id || `wsm-${sectionKey}-${idx + 1}`),
    section_key: sectionKey,
    slot_key: row.slot_key ? String(row.slot_key) : 'primary',
    title: String(row.title || 'Section Media'),
    file_name: row.file_name ? String(row.file_name) : String(row.title || 'Section Media'),
    description: row.description ? String(row.description) : '',
    alt_text: row.alt_text ? String(row.alt_text) : '',
    media_type: mediaType,
    media_url: mediaUrl,
    mobile_media_url: row.mobile_media_url
      ? resolveWebsiteMediaUrl(String(row.mobile_media_url), bucketName)
      : null,
    thumbnail_url: row.thumbnail_url
      ? resolveWebsiteMediaUrl(String(row.thumbnail_url), bucketName)
      : mediaType === 'image'
      ? mediaUrl
      : null,
    bucket_name: bucketName,
    storage_path: row.storage_path ? String(row.storage_path) : null,
    mime_type: row.mime_type ? String(row.mime_type) : null,
    file_size_bytes: typeof row.file_size_bytes === 'number' ? row.file_size_bytes : Number(row.file_size_bytes) || 0,
    is_published: row.is_published !== false,
    is_primary: Boolean(row.is_primary),
    display_order: typeof row.display_order === 'number' ? row.display_order : Number(row.display_order) || idx + 1,
    related_project_id: row.related_project_id ? String(row.related_project_id) : null,
    related_service_id: row.related_service_id ? String(row.related_service_id) : null,
    asset_category: row.asset_category ? String(row.asset_category) : null,
    aspect_ratio: row.aspect_ratio ? String(row.aspect_ratio) : null,
    width_px: typeof row.width_px === 'number' ? row.width_px : row.width_px ? Number(row.width_px) || null : null,
    height_px: typeof row.height_px === 'number' ? row.height_px : row.height_px ? Number(row.height_px) || null : null,
    source_type:
      row.source_type === 'uploaded' || row.source_type === 'ai_generated' || row.source_type === 'manual_url'
        ? row.source_type
        : null,
    ai_model: row.ai_model ? String(row.ai_model) : null,
    ai_prompt: row.ai_prompt ? String(row.ai_prompt) : null,
    version_number: typeof row.version_number === 'number' ? row.version_number : Number(row.version_number) || 1,
    is_deleted: Boolean(row.is_deleted),
    deleted_at: row.deleted_at ? String(row.deleted_at) : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

export function normalizeAssetLibraryItemRow(
  row: Record<string, unknown>,
  idx = 0
): AssetLibraryItem {
  const bucketName = String(row.bucket_name || row.bucket || WEBSITE_MEDIA_BUCKET);
  const storagePath = String(row.storage_path || row.file_path || '');
  const rawUrl = String(row.public_url || row.file_url || row.external_url || storagePath || '');
  const resolvedUrl = rawUrl ? resolveWebsiteMediaUrl(rawUrl, bucketName) : null;
  const title = String(row.title || row.name || row.file_name || `Media Asset ${idx + 1}`);
  const folder = String(row.folder || row.category || 'uploads');

  return {
    id: String(row.id || `asset-${idx + 1}`),
    title,
    description: row.description ? String(row.description) : '',
    alt_text: row.alt_text ? String(row.alt_text) : '',
    file_name: String(row.file_name || title),
    bucket_name: bucketName,
    storage_path: storagePath,
    public_url: resolvedUrl,
    mobile_media_url: row.mobile_media_url
      ? resolveWebsiteMediaUrl(String(row.mobile_media_url), bucketName)
      : null,
    mime_type: String(row.mime_type || 'application/octet-stream'),
    file_size_bytes: Number(row.file_size_bytes ?? row.file_size) || 0,
    category: String(row.category || folder),
    folder,
    section_key: row.section_key ? String(row.section_key) : null,
    related_project_id: row.related_project_id ? String(row.related_project_id) : null,
    related_service_id: row.related_service_id ? String(row.related_service_id) : null,
    department_role: row.department_role ? String(row.department_role) : null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    used_in: Array.isArray(row.used_in) ? (row.used_in as string[]) : [],
    visibility: row.visibility === 'private' ? 'private' : 'public',
    project_id: row.project_id ? String(row.project_id) : null,
    uploaded_by: row.uploaded_by ? String(row.uploaded_by) : null,
    asset_category: row.asset_category ? String(row.asset_category) : null,
    aspect_ratio: row.aspect_ratio ? String(row.aspect_ratio) : null,
    width_px: typeof row.width_px === 'number' ? row.width_px : row.width_px ? Number(row.width_px) || null : null,
    height_px: typeof row.height_px === 'number' ? row.height_px : row.height_px ? Number(row.height_px) || null : null,
    source_type:
      row.source_type === 'uploaded' || row.source_type === 'ai_generated' || row.source_type === 'manual_url'
        ? row.source_type
        : null,
    ai_model: row.ai_model ? String(row.ai_model) : null,
    ai_prompt: row.ai_prompt ? String(row.ai_prompt) : null,
    version_number: typeof row.version_number === 'number' ? row.version_number : Number(row.version_number) || 1,
    is_deleted: Boolean(row.is_deleted),
    deleted_at: row.deleted_at ? String(row.deleted_at) : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function resolveMergedWebsiteSectionMedia(
  dbRows: Record<string, unknown>[],
  kvRows: Record<string, unknown>[],
  hasAuthoritativeDbTable: boolean,
  remoteDeletedMap?: Map<string, Set<string>>,
  remoteExtMap?: Map<string, Record<string, Record<string, unknown>>>
): WebsiteSectionMedia[] {
  const byId = new Map<string, WebsiteSectionMedia>();
  if (hasAuthoritativeDbTable) {
    for (let i = 0; i < dbRows.length; i += 1) {
      const norm = normalizeWebsiteSectionMediaRow(dbRows[i], i);
      byId.set(norm.id, norm);
    }
  } else {
    if (!isSupabaseConfigured) {
      for (const base of BASELINE_WEBSITE_SECTION_MEDIA) {
        byId.set(base.id, base);
      }
    }
    for (let i = 0; i < kvRows.length; i += 1) {
      const norm = normalizeWebsiteSectionMediaRow(kvRows[i], i);
      byId.set(norm.id, norm);
    }
  }

  return applyRemoteOverlaysAndDeletes(
    'website_section_media',
    Array.from(byId.values()),
    remoteDeletedMap,
    remoteExtMap,
    normalizeWebsiteSectionMediaRow,
    false
  ).filter(
    (item) =>
      item.is_deleted !== true &&
      Boolean((item.media_url || '').trim()) &&
      !isRemovedDemoAssetPath(item.media_url)
  );
}

function resolveMergedGlobalMediaAssets(
  dbRows: Record<string, unknown>[],
  kvRows: Record<string, unknown>[],
  remoteDeletedMap?: Map<string, Set<string>>,
  remoteExtMap?: Map<string, Record<string, Record<string, unknown>>>,
  hasAuthoritativeDbTable = false
): AssetLibraryItem[] {
  const byId = new Map<string, AssetLibraryItem>();
  if (hasAuthoritativeDbTable) {
    for (const raw of dbRows) {
      const norm = normalizeAssetLibraryItemRow(raw, 0);
      byId.set(norm.id, norm);
    }
  } else {
    if (!isSupabaseConfigured) {
      for (const base of BASELINE_GLOBAL_MEDIA_ASSETS) {
        byId.set(base.id, base);
      }
    }
    for (const raw of kvRows) {
      const norm = normalizeAssetLibraryItemRow(raw, 0);
      byId.set(norm.id, norm);
    }
  }

  return applyRemoteOverlaysAndDeletes(
    'asset_library',
    Array.from(byId.values()),
    remoteDeletedMap,
    remoteExtMap,
    normalizeAssetLibraryItemRow,
    false
  ).filter(
    (item) =>
      item.is_deleted !== true &&
      Boolean((item.public_url || '').trim() || (item.storage_path || '').trim()) &&
      !isRemovedDemoAssetPath(item.public_url)
  );
}

export async function fetchAllWebsiteSectionMediaAdmin(
  includeDeleted = false
): Promise<WebsiteSectionMedia[]> {
  return dedupeQuery(`admin:website_section_media:${includeDeleted}`, async () => {
  let rawList: Record<string, unknown>[] = [];
  let kvRawList: Record<string, unknown>[] = [];
  let loadedFromDb = false;
  const remoteDeletedMap = new Map<string, Set<string>>();
  const remoteExtMap = new Map<string, Record<string, Record<string, unknown>>>();

  if (isSupabaseConfigured && supabase) {
    await checkSchemaStatus();
    const shouldQueryTable = isTableAvailableInLiveDb('website_section_media');
    const [tableRes, settingsRes] = await Promise.all([
      shouldQueryTable
        ? supabase
            .from('website_section_media')
            .select('*')
            .order('display_order', { ascending: true })
        : Promise.resolve(null),
      supabase
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', [
          'cms_collection_website_section_media',
          'cms_deleted_ids_website_section_media',
          'cms_ext_website_section_media',
        ]),
    ]);

    if (tableRes) {
      const { data, error } = tableRes;
      if (!error && Array.isArray(data)) {
        rawList = data as Record<string, unknown>[];
        loadedFromDb = true;
      } else if (
        error &&
        (error.code === 'PGRST205' || error.message.toLowerCase().includes('could not find the table'))
      ) {
        markTableMissingInLiveDb('website_section_media');
      }
    }

    if (Array.isArray(settingsRes?.data)) {
      for (const sItem of settingsRes.data as Array<{
        setting_key?: string;
        setting_value?: unknown;
      }>) {
        if (
          sItem.setting_key === 'cms_collection_website_section_media' &&
          Array.isArray(sItem.setting_value)
        ) {
          kvRawList = sItem.setting_value as Record<string, unknown>[];
        } else if (
          sItem.setting_key === 'cms_deleted_ids_website_section_media' &&
          Array.isArray(sItem.setting_value)
        ) {
          remoteDeletedMap.set(
            'website_section_media',
            new Set(sItem.setting_value.map(String))
          );
        } else if (
          sItem.setting_key === 'cms_ext_website_section_media' &&
          sItem.setting_value &&
          typeof sItem.setting_value === 'object'
        ) {
          remoteExtMap.set(
            'website_section_media',
            sItem.setting_value as Record<string, Record<string, unknown>>
          );
        }
      }
    }
  }

  const byId = new Map<string, WebsiteSectionMedia>();
  if (loadedFromDb) {
    for (let i = 0; i < rawList.length; i += 1) {
      const norm = normalizeWebsiteSectionMediaRow(rawList[i], i);
      byId.set(norm.id, norm);
    }
  } else {
    if (!isSupabaseConfigured) {
      for (const base of BASELINE_WEBSITE_SECTION_MEDIA) {
        byId.set(base.id, base);
      }
    }
    for (let i = 0; i < kvRawList.length; i += 1) {
      const norm = normalizeWebsiteSectionMediaRow(kvRawList[i], i);
      byId.set(norm.id, norm);
    }
  }

  const merged = applyRemoteOverlaysAndDeletes(
    'website_section_media',
    Array.from(byId.values()),
    remoteDeletedMap,
    remoteExtMap,
    normalizeWebsiteSectionMediaRow,
    false
  ).filter(
    (m) => Boolean((m.media_url || '').trim()) && !isRemovedDemoAssetPath(m.media_url)
  );

  return (includeDeleted ? merged : merged.filter((m) => m.is_deleted !== true)).sort(
    (a, b) => (a.display_order || 0) - (b.display_order || 0)
  );
  }, 8000);
}

export async function saveWebsiteSectionMedia(
  record: Partial<WebsiteSectionMedia> & {
    section_key: WebsiteMediaSectionKey;
    title: string;
    media_url: string;
  },
  previousStorageUrl?: string | null,
  usageSources?: UsageLookupSources
): Promise<{ ok: boolean; data?: WebsiteSectionMedia; error?: string }> {
  const nowIso = new Date().toISOString();
  const id = record.id || `wsm-${record.section_key}-${Date.now()}`;
  const mediaType =
    record.media_type || inferMediaTypeFromMimeOrUrl(record.mime_type, record.media_url);

  const normalizedPayload: WebsiteSectionMedia = normalizeWebsiteSectionMediaRow({
    ...record,
    id,
    media_type: mediaType,
    is_published: record.is_published !== false,
    is_primary: Boolean(record.is_primary),
    display_order: Number(record.display_order) || 1,
    is_deleted: Boolean(record.is_deleted),
    created_at: record.created_at || nowIso,
    updated_at: nowIso,
  });

  // Always persist DB record FIRST before attempting to clean up any previous Storage asset
  const res = await executeAdaptiveUpsert(
    'website_section_media',
    normalizedPayload as unknown as Record<string, unknown>,
    record.id
  );
  if (!res.success) {
    return { ok: false, error: res.error };
  }

  const saved = res.data
    ? normalizeWebsiteSectionMediaRow(res.data)
    : normalizedPayload;

  // When promoting a media item as primary for its section+slot, demote competing siblings so frontend resolves the new item immediately
  if (saved.is_primary && saved.is_published && !saved.is_deleted) {
    invalidateQueryCache('admin:website_section_media');
    try {
      const currentRows = await fetchAllWebsiteSectionMediaAdmin(false);
      const siblings = currentRows.filter(
        (m) =>
          m.id !== saved.id &&
          m.section_key === saved.section_key &&
          (m.slot_key || 'primary') === (saved.slot_key || 'primary') &&
          m.is_primary
      );
      for (const sib of siblings) {
        await executeAdaptiveUpsert(
          'website_section_media',
          {
            ...sib,
            is_primary: false,
            updated_at: new Date().toISOString(),
          } as unknown as Record<string, unknown>,
          sib.id
        );
      }
    } catch {
      // Non-blocking sibling primary demotion
    }
  }

  // Delete previous Storage file ONLY after DB commit succeeded and no remaining CMS reference exists
  if (
    previousStorageUrl &&
    previousStorageUrl !== saved.media_url &&
    previousStorageUrl !== saved.mobile_media_url &&
    (!usageSources ||
      !isMediaUrlReferencedElsewhere(previousStorageUrl, usageSources, {
        sectionMediaId: saved.id,
      }))
  ) {
    await deleteMediaFromStorage(previousStorageUrl);
  }

  invalidateQueryCache('admin:website_section_media');
  invalidateQueryCache('admin:asset_library');
  invalidateQueryCache('public_bundle');
  broadcastCmsUpdate('website_section_media', record.id ? 'update' : 'create');

  await logStudioActivity(record.id ? 'update' : 'create', 'website_section_media', saved.id, {
    section_key: saved.section_key,
    title: saved.title,
  });
  return { ok: true, data: saved };
}

export async function toggleWebsiteSectionMediaPublished(
  item: WebsiteSectionMedia,
  isPublished: boolean
): Promise<{ ok: boolean; error?: string }> {
  const res = await saveWebsiteSectionMedia({
    ...item,
    is_published: isPublished,
  });
  return { ok: res.ok, error: res.error };
}

export async function softDeleteWebsiteSectionMedia(
  item: WebsiteSectionMedia
): Promise<{ ok: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const res = await saveWebsiteSectionMedia({
    ...item,
    is_published: false,
    is_deleted: true,
    deleted_at: nowIso,
  });
  return { ok: res.ok, error: res.error };
}

export async function restoreWebsiteSectionMedia(
  item: WebsiteSectionMedia
): Promise<{ ok: boolean; error?: string }> {
  const res = await saveWebsiteSectionMedia({
    ...item,
    is_deleted: false,
    deleted_at: null,
  });
  return { ok: res.ok, error: res.error };
}

export async function permanentlyDeleteWebsiteSectionMedia(
  item: WebsiteSectionMedia,
  options?: { usageSources?: UsageLookupSources; skipStorageDelete?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  // Delete DB row first so UI & public site never reference a removed Storage object
  const delRes = await executeAdaptiveDelete('website_section_media', item.id);
  if (!delRes.success) {
    return { ok: false, error: delRes.error };
  }

  if (!options?.skipStorageDelete) {
    const candidates = [item.media_url, item.mobile_media_url, item.thumbnail_url].filter(
      (u): u is string => Boolean(u && u.trim())
    );
    const seen = new Set<string>();
    for (const url of candidates) {
      if (seen.has(url)) continue;
      seen.add(url);
      if (
        !options?.usageSources ||
        !isMediaUrlReferencedElsewhere(url, options.usageSources, {
          sectionMediaId: item.id,
        })
      ) {
        await deleteMediaFromStorage(url);
      }
    }
  }

  invalidateQueryCache('admin:website_section_media');
  invalidateQueryCache('admin:asset_library');
  invalidateQueryCache('public_bundle');
  broadcastCmsUpdate('website_section_media', 'delete');

  await logStudioActivity('delete', 'website_section_media', item.id, {
    section_key: item.section_key,
    title: item.title,
  });
  return { ok: true };
}

export async function fetchAllGlobalMediaAssetsAdmin(
  includeDeleted = false
): Promise<AssetLibraryItem[]> {
  return dedupeQuery(`admin:asset_library:${includeDeleted}`, async () => {
  let dbRows: Record<string, unknown>[] = [];
  let kvRows: Record<string, unknown>[] = [];
  let loadedFromDb = false;
  const remoteDeletedMap = new Map<string, Set<string>>();
  const remoteExtMap = new Map<string, Record<string, Record<string, unknown>>>();

  if (isSupabaseConfigured && supabase) {
    const [assetRes, settingsRes] = await Promise.all([
      supabase
        .from('asset_library')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', [
          'cms_collection_asset_library',
          'cms_deleted_ids_asset_library',
          'cms_ext_asset_library',
        ]),
    ]);

    if (!assetRes.error && Array.isArray(assetRes.data)) {
      dbRows = assetRes.data as Record<string, unknown>[];
      loadedFromDb = true;
    }
    if (Array.isArray(settingsRes?.data)) {
      for (const sItem of settingsRes.data as Array<{
        setting_key?: string;
        setting_value?: unknown;
      }>) {
        if (sItem.setting_key === 'cms_collection_asset_library' && Array.isArray(sItem.setting_value)) {
          kvRows = sItem.setting_value as Record<string, unknown>[];
        } else if (
          sItem.setting_key === 'cms_deleted_ids_asset_library' &&
          Array.isArray(sItem.setting_value)
        ) {
          remoteDeletedMap.set(
            'asset_library',
            new Set(sItem.setting_value.map(String))
          );
        } else if (
          sItem.setting_key === 'cms_ext_asset_library' &&
          sItem.setting_value &&
          typeof sItem.setting_value === 'object'
        ) {
          remoteExtMap.set(
            'asset_library',
            sItem.setting_value as Record<string, Record<string, unknown>>
          );
        }
      }
    }
  }

  const byId = new Map<string, AssetLibraryItem>();
  if (loadedFromDb) {
    for (let i = 0; i < dbRows.length; i += 1) {
      const norm = normalizeAssetLibraryItemRow(dbRows[i], i);
      byId.set(norm.id, norm);
    }
  } else {
    if (!isSupabaseConfigured) {
      for (const base of BASELINE_GLOBAL_MEDIA_ASSETS) {
        byId.set(base.id, base);
      }
    }
    for (let i = 0; i < kvRows.length; i += 1) {
      const norm = normalizeAssetLibraryItemRow(kvRows[i], i);
      byId.set(norm.id, norm);
    }
  }

  const merged = applyRemoteOverlaysAndDeletes(
    'asset_library',
    Array.from(byId.values()),
    remoteDeletedMap,
    remoteExtMap,
    normalizeAssetLibraryItemRow,
    false
  ).filter(
    (m) =>
      Boolean((m.public_url || '').trim() || (m.storage_path || '').trim()) &&
      !isRemovedDemoAssetPath(m.public_url)
  );

  return (includeDeleted ? merged : merged.filter((m) => m.is_deleted !== true)).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  }, 8000);
}

export async function saveGlobalMediaAssetMetadata(
  asset: Partial<AssetLibraryItem> & {
    title: string;
    public_url: string;
    storage_path: string;
  },
  previousStorageUrl?: string | null,
  usageSources?: UsageLookupSources
): Promise<{ ok: boolean; data?: AssetLibraryItem; error?: string }> {
  const nowIso = new Date().toISOString();
  const id = asset.id || crypto.randomUUID();
  const normalized = normalizeAssetLibraryItemRow({
    ...asset,
    id,
    created_at: asset.created_at || nowIso,
    updated_at: nowIso,
  });

  // Save DB record first before deleting replaced Storage object
  const res = await executeAdaptiveUpsert(
    'asset_library',
    normalized as unknown as Record<string, unknown>,
    asset.id
  );
  if (!res.success) {
    return { ok: false, error: res.error };
  }

  const saved = res.data
    ? normalizeAssetLibraryItemRow(res.data)
    : normalized;

  if (
    previousStorageUrl &&
    saved.public_url &&
    previousStorageUrl !== saved.public_url &&
    previousStorageUrl !== saved.mobile_media_url &&
    (!usageSources ||
      !isMediaUrlReferencedElsewhere(previousStorageUrl, usageSources, {
        assetId: saved.id,
      }))
  ) {
    await deleteMediaFromStorage(previousStorageUrl);
  }

  invalidateQueryCache('admin:asset_library');
  invalidateQueryCache('admin:website_section_media');
  invalidateQueryCache('public_bundle');
  broadcastCmsUpdate('asset_library', asset.id ? 'update' : 'create');

  await logStudioActivity(asset.id ? 'update' : 'create', 'asset_library', saved.id, {
    title: saved.title,
    folder: saved.folder,
    section_key: saved.section_key,
  });
  return { ok: true, data: saved };
}

export async function softDeleteGlobalMediaAsset(
  asset: AssetLibraryItem
): Promise<{ ok: boolean; error?: string }> {
  const nowIso = new Date().toISOString();
  const res = await saveGlobalMediaAssetMetadata({
    ...asset,
    public_url: asset.public_url || '',
    storage_path: asset.storage_path || '',
    is_deleted: true,
    deleted_at: nowIso,
  });
  return { ok: res.ok, error: res.error };
}

export async function restoreGlobalMediaAsset(
  asset: AssetLibraryItem
): Promise<{ ok: boolean; error?: string }> {
  const res = await saveGlobalMediaAssetMetadata({
    ...asset,
    public_url: asset.public_url || '',
    storage_path: asset.storage_path || '',
    is_deleted: false,
    deleted_at: null,
  });
  return { ok: res.ok, error: res.error };
}

export async function permanentlyDeleteGlobalMediaAsset(
  asset: AssetLibraryItem,
  options?: { usageSources?: UsageLookupSources; skipStorageDelete?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  // Delete DB row FIRST before removing Storage object
  const delRes = await executeAdaptiveDelete('asset_library', asset.id);
  if (!delRes.success) {
    return { ok: false, error: delRes.error };
  }

  if (!options?.skipStorageDelete) {
    const canDeletePublic =
      !options?.usageSources ||
      !isMediaUrlReferencedElsewhere(asset.public_url || asset.storage_path, options.usageSources, {
        assetId: asset.id,
      });

    if (canDeletePublic) {
      if (asset.public_url) {
        await deleteMediaFromStorage(asset.public_url, asset.storage_path);
      } else if (asset.storage_path) {
        await deleteMediaFromStorage(asset.bucket_name || WEBSITE_MEDIA_BUCKET, asset.storage_path);
      }
    }

    if (
      asset.mobile_media_url &&
      (!options?.usageSources ||
        !isMediaUrlReferencedElsewhere(asset.mobile_media_url, options.usageSources, {
          assetId: asset.id,
        }))
    ) {
      await deleteMediaFromStorage(asset.mobile_media_url);
    }
  }

  invalidateQueryCache('admin:asset_library');
  invalidateQueryCache('admin:website_section_media');
  invalidateQueryCache('public_bundle');
  broadcastCmsUpdate('asset_library', 'delete');

  await logStudioActivity('delete', 'asset_library', asset.id, {
    title: asset.title,
    storage_path: asset.storage_path,
  });
  return { ok: true };
}

export async function syncBaselineDemoMediaToSupabase(): Promise<{
  ok: boolean;
  syncedSections: number;
  syncedAssets: number;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      syncedSections: 0,
      syncedAssets: 0,
      error: 'Supabase is not configured.',
    };
  }

  let syncedSections = 0;
  let syncedAssets = 0;

  try {
    const allCuratedMedia = [
      ...BASELINE_WEBSITE_SECTION_MEDIA,
      ...STUDIO_CURATED_SECTION_MEDIA,
    ];
    const sectionRows = allCuratedMedia.map((m) => ({
      id: m.id,
      section_key: m.section_key,
      slot_key: m.slot_key || 'primary',
      title: m.title,
      file_name: m.file_name || m.title,
      description: m.description || '',
      alt_text: m.alt_text || '',
      media_type: m.media_type,
      media_url: m.media_url,
      mobile_media_url: m.mobile_media_url || null,
      thumbnail_url: m.thumbnail_url || null,
      bucket_name: m.bucket_name || WEBSITE_MEDIA_BUCKET,
      storage_path: m.storage_path || null,
      mime_type: m.mime_type || 'image/webp',
      file_size_bytes: m.file_size_bytes || 0,
      is_published: m.is_published,
      is_primary: m.is_primary,
      display_order: m.display_order,
      related_project_id: m.related_project_id || null,
      related_service_id: m.related_service_id || null,
      is_deleted: false,
    }));

    await checkSchemaStatus();
    let syncedViaDirectTable = false;
    if (isTableAvailableInLiveDb('website_section_media')) {
      const existingSectionRes = await supabase
        .from('website_section_media')
        .select('id, section_key, slot_key, is_deleted');

      if (!existingSectionRes.error && Array.isArray(existingSectionRes.data)) {
        const existingSlotSet = new Set(
          (existingSectionRes.data as Array<{ section_key?: string; slot_key?: string; is_deleted?: boolean }>)
            .filter((r) => r.is_deleted !== true)
            .map((r) => `${r.section_key || ''}:${r.slot_key || 'primary'}`)
        );
        const missingRows = sectionRows
          .filter(
            (r) => !existingSlotSet.has(`${r.section_key}:${r.slot_key || 'primary'}`)
          )
          .map(({ id: _syntheticId, ...rest }) => rest);
        if (missingRows.length > 0) {
          const { error: secErr } = await supabase
            .from('website_section_media')
            .insert(missingRows);
          if (secErr && (secErr.code === 'PGRST205' || secErr.message.toLowerCase().includes('could not find the table'))) {
            markTableMissingInLiveDb('website_section_media');
          } else if (!secErr) {
            syncedSections = missingRows.length;
            syncedViaDirectTable = true;
          }
        } else {
          syncedViaDirectTable = true;
        }
      } else if (
        existingSectionRes.error &&
        (existingSectionRes.error.code === 'PGRST205' ||
          existingSectionRes.error.message.toLowerCase().includes('could not find the table'))
      ) {
        markTableMissingInLiveDb('website_section_media');
      }
    }

    if (!syncedViaDirectTable) {
      const secKvRes = await supabase
        .from('site_settings')
        .upsert(
          {
            setting_key: 'cms_collection_website_section_media',
            setting_value: sectionRows,
            is_public: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'setting_key' }
        )
        .select('setting_key')
        .maybeSingle();
      if (secKvRes.error || !secKvRes.data) {
        return {
          ok: false,
          syncedSections: 0,
          syncedAssets: 0,
          error:
            secKvRes.error?.message ||
            'Supabase RLS blocked writing cms_collection_website_section_media to site_settings.',
        };
      }
      syncedSections = sectionRows.length;
    }

    const assetKvRes = await supabase
      .from('site_settings')
      .upsert(
        {
          setting_key: 'cms_collection_asset_library',
          setting_value: BASELINE_GLOBAL_MEDIA_ASSETS,
          is_public: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      )
      .select('setting_key')
      .maybeSingle();
    if (assetKvRes.error || !assetKvRes.data) {
      return {
        ok: false,
        syncedSections,
        syncedAssets: 0,
        error:
          assetKvRes.error?.message ||
          'Supabase RLS blocked writing cms_collection_asset_library to site_settings.',
      };
    }
    syncedAssets = BASELINE_GLOBAL_MEDIA_ASSETS.length;

    invalidateQueryCache('admin:website_section_media');
    invalidateQueryCache('admin:asset_library');
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('website_section_media', 'sync');
    await logStudioActivity('sync', 'website_section_media', 'baseline_migration', {
      syncedSections,
      syncedAssets,
    });

    return { ok: true, syncedSections, syncedAssets };
  } catch (err) {
    return {
      ok: false,
      syncedSections,
      syncedAssets,
      error: err instanceof Error ? err.message : 'Migration sync failed.',
    };
  }
}

export async function fetchTeamMemberFullProfileBySlug(
  slugOrId: string,
  options?: { includeUnpublished?: boolean }
): Promise<MemberProfileResolution> {
  if (!isSupabaseConfigured || !supabase) {
    return { member: null, status: 'not_found' };
  }

  const client = supabase;
  const cleanNeedle = (slugOrId || '').trim();
  if (!cleanNeedle) {
    return { member: null, status: 'not_found' };
  }

  try {
    // 1. Fetch team_members + extended overlay + deleted tombstones
    const [teamRes, settingsOverlayRes] = await Promise.all([
      client.from('team_members').select('*'),
      client
        .from('site_settings')
        .select('setting_key, setting_value')
        .in('setting_key', ['cms_ext_team_members', 'cms_deleted_ids_team_members']),
    ]);

    let extMap: Record<string, Record<string, unknown>> = {};
    const deletedTeamIds = new Set<string>();
    if (Array.isArray(settingsOverlayRes.data)) {
      for (const item of settingsOverlayRes.data as Array<{
        setting_key?: string;
        setting_value?: unknown;
      }>) {
        if (
          item.setting_key === 'cms_ext_team_members' &&
          item.setting_value &&
          typeof item.setting_value === 'object' &&
          !Array.isArray(item.setting_value)
        ) {
          extMap = item.setting_value as Record<string, Record<string, unknown>>;
        } else if (
          item.setting_key === 'cms_deleted_ids_team_members' &&
          Array.isArray(item.setting_value)
        ) {
          item.setting_value.forEach((v) => deletedTeamIds.add(String(v)));
        }
      }
    }

    const rawTeamRows = Array.isArray(teamRes.data)
      ? (teamRes.data as Record<string, unknown>[]).filter(
          (r) => !deletedTeamIds.has(String(r.id || ''))
        )
      : [];

    // Migration 030 adds 'short_intro' onto public.team_members alongside the RPC & child tables
    const hasMigration030Schema =
      rawTeamRows.some((row) => 'short_intro' in row) ||
      isTableAvailableInLiveDb('team_member_skills');

    // 2. When Migration 030 is active, prefer public-safe PostgreSQL RPC (also catches unpublished DB rows safely under RLS)
    if (!options?.includeUnpublished && hasMigration030Schema) {
      const { data: rpcData, error: rpcErr } = await client.rpc(
        'get_published_team_member_profile',
        { p_slug: cleanNeedle.toLowerCase() }
      );

      if (!rpcErr && rpcData && typeof rpcData === 'object') {
        const payload = rpcData as {
          found?: boolean;
          unpublished?: boolean;
          status?: string;
          member?: Record<string, unknown> | null;
          skill_items?: TeamMemberSkillItem[];
          skills?: TeamMemberSkillItem[];
          project_associations?: TeamMemberProjectAssociation[];
          projects?: TeamMemberProjectAssociation[];
          experiences?: TeamMemberExperienceEntry[];
          education_entries?: TeamMemberCredentialEntry[];
          education?: TeamMemberCredentialEntry[];
          social_link_items?: TeamMemberSocialLinkItem[];
          social_links?: TeamMemberSocialLinkItem[];
        };

        if (payload.unpublished === true || payload.status === 'unpublished') {
          return { member: null, status: 'unpublished' };
        }
        if (payload.found && payload.member && !deletedTeamIds.has(String(payload.member.id || ''))) {
          const normalized = normalizeTeamMemberRow(
            normalizeRowFromLiveDb('team_members', payload.member)
          );
          const skills = payload.skill_items ?? payload.skills;
          if (Array.isArray(skills) && skills.length > 0) {
            normalized.skill_items = skills;
          }
          const projAssoc = payload.project_associations ?? payload.projects;
          if (Array.isArray(projAssoc) && projAssoc.length > 0) {
            normalized.project_associations = projAssoc;
          }
          if (Array.isArray(payload.experiences) && payload.experiences.length > 0) {
            normalized.experiences = payload.experiences;
          }
          const edu = payload.education_entries ?? payload.education;
          if (Array.isArray(edu) && edu.length > 0) {
            normalized.education_entries = edu;
          }
          const socials = payload.social_link_items ?? payload.social_links;
          if (Array.isArray(socials) && socials.length > 0) {
            normalized.social_link_items = socials;
          }
          return { member: normalized, status: 'found' };
        }
      }
    }

    const dbRows = rawTeamRows.map((r, i) => {
      const idStr = String(r.id || '');
      const ext = idStr && extMap[idStr] ? extMap[idStr] : {};
      return normalizeTeamMemberRow(
        normalizeRowFromLiveDb('team_members', { ...r, ...ext, id: idStr }),
        i
      );
    });

    if (dbRows.length === 0) {
      return { member: null, status: 'not_found' };
    }

    const res = findMemberProfileResolution(dbRows, cleanNeedle, {
      includeUnpublished: true,
    });
    if (!res.member) {
      return { member: null, status: 'not_found' };
    }
    if (res.member.is_published === false && !options?.includeUnpublished) {
      return { member: null, status: 'unpublished' };
    }

    const member = { ...res.member };

    // 3. Hydrate relational child tables when Migration 030 tables are available
    if (isUuidString(member.id) && hasMigration030Schema) {
      const [skillsRes, projRes, expRes, eduRes, socialRes] = await Promise.all([
        client
          .from('team_member_skills')
          .select('*')
          .eq('team_member_id', member.id)
          .order('display_order', { ascending: true }),
        client
          .from('team_member_projects')
          .select('*')
          .eq('team_member_id', member.id)
          .order('display_order', { ascending: true }),
        client
          .from('team_member_experiences')
          .select('*')
          .eq('team_member_id', member.id)
          .order('display_order', { ascending: true }),
        client
          .from('team_member_education')
          .select('*')
          .eq('team_member_id', member.id)
          .order('display_order', { ascending: true }),
        client
          .from('team_member_social_links')
          .select('*')
          .eq('team_member_id', member.id)
          .order('display_order', { ascending: true }),
      ]);

      if (!skillsRes.error && Array.isArray(skillsRes.data) && skillsRes.data.length > 0) {
        member.skill_items = skillsRes.data as TeamMemberSkillItem[];
      }
      if (!projRes.error && Array.isArray(projRes.data) && projRes.data.length > 0) {
        member.project_associations = projRes.data as TeamMemberProjectAssociation[];
      }
      if (!expRes.error && Array.isArray(expRes.data) && expRes.data.length > 0) {
        member.experiences = expRes.data as TeamMemberExperienceEntry[];
      }
      if (!eduRes.error && Array.isArray(eduRes.data) && eduRes.data.length > 0) {
        member.education_entries = eduRes.data as TeamMemberCredentialEntry[];
      }
      if (!socialRes.error && Array.isArray(socialRes.data) && socialRes.data.length > 0) {
        member.social_link_items = socialRes.data as TeamMemberSocialLinkItem[];
      }
    }

    return { member, status: 'found' };
  } catch {
    return { member: null, status: 'not_found' };
  }
}

export async function syncTeamMemberRelationalProfile(
  memberId: string,
  member: Partial<TeamMember>,
  allProjects?: Project[]
): Promise<{ ok: boolean; syncedRelational: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase || !isUuidString(memberId)) {
    return { ok: true, syncedRelational: false };
  }

  const client = supabase;
  try {
    // Check if relational child tables exist in live schema before writing
    const probe = await client
      .from('team_member_skills')
      .select('id')
      .eq('team_member_id', memberId)
      .limit(1);

    if (
      probe.error &&
      (probe.error.code === 'PGRST205' ||
        probe.error.message.toLowerCase().includes('could not find the table'))
    ) {
      markTableMissingInLiveDb('team_member_skills');
      return { ok: true, syncedRelational: false };
    }

    if (probe.error) {
      return { ok: true, syncedRelational: false, error: probe.error.message };
    }

    // Delete & replace normalized child collections cleanly
    await Promise.all([
      client.from('team_member_skills').delete().eq('team_member_id', memberId),
      client.from('team_member_projects').delete().eq('team_member_id', memberId),
      client.from('team_member_experiences').delete().eq('team_member_id', memberId),
      client.from('team_member_education').delete().eq('team_member_id', memberId),
      client.from('team_member_social_links').delete().eq('team_member_id', memberId),
    ]);

    const ops: Array<PromiseLike<unknown>> = [];

    const skills = (member.skill_items || []).filter((s) => s.skill_name.trim() !== '');
    if (skills.length > 0) {
      ops.push(
        client.from('team_member_skills').insert(
          skills.map((s, idx) => ({
            team_member_id: memberId,
            skill_name: s.skill_name.trim(),
            skill_category: (s.skill_category || 'Core Skill').trim(),
            skill_description: s.skill_description?.trim() || null,
            skill_status: s.skill_status || null,
            display_order: typeof s.display_order === 'number' ? s.display_order : idx + 1,
            is_visible: s.is_visible !== false,
          }))
        )
      );
    }

    const assoc = (member.project_associations || []).filter(
      (a) => a.project_slug.trim() !== '' || a.project_id
    );
    if (assoc.length > 0) {
      ops.push(
        client.from('team_member_projects').insert(
          assoc.map((a, idx) => {
            const matchedProj = (allProjects || []).find(
              (p) =>
                (a.project_id && p.id === a.project_id) ||
                (a.project_slug && p.slug === a.project_slug)
            );
            const validProjectUuid =
              matchedProj && isUuidString(matchedProj.id)
                ? matchedProj.id
                : a.project_id && isUuidString(a.project_id)
                ? a.project_id
                : null;
            return {
              team_member_id: memberId,
              project_id: validProjectUuid,
              project_slug: (a.project_slug || matchedProj?.slug || '').trim(),
              member_role: a.member_role?.trim() || null,
              contribution: a.contribution?.trim() || null,
              technologies: Array.isArray(a.technologies) ? a.technologies : [],
              display_order: typeof a.display_order === 'number' ? a.display_order : idx + 1,
              is_visible: a.is_visible !== false,
            };
          })
        )
      );
    }

    const experiences = (member.experiences || []).filter(
      (e) => e.role_title.trim() !== '' || e.organization.trim() !== ''
    );
    if (experiences.length > 0) {
      ops.push(
        client.from('team_member_experiences').insert(
          experiences.map((e, idx) => ({
            team_member_id: memberId,
            role_title: e.role_title.trim(),
            organization: e.organization.trim(),
            period_label: e.period_label?.trim() || null,
            location: e.location?.trim() || null,
            description: e.description?.trim() || null,
            is_current: Boolean(e.is_current),
            display_order: typeof e.display_order === 'number' ? e.display_order : idx + 1,
            is_visible: e.is_visible !== false,
          }))
        )
      );
    }

    const edu = (member.education_entries || []).filter((c) => c.title.trim() !== '');
    if (edu.length > 0) {
      ops.push(
        client.from('team_member_education').insert(
          edu.map((c, idx) => ({
            team_member_id: memberId,
            entry_type: c.entry_type || 'education',
            title: c.title.trim(),
            institution: c.institution.trim(),
            period_label: c.period_label?.trim() || null,
            description: c.description?.trim() || null,
            credential_url: c.credential_url?.trim() || null,
            display_order: typeof c.display_order === 'number' ? c.display_order : idx + 1,
            is_visible: c.is_visible !== false,
          }))
        )
      );
    }

    const socials = (member.social_link_items || []).filter((s) => s.url.trim() !== '');
    if (socials.length > 0) {
      ops.push(
        client.from('team_member_social_links').insert(
          socials.map((s, idx) => ({
            team_member_id: memberId,
            platform: s.platform,
            label: s.label?.trim() || null,
            url: s.url.trim(),
            is_public: s.is_public !== false,
            display_order: typeof s.display_order === 'number' ? s.display_order : idx + 1,
          }))
        )
      );
    }

    await Promise.all(ops);
    const slug = resolveMemberCanonicalSlug({
      id: memberId,
      specialist_slug: member.specialist_slug,
      full_name: member.full_name || 'Member',
    });
    invalidateQueryCache(`member_profile:${slug}`);
    return { ok: true, syncedRelational: true };
  } catch (err) {
    return {
      ok: true,
      syncedRelational: false,
      error: err instanceof Error ? err.message : 'Relational profile sync warning.',
    };
  }
}

/* ============================================================================
   ASSET VERSION HISTORY & ROLLBACK HELPERS (MIGRATION 035 + KV FALLBACK)
   ============================================================================ */

const ASSET_VERSION_HISTORY_KV_KEY = 'cms_asset_version_history';

function normalizeAssetVersionRow(row: Record<string, unknown>): AssetVersionHistoryEntry {
  return {
    id: String(row.id || crypto.randomUUID()),
    target_type:
      row.target_type === 'asset_library' ||
      row.target_type === 'project' ||
      row.target_type === 'service'
        ? row.target_type
        : 'section_media',
    target_id: String(row.target_id || ''),
    section_key: row.section_key ? String(row.section_key) : null,
    slot_key: row.slot_key ? String(row.slot_key) : null,
    title: String(row.title || 'Visual Asset Version'),
    previous_url: String(row.previous_url || ''),
    new_url: String(row.new_url || ''),
    source_type:
      row.source_type === 'ai_generated' ||
      row.source_type === 'manual_url' ||
      row.source_type === 'restored'
        ? row.source_type
        : 'uploaded',
    ai_model: row.ai_model ? String(row.ai_model) : null,
    aspect_ratio: row.aspect_ratio ? String(row.aspect_ratio) : null,
    dimensions_label: row.dimensions_label ? String(row.dimensions_label) : null,
    changed_by: row.changed_by ? String(row.changed_by) : null,
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at || new Date().toISOString()),
  };
}

export async function fetchAssetVersionHistory(
  limit = 60
): Promise<AssetVersionHistoryEntry[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  try {
    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('asset_version_history')) {
      const { data, error } = await supabase
        .from('asset_version_history')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!error && Array.isArray(data)) {
        return data.map((row) => normalizeAssetVersionRow(row as Record<string, unknown>));
      }
      if (
        error &&
        (error.code === 'PGRST205' ||
          error.message.toLowerCase().includes('could not find the table'))
      ) {
        markTableMissingInLiveDb('asset_version_history');
      }
    }

    const kvRes = await supabase
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', ASSET_VERSION_HISTORY_KV_KEY)
      .maybeSingle();

    if (!kvRes.error && Array.isArray((kvRes.data as { setting_value?: unknown } | null)?.setting_value)) {
      const list = ((kvRes.data as { setting_value: Record<string, unknown>[] }).setting_value || []).map(
        normalizeAssetVersionRow
      );
      return list.slice(0, limit);
    }
  } catch {
    // Non-blocking fallback
  }
  return [];
}

export async function recordAssetVersionSnapshot(
  entry: Omit<AssetVersionHistoryEntry, 'id' | 'created_at'> & {
    id?: string;
    created_at?: string;
  }
): Promise<{ ok: boolean; data?: AssetVersionHistoryEntry; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const nextEntry: AssetVersionHistoryEntry = normalizeAssetVersionRow({
    ...entry,
    id: entry.id || crypto.randomUUID(),
    created_at: entry.created_at || new Date().toISOString(),
  });

  try {
    await checkSchemaStatus();
    if (isTableAvailableInLiveDb('asset_version_history')) {
      const { data, error } = await supabase
        .from('asset_version_history')
        .insert({
          id: isUuidString(nextEntry.id) ? nextEntry.id : crypto.randomUUID(),
          target_type: nextEntry.target_type,
          target_id: nextEntry.target_id,
          section_key: nextEntry.section_key || null,
          slot_key: nextEntry.slot_key || null,
          title: nextEntry.title,
          previous_url: nextEntry.previous_url,
          new_url: nextEntry.new_url,
          source_type: nextEntry.source_type,
          ai_model: nextEntry.ai_model || null,
          aspect_ratio: nextEntry.aspect_ratio || null,
          dimensions_label: nextEntry.dimensions_label || null,
          changed_by: nextEntry.changed_by || null,
          notes: nextEntry.notes || null,
          created_at: nextEntry.created_at,
        })
        .select('*')
        .maybeSingle();

      if (!error && data) {
        return { ok: true, data: normalizeAssetVersionRow(data as Record<string, unknown>) };
      }
      if (
        error &&
        (error.code === 'PGRST205' ||
          error.message.toLowerCase().includes('could not find the table'))
      ) {
        markTableMissingInLiveDb('asset_version_history');
      }
    }

    const existing = await fetchAssetVersionHistory(60);
    const updated = appendAssetVersionHistory(existing, nextEntry, 60);
    const kvSave = await supabase
      .from('site_settings')
      .upsert(
        {
          setting_key: ASSET_VERSION_HISTORY_KV_KEY,
          setting_value: updated,
          is_public: false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      )
      .select('setting_key')
      .maybeSingle();

    if (kvSave.error || !kvSave.data) {
      return {
        ok: false,
        error: kvSave.error?.message || 'Unable to record visual asset version snapshot.',
      };
    }
    return { ok: true, data: nextEntry };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to record asset version history.',
    };
  }
}

export async function restoreAssetVersionSnapshot(
  entry: AssetVersionHistoryEntry,
  targetUrl: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanTargetUrl = (targetUrl || '').trim();
  if (!cleanTargetUrl) {
    return { ok: false, error: 'Selected version does not contain a valid visual URL.' };
  }

  if (entry.target_type === 'section_media') {
    const sections = await fetchAllWebsiteSectionMediaAdmin(true);
    const current = sections.find((m) => m.id === entry.target_id);
    if (!current) {
      return { ok: false, error: 'Target section media record no longer exists.' };
    }
    const saveRes = await saveWebsiteSectionMedia({
      ...current,
      media_url: cleanTargetUrl,
      thumbnail_url: current.media_type === 'image' ? cleanTargetUrl : current.thumbnail_url,
      version_number: (current.version_number || 1) + 1,
    });
    if (!saveRes.ok) return { ok: false, error: saveRes.error };

    await recordAssetVersionSnapshot({
      target_type: 'section_media',
      target_id: current.id,
      section_key: current.section_key,
      slot_key: current.slot_key,
      title: current.title,
      previous_url: current.media_url,
      new_url: cleanTargetUrl,
      source_type: 'restored',
      aspect_ratio: current.aspect_ratio || null,
      notes: `Restored from version ${entry.id}`,
    });
    return { ok: true };
  }

  if (entry.target_type === 'asset_library') {
    const assets = await fetchAllGlobalMediaAssetsAdmin(true);
    const current = assets.find((a) => a.id === entry.target_id);
    if (!current) {
      return { ok: false, error: 'Target asset library item no longer exists.' };
    }
    const saveRes = await saveGlobalMediaAssetMetadata({
      ...current,
      public_url: cleanTargetUrl,
      storage_path: current.storage_path || cleanTargetUrl,
      version_number: (current.version_number || 1) + 1,
    });
    if (!saveRes.ok) return { ok: false, error: saveRes.error };

    await recordAssetVersionSnapshot({
      target_type: 'asset_library',
      target_id: current.id,
      section_key: current.section_key,
      title: current.title,
      previous_url: current.public_url || '',
      new_url: cleanTargetUrl,
      source_type: 'restored',
      notes: `Restored from version ${entry.id}`,
    });
    return { ok: true };
  }

  if (entry.target_type === 'project') {
    const res = await executeAdaptiveUpsert(
      'projects',
      { id: entry.target_id, cover_image: cleanTargetUrl },
      entry.target_id
    );
    if (!res.success) return { ok: false, error: res.error };
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('projects', 'update');
    return { ok: true };
  }

  if (entry.target_type === 'service') {
    const res = await executeAdaptiveUpsert(
      'services',
      { id: entry.target_id, cover_image: cleanTargetUrl },
      entry.target_id
    );
    if (!res.success) return { ok: false, error: res.error };
    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('services', 'update');
    return { ok: true };
  }

  return { ok: false, error: 'Unsupported version target type.' };
}

export async function populateOfficialAgencyContentToSupabase(): Promise<{
  success: boolean;
  error?: string;
  counts: {
    services: number;
    skillCategories: number;
    skills: number;
    departments: number;
    faqs: number;
    developmentSections?: number;
    solutions?: number;
    experienceMilestones?: number;
    achievements?: number;
  };
}> {
  const counts = {
    services: 0,
    skillCategories: 0,
    skills: 0,
    departments: 0,
    faqs: 0,
    developmentSections: 0,
    solutions: 0,
    experienceMilestones: 0,
    achievements: 0,
  };

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      error: 'Supabase client is not configured.',
      counts,
    };
  }

  try {
    const [
      { data: existingServices },
      { data: existingSkillCats },
      { data: existingSkills },
      { data: existingDepts },
      { data: existingFaqs },
      { data: existingFaqCats },
      { data: existingDevSections },
      { data: existingSolutions },
      { data: existingExperience },
      { data: existingAchievements },
    ] = await Promise.all([
      supabase.from('services').select('id, slug'),
      supabase.from('skill_categories').select('id, slug'),
      supabase.from('skills').select('id, slug'),
      supabase.from('departments').select('id, slug'),
      supabase.from('faqs').select('id, question'),
      supabase.from('faq_categories').select('id, slug').limit(10),
      supabase.from('development_sections').select('id, slug'),
      supabase.from('agency_solutions').select('id, slug'),
      supabase.from('experience_milestones').select('id, title'),
      supabase.from('achievements').select('id, title'),
    ]);

    const svcIdBySlug = new Map(
      (existingServices || []).map((r: { id: string; slug: string }) => [r.slug, r.id])
    );
    const catIdBySlug = new Map(
      (existingSkillCats || []).map((r: { id: string; slug: string }) => [r.slug, r.id])
    );
    const skillIdBySlug = new Map(
      (existingSkills || []).map((r: { id: string; slug: string }) => [r.slug, r.id])
    );
    const deptIdBySlug = new Map(
      (existingDepts || []).map((r: { id: string; slug: string }) => [r.slug, r.id])
    );
    const faqIdByQuestion = new Map(
      (existingFaqs || []).map((r: { id: string; question: string }) => [
        r.question.trim().toLowerCase(),
        r.id,
      ])
    );
    const devIdBySlug = new Map(
      (existingDevSections || []).map((r: { id: string; slug: string }) => [r.slug, r.id])
    );
    const solIdBySlug = new Map(
      (existingSolutions || []).map((r: { id: string; slug: string }) => [r.slug, r.id])
    );
    const expIdByTitle = new Map(
      (existingExperience || []).map((r: { id: string; title: string }) => [
        r.title.trim().toLowerCase(),
        r.id,
      ])
    );
    const achIdByTitle = new Map(
      (existingAchievements || []).map((r: { id: string; title: string }) => [
        r.title.trim().toLowerCase(),
        r.id,
      ])
    );
    const defaultFaqCategoryId =
      existingFaqCats && existingFaqCats.length > 0 ? existingFaqCats[0].id : null;

    // 1. Services — insert missing official services without clobbering existing admin customizations
    for (const svc of BASELINE_SERVICES) {
      if (svcIdBySlug.has(svc.slug)) continue;
      const res = await executeAdaptiveUpsert('services', {
        category_id: null,
        category_label: svc.category_label,
        name: svc.name,
        slug: svc.slug,
        tagline: svc.tagline,
        short_description: svc.short_description,
        detailed_description: svc.detailed_description,
        icon_name: svc.icon_name,
        cover_image: svc.cover_image || null,
        video_url: svc.video_url || null,
        deliverables: svc.deliverables || [],
        client_benefits: svc.client_benefits || [],
        project_examples: svc.project_examples || [],
        starting_price: svc.starting_price || 'Custom Quote',
        delivery_estimate: svc.delivery_estimate || '1–3 Weeks',
        technologies: svc.technologies || [],
        process_steps: svc.process_steps || [],
        cta_label: svc.cta_label || 'Book This Service',
        cta_href: svc.cta_href || '/order',
        display_order: svc.display_order,
        is_featured: svc.is_featured,
        is_published: svc.is_published,
      });
      if (res.success) {
        counts.services += 1;
        if (res.data?.id) svcIdBySlug.set(svc.slug, String(res.data.id));
      }
    }

    // 2. Skill Categories (15 official categories)
    const baselineCatSlugById = new Map(
      BASELINE_SKILL_CATEGORIES.map((c) => [c.id, c.slug])
    );
    for (const cat of BASELINE_SKILL_CATEGORIES) {
      if (catIdBySlug.has(cat.slug)) continue;
      const res = await executeAdaptiveUpsert('skill_categories', {
        name: cat.name,
        slug: cat.slug,
        description: cat.description || '',
        display_order: cat.display_order,
        is_published: cat.is_published,
      });
      if (res.success) {
        counts.skillCategories += 1;
        if (res.data?.id) catIdBySlug.set(cat.slug, String(res.data.id));
      }
    }

    // 3. All 56 Skills mapped to their resolved category UUIDs
    for (const sk of BASELINE_SKILLS) {
      if (skillIdBySlug.has(sk.slug)) continue;
      const catSlug = sk.category_id
        ? baselineCatSlugById.get(sk.category_id)
        : undefined;
      const resolvedCatId = (catSlug ? catIdBySlug.get(catSlug) : null) || null;
      const res = await executeAdaptiveUpsert('skills', {
        category_id: resolvedCatId,
        category_name: sk.category_name,
        name: sk.name,
        slug: sk.slug,
        icon: sk.icon,
        icon_provider: sk.icon_provider,
        icon_key: sk.icon_key,
        description: sk.description || '',
        learning_status: sk.learning_status,
        level_label: sk.level_label || sk.learning_status,
        assigned_members: sk.assigned_members || [],
        related_projects: sk.related_projects || [],
        orbit_ring: sk.orbit_ring || 1,
        orbit_angle: sk.orbit_angle || 0,
        orbit_speed: sk.orbit_speed || 0.7,
        display_order: sk.display_order,
        is_featured: sk.is_featured,
        is_published: sk.is_published,
      });
      if (res.success) counts.skills += 1;
    }

    // 4. Departments (4 divisions)
    for (const dept of BASELINE_DEPARTMENTS) {
      if (deptIdBySlug.has(dept.slug)) continue;
      const res = await executeAdaptiveUpsert('departments', {
        name: dept.name,
        slug: dept.slug,
        description: dept.description,
        active_focus: dept.active_focus || '',
        technologies: dept.technologies || [],
        capabilities: dept.capabilities || [],
        display_order: dept.display_order,
        is_published: dept.is_published,
      });
      if (res.success) counts.departments += 1;
    }

    // 5. FAQs
    for (const faq of BASELINE_FAQS) {
      if (faqIdByQuestion.has(faq.question.trim().toLowerCase())) continue;
      const res = await executeAdaptiveUpsert('faqs', {
        category_id: defaultFaqCategoryId,
        question: faq.question,
        answer: faq.answer,
        display_order: faq.display_order,
        is_published: faq.is_published,
      });
      if (res.success) counts.faqs += 1;
    }

    // 6. Development Sections
    for (const devSec of BASELINE_DEVELOPMENT_SECTIONS) {
      if (devIdBySlug.has(devSec.slug)) continue;
      const res = await executeAdaptiveUpsert('development_sections', {
        title: devSec.title,
        slug: devSec.slug,
        short_description: devSec.short_description,
        full_description: devSec.full_description || '',
        icon: devSec.icon || 'Code2',
        image_url: devSec.image_url || null,
        technologies: devSec.technologies || [],
        highlights: devSec.highlights || [],
        display_order: devSec.display_order,
        is_published: devSec.is_published,
      });
      if (res.success) counts.developmentSections += 1;
    }

    // 7. Business Solutions
    for (const sol of BASELINE_SOLUTIONS) {
      if (solIdBySlug.has(sol.slug)) continue;
      const res = await executeAdaptiveUpsert('agency_solutions', {
        title: sol.title,
        slug: sol.slug,
        department: sol.department,
        specialist_name: sol.specialist_name,
        target_audience: sol.target_audience || sol.specialist_name,
        tagline: sol.tagline,
        summary: sol.summary,
        description: sol.description || sol.summary,
        problem_solved: sol.problem_solved,
        deliverables: sol.deliverables || [],
        key_deliverables: sol.key_deliverables || sol.deliverables || [],
        technologies: sol.technologies || [],
        icon_name: sol.icon_name || 'Layers',
        cover_image: sol.cover_image || null,
        cta_label: sol.cta_label || 'Order This Solution',
        display_order: sol.display_order,
        is_featured: sol.is_featured,
        is_published: sol.is_published,
      });
      if (res.success) counts.solutions += 1;
    }

    // 8. Experience Milestones (Honest chronological evolution — zero fabricated years)
    for (const exp of BASELINE_EXPERIENCE_MILESTONES) {
      if (expIdByTitle.has(exp.title.trim().toLowerCase())) continue;
      const res = await executeAdaptiveUpsert('experience_milestones', {
        title: exp.title,
        period_label: exp.period_label,
        category: exp.category,
        description: exp.description,
        icon: exp.icon || 'Compass',
        image_url: exp.image_url || null,
        display_order: exp.display_order,
        is_published: exp.is_published,
      });
      if (res.success) counts.experienceMilestones += 1;
    }

    // 9. Verified Technical Achievements (zero fabricated awards)
    for (const ach of BASELINE_ACHIEVEMENTS) {
      if (achIdByTitle.has(ach.title.trim().toLowerCase())) continue;
      const res = await executeAdaptiveUpsert('achievements', {
        title: ach.title,
        category: ach.category,
        metric_label: ach.metric_label || null,
        date_label: ach.date_label || null,
        description: ach.description,
        icon: ach.icon || 'Award',
        is_verified: ach.is_verified,
        display_order: ach.display_order,
        is_published: ach.is_published,
      });
      if (res.success) counts.achievements += 1;
    }

    // Note: Intentionally NEVER seeds fabricated records into `certificates`.

    const { data: currentRow } = await supabase
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'global_site_settings')
      .maybeSingle();
    const existingVal =
      currentRow?.setting_value && typeof currentRow.setting_value === 'object'
        ? (currentRow.setting_value as Record<string, unknown>)
        : {};
    const mergedWebsiteContent = resolveWebsiteContent({
      website_content: existingVal.website_content as Partial<SiteSettings['website_content']>,
    } as SiteSettings);

    await saveAdaptiveSiteSettings({
      website_content: mergedWebsiteContent,
      updated_at: new Date().toISOString(),
    });

    invalidateQueryCache('public_bundle');
    broadcastCmsUpdate('site_settings', 'update');

    return {
      success: true,
      counts,
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to populate official agency content to Supabase.',
      counts,
    };
  }
}



