export const SKELETON_FLASH_DELAY_MS = 160;
export const ROUTE_SKELETON_FLASH_DELAY_MS = 120;

export type SectionLoadState = 'pending' | 'skeleton' | 'ready' | 'empty' | 'error';

export interface ResolveSectionLoadStateInput {
  isLoading: boolean;
  hasData: boolean;
  error?: string | null;
  skeletonVisible: boolean;
}

/**
 * Resolves the deterministic rendering phase for a dynamic section or admin module:
 * - 'error': Request failed and no verified data is available (show Retry UI)
 * - 'skeleton': Still loading past the anti-flash delay (show NITROX shimmer skeleton)
 * - 'pending': Still loading within the anti-flash threshold (< 160ms, keep layout space silent)
 * - 'empty': Finished loading with 0 matching records (show clean Empty State)
 * - 'ready': Verified data is present (render live content immediately)
 */
export function resolveSectionLoadState({
  isLoading,
  hasData,
  error,
  skeletonVisible,
}: ResolveSectionLoadStateInput): SectionLoadState {
  if (hasData) {
    return 'ready';
  }
  if (isLoading) {
    return skeletonVisible ? 'skeleton' : 'pending';
  }
  if (error && error.trim().length > 0) {
    return 'error';
  }
  return 'empty';
}

export type ShimmerPerformanceMode = 'off' | 'lightweight' | 'standard';

export interface ShimmerProfileInput {
  prefersReducedMotion: boolean;
  reducedMotionSetting?: boolean;
  hardwareConcurrency?: number | null;
  deviceMemory?: number | null;
  saveData?: boolean;
}

/**
 * Chooses GPU-friendly shimmer mode:
 * - Respects prefers-reduced-motion and CMS reduced-motion overrides ('off')
 * - Automatically steps down to lightweight slower compositor pass on low-end Android / Save-Data ('lightweight')
 */
export function resolveShimmerPerformanceMode({
  prefersReducedMotion,
  reducedMotionSetting = false,
  hardwareConcurrency,
  deviceMemory,
  saveData = false,
}: ShimmerProfileInput): ShimmerPerformanceMode {
  if (prefersReducedMotion || reducedMotionSetting) {
    return 'off';
  }
  if (
    saveData ||
    (typeof hardwareConcurrency === 'number' && hardwareConcurrency > 0 && hardwareConcurrency <= 4) ||
    (typeof deviceMemory === 'number' && deviceMemory > 0 && deviceMemory <= 4)
  ) {
    return 'lightweight';
  }
  return 'standard';
}
