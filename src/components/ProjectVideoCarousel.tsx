import { useState, useEffect, useId, useRef, useMemo, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';
import {
  buildProjectVideoSlides,
  computeNextCarouselSlide,
  shouldAutoplayCarouselVideo,
} from '../utils/videoCarousel';
import {
  getNetworkMediaProfile,
  resolveOptimizedVideoSources,
} from '../utils/mediaOptimization';
import {
  activateExclusiveVideo,
  notifyVideoPaused,
  registerVideoParticipant,
  shouldLoadVideoSource,
} from '../utils/videoPlaybackCoordinator';
import { OptimizedImage } from './OptimizedImage';

interface ProjectVideoCarouselProps {
  onNavigate?: (path: string) => void;
}

const SLIDE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function ProjectVideoCarousel(_props: ProjectVideoCarouselProps) {
  const carouselVideoId = useId();
  const { projects, demoProjects, videoAnimations, sectionMedia } = useSite();

  const slides = useMemo(
    () => buildProjectVideoSlides(projects, demoProjects, videoAnimations, sectionMedia),
    [projects, demoProjects, videoAnimations, sectionMedia]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [hasEnteredView, setHasEnteredView] = useState(false);
  const [isInViewport, setIsInViewport] = useState(false);
  const [userRequestedPlay, setUserRequestedPlay] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const isTabVisible = useDocumentVisibility();
  const [isMuted, setIsMuted] = useState(true);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [hasVideoError, setHasVideoError] = useState(false);
  const [useOriginalFallback, setUseOriginalFallback] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const network = useMemo(() => getNetworkMediaProfile(), []);

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;
  const activeSlide = slides[safeIndex] || null;

  const videoPlan = useMemo(
    () =>
      activeSlide
        ? resolveOptimizedVideoSources(activeSlide.videoUrl, activeSlide.posterUrl)
        : null,
    [activeSlide]
  );

  const firstSlideId = slides[0]?.id || '';
  useEffect(() => {
    setActiveIndex(0);
  }, [firstSlideId]);

  useEffect(() => {
    setHasVideoError(false);
    setUseOriginalFallback(false);
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(0)';
    }
  }, [activeSlide?.id, activeSlide?.videoUrl]);

  const pauseAllShowcaseVideos = useCallback(() => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    if (sectionRef.current) {
      sectionRef.current.querySelectorAll('video').forEach((v) => {
        if (!v.paused) v.pause();
      });
    }
  }, []);

  // Register pause hook in single-active-video coordinator
  useEffect(() => {
    return registerVideoParticipant(carouselVideoId, () => {
      pauseAllShowcaseVideos();
      setIsPlaying(false);
    });
  }, [carouselVideoId, pauseAllShowcaseVideos]);

  // Track viewport visibility to lazy-load & autoplay on enter and pause on exit
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof window === 'undefined') return;
    if (!('IntersectionObserver' in window)) {
      setHasEnteredView(true);
      setIsInViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const intersecting = entry.isIntersecting;
        if (intersecting) {
          setHasEnteredView(true);
        }
        setIsInViewport(intersecting && entry.intersectionRatio >= 0.15);
      },
      { rootMargin: '60px 0px', threshold: [0, 0.15, 0.45, 0.75] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleAdvance = useCallback(
    (action: 'next' | 'prev' | number) => {
      if (slides.length <= 1) return;
      const { nextIndex, direction: nextDir } = computeNextCarouselSlide(
        safeIndex,
        slides.length,
        action
      );
      setDirection(nextDir);
      setActiveIndex(nextIndex);
      setHasVideoError(false);
      setUseOriginalFallback(false);
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = 'scaleX(0)';
      }
    },
    [safeIndex, slides.length]
  );

  const shouldAttachSource = Boolean(
    activeSlide &&
      videoPlan?.primaryMp4 &&
      shouldLoadVideoSource({
        hasEnteredView,
        explicitlyRequested: userRequestedPlay,
        saveData: network.saveData,
        effectiveType: network.effectiveType,
        reducedMotion: prefersReducedMotion,
        isAmbient: false,
      })
  );

  const shouldPlay =
    shouldAttachSource &&
    isTabVisible &&
    shouldAutoplayCarouselVideo({
      isInViewport,
      isUserPaused,
      prefersReducedMotion,
      hasVideoError,
    });

  const shouldPlayRef = useRef(shouldPlay);
  shouldPlayRef.current = shouldPlay;

  const activeVideoSrc = activeSlide
    ? useOriginalFallback || !videoPlan
      ? activeSlide.videoUrl
      : videoPlan.primaryMp4
    : '';

  // Reload HTML5 <source> children cleanly when entering viewport or switching fallback
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !shouldAttachSource || !activeVideoSrc) return;
    videoEl.load();
  }, [shouldAttachSource, activeVideoSrc, activeSlide?.id]);

  // Synchronize video playback with viewport & user pause state
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    videoEl.muted = isMuted;

    if (shouldPlay) {
      activateExclusiveVideo(carouselVideoId, () => {
        pauseAllShowcaseVideos();
        setIsPlaying(false);
      });
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!shouldPlayRef.current) {
              videoEl.pause();
              notifyVideoPaused(carouselVideoId);
              setIsPlaying(false);
            }
          })
          .catch(() => {
            if (!shouldPlayRef.current) return;
            videoEl.muted = true;
            setIsMuted(true);
            videoEl
              .play()
              .then(() => {
                if (!shouldPlayRef.current) {
                  videoEl.pause();
                }
              })
              .catch(() => {});
          });
      }
    } else {
      pauseAllShowcaseVideos();
      videoEl.pause();
      notifyVideoPaused(carouselVideoId);
      setIsPlaying(false);
    }

    return () => {
      if (!videoEl.paused) {
        videoEl.pause();
      }
      notifyVideoPaused(carouselVideoId);
    };
  }, [shouldPlay, activeSlide?.videoUrl, isMuted, carouselVideoId, pauseAllShowcaseVideos]);

  const handleTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const videoEl = e.currentTarget;
    if (!shouldPlayRef.current) {
      if (!videoEl.paused) {
        videoEl.pause();
      }
      notifyVideoPaused(carouselVideoId);
      setIsPlaying(false);
      return;
    }
    if (!videoEl.duration || Number.isNaN(videoEl.duration)) return;
    const ratio = Math.min(1, Math.max(0, videoEl.currentTime / videoEl.duration));
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${ratio})`;
    }
  };

  // When a video ends, smoothly slide it out to the left and bring the next video in from the right
  const handleVideoEnded = () => {
    if (slides.length > 1) {
      handleAdvance('next');
    } else if (videoRef.current) {
      videoRef.current.currentTime = 0;
      if (shouldPlay) {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  if (!activeSlide) return null;

  const activePoster = videoPlan?.posterFallback || activeSlide.posterUrl;

  const slideVariants = {
    enter: (dir: 1 | -1) =>
      prefersReducedMotion
        ? { opacity: 0, x: 0 }
        : {
            opacity: 0,
            x: dir > 0 ? '100%' : '-100%',
            scale: 0.98,
          },
    center: {
      opacity: 1,
      x: '0%',
      scale: 1,
    },
    exit: (dir: 1 | -1) =>
      prefersReducedMotion
        ? { opacity: 0, x: 0 }
        : {
            opacity: 0,
            x: dir > 0 ? '-100%' : '100%',
            scale: 0.98,
          },
  };

  return (
    <div
      ref={sectionRef}
      data-testid="project-video-showcase"
      data-in-viewport={isInViewport ? 'true' : 'false'}
      className="space-y-8"
    >
      {/* Main Carousel Stage */}
      <div className="w-full">
        <div className="flex flex-col justify-between">
          <div className="relative aspect-video w-full rounded-[28px] overflow-hidden bg-[#050814] border-2 border-[#164BFF]/60 shadow-[0_28px_70px_-16px_rgba(8,13,32,0.85)]">
            <AnimatePresence initial={false} custom={direction} mode="popLayout">
              <motion.div
                key={activeSlide.id}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{
                  duration: prefersReducedMotion ? 0.15 : 0.52,
                  ease: SLIDE_EASE,
                }}
                className="relative w-full h-full bg-[#050814]"
              >
                {/* Lightweight Optimized Poster Image Backdrop */}
                {activePoster && (
                  <OptimizedImage
                    src={activePoster}
                    alt={activeSlide.title}
                    width={1280}
                    height={720}
                    sizes="(max-width: 768px) 100vw, 1180px"
                    className="absolute inset-0 w-full h-full object-cover opacity-55"
                  />
                )}

                {/* Single Active Video Element — zero preload before entering viewport */}
                {!hasVideoError && (
                  <video
                    key={activeSlide.id}
                    ref={videoRef}
                    muted={isMuted}
                    playsInline
                    preload={shouldAttachSource && isInViewport ? 'metadata' : 'none'}
                    onCanPlay={(e) => {
                      const el = e.currentTarget;
                      if (shouldPlayRef.current && el.paused) {
                        el.muted = isMuted;
                        const p = el.play();
                        if (p && typeof p.then === 'function') {
                          p.then(() => {
                            if (!shouldPlayRef.current) {
                              el.pause();
                              notifyVideoPaused(carouselVideoId);
                              setIsPlaying(false);
                            }
                          }).catch(() => {
                            if (!shouldPlayRef.current) return;
                            el.muted = true;
                            el.play()
                              .then(() => {
                                if (!shouldPlayRef.current) {
                                  el.pause();
                                }
                              })
                              .catch(() => {});
                          });
                        }
                      } else if (!shouldPlayRef.current && !el.paused) {
                        el.pause();
                        notifyVideoPaused(carouselVideoId);
                        setIsPlaying(false);
                      }
                    }}
                    onPlay={(e) => {
                      if (!shouldPlayRef.current) {
                        e.currentTarget.pause();
                        notifyVideoPaused(carouselVideoId);
                        setIsPlaying(false);
                        return;
                      }
                      activateExclusiveVideo(carouselVideoId, () => {
                        pauseAllShowcaseVideos();
                        setIsPlaying(false);
                      });
                      setIsPlaying(true);
                    }}
                    onPause={() => {
                      notifyVideoPaused(carouselVideoId);
                      setIsPlaying(false);
                    }}
                    onTimeUpdate={handleTimeUpdate}
                    onEnded={handleVideoEnded}
                    onError={() => {
                      if (!useOriginalFallback && activeVideoSrc !== activeSlide.videoUrl) {
                        setUseOriginalFallback(true);
                        return;
                      }
                      setHasVideoError(true);
                    }}
                    data-testid="active-carousel-video"
                    className="relative z-10 w-full h-full object-cover"
                  >
                    {shouldAttachSource && activeVideoSrc && (
                      <source src={activeVideoSrc} type="video/mp4" />
                    )}
                    {shouldAttachSource &&
                      !useOriginalFallback &&
                      videoPlan?.webm &&
                      videoPlan.webm !== activeVideoSrc && (
                        <source src={videoPlan.webm} type="video/webm" />
                      )}
                  </video>
                )}

                {/* Subtle Gradient Scrim for HUD Controls */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-[#050814]/90 via-transparent to-[#050814]/50"
                />

                {/* Top Overlay Bar: Slide Counter + Status Badge + Sound & Pause Controls */}
                <div className="absolute top-4 inset-x-4 z-30 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-[#B7FF00] text-[#050814] text-[10px] font-mono font-extrabold uppercase tracking-wider shadow-sm">
                      0{safeIndex + 1} / 0{slides.length} · LIVE SHOWCASE
                    </span>
                    <span className="hidden sm:inline-flex px-3 py-1 rounded-full bg-[#164BFF]/90 backdrop-blur-md border border-white/20 text-white text-[10px] font-mono font-bold uppercase tracking-wider">
                      {activeSlide.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Accessible Sound Toggle */}
                    <button
                      type="button"
                      onClick={() => setIsMuted((prev) => !prev)}
                      data-testid="video-carousel-sound-toggle"
                      aria-label={isMuted ? 'Unmute project video' : 'Mute project video'}
                      aria-pressed={!isMuted}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#050814]/90 hover:bg-[#B7FF00] text-white hover:text-[#050814] border border-[#164BFF]/60 text-[11px] font-mono font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                    >
                      {isMuted ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-[#B7FF00]" />
                          <span>Muted</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Sound On</span>
                        </>
                      )}
                    </button>

                    {/* Play / Pause Control */}
                    <button
                      type="button"
                      onClick={() => {
                        setUserRequestedPlay(true);
                        setIsUserPaused((prev) => !prev);
                      }}
                      data-testid="video-carousel-pause-toggle"
                      aria-label={isUserPaused || !isPlaying ? 'Play project video' : 'Pause project video'}
                      aria-pressed={isUserPaused}
                      className="w-9 h-9 rounded-full bg-[#050814]/90 hover:bg-[#B7FF00] text-white hover:text-[#050814] border border-[#164BFF]/60 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                    >
                      {isUserPaused || !isPlaying ? (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      ) : (
                        <Pause className="w-4 h-4 fill-current" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Bottom Overlay Bar: Playback Progress & Previous/Next Controls */}
                <div className="absolute bottom-4 inset-x-4 z-30 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono uppercase tracking-widest text-[#B7FF00] truncate">
                        {activeSlide.department}
                      </p>
                      <p className="text-sm sm:text-base font-display font-extrabold text-white truncate">
                        {activeSlide.title}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAdvance('prev')}
                        data-testid="video-carousel-prev"
                        aria-label="Previous project video"
                        className="w-10 h-10 rounded-full bg-[#050814]/90 hover:bg-[#164BFF] text-white border border-white/25 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdvance('next')}
                        data-testid="video-carousel-next"
                        aria-label="Next project video"
                        className="w-10 h-10 rounded-full bg-[#B7FF00] hover:bg-[#C6FF33] text-[#050814] flex items-center justify-center shadow-[0_6px_20px_rgba(183,255,0,0.35)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Active Video Progress Line (GPU compositor scaleX) */}
                  <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                    <div
                      ref={progressBarRef}
                      className="h-full w-full origin-left bg-[#B7FF00] transition-transform duration-150 ease-linear"
                      style={{ transform: 'scaleX(0)' }}
                    />
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
