import type {
  AssetLibraryItem,
  Department,
  Project,
  PromotionalAd,
  Service,
  SiteSettings,
  TeamMember,
  WebsiteMediaSectionKey,
  WebsiteSectionMedia,
} from '../types/database';
import type { AboutAgencyCmsDocument } from './aboutAgencyCms';
import { resolveEffectiveAdFormat } from './adsManager';
import { isRemovedDemoAssetPath } from '../data/optimizedMediaManifest';
import { sanitizeImageSrc } from './svgSanitizer';

/* ============================================================================
   CANONICAL ASSET CATEGORIES, AI MODELS & BRAND PROMPT DEFINITIONS
   ============================================================================ */

export const VISUAL_ASSET_CATEGORIES = [
  'Hero Images',
  'Service Images',
  'Project Images',
  'Team Images',
  'Department Images',
  'Graphic Design',
  'Promotional Posters',
  'Background Graphics',
  'Videos',
  'Icons & SVGs',
] as const;

export type VisualAssetCategory = (typeof VISUAL_ASSET_CATEGORIES)[number];

export const AI_VISUAL_PROMPT_CATEGORIES = [
  'Software Development',
  '3D & Game Development',
  'AI & Technology',
  'Graphic Design & Branding',
  'UI/UX Systems',
  'Promotional Graphics',
  'Section Backgrounds',
] as const;

export type AiVisualPromptCategory = (typeof AI_VISUAL_PROMPT_CATEGORIES)[number];

export const AI_VISUAL_MODEL_IDS = [
  'gemini-nano-banana-3',
  'gemini-3.1-flash-lite-image',
  'gemini-3-pro-image',
] as const;

export type AiVisualModelId = (typeof AI_VISUAL_MODEL_IDS)[number];

export interface AiVisualModelInfo {
  id: AiVisualModelId;
  label: string;
  tierLabel: string;
  description: string;
  supportsEditing: boolean;
}

export const AI_VISUAL_MODELS: readonly AiVisualModelInfo[] = [
  {
    id: 'gemini-nano-banana-3',
    label: 'NITROX Studio Render',
    tierLabel: 'Primary Studio Engine',
    description: 'High-craft studio renders for flagship hero banners, 3D tech scenes, and brand visuals.',
    supportsEditing: true,
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'NITROX Rapid Concept',
    tierLabel: 'Fast Iteration',
    description: 'Fast visual drafts for service cards, promotional concepts, and layout backgrounds.',
    supportsEditing: false,
  },
  {
    id: 'gemini-3-pro-image',
    label: 'NITROX Precision Edit',
    tierLabel: 'Advanced Refinement',
    description: 'Precision visual editing and refinement guided by a reference asset.',
    supportsEditing: true,
  },
] as const;

export const STUDIO_SECTION_DEFAULT_VISUALS: Partial<Record<WebsiteMediaSectionKey, string>> = {
  homepage_hero: '/assets/agency/hero-backdrop.jpg',
  about_agency: '/assets/agency/about-agency.jpg',
  why_nitrox: '/assets/agency/robotics-cloud-network.jpg',
  contact_section: '/assets/agency/uiux-brand-design.jpg',
};

export const STUDIO_SLOT_DEFAULT_VISUALS: Record<string, string> = {
  'homepage_hero:primary': '/assets/agency/hero-backdrop.jpg',
  'about_agency:primary': '/assets/agency/about-agency.jpg',
  'about_agency:working_process': '/assets/agency/working-process.jpg',
  'why_nitrox:primary': '/assets/agency/robotics-cloud-network.jpg',
  'why_nitrox:development_hero': '/assets/agency/working-process.jpg',
  'why_nitrox:tech_ecosystem': '/assets/agency/tech-ecosystem.jpg',
  'why_nitrox:solutions_hero': '/assets/agency/business-solutions.jpg',
  'why_nitrox:experience_hero': '/assets/agency/experience-milestones.jpg',
  'why_nitrox:certificates_hero': '/assets/agency/credentials-vault.jpg',
  'contact_section:primary': '/assets/agency/uiux-brand-design.jpg',
};

