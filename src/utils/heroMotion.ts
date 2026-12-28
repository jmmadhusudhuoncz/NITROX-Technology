export interface HeroMotionInput {
  isInViewport: boolean;
  prefersReducedMotion: boolean;
  isMobileViewport: boolean;
}

export interface HeroMotionState {
  shouldAnimate: boolean;
  playState: 'running' | 'paused';
  particleCount: number;
  enableSubtleFingerMotion: boolean;
}

export interface HeroEnergyParticle {
  id: string;
  leftPercent: number;
  topPercent: number;
  sizePx: number;
  color: '#B7FF00' | '#164BFF' | '#FFFFFF';
  durationSec: number;
  delaySec: number;
  driftX: number;
  driftY: number;
}

const DETERMINISTIC_PARTICLES: ReadonlyArray<HeroEnergyParticle> = [
  {
    id: 'p-1',
    leftPercent: 48.2,
    topPercent: 39.5,
    sizePx: 4,
    color: '#B7FF00',
    durationSec: 4.8,
    delaySec: 0,
    driftX: -8,
    driftY: -18,
  },
  {
    id: 'p-2',
    leftPercent: 51.4,
    topPercent: 43.2,
    sizePx: 3,
    color: '#FFFFFF',
    durationSec: 5.4,
    delaySec: 0.7,
    driftX: 10,
    driftY: -22,
  },
  {
    id: 'p-3',
    leftPercent: 49.6,
    topPercent: 51.0,
    sizePx: 4,
    color: '#164BFF',
    durationSec: 5.9,
    delaySec: 1.4,
    driftX: -6,
    driftY: -15,
  },
  {
    id: 'p-4',
    leftPercent: 52.8,
    topPercent: 37.8,
    sizePx: 3,
    color: '#B7FF00',
    durationSec: 6.2,
    delaySec: 2.1,
    driftX: 12,
    driftY: -19,
  },
  {
    id: 'p-5',
    leftPercent: 46.8,
    topPercent: 47.4,
    sizePx: 3,
    color: '#FFFFFF',
    durationSec: 5.1,
    delaySec: 2.8,
    driftX: -11,
    driftY: -16,
  },
  {
    id: 'p-6',
    leftPercent: 53.5,
    topPercent: 49.2,
    sizePx: 3,
    color: '#164BFF',
    durationSec: 6.6,
    delaySec: 0.4,
    driftX: 9,
    driftY: -20,
  },
  {
    id: 'p-7',
    leftPercent: 47.4,
    topPercent: 35.2,
    sizePx: 2.5,
    color: '#B7FF00',
    durationSec: 5.7,
    delaySec: 1.9,
    driftX: -5,
    driftY: -24,
  },
  {
    id: 'p-8',
    leftPercent: 50.8,
    topPercent: 54.6,
    sizePx: 2.5,
    color: '#FFFFFF',
    durationSec: 6.4,
    delaySec: 3.2,
    driftX: 7,
    driftY: -14,
  },
  {
    id: 'p-9',
    leftPercent: 49.0,
    topPercent: 41.8,
    sizePx: 3.5,
    color: '#164BFF',
    durationSec: 5.3,
    delaySec: 1.1,
    driftX: 4,
    driftY: -21,
  },
];

/**
 * Pure animation governance for the Hero Human & Robotic Hands centerpiece.
 * Enforces prefers-reduced-motion, off-screen pausing, and mobile particle budgets.
 */
export function resolveHeroMotionState(input: HeroMotionInput): HeroMotionState {
  if (input.prefersReducedMotion) {
    return {
      shouldAnimate: false,
      playState: 'paused',
      particleCount: 0,
      enableSubtleFingerMotion: false,
    };
  }

  if (!input.isInViewport) {
    return {
      shouldAnimate: false,
      playState: 'paused',
      particleCount: input.isMobileViewport ? 5 : DETERMINISTIC_PARTICLES.length,
      enableSubtleFingerMotion: false,
    };
  }

  return {
    shouldAnimate: true,
    playState: 'running',
    particleCount: input.isMobileViewport ? 5 : DETERMINISTIC_PARTICLES.length,
    enableSubtleFingerMotion: true,
  };
}

/**
 * Returns a deterministic slice of floating fingertip energy particles
 * bounded strictly within official NITROX brand colors.
 */
export function getHeroEnergyParticles(count: number): HeroEnergyParticle[] {
  const safeCount = Math.max(0, Math.min(Math.floor(count), DETERMINISTIC_PARTICLES.length));
  return DETERMINISTIC_PARTICLES.slice(0, safeCount);
}

export interface HeroDepthTransform {
  humanTransform: string;
  robotTransform: string;
  nexusTransform: string;
}

/**
 * Computes restrained, compositor-only 3D perspective depth transforms
 * for the human hand, robotic hand, and central fingertip energy nexus.
 */
export function computeHeroDepthParallax(
  normX: number,
  normY: number,
  disabled: boolean
): HeroDepthTransform {
  if (disabled || !Number.isFinite(normX) || !Number.isFinite(normY)) {
    return {
      humanTransform: 'translate3d(0px, 0px, 0px)',
      robotTransform: 'translate3d(0px, 0px, 0px)',
      nexusTransform: 'translate3d(0px, 0px, 0px)',
    };
  }

  const cx = Math.max(-1, Math.min(1, normX));
  const cy = Math.max(-1, Math.min(1, normY));

  return {
    humanTransform: `perspective(1100px) translate3d(${(cx * -6).toFixed(1)}px, ${(cy * 3.5).toFixed(1)}px, 0px) rotateY(${(cx * 2.4).toFixed(2)}deg) rotateX(${(-cy * 1.8).toFixed(2)}deg)`,
    robotTransform: `perspective(1100px) translate3d(${(cx * 6).toFixed(1)}px, ${(cy * 3.5).toFixed(1)}px, 0px) rotateY(${(cx * 2.8).toFixed(2)}deg) rotateX(${(-cy * 1.8).toFixed(2)}deg)`,
    nexusTransform: `translate3d(${(cx * 3).toFixed(1)}px, ${(cy * 2).toFixed(1)}px, 0px)`,
  };
}

