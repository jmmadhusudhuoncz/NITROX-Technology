import { sanitizeImageSrc } from './svgSanitizer';

export type AboutIconKey =
  | 'code'
  | 'cpu'
  | 'layers'
  | 'sparkles'
  | 'trending'
  | 'shield'
  | 'target'
  | 'compass'
  | 'globe'
  | 'terminal'
  | 'palette'
  | 'megaphone'
  | 'lock'
  | 'boxes'
  | 'zap'
  | 'workflow';

export const ABOUT_ICON_OPTIONS: Array<{ value: AboutIconKey; label: string }> = [
  { value: 'code', label: 'Code / Engineering' },
  { value: 'layers', label: 'Layers / 3D & UI' },
  { value: 'trending', label: 'Growth / Marketing' },
  { value: 'shield', label: 'Shield / Security' },
  { value: 'cpu', label: 'CPU / Systems' },
  { value: 'palette', label: 'Palette / Creative' },
  { value: 'megaphone', label: 'Megaphone / Brand' },
  { value: 'lock', label: 'Lock / Protection' },
  { value: 'boxes', label: 'Boxes / Architecture' },
  { value: 'terminal', label: 'Terminal / DevOps' },
  { value: 'globe', label: 'Globe / Web' },
  { value: 'target', label: 'Target / Mission' },
  { value: 'compass', label: 'Compass / Vision' },
  { value: 'workflow', label: 'Workflow / Delivery' },
  { value: 'zap', label: 'Zap / Performance' },
  { value: 'sparkles', label: 'Sparkles / Innovation' },
];

export type AboutImagePosition = 'center' | 'top' | 'bottom' | 'left' | 'right';

export const VERIFIED_AGENCY_TECHNOLOGIES = [
  'React',
  'TypeScript',
  'JavaScript',
  'Supabase',
  'PostgreSQL',
  'Python',
  'Blender',
  'Unreal Engine',
  'Figma',
] as const;

export const DEFAULT_ABOUT_SHOWCASE_IMAGE = '';

export interface AboutHeadingEntry {
  id: string;
  label: string;
  title: string;
  highlight_phrase: string;
  is_active: boolean;
}

export interface AboutMediaAssetRecord {
  id: string;
  url: string;
  thumbnail_url?: string | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
  alt_text: string;
  caption: string;
  object_position: AboutImagePosition;
  is_visible: boolean;
  is_active: boolean;
  uploaded_at: string;
}

export interface AboutDepartmentItem {
  id: string;
  name: string;
  description: string;
  icon: AboutIconKey;
  display_order: number;
  is_visible: boolean;
}

export interface AboutCapabilityItem {
  id: string;
  title: string;
  description: string;
  icon: AboutIconKey;
  technologies: string[];
  display_order: number;
  is_visible: boolean;
}

export interface AboutSectionVisibility {
  show_header: boolean;
  show_pillars_strip: boolean;
  show_mission_vision: boolean;
  show_showcase_image: boolean;
  show_departments: boolean;
  show_capabilities: boolean;
  show_tech_chips: boolean;
  show_closing_cta: boolean;
}

export interface AboutAgencyContent {
  section_label: string;
  headings: AboutHeadingEntry[];
  introduction: string;
  animated_pillars: string[];
  mission_title: string;
  mission_text: string;
  vision_title: string;
  vision_text: string;
  showcase_caption: string;
  showcase_image: {
    url: string;
    thumbnail_url?: string | null;
    storage_bucket?: string | null;
    storage_path?: string | null;
    alt_text: string;
    object_position: AboutImagePosition;
    is_visible: boolean;
  };
  media_gallery: AboutMediaAssetRecord[];
  departments: AboutDepartmentItem[];
  capabilities: AboutCapabilityItem[];
  technologies: string[];
  closing_cta_title: string;
  closing_cta_subtitle: string;
  closing_cta_button_label: string;
  closing_cta_button_href: string;
  visibility: AboutSectionVisibility;
}

export interface AboutAgencyRevisionSnapshot {
  id: string;
  label: string;
  saved_at: string;
  content: AboutAgencyContent;
}

