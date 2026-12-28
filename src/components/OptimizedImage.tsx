import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildResponsiveImagePlan,
  getNetworkMediaProfile,
  markSupabaseImageTransformUnsupported,
} from '../utils/mediaOptimization';
import { useSkeletonShimmerProfile } from '../hooks/useDelayedSkeleton';

export interface OptimizedImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> {
  src: string;
  /** High-priority above-the-fold image (sets loading="eager" and fetchPriority="high"). */
  priority?: boolean;
  /** Cap requested width for responsive CDN sources / thumbnail grids. */
  maxWidth?: number;
  /** Prefer smaller responsive variant (ideal for compact thumbnails / admin grids). */
  preferSmall?: boolean;
  /** Enable lightweight GPU-composited opacity fade-in while image loads (no filter/blur repaints). */
  smoothReveal?: boolean;
  /** Render a dark-navy NITROX shimmer backdrop behind the image until it finishes loading. */
  withSkeleton?: boolean;
  /** Explicit fallback URL if image fails to load. */
  fallbackSrc?: string;
}

/**
 * Drop-in responsive `<picture>` / `<img>` replacement:
 * - Automatically serves AVIF -> WebP -> Original fallback for local assets
 * - Builds responsive `srcSet` & `sizes` for Unsplash & enabled Supabase Transform assets
 * - Defaults to `loading="lazy"` + `decoding="async"` below the fold
 * - Sets `loading="eager"` + `fetchPriority="high"` when `priority={true}`
 * - Uses `<picture className="contents">` so parent flex/grid layouts never shift
 */
export const OptimizedImage: React.FC<OptimizedImageProps> = memo(({
  src,
  alt = '',
  priority = false,
  sizes,
  maxWidth,
  preferSmall = false,
  smoothReveal = false,
  withSkeleton = false,
  fallbackSrc,
  className = '',
  loading,
  decoding,
  fetchPriority,
  onLoad,
  onError,
  width,
  height,
  ...rest
}) => {
  const { shimmerClass } = useSkeletonShimmerProfile();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [fallbackLevel, setFallbackLevel] = useState<'optimized' | 'original' | 'custom'>('optimized');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setFallbackLevel('optimized');
    setIsLoaded(false);
  }, [src]);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setIsLoaded(true);
    }
  }, [src, fallbackLevel]);

  const network = useMemo(() => getNetworkMediaProfile(), []);

  const plan = useMemo(
    () =>
      buildResponsiveImagePlan(src, {
        sizes,
        maxWidth,
        preferSmall,
        network,
      }),
    [src, sizes, maxWidth, preferSmall, network]
  );

  const effectiveSrc =
    fallbackLevel === 'custom' && fallbackSrc
      ? fallbackSrc
      : fallbackLevel === 'original'
      ? plan.originalFallback
      : plan.src;

  const computedLoading = loading ?? (priority ? 'eager' : 'lazy');
  const computedDecoding = decoding ?? (priority ? 'sync' : 'async');
  const computedFetchPriority = fetchPriority ?? (priority ? 'high' : undefined);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setIsLoaded(true);
    onLoad?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (fallbackLevel === 'optimized') {
      if (plan.isSupabaseTransform) {
        markSupabaseImageTransformUnsupported();
      }
      if (plan.originalFallback && plan.originalFallback !== effectiveSrc) {
        setFallbackLevel('original');
        return;
      }
    }
    if (fallbackLevel !== 'custom' && fallbackSrc && fallbackSrc !== effectiveSrc) {
      setFallbackLevel('custom');
      return;
    }
    onError?.(e);
  };

  if (!effectiveSrc || !effectiveSrc.trim()) {
    return null;
  }

  const revealClasses =
    smoothReveal && !priority && !isLoaded
      ? 'opacity-0 transition-opacity duration-300'
      : smoothReveal && !priority
      ? 'opacity-100 transition-opacity duration-300'
      : '';

  const mergedClassName = [className, revealClasses].filter(Boolean).join(' ');

  const imgElement = (
    <img
      ref={imgRef}
      src={effectiveSrc}
      srcSet={fallbackLevel === 'optimized' ? plan.fallbackSrcSet : undefined}
      sizes={
        fallbackLevel === 'optimized' &&
        (plan.fallbackSrcSet || plan.avifSrcSet || plan.webpSrcSet)
          ? plan.sizes
          : undefined
      }
      alt={alt}
      width={width ?? plan.width}
      height={height ?? plan.height}
      loading={computedLoading}
      decoding={computedDecoding}
      fetchPriority={computedFetchPriority}
      onLoad={handleLoad}
      onError={handleError}
      className={mergedClassName}
      {...rest}
    />
  );

  const showImageShimmer = withSkeleton && !isLoaded;

  const mediaNode =
    fallbackLevel === 'optimized' && (plan.avifSrcSet || plan.webpSrcSet) ? (
      <picture className="contents">
        {plan.avifSrcSet && (
          <source type="image/avif" srcSet={plan.avifSrcSet} sizes={plan.sizes} />
        )}
        {plan.webpSrcSet && (
          <source type="image/webp" srcSet={plan.webpSrcSet} sizes={plan.sizes} />
        )}
        {imgElement}
      </picture>
    ) : (
      imgElement
    );

  if (!showImageShimmer) {
    return mediaNode;
  }

  return (
    <>
      <span
        aria-hidden="true"
        className={`${shimmerClass} pointer-events-none absolute inset-0`}
      />
      {mediaNode}
    </>
  );
});