export const STUDIO_CURATED_SECTION_MEDIA: WebsiteSectionMedia[] = [
  {
    id: 'wsm-studio-hero-backdrop',
    section_key: 'homepage_hero',
    slot_key: 'primary',
    title: 'NITROX Homepage Hero Architectural Backdrop',
    description: 'Royal blue and deep navy architectural studio backdrop for the homepage hero section.',
    alt_text: 'NITROX Technology architectural hero grid backdrop',
    media_type: 'image',
    media_url: '/assets/agency/hero-backdrop.jpg',
    thumbnail_url: '/assets/agency/hero-backdrop.jpg',
    bucket_name: 'website-media',
    storage_path: 'hero/hero-backdrop.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 210000,
    is_published: true,
    is_primary: true,
    display_order: 1,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-about-agency',
    section_key: 'about_agency',
    slot_key: 'primary',
    title: 'NITROX Technology Agency Overview Visual',
    description: 'Multidisciplinary studio collaboration and multi-department engineering showcase visual.',
    alt_text: 'NITROX Technology four-department digital engineering studio showcase',
    media_type: 'image',
    media_url: '/assets/agency/about-agency.jpg',
    thumbnail_url: '/assets/agency/about-agency.jpg',
    bucket_name: 'website-media',
    storage_path: 'about/about-agency.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 220000,
    is_published: true,
    is_primary: true,
    display_order: 1,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-working-process',
    section_key: 'about_agency',
    slot_key: 'working_process',
    title: 'Our Working Process Pipeline Visual',
    description: '7-stage engineering delivery workflow graphic displayed in About & Working Process.',
    alt_text: 'NITROX Technology structured 7-stage engineering workflow visual',
    media_type: 'image',
    media_url: '/assets/agency/working-process.jpg',
    thumbnail_url: '/assets/agency/working-process.jpg',
    bucket_name: 'website-media',
    storage_path: 'about/working-process.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 195000,
    is_published: true,
    is_primary: false,
    display_order: 2,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-development-hero',
    section_key: 'why_nitrox',
    slot_key: 'development_hero',
    title: 'Development Workflow Header Visual',
    description: 'Architectural workflow banner for the /development engineering lifecycle page.',
    alt_text: 'NITROX Technology engineering lifecycle pipeline visual',
    media_type: 'image',
    media_url: '/assets/agency/working-process.jpg',
    thumbnail_url: '/assets/agency/working-process.jpg',
    bucket_name: 'website-media',
    storage_path: 'sections/development-hero.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 195000,
    is_published: true,
    is_primary: false,
    display_order: 2,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-tech-ecosystem',
    section_key: 'why_nitrox',
    slot_key: 'tech_ecosystem',
    title: 'Technology & Tools Ecosystem Banner',
    description: 'Abstract cloud infrastructure, TypeScript, database, and design engine visual for /skills.',
    alt_text: 'NITROX Technology software, cloud, and 3D tools ecosystem visual',
    media_type: 'image',
    media_url: '/assets/agency/tech-ecosystem.jpg',
    thumbnail_url: '/assets/agency/tech-ecosystem.jpg',
    bucket_name: 'website-media',
    storage_path: 'sections/tech-ecosystem.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 205000,
    is_published: true,
    is_primary: false,
    display_order: 3,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-solutions-hero',
    section_key: 'why_nitrox',
    slot_key: 'solutions_hero',
    title: 'Turnkey Business Solutions Banner',
    description: 'Modular product delivery and cross-department architecture backdrop for /solutions.',
    alt_text: 'NITROX Technology turnkey digital business solutions showcase visual',
    media_type: 'image',
    media_url: '/assets/agency/business-solutions.jpg',
    thumbnail_url: '/assets/agency/business-solutions.jpg',
    bucket_name: 'website-media',
    storage_path: 'sections/business-solutions.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 200000,
    is_published: true,
    is_primary: false,
    display_order: 4,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-experience-hero',
    section_key: 'why_nitrox',
    slot_key: 'experience_hero',
    title: 'Experience & Milestones Header Visual',
    description: 'Chronological engineering progression visual for /experience.',
    alt_text: 'NITROX Technology engineering milestones and timeline visual',
    media_type: 'image',
    media_url: '/assets/agency/experience-milestones.jpg',
    thumbnail_url: '/assets/agency/experience-milestones.jpg',
    bucket_name: 'website-media',
    storage_path: 'sections/experience-milestones.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 198000,
    is_published: true,
    is_primary: false,
    display_order: 5,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  {
    id: 'wsm-studio-certificates-hero',
    section_key: 'why_nitrox',
    slot_key: 'certificates_hero',
    title: 'Certificates & Credentials Vault Banner',
    description: 'Verified credentials vault graphic for /certificates.',
    alt_text: 'NITROX Technology verified credentials and certificates vault visual',
    media_type: 'image',
    media_url: '/assets/agency/credentials-vault.jpg',
    thumbnail_url: '/assets/agency/credentials-vault.jpg',
    bucket_name: 'website-media',
    storage_path: 'sections/credentials-vault.jpg',
    mime_type: 'image/jpeg',
    file_size_bytes: 192000,
    is_published: true,
    is_primary: false,
    display_order: 6,
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
];

export function resolveStudioDisciplineVisualForService(
  service: Pick<Service, 'name'> & Partial<Pick<Service, 'slug' | 'category_label' | 'short_description'>>
): string {
  const haystack = `${service.slug || ''} ${service.name || ''} ${service.category_label || ''} ${service.short_description || ''}`.toLowerCase();
  if (/3d|game|shader|animation|modeling|unreal|unity|godot/.test(haystack)) {
    return '/assets/agency/3d-game-studio.jpg';
  }
  if (/ai|machine.?learning|neural|llm|automation/.test(haystack)) {
    return '/assets/agency/ai-neural-compute.jpg';
  }
  if (/robot|embedded|cloud|network|cyber|security|devops|infrastructure/.test(haystack)) {
    return '/assets/agency/robotics-cloud-network.jpg';
  }
  if (/database|postgres|sql|backend|api/.test(haystack)) {
    return '/assets/agency/tech-ecosystem.jpg';
  }
  if (/seo|marketing|growth|analytics|campaign/.test(haystack)) {
    return '/assets/agency/business-solutions.jpg';
  }
  if (/ui\/ux|ui-ux|graphic|brand|video|motion/.test(haystack)) {
    return '/assets/agency/uiux-brand-design.jpg';
  }
  if (/android|mobile|pwa/.test(haystack)) {
    return '/assets/agency/working-process.jpg';
  }
  return '/assets/agency/software-engineering.jpg';
}

export const SUPPORTED_VISUAL_ASPECT_RATIOS = [
  '16:9',
  '4:5',
  '9:16',
  '1:1',
  '3:2',
  '2:3',
  '4:3',
] as const;

export type VisualAspectRatio = (typeof SUPPORTED_VISUAL_ASPECT_RATIOS)[number];

export const ASPECT_RATIO_RESOLUTION_MAP: Record<VisualAspectRatio, string> = {
  '16:9': '1920×1080 (Landscape Widescreen)',
  '4:5': '1080×1350 (Portrait Card / Poster)',
  '9:16': '1080×1920 (Vertical Story / Mobile)',
  '1:1': '1080×1080 (Square Showcase)',
  '3:2': '1200×800 (Editorial Frame)',
  '2:3': '1000×1500 (Tall Editorial)',
  '4:3': '1200×900 (Showcase Card)',
};

export interface VisualAuditItem {
  id: string;
  pageName: string;
  sectionName: string;
  sectionKey: WebsiteMediaSectionKey;
  slotKey: string;
  assetCategory: VisualAssetCategory;
  aiPromptCategory: AiVisualPromptCategory;
  recommendedImageType: string;
  requiredAspectRatio: VisualAspectRatio;
  recommendedResolution: string;
  currentUrl: string;
  currentStatus: 'ready' | 'missing' | 'external' | 'manual_photo_only';
  replacementPriority: 'high' | 'medium' | 'low';
  aiAllowed: boolean;
  suggestedPrompt: string;
  entityType?: 'section' | 'project' | 'service' | 'department' | 'team_member' | 'ad';
  entityId?: string;
}

export interface VisualAuditSummary {
  totalSlots: number;
  readyCount: number;
  missingCount: number;
  manualOnlyMissingCount: number;
  highPriorityMissing: number;
  coveragePercent: number;
  byPage: Array<{
    pageName: string;
    total: number;
    ready: number;
    missing: number;
  }>;
}

export interface AssetVersionHistoryEntry {
  id: string;
  target_type: 'section_media' | 'asset_library' | 'project' | 'service';
  target_id: string;
  section_key?: WebsiteMediaSectionKey | string | null;
  slot_key?: string | null;
  title: string;
  previous_url: string;
  new_url: string;
  source_type: 'uploaded' | 'ai_generated' | 'manual_url' | 'restored';
  ai_model?: string | null;
  aspect_ratio?: string | null;
  dimensions_label?: string | null;
  changed_by?: string | null;
  notes?: string | null;
  created_at: string;
}

function cleanUsableUrl(raw?: string | null): string {
  const clean = sanitizeImageSrc(raw);
  if (!clean || isRemovedDemoAssetPath(clean)) return '';
  return clean;
}

function isMediaItemUsable(item: WebsiteSectionMedia): boolean {
  return (
    item.is_published !== false &&
    item.is_deleted !== true &&
    Boolean(cleanUsableUrl(item.media_url))
  );
}

/**
 * Generates an on-brand NITROX visual generation prompt matching Royal Blue (#164BFF),
 * Neon Lime (#B7FF00), Deep Navy (#050814), and crisp White commercial standards.
 */
export function buildNitroxVisualPrompt(params: {
  subject: string;
  category: AiVisualPromptCategory;
  aspectRatio?: VisualAspectRatio;
  extraNotes?: string;
}): string {
  const { subject, category, aspectRatio = '16:9', extraNotes } = params;

  const categoryDirective: Record<AiVisualPromptCategory, string> = {
    'Software Development':
      'architectural software engineering visualization, translucent modular SaaS dashboards, database topology nodes, cloud server racks with sharp studio rim lighting',
    '3D & Game Development':
      'high-precision 3D real-time rendering workstation, volumetric lighting, hard-surface industrial 3D geometry and interactive game engine scene composition',
    'AI & Technology':
      'clean isometric neural compute nodes, luminous fiber-optic data highways, autonomous hardware architecture on deep obsidian glass',
    'Graphic Design & Branding':
      'modern Swiss-inspired commercial graphic design showcase, crisp geometric typography plates, tactile matte print and digital brand identity layout',
    'UI/UX Systems':
      'clean product design system interface frames floating in angled studio perspective, crisp hierarchy, sharp glass surfaces, zero clutter',
    'Promotional Graphics':
      'editorial technology agency promotional artwork, bold geometric contrast, sharp studio spotlighting, crisp uncluttered composition',
    'Section Backgrounds':
      'minimal dark atmospheric architectural grid texture, deep navy matte surface with subtle royal blue volumetric glow and sharp geometric horizon lines',
  };

  const orientationHint =
    aspectRatio === '9:16' || aspectRatio === '4:5'
      ? 'vertical studio composition with generous safe breathing room around margins'
      : aspectRatio === '1:1'
      ? 'balanced centered square composition'
      : 'wide cinematic studio framing';

  const parts = [
    `Original NITROX Technology brand visual for "${subject.trim() || 'Digital Engineering Platform'}".`,
    categoryDirective[category],
    'Color system: strictly deep navy black (#050814) primary surface, royal cobalt blue (#164BFF) directional lighting, crisp neon lime (#B7FF00) precision accent highlights, and clean pure white specular detail.',
    orientationHint + '.',
    'Photorealistic commercial studio rendering, crisp edges, ultra-clean composition, NO embedded text or watermarks, NO human faces or stock people, NO cluttered purple/magenta gradients.',
  ];

  if (extraNotes && extraNotes.trim()) {
    parts.push(`Additional specification: ${extraNotes.trim()}`);
  }

  return parts.join(' ');
}

/**
 * Classifies an AssetLibraryItem into one of the 10 canonical Asset Library categories.
 */
export function resolveCanonicalAssetCategory(
  item: Pick<AssetLibraryItem, 'asset_category' | 'category' | 'folder' | 'section_key' | 'mime_type' | 'file_name' | 'public_url'>
): VisualAssetCategory {
  if (
    item.asset_category &&
    (VISUAL_ASSET_CATEGORIES as readonly string[]).includes(item.asset_category)
  ) {
    return item.asset_category as VisualAssetCategory;
  }

  const mime = (item.mime_type || '').toLowerCase();
  const file = `${item.file_name || ''} ${item.public_url || ''}`.toLowerCase();
  const folder = (item.folder || item.category || '').toLowerCase();
  const sec = (item.section_key || '').toLowerCase();

  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)(\?|$)/.test(file)) {
    return 'Videos';
  }
  if (mime === 'image/svg+xml' || /\.svg(\?|$)/.test(file) || folder.includes('icon')) {
    return 'Icons & SVGs';
  }
  if (sec === 'homepage_hero' || sec === 'robot_showcase' || folder === 'hero') {
    return 'Hero Images';
  }
  if (sec === 'our_services' || folder === 'services') {
    return 'Service Images';
  }
  if (sec === 'featured_projects' || folder === 'projects') {
    return 'Project Images';
  }
  if (sec === 'teams' || folder === 'team') {
    return 'Team Images';
  }
  if (folder.includes('department') || sec === 'about_agency') {
    return 'Department Images';
  }
  if (folder.includes('promo') || folder.includes('poster') || folder.includes('ad')) {
    return 'Promotional Posters';
  }
  if (folder.includes('graphic') || folder.includes('brand')) {
    return 'Graphic Design';
  }
  if (folder.includes('background') || sec === 'why_nitrox' || sec === 'client_reviews' || sec === 'contact_section') {
    return 'Background Graphics';
  }
  return 'Graphic Design';
}