export interface AboutAgencyCmsDocument {
  status: 'draft' | 'published';
  is_published: boolean;
  published_content: AboutAgencyContent;
  draft_content: AboutAgencyContent;
  revision_history: AboutAgencyRevisionSnapshot[];
  updated_at: string;
  published_at: string | null;
}

export function createDefaultAboutAgencyContent(): AboutAgencyContent {
  return {
    section_label: '02 / ABOUT NITROX TECHNOLOGY',
    headings: [
      {
        id: 'heading-primary',
        label: 'Primary Corporate Heading',
        title: 'Turning Complex Ideas Into Measurable Impact.',
        highlight_phrase: 'Measurable Impact.',
        is_active: true,
      },
    ],
    introduction:
      'NITROX Technology is a multidisciplinary digital engineering agency uniting full-stack software, creative 3D and product design, digital growth strategy, and security-first project delivery under one cohesive team.',
    animated_pillars: ['Engineering', 'Design', 'Digital Growth.'],
    mission_title: 'Our Mission',
    mission_text:
      'To build fast, maintainable web platforms, interactive 3D and UI/UX experiences, and security-hardened software systems that solve real operational challenges and drive measurable business outcomes.',
    vision_title: 'Our Vision',
    vision_text:
      'To establish a dependable international standard for integrated digital engineering—where software architecture, visual craftsmanship, growth execution, and cybersecurity operate seamlessly together.',
    showcase_caption: 'One Agency. Four Specialized Departments.',
    showcase_image: {
      url: DEFAULT_ABOUT_SHOWCASE_IMAGE,
      thumbnail_url: null,
      storage_bucket: null,
      storage_path: null,
      alt_text: 'NITROX Technology architectural engineering showcase visual',
      object_position: 'center',
      is_visible: true,
    },
    media_gallery: [],
    departments: [
      {
        id: 'about-dept-1',
        name: 'Programming & SEO',
        description:
          'Full-stack web applications, PostgreSQL & Supabase backends, API architecture, and technical SEO performance.',
        icon: 'code',
        display_order: 1,
        is_visible: true,
      },
      {
        id: 'about-dept-2',
        name: 'Creative, 3D & UI/UX',
        description:
          'Interactive interfaces, product design systems, 3D visualization, and real-time digital experiences.',
        icon: 'layers',
        display_order: 2,
        is_visible: true,
      },
      {
        id: 'about-dept-3',
        name: 'Marketing & Graphics',
        description:
          'Brand identity systems, campaign visuals, performance marketing funnels, and audience growth execution.',
        icon: 'trending',
        display_order: 3,
        is_visible: true,
      },
      {
        id: 'about-dept-4',
        name: 'Project Management & Cybersecurity',
        description:
          'Structured milestone governance, cross-department coordination, access controls, and data security assurance.',
        icon: 'shield',
        display_order: 4,
        is_visible: true,
      },
    ],
    capabilities: [
      {
        id: 'about-cap-1',
        title: 'Custom Development',
        description:
          'Production web applications, APIs, and scalable database architectures built for speed, clarity, and long-term maintainability.',
        icon: 'code',
        technologies: ['React', 'TypeScript', 'JavaScript', 'Python'],
        display_order: 1,
        is_visible: true,
      },
      {
        id: 'about-cap-2',
        title: '3D & Creative Technology',
        description:
          'Precision UI/UX systems, interactive visual showcases, 3D modeling pipelines, and real-time environments crafted for modern products.',
        icon: 'layers',
        technologies: ['Blender', 'Unreal Engine', 'Figma'],
        display_order: 2,
        is_visible: true,
      },
      {
        id: 'about-cap-3',
        title: 'Digital Growth',
        description:
          'Technical SEO foundations, conversion-focused user journeys, and cohesive brand communications designed to attract qualified demand.',
        icon: 'trending',
        technologies: ['TypeScript', 'React', 'Figma'],
        display_order: 3,
        is_visible: true,
      },
      {
        id: 'about-cap-4',
        title: 'Secure & Reliable Solutions',
        description:
          'Role-based access control, row-level database security, verified workflows, and dependable cloud infrastructure built for production.',
        icon: 'shield',
        technologies: ['Supabase', 'PostgreSQL', 'Python'],
        display_order: 4,
        is_visible: true,
      },
    ],
    technologies: [...VERIFIED_AGENCY_TECHNOLOGIES],
    closing_cta_title: "Let's Build Something Exceptional Together",
    closing_cta_subtitle:
      'Discuss your product roadmap, engineering requirements, or creative scope directly with our agency team.',
    closing_cta_button_label: 'Start a Conversation',
    closing_cta_button_href: '/contact',
    visibility: {
      show_header: true,
      show_pillars_strip: true,
      show_mission_vision: true,
      show_showcase_image: true,
      show_departments: true,
      show_capabilities: true,
      show_tech_chips: true,
      show_closing_cta: true,
    },
  };
}

