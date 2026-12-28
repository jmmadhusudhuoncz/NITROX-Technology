/**
 * Pure 3D Coverflow Carousel calculation utilities.
 * Ensures circular infinite wrap-around without blank spaces,
 * smooth perspective depth transforms, and configurable LTR/RTL movement.
 */

export type CarouselDirection = 'ltr' | 'rtl';

export interface CoverflowCardStyle {
  /** Signed circular distance from active card (-N/2 .. +N/2) */
  offset: number;
  /** Absolute circular distance from active card */
  absOffset: number;
  /** Whether this card is the active front card */
  isActive: boolean;
  /** Whether this card is within the visible range */
  isVisible: boolean;
  /** Horizontal translation in pixels */
  translateX: number;
  /** Depth translation in pixels (negative = pushed back) */
  translateZ: number;
  /** Y-axis rotation in degrees */
  rotateY: number;
  /** Scale factor (1.06 for active center card, smaller for side cards) */
  scale: number;
  /** Opacity (1 for active, fading smoothly with depth) */
  opacity: number;
  /** Z-index so center card always overlaps side cards cleanly */
  zIndex: number;
}

/**
 * Computes the shortest signed circular offset from `activeIndex` to `itemIndex`
 * in a ring of `total` items.
 *
 * Positive offset => card is rendered to the RIGHT of center.
 * Negative offset => card is rendered to the LEFT of center.
 * Zero => card is at the active center position.
 */
export function computeCircularOffset(
  itemIndex: number,
  activeIndex: number,
  total: number
): number {
  if (total <= 1) return 0;
  const normalizedItem = ((itemIndex % total) + total) % total;
  const normalizedActive = ((activeIndex % total) + total) % total;

  let diff = normalizedItem - normalizedActive;
  const half = total / 2;

  if (diff > half) {
    diff -= total;
  } else if (diff <= -half) {
    diff += total;
  }

  return diff;
}

/**
 * Computes the next active index when advancing the coverflow carousel.
 *
 * Note on visual direction:
 * - For 'ltr' (Left-to-Right visual card flow): cards move from left toward right,
 *   meaning the card on the left (offset = -1) moves into the center (activeIndex - 1).
 * - For 'rtl' (Right-to-Left visual card flow): cards move from right toward left,
 *   meaning the card on the right (offset = +1) moves into the center (activeIndex + 1).
 */
export function getNextCoverflowIndex(
  currentIndex: number,
  total: number,
  direction: CarouselDirection = 'ltr'
): number {
  if (total <= 1) return 0;
  const step = direction === 'ltr' ? -1 : 1;
  return (((currentIndex + step) % total) + total) % total;
}

/**
 * Steps the active index by an explicit delta (+1 for next card on right, -1 for prev card on left).
 */
export function stepCoverflowIndex(
  currentIndex: number,
  delta: number,
  total: number
): number {
  if (total <= 1) return 0;
  return (((currentIndex + delta) % total) + total) % total;
}

/**
 * Computes 3D Coverflow transform values for a card at `itemIndex`.
 */
export function computeCoverflowStyle(
  itemIndex: number,
  activeIndex: number,
  total: number,
  options?: {
    spacingPx?: number;
    maxVisibleOffset?: number;
     isMobile?: boolean;
  }
): CoverflowCardStyle {
  const spacingPx = options?.spacingPx ?? (options?.isMobile ? 165 : 255);
  const maxVisibleOffset = options?.maxVisibleOffset ?? 2;

  const offset = computeCircularOffset(itemIndex, activeIndex, total);
  const absOffset = Math.abs(offset);
  const isActive = offset === 0;
  const isVisible = absOffset <= maxVisibleOffset;

  // Compress spacing slightly for outer depth cards so 5 cards fit harmoniously
  const sign = offset === 0 ? 0 : offset > 0 ? 1 : -1;
  const translateX =
    absOffset === 0
      ? 0
      : absOffset === 1
      ? sign * spacingPx
      : sign * (spacingPx * 1.76 + (absOffset - 2) * (spacingPx * 0.55));

  const translateZ = isActive ? 45 : -absOffset * 95;
  const rotateY = isActive ? 0 : -sign * Math.min(38, 22 + (absOffset - 1) * 10);
  const scale = isActive ? 1.04 : Math.max(0.74, 0.91 - (absOffset - 1) * 0.1);
  const opacity = isActive
    ? 1
    : isVisible
    ? Math.max(0.45, 0.88 - (absOffset - 1) * 0.25)
    : 0;
  const zIndex = Math.max(1, 30 - absOffset * 8);

  return {
    offset,
    absOffset,
    isActive,
    isVisible,
    translateX,
    translateZ,
    rotateY,
    scale,
    opacity,
    zIndex,
  };
}
