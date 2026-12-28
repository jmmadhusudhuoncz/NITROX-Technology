import type {
  SiteVideoAnimation,
  VideoOverlayTint,
  VideoSectionId,
  WebsiteMediaSectionKey,
  WebsiteSectionMedia,
} from '../types/database';

export interface VideoSectionOption {
  id: VideoSectionId;
  label: string;
  description: string;
}

export const VIDEO_SECTION_OPTIONS: VideoSectionOption[] = [
  { id: 'home', label: 'Home (Hero)', description: 'Primary above-the-fold Hero section background' },
  { id: 'about', label: 'About', description: 'About NITROX Technologies header banner' },
  { id: 'services', label: 'Services', description: 'Services catalog header banner' },
  { id: 'development', label: 'Development', description: 'Development capabilities header banner' },
  { id: 'projects', label: 'Projects', description: 'Projects showcase header banner' },
  { id: 'skills', label: 'Skills', description: 'Skills & technology stack header banner' },
  { id: 'certificates', label: 'Certificates', description: 'Certificates & credentials header banner' },
  { id: 'experience', label: 'Experience', description: 'Experience & timeline header banner' },
  { id: 'contact', label: 'Contact', description: 'Contact page header banner' },
  { id: 'footer', label: 'Footer', description: 'Global site footer subtle ambient backdrop' },
];

export const VIDEO_POSITION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'center', label: 'Center' },
  { value: 'center right', label: 'Center Right' },
  { value: 'center left', label: 'Center Left' },
  { value: 'top', label: 'Top Center' },
  { value: 'bottom', label: 'Bottom Center' },
  { value: 'right top', label: 'Top Right' },
  { value: 'left top', label: 'Top Left' },
  { value: 'right bottom', label: 'Bottom Right' },
  { value: 'left bottom', label: 'Bottom Left' },
];

export const VIDEO_OVERLAY_TINT_OPTIONS: Array<{ value: VideoOverlayTint; label: string }> = [
  { value: 'emerald-dark', label: 'NITROX Dark Emerald Glass' },
  { value: 'left-scrim', label: 'Left Text Scrim (Right Subject)' },
  { value: 'radial-dark', label: 'Radial Vignette Dark' },
  { value: 'dark', label: 'Clean Charcoal Dark' },
];

const ALLOWED_POSITIONS = new Set(VIDEO_POSITION_OPTIONS.map((o) => o.value));
const ALLOWED_TINTS = new Set<VideoOverlayTint>(['dark', 'emerald-dark', 'radial-dark', 'left-scrim']);
const ALLOWED_SECTIONS = new Set<VideoSectionId>(VIDEO_SECTION_OPTIONS.map((o) => o.id));

/**
 * Baseline ambient video animation placements.
 * Demo videos are removed so Admin + Supabase Video Animation Manager is the single source of truth.
 */
export const BASELINE_VIDEO_ANIMATIONS: SiteVideoAnimation[] = [];

/**
 * Strictly validates video / poster URLs to allow relative `/...` paths, `https://` URLs
 * (normalizing legacy `site-videos` bucket references to `website-media`), relative
 * `website-media` storage keys, and safe base64 `data:video/` or `data:image/` URLs.
 * Blocks `javascript:`, `data:text/html`, `vbscript:`, `http:`, or protocol-relative `//` attacks.
 */