export function createDefaultAboutAgencyDocument(): AboutAgencyCmsDocument {
  const defaults = createDefaultAboutAgencyContent();
  const now = new Date().toISOString();
  return {
    status: 'published',
    is_published: true,
    published_content: defaults,
    draft_content: defaults,
    revision_history: [],
    updated_at: now,
    published_at: now,
  };
}

const VALID_ICON_KEYS = new Set<string>(ABOUT_ICON_OPTIONS.map((o) => o.value));
const VALID_IMAGE_POSITIONS = new Set<AboutImagePosition>([
  'center',
  'top',
  'bottom',
  'left',
  'right',
]);

function normalizeIconKey(raw: unknown, fallback: AboutIconKey): AboutIconKey {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return VALID_ICON_KEYS.has(s) ? (s as AboutIconKey) : fallback;
}

function normalizeImagePosition(raw: unknown): AboutImagePosition {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return VALID_IMAGE_POSITIONS.has(s as AboutImagePosition)
    ? (s as AboutImagePosition)
    : 'center';
}

export function normalizeAboutAgencyContent(
  raw: unknown
): AboutAgencyContent {
  const defaults = createDefaultAboutAgencyContent();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;

  const rawHeadings = Array.isArray(obj.headings) ? obj.headings : [];
  const headings: AboutHeadingEntry[] = rawHeadings
    .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
    .map((h, idx) => ({
      id: typeof h.id === 'string' && h.id.trim() ? h.id.trim() : `heading-${idx + 1}`,
      label:
        typeof h.label === 'string' && h.label.trim()
          ? h.label.trim()
          : `Heading ${idx + 1}`,
      title:
        typeof h.title === 'string' && h.title.trim()
          ? h.title.trim()
          : defaults.headings[0].title,
      highlight_phrase:
        typeof h.highlight_phrase === 'string' ? h.highlight_phrase.trim() : '',
      is_active: Boolean(h.is_active),
    }));

  const normalizedHeadings =
    headings.length > 0 ? headings : defaults.headings;
  if (!normalizedHeadings.some((h) => h.is_active)) {
    normalizedHeadings[0] = { ...normalizedHeadings[0], is_active: true };
  }

  const rawPillars = Array.isArray(obj.animated_pillars)
    ? obj.animated_pillars
        .map((p) => (typeof p === 'string' ? p.trim() : ''))
        .filter(Boolean)
    : defaults.animated_pillars;

  const rawShowcase =
    obj.showcase_image && typeof obj.showcase_image === 'object'
      ? (obj.showcase_image as Record<string, unknown>)
      : {};

  const safeUrl =
    (typeof rawShowcase.url === 'string' && sanitizeImageSrc(rawShowcase.url)) ||
    (typeof rawShowcase.url === 'string' && rawShowcase.url.trim() === ''
      ? ''
      : defaults.showcase_image.url);

  const rawGallery = Array.isArray(obj.media_gallery)
    ? obj.media_gallery
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m, idx) => ({
          id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `media-${idx + 1}`,
          url:
            (typeof m.url === 'string' && sanitizeImageSrc(m.url)) ||
            defaults.showcase_image.url,
          thumbnail_url:
            typeof m.thumbnail_url === 'string'
              ? sanitizeImageSrc(m.thumbnail_url) || m.thumbnail_url
              : null,
          storage_bucket:
            typeof m.storage_bucket === 'string' ? m.storage_bucket : null,
          storage_path:
            typeof m.storage_path === 'string' ? m.storage_path : null,
          alt_text:
            typeof m.alt_text === 'string' && m.alt_text.trim()
              ? m.alt_text.trim()
              : defaults.showcase_image.alt_text,
          caption:
            typeof m.caption === 'string' && m.caption.trim()
              ? m.caption.trim()
              : defaults.showcase_caption,
          object_position: normalizeImagePosition(m.object_position),
          is_visible: m.is_visible !== false,
          is_active: Boolean(m.is_active),
          uploaded_at:
            typeof m.uploaded_at === 'string'
              ? m.uploaded_at
              : new Date().toISOString(),
        }))
    : defaults.media_gallery;

  const rawDepts = Array.isArray(obj.departments)
    ? obj.departments
        .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
        .map((d, idx) => ({
          id: typeof d.id === 'string' && d.id.trim() ? d.id.trim() : `about-dept-${idx + 1}`,
          name:
            typeof d.name === 'string' && d.name.trim()
              ? d.name.trim()
              : `Department ${idx + 1}`,
          description:
            typeof d.description === 'string' ? d.description.trim() : '',
          icon: normalizeIconKey(d.icon, defaults.departments[idx % 4]?.icon || 'code'),
          display_order:
            typeof d.display_order === 'number' && Number.isFinite(d.display_order)
              ? d.display_order
              : idx + 1,
          is_visible: d.is_visible !== false,
        }))
        .sort((a, b) => a.display_order - b.display_order)
    : defaults.departments;

  const rawCaps = Array.isArray(obj.capabilities)
    ? obj.capabilities
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id.trim() ? c.id.trim() : `about-cap-${idx + 1}`,
          title:
            typeof c.title === 'string' && c.title.trim()
              ? c.title.trim()
              : `Capability ${idx + 1}`,
          description:
            typeof c.description === 'string' ? c.description.trim() : '',
          icon: normalizeIconKey(c.icon, defaults.capabilities[idx % 4]?.icon || 'code'),
          technologies: Array.isArray(c.technologies)
            ? c.technologies
                .map((t) => (typeof t === 'string' ? t.trim() : ''))
                .filter(Boolean)
            : [],
          display_order:
            typeof c.display_order === 'number' && Number.isFinite(c.display_order)
              ? c.display_order
              : idx + 1,
          is_visible: c.is_visible !== false,
        }))
        .sort((a, b) => a.display_order - b.display_order)
    : defaults.capabilities;

  const rawTechs = Array.isArray(obj.technologies)
    ? obj.technologies
        .map((t) => (typeof t === 'string' ? t.trim() : ''))
        .filter(Boolean)
    : defaults.technologies;

  const rawVis =
    obj.visibility && typeof obj.visibility === 'object'
      ? (obj.visibility as Record<string, unknown>)
      : {};

  return {
    section_label:
      typeof obj.section_label === 'string' && obj.section_label.trim()
        ? obj.section_label.trim()
        : defaults.section_label,
    headings: normalizedHeadings,
    introduction:
      typeof obj.introduction === 'string' && obj.introduction.trim()
        ? obj.introduction.trim()
        : defaults.introduction,
    animated_pillars:
      rawPillars.length > 0 ? rawPillars : defaults.animated_pillars,
    mission_title:
      typeof obj.mission_title === 'string' && obj.mission_title.trim()
        ? obj.mission_title.trim()
        : defaults.mission_title,
    mission_text:
      typeof obj.mission_text === 'string' && obj.mission_text.trim()
        ? obj.mission_text.trim()
        : defaults.mission_text,
    vision_title:
      typeof obj.vision_title === 'string' && obj.vision_title.trim()
        ? obj.vision_title.trim()
        : defaults.vision_title,
    vision_text:
      typeof obj.vision_text === 'string' && obj.vision_text.trim()
        ? obj.vision_text.trim()
        : defaults.vision_text,
    showcase_caption:
      typeof obj.showcase_caption === 'string' && obj.showcase_caption.trim()
        ? obj.showcase_caption.trim()
        : defaults.showcase_caption,
    showcase_image: {
      url: safeUrl,
      thumbnail_url:
        typeof rawShowcase.thumbnail_url === 'string'
          ? sanitizeImageSrc(rawShowcase.thumbnail_url) || rawShowcase.thumbnail_url
          : null,
      storage_bucket:
        typeof rawShowcase.storage_bucket === 'string'
          ? rawShowcase.storage_bucket
          : null,
      storage_path:
        typeof rawShowcase.storage_path === 'string'
          ? rawShowcase.storage_path
          : null,
      alt_text:
        typeof rawShowcase.alt_text === 'string' && rawShowcase.alt_text.trim()
          ? rawShowcase.alt_text.trim()
          : defaults.showcase_image.alt_text,
      object_position: normalizeImagePosition(rawShowcase.object_position),
      is_visible: rawShowcase.is_visible !== false,
    },
    media_gallery: rawGallery,
    departments: rawDepts,
    capabilities: rawCaps,
    technologies: rawTechs.length > 0 ? rawTechs : defaults.technologies,
    closing_cta_title:
      typeof obj.closing_cta_title === 'string' && obj.closing_cta_title.trim()
        ? obj.closing_cta_title.trim()
        : defaults.closing_cta_title,
    closing_cta_subtitle:
      typeof obj.closing_cta_subtitle === 'string'
        ? obj.closing_cta_subtitle.trim()
        : defaults.closing_cta_subtitle,
    closing_cta_button_label:
      typeof obj.closing_cta_button_label === 'string' &&
      obj.closing_cta_button_label.trim()
        ? obj.closing_cta_button_label.trim()
        : defaults.closing_cta_button_label,
    closing_cta_button_href:
      typeof obj.closing_cta_button_href === 'string' &&
      obj.closing_cta_button_href.trim()
        ? obj.closing_cta_button_href.trim()
        : defaults.closing_cta_button_href,
    visibility: {
      show_header: rawVis.show_header !== false,
      show_pillars_strip: rawVis.show_pillars_strip !== false,
      show_mission_vision: rawVis.show_mission_vision !== false,
      show_showcase_image: rawVis.show_showcase_image !== false,
      show_departments: rawVis.show_departments !== false,
      show_capabilities: rawVis.show_capabilities !== false,
      show_tech_chips: rawVis.show_tech_chips !== false,
      show_closing_cta: rawVis.show_closing_cta !== false,
    },
  };
}

