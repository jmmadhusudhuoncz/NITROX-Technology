import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OptimizedImage } from './OptimizedImage';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useDocumentVisibility } from '../hooks/useDocumentVisibility';
import {
  computeHeroDepthParallax,
  getHeroEnergyParticles,
  resolveHeroMotionState,
} from '../utils/heroMotion';

const HERO_HUMAN_HAND_SRC =
  '/assets/optimized/showcase/hero_human_hand_reach_1797149551235.webp';
const HERO_ROBOT_HAND_SRC =
  '/assets/optimized/showcase/hero_robotic_hand_reach_1797149516535.webp';

export function HeroHandsStage() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const humanWingRef = useRef<HTMLDivElement | null>(null);
  const robotWingRef = useRef<HTMLDivElement | null>(null);
  const nexusRef = useRef<HTMLDivElement | null>(null);
  const rectCacheRef = useRef<DOMRect | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null);

  const isMobileViewport = useIsMobileViewport();
  const prefersReducedMotion = usePrefersReducedMotion();
  const isTabVisible = useDocumentVisibility();
  const [isInViewport, setIsInViewport] = useState(true);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.06 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const clearCache = () => {
      rectCacheRef.current = null;
    };
    window.addEventListener('resize', clearCache, { passive: true });
    return () => {
      window.removeEventListener('resize', clearCache);
      if (pointerRafRef.current !== null) {
        cancelAnimationFrame(pointerRafRef.current);
      }
    };
  }, []);

  const motionState = useMemo(
    () =>
      resolveHeroMotionState({
        isInViewport: isInViewport && isTabVisible,
        prefersReducedMotion,
        isMobileViewport,
      }),
    [isInViewport, isTabVisible, prefersReducedMotion, isMobileViewport]
  );

  const particles = useMemo(
    () => getHeroEnergyParticles(motionState.particleCount),
    [motionState.particleCount]
  );

  const isPaused = motionState.playState === 'paused';

  const applyParallaxTransforms = (normX: number, normY: number) => {
    const transforms = computeHeroDepthParallax(
      normX,
      normY,
      isPaused || prefersReducedMotion || isMobileViewport
    );
    if (humanWingRef.current) {
      humanWingRef.current.style.transform = transforms.humanTransform;
    }
    if (robotWingRef.current) {
      robotWingRef.current.style.transform = transforms.robotTransform;
    }
    if (nexusRef.current) {
      nexusRef.current.style.transform = transforms.nexusTransform;
    }
  };

  useEffect(() => {
    if (isPaused || prefersReducedMotion || isMobileViewport) {
      applyParallaxTransforms(0, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPaused, prefersReducedMotion, isMobileViewport]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    rectCacheRef.current = e.currentTarget.getBoundingClientRect();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPaused || prefersReducedMotion || isMobileViewport) return;
    if (!rectCacheRef.current) {
      rectCacheRef.current = e.currentTarget.getBoundingClientRect();
    }
    const rect = rectCacheRef.current;
    if (!rect.width || !rect.height) return;
    pendingPointerRef.current = {
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
    };

    if (pointerRafRef.current === null) {
      pointerRafRef.current = requestAnimationFrame(() => {
        pointerRafRef.current = null;
        const pt = pendingPointerRef.current;
        if (pt) {
          applyParallaxTransforms(pt.x, pt.y);
        }
      });
    }
  };

  const handlePointerLeave = () => {
    rectCacheRef.current = null;
    pendingPointerRef.current = null;
    applyParallaxTransforms(0, 0);
  };

  return (
    <div
      ref={stageRef}
      data-testid="hero-hands-stage"
      data-animation-paused={isPaused ? 'true' : 'false'}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative w-full max-w-[1180px] mx-auto select-none ${
        isPaused ? 'nitrox-hero-motion-paused' : ''
      }`}
    >
      {/* Atmospheric Royal Blue & Neon Lime Studio Backlight behind the Fingertip Convergence */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
      >
        <div
          className="absolute left-1/2 top-[41%] -translate-x-1/2 -translate-y-1/2 w-[380px] sm:w-[580px] lg:w-[760px] h-[220px] sm:h-[300px] lg:h-[360px] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(22,75,255,0.42) 0%, rgba(183,255,0,0.14) 36%, rgba(5,8,20,0) 70%)',
          }}
        />
        {/* Subtle horizontal precision light axis */}
        <div
          className="absolute inset-x-6 sm:inset-x-12 top-[41%] h-px opacity-30"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(22,75,255,0.75) 35%, rgba(183,255,0,0.85) 50%, rgba(22,75,255,0.75) 65%, transparent 100%)',
          }}
        />
      </div>

      {/* Explicit Aspect Stage — Zero Layout Shift Across Mobile, Tablet & Desktop */}
      <div className="relative w-full aspect-[16/7.6] sm:aspect-[16/6.0] lg:aspect-[16/4.55] min-h-[190px] sm:min-h-[245px] lg:min-h-[285px] lg:max-h-[335px] flex items-center justify-center">
        {/* LEFT WING: Human Hand Reaching Toward Convergence Core */}
        <div
          ref={humanWingRef}
          style={{
            transform: 'translate3d(0px, 0px, 0)',
            transition: prefersReducedMotion
              ? 'none'
              : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="absolute left-0 top-0 bottom-0 w-[49.5%] flex items-center justify-end pointer-events-none mix-blend-lighten"
        >
          <div className="w-full h-full flex items-center justify-end nitrox-hand-human-approach">
            <OptimizedImage
              src={HERO_HUMAN_HAND_SRC}
              alt="Human hand reaching forward toward robotics engineering"
              priority
              width={960}
              height={512}
              sizes="(max-width: 640px) 49vw, 560px"
              className="w-full h-auto max-h-full object-contain object-right brightness-[0.95] contrast-[1.1] nitrox-hand-feather-left nitrox-hand-human-finger"
            />
          </div>
        </div>

        {/* RIGHT WING: Futuristic Robotic Hand Reaching Toward Convergence Core */}
        <div
          ref={robotWingRef}
          style={{
            transform: 'translate3d(0px, 0px, 0)',
            transition: prefersReducedMotion
              ? 'none'
              : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="absolute right-0 top-0 bottom-0 w-[49.5%] flex items-center justify-start pointer-events-none mix-blend-lighten"
        >
          <div className="w-full h-full flex items-center justify-start nitrox-hand-robot-approach">
            <OptimizedImage
              src={HERO_ROBOT_HAND_SRC}
              alt="Futuristic titanium robotic hand reaching toward human touch"
              priority
              width={960}
              height={507}
              sizes="(max-width: 640px) 49vw, 560px"
              className="w-full h-auto max-h-full object-contain object-left brightness-[0.95] contrast-[1.1] nitrox-hand-feather-right nitrox-hand-robot-finger"
            />
          </div>
        </div>

        {/* CENTER CONVERGENCE: Soft Fingertip Energy Pulse + Precision Orbital Reticle */}
        <div
          ref={nexusRef}
          aria-hidden="true"
          data-testid="hero-energy-pulse"
          style={{
            transform: 'translate3d(0px, 0px, 0)',
            transition: prefersReducedMotion
              ? 'none'
              : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="pointer-events-none absolute left-1/2 top-[41%] z-20"
        >
          {/* Soft Outer Royal Blue Halo (radial gradient, no CSS blur pass) */}
          <div
            className="absolute left-0 top-0 w-28 h-28 sm:w-44 sm:h-44 rounded-full nitrox-fingertip-pulse"
            style={{
              background:
                'radial-gradient(circle, rgba(183,255,0,0.42) 0%, rgba(22,75,255,0.4) 38%, rgba(5,8,20,0) 72%)',
            }}
          />

          {/* Subtle Precision Reticle Ring */}
          <div className="hidden sm:block absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-[#164BFF]/45 border-dashed nitrox-robot-ring-cw" />

          {/* Delicate Expanding Energy Ripple */}
          <div className="absolute left-0 top-0 w-10 h-10 sm:w-14 sm:h-14 rounded-full border border-[#B7FF00]/55 shadow-[0_0_20px_rgba(22,75,255,0.65)] nitrox-fingertip-ring" />

          {/* Crisp Luminous Fingertip Spark Core */}
          <div
            className="absolute left-0 top-0 w-4 h-4 sm:w-5 sm:h-5 rounded-full nitrox-fingertip-pulse"
            style={{
              background:
                'radial-gradient(circle, #FFFFFF 0%, #B7FF00 45%, rgba(22,75,255,0) 78%)',
              boxShadow:
                '0 0 18px 4px rgba(183,255,0,0.65), 0 0 38px 10px rgba(22,75,255,0.55)',
            }}
          />
        </div>

        {/* RESTRAINED FLOATING PARTICLES AROUND THE CONVERGENCE ZONE */}
        {particles.length > 0 && (
          <div
            aria-hidden="true"
            data-testid="hero-energy-particles"
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
          >
            {particles.map((particle) => (
              <span
                key={particle.id}
                className="absolute rounded-full nitrox-hero-particle"
                style={
                  {
                    left: `${particle.leftPercent}%`,
                    top: `${particle.topPercent}%`,
                    width: `${particle.sizePx}px`,
                    height: `${particle.sizePx}px`,
                    backgroundColor: particle.color,
                    boxShadow:
                      particle.color === '#B7FF00'
                        ? '0 0 8px rgba(183,255,0,0.85)'
                        : particle.color === '#164BFF'
                          ? '0 0 10px rgba(22,75,255,0.9)'
                          : '0 0 6px rgba(255,255,255,0.8)',
                    '--p-dx': `${particle.driftX}px`,
                    '--p-dy': `${particle.driftY}px`,
                    '--p-dur': `${particle.durationSec}s`,
                    '--p-delay': `${particle.delaySec}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Bottom Deep Navy Seamless Floor Fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 sm:h-16 bg-gradient-to-t from-[#050814] via-[#050814]/60 to-transparent z-30"
        />
      </div>
    </div>
  );
}
