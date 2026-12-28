export type AdPlacement =
  | 'first_visit_popup'
  | 'homepage_campaign'
  | 'project_page_promotion'
  | 'graphic_design_promotion'
  | 'service_page_promotion';

export type AdFrequency = 'always' | 'once_per_session' | 'once_per_24h';

export type AdDisplayFormat = 'auto' | '4:5' | '9:16' | '1:1' | '16:9';

export type ResolvedAdFormat = '4:5' | '9:16' | '1:1' | '16:9';

export type AdDeviceVisibility = 'all' | 'mobile' | 'desktop';

export interface PromotionalAd {
  id: string;
  title: string;
  description: string | null;
  poster_url: string;
  poster_storage_path: string | null;
  poster_width: number;
  poster_height: number;
  display_format: AdDisplayFormat;
  device_visibility: AdDeviceVisibility;
  destination_url: string | null;
  cta_label: string;
  placement: AdPlacement;
  target_pages: string[];
  is_active: boolean;
  priority: number;
  display_order: number;
  starts_at: string | null;
  ends_at: string | null;
  frequency: AdFrequency;
  impressions_count: number;
  clicks_count: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PromotionalAdDraftInput {
  id?: string;
  title: string;
  description?: string | null;
  poster_url: string;
  poster_storage_path?: string | null;
  poster_width?: number;
  poster_height?: number;
  display_format?: AdDisplayFormat;
  device_visibility?: AdDeviceVisibility;
  destination_url?: string | null;
  cta_label?: string | null;
  placement: AdPlacement;
  target_pages?: string[];
  is_active: boolean;
  priority?: number;
  display_order?: number;
  starts_at?: string | null;
  ends_at?: string | null;
  frequency: AdFrequency;
}

export const AD_POSTER_SPEC = {
  recommendedWidth: 1080,
  recommendedHeight: 1350,
  recommendedAspectRatio: 0.8, // 4:5 portrait
  minAspectRatio: 0.65,
  maxAspectRatio: 0.95,
  maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
  allowedMimeTypes: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
  ] as const,
} as const;

export const AD_FORMAT_DIMENSIONS: Record<
  ResolvedAdFormat,
  { width: number; height: number; ratio: number; label: string }
> = {
  '4:5': { width: 1080, height: 1350, ratio: 0.8, label: '4:5 Portrait' },
  '9:16': { width: 1080, height: 1920, ratio: 9 / 16, label: '9:16 Vertical' },
  '1:1': { width: 1080, height: 1080, ratio: 1, label: '1:1 Square' },
  '16:9': { width: 1920, height: 1080, ratio: 16 / 9, label: '16:9 Landscape' },
};

export const AD_DISPLAY_FORMAT_LABELS: Record<AdDisplayFormat, string> = {
  auto: 'Auto-Detect from Uploaded Poster',
  '4:5': 'Portrait 4:5 (1080 × 1350)',
  '9:16': 'Vertical Story 9:16 (1080 × 1920)',
  '1:1': 'Square 1:1 (1080 × 1080)',
  '16:9': 'Landscape 16:9 (1920 × 1080)',
};

export const AD_DEVICE_VISIBILITY_LABELS: Record<AdDeviceVisibility, string> = {
  all: 'All Devices (Mobile & Desktop)',
  mobile: 'Mobile Only (< 768px)',
  desktop: 'Desktop & Tablet (>= 768px)',
};

export const AD_PLACEMENT_LABELS: Record<AdPlacement, string> = {
  first_visit_popup: 'First-Visit / Global Popup Overlay',
  homepage_campaign: 'Homepage Campaign Slot',
  project_page_promotion: 'Featured Projects & Case Study Slot',
  graphic_design_promotion: 'Graphic Design & Branding Promo',
  service_page_promotion: 'Service Pages Promo Slot',
};

export const AD_FREQUENCY_LABELS: Record<AdFrequency, string> = {
  always: 'Always (Show on matching visits)',
  once_per_session: 'Once per browser session',
  once_per_24h: 'Once every 24 hours',
};

export function normalizeAdPlacement(raw: unknown): AdPlacement {
  switch (String(raw || '').trim()) {
    case 'first_visit_popup':
      return 'first_visit_popup';
    case 'homepage_campaign':
      return 'homepage_campaign';
    case 'project_page_promotion':
      return 'project_page_promotion';
    case 'graphic_design_promotion':
      return 'graphic_design_promotion';
    case 'service_page_promotion':
      return 'service_page_promotion';
    default:
      return 'first_visit_popup';
  }
}

export function normalizeAdFrequency(raw: unknown): AdFrequency {
  switch (String(raw || '').trim()) {
    case 'always':
      return 'always';
    case 'once_per_24h':
      return 'once_per_24h';
    case 'once_per_session':
    default:
      return 'once_per_session';
  }
}