/* ============================================================================
   AUTOMATIC WEBSITE VISUAL AUDIT ENGINE
   Inspects real CMS pages, sections, projects, services, departments, and ads.
   NEVER invents fake projects, testimonials, team members, or AI portraits.
   ============================================================================ */

export interface WebsiteVisualAuditInput {
  settings?: SiteSettings | null;
  aboutAgencyCms?: AboutAgencyCmsDocument | null;
  sectionMedia?: WebsiteSectionMedia[];
  projects?: Project[];
  services?: Service[];
  departments?: Department[];
  teamMembers?: TeamMember[];
  promotionalAds?: PromotionalAd[];
}

export function buildWebsiteVisualAuditManifest(
  input: WebsiteVisualAuditInput
): VisualAuditItem[] {
  const sectionMedia = (input.sectionMedia || []).filter(isMediaItemUsable);
  const manifest: VisualAuditItem[] = [];

  const findSlotMedia = (sectionKey: WebsiteMediaSectionKey, slotKey = 'primary'): string => {
    const exact = sectionMedia.find(
      (m) => m.section_key === sectionKey && (m.slot_key || 'primary') === slotKey
    );
    if (exact) return cleanUsableUrl(exact.media_url);
    if (slotKey === 'primary') {
      const anyPrimary = sectionMedia.find((m) => m.section_key === sectionKey && m.is_primary);
      if (anyPrimary) return cleanUsableUrl(anyPrimary.media_url);
      const first = sectionMedia.find((m) => m.section_key === sectionKey);
      if (first) return cleanUsableUrl(first.media_url);
    }
    return '';
  };

  // 1. Core Homepage & Shared Sections
  const heroUrl = findSlotMedia('homepage_hero', 'primary');
  manifest.push({
    id: 'audit-section-homepage_hero',
    pageName: 'Home Page',
    sectionName: '01. Homepage Hero Backdrop',
    sectionKey: 'homepage_hero',
    slotKey: 'primary',
    assetCategory: 'Hero Images',
    aiPromptCategory: 'Section Backgrounds',
    recommendedImageType: 'Architectural WebP/PNG Backdrop',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1920×1080',
    currentUrl: heroUrl,
    currentStatus: heroUrl ? 'ready' : 'missing',
    replacementPriority: 'medium',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Technology Homepage Architectural Hero Backdrop',
      category: 'Section Backgrounds',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'homepage_hero',
  });

  const robotUrl =
    findSlotMedia('robot_showcase', 'primary') || cleanUsableUrl(input.settings?.hero_image_url);
  manifest.push({
    id: 'audit-section-robot_showcase',
    pageName: 'Home Page',
    sectionName: '02. Robot & Division Spotlight Visual',
    sectionKey: 'robot_showcase',
    slotKey: 'primary',
    assetCategory: 'Hero Images',
    aiPromptCategory: 'AI & Technology',
    recommendedImageType: '3D Humanoid / Robotics Tech Render',
    requiredAspectRatio: '4:5',
    recommendedResolution: '1080×1350',
    currentUrl: robotUrl,
    currentStatus: robotUrl ? 'ready' : 'missing',
    replacementPriority: 'high',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'Futuristic NITROX AI Robotic Engineering Core Sculpture',
      category: 'AI & Technology',
      aspectRatio: '4:5',
    }),
    entityType: 'section',
    entityId: 'robot_showcase',
  });

  const aboutUrl =
    cleanUsableUrl(input.aboutAgencyCms?.published_content?.showcase_image?.url) ||
    findSlotMedia('about_agency', 'primary');
  manifest.push({
    id: 'audit-section-about_agency',
    pageName: 'Home Page & About',
    sectionName: '03. About Agency Showcase Panel',
    sectionKey: 'about_agency',
    slotKey: 'primary',
    assetCategory: 'Department Images',
    aiPromptCategory: 'Software Development',
    recommendedImageType: 'Wide Agency Architecture Visual',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1280×720',
    currentUrl: aboutUrl,
    currentStatus: aboutUrl ? 'ready' : 'missing',
    replacementPriority: 'high',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Technology Multi-Department Engineering Lab & Systems Architecture',
      category: 'Software Development',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'about_agency',
  });

  const whyUrl = findSlotMedia('why_nitrox', 'primary');
  manifest.push({
    id: 'audit-section-why_nitrox',
    pageName: 'Home Page',
    sectionName: '04. Why NITROX Technology Graphic',
    sectionKey: 'why_nitrox',
    slotKey: 'primary',
    assetCategory: 'Background Graphics',
    aiPromptCategory: 'Section Backgrounds',
    recommendedImageType: 'Security & Architecture Accent Visual',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1200×675',
    currentUrl: whyUrl,
    currentStatus: whyUrl ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'Zero-Trust Cybersecurity & Engineering Quality Pillars Visual',
      category: 'Section Backgrounds',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'why_nitrox',
  });

  const teamBannerUrl = findSlotMedia('teams', 'banner');
  manifest.push({
    id: 'audit-section-teams_banner',
    pageName: 'Home Page & Our Teams',
    sectionName: '05. Teams Section Architectural Banner',
    sectionKey: 'teams',
    slotKey: 'banner',
    assetCategory: 'Team Images',
    aiPromptCategory: 'Section Backgrounds',
    recommendedImageType: 'Non-Portrait Department Banner Graphic',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1200×675',
    currentUrl: teamBannerUrl,
    currentStatus: teamBannerUrl ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'Four-Department Agency Synergy Abstract Geometric Banner',
      category: 'Section Backgrounds',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'teams',
  });

  // Real Team Member Portraits: strictly manual real-person photography only (AI generation disabled)
  for (const member of input.teamMembers || []) {
    if (!member.is_published) continue;
    const avatarUrl = cleanUsableUrl(member.avatar_url);
    manifest.push({
      id: `audit-team-member-${member.id}`,
      pageName: 'Our Teams',
      sectionName: `Specialist Portrait: ${member.full_name}`,
      sectionKey: 'teams',
      slotKey: `member_${member.specialist_slug || member.id}`,
      assetCategory: 'Team Images',
      aiPromptCategory: 'Graphic Design & Branding',
      recommendedImageType: 'Real Member Portrait Photo (Manual Upload Only)',
      requiredAspectRatio: '1:1',
      recommendedResolution: '800×800',
      currentUrl: avatarUrl,
      currentStatus: avatarUrl ? 'ready' : 'manual_photo_only',
      replacementPriority: 'medium',
      aiAllowed: false,
      suggestedPrompt: '',
      entityType: 'team_member',
      entityId: member.id,
    });
  }

  const contactUrl = findSlotMedia('contact_section', 'primary');
  manifest.push({
    id: 'audit-section-contact_section',
    pageName: 'Home Page & Contact',
    sectionName: '06. Contact Inquiry Visual',
    sectionKey: 'contact_section',
    slotKey: 'primary',
    assetCategory: 'Background Graphics',
    aiPromptCategory: 'UI/UX Systems',
    recommendedImageType: 'Studio Desk / Global Connectivity Graphic',
    requiredAspectRatio: '3:2',
    recommendedResolution: '1200×800',
    currentUrl: contactUrl,
    currentStatus: contactUrl ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Global Client Consultation & Project Intake Desk Visual',
      category: 'UI/UX Systems',
      aspectRatio: '3:2',
    }),
    entityType: 'section',
    entityId: 'contact_section',
  });

  // 2. Published Projects Audit (NO invented projects — inspect existing database records only)
  const publishedProjects = (input.projects || []).filter(
    (p) => p.is_published !== false && !p.is_hidden && p.status !== 'archived'
  );
  publishedProjects.forEach((proj, idx) => {
    const resolvedCover = resolveUniqueProjectMediaUrl(proj, idx, sectionMedia);
    const has3dOrGame = /3d|game|city|unreal|unity|robot/i.test(
      `${proj.name} ${proj.category_name || ''} ${(proj.tech_stack || []).join(' ')}`
    );
    const promptCat: AiVisualPromptCategory = has3dOrGame
      ? '3D & Game Development'
      : 'Software Development';
    manifest.push({
      id: `audit-project-${proj.id}`,
      pageName: 'Projects',
      sectionName: `Project Cover: ${proj.name}`,
      sectionKey: 'featured_projects',
      slotKey: `project_${proj.slug}`,
      assetCategory: 'Project Images',
      aiPromptCategory: promptCat,
      recommendedImageType: 'Clean Project Showcase Cover / UI Render',
      requiredAspectRatio: '16:9',
      recommendedResolution: '1280×720',
      currentUrl: resolvedCover,
      currentStatus: resolvedCover ? 'ready' : 'missing',
      replacementPriority: 'high',
      aiAllowed: true,
      suggestedPrompt: buildNitroxVisualPrompt({
        subject: `${proj.name} — ${proj.summary || proj.tagline || 'Engineering Case Study'}`,
        category: promptCat,
        aspectRatio: '16:9',
      }),
      entityType: 'project',
      entityId: proj.id,
    });
  });

  // 3. Published Services Audit (NO invented services — inspect real service catalog)
  const publishedServices = (input.services || []).filter((s) => s.is_published);
  publishedServices.forEach((srv, idx) => {
    const resolvedCover = resolveUniqueServiceMediaUrl(srv, idx, sectionMedia, {
      includeStudioFallback: false,
    });
    const lowerText = `${srv.name} ${srv.category_label || ''} ${srv.short_description}`.toLowerCase();
    let promptCat: AiVisualPromptCategory = 'Software Development';
    if (lowerText.includes('3d') || lowerText.includes('game') || lowerText.includes('robotics')) {
      promptCat = '3D & Game Development';
    } else if (lowerText.includes('ai') || lowerText.includes('machine')) {
      promptCat = 'AI & Technology';
    } else if (lowerText.includes('ui/ux')) {
      promptCat = 'UI/UX Systems';
    } else if (
      lowerText.includes('graphic') ||
      lowerText.includes('brand') ||
      lowerText.includes('marketing')
    ) {
      promptCat = 'Graphic Design & Branding';
    }

    manifest.push({
      id: `audit-service-${srv.id}`,
      pageName: 'Services',
      sectionName: `Service Visual: ${srv.name}`,
      sectionKey: 'our_services',
      slotKey: `service_${srv.slug}`,
      assetCategory: 'Service Images',
      aiPromptCategory: promptCat,
      recommendedImageType: 'Dedicated Service Illustration / Showcase Card',
      requiredAspectRatio: '16:9',
      recommendedResolution: '1200×675',
      currentUrl: resolvedCover,
      currentStatus: resolvedCover ? 'ready' : 'missing',
      replacementPriority: idx < 6 ? 'high' : 'medium',
      aiAllowed: true,
      suggestedPrompt: buildNitroxVisualPrompt({
        subject: `${srv.name} — ${srv.short_description || srv.tagline || 'Technology Service'}`,
        category: promptCat,
        aspectRatio: '16:9',
      }),
      entityType: 'service',
      entityId: srv.id,
    });
  });

  // 4. Dedicated Inner Pages (Working Process, Development, Tech Ecosystem, Solutions, Experience, Certificates)
  const workingProcessBackdrop = findSlotMedia('about_agency', 'working_process');
  manifest.push({
    id: 'audit-page-working_process',
    pageName: 'About Page',
    sectionName: 'Our Working Process Header Graphic',
    sectionKey: 'about_agency',
    slotKey: 'working_process',
    assetCategory: 'Department Images',
    aiPromptCategory: 'Software Development',
    recommendedImageType: 'Delivery Pipeline Visual',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1600×900',
    currentUrl: workingProcessBackdrop,
    currentStatus: workingProcessBackdrop ? 'ready' : 'missing',
    replacementPriority: 'medium',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Technology Structured 7-Stage Agency Working Process Workflow',
      category: 'Software Development',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'about_agency',
  });

  const devBackdrop = findSlotMedia('why_nitrox', 'development_hero');
  manifest.push({
    id: 'audit-page-development_hero',
    pageName: 'Development Page',
    sectionName: 'Engineering Pipeline Header Graphic',
    sectionKey: 'why_nitrox',
    slotKey: 'development_hero',
    assetCategory: 'Background Graphics',
    aiPromptCategory: 'Software Development',
    recommendedImageType: 'Architecture Pipeline Accent Backdrop',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1600×900',
    currentUrl: devBackdrop,
    currentStatus: devBackdrop ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX 7-Stage Software Development Architecture Diagram',
      category: 'Software Development',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'why_nitrox',
  });

  const techEcosystemBackdrop = findSlotMedia('why_nitrox', 'tech_ecosystem');
  manifest.push({
    id: 'audit-page-tech_ecosystem',
    pageName: 'Skills & Ecosystem Page',
    sectionName: 'Technology & Tools Ecosystem Banner',
    sectionKey: 'why_nitrox',
    slotKey: 'tech_ecosystem',
    assetCategory: 'Background Graphics',
    aiPromptCategory: 'AI & Technology',
    recommendedImageType: 'Cloud & Tech Stack Constellation Banner',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1600×900',
    currentUrl: techEcosystemBackdrop,
    currentStatus: techEcosystemBackdrop ? 'ready' : 'missing',
    replacementPriority: 'medium',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Multi-Stack Engineering & Creative Software Ecosystem',
      category: 'AI & Technology',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'why_nitrox',
  });

  const solutionsBackdrop = findSlotMedia('why_nitrox', 'solutions_hero');
  manifest.push({
    id: 'audit-page-solutions_hero',
    pageName: 'Solutions Page',
    sectionName: 'Business Solutions Header Visual',
    sectionKey: 'why_nitrox',
    slotKey: 'solutions_hero',
    assetCategory: 'Department Images',
    aiPromptCategory: 'UI/UX Systems',
    recommendedImageType: 'Turnkey Solution Architecture Visual',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1600×900',
    currentUrl: solutionsBackdrop,
    currentStatus: solutionsBackdrop ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Enterprise Business Digital Solutions Modular Showcase',
      category: 'UI/UX Systems',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'why_nitrox',
  });

  const experienceBackdrop = findSlotMedia('why_nitrox', 'experience_hero');
  manifest.push({
    id: 'audit-page-experience_hero',
    pageName: 'Experience Page',
    sectionName: 'Agency Experience & Milestones Header Visual',
    sectionKey: 'why_nitrox',
    slotKey: 'experience_hero',
    assetCategory: 'Background Graphics',
    aiPromptCategory: 'Software Development',
    recommendedImageType: 'Milestone Progression Graphic',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1600×900',
    currentUrl: experienceBackdrop,
    currentStatus: experienceBackdrop ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Technology Engineering Milestones & Technical Evolution',
      category: 'Software Development',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'why_nitrox',
  });

  const certificatesBackdrop = findSlotMedia('why_nitrox', 'certificates_hero');
  manifest.push({
    id: 'audit-page-certificates_hero',
    pageName: 'Certificates Page',
    sectionName: 'Credentials & Certificates Vault Banner',
    sectionKey: 'why_nitrox',
    slotKey: 'certificates_hero',
    assetCategory: 'Background Graphics',
    aiPromptCategory: 'UI/UX Systems',
    recommendedImageType: 'Verified Credentials Showcase Graphic',
    requiredAspectRatio: '16:9',
    recommendedResolution: '1600×900',
    currentUrl: certificatesBackdrop,
    currentStatus: certificatesBackdrop ? 'ready' : 'missing',
    replacementPriority: 'low',
    aiAllowed: true,
    suggestedPrompt: buildNitroxVisualPrompt({
      subject: 'NITROX Technology Verified Digital Credentials Vault Architectural Graphic',
      category: 'UI/UX Systems',
      aspectRatio: '16:9',
    }),
    entityType: 'section',
    entityId: 'why_nitrox',
  });

  // 5. Departments & Promotional Ads without artwork
  for (const dept of input.departments || []) {
    if (!dept.is_published) continue;
    const deptSlotUrl = findSlotMedia('about_agency', `dept_${dept.slug || dept.id}`);
    manifest.push({
      id: `audit-dept-${dept.id}`,
      pageName: 'Departments',
      sectionName: `Department Visual: ${dept.name}`,
      sectionKey: 'about_agency',
      slotKey: `dept_${dept.slug || dept.id}`,
      assetCategory: 'Department Images',
      aiPromptCategory: /3d|creative|ui/i.test(dept.name)
        ? '3D & Game Development'
        : /market|graphic/i.test(dept.name)
        ? 'Graphic Design & Branding'
        : 'Software Development',
      recommendedImageType: 'Department Division Visual Banner',
      requiredAspectRatio: '16:9',
      recommendedResolution: '1200×675',
      currentUrl: deptSlotUrl,
      currentStatus: deptSlotUrl ? 'ready' : 'missing',
      replacementPriority: 'medium',
      aiAllowed: true,
      suggestedPrompt: buildNitroxVisualPrompt({
        subject: `${dept.name} — ${dept.tagline || dept.description}`,
        category: /3d|creative|ui/i.test(dept.name)
          ? '3D & Game Development'
          : /market|graphic/i.test(dept.name)
          ? 'Graphic Design & Branding'
          : 'Software Development',
        aspectRatio: '16:9',
      }),
      entityType: 'department',
      entityId: dept.id,
    });
  }

  for (const ad of input.promotionalAds || []) {
    const posterUrl = cleanUsableUrl(ad.poster_url);
    const ratio: VisualAspectRatio = resolveEffectiveAdFormat({
      display_format: ad.display_format,
      poster_width: ad.poster_width,
      poster_height: ad.poster_height,
    });
    manifest.push({
      id: `audit-ad-${ad.id}`,
      pageName: 'Promotional Ads',
      sectionName: `Campaign Poster: ${ad.title}`,
      sectionKey: 'featured_projects',
      slotKey: `promo_${ad.id}`,
      assetCategory: 'Promotional Posters',
      aiPromptCategory: 'Promotional Graphics',
      recommendedImageType: `Campaign Poster (${ratio})`,
      requiredAspectRatio: ratio,
      recommendedResolution: ASPECT_RATIO_RESOLUTION_MAP[ratio].split(' ')[0],
      currentUrl: posterUrl,
      currentStatus: posterUrl ? 'ready' : 'missing',
      replacementPriority: ad.is_active ? 'high' : 'low',
      aiAllowed: true,
      suggestedPrompt: buildNitroxVisualPrompt({
        subject: `${ad.title} — ${ad.description || 'Promotional Campaign Visual'}`,
        category: 'Promotional Graphics',
        aspectRatio: ratio,
      }),
      entityType: 'ad',
      entityId: ad.id,
    });
  }

  return manifest;
}

