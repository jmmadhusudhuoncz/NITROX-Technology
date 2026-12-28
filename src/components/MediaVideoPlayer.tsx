import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Film, ExternalLink } from 'lucide-react';
import { resolveWebsiteMediaUrl, WEBSITE_MEDIA_BUCKET } from '../utils/storageHelper';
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
import { OptimizedImage } from './OptimizedImage';

export interface MediaVideoPlayerProps {
  src?: string | null;
  videoUrl?: string | null;
  poster?: string | null;
  posterUrl?: string | null;
  title?: string;
  subtitle?: string;
  aspectClassName?: string;
  className?: string;
  autoPlayMuted?: boolean;
  loop?: boolean;
  showBadge?: string;
  badgeLabel?: string;
  showControls?: boolean;
}

export const MediaVideoPlayer: React.FC<MediaVideoPlayerProps> = ({
  src,
  videoUrl,
  poster,
  posterUrl,
  title = 'Demonstration Video',
  subtitle,
  aspectClassName = 'aspect-video',
  className = '',
  autoPlayMuted = false,
  loop = true,
  showBadge,
  badgeLabel,
  showControls = true,
}) => {
  const playerId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [hasEnteredView, setHasEnteredView] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);
  const [userRequestedLoad, setUserRequestedLoad] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(
    typeof document !== 'undefined' ? !document.hidden : true
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [useOriginalFallback, setUseOriginalFallback] = useState(false);

  const rawVideoSrc = src || videoUrl || '';
  const rawPosterSrc = poster || posterUrl || '';
  const effectiveBadge = showBadge || badgeLabel;

  const resolvedRawSrc = resolveWebsiteMediaUrl(rawVideoSrc, WEBSITE_MEDIA_BUCKET);
  const resolvedRawPoster = resolveWebsiteMediaUrl(rawPosterSrc, WEBSITE_MEDIA_BUCKET);
  const network = useMemo(() => getNetworkMediaProfile(), []);

  const videoPlan = useMemo(
    () => resolveOptimizedVideoSources(resolvedRawSrc, resolvedRawPoster),
    [resolvedRawSrc, resolvedRawPoster]
  );

  useEffect(() => {
    setHasError(false);
    setUseOriginalFallback(false);
    setIsPlaying(false);
  }, [resolvedRawSrc]);

  // Viewport observer for lazy source loading & auto-pause offscreen
  useEffect(() => {
    const el = containerRef.current;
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
        const visible = entry.isIntersecting;
        setIsInViewport(visible);
        if (visible) {
          setHasEnteredView(true);
        }
      },
      { rootMargin: '80px 0px', threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Tab visibility listener
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setIsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Register pause hook in single-active-video coordinator
  useEffect(() => {
    return registerVideoParticipant(playerId, () => {
      const el = videoRef.current;
      if (el && !el.paused) {
        el.pause();
      }
      setIsPlaying(false);
    });
  }, [playerId]);

  const shouldLoadSrc = Boolean(
    resolvedRawSrc &&
      shouldLoadVideoSource({
        hasEnteredView,
        explicitlyRequested: userRequestedLoad,
        saveData: network.saveData,
        effectiveType: network.effectiveType,
        reducedMotion: network.prefersReducedMotion,
        isAmbient: false,
      })
  );

  const activeSrc = useOriginalFallback
    ? videoPlan.originalSrc
    : videoPlan.primaryMp4;

  // Trigger HTML5 <source> binding BEFORE autoplay effect so load() never cancels play()
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !shouldLoadSrc || !activeSrc) return;
    el.load();
    if (userRequestedLoad && !isUserPaused) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          safePlayMutedVideo(el);
        });
    }
  }, [shouldLoadSrc, activeSrc, userRequestedLoad, isUserPaused]);

  // Sync autoplay / offscreen pause cleanly
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const wantsAutoPlay =
      autoPlayMuted &&
      !isUserPaused &&
      shouldAutoplayVideo({
        isInViewport,
        isTabVisible,
        hasSource: shouldLoadSrc,
        explicitlyRequested: userRequestedLoad,
        saveData: network.saveData,
        effectiveType: network.effectiveType,
        reducedMotion: network.prefersReducedMotion,
        isAmbient: false,
      });

    if (wantsAutoPlay) {
      activateExclusiveVideo(playerId, () => {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
        setIsPlaying(false);
      });
      safePlayMutedVideo(el);
    } else if (!el.paused && (!isInViewport || !isTabVisible)) {
      el.pause();
    }
  }, [
    autoPlayMuted,
    isUserPaused,
    isInViewport,
    isTabVisible,
    shouldLoadSrc,
    userRequestedLoad,
    network.saveData,
    network.effectiveType,
    network.prefersReducedMotion,
    playerId,
  ]);

  if (!resolvedRawSrc) {
    return null;
  }

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    setUserRequestedLoad(true);
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      setIsUserPaused(false);
      activateExclusiveVideo(playerId, () => {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
        setIsPlaying(false);
      });
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          safePlayMutedVideo(el);
        });
    } else {
      setIsUserPaused(true);
      el.pause();
      setIsPlaying(false);
      notifyVideoPaused(playerId);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  if (hasError) {
    return (
      <div
        ref={containerRef}
        className={`group relative overflow-hidden rounded-xl border border-[#050814]/10 bg-[#050814] ${aspectClassName} ${className}`}
      >
        {videoPlan.posterFallback ? (
          <OptimizedImage
            src={videoPlan.posterFallback}
            alt={title}
            sizes="(max-width: 768px) 100vw, 480px"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#164BFF] to-[#050814] p-6 text-center">
            <Film className="h-8 w-8 text-[#B7FF00] mb-2" />
            <p className="text-xs font-bold text-white">{title}</p>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/35 to-transparent px-3.5 py-2.5">
          <div className="min-w-0">
            {effectiveBadge && (
              <span className="inline-block rounded bg-[#B7FF00] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#050814]">
                {effectiveBadge}
              </span>
            )}
            {title && (
              <p className="truncate text-xs font-semibold text-white drop-shadow mt-0.5">
                {title}
              </p>
            )}
          </div>
          <a
            href={resolvedRawSrc}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label={`Open ${title}`}
            className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-[#164BFF] text-white transition hover:bg-[#B7FF00] hover:text-[#050814]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`group relative overflow-hidden rounded-xl border border-white/10 bg-[#050814] ${aspectClassName} ${className}`}
    >
      {videoPlan.posterFallback && !isPlaying && (
        <OptimizedImage
          src={videoPlan.posterFallback}
          alt={title}
          sizes="(max-width: 768px) 100vw, 520px"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}

      <video
        ref={videoRef}
        preload={shouldLoadSrc && (isInViewport || userRequestedLoad) ? 'metadata' : 'none'}
        playsInline
        muted={isMuted}
        loop={loop}
        controls={showControls}
        onPlay={() => {
          activateExclusiveVideo(playerId, () => {
            if (videoRef.current && !videoRef.current.paused) {
              videoRef.current.pause();
            }
            setIsPlaying(false);
          });
          setIsPlaying(true);
        }}
        onPause={() => {
          notifyVideoPaused(playerId);
          setIsPlaying(false);
        }}
        onEnded={() => notifyVideoPaused(playerId)}
        onError={() => {
          if (!useOriginalFallback && videoPlan.originalSrc !== activeSrc) {
            setUseOriginalFallback(true);
            return;
          }
          setHasError(true);
        }}
        className="relative z-10 h-full w-full object-cover"
      >
        {shouldLoadSrc && activeSrc && (
          <source src={activeSrc} type="video/mp4" />
        )}
        {shouldLoadSrc &&
          !useOriginalFallback &&
          videoPlan.webm &&
          videoPlan.webm !== activeSrc && (
            <source src={videoPlan.webm} type="video/webm" />
          )}
      </video>

      {/* Top overlay label & quick Play/Pause + Mute bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/30 to-transparent px-3.5 py-2.5">
        <div className="min-w-0">
          {effectiveBadge && (
            <span className="inline-block rounded bg-[#B7FF00] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#050814]">
              {effectiveBadge}
            </span>
          )}
          {title && (
            <p className="truncate text-xs font-semibold text-white drop-shadow mt-0.5">
              {title}
            </p>
          )}
          {subtitle && (
            <p className="truncate text-[11px] text-slate-300">{subtitle}</p>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause video' : 'Play video'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/60 text-white backdrop-blur-sm transition hover:border-[#B7FF00] hover:text-[#B7FF00]"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute video' : 'Mute video'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/60 text-white backdrop-blur-sm transition hover:border-[#B7FF00] hover:text-[#B7FF00]"
          >
            {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