export function normalizeAboutAgencyDocument(
  raw: unknown
): AboutAgencyCmsDocument {
  const defaults = createDefaultAboutAgencyDocument();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const status = obj.status === 'draft' ? 'draft' : 'published';
  const isPublished =
    typeof obj.is_published === 'boolean'
      ? obj.is_published
      : status === 'published';

  const publishedContent = normalizeAboutAgencyContent(obj.published_content);
  const draftContent = obj.draft_content
    ? normalizeAboutAgencyContent(obj.draft_content)
    : publishedContent;

  const rawRevs = Array.isArray(obj.revision_history)
    ? obj.revision_history
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .slice(0, 12)
        .map((r, idx) => ({
          id: typeof r.id === 'string' && r.id ? r.id : `rev-${idx + 1}`,
          label:
            typeof r.label === 'string' && r.label.trim()
              ? r.label.trim()
              : `Snapshot ${idx + 1}`,
          saved_at:
            typeof r.saved_at === 'string'
              ? r.saved_at
              : new Date().toISOString(),
          content: normalizeAboutAgencyContent(r.content),
        }))
    : [];

  return {
    status,
    is_published: isPublished,
    published_content: publishedContent,
    draft_content: draftContent,
    revision_history: rawRevs,
    updated_at:
      typeof obj.updated_at === 'string'
        ? obj.updated_at
        : new Date().toISOString(),
    published_at:
      typeof obj.published_at === 'string' ? obj.published_at : null,
  };
}

