import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SKELETON_FLASH_DELAY_MS,
  resolveSectionLoadState,
  resolveShimmerPerformanceMode,
} from './skeletonLifecycle';

test('resolveSectionLoadState suppresses skeleton flash before anti-flash threshold', () => {
  assert.equal(SKELETON_FLASH_DELAY_MS, 160);
  const state = resolveSectionLoadState({
    isLoading: true,
    hasData: false,
    error: null,
    skeletonVisible: false,
  });
  assert.equal(state, 'pending');
});

test('resolveSectionLoadState displays skeleton once loading exceeds delay threshold', () => {
  const state = resolveSectionLoadState({
    isLoading: true,
    hasData: false,
    error: null,
    skeletonVisible: true,
  });
  assert.equal(state, 'skeleton');
});

test('resolveSectionLoadState immediately transitions to ready as soon as data arrives', () => {
  const stateWhileLoadingFlagStale = resolveSectionLoadState({
    isLoading: true,
    hasData: true,
    error: null,
    skeletonVisible: true,
  });
  assert.equal(stateWhileLoadingFlagStale, 'ready');

  const stateSettled = resolveSectionLoadState({
    isLoading: false,
    hasData: true,
    error: null,
    skeletonVisible: false,
  });
  assert.equal(stateSettled, 'ready');
});

test('resolveSectionLoadState returns empty when settled with 0 rows and no error', () => {
  const state = resolveSectionLoadState({
    isLoading: false,
    hasData: false,
    error: null,
    skeletonVisible: true,
  });
  assert.equal(state, 'empty');
});

test('resolveSectionLoadState returns error retry state when settled with error and no data', () => {
  const state = resolveSectionLoadState({
    isLoading: false,
    hasData: false,
    error: 'Network timeout reaching Supabase',
    skeletonVisible: false,
  });
  assert.equal(state, 'error');
});

test('resolveShimmerPerformanceMode honors reduced-motion and low-end Android heuristics', () => {
  assert.equal(
    resolveShimmerPerformanceMode({ prefersReducedMotion: true }),
    'off'
  );
  assert.equal(
    resolveShimmerPerformanceMode({
      prefersReducedMotion: false,
      reducedMotionSetting: true,
    }),
    'off'
  );
  assert.equal(
    resolveShimmerPerformanceMode({
      prefersReducedMotion: false,
      hardwareConcurrency: 4,
      deviceMemory: 4,
    }),
    'lightweight'
  );
  assert.equal(
    resolveShimmerPerformanceMode({
      prefersReducedMotion: false,
      saveData: true,
    }),
    'lightweight'
  );
  assert.equal(
    resolveShimmerPerformanceMode({
      prefersReducedMotion: false,
      hardwareConcurrency: 8,
      deviceMemory: 8,
    }),
    'standard'
  );
});