export function computeVisualAuditSummary(manifest: VisualAuditItem[]): VisualAuditSummary {
  const totalSlots = manifest.length;
  let readyCount = 0;
  let missingCount = 0;
  let manualOnlyMissingCount = 0;
  let highPriorityMissing = 0;

  const pageMap = new Map<string, { total: number; ready: number; missing: number }>();

  for (const item of manifest) {
    const pageBucket = pageMap.get(item.pageName) || { total: 0, ready: 0, missing: 0 };
    pageBucket.total += 1;

    if (item.currentStatus === 'ready') {
      readyCount += 1;
      pageBucket.ready += 1;
    } else {
      missingCount += 1;
      pageBucket.missing += 1;
      if (item.currentStatus === 'manual_photo_only') {
        manualOnlyMissingCount += 1;
      }
      if (item.replacementPriority === 'high') {
        highPriorityMissing += 1;
      }
    }
    pageMap.set(item.pageName, pageBucket);
  }

  const coveragePercent =
    totalSlots > 0 ? Math.round((readyCount / totalSlots) * 100) : 100;

  return {
    totalSlots,
    readyCount,
    missingCount,
    manualOnlyMissingCount,
    highPriorityMissing,
    coveragePercent,
    byPage: Array.from(pageMap.entries()).map(([pageName, counts]) => ({
      pageName,
      ...counts,
    })),
  };
}

