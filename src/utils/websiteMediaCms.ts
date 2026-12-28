import type {
  AssetLibraryItem,
  Certificate,
  DemoProject,
  Project,
  RobotSupportConfig,
  Service,
  SiteSettings,
  SiteVideoAnimation,
  Skill,
  StudioAdminRole,
  TeamMember,
  Testimonial,
  WebsiteMediaSectionKey,
  WebsiteSectionMedia,
  WebsiteSectionMediaType,
} from '../types/database';
import { isAuthorizedDepartmentMediaPath } from './agencyUpgrade';
import { isRemovedDemoAssetPath } from './storageHelper';
import { sanitizeImageSrc } from './svgSanitizer';

export interface WebsiteSectionDefinition {
  key: WebsiteMediaSectionKey;
  number: string;
  label: string;
  description: string;
  recommendedFormat: string;
  pageAnchor: string;
}

/**
 * Canonical 10 Website Sections manageable via Website Media Manager.
 */
export const WEBSITE_MEDIA_SECTIONS: readonly WebsiteSectionDefinition[] = [
  {
    key: 'homepage_hero',
    number: '01',
    label: 'Homepage Hero',
    description: 'Primary hero backdrop visual/video, brand mark, and above-the-fold showcase media.',
    recommendedFormat: '1920×1080 WebP or MP4 H.264',
    pageAnchor: '#section-home',
  },
  {
    key: 'robot_showcase',
    number: '02',
    label: 'Robot Technology Showcase',
    description: 'Centerpiece 3D humanoid robot visual, mascot video, and interactive department showcase.',
    recommendedFormat: 'Transparent PNG / WebP or MP4',
    pageAnchor: '#section-home',
  },
  {
    key: 'about_agency',
    number: '03',
    label: 'About Agency',
    description: 'Agency Overview studio collaboration photography, engineering lab visuals, and founder media.',
    recommendedFormat: '1200×800 WebP / JPG or MP4',
    pageAnchor: '#section-about',
  },
  {
    key: 'featured_projects',
    number: '04',
    label: 'Featured Projects',
    description: 'Project coverfall fallback artwork, demo walkthrough videos, and showcase posters.',
    recommendedFormat: '1200×800 WebP & MP4 H.264',
    pageAnchor: '#section-projects',
  },
  {
    key: 'our_services',
    number: '05',
    label: 'Our Services',
    description: '16 agency service card covers, fallback visuals, and category showcase media.',
    recommendedFormat: '1200×900 WebP / JPG',
    pageAnchor: '#section-services',
  },
  {
    key: 'why_nitrox',
    number: '06',
    label: 'Why NITROX Technology',
    description: 'Architecture, governance, and quality showcase visuals for the 8-pillar section.',
    recommendedFormat: '1200×675 WebP / PNG / MP4',
    pageAnchor: '#section-why-nitrox',
  },
  {
    key: 'teams',
    number: '07',
    label: 'Teams',
    description: 'Leadership department avatars, team banner media, and studio introduction visuals.',
    recommendedFormat: '800×800 Transparent PNG / WebP',
    pageAnchor: '#section-team',
  },
  {
    key: 'client_reviews',
    number: '08',
    label: 'Client Reviews',
    description: 'Verified client testimonial banner visuals, ambient backdrop, and avatar defaults.',
    recommendedFormat: '1200×675 WebP or MP4',
    pageAnchor: '#section-testimonials',
  },
  {
    key: 'contact_section',
    number: '09',
    label: 'Contact Section',
    description: 'Contact inquiry desk visual, ambient backdrop video/poster, and office showcase.',
    recommendedFormat: '1200×800 WebP or MP4',
    pageAnchor: '#section-contact',
  },
  {
    key: 'footer',
    number: '10',
    label: 'Footer',
    description: 'Footer logo mark, brand emblem, and optional footer highlight media.',
    recommendedFormat: 'SVG / Transparent PNG',
    pageAnchor: 'footer',
  },
] as const;

export const WEBSITE_MEDIA_FOLDERS = [
  { id: 'all', label: 'All Media' },
  { id: 'hero', label: 'Homepage & Robot' },
  { id: 'about', label: 'About & Brand' },
  { id: 'projects', label: 'Projects Media' },
  { id: 'services', label: 'Services Media' },
  { id: 'team', label: 'Team Portraits' },
  { id: 'videos', label: 'Videos & Posters' },
  { id: 'documents', label: 'PDFs & Releases' },
  { id: 'uploads', label: 'General Uploads' },
] as const;

