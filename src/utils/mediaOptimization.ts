import {
  LOCAL_OPTIMIZED_IMAGE_VARIANTS,
  LOCAL_OPTIMIZED_VIDEO_SOURCES,
  LOCAL_VIDEO_POSTER_FALLBACKS,
  stripRemovedDemoAssetUrl,
} from '../data/optimizedMediaManifest';
import { withBasePath } from './basePath';

function resolveLocalAssetWithBase(url: string): string {
  if (!url) return url;
  if (url.startsWith('/assets/') || url.startsWith('/src/assets/')) {
    return withBasePath(url);
  }
  return url;
}

function resolveLocalSrcSetWithBase(srcSet: string | undefined): string | undefined {
  if (!srcSet) return srcSet;
  return srcSet
    .split(',')
    .map((entry) => {
      const parts = entry.trim().split(/\s+/);
      if (parts[0]) {
        parts[0] = resolveLocalAssetWithBase(parts[0]);
      }
      return parts.join(' ');
    })
    .join(', ');
}

export interface NetworkMediaProfile {
  saveData: boolean;
  effectiveType: 'slow-2g' | '2g' | '3g' | '4g' | 'unknown';
  isSlowConnection: boolean;
  isMobileViewport: boolean;
  prefersReducedMotion: boolean;
}

export interface ResponsiveImageOptions {
  sizes?: string;
  maxWidth?: number;
  quality?: number;
  network?: NetworkMediaProfile;
  preferSmall?: boolean;
}

export interface ResponsiveImagePlan {
  src: string;
  originalFallback: string;
  avifSrcSet?: string;
  webpSrcSet?: string;
  fallbackSrcSet?: string;
  sizes: string;
  width?: number;
  height?: number;
  isLocalOptimized: boolean;
  isUnsplash: boolean;
  isSupabaseTransform: boolean;
}

export interface OptimizedVideoSourcePlan {
  primaryMp4: string;
  webm?: string;
  originalSrc: string;
  posterFallback?: string;
  isLocalOptimized: boolean;
}

let supabaseTransformRuntimeDisabled = false;

export function markSupabaseImageTransformUnsupported(): void {
  supabaseTransformRuntimeDisabled = true;
}

export function __resetSupabaseTransformFlagForTests(): void {
  supabaseTransformRuntimeDisabled = false;
}

/**
 * Supabase Image Transformations (`/storage/v1/render/image/public/...`) require
 * Supabase Pro+ with Image Transformations enabled.
 * Gate behind `VITE_SUPABASE_IMAGE_TRANSFORMATIONS=true` AND disable permanently
 * for the session if any transformed image fails to load, falling back to `/object/public/`.
 */
export function isSupabaseImageTransformEnabled(): boolean {
  if (supabaseTransformRuntimeDisabled) return false;
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    return env?.VITE_SUPABASE_IMAGE_TRANSFORMATIONS === 'true';
  } catch {
    return false;
  }
}

export function getNetworkMediaProfile(): NetworkMediaProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      saveData: false,
      effectiveType: '4g',
      isSlowConnection: false,
      isMobileViewport: false,
      prefersReducedMotion: false,
    };
  }

  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
    mozConnection?: { saveData?: boolean; effectiveType?: string };
    webkitConnection?: { saveData?: boolean; effectiveType?: string };
  };
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  const saveData = Boolean(conn?.saveData);
  const rawType = (conn?.effectiveType || '4g') as NetworkMediaProfile['effectiveType'];
  const isSlowConnection =
    saveData || rawType === 'slow-2g' || rawType === '2g';
  const isMobileViewport = window.innerWidth <= 640;
  const prefersReducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  );

  return {
    saveData,
    effectiveType: rawType || 'unknown',
    isSlowConnection,
    isMobileViewport,
    prefersReducedMotion,
  };
}

