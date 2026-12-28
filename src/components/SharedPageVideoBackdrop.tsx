import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSite } from '../context/SiteContext';
import {
  SHARED_INTERIOR_POSTER_URL,
  SHARED_INTERIOR_VIDEO_URL,
  computeBackdropParallax,
} from '../utils/sharedBackdrop';
import {
  resolveInteriorBackdropMedia,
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

interface SharedPageVideoBackdropProps {
  /** Current route pathname (used only to reset scroll parallax cleanly on route change). */
  currentPath: string;
}

/**
 * Single reusable full-viewport video background mounted ONCE across all non-Home pages:
 * About, Services, Development, Projects, Skills, Certificates, Experience, and Contact.
 *
 * - References one single optimized video file (deferred until after initial paint)
 * - Responsive full-bleed playback with mobile playsInline, poster fallback, Save-Data/2G & reduced-motion support
 * - Smooth GPU-accelerated scroll parallax and tab-visibility pause/resume
 * - Automatically yields to foreground interactive videos via videoPlaybackCoordinator
 */
export const SharedPageVideoBackdrop: React.FC<SharedPageVideoBackdropProps> = ({
  currentPath,
}) => {
  const backdropId = useId();
  const { settings, videoAnimations, sectionMedia } = useSite();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [videoReady, setVideoReady] = useState(false);
  const [hasVideoError, setHasVideoError] = useState(false);
  const [useOriginalFallback, setUseOriginalFallback] = useState(false);
  const [allowDeferredVideo, setAllowDeferredVideo] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [networkState, setNetworkState] = useState(() => getNetworkMediaProfile());
  const [scrollProgress, setScrollProgress] = useState(0);

  // Resolve interior backdrop across Admin Video Animation Manager AND Website Media Manager
  const interiorMedia = useMemo(
    () =>
      resolveInteriorBackdropMedia(
        videoAnimations,
        sectionMedia,
        SHARED_INTERIOR_VIDEO_URL,
        SHARED_INTERIOR_POSTER_URL
      ),
    [videoAnimations, sectionMedia]
  );

  const rawVideoUrl = interiorMedia.videoUrl;
  const rawPosterUrl = interiorMedia.posterUrl;

  const videoPlan = useMemo(
    () => resolveOptimizedVideoSources(rawVideoUrl, rawPosterUrl),
    [rawVideoUrl, rawPosterUrl]
  );

  useEffect(() => {
    setHasVideoError(false);
    setUseOriginalFallback(false);
    setVideoReady(false);
  }, [rawVideoUrl]);

  // Detect prefers-reduced-motion, Save-Data/2G, and defer background video slightly past first paint
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener?.('change', syncMotion);

    setNetworkState(getNetworkMediaProfile());

    const timer = window.setTimeout(() => {
      setAllowDeferredVideo(true);
    }, 350);

    return () => {
      mq.removeEventListener?.('change', syncMotion);
      window.clearTimeout(timer);
    };
  }, []);

  // Register pause hook so interactive project/service demo videos preempt background playback
  useEffect(() => {
    return registerVideoParticipant(backdropId, () => {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    });
  }, [backdropId]);

  const globalAnimationsEnabled = settings.theme_settings?.enable_animations !== false;
  const parallaxAllowed =
    globalAnimationsEnabled &&
    settings.animation_settings?.parallax_enabled !== false &&
    !prefersReducedMotion;

  const canRenderVideo =
    allowDeferredVideo &&
    Boolean(rawVideoUrl) &&
    shouldRenderAmbientVideo({
      isEnabled: interiorMedia.isEnabled,
      autoplay: interiorMedia.autoplay,
      prefersReducedMotion,
      saveData: networkState.saveData || networkState.isSlowConnection,
      globalAnimationsEnabled,
      hasVideoError,
    });

  // Pause automatically when tab is backgrounded to optimize mobile battery & CPU
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !canRenderVideo) return;

    const syncPlayback = () => {
      if (document.hidden) {
        if (!el.paused) {
          el.pause();
          notifyVideoPaused(backdropId);
        }
      } else {
        activateExclusiveVideo(backdropId, () => {
          if (videoRef.current && !videoRef.current.paused) {
            videoRef.current.pause();
          }
        });
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Autoplay restricted by browser policy; poster fallback stays crisp
          });
        }
      }
    };

    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [canRenderVideo, backdropId]);

  // Subtle GPU-accelerated scroll parallax tracking
  useEffect(() => {
    if (!globalAnimationsEnabled || prefersReducedMotion || typeof window === 'undefined') {
      setScrollProgress(0);
      return;
    }

    let rafId = 0;
    const updateScroll = () => {
      rafId = 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const next = Math.max(0, Math.min(1, (window.scrollY || 0) / maxScroll));
      setScrollProgress(next);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [currentPath, globalAnimationsEnabled, prefersReducedMotion]);

  const parallax = computeBackdropParallax(scrollProgress, parallaxAllowed);
  const activeVideoSrc = useOriginalFallback ? rawVideoUrl : videoPlan.primaryMp4;
  const activePoster = videoPlan.posterFallback || rawPosterUrl;

  return (
    <div
      aria-hidden="true"
      data-testid="shared-interior-backdrop"
      data-video-mode={canRenderVideo ? 'video' : 'fallback'}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#060A0E]"
    >
      {/* Parallax-scaled media layer */}
      <div
        className="absolute inset-0 transition-transform duration-150 ease-out will-change-transform"
        style={{
          transform: `scale(${parallax.scale}) translate3d(0, ${parallax.translateYPct}%, 0)`,
        }}
      >
        {/* Instant first-paint poster / mobile fallback */}
        {activePoster && (
          <OptimizedImage
            src={activePoster}
            alt=""
            priority
            sizes="100vw"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}

        {/* Single shared looping ambient video */}
        {canRenderVideo && activeVideoSrc && (
          <video
            key={activeVideoSrc}
            ref={videoRef}
            data-testid="shared-interior-video"
            src={activeVideoSrc}
            poster={activePoster}
            autoPlay
            muted
            loop
            playsInline
            preload="none"
            disablePictureInPicture
            controlsList="nodownload noplaybackrate"
            tabIndex={-1}
            onLoadedData={() => setVideoReady(true)}
            onCanPlay={() => setVideoReady(true)}
            onError={() => {
              if (!useOriginalFallback && activeVideoSrc !== rawVideoUrl) {
                setUseOriginalFallback(true);
                return;
              }
              setHasVideoError(true);
            }}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
      </div>

      {/* Balanced dark obsidian scrim for effortless readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(160deg, rgba(6, 11, 15, 0.72) 0%, rgba(7, 15, 13, 0.56) 48%, rgba(6, 10, 14, 0.80) 100%)',
        }}
      />

      {/* Consistent NVIDIA-green Glassmorphism atmospheric glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 84% 16%, rgba(118, 185, 0, 0.17) 0%, transparent 46%), radial-gradient(circle at 12% 84%, rgba(140, 224, 0, 0.11) 0%, transparent 44%)',
        }}
      />

      {/* Subtle NITROX engineering grid lines */}
      <div className="absolute inset-0 nitrox-grid-bg opacity-45" />
    </div>
  );
};
