import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_LOADING_DURATION_MS,
  INTRO_LOGO_URL,
  computeLoadingProgressPercent,
  getNextIntroPhase,
  hasBypassQueryParam,
  isAdminRoute,
  resolveInitialIntroPhase,
} from './introSequence';

test('resolveInitialIntroPhase starts at loading on first-visit public routes', () => {
  assert.equal(resolveInitialIntroPhase({ pathname: '/' }), 'loading');
  assert.equal(resolveInitialIntroPhase({ pathname: '/projects' }), 'loading');
  assert.equal(resolveInitialIntroPhase({ pathname: '/skills' }), 'loading');
});

test('resolveInitialIntroPhase plays short refresh transition on normal refresh in session', () => {
  assert.equal(
    resolveInitialIntroPhase({ pathname: '/', hasSeenInSession: true }),
    'refresh'
  );
  assert.equal(
    resolveInitialIntroPhase({ pathname: '/services', hasSeenInSession: true }),
    'refresh'
  );
});

test('resolveInitialIntroPhase bypasses intro on /admin routes and reduced motion', () => {
  assert.equal(resolveInitialIntroPhase({ pathname: '/admin' }), 'done');
  assert.equal(resolveInitialIntroPhase({ pathname: '/admin/dashboard' }), 'done');
  assert.equal(
    resolveInitialIntroPhase({ pathname: '/', prefersReducedMotion: true }),
    'done'
  );
  assert.equal(isAdminRoute('/admin'), true);
  assert.equal(isAdminRoute('/projects'), false);
});

test('resolveInitialIntroPhase respects skipIntro query param', () => {
  assert.equal(
    resolveInitialIntroPhase({ pathname: '/', search: '?skipIntro=1' }),
    'done'
  );
  assert.equal(hasBypassQueryParam('?skipIntro=true'), true);
  assert.equal(hasBypassQueryParam('?tab=all'), false);
});

test('getNextIntroPhase transitions Loading -> Welcome -> Done, Refresh -> Done, and supports Skip Intro', () => {
  const afterLoading = getNextIntroPhase('loading', 'loading_complete');
  assert.equal(afterLoading, 'welcome');

  const afterWelcome = getNextIntroPhase(afterLoading, 'welcome_complete');
  assert.equal(afterWelcome, 'done');

  assert.equal(getNextIntroPhase('refresh', 'refresh_complete'), 'done');
  assert.equal(getNextIntroPhase('loading', 'skip'), 'done');
  assert.equal(getNextIntroPhase('welcome', 'skip'), 'done');
});

test('computeLoadingProgressPercent clamps between 0 and 100 across duration', () => {
  assert.equal(computeLoadingProgressPercent(-100), 0);
  assert.equal(computeLoadingProgressPercent(0), 0);
  assert.equal(computeLoadingProgressPercent(INTRO_LOADING_DURATION_MS / 2), 50);
  assert.equal(computeLoadingProgressPercent(INTRO_LOADING_DURATION_MS), 100);
  assert.equal(computeLoadingProgressPercent(INTRO_LOADING_DURATION_MS + 2500), 100);
  assert.ok(INTRO_LOGO_URL.endsWith('.png'));
});
