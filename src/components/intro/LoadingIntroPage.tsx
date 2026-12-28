import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  INTRO_LOADING_DURATION_MS,
  INTRO_LOGO_URL,
  computeLoadingProgressPercent,
} from '../../utils/introSequence';

interface LoadingIntroPageProps {
  durationMs?: number;
  onComplete: () => void;
  onSkip: () => void;
}

const ENERGY_PARTICLES = [
  { id: 'p1', angle: 0, radius: 112, size: 6, duration: 2.4 },
  { id: 'p2', angle: 60, radius: 126, size: 5, duration: 2.8 },
  { id: 'p3', angle: 120, radius: 108, size: 7, duration: 2.2 },
  { id: 'p4', angle: 180, radius: 132, size: 5, duration: 3.0 },
  { id: 'p5', angle: 240, radius: 116, size: 6, duration: 2.5 },
  { id: 'p6', angle: 300, radius: 124, size: 5, duration: 2.7 },
];

/**
 * New Premium Pure NITROX Loading Animation (Priority 1):
 * - Completely replaces the old uploaded MP4 video loader.
 * - Uses a modern animated NITROX hexagonal emblem + brand logo, smooth electric
 *   (#164BFF / #B7FF00) energy rings, orbital particle movement, and a
 *   precision progress indicator.
 * - Includes Skip Intro button, reduced-motion support, and strict timeout safety
 *   so it never gets stuck on an infinite loading screen.
 */
export const LoadingIntroPage: React.FC<LoadingIntroPageProps> = ({
  durationMs = INTRO_LOADING_DURATION_MS,
  onComplete,
  onSkip,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [progress, setProgress] = useState<number>(0);
  const [logoFailed, setLogoFailed] = useState<boolean>(false);
  const completedRef = useRef<boolean>(false);

  const finishLoading = () => {
    if (!completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  };

  useEffect(() => {
    if (prefersReducedMotion) {
      finishLoading();
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = computeLoadingProgressPercent(elapsed, durationMs);
      setProgress(pct);

      if (elapsed >= durationMs) {
        finishLoading();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const safetyTimeout = window.setTimeout(() => {
      finishLoading();
    }, durationMs + 250);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimeout);
    };
  }, [durationMs, onComplete, prefersReducedMotion]);

  const statusText =
    progress < 35
      ? 'INITIALIZING NITROX CORE ARCHITECTURE'
      : progress < 75
      ? 'SYNCHRONIZING 4-DEPARTMENT AGENCY MODULES'
      : 'READY FOR LAUNCH';

  return (
    <motion.div
      key="nitrox-loading-intro"
      data-testid="loading-intro-page"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#05080B] text-white overflow-hidden select-none px-6"
    >
      {/* Subtle NITROX cyber grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(22, 75, 255, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(22, 75, 255, 0.08) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 50%, #000 20%, transparent 80%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 70% 60% at 50% 50%, #000 20%, transparent 80%)',
        }}
      />

      {/* Ambient Royal Blue & Neon Lime Energy Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[320px] sm:w-[500px] h-[320px] sm:h-[500px] rounded-full blur-[110px]"
        style={{
          background:
            'radial-gradient(circle, rgba(22, 75, 255, 0.3) 0%, rgba(183, 255, 0, 0.1) 50%, transparent 74%)',
        }}
      />

      {/* Skip Intro Button */}
      <button
        type="button"
        onClick={onSkip}
        data-testid="skip-intro-btn"
        className="absolute top-5 right-5 z-20 px-4 py-2 rounded-full bg-white/[0.06] hover:bg-[#B7FF00] border border-[#B7FF00]/40 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00] hover:text-[#050814] transition-all cursor-pointer"
      >
        Skip Intro →
      </button>

      {/* Center Animated NITROX Reactor Emblem + Orbital Particles */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full">
        <div
          data-testid="nitrox-energy-emblem"
          className="relative w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center mb-6"
        >
          {/* Outer Rotating Hexagonal Energy Ring */}
          <svg
            viewBox="0 0 220 220"
            className="absolute inset-0 w-full h-full animate-[spin_9s_linear_infinite]"
            fill="none"
            aria-hidden="true"
          >
            <polygon
              points="110,10 196,60 196,160 110,210 24,160 24,60"
              stroke="rgba(22, 75, 255, 0.3)"
              strokeWidth="1.8"
            />
            <polygon
              points="110,10 196,60 196,160 110,210 24,160 24,60"
              stroke="#164BFF"
              strokeWidth="2.8"
              strokeDasharray="120 260"
              strokeLinecap="round"
            />
          </svg>

          {/* Counter-Rotating Inner Hexagonal Circuit Ring */}
          <svg
            viewBox="0 0 180 180"
            className="absolute inset-5 w-[calc(100%-2.5rem)] h-[calc(100%-2.5rem)] animate-[spin_5.5s_linear_infinite_reverse]"
            fill="none"
            aria-hidden="true"
          >
            <polygon
              points="90,12 158,51 158,129 90,168 22,129 22,51"
              stroke="rgba(183, 255, 0, 0.22)"
              strokeWidth="1.5"
            />
            <polygon
              points="90,12 158,51 158,129 90,168 22,129 22,51"
              stroke="#B7FF00"
              strokeWidth="2.4"
              strokeDasharray="76 190"
              strokeLinecap="round"
            />
          </svg>

          {/* Orbital Neon-Lime Particles */}
          {ENERGY_PARTICLES.map((p) => (
            <motion.span
              key={p.id}
              aria-hidden="true"
              animate={{ rotate: [p.angle, p.angle + 360] }}
              transition={{
                duration: p.duration,
                repeat: Infinity,
                ease: 'linear',
              }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <span
                style={{
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  transform: `translateY(-${p.radius * 0.72}px)`,
                }}
                className="rounded-full bg-[#B7FF00] shadow-[0_0_14px_rgba(183,255,0,0.95)]"
              />
            </motion.span>
          ))}

          {/* Pulsing Core Emblem */}
          <motion.div
            animate={{ scale: [0.97, 1.03, 0.97] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-[#0B1218]/90 border border-[#B7FF00]/55 shadow-[0_0_38px_rgba(183,255,0,0.38)] flex items-center justify-center p-3"
          >
            {!logoFailed ? (
              <img
                src={INTRO_LOGO_URL}
                alt="NITROX Technology"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain drop-shadow-[0_0_18px_rgba(183,255,0,0.65)]"
              />
            ) : (
              <span className="font-display text-2xl font-extrabold text-[#B7FF00]">
                NX
              </span>
            )}
          </motion.div>
        </div>

        {/* Brand Title */}
        <div className="space-y-1 mb-5">
          <p className="text-[11px] font-mono font-bold uppercase tracking-[0.24em] text-[#B7FF00]">
            INTERNATIONAL TECHNOLOGY AGENCY
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight uppercase text-white">
            NITROX <span className="text-[#B7FF00]">TECHNOLOGY</span>
          </h1>
        </div>

        {/* Progress Bar & Percentage */}
        <div className="w-full max-w-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[#9EB0A6] truncate pr-2">{statusText}</span>
            <span
              data-testid="intro-loading-percent"
              className="text-[#B7FF00] font-extrabold"
            >
              {progress}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/[0.08] border border-[#164BFF]/40 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#164BFF] to-[#B7FF00] shadow-[0_0_14px_rgba(183,255,0,0.75)] transition-all duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
};
