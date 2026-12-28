/**
 * Pure state machine and timing helpers for the new NITROX Technology
 * loading & welcome intro sequence:
 *   - First visit in session: New NITROX Loading Animation ('loading') -> Welcome Screen ('welcome') -> Home Page ('done').
 *   - Normal refresh in existing session: Short, elegant refresh transition ('refresh', ~480ms) -> Home Page ('done').
 *   - Internal navigation: Smooth page transitions without replaying the intro.
 *   - Admin routes or explicit bypass query params (?skipIntro=1): Immediate ('done').
 */

export type IntroPhase = 'loading' | 'welcome' | 'refresh' | 'done';

export const INTRO_LOADING_DURATION_MS = 2200;
export const INTRO_WELCOME_DURATION_MS = 1600;
export const INTRO_REFRESH_DURATION_MS = 480;

export const INTRO_SESSION_STORAGE_KEY = 'nitrox_first_visit_intro_seen_v1';

export const INTRO_LOGO_URL = '/assets/nitrox-logo-official.png';

export interface IntroRouteContext {
  pathname: string;
  search?: string;
  hasSeenInSession?: boolean;
  prefersReducedMotion?: boolean;
}

/**
 * Returns true if the current path is an Admin Studio route where the public
 * intro sequence should never block workflow.
 */
export function isAdminRoute(pathname: string): boolean {
  const clean = (pathname || '/').trim().toLowerCase();
  return (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/studio' ||
    clean.startsWith('/studio/')
  );
}

/**
 * Checks whether a query string contains an explicit intro bypass flag
 * (e.g., `?skipIntro=1` or `?noIntro=true`).
 */
export function hasBypassQueryParam(search?: string): boolean {
  if (!search) return false;
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);
  const skip = params.get('skipIntro') || params.get('nointro') || params.get('noIntro');
  return skip === '1' || skip === 'true';
}

/**
 * Determines the starting phase of the intro sequence when the app boots.
 * - Admin routes (`/admin*`) always start at `'done'`.
 * - Explicit bypass query params (`?skipIntro=1`) start at `'done'`.
 * - Reduced motion preference starts at `'done'`.
 * - Normal refresh (`hasSeenInSession === true`) starts at `'refresh'` (short elegant transition).
 * - First visit in session starts at `'loading'` (New Loading Animation -> Welcome Screen -> Home Page).
 */
export function resolveInitialIntroPhase(ctx: IntroRouteContext): IntroPhase {
  if (isAdminRoute(ctx.pathname)) {
    return 'done';
  }
  if (hasBypassQueryParam(ctx.search)) {
    return 'done';
  }
  if (ctx.prefersReducedMotion) {
    return 'done';
  }
  if (ctx.hasSeenInSession) {
    return 'refresh';
  }
  return 'loading';
}

/**
 * Pure state transition function for the intro sequence.
 */
export function getNextIntroPhase(
  currentPhase: IntroPhase,
  action: 'loading_complete' | 'welcome_complete' | 'refresh_complete' | 'skip'
): IntroPhase {
  if (action === 'skip') {
    return 'done';
  }
  if (currentPhase === 'loading' && action === 'loading_complete') {
    return 'welcome';
  }
  if (currentPhase === 'welcome' && action === 'welcome_complete') {
    return 'done';
  }
  if (currentPhase === 'refresh' && action === 'refresh_complete') {
    return 'done';
  }
  return currentPhase;
}

/**
 * Clamps progress percentage between 0 and 100 based on elapsed milliseconds.
 */
export function computeLoadingProgressPercent(
  elapsedMs: number,
  totalDurationMs: number = INTRO_LOADING_DURATION_MS
): number {
  if (totalDurationMs <= 0) return 100;
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= totalDurationMs) return 100;
  return Math.min(100, Math.max(0, Math.round((elapsedMs / totalDurationMs) * 100)));
}