/* ============================================================================
   NON-REPETITIVE CENTRALIZED ASSET MAPPING HELPERS
   Guarantees unique assignment per Project & Service without cycling 1 image
   across unrelated cards.
   ============================================================================ */

export function resolveUniqueServiceMediaUrl(
  service: Pick<Service, 'cover_image' | 'name'> &
    Partial<Pick<Service, 'id' | 'slug' | 'category_label' | 'short_description'>>,
  index: number,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined,
  options: { includeStudioFallback?: boolean } = {}
): string {
  const { includeStudioFallback = true } = options;
  const direct = cleanUsableUrl(service.cover_image);
  if (direct) return direct;

  const publishedServicesMedia = (sectionMediaList || []).filter(
    (m) =>
      m.section_key === 'our_services' &&
      m.media_type === 'image' &&
      isMediaItemUsable(m)
  );
  if (publishedServicesMedia.length > 0) {
    // 1. Exact ID match (`related_service_id`)
    if (service.id) {
      const byId = publishedServicesMedia.find((m) => m.related_service_id === service.id);
      if (byId) return cleanUsableUrl(byId.media_url);
    }

    // 2. Exact slug or positional slot match (`service_<slug>` or `service_<index+1>`)
    const bySlot = publishedServicesMedia.find(
      (m) =>
        (service.slug && (m.slot_key === `service_${service.slug}` || m.slot_key === service.slug)) ||
        m.slot_key === `service_${index + 1}`
    );
    if (bySlot) return cleanUsableUrl(bySlot.media_url);

    // 3. Unassigned pool 1-to-1 WITHOUT modulo repetition
    const explicitlyClaimedUrls = new Set(
      publishedServicesMedia
        .filter((m) => Boolean(m.related_service_id) || Boolean(m.slot_key && m.slot_key !== 'primary'))
        .map((m) => cleanUsableUrl(m.media_url))
        .filter(Boolean)
    );
    const genericPool = publishedServicesMedia.filter((m) => {
      const url = cleanUsableUrl(m.media_url);
      return (
        url &&
        !m.related_service_id &&
        (!m.slot_key || m.slot_key === 'primary') &&
        !explicitlyClaimedUrls.has(url)
      );
    });

    if (index < genericPool.length) {
      return cleanUsableUrl(genericPool[index].media_url);
    }
  }

  return includeStudioFallback ? resolveStudioDisciplineVisualForService(service) : '';
}