function normalizeLocalAssetPath(raw: string): string {
  const clean = raw.trim().split('?')[0].split('#')[0];
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function buildUnsplashResponsiveUrl(
  rawUrl: string,
  width: number,
  quality: number
): string {
  try {
    const url = new URL(rawUrl);
    url.searchParams.set('auto', 'format');
    url.searchParams.set('fit', url.searchParams.get('fit') || 'crop');
    url.searchParams.set('w', String(width));
    url.searchParams.set('q', String(quality));
    return url.toString();
  } catch {
    return rawUrl;
  }
}

export function buildSupabaseTransformUrl(
  rawUrl: string,
  width: number,
  quality = 78
): string {
  const marker = '/storage/v1/object/public/';
  const renderMarker = '/storage/v1/render/image/public/';
  if (!rawUrl.includes(marker)) return rawUrl;
  const [base, rest] = rawUrl.split(marker);
  const pathWithoutQuery = (rest || '').split('?')[0];
  return `${base}${renderMarker}${pathWithoutQuery}?width=${width}&quality=${quality}&resize=contain`;
}

/**
 * Generates an optimal image delivery plan (`<picture>` sources + `srcSet` + `sizes` + dimensions)
 * without ever breaking original URLs.
 */
export function buildResponsiveImagePlan(
  rawSrc: string | null | undefined,
  options: ResponsiveImageOptions = {}
): ResponsiveImagePlan {
  const src = stripRemovedDemoAssetUrl(rawSrc) || '';
  const sizes = options.sizes || '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 800px';
  const net = options.network || {
    saveData: false,
    effectiveType: '4g' as const,
    isSlowConnection: false,
    isMobileViewport: false,
    prefersReducedMotion: false,
  };

  if (!src || src.startsWith('data:') || src.startsWith('blob:') || src.toLowerCase().endsWith('.svg')) {
    return {
      src,
      originalFallback: src,
      sizes,
      isLocalOptimized: false,
      isUnsplash: false,
      isSupabaseTransform: false,
    };
  }

  // 1. Local static assets mapped in manifest -> serve AVIF + WebP + responsive widths
  if (src.startsWith('/assets/') || src.startsWith('/src/assets/')) {
    const normalized = normalizeLocalAssetPath(src);
    const variant = LOCAL_OPTIMIZED_IMAGE_VARIANTS[normalized];
    if (variant) {
      const useSmallOnly = net.isSlowConnection || Boolean(options.preferSmall);
      const avifSrcSet =
        variant.avif && variant.avifSm
          ? useSmallOnly
            ? `${variant.avifSm} ${variant.smWidth}w`
            : `${variant.avifSm} ${variant.smWidth}w, ${variant.avif} ${variant.fullWidth}w`
          : undefined;
      const webpSrcSet = useSmallOnly
        ? `${variant.webpSm} ${variant.smWidth}w`
        : `${variant.webpSm} ${variant.smWidth}w, ${variant.webp} ${variant.fullWidth}w`;
      return {
        src: resolveLocalAssetWithBase(useSmallOnly ? variant.webpSm : variant.webp),
        originalFallback: resolveLocalAssetWithBase(
          src.startsWith('/src/assets/') ? variant.webp : src
        ),
        avifSrcSet: resolveLocalSrcSetWithBase(avifSrcSet),
        webpSrcSet: resolveLocalSrcSetWithBase(webpSrcSet),
        sizes,
        width: variant.width,
        height: variant.height,
        isLocalOptimized: true,
        isUnsplash: false,
        isSupabaseTransform: false,
      };
    }
  }

  // 2. Unsplash CDN URLs -> build responsive srcSet (400w / 720w / 1080w)
  if (src.includes('images.unsplash.com/')) {
    const baseQ = net.isSlowConnection ? 58 : (options.quality ?? 76);
    const capW = net.isSlowConnection
      ? 480
      : options.preferSmall
      ? 420
      : options.maxWidth ?? 1080;

    const widths = [380, 680, 1080].filter((w) => w <= Math.max(480, capW));
    const finalWidths = widths.length > 0 ? widths : [480];
    const fallbackSrcSet = finalWidths
      .map((w) => `${buildUnsplashResponsiveUrl(src, w, baseQ)} ${w}w`)
      .join(', ');
    const defaultW = net.isSlowConnection
      ? 420
      : options.preferSmall
      ? 400
      : Math.min(capW, 800);

    return {
      src: buildUnsplashResponsiveUrl(src, defaultW, baseQ),
      originalFallback: src,
      fallbackSrcSet,
      sizes,
      isLocalOptimized: false,
      isUnsplash: true,
      isSupabaseTransform: false,
    };
  }

  // 3. Supabase Public Storage URLs -> conditional Image Transformation when enabled
  if (
    src.includes('/storage/v1/object/public/') &&
    isSupabaseImageTransformEnabled()
  ) {
    const baseQ = net.isSlowConnection ? 62 : (options.quality ?? 78);
    const capW = net.isSlowConnection
      ? 480
      : options.preferSmall
      ? 360
      : options.maxWidth ?? 1080;
    const widths = [360, 720, 1080].filter((w) => w <= Math.max(480, capW));
    const finalWidths = widths.length > 0 ? widths : [360];
    const fallbackSrcSet = finalWidths
      .map((w) => `${buildSupabaseTransformUrl(src, w, baseQ)} ${w}w`)
      .join(', ');

    return {
      src: buildSupabaseTransformUrl(src, finalWidths[finalWidths.length - 1], baseQ),
      originalFallback: src,
      fallbackSrcSet,
      sizes,
      isLocalOptimized: false,
      isUnsplash: false,
      isSupabaseTransform: true,
    };
  }

  return {
    src: resolveLocalAssetWithBase(src),
    originalFallback: resolveLocalAssetWithBase(src),
    sizes,
    isLocalOptimized: false,
    isUnsplash: false,
    isSupabaseTransform: false,
  };
}

/**
 * Resolves optimized compressed MP4 / WebM & fallback poster for a video URL.
 */
export function resolveOptimizedVideoSources(
  rawSrc: string | null | undefined,
  explicitPoster?: string | null
): OptimizedVideoSourcePlan {
  const src = stripRemovedDemoAssetUrl(rawSrc) || '';
  const normalized = src.startsWith('/assets/') ? normalizeLocalAssetPath(src) : src;
  const variant = LOCAL_OPTIMIZED_VIDEO_SOURCES[normalized];
  const manifestPoster = LOCAL_VIDEO_POSTER_FALLBACKS[normalized];

  let resolvedPoster = stripRemovedDemoAssetUrl(explicitPoster) || undefined;
  if (resolvedPoster && (resolvedPoster.startsWith('/assets/') || resolvedPoster.startsWith('/src/assets/'))) {
    const posterVariant = LOCAL_OPTIMIZED_IMAGE_VARIANTS[normalizeLocalAssetPath(resolvedPoster)];
    if (posterVariant) {
      resolvedPoster = posterVariant.webpSm || posterVariant.webp;
    }
  }

  return {
    primaryMp4: resolveLocalAssetWithBase(variant?.mp4 || src),
    webm: variant?.webm ? resolveLocalAssetWithBase(variant.webm) : undefined,
    originalSrc: resolveLocalAssetWithBase(src),
    posterFallback:
      resolvedPoster || manifestPoster
        ? resolveLocalAssetWithBase(resolvedPoster || manifestPoster || '')
        : undefined,
    isLocalOptimized: Boolean(variant),
  };
}

/**
 * Pure guard deciding whether an uploaded image should be auto-compressed to WebP.
 * - Compresses oversized raster JPEG/PNG uploads (> 140 KB by default) to prevent multi-MB storage uploads.
 * - Never double-compresses already-optimized WebP/AVIF/SVG/GIF files or small images.
 */
export function shouldAutoOptimizeImageUpload(
  file: { type?: string; name?: string; size: number },
  minBytesToOptimize = 140 * 1024
): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();

  // Skip already-modern or vector/animated formats to avoid double-compression or losing animation
  if (
    mime === 'image/webp' ||
    mime === 'image/avif' ||
    mime === 'image/svg+xml' ||
    mime === 'image/gif' ||
    /\.(webp|avif|svg|gif)$/i.test(name)
  ) {
    return false;
  }

  const isCompressibleRaster =
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    /\.(jpe?g|png)$/i.test(name);

  return isCompressibleRaster && file.size >= minBytesToOptimize;
}