export const FALLBACK_SERVICE_PHOTOS: readonly string[] = [] as const;

export const FALLBACK_PROJECT_COVERS: readonly string[] = [] as const;

const NOW_ISO = '2026-01-15T00:00:00.000Z';

/**
 * Minimal baseline registry containing only the essential NITROX official brand logo.
 * All dynamic section photos and videos are uploaded and managed by Admin via Supabase Storage.
 */
export const BASELINE_WEBSITE_SECTION_MEDIA: WebsiteSectionMedia[] = [
  // 10. Footer
  {
    id: 'wsm-footer-logo',
    section_key: 'footer',
    slot_key: 'logo',
    title: 'NITROX Official Brand Logo Mark',
    description: 'Official agency logo asset synchronized across Header, Footer, and SEO OpenGraph.',
    alt_text: 'NITROX Technology Official Logo',
    media_type: 'image',
    media_url: '/assets/nitrox-logo-official.png',
    thumbnail_url: '/assets/nitrox-logo-official.png',
    bucket_name: 'website-media',
    storage_path: 'brand/nitrox-logo-official.png',
    mime_type: 'image/png',
    file_size_bytes: 84000,
    is_published: true,
    is_primary: true,
    display_order: 1,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
];

/**
 * Minimal baseline Global Media Library inventory containing only the official brand logo.
 */
export const BASELINE_GLOBAL_MEDIA_ASSETS: AssetLibraryItem[] = [
  {
    id: 'asset-brand-logo',
    title: 'NITROX Official Brand Logo',
    description: 'Primary agency logo used in Header, Global Loading Overlay, and OpenGraph cards.',
    alt_text: 'NITROX Technology Logo',
    file_name: 'nitrox-logo-official.png',
    bucket_name: 'website-media',
    storage_path: 'brand/nitrox-logo-official.png',
    public_url: '/assets/nitrox-logo-official.png',
    mime_type: 'image/png',
    file_size_bytes: 84000,
    category: 'about',
    folder: 'about',
    section_key: 'footer',
    tags: ['brand', 'logo', 'footer', 'homepage_hero'],
    used_in: ['Header Logo', 'Footer Brand', 'SEO OpenGraph'],
    visibility: 'public',
    project_id: null,
    uploaded_by: null,
    is_deleted: false,
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
  },
];

export function normalizeWebsiteMediaSectionKey(
  raw: string | null | undefined
): WebsiteMediaSectionKey | null {
  const clean = (raw || '').trim().toLowerCase();
  const valid = new Set<string>(WEBSITE_MEDIA_SECTIONS.map((s) => s.key));
  return valid.has(clean) ? (clean as WebsiteMediaSectionKey) : null;
}

export function inferMediaTypeFromMimeOrUrl(
  mimeType?: string | null,
  urlOrFileName?: string | null
): WebsiteSectionMediaType {
  const mime = (mimeType || '').trim().toLowerCase();
  const target = (urlOrFileName || '').trim().toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|svg|gif|avif)(\?.*)?$/.test(target)) {
    return 'image';
  }
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)(\?.*)?$/.test(target)) {
    return 'video';
  }
  if (
    mime === 'application/pdf' ||
    /\.(pdf|docx?|txt|md)(\?.*)?$/.test(target)
  ) {
    return 'document';
  }
  return 'other';
}

export function formatFileSizeLabel(bytes?: number | null): string {
  const safe = typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe === 0) return '—';
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractFileFormatLabel(
  mimeType?: string | null,
  fileNameOrUrl?: string | null
): string {
  const cleanUrl = (fileNameOrUrl || '').split('?')[0].trim();
  const dotIdx = cleanUrl.lastIndexOf('.');
  if (dotIdx > -1 && dotIdx < cleanUrl.length - 1) {
    const ext = cleanUrl.slice(dotIdx + 1).toUpperCase();
    if (ext.length <= 6 && /^[A-Z0-9]+$/.test(ext)) {
      return ext;
    }
  }
  const mime = (mimeType || '').trim().toLowerCase();
  if (mime.includes('/')) {
    const sub = mime.split('/')[1].split(';')[0].toUpperCase();
    return sub === 'SVG+XML' ? 'SVG' : sub;
  }
  return 'FILE';
}

/**
 * Resolves all active (non-deleted, published) media records for a given website section,
 * ordered by `is_primary DESC, display_order ASC`.
 */