/**
 * Resolves the active heading entry from the About CMS content.
 */
export function resolveActiveAboutHeading(
  content: AboutAgencyContent
): AboutHeadingEntry {
  return (
    content.headings.find((h) => h.is_active) ||
    content.headings[0] || {
      id: 'heading-fallback',
      label: 'Primary Heading',
      title: 'Turning Complex Ideas Into Measurable Impact.',
      highlight_phrase: 'Measurable Impact.',
      is_active: true,
    }
  );
}

/**
 * Splits a heading title into prefix, highlighted Neon Lime segment, and suffix.
 */
export function splitHeadingWithHighlight(
  title: string,
  highlightPhrase?: string
): { before: string; highlight: string; after: string } {
  const cleanTitle = (title || '').trim();
  const cleanPhrase = (highlightPhrase || '').trim();
  if (!cleanTitle) {
    return { before: '', highlight: '', after: '' };
  }
  if (!cleanPhrase) {
    return { before: cleanTitle, highlight: '', after: '' };
  }
  const idx = cleanTitle.toLowerCase().indexOf(cleanPhrase.toLowerCase());
  if (idx === -1) {
    return { before: cleanTitle, highlight: '', after: '' };
  }
  return {
    before: cleanTitle.slice(0, idx),
    highlight: cleanTitle.slice(idx, idx + cleanPhrase.length),
    after: cleanTitle.slice(idx + cleanPhrase.length),
  };
}

