import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { SiteVideoAnimation, VideoSectionId } from '../types/database';
import { useSite } from '../context/SiteContext';
import {
  buildOverlayBackground,
  resolveFallbackImage,
  resolveSectionOrMediaVideo,
  resolveVideoSource,
  sanitizeVideoPosition,
  shouldPlayAmbientVideo,
  shouldRenderAmbientVideo,
} from '../utils/videoAnimation';
import {
  getNetworkMediaProfile,
  resolveOptimizedVideoSources,
} from '../utils/mediaOptimization';
import {
  activateExclusiveVideo,
  notifyVideoPaused,
  registerVideoParticipant,
} from '../utils/videoPlaybackCoordinator';
import { OptimizedImage } from './OptimizedImage';

export function useSectionVideo(section: VideoSectionId): SiteVideoAnimation | null {
  const { videoAnimations, sectionMedia } = useSite();
  return resolveSectionOrMediaVideo(videoAnimations, sectionMedia, section);
}

interface AmbientVideoBackgroundProps {
  section: VideoSectionId;
  /** Optional override used in Admin Panel live preview before publishing. */
  videoOverride?: SiteVideoAnimation | null;
  /** Set true for above-the-fold hero videos to avoid lazy-load delay. */
  priority?: boolean;
  /** Extra classes for positioning/rounding container. */
  className?: string;
}