/**
 * Automatically optimizes oversized JPEG/PNG uploads into crisp WebP (preserving transparency)
 * up to `maxWidth` (default 1600px) before sending to Supabase Storage.
 * Falls back cleanly to the original File if already optimized or compression saves < 15%.
 */
export async function optimizeImageForUpload(
  file: File,
  options: { maxWidth?: number; quality?: number; minBytesToOptimize?: number } = {}
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  const minBytes = options.minBytesToOptimize ?? 140 * 1024;
  if (!shouldAutoOptimizeImageUpload(file, minBytes)) {
    return file;
  }

  const maxWidth = options.maxWidth ?? 1600;
  const quality = options.quality ?? 0.84;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/webp', quality)
    );

    if (!blob || blob.size >= file.size * 0.85) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'media';
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Automatically optimizes uploaded promotional ad posters into AVIF or WebP
 * (max edge 1920px so 4:5, 9:16, 1:1, and 16:9 posters stay sharp without bloating storage).
 * Falls back cleanly to the original File if already AVIF/WebP or compression does not reduce size.
 */
export async function optimizeAdPosterForUpload(
  file: File,
  options: { maxEdgePx?: number; quality?: number; minBytesToOptimize?: number } = {}
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  const minBytes = options.minBytesToOptimize ?? 36 * 1024;
  if (!shouldAutoOptimizeImageUpload(file, minBytes)) {
    return file;
  }

  const maxEdgePx = options.maxEdgePx ?? 1920;
  const quality = options.quality ?? 0.84;
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Poster decode failed'));
      el.src = objectUrl;
    });

    const longestEdge = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
    const scale = longestEdge > maxEdgePx ? maxEdgePx / longestEdge : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const encodeAs = (mime: string, q: number) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), mime, q)
      );

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'ad-poster';

    // Try AVIF first when browser encoder produces genuine AVIF, else WebP
    const avifBlob = await encodeAs('image/avif', Math.max(0.6, quality - 0.08));
    if (avifBlob && avifBlob.type === 'image/avif' && avifBlob.size < file.size * 0.85) {
      return new File([avifBlob], `${baseName}.avif`, { type: 'image/avif' });
    }

    const webpBlob = await encodeAs('image/webp', quality);
    if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size < file.size * 0.88) {
      return new File([webpBlob], `${baseName}.webp`, { type: 'image/webp' });
    }

    return file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates an optimized WebP thumbnail File in the browser using an offscreen Canvas
 * when Admin uploads raster images (JPEG/PNG/WebP > 45 KB).
 * Original file is NEVER altered or discarded; this creates a lightweight companion thumbnail.
 */