export function resolvePublishedSectionMediaList(
  sectionKey: WebsiteMediaSectionKey,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined
): WebsiteSectionMedia[] {
  const source = Array.isArray(sectionMediaList)
    ? sectionMediaList
    : BASELINE_WEBSITE_SECTION_MEDIA;

  return source
    .filter(
      (item) =>
        item.section_key === sectionKey &&
        item.is_published !== false &&
        item.is_deleted !== true &&
        Boolean((item.media_url || '').trim()) &&
        !isRemovedDemoAssetPath(item.media_url)
    )
    .sort((a, b) => {
      if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
        return a.is_primary ? -1 : 1;
      }
      return (a.display_order || 0) - (b.display_order || 0);
    });
}

/**
 * Resolves the primary active media item for a website section.
 */
export function resolvePrimarySectionMedia(
  sectionKey: WebsiteMediaSectionKey,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined,
  preferredMediaType?: WebsiteSectionMediaType
): WebsiteSectionMedia | null {
  const items = resolvePublishedSectionMediaList(sectionKey, sectionMediaList);
  if (items.length === 0) return null;
  if (preferredMediaType) {
    const match = items.find((i) => i.media_type === preferredMediaType);
    if (match) return match;
  }
  return items[0] || null;
}

/**
 * Resolves the appropriate desktop vs mobile media URL for a website section item.
 */
export function resolveSectionMediaUrlForViewport(
  item: Pick<WebsiteSectionMedia, 'media_url' | 'mobile_media_url'> | null | undefined,
  isMobile = false
): string {
  if (!item) return '';
  if (
    isMobile &&
    item.mobile_media_url &&
    item.mobile_media_url.trim() &&
    !isRemovedDemoAssetPath(item.mobile_media_url)
  ) {
    return sanitizeImageSrc(item.mobile_media_url) || item.mobile_media_url.trim();
  }
  if (!item.media_url || isRemovedDemoAssetPath(item.media_url)) return '';
  return sanitizeImageSrc(item.media_url) || item.media_url.trim();
}

/**
 * Resolves the active 3D Robot centerpiece image URL with safe sanitization & fallback.
 */
export function resolveRobotShowcaseMediaUrl(
  sectionMediaList: WebsiteSectionMedia[] | null | undefined,
  settings?: Pick<SiteSettings, 'hero_image_url'> | null,
  fallbackUrl = '',
  isMobile = false
): { url: string; alt: string; mediaType: WebsiteSectionMediaType; isUnpublishedExplicitly: boolean } {
  const source = Array.isArray(sectionMediaList)
    ? sectionMediaList
    : BASELINE_WEBSITE_SECTION_MEDIA;

  const robotRecords = source.filter(
    (item) => item.section_key === 'robot_showcase' && item.is_deleted !== true && item.slot_key !== 'support_video'
  );
  const published = resolvePublishedSectionMediaList('robot_showcase', sectionMediaList).filter(
    (item) => item.slot_key !== 'support_video'
  );

  if (published.length > 0) {
    const primary = published[0];
    const safeUrl = resolveSectionMediaUrlForViewport(primary, isMobile) || primary.media_url;
    return {
      url: isRemovedDemoAssetPath(safeUrl) ? '' : safeUrl,
      alt: primary.alt_text || primary.title || 'NITROX Technology Futuristic 3D AI Humanoid Robot',
      mediaType: primary.media_type,
      isUnpublishedExplicitly: false,
    };
  }

  // If the admin explicitly unpublished all centerpiece robot items, respect that cleanly
  if (robotRecords.length > 0 && robotRecords.every((r) => r.is_published === false)) {
    return {
      url: '',
      alt: 'NITROX AI Core',
      mediaType: 'image',
      isUnpublishedExplicitly: true,
    };
  }

  const rawSettingsHero = sanitizeImageSrc(settings?.hero_image_url);
  const settingsHero =
    rawSettingsHero && !isRemovedDemoAssetPath(rawSettingsHero) ? rawSettingsHero : '';
  const safeFallback =
    fallbackUrl && !isRemovedDemoAssetPath(fallbackUrl) ? fallbackUrl : '';
  return {
    url: settingsHero || safeFallback,
    alt: 'NITROX Technology Futuristic 3D AI Humanoid Robot',
    mediaType: 'image',
    isUnpublishedExplicitly: false,
  };
}

