// Deterministic manifest for essential local optimized brand assets.
// All dynamic agency photography & videos are managed via Admin + Supabase Storage.

export interface OptimizedLocalImageVariant {
  width: number;
  height: number;
  smWidth: number;
  fullWidth: number;
  webp: string;
  webpSm: string;
  avif?: string;
  avifSm?: string;
}

export const LOCAL_OPTIMIZED_IMAGE_VARIANTS: Record<string, OptimizedLocalImageVariant> = {
  "/assets/nitrox-logo-official.png": {
    width: 520,
    height: 214,
    smWidth: 260,
    fullWidth: 520,
    webp: "/assets/optimized/nitrox-logo-official.webp",
    webpSm: "/assets/optimized/nitrox-logo-official-260w.webp",
    avif: "/assets/optimized/nitrox-logo-official.avif",
    avifSm: "/assets/optimized/nitrox-logo-official-260w.avif",
  },
  "/assets/optimized/showcase/hero_human_hand_reach_1797149551235.webp": {
    width: 960,
    height: 512,
    smWidth: 480,
    fullWidth: 960,
    webp: "/assets/optimized/showcase/hero_human_hand_reach_1797149551235.webp",
    webpSm: "/assets/optimized/showcase/hero_human_hand_reach_1797149551235-480w.webp",
  },
  "/assets/optimized/showcase/hero_robotic_hand_reach_1797149516535.webp": {
    width: 960,
    height: 507,
    smWidth: 480,
    fullWidth: 960,
    webp: "/assets/optimized/showcase/hero_robotic_hand_reach_1797149516535.webp",
    webpSm: "/assets/optimized/showcase/hero_robotic_hand_reach_1797149516535-480w.webp",
  },
};

export const LOCAL_VIDEO_POSTER_FALLBACKS: Record<string, string> = {};

export interface OptimizedVideoSourceVariant {
  mp4: string;
  webm?: string;
}

export const LOCAL_OPTIMIZED_VIDEO_SOURCES: Record<string, OptimizedVideoSourceVariant> = {};

const REMOVED_DEMO_ASSET_PREFIXES = [
  '/assets/aistudio/',
  '/assets/video-posters/',
  '/assets/optimized/aistudio/',
  '/assets/optimized/video-posters/',
  '/assets/optimized/showcase/',
  '/src/assets/',
] as const;

/**
 * Identifies local demo media paths that were intentionally removed from `public/assets/`.
 * Preserves official brand and core Hero design assets (`nitrox-logo-official`,
 * `hero_human_hand_reach`, `hero_robotic_hand_reach`).
 */
export function isRemovedDemoAssetPath(urlOrPath: string | null | undefined): boolean {
  if (!urlOrPath || typeof urlOrPath !== 'string') return false;
  const trimmed = urlOrPath.trim();
  if (!trimmed) return false;

  let pathname = trimmed.split('?')[0].split('#')[0];
  if (/^https?:\/\//i.test(pathname)) {
    try {
      pathname = new URL(pathname).pathname;
    } catch {
      return false;
    }
  }

  const lower = pathname.toLowerCase();
  if (
    lower.includes('nitrox-logo-official') ||
    lower.includes('hero_human_hand_reach') ||
    lower.includes('hero_robotic_hand_reach')
  ) {
    return false;
  }
  return REMOVED_DEMO_ASSET_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function stripRemovedDemoAssetUrl(urlOrPath: string | null | undefined): string | null {
  if (!urlOrPath || typeof urlOrPath !== 'string') return null;
  const trimmed = urlOrPath.trim();
  if (!trimmed || isRemovedDemoAssetPath(trimmed)) return null;
  return trimmed;
}