export function resolveUniqueProjectMediaUrl(
  project: Pick<Project, 'id' | 'slug' | 'cover_image' | 'video_poster_url' | 'gallery_images' | 'name'>,
  index: number,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined
): string {
  const direct = cleanUsableUrl(project.cover_image);
  if (direct) return direct;

  const poster = cleanUsableUrl(project.video_poster_url);
  if (poster) return poster;

  const firstGallery = Array.isArray(project.gallery_images)
    ? cleanUsableUrl(project.gallery_images[0])
    : '';
  if (firstGallery) return firstGallery;

  const publishedProjectMedia = (sectionMediaList || []).filter(
    (m) =>
      m.section_key === 'featured_projects' &&
      m.media_type === 'image' &&
      isMediaItemUsable(m)
  );
  if (publishedProjectMedia.length === 0) return '';

  if (project.id) {
    const byId = publishedProjectMedia.find((m) => m.related_project_id === project.id);
    if (byId) return cleanUsableUrl(byId.media_url);
  }

  const bySlot = publishedProjectMedia.find(
    (m) =>
      m.slot_key === `project_${project.slug}` ||
      m.slot_key === project.slug ||
      m.slot_key === `project_${index + 1}`
  );
  if (bySlot) return cleanUsableUrl(bySlot.media_url);

  return '';
}