/**
 * Resolves the photo URL for a service card:
 * 1) Explicit `service.cover_image` (if user uploaded directly on Service record),
 * 2) Published `our_services` CMS media slot matching `service_${idx + 1}` or index,
 * 3) Empty string so components render a clean neutral placeholder without demo media.
 */
export function resolveServiceShowcaseMedia(
  service: Pick<Service, 'cover_image' | 'name'>,
  index: number,
  sectionMediaList: WebsiteSectionMedia[] | null | undefined
): string {
  const direct = sanitizeImageSrc(service.cover_image);
  if (direct && !isRemovedDemoAssetPath(direct)) return direct;

  const cmsServicesMedia = resolvePublishedSectionMediaList('our_services', sectionMediaList).filter(
    (m) => m.media_type === 'image'
  );
  if (cmsServicesMedia.length > 0) {
    const slotMatch = cmsServicesMedia.find((m) => m.slot_key === `service_${index + 1}`);
    const picked = slotMatch || cmsServicesMedia[index % cmsServicesMedia.length];
    const safe = sanitizeImageSrc(picked?.media_url);
    if (safe && !isRemovedDemoAssetPath(safe)) return safe;
  }

  if (FALLBACK_SERVICE_PHOTOS.length > 0) {
    return FALLBACK_SERVICE_PHOTOS[index % FALLBACK_SERVICE_PHOTOS.length];
  }
  return '';
}

/**
 * Resolves Coverflow fallback cover images from published `featured_projects` CMS media.
 */
export function resolveFeaturedProjectFallbackCovers(
  sectionMediaList: WebsiteSectionMedia[] | null | undefined
): string[] {
  const cmsCovers = resolvePublishedSectionMediaList('featured_projects', sectionMediaList)
    .filter((m) => m.media_type === 'image')
    .map((m) => sanitizeImageSrc(m.media_url) || m.media_url)
    .filter((url) => Boolean(url) && !isRemovedDemoAssetPath(url));

  return cmsCovers.length > 0 ? cmsCovers : [...FALLBACK_PROJECT_COVERS];
}

export interface UsageLookupSources {
  settings?: SiteSettings | null;
  projects?: Project[];
  demoProjects?: DemoProject[];
  services?: Service[];
  teamMembers?: TeamMember[];
  testimonials?: Testimonial[];
  videoAnimations?: SiteVideoAnimation[];
  sectionMedia?: WebsiteSectionMedia[];
  mediaAssets?: AssetLibraryItem[];
  skills?: Skill[];
  certificates?: Certificate[];
  robotConfig?: RobotSupportConfig | null;
}

export interface ReferenceExclusion {
  sectionMediaId?: string;
  assetId?: string;
  projectId?: string;
  serviceId?: string;
  teamMemberId?: string;
  testimonialId?: string;
  videoAnimationId?: string;
  skillId?: string;
  certificateId?: string;
}

/**
 * Checks every CMS entity for live references to a URL or Storage path, optionally
 * excluding the item currently being replaced or deleted.
 */
