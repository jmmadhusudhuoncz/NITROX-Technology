export interface SectionVisibilitySample {
  href: string;
  isIntersecting: boolean;
  intersectionRatio: number;
  /** Distance from top of viewport (getBoundingClientRect().top) */
  top: number;
  /** Distance from top of viewport to bottom edge (getBoundingClientRect().bottom) */
  bottom: number;
}

export interface IndicatorGeometry {
  left: number;
  width: number;
  underlineLeft: number;
  underlineWidth: number;
}

/**
 * Resolves which navigation item href matches a given route pathname.
 * Handles aliases like `/service` -> `/services` and `/portfolio/*` -> `/projects`.
 */
export function resolveRouteActiveHref(
  currentPath: string,
  navHrefs: string[]
): string {
  const cleanPath = (currentPath || '/').split('?')[0].split('#')[0] || '/';

  if (cleanPath === '/' || cleanPath === '') {
    return navHrefs.includes('/') ? '/' : navHrefs[0] || '/';
  }

  for (const href of navHrefs) {
    if (href === '/') continue;
    if (cleanPath === href || cleanPath.startsWith(`${href}/`)) {
      return href;
    }
    if (href === '/projects' && (cleanPath === '/portfolio' || cleanPath.startsWith('/portfolio/'))) {
      return href;
    }
    if (href === '/services' && cleanPath === '/service') {
      return href;
    }
    if (href === '/skills' && cleanPath === '/tools') {
      return href;
    }
  }

  return navHrefs.includes('/') ? '/' : navHrefs[0] || '/';
}

/**
 * Deterministically selects the best active section href from current
 * IntersectionObserver entries and viewport state.
 *
 * Strategy:
 * 1. Near top of document (`scrollY <= 80`), keep Home (`/`) active if present.
 * 2. Near bottom of document (`isAtBottom`), prefer the lowest intersecting section
 *    (such as Footer/Contact) so short bottom sections highlight reliably.
 * 3. Otherwise, score intersecting sections by how well they occupy the upper-middle
 *    reading focal line (~30% down from the top of the viewport, just beneath the
 *    sticky header), using visible viewport coverage as tie-breaker.
 */
export function pickBestVisibleSection(
  samples: SectionVisibilitySample[],
  viewportHeight: number,
  scrollY: number,
  isAtBottom: boolean
): string | null {
  if (!samples.length) return null;

  const safeViewportHeight = Math.max(viewportHeight, 1);

  if (scrollY <= 80) {
    const homeSample = samples.find((s) => s.href === '/');
    if (homeSample) return '/';
  }

  const intersecting = samples.filter((s) => s.isIntersecting && s.intersectionRatio > 0);

  if (isAtBottom && intersecting.length > 0) {
    // Choose the section whose bottom edge is lowest (last section on page)
    const bottomMost = [...intersecting].sort((a, b) => b.bottom - a.bottom)[0];
    if (bottomMost) return bottomMost.href;
  }

  if (intersecting.length === 0) {
    // Fallback when between thresholds: pick the last section whose top crossed above focal line
    const focalY = safeViewportHeight * 0.34;
    const passed = samples
      .filter((s) => s.top <= focalY)
      .sort((a, b) => b.top - a.top);
    if (passed.length > 0) return passed[0].href;
    return samples[0].href;
  }

  const focalY = safeViewportHeight * 0.32;

  let bestHref = intersecting[0].href;
  let bestScore = -Infinity;

  for (const sample of intersecting) {
    const visibleTop = Math.max(0, sample.top);
    const visibleBottom = Math.min(safeViewportHeight, sample.bottom);
    const visiblePx = Math.max(0, visibleBottom - visibleTop);
    const viewportShare = visiblePx / safeViewportHeight;

    // Strong bonus when the focal reading line sits inside the section bounds
    const coversFocalLine = sample.top <= focalY && sample.bottom >= focalY;
    const distanceToFocal = coversFocalLine
      ? 0
      : Math.min(Math.abs(sample.top - focalY), Math.abs(sample.bottom - focalY));
    const proximityScore = 1 / (1 + distanceToFocal / (safeViewportHeight * 0.35));

    const score =
      (coversFocalLine ? 2.5 : 0) +
      proximityScore * 1.6 +
      viewportShare * 1.4 +
      sample.intersectionRatio * 0.5;

    if (score > bestScore) {
      bestScore = score;
      bestHref = sample.href;
    }
  }

  return bestHref;
}

/**
 * Computes pixel positions for both the sliding glass pill and the luminous
 * NVIDIA-green bottom underline bar relative to the nav container.
 */
export function computeIndicatorGeometry(
  offsetLeft: number,
  offsetWidth: number,
  underlineInset = 10
): IndicatorGeometry {
  const width = Math.max(0, offsetWidth);
  const clampedInset = Math.min(underlineInset, Math.floor(width / 4));
  return {
    left: Math.max(0, offsetLeft),
    width,
    underlineLeft: Math.max(0, offsetLeft + clampedInset),
    underlineWidth: Math.max(12, width - clampedInset * 2),
  };
}

/**
 * Normalizes a navigation href to its corresponding DOM section id on the Home page.
 */
export function getHomeSectionIdForHref(href: string): string | null {
  switch (href) {
    case '/':
      return 'section-home';
    case '/services':
      return 'section-services';
    case '/solutions':
      return 'section-solutions';
    case '/projects':
      return 'section-projects';
    case '/development':
      return 'section-development';
    case '/skills':
    case '/tools':
      return 'section-skills';
    case '/team':
      return 'section-team';
    case '/certificates':
      return 'section-certificates';
    case '/experience':
      return 'section-experience';
    case '/reviews':
      return 'section-testimonials';
    case '/about':
      return 'section-about';
    case '/contact':
      return 'section-contact';
    default:
      return null;
  }
}
