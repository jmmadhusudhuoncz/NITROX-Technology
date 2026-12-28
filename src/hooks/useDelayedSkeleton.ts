import { useEffect, useMemo, useState } from 'react';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import {
  SKELETON_FLASH_DELAY_MS,
  resolveSectionLoadState,
  resolveShimmerPerformanceMode,
  type SectionLoadState,
  type ShimmerPerformanceMode,
} from '../utils/skeletonLifecycle';

/**
 * Prevents skeleton flash on fast responses (< 160ms by default).
 * Clears immediately when `isLoading` turns false so real data renders without delay.
 */
export function useDelayedSkeleton(
  isLoading: boolean,
  delayMs: number = SKELETON_FLASH_DELAY_MS
): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }

    if (delayMs <= 0) {
      setVisible(true);
      return;
    }

    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoading, delayMs]);

  return visible;
}

export function useSectionLoadState(options: {
  isLoading: boolean;
  hasData: boolean;
  error?: string | null;
  delayMs?: number;
}): SectionLoadState {
  const skeletonVisible = useDelayedSkeleton(
    options.isLoading && !options.hasData,
    options.delayMs ?? SKELETON_FLASH_DELAY_MS
  );

  return resolveSectionLoadState({
    isLoading: options.isLoading,
    hasData: options.hasData,
    error: options.error,
    skeletonVisible,
  });
}

export function useSkeletonShimmerProfile(): {
  mode: ShimmerPerformanceMode;
  shimmerClass: string;
} {
  const prefersReducedMotion = usePrefersReducedMotion();

  return useMemo(() => {
    if (typeof navigator === 'undefined') {
      const mode = resolveShimmerPerformanceMode({ prefersReducedMotion });
      return {
        mode,
        shimmerClass:
          mode === 'off' ? 'nitrox-skeleton nitrox-skeleton-static' : 'nitrox-skeleton',
      };
    }

    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };

    const docReduced =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('nitrox-reduced-motion');

    const mode = resolveShimmerPerformanceMode({
      prefersReducedMotion,
      reducedMotionSetting: docReduced,
      hardwareConcurrency: nav.hardwareConcurrency ?? null,
      deviceMemory: nav.deviceMemory ?? null,
      saveData: Boolean(nav.connection?.saveData),
    });

    const shimmerClass =
      mode === 'off'
        ? 'nitrox-skeleton nitrox-skeleton-static'
        : mode === 'lightweight'
        ? 'nitrox-skeleton nitrox-skeleton-low-end'
        : 'nitrox-skeleton';

    return { mode, shimmerClass };
  }, [prefersReducedMotion]);
}