export function findMediaReferencesInCms(
  urlOrPath: string | null | undefined,
  sources: UsageLookupSources,
  exclude?: ReferenceExclusion
): string[] {
  const target = (urlOrPath || '').trim();
  if (!target) return [];

  const locations = new Set<string>();
  const matches = (candidate?: string | null): boolean => {
    if (!candidate) return false;
    const c = candidate.trim();
    if (!c) return false;
    return c === target || c.includes(target) || target.includes(c);
  };

  if (sources.settings) {
    if (matches(sources.settings.logo_url)) locations.add('Header & Footer Logo');
    if (matches(sources.settings.hero_image_url)) locations.add('Robot Showcase / Hero Portrait');
    if (matches(sources.settings.founder_image_url)) locations.add('Founder Portrait (About)');
    if (matches(sources.settings.seo_defaults?.og_image)) locations.add('SEO OpenGraph Image');
  }

  for (const sm of sources.sectionMedia || []) {
    if (sm.is_deleted) continue;
    if (exclude?.sectionMediaId && sm.id === exclude.sectionMediaId) continue;
    if (matches(sm.media_url) || matches(sm.mobile_media_url) || matches(sm.thumbnail_url)) {
      const def = WEBSITE_MEDIA_SECTIONS.find((s) => s.key === sm.section_key);
      locations.add(`Section: ${def ? def.label : sm.section_key}${sm.is_published ? '' : ' (Draft)'}`);
    }
  }

  for (const ma of sources.mediaAssets || []) {
    if (ma.is_deleted) continue;
    if (exclude?.assetId && ma.id === exclude.assetId) continue;
    if (matches(ma.public_url) || matches(ma.storage_path) || matches(ma.mobile_media_url)) {
      locations.add(`Media Library: ${ma.title || ma.file_name}`);
    }
  }

  for (const p of sources.projects || []) {
    if (exclude?.projectId && p.id === exclude.projectId) continue;
    if (
      matches(p.cover_image) ||
      matches(p.video_url) ||
      matches(p.demo_preview_url) ||
      matches(p.download_url) ||
      (p.gallery_images || []).some(matches)
    ) {
      locations.add(`Project: ${p.name}`);
    }
  }

  for (const d of sources.demoProjects || []) {
    if (matches(d.cover_image) || matches(d.preview_image) || matches(d.video_url)) {
      locations.add(`Demo Project: ${d.title}`);
    }
  }

  for (const s of sources.services || []) {
    if (exclude?.serviceId && s.id === exclude.serviceId) continue;
    if (matches(s.cover_image) || matches(s.video_url)) {
      locations.add(`Service: ${s.name}`);
    }
  }

  for (const t of sources.teamMembers || []) {
    if (exclude?.teamMemberId && t.id === exclude.teamMemberId) continue;
    if (matches(t.avatar_url) || matches(t.intro_video_url)) {
      locations.add(`Team Member: ${t.full_name}`);
    }
  }

  for (const rev of sources.testimonials || []) {
    if (exclude?.testimonialId && rev.id === exclude.testimonialId) continue;
    if (matches(rev.avatar_url)) {
      locations.add(`Client Review: ${rev.author_name}`);
    }
  }

  for (const va of sources.videoAnimations || []) {
    if (exclude?.videoAnimationId && va.id === exclude.videoAnimationId) continue;
    if (
      matches(va.video_url) ||
      matches(va.mobile_video_url) ||
      matches(va.poster_url) ||
      matches(va.fallback_image_url)
    ) {
      locations.add(`Video Animation: ${va.section}`);
    }
  }

  for (const sk of sources.skills || []) {
    if (exclude?.skillId && sk.id === exclude.skillId) continue;
    if (matches(sk.custom_icon_url)) {
      locations.add(`Skill Icon: ${sk.name}`);
    }
  }

  for (const cert of sources.certificates || []) {
    if (exclude?.certificateId && cert.id === exclude.certificateId) continue;
    if (matches(cert.file_url)) {
      locations.add(`Certificate: ${cert.title}`);
    }
  }

  if (sources.robotConfig) {
    if (matches(sources.robotConfig.mascot_video_url)) {
      locations.add('Robot Assistant Mascot Video');
    }
    for (const v of sources.robotConfig.support_videos || []) {
      if (matches(v.video_url)) locations.add(`Support Video: ${v.title}`);
    }
  }

  return Array.from(locations);
}

/**
 * Returns true if the given media URL or storage path is still referenced elsewhere in the CMS.
 */
export function isMediaUrlReferencedElsewhere(
  urlOrPath: string | null | undefined,
  sources: UsageLookupSources,
  exclude?: ReferenceExclusion
): boolean {
  return findMediaReferencesInCms(urlOrPath, sources, exclude).length > 0;
}

/**
 * Checks for duplicate media items by URL, storage path, or file name inside a section or library.
 */
export function findDuplicateMediaMatch(
  candidate: {
    url?: string | null;
    storagePath?: string | null;
    fileName?: string | null;
    sectionKey?: WebsiteMediaSectionKey | null;
    excludeId?: string;
  },
  sectionMedia: WebsiteSectionMedia[],
  mediaAssets: AssetLibraryItem[]
): { kind: 'section' | 'library'; title: string; reason: 'url' | 'storage_path' | 'filename' } | null {
  const norm = (val?: string | null) => (val || '').trim().toLowerCase();
  const cUrl = norm(candidate.url);
  const cPath = norm(candidate.storagePath);
  const cFile = norm(candidate.fileName);

  for (const sm of sectionMedia) {
    if (sm.is_deleted) continue;
    if (candidate.excludeId && sm.id === candidate.excludeId) continue;
    if (candidate.sectionKey && sm.section_key !== candidate.sectionKey) continue;
    if (cUrl && norm(sm.media_url) === cUrl) {
      return { kind: 'section', title: sm.title, reason: 'url' };
    }
    if (cPath && norm(sm.storage_path) === cPath) {
      return { kind: 'section', title: sm.title, reason: 'storage_path' };
    }
    if (cFile && norm(sm.file_name) && norm(sm.file_name) === cFile) {
      return { kind: 'section', title: sm.title, reason: 'filename' };
    }
  }

  for (const asset of mediaAssets) {
    if (asset.is_deleted) continue;
    if (candidate.excludeId && asset.id === candidate.excludeId) continue;
    if (cUrl && norm(asset.public_url) === cUrl) {
      return { kind: 'library', title: asset.title || asset.file_name, reason: 'url' };
    }
    if (cPath && norm(asset.storage_path) === cPath) {
      return { kind: 'library', title: asset.title || asset.file_name, reason: 'storage_path' };
    }
    if (cFile && norm(asset.file_name) === cFile) {
      return { kind: 'library', title: asset.title || asset.file_name, reason: 'filename' };
    }
  }

  return null;
}