export function resolveSectionSlotMedia(
  sectionKey: WebsiteMediaSectionKey,
  slotKey: string,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined
): WebsiteSectionMedia | null {
  const matches = (sectionMediaList || [])
    .filter(
      (m) =>
        m.section_key === sectionKey &&
        (m.slot_key || 'primary') === slotKey &&
        isMediaItemUsable(m)
    )
    .sort((a, b) => {
      if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
        return a.is_primary ? -1 : 1;
      }
      return (a.display_order || 0) - (b.display_order || 0);
    });
  return matches[0] || null;
}

export function resolveSectionSlotVisualUrl(
  sectionKey: WebsiteMediaSectionKey,
  slotKey: string,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined,
  fallbackPath = ''
): string {
  const itemsForSlot = (sectionMediaList || []).filter(
    (m) =>
      m.section_key === sectionKey &&
      (m.slot_key || 'primary') === slotKey &&
      m.is_deleted !== true
  );
  const publishedMatch = itemsForSlot
    .filter((m) => isMediaItemUsable(m))
    .sort((a, b) => {
      if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
        return a.is_primary ? -1 : 1;
      }
      return (a.display_order || 0) - (b.display_order || 0);
    })[0];

  if (publishedMatch) {
    return cleanUsableUrl(publishedMatch.media_url);
  }

  if (itemsForSlot.length > 0 && itemsForSlot.every((m) => m.is_published === false)) {
    return '';
  }

  return (
    fallbackPath ||
    STUDIO_SLOT_DEFAULT_VISUALS[`${sectionKey}:${slotKey}`] ||
    STUDIO_SECTION_DEFAULT_VISUALS[sectionKey] ||
    ''
  );
}

export function appendAssetVersionHistory(
  history: AssetVersionHistoryEntry[],
  nextEntry: AssetVersionHistoryEntry,
  maxEntries = 60
): AssetVersionHistoryEntry[] {
  const filtered = history.filter((entry) => entry.id !== nextEntry.id);
  return [nextEntry, ...filtered].slice(0, maxEntries);
}