export async function generateOptimizedWebpThumbnail(
  file: File,
  options: { maxWidth?: number; quality?: number; minBytesToOptimize?: number } = {}
): Promise<File | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const mime = (file.type || '').toLowerCase();
  const isRasterImage =
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/png' ||
    mime === 'image/webp';
  if (!isRasterImage) return null;

  const minBytes = options.minBytesToOptimize ?? 35 * 1024;
  if (file.size < minBytes) return null;

  const maxWidth = options.maxWidth ?? 640;
  const quality = options.quality ?? 0.8;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/webp', quality)
    );
    if (!blob || blob.size >= file.size * 0.92) {
      return null;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'media';
    return new File([blob], `${baseName}_thumb.webp`, { type: 'image/webp' });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates a lightweight WebP poster frame from an uploaded video file in Admin Panel.
 */
export async function generateVideoPosterFile(
  file: File,
  options: { maxWidth?: number; quality?: number } = {}
): Promise<File | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (!file.type.startsWith('video/')) return null;

  const maxWidth = options.maxWidth ?? 640;
  const quality = options.quality ?? 0.76;
  const objectUrl = URL.createObjectURL(file);

  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('timeout')), 6000);
      video.onloadeddata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('video decode failed'));
      };
    });

    if (!video.videoWidth || !video.videoHeight) return null;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const targetW = Math.max(1, Math.round(video.videoWidth * scale));
    const targetH = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/webp', quality)
    );
    if (!blob) return null;

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
    return new File([blob], `${baseName}_poster.webp`, { type: 'image/webp' });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