export const AmbientVideoBackground: React.FC<AmbientVideoBackgroundProps> = ({
  section,
  videoOverride,
  priority = false,
  className = '',
}) => {
  const ambientId = useId();
  const { videoAnimations, sectionMedia, settings } = useSite();
  const video =
    videoOverride !== undefined
      ? videoOverride
      : resolveSectionOrMediaVideo(videoAnimations, sectionMedia, section);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [hasEnteredView, setHasEnteredView] = useState(priority);
  const [isInViewport, setIsInViewport] = useState(priority);
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );
  const [hasVideoError, setHasVideoError] = useState(false);
  const [useOriginalFallback, setUseOriginalFallback] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [networkState, setNetworkState] = useState(() => getNetworkMediaProfile());
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  // Detect prefers-reduced-motion & network preference
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener?.('change', syncMotion);

    setNetworkState(getNetworkMediaProfile());

    const handleVisibility = () => setIsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);

    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      mq.removeEventListener?.('change', syncMotion);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Reset error & ready state if video source changes (e.g., Admin live preview)
  const resolvedRawSrc = video ? resolveVideoSource(video, viewportWidth) : null;
  const fallbackImage = video ? resolveFallbackImage(video) : null;

  const videoPlan = useMemo(
    () =>
      resolvedRawSrc
        ? resolveOptimizedVideoSources(resolvedRawSrc, fallbackImage)
        : null,
    [resolvedRawSrc, fallbackImage]
  );

  useEffect(() => {
    setHasVideoError(false);
    setUseOriginalFallback(false);
    setVideoReady(false);
  }, [resolvedRawSrc]);

  // Register pause callback with global single-video coordinator
  useEffect(() => {
    return registerVideoParticipant(ambientId, () => {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    });
  }, [ambientId]);

  // Lazy-load & auto-pause offscreen videos to avoid simultaneous playback
  useEffect(() => {
    if (typeof window === 'undefined' || !containerRef.current) return;
    if (!('IntersectionObserver' in window)) {
      setHasEnteredView(true);
      setIsInViewport(true);
      return;
    }

    const el = containerRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting;
        setIsInViewport(visible);
        if (visible) {
          setHasEnteredView(true);
        }
      },
      { rootMargin: priority ? '0px' : '120px 0px', threshold: 0.02 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [priority, video?.id]);

  const globalAnimationsEnabled =
    videoOverride !== undefined
      ? true
      : settings.theme_settings?.enable_animations !== false;

  const isSlowOrSaveData = networkState.saveData || networkState.isSlowConnection;

  const canRenderVideo = Boolean(
    video &&
      videoPlan?.primaryMp4 &&
      hasEnteredView &&
      shouldRenderAmbientVideo({
        isEnabled: video.is_enabled,
        autoplay: video.autoplay,
        prefersReducedMotion,
        saveData: isSlowOrSaveData,
        globalAnimationsEnabled,
        hasVideoError,
      })
  );

  const shouldPlay = Boolean(
    video &&
      canRenderVideo &&
      isTabVisible &&
      shouldPlayAmbientVideo({
        isEnabled: video.is_enabled,
        autoplay: video.autoplay,
        prefersReducedMotion,
        saveData: isSlowOrSaveData,
        globalAnimationsEnabled,
        hasVideoError,
        isInViewport,
      })
  );

  const shouldPlayRef = useRef(shouldPlay);
  shouldPlayRef.current = shouldPlay;

  // Sync play/pause cleanly with viewport visibility
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (shouldPlay) {
      activateExclusiveVideo(ambientId, () => {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
      });
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!shouldPlayRef.current) {
              el.pause();
              notifyVideoPaused(ambientId);
            }
          })
          .catch(() => {
            // Autoplay blocked by browser policy; poster fallback remains visible
          });
      }
    } else {
      el.pause();
      notifyVideoPaused(ambientId);
    }

    return () => {
      if (!el.paused) {
        el.pause();
      }
      notifyVideoPaused(ambientId);
    };
  }, [shouldPlay, resolvedRawSrc, ambientId]);

  if (!video) return null;

  const objectPosition = sanitizeVideoPosition(video.object_position);
  const overlayBackground = buildOverlayBackground(
    video.overlay_tint,
    video.overlay_intensity
  );

  const activeSrc =
    useOriginalFallback || !videoPlan ? resolvedRawSrc || '' : videoPlan.primaryMp4;
  const posterSrc = videoPlan?.posterFallback || fallbackImage || undefined;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid={`ambient-video-${video.section}`}
      data-video-mode={canRenderVideo ? 'video' : 'fallback'}
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#050814] ${className}`}
    >
      {/* Always-available Poster / Fallback image underneath */}
      {posterSrc && (
        <OptimizedImage
          src={posterSrc}
          alt=""
          priority={priority}
          sizes="100vw"
          className="absolute inset-0 h-full w-full object-cover opacity-30"
          style={{ objectPosition }}
        />
      )}

      {/* Ambient looping background video */}
      {canRenderVideo && activeSrc && (
        <video
          ref={videoRef}
          key={activeSrc}
          muted={video.muted}
          loop={video.loop}
          playsInline={video.plays_inline}
          preload="none"
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          tabIndex={-1}
          onLoadedData={() => setVideoReady(true)}
          onCanPlay={(e) => {
            setVideoReady(true);
            if (!shouldPlayRef.current && !e.currentTarget.paused) {
              e.currentTarget.pause();
              notifyVideoPaused(ambientId);
            }
          }}
          onPlay={(e) => {
            if (!shouldPlayRef.current) {
              e.currentTarget.pause();
              notifyVideoPaused(ambientId);
            }
          }}
          onError={() => {
            if (!useOriginalFallback && resolvedRawSrc && activeSrc !== resolvedRawSrc) {
              setUseOriginalFallback(true);
              return;
            }
            setHasVideoError(true);
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            videoReady ? 'opacity-35' : 'opacity-0'
          }`}
          style={{ objectPosition }}
        >
          <source src={activeSrc} type="video/mp4" />
          {!useOriginalFallback &&
            videoPlan?.webm &&
            videoPlan.webm !== activeSrc && (
              <source src={videoPlan.webm} type="video/webm" />
            )}
        </video>
      )}

      {/* Readability & NITROX Deep Navy Overlay Scrim */}
      <div
        className="absolute inset-0"
        style={{ background: overlayBackground }}
      />

      {/* Subtle NITROX Royal Blue & Neon Lime rim sheen */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 82% 18%, rgba(22, 75, 255, 0.28) 0%, transparent 48%), radial-gradient(circle at 12% 88%, rgba(183, 255, 0, 0.12) 0%, transparent 50%)',
        }}
      />
    </div>
  );
};