export function normalizeAdDisplayFormat(raw: unknown): AdDisplayFormat {
  switch (String(raw || '').trim()) {
    case '4:5':
      return '4:5';
    case '9:16':
      return '9:16';
    case '1:1':
      return '1:1';
    case '16:9':
      return '16:9';
    case 'auto':
    default:
      return 'auto';
  }
}

export function normalizeAdDeviceVisibility(raw: unknown): AdDeviceVisibility {
  switch (String(raw || '').trim()) {
    case 'mobile':
      return 'mobile';
    case 'desktop':
      return 'desktop';
    case 'all':
    default:
      return 'all';
  }
}

export function resolveEffectiveAdFormat(params: {
  display_format?: AdDisplayFormat | null;
  poster_width?: number | null;
  poster_height?: number | null;
}): ResolvedAdFormat {
  const fmt = normalizeAdDisplayFormat(params.display_format);
  if (fmt !== 'auto') {
    return fmt;
  }
  const w = Math.max(1, Number(params.poster_width) || AD_POSTER_SPEC.recommendedWidth);
  const h = Math.max(1, Number(params.poster_height) || AD_POSTER_SPEC.recommendedHeight);
  const ratio = w / h;

  if (ratio <= 0.67) return '9:16';
  if (ratio <= 0.9) return '4:5';
  if (ratio <= 1.25) return '1:1';
  return '16:9';
}

export interface PopupContainerLayoutSpec {
  resolvedFormat: ResolvedAdFormat;
  aspectRatio: number;
  aspectCssValue: string;
  desktopWidthPx: number;
  desktopWidthClass: string;
  mobileWidthClass: string;
}

/**
 * Computes responsive popup dimensions honoring:
 * - Mobile: 90-92vw (`w-[91vw]`), max-width 420px
 * - Desktop: 440-520px depending on aspect format
 * - Preserved poster aspect ratio so `object-fit: contain` shows 100% of poster cleanly
 */
export function getPopupContainerLayoutSpec(params: {
  display_format?: AdDisplayFormat | null;
  poster_width?: number | null;
  poster_height?: number | null;
}): PopupContainerLayoutSpec {
  const fmt = normalizeAdDisplayFormat(params.display_format);
  const resolvedFormat = resolveEffectiveAdFormat(params);
  const w = Math.max(1, Number(params.poster_width) || AD_FORMAT_DIMENSIONS[resolvedFormat].width);
  const h = Math.max(1, Number(params.poster_height) || AD_FORMAT_DIMENSIONS[resolvedFormat].height);

  // Preserve exact uploaded aspect ratio when in `auto` mode; otherwise lock to chosen format ratio
  const aspectRatio =
    fmt === 'auto' ? w / h : AD_FORMAT_DIMENSIONS[resolvedFormat].ratio;

  let desktopWidthPx = 440;
  let desktopWidthClass = 'md:w-[440px] md:max-w-[440px]';

  if (resolvedFormat === '16:9') {
    desktopWidthPx = 520;
    desktopWidthClass = 'md:w-[520px] md:max-w-[520px]';
  } else if (resolvedFormat === '1:1') {
    desktopWidthPx = 460;
    desktopWidthClass = 'md:w-[460px] md:max-w-[460px]';
  } else {
    // 4:5 or 9:16 portrait
    desktopWidthPx = 440;
    desktopWidthClass = 'md:w-[440px] md:max-w-[440px]';
  }

  return {
    resolvedFormat,
    aspectRatio,
    aspectCssValue:
      fmt === 'auto'
        ? `${w} / ${h}`
        : resolvedFormat.replace(':', ' / '),
    desktopWidthPx,
    desktopWidthClass,
    mobileWidthClass: 'w-[91vw] max-w-[420px]',
  };
}

export function isAdVisibleOnDevice(
  visibility: AdDeviceVisibility | null | undefined,
  viewportWidth?: number
): boolean {
  const normalized = normalizeAdDeviceVisibility(visibility);
  if (normalized === 'all' || typeof viewportWidth !== 'number' || viewportWidth <= 0) {
    return true;
  }
  if (normalized === 'mobile') {
    return viewportWidth < 768;
  }
  return viewportWidth >= 768;
}

/**
 * Validates and normalizes destination links for Ads:
 * - Empty string / null => null (display-only poster, non-clickable redirect)
 * - Relative app paths starting with single `/` (not `//`) => preserved cleanly
 * - `https://` or `http://` => validated URL string
 * - Rejects `javascript:`, `data:`, `vbscript:`, `file:`, protocol-relative `//`
 */
