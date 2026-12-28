/**
 * Pure deterministic helpers for seamless horizontal promo marquee sizing and speed.
 */

export interface MarqueeSegmentSizeInput {
  itemCount: number;
  estimatedTextChars: number;
  viewportWidthPx?: number;
}

/**
 * Ensures one half of the marquee track is wide enough to fill wide desktops
 * (preventing empty blank gaps between the end of copy 0 and start of copy 1).
 */
export function computeMarqueeRepeatCount(input: MarqueeSegmentSizeInput): number {
  const itemCount = Math.max(1, Math.floor(input.itemCount));
  const chars = Math.max(20, Math.floor(input.estimatedTextChars));
  const targetWidth = Math.max(1100, Math.min(2200, input.viewportWidthPx ?? 1440));

  // Approximate rendered pixel width: badge + ~7.5px/char + gaps
  const estimatedOnePassPx = itemCount * 140 + chars * 7.5;
  const repeat = Math.ceil(targetWidth / Math.max(180, estimatedOnePassPx));
  return Math.max(1, Math.min(6, repeat));
}

/**
 * Computes consistent linear scroll duration (in seconds) proportional to track width
 * so both short single-campaign promos and multi-campaign lists glide at ~58 px/s.
 */
export function computeMarqueeDurationSec(
  estimatedHalfTrackPx: number,
  speedPxPerSec = 58
): number {
  const safePx = Math.max(600, estimatedHalfTrackPx);
  const safeSpeed = Math.max(24, speedPxPerSec);
  const seconds = safePx / safeSpeed;
  return Math.round(Math.max(16, Math.min(72, seconds)) * 10) / 10;
}
