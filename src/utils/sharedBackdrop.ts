/**
 * Single shared video asset and poster used across all non-Home public pages
 * (About, Services, Solutions, Development, Projects, Tools/Skills, Team,
 * Certificates, Experience, Reviews, Order, Client Portal, Contact).
 */
export const SHARED_INTERIOR_VIDEO_URL = '';

export const SHARED_INTERIOR_POSTER_URL = '';

const SHARED_BACKDROP_EXACT_ROUTES = new Set([
  '/about',
  '/services',
  '/service',
  '/solutions',
  '/development',
  '/projects',
  '/portfolio',
  '/skills',
  '/tools',
  '/team',
  '/certificates',
  '/experience',
  '/reviews',
  '/order',
  '/book',
  '/portal',
  '/client',
  '/contact',
  '/faq',
]);

const SHARED_BACKDROP_PREFIXES = [
  '/services/',
  '/solutions/',
  '/projects/',
  '/portfolio/',
  '/order/',
  '/portal/',
];

/**
 * Returns true for every public page EXCEPT Home (and except Admin/Legal routes).
 */
export function isSharedBackdropRoute(pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (clean === '/') return false;
  if (SHARED_BACKDROP_EXACT_ROUTES.has(clean)) return true;
  return SHARED_BACKDROP_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

export interface BackdropParallaxTransform {
  scale: number;
  translateYPct: number;
}

/**
 * Computes subtle GPU-friendly scroll parallax scale and vertical drift
 * for the shared full-viewport video backdrop.
 */
export function computeBackdropParallax(
  scrollProgress: number,
  enabled: boolean
): BackdropParallaxTransform {
  if (!enabled || !Number.isFinite(scrollProgress)) {
    return { scale: 1.02, translateYPct: 0 };
  }
  const clamped = Math.max(0, Math.min(1, scrollProgress));
  return {
    scale: Number((1.02 + clamped * 0.055).toFixed(4)),
    translateYPct: Number((clamped * 2.4).toFixed(3)),
  };
}
