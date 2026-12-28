import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveHeroMotionState,
  getHeroEnergyParticles,
  computeHeroDepthParallax,
} from './heroMotion';

test('resolveHeroMotionState disables all motion when prefers-reduced-motion is active', () => {
  const state = resolveHeroMotionState({
    isInViewport: true,
    prefersReducedMotion: true,
    isMobileViewport: false,
  });

  assert.equal(state.shouldAnimate, false);
  assert.equal(state.playState, 'paused');
  assert.equal(state.particleCount, 0);
  assert.equal(state.enableSubtleFingerMotion, false);
});

test('resolveHeroMotionState pauses animations when hero scrolls off-screen', () => {
  const state = resolveHeroMotionState({
    isInViewport: false,
    prefersReducedMotion: false,
    isMobileViewport: false,
  });

  assert.equal(state.shouldAnimate, false);
  assert.equal(state.playState, 'paused');
  assert.equal(state.enableSubtleFingerMotion, false);
});

test('resolveHeroMotionState scales particle budget down cleanly for mobile Android performance', () => {
  const desktop = resolveHeroMotionState({
    isInViewport: true,
    prefersReducedMotion: false,
    isMobileViewport: false,
  });
  const mobile = resolveHeroMotionState({
    isInViewport: true,
    prefersReducedMotion: false,
    isMobileViewport: true,
  });

  assert.equal(desktop.shouldAnimate, true);
  assert.equal(desktop.playState, 'running');
  assert.equal(desktop.particleCount, 9);

  assert.equal(mobile.shouldAnimate, true);
  assert.equal(mobile.playState, 'running');
  assert.equal(mobile.particleCount, 5);
  assert.ok(mobile.particleCount < desktop.particleCount);
});

test('getHeroEnergyParticles returns deterministic particles strictly in official NITROX palette', () => {
  const particles = getHeroEnergyParticles(9);
  assert.equal(particles.length, 9);
  const allowedColors = new Set(['#B7FF00', '#164BFF', '#FFFFFF']);
  for (const p of particles) {
    assert.ok(allowedColors.has(p.color), `Unexpected particle color ${p.color}`);
    assert.ok(p.leftPercent > 40 && p.leftPercent < 60);
    assert.ok(p.durationSec >= 4 && p.durationSec <= 8);
  }
  assert.equal(getHeroEnergyParticles(0).length, 0);
  assert.equal(getHeroEnergyParticles(999).length, 9);
});

test('computeHeroDepthParallax returns neutral zeroed transform when disabled and clamps extreme inputs', () => {
  const neutral = computeHeroDepthParallax(0.8, -0.5, true);
  assert.equal(neutral.humanTransform, 'translate3d(0px, 0px, 0px)');
  assert.equal(neutral.robotTransform, 'translate3d(0px, 0px, 0px)');
  assert.equal(neutral.nexusTransform, 'translate3d(0px, 0px, 0px)');

  const extreme = computeHeroDepthParallax(10, -10, false);
  const unitMax = computeHeroDepthParallax(1, -1, false);
  assert.deepEqual(extreme, unitMax);
  assert.ok(extreme.humanTransform.includes('-6.0px'));
  assert.ok(extreme.robotTransform.includes('6.0px'));
});

