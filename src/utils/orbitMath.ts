/**
 * Pure 3D Elliptical Orbital math utilities for the NITROX Technologies Tech Stack.
 */

export interface OrbitRingConfig {
  ring: number;
  radiusX: number;
  radiusY: number;
  tiltDeg: number;
  speedDegPerSec: number;
  rx?: number;
  ry?: number;
  visible?: boolean;
}

export interface EllipticalNodePosition {
  x: number;
  y: number;
  depth: number;
  scale: number;
  opacity: number;
  zIndex: number;
}

export const DEFAULT_ORBIT_RINGS: OrbitRingConfig[] = [
  { ring: 1, radiusX: 165, radiusY: 72, tiltDeg: -14, speedDegPerSec: 12 },
  { ring: 2, radiusX: 215, radiusY: 94, tiltDeg: 11, speedDegPerSec: -9.5 },
  { ring: 3, radiusX: 265, radiusY: 116, tiltDeg: -8, speedDegPerSec: 8 },
  { ring: 4, radiusX: 315, radiusY: 138, tiltDeg: 13, speedDegPerSec: -6.8 },
  { ring: 5, radiusX: 360, radiusY: 158, tiltDeg: -10, speedDegPerSec: 5.5 },
  { ring: 6, radiusX: 405, radiusY: 178, tiltDeg: 7, speedDegPerSec: -4.5 },
];

export function distributeEvenAngles(count: number): number[] {
  if (count <= 0) return [];
  const step = 360 / count;
  return Array.from({ length: count }, (_, idx) => Number((idx * step).toFixed(2)));
}

export function computeEllipticalNodePosition(params: {
  baseAngleDeg: number;
  elapsedSeconds: number;
  speedDegPerSec: number;
  radiusX: number;
  radiusY: number;
  tiltDeg: number;
}): EllipticalNodePosition {
  const currentAngleDeg =
    params.baseAngleDeg + params.elapsedSeconds * params.speedDegPerSec;
  const thetaRad = (currentAngleDeg * Math.PI) / 180;

  const cosT = Math.cos(thetaRad);
  const sinT = Math.sin(thetaRad);

  const localX = params.radiusX * cosT;
  const localY = params.radiusY * sinT;

  const tiltRad = (params.tiltDeg * Math.PI) / 180;
  const cosTilt = Math.cos(tiltRad);
  const sinTilt = Math.sin(tiltRad);

  const x = localX * cosTilt - localY * sinTilt;
  const y = localX * sinTilt + localY * cosTilt;

  // Depth runs -1 (top/back arc) to +1 (bottom/front arc)
  const depth = sinT;
  const normalizedDepth = (depth + 1) / 2;

  const scale = Number((0.76 + normalizedDepth * 0.34).toFixed(4));
  const opacity = Number((0.55 + normalizedDepth * 0.45).toFixed(4));
  const zIndex =
    depth < 0
      ? Math.round(10 + normalizedDepth * 28)
      : Math.round(30 + depth * 22);

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    depth: Number(depth.toFixed(4)),
    scale,
    opacity,
    zIndex,
  };
}
