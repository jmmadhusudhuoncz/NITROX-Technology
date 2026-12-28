import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  getNetworkMediaProfile,
  resolveOptimizedVideoSources,
} from '../utils/mediaOptimization';
import {
  activateExclusiveVideo,
  notifyVideoPaused,
  registerVideoParticipant,
  safePlayMutedVideo,
  shouldAutoplayVideo,
  shouldLoadVideoSource,
} from '../utils/videoPlaybackCoordinator';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';

export interface OptimizedVideoProps
  extends Omit<React.VideoHTMLAttributes<HTMLVideoElement>, 'src' | 'poster'> {
  src?: string | null;
  poster?: string | null;
  /** Ambient background loops auto-play only while in viewport on fast connections. */
  ambient?: boolean;
  /** Preload margin before viewport entry. */
  rootMargin?: string;
}

/**
 * Drop-in optimized `<video>` replacement:
 * - `preload="none"` and defers `src` attachment via `IntersectionObserver`
 *   so videos NEVER download on initial page open
 * - Uses compressed MP4 / WebM variants + lightweight WebP poster fallback
 * - Enforces global single-active-video playback across the whole site
 * - Automatically pauses when scrolled out of viewport or tab is hidden
 * - Respects Save-Data, 2G/slow-2g, reduced-motion, and mobile `playsInline` policies
 */
export const OptimizedVideo: React.FC<OptimizedVideoProps> = ({
  src,
  poster,
  ambient = false,
  autoPlay = false,
  controls = false,
  loop = false,
  muted = true,
  playsInline = true,
  rootMargin = '80px 0px',
  className = '',
  style,
  onPlay,
  onPause,
  onEnded,
  onError,
  ...rest
}) => {
  const videoId = useId();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasEnteredView, setHasEnteredView] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);
  const isTabVisible = useDocumentVisibility();
  const [useOriginalFallback, setUseOriginalFallback] = useState(false);

  const network = useMemo(() => getNetworkMediaProfile(), []);

  const videoPlan = useMemo(
    () => resolveOptimizedVideoSources(src, poster),
    [src, poster]
  );

  useEffect(() => {
    setUseOriginalFallback(false);
  }, [videoPlan.originalSrc]);

  const shouldAttachSource = useMemo(
    () =>
      Boolean(videoPlan.primaryMp4) &&
      shouldLoadVideoSource({
        hasEnteredView,
        explicitlyRequested: false,
        saveData: network.saveData,
        effectiveType: network.effectiveType,
        reducedMotion: network.prefersReducedMotion,
        isAmbient: ambient,
      }),
    [
      videoPlan.primaryMp4,
      hasEnteredView,
      network.saveData,
      network.effectiveType,
      network.prefersReducedMotion,
      ambient,
    ]
  );

  // Viewport observer
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setHasEnteredView(true);
      setIsInViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const intersecting = entry.isIntersecting;
        setIsInViewport(intersecting);
        if (intersecting) {
          setHasEnteredView(true);
        }
      },
      { rootMargin, threshold: 0.08 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  // Register pause handler in global single-video coordinator
  useEffect(() => {
    return registerVideoParticipant(videoId, () => {
      const el = videoRef.current;
      if (el && !el.paused) {
        el.pause();
      }
    });
  }, [videoId]);

  const activeSrc = useOriginalFallback
    ? videoPlan.originalSrc
    : videoPlan.primaryMp4;

  // Trigger HTML5 source selection BEFORE autoplay effect runs so load() never cancels play()
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !shouldAttachSource || !activeSrc) return;
    el.load();
  }, [shouldAttachSource, activeSrc]);

  // Viewport + visibility autoplay/pause control
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const wantsPlayback =
      autoPlay &&
      shouldAutoplayVideo({
        isInViewport,
        isTabVisible,
        hasSource: shouldAttachSource,
        saveData: network.saveData,
        effectiveType: network.effectiveType,
        reducedMotion: network.prefersReducedMotion,
        isAmbient: ambient,
      });

    if (wantsPlayback) {
      activateExclusiveVideo(videoId, () => {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
      });
      safePlayMutedVideo(el);
    } else {
      el.pause();
      notifyVideoPaused(videoId);
    }
  }, [
    autoPlay,
    isInViewport,
    isTabVisible,
    shouldAttachSource,
    network.saveData,
    network.effectiveType,
    network.prefersReducedMotion,
    ambient,
    videoId,
  ]);

  const handlePlay = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    activateExclusiveVideo(videoId, () => {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    });
    onPlay?.(e);
  };

  const handlePause = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    notifyVideoPaused(videoId);
    onPause?.(e);
  };

  const handleEnded = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    notifyVideoPaused(videoId);
    onEnded?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (!useOriginalFallback && videoPlan.originalSrc && videoPlan.originalSrc !== activeSrc) {
      setUseOriginalFallback(true);
      return;
    }
    onError?.(e);
  };

  const hasWebmFallback =
    !useOriginalFallback &&
    Boolean(videoPlan.webm && videoPlan.webm !== activeSrc);

  return (
    <video
      ref={videoRef}
      poster={videoPlan.posterFallback}
      preload={shouldAttachSource && isInViewport ? 'metadata' : 'none'}
      muted={muted}
      playsInline={playsInline}
      loop={loop}
      controls={controls}
      className={className}
      style={style}
      onPlay={handlePlay}
      onPause={handlePause}
      onEnded={handleEnded}
      onError={handleError}
      {...rest}
    >
      {shouldAttachSource && activeSrc && (
        <source src={activeSrc} type="video/mp4" />
      )}
      {shouldAttachSource && hasWebmFallback && videoPlan.webm && (
        <source src={videoPlan.webm} type="video/webm" />
      )}
    </video>
  );
};