export function sanitizeAdDestinationUrl(raw: string | null | undefined): {
  ok: boolean;
  url: string | null;
  error?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { ok: true, url: null };
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { ok: true, url: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        url: null,
        error: 'Destination URL must use https://, http://, or a relative /path.',
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return {
      ok: false,
      url: null,
      error: 'Invalid Destination URL. Use https://example.com or an internal route like /order.',
    };
  }
}

export function validateAdPosterFileMeta(params: {
  name: string;
  mimeType: string;
  sizeBytes: number;
}): { ok: boolean; error?: string } {
  const mime = (params.mimeType || '').toLowerCase().trim();
  const allowed = new Set<string>(AD_POSTER_SPEC.allowedMimeTypes);
  if (!allowed.has(mime)) {
    return {
      ok: false,
      error: 'Poster must be a JPEG, PNG, WebP, or AVIF image.',
    };
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { ok: false, error: 'Selected poster image file is empty.' };
  }
  if (params.sizeBytes > AD_POSTER_SPEC.maxFileSizeBytes) {
    return {
      ok: false,
      error: 'Ad poster image exceeds 10 MB limit. Compress or resize before uploading.',
    };
  }
  return { ok: true };
}

export function evaluateAdPosterAspect(params: {
  width: number;
  height: number;
}): {
  aspectRatio: number;
  resolvedFormat: ResolvedAdFormat;
  isRecommended4x5: boolean;
  isSupportedStandardFormat: boolean;
  warning: string | null;
} {
  const w = Math.max(1, Number(params.width) || 1080);
  const h = Math.max(1, Number(params.height) || 1350);
  const ratio = w / h;
  const resolvedFormat = resolveEffectiveAdFormat({
    display_format: 'auto',
    poster_width: w,
    poster_height: h,
  });
  const isRecommended4x5 =
    ratio >= AD_POSTER_SPEC.minAspectRatio && ratio <= AD_POSTER_SPEC.maxAspectRatio;

  const targetRatio = AD_FORMAT_DIMENSIONS[resolvedFormat].ratio;
  const relativeDiff = Math.abs(ratio - targetRatio) / targetRatio;
  const isSupportedStandardFormat = relativeDiff <= 0.16;

  if (isSupportedStandardFormat) {
    return {
      aspectRatio: ratio,
      resolvedFormat,
      isRecommended4x5,
      isSupportedStandardFormat: true,
      warning: null,
    };
  }

  return {
    aspectRatio: ratio,
    resolvedFormat,
    isRecommended4x5,
    isSupportedStandardFormat: false,
    warning: `Uploaded poster is ${w}×${h}px (ratio ${ratio.toFixed(2)}). Standard ad formats are 4:5, 9:16, 1:1, or 16:9; popup will adapt cleanly with object-fit: contain.`,
  };
}

export function validatePromotionalAdDraft(
  draft: PromotionalAdDraftInput
): { valid: true; sanitizedUrl: string | null } | { valid: false; error: string } {
  const title = (draft.title || '').trim();
  if (title.length < 2 || title.length > 140) {
    return {
      valid: false,
      error: 'Ad Title must be between 2 and 140 characters.',
    };
  }

  const desc = (draft.description || '').trim();
  if (desc.length > 600) {
    return {
      valid: false,
      error: 'Ad Description cannot exceed 600 characters.',
    };
  }

  const poster = (draft.poster_url || '').trim();
  if (!poster) {
    return {
      valid: false,
      error: 'Please upload an Ad Poster image (4:5, 9:16, 1:1, or 16:9).',
    };
  }

  const urlCheck = sanitizeAdDestinationUrl(draft.destination_url);
  if (!urlCheck.ok) {
    return { valid: false, error: urlCheck.error || 'Invalid destination URL.' };
  }

  if (draft.starts_at && draft.ends_at) {
    const startMs = Date.parse(draft.starts_at);
    const endMs = Date.parse(draft.ends_at);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      return { valid: false, error: 'Invalid schedule start or end timestamp.' };
    }
    if (endMs <= startMs) {
      return { valid: false, error: 'Ad end date must be strictly after start date.' };
    }
  }

  return { valid: true, sanitizedUrl: urlCheck.url };
}

