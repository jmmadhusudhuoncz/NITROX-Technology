import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ORBIT_RINGS,
  distributeEvenAngles,
  computeEllipticalNodePosition,
} from './orbitMath';

test('distributeEvenAngles distributes nodes evenly around 360 degrees', () => {
  assert.deepEqual(distributeEvenAngles(4), [0, 90, 180, 270]);
  assert.deepEqual(distributeEvenAngles(0), []);
});

test('computeEllipticalNodePosition computes front and back depth ordering', () => {
  const ring = DEFAULT_ORBIT_RINGS[0];
  const frontPos = computeEllipticalNodePosition({
    baseAngleDeg: 90,
    elapsedSeconds: 0,
    speedDegPerSec: ring.speedDegPerSec,
    radiusX: ring.radiusX,
    radiusY: ring.radiusY,
    tiltDeg: ring.tiltDeg,
  });

  const backPos = computeEllipticalNodePosition({
    baseAngleDeg: 270,
    elapsedSeconds: 0,
    speedDegPerSec: ring.speedDegPerSec,
    radiusX: ring.radiusX,
    radiusY: ring.radiusY,
    tiltDeg: ring.tiltDeg,
  });

  assert.ok(frontPos.depth > backPos.depth);
  assert.ok(frontPos.scale > backPos.scale);
  assert.ok(frontPos.zIndex > backPos.zIndex);
});