export function sanitizeVideoUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return null;

  if (
    /^data:(video\/(mp4|webm)|image\/(png|jpeg|jpg|webp));base64,[a-zA-Z0-9+/=]+$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return trimmed;
  }

  if (
    !trimmed.includes(':') &&
    /^[a-zA-Z0-9._/-]+\.(mp4|webm|png|jpe?g|webp)$/i.test(trimmed)
  ) {
    const cleanKey = trimmed
      .replace(/^\/+/, '')
      .replace(/^(website-media|site-videos)\//i, '');
    return `https://yoazcgwmbxsswtsyuhug.supabase.co/storage/v1/object/public/website-media/${cleanKey}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      const normalizedHref = parsed
        .toString()
        .replace(
          '/storage/v1/object/public/site-videos/',
          '/storage/v1/object/public/website-media/'
        );
      return normalizedHref;
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeOverlayIntensity(value: number | null | undefined, fallback = 62): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(95, Math.round(value)));
}

export function sanitizeVideoPosition(value: string | null | undefined): string {
  if (!value || typeof value !== 'string') return 'center';
  const normalized = value.trim().toLowerCase();
  return ALLOWED_POSITIONS.has(normalized) ? normalized : 'center';
}

export function sanitizeOverlayTint(value: string | null | undefined): VideoOverlayTint {
  if (value && ALLOWED_TINTS.has(value as VideoOverlayTint)) {
    return value as VideoOverlayTint;
  }
  return 'emerald-dark';
}

export function sanitizeVideoSection(value: string | null | undefined): VideoSectionId {
  if (value && ALLOWED_SECTIONS.has(value as VideoSectionId)) {
    return value as VideoSectionId;
  }
  return 'home';
}

export function normalizeVideoAnimationRow(
  row: Record<string, unknown>,
  idx = 0
): SiteVideoAnimation {
  return {
    id: String(row.id || `vid-${idx}`),
    title: String(row.title || 'Ambient Video'),
    section: sanitizeVideoSection(row.section ? String(row.section) : 'home'),
    video_url: sanitizeVideoUrl(row.video_url ? String(row.video_url) : '') || '',
    mobile_video_url: sanitizeVideoUrl(row.mobile_video_url ? String(row.mobile_video_url) : null),
    poster_url: sanitizeVideoUrl(row.poster_url ? String(row.poster_url) : null),
    fallback_image_url: sanitizeVideoUrl(
      row.fallback_image_url ? String(row.fallback_image_url) : null
    ),
    is_enabled: row.is_enabled !== false,
    autoplay: row.autoplay !== false,
    muted: row.muted !== false,
    loop: row.loop !== false,
    plays_inline: row.plays_inline !== false,
    overlay_intensity: normalizeOverlayIntensity(
      typeof row.overlay_intensity === 'number' ? row.overlay_intensity : Number(row.overlay_intensity),
      62
    ),
    overlay_tint: sanitizeOverlayTint(row.overlay_tint ? String(row.overlay_tint) : 'emerald-dark'),
    object_position: sanitizeVideoPosition(row.object_position ? String(row.object_position) : 'center'),
    animation_style: row.animation_style ? String(row.animation_style) : null,
    visual_theme: row.visual_theme ? String(row.visual_theme) : null,
    duration_seconds:
      typeof row.duration_seconds === 'number'
        ? row.duration_seconds
        : row.duration_seconds
        ? Number(row.duration_seconds) || null
        : null,
    display_order: typeof row.display_order === 'number' ? row.display_order : idx + 1,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

/**
 * Selects the highest-priority enabled video animation assigned to a given section.
 * Returns null if no active video with a valid video or fallback media URL exists.
 */
export function getActiveSectionVideo(
  videos: SiteVideoAnimation[],
  section: VideoSectionId
): SiteVideoAnimation | null {
  if (!Array.isArray(videos) || videos.length === 0) return null;
  const matching = videos
    .filter((v) => v.section === section && v.is_enabled)
    .filter((v) => Boolean(sanitizeVideoUrl(v.video_url) || sanitizeVideoUrl(v.poster_url) || sanitizeVideoUrl(v.fallback_image_url)))
    .sort((a, b) => a.display_order - b.display_order);
  return matching[0] ?? null;
}

export const VIDEO_SECTION_TO_MEDIA_SECTION: Record<
  VideoSectionId,
  WebsiteMediaSectionKey | null
> = {
  home: 'homepage_hero',
  about: 'about_agency',
  services: 'our_services',
  development: 'why_nitrox',
  projects: 'featured_projects',
  skills: null,
  certificates: 'client_reviews',
  experience: null,
  reviews: 'client_reviews',
  solutions: 'why_nitrox',
  team: 'teams',
  contact: 'contact_section',
  footer: 'footer',
};

const STATIC_VIDEO_BASELINE_TS = '2025-01-01T00:00:00.000Z';
const STATIC_MEDIA_BASELINE_TS = '2026-01-15T00:00:00.000Z';

export function isCustomSiteVideoAnimation(item: SiteVideoAnimation): boolean {
  const url = (item.video_url || '').trim();
  if (!item.id.startsWith('vid-')) return true;
  if (url && !url.startsWith('/assets/')) return true;
  return Boolean(
    item.updated_at &&
      item.updated_at !== STATIC_VIDEO_BASELINE_TS &&
      item.updated_at !== item.created_at
  );
}

export function isCustomWebsiteSectionVideo(item: WebsiteSectionMedia): boolean {
  const url = (item.media_url || '').trim();
  if (!item.id.startsWith('wsm-')) return true;
  if (url && !url.startsWith('/assets/')) return true;
  return Boolean(
    item.updated_at &&
      item.updated_at !== STATIC_MEDIA_BASELINE_TS &&
      item.updated_at !== item.created_at
  );
}

export function websiteSectionMediaToSiteVideoAnimation(
  item: WebsiteSectionMedia,
  section: VideoSectionId
): SiteVideoAnimation {
  const videoUrl = sanitizeVideoUrl(item.media_url) || '';
  const mobileVideoUrl = sanitizeVideoUrl(item.mobile_media_url);
  const posterUrl = sanitizeVideoUrl(item.thumbnail_url);
  return {
    id: `wsm-anim-${item.id}`,
    title: item.title || 'Section Video',
    section,
    video_url: videoUrl,
    mobile_video_url: mobileVideoUrl,
    poster_url: posterUrl,
    fallback_image_url: posterUrl,
    is_enabled: item.is_published !== false,
    autoplay: true,
    muted: true,
    loop: true,
    plays_inline: true,
    overlay_intensity: 58,
    overlay_tint: 'emerald-dark',
    object_position: 'center',
    animation_style: 'Website Media CMS Video',
    visual_theme: item.description || null,
    duration_seconds: null,
    display_order: item.display_order || 1,
    created_at: item.created_at || STATIC_MEDIA_BASELINE_TS,
    updated_at: item.updated_at || item.created_at || STATIC_MEDIA_BASELINE_TS,
  };
}

function toTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Resolves the active section background video across BOTH `site_video_animations`
 * (Video Animation Manager) and published `website_section_media` (Website Media Manager).
 * Custom non-baseline uploads take precedence over untouched baselines; when both CMS
 * modules have custom entries, the more recently updated record wins.
 */
export function resolveSectionOrMediaVideo(
  videoAnimations: SiteVideoAnimation[],
  sectionMedia: WebsiteSectionMedia[],
  section: VideoSectionId
): SiteVideoAnimation | null {
  const sectionAnims = (videoAnimations || []).filter((v) => v.section === section);
  const enabledAnims = sectionAnims
    .filter((v) => v.is_enabled)
    .filter((v) =>
      Boolean(
        sanitizeVideoUrl(v.video_url) ||
          sanitizeVideoUrl(v.poster_url) ||
          sanitizeVideoUrl(v.fallback_image_url)
      )
    )
    .sort((a, b) => a.display_order - b.display_order);

  const customAnims = enabledAnims.filter(isCustomSiteVideoAnimation);

  const mediaKey = VIDEO_SECTION_TO_MEDIA_SECTION[section];
  const publishedMediaVideos = mediaKey
    ? (sectionMedia || [])
        .filter(
          (m) =>
            m.section_key === mediaKey &&
            m.media_type === 'video' &&
            m.is_published !== false &&
            m.is_deleted !== true &&
            Boolean(sanitizeVideoUrl(m.media_url))
        )
        .sort((a, b) => {
          if (Boolean(a.is_primary) !== Boolean(b.is_primary)) {
            return a.is_primary ? -1 : 1;
          }
          return (a.display_order || 0) - (b.display_order || 0);
        })
    : [];

  const customMediaVideos = publishedMediaVideos.filter(isCustomWebsiteSectionVideo);

  if (customAnims.length > 0 && customMediaVideos.length > 0) {
    const topAnim = customAnims[0];
    const topMedia = customMediaVideos[0];
    if (toTimestampMs(topMedia.updated_at) > toTimestampMs(topAnim.updated_at)) {
      return websiteSectionMediaToSiteVideoAnimation(topMedia, section);
    }
    return topAnim;
  }

  if (customAnims.length > 0) {
    return customAnims[0];
  }

  if (customMediaVideos.length > 0) {
    return websiteSectionMediaToSiteVideoAnimation(customMediaVideos[0], section);
  }

  // Respect explicit Admin disable if entries exist for this section and all are disabled
  if (sectionAnims.length > 0 && enabledAnims.length === 0) {
    return null;
  }

  const baselineAnim = enabledAnims[0] ?? null;
  if (baselineAnim) return baselineAnim;

  if (publishedMediaVideos.length > 0) {
    return websiteSectionMediaToSiteVideoAnimation(publishedMediaVideos[0], section);
  }

  return null;
}

const INTERIOR_MEDIA_SECTIONS: WebsiteMediaSectionKey[] = [
  'contact_section',
  'about_agency',
  'our_services',
  'featured_projects',
  'why_nitrox',
  'client_reviews',
];

const MEDIA_SECTION_TO_VIDEO_SECTION: Partial<Record<WebsiteMediaSectionKey, VideoSectionId>> = {
  contact_section: 'contact',
  about_agency: 'about',
  our_services: 'services',
  featured_projects: 'projects',
  why_nitrox: 'development',
  client_reviews: 'certificates',
};

/**
 * Resolves the interior page backdrop video across `site_video_animations` and
 * `website_section_media`, honoring newly uploaded interior videos and explicit disables.
 */
export function resolveInteriorBackdropMedia(
  videoAnimations: SiteVideoAnimation[],
  sectionMedia: WebsiteSectionMedia[],
  defaultVideoUrl: string,
  defaultPosterUrl: string
): {
  videoUrl: string;
  posterUrl: string;
  isEnabled: boolean;
  autoplay: boolean;
  sourceVideo: SiteVideoAnimation | null;
} {
  const interiorAnims = (videoAnimations || []).filter(
    (v) => v.section !== 'home' && v.section !== 'footer'
  );
  const enabledAnims = interiorAnims
    .filter((v) => v.is_enabled && Boolean(sanitizeVideoUrl(v.video_url)))
    .sort((a, b) => a.display_order - b.display_order);

  const customAnims = enabledAnims.filter(isCustomSiteVideoAnimation);

  const publishedInteriorMedia = (sectionMedia || [])
    .filter(
      (m) =>
        INTERIOR_MEDIA_SECTIONS.includes(m.section_key) &&
        m.media_type === 'video' &&
        m.slot_key !== 'support_video' &&
        m.is_published !== false &&
        m.is_deleted !== true &&
        Boolean(sanitizeVideoUrl(m.media_url))
    )
    .sort((a, b) => {
      const aPriority = a.section_key === 'contact_section' ? 0 : 1;
      const bPriority = b.section_key === 'contact_section' ? 0 : 1;
      if (aPriority !== bPriority) return aPriority - bPriority;
      return (a.display_order || 0) - (b.display_order || 0);
    });

  const customMediaVideos = publishedInteriorMedia.filter(isCustomWebsiteSectionVideo);

  let chosenAnim: SiteVideoAnimation | null = null;
  if (customAnims.length > 0 && customMediaVideos.length > 0) {
    const topAnim =
      customAnims.find((v) => v.section === 'contact') || customAnims[0];
    const topMedia =
      customMediaVideos.find((m) => m.section_key === 'contact_section') || customMediaVideos[0];
    chosenAnim =
      toTimestampMs(topMedia.updated_at) > toTimestampMs(topAnim.updated_at)
        ? websiteSectionMediaToSiteVideoAnimation(
            topMedia,
            MEDIA_SECTION_TO_VIDEO_SECTION[topMedia.section_key] || 'contact'
          )
        : topAnim;
  } else if (customAnims.length > 0) {
    chosenAnim = customAnims.find((v) => v.section === 'contact') || customAnims[0];
  } else if (customMediaVideos.length > 0) {
    const topMedia =
      customMediaVideos.find((m) => m.section_key === 'contact_section') || customMediaVideos[0];
    chosenAnim = websiteSectionMediaToSiteVideoAnimation(
      topMedia,
      MEDIA_SECTION_TO_VIDEO_SECTION[topMedia.section_key] || 'contact'
    );
  } else if (enabledAnims.length > 0) {
    chosenAnim = enabledAnims.find((v) => v.section === 'contact') || enabledAnims[0];
  }

  if (chosenAnim) {
    return {
      videoUrl: sanitizeVideoUrl(chosenAnim.video_url) || defaultVideoUrl,
      posterUrl:
        sanitizeVideoUrl(chosenAnim.poster_url || chosenAnim.fallback_image_url) ||
        defaultPosterUrl,
      isEnabled: chosenAnim.is_enabled,
      autoplay: chosenAnim.autoplay,
      sourceVideo: chosenAnim,
    };
  }

  if (interiorAnims.length > 0 && interiorAnims.every((v) => v.is_enabled === false)) {
    return {
      videoUrl: '',
      posterUrl: defaultPosterUrl,
      isEnabled: false,
      autoplay: false,
      sourceVideo: null,
    };
  }

  return {
    videoUrl: defaultVideoUrl,
    posterUrl: defaultPosterUrl,
    isEnabled: true,
    autoplay: true,
    sourceVideo: null,
  };
}

/**
 * Resolves whether to load mobile_video_url or desktop video_url based on viewport width.
 */
export function resolveVideoSource(
  video: Pick<SiteVideoAnimation, 'video_url' | 'mobile_video_url'>,
  viewportWidth: number
): string | null {
  const isMobile = viewportWidth > 0 && viewportWidth < 768;
  if (isMobile) {
    const mobileSafe = sanitizeVideoUrl(video.mobile_video_url);
    if (mobileSafe) return mobileSafe;
  }
  return sanitizeVideoUrl(video.video_url);
}

export function resolveFallbackImage(
  video: Pick<SiteVideoAnimation, 'poster_url' | 'fallback_image_url'>
): string | null {
  return sanitizeVideoUrl(video.fallback_image_url) || sanitizeVideoUrl(video.poster_url);
}

export interface AmbientPlaybackDecisionInput {
  isEnabled: boolean;
  autoplay: boolean;
  prefersReducedMotion: boolean;
  saveData: boolean;
  globalAnimationsEnabled: boolean;
  hasVideoError: boolean;
  isInViewport: boolean;
}

/**
 * Determines whether the background <video> element should render & actively play
 * versus displaying only the static poster / fallback image.
 */
export function shouldRenderAmbientVideo(
  input: Omit<AmbientPlaybackDecisionInput, 'isInViewport'>
): boolean {
  if (!input.isEnabled) return false;
  if (input.hasVideoError) return false;
  if (input.prefersReducedMotion) return false;
  if (input.saveData) return false;
  if (!input.globalAnimationsEnabled) return false;
  return true;
}

export function shouldPlayAmbientVideo(input: AmbientPlaybackDecisionInput): boolean {
  if (!shouldRenderAmbientVideo(input)) return false;
  if (!input.autoplay) return false;
  return input.isInViewport;
}

/**
 * Generates an inline CSS background gradient string for readable dark-glass text overlays.
 */
export function buildOverlayBackground(
  tint: VideoOverlayTint,
  intensityPercent: number
): string {
  const clamped = normalizeOverlayIntensity(intensityPercent, 62);
  const alpha = Number((clamped / 100).toFixed(2));
  const softAlpha = Number(Math.max(0.24, alpha * 0.6).toFixed(2));
  const strongAlpha = Number(Math.min(0.95, alpha + 0.22).toFixed(2));

  switch (tint) {
    case 'left-scrim':
      return `linear-gradient(95deg, rgba(8, 13, 32, ${strongAlpha}) 0%, rgba(14, 29, 77, ${alpha}) 54%, rgba(8, 13, 32, ${softAlpha}) 100%)`;
    case 'radial-dark':
      return `radial-gradient(circle at 75% 45%, rgba(22, 75, 255, ${softAlpha}) 0%, rgba(11, 20, 52, ${alpha}) 58%, rgba(8, 13, 32, ${strongAlpha}) 100%)`;
    case 'emerald-dark':
      return `linear-gradient(135deg, rgba(8, 13, 32, ${strongAlpha}) 0%, rgba(16, 42, 128, ${alpha}) 55%, rgba(8, 13, 32, ${softAlpha}) 100%)`;
    case 'dark':
    default:
      return `linear-gradient(180deg, rgba(8, 13, 32, ${alpha}) 0%, rgba(8, 13, 32, ${strongAlpha}) 100%)`;
  }
}
