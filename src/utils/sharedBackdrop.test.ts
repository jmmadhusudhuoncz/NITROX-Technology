import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHARED_INTERIOR_VIDEO_URL,
  SHARED_INTERIOR_POSTER_URL,
  isSharedBackdropRoute,
  computeBackdropParallax,
} from './sharedBackdrop';

test('isSharedBackdropRoute enables all 8 interior pages and detail routes while excluding Home and Admin', () => {
  const enabledRoutes = [
    '/about',
    '/services',
    '/service',
    '/services/full-stack-web-development',
    '/development',
    '/projects',
    '/portfolio',
    '/projects/formulax-pro',
    '/portfolio/vyro-sports',
    '/skills',
    '/certificates',
    '/experience',
    '/contact',
    '/contact?service=Web',
    '/about/',
  ];

  for (const route of enabledRoutes) {
    assert.equal(isSharedBackdropRoute(route), true, `Expected ${route} to enable shared backdrop`);
  }

  const excludedRoutes = ['/', '', '/admin', '/admin/videos', '/studio', '/privacy-policy', '/terms'];
  for (const route of excludedRoutes) {
    assert.equal(isSharedBackdropRoute(route), false, `Expected ${route} to exclude shared backdrop`);
  }
});

test('shared interior video and poster constants start empty until uploaded by Admin in CMS', () => {
  assert.equal(SHARED_INTERIOR_VIDEO_URL, '');
  assert.equal(SHARED_INTERIOR_POSTER_URL, '');
});

test('computeBackdropParallax clamps scroll progress and respects disabled motion', () => {
  assert.deepEqual(computeBackdropParallax(0.5, false), { scale: 1.02, translateYPct: 0 });
  assert.deepEqual(computeBackdropParallax(-0.4, true), { scale: 1.02, translateYPct: 0 });

  const mid = computeBackdropParallax(0.5, true);
  assert.ok(mid.scale > 1.04 && mid.scale < 1.06);
  assert.ok(mid.translateYPct > 1.0 && mid.translateYPct < 1.5);

  const max = computeBackdropParallax(2, true);
  assert.equal(max.scale, 1.075);
  assert.equal(max.translateYPct, 2.4);
});