export function normalizePromotionalAdRow(raw: Record<string, unknown>): PromotionalAd {
  return {
    id: String(raw.id || ''),
    title: String(raw.title || 'Sponsored Campaign'),
    description: typeof raw.description === 'string' ? raw.description : null,
    poster_url: String(raw.poster_url || ''),
    poster_storage_path:
      typeof raw.poster_storage_path === 'string' ? raw.poster_storage_path : null,
    poster_width: Number(raw.poster_width) || 1080,
    poster_height: Number(raw.poster_height) || 1350,
    display_format: normalizeAdDisplayFormat(raw.display_format),
    device_visibility: normalizeAdDeviceVisibility(raw.device_visibility),
    destination_url:
      typeof raw.destination_url === 'string' && raw.destination_url.trim()
        ? raw.destination_url.trim()
        : null,
    cta_label:
      typeof raw.cta_label === 'string' && raw.cta_label.trim()
        ? raw.cta_label.trim()
        : 'Learn More',
    placement: normalizeAdPlacement(raw.placement),
    target_pages: Array.isArray(raw.target_pages)
      ? raw.target_pages.map((p) => String(p).trim()).filter(Boolean)
      : [],
    is_active: Boolean(raw.is_active),
    priority: Number.isFinite(Number(raw.priority)) ? Number(raw.priority) : 0,
    display_order: Number.isFinite(Number(raw.display_order))
      ? Number(raw.display_order)
      : 0,
    starts_at: typeof raw.starts_at === 'string' ? raw.starts_at : null,
    ends_at: typeof raw.ends_at === 'string' ? raw.ends_at : null,
    frequency: normalizeAdFrequency(raw.frequency),
    impressions_count: Math.max(0, Number(raw.impressions_count) || 0),
    clicks_count: Math.max(0, Number(raw.clicks_count) || 0),
    created_by: typeof raw.created_by === 'string' ? raw.created_by : null,
    created_at:
      typeof raw.created_at === 'string' ? raw.created_at : new Date().toISOString(),
    updated_at:
      typeof raw.updated_at === 'string' ? raw.updated_at : new Date().toISOString(),
  };
}

export function isPromotionalAdCurrentlyActive(
  ad: PromotionalAd,
  nowMs: number = Date.now()
): boolean {
  if (!ad.is_active || !ad.poster_url.trim()) return false;
  if (ad.starts_at) {
    const startMs = Date.parse(ad.starts_at);
    if (Number.isFinite(startMs) && nowMs < startMs) return false;
  }
  if (ad.ends_at) {
    const endMs = Date.parse(ad.ends_at);
    if (Number.isFinite(endMs) && nowMs >= endMs) return false;
  }
  return true;
}

export function matchesAdTargetPath(
  targetPages: string[],
  pathname: string
): boolean {
  if (!Array.isArray(targetPages) || targetPages.length === 0) return true;
  const cleanPath = (pathname || '/').split('?')[0].toLowerCase() || '/';
  for (const rawPattern of targetPages) {
    const p = rawPattern.trim().toLowerCase();
    if (!p || p === '*' || p === 'all') return true;
    if (p === cleanPath) return true;
    if (p !== '/' && cleanPath.startsWith(p.endsWith('/') ? p : `${p}/`)) {
      return true;
    }
  }
  return false;
}

export interface AdDismissalRecord {
  sessionSeenIds: Set<string>;
  lastSeen24hMap: Record<string, number>;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function isAdSuppressedByFrequency(
  ad: PromotionalAd,
  dismissal: AdDismissalRecord,
  nowMs: number = Date.now()
): boolean {
  if (ad.frequency === 'always') return false;
  if (ad.frequency === 'once_per_session') {
    return dismissal.sessionSeenIds.has(ad.id);
  }
  if (ad.frequency === 'once_per_24h') {
    const lastTs = dismissal.lastSeen24hMap[ad.id];
    return typeof lastTs === 'number' && nowMs - lastTs < TWENTY_FOUR_HOURS_MS;
  }
  return false;
}

export function selectActiveAdsForPlacement(params: {
  ads: PromotionalAd[];
  placement?: AdPlacement;
  pathname: string;
  nowMs?: number;
  viewportWidth?: number;
  dismissal?: AdDismissalRecord;
}): PromotionalAd[] {
  const nowMs = params.nowMs ?? Date.now();
  const dismissal = params.dismissal ?? {
    sessionSeenIds: new Set<string>(),
    lastSeen24hMap: {},
  };

  return params.ads
    .filter((ad) => {
      if (params.placement && ad.placement !== params.placement) return false;
      if (!isPromotionalAdCurrentlyActive(ad, nowMs)) return false;
      if (!isAdVisibleOnDevice(ad.device_visibility, params.viewportWidth)) return false;
      if (!matchesAdTargetPath(ad.target_pages, params.pathname)) return false;
      if (isAdSuppressedByFrequency(ad, dismissal, nowMs)) return false;
      return true;
    })
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (a.display_order !== b.display_order) return a.display_order - b.display_order;
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
}

export function computeAdCtrPercent(impressions: number, clicks: number): string {
  if (!impressions || impressions <= 0) return '0.0%';
  const pct = (clicks / impressions) * 100;
  return `${pct.toFixed(1)}%`;
}