/**
 * Computes exact live website usage references (`Where Used`) for any media URL or storage path.
 */
export function computeMediaUsageLocations(
  asset: Pick<AssetLibraryItem, 'public_url' | 'storage_path' | 'used_in' | 'section_key'>,
  sources: UsageLookupSources
): string[] {
  const locations = new Set<string>(Array.isArray(asset.used_in) ? asset.used_in : []);
  for (const loc of findMediaReferencesInCms(asset.public_url, sources, { assetId: (asset as AssetLibraryItem).id })) {
    locations.add(loc);
  }
  if (asset.storage_path && asset.storage_path.trim().length > 5) {
    for (const loc of findMediaReferencesInCms(asset.storage_path, sources, { assetId: (asset as AssetLibraryItem).id })) {
      locations.add(loc);
    }
  }

  if (locations.size === 0 && asset.section_key) {
    const def = WEBSITE_MEDIA_SECTIONS.find((s) => s.key === asset.section_key);
    if (def) locations.add(`Section: ${def.label}`);
  }

  return Array.from(locations);
}

/**
 * Enforces RBAC boundaries for Global Media Manager vs Department Admin media workspaces.
 */
export function canRoleManageWebsiteMediaScope(
  role: StudioAdminRole | string | null | undefined,
  scope: 'global_library' | 'section_media' | 'global_settings' | 'restore_deleted' | 'project_service_media',
  bucketName = 'website-media',
  storagePath = 'projects/asset.png',
  isDelete = false
): boolean {
  if (role === 'super_admin') return true;
  if (
    scope === 'global_library' ||
    scope === 'section_media' ||
    scope === 'global_settings' ||
    scope === 'restore_deleted'
  ) {
    return false;
  }
  if (
    role === 'creative_admin' ||
    role === 'marketing_admin' ||
    role === 'project_admin'
  ) {
    return isAuthorizedDepartmentMediaPath(bucketName, storagePath, isDelete);
  }
  return false;
}

/**
 * Searches and filters Website Media Library items by folder, category/section, media type, trash mode, and query.
 */
export function filterWebsiteMediaAssets(
  assets: AssetLibraryItem[],
  options: {
    folder?: string;
    sectionFilter?: string;
    typeFilter?: 'all' | 'image' | 'video' | 'document' | 'other';
    searchQuery?: string;
    showTrash?: boolean;
  }
): AssetLibraryItem[] {
  const {
    folder = 'all',
    sectionFilter = 'all',
    typeFilter = 'all',
    searchQuery = '',
    showTrash = false,
  } = options;

  const q = searchQuery.trim().toLowerCase();

  return assets.filter((item) => {
    const isDeleted = item.is_deleted === true;
    if (showTrash ? !isDeleted : isDeleted) return false;

    const itemFolder = (
      item.folder ||
      item.category ||
      (item.storage_path || '').split('/')[0] ||
      'uploads'
    ).toLowerCase();

    if (folder !== 'all' && !itemFolder.includes(folder.toLowerCase())) {
      return false;
    }

    if (sectionFilter !== 'all' && (item.section_key || '').toLowerCase() !== sectionFilter.toLowerCase()) {
      return false;
    }

    const mediaType = inferMediaTypeFromMimeOrUrl(item.mime_type, item.public_url || item.file_name);
    if (typeFilter !== 'all' && mediaType !== typeFilter) {
      return false;
    }

    if (q) {
      const hay = [
        item.title,
        item.description,
        item.alt_text,
        item.file_name,
        itemFolder,
        item.section_key,
        ...(item.tags || []),
        ...(item.used_in || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}