/**
 * Pure list reorder helper (up / down) that keeps display_order sequential (1..N).
 */
export function reorderIndexedItems<T extends { id: string; display_order: number }>(
  items: T[],
  id: string,
  direction: 'up' | 'down'
): T[] {
  const sorted = [...items].sort((a, b) => a.display_order - b.display_order);
  const idx = sorted.findIndex((item) => item.id === id);
  if (idx === -1) return sorted;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return sorted;
  const next = [...sorted];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next.map((item, i) => ({
    ...item,
    display_order: i + 1,
  }));
}

/**
 * Validates About CMS content before saving draft or publishing to Supabase.
 */
export function validateAboutAgencyContent(
  content: AboutAgencyContent
): { valid: true } | { valid: false; errors: string[] } {
  const errors: string[] = [];

  if (!content.section_label.trim()) {
    errors.push('Section label is required.');
  }
  if (!Array.isArray(content.headings) || content.headings.length === 0) {
    errors.push('At least one About heading is required.');
  } else {
    const active = resolveActiveAboutHeading(content);
    if (!active.title.trim() || active.title.trim().length < 4) {
      errors.push('Active heading must be at least 4 characters long.');
    }
  }
  if (!content.introduction.trim() || content.introduction.trim().length < 15) {
    errors.push('Agency introduction must be at least 15 characters long.');
  }
  if (!content.mission_text.trim()) {
    errors.push('Mission statement text cannot be empty.');
  }
  if (!content.vision_text.trim()) {
    errors.push('Vision statement text cannot be empty.');
  }
  if (
    content.showcase_image.url &&
    !sanitizeImageSrc(content.showcase_image.url)
  ) {
    errors.push('Showcase image URL must be a valid HTTPS or relative image path.');
  }
  if (!content.closing_cta_title.trim()) {
    errors.push('Closing CTA headline cannot be empty.');
  }
  const href = content.closing_cta_button_href.trim();
  if (
    href &&
    !href.startsWith('/') &&
    !href.startsWith('#') &&
    !/^https:\/\//i.test(href)
  ) {
    errors.push('Closing CTA link must start with "/", "#", or "https://".');
  }

  return errors.length === 0 ? { valid: true } : { valid: false, errors };
}

/**
 * Maps focal position string to Tailwind object-position class.
 */
export function getImageObjectPositionClass(pos: AboutImagePosition): string {
  switch (pos) {
    case 'top':
      return 'object-top';
    case 'bottom':
      return 'object-bottom';
    case 'left':
      return 'object-left';
    case 'right':
      return 'object-right';
    default:
      return 'object-center';
  }
}

/**
 * Prepends a snapshot safely to revision history (max 10 revisions).
 */
export function pushAboutRevisionSnapshot(
  history: AboutAgencyRevisionSnapshot[],
  content: AboutAgencyContent,
  label: string
): AboutAgencyRevisionSnapshot[] {
  const entry: AboutAgencyRevisionSnapshot = {
    id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: label.trim() || 'Saved Snapshot',
    saved_at: new Date().toISOString(),
    content: normalizeAboutAgencyContent(content),
  };
  return [entry, ...(Array.isArray(history) ? history : [])].slice(0, 10);
}
