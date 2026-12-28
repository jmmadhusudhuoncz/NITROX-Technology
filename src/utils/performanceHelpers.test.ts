import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMarqueeRepeatCount,
  computeMarqueeDurationSec,
} from './marqueeHelper';
import {
  dedupeQuery,
  invalidateQueryCache,
  getQueryCacheStats,
} from './queryCache';

test('computeMarqueeRepeatCount fills wide viewports without excessive cloning', () => {
  const shortRepeat = computeMarqueeRepeatCount({
    itemCount: 1,
    estimatedTextChars: 35,
    viewportWidthPx: 1440,
  });
  assert.ok(shortRepeat >= 3 && shortRepeat <= 6);

  const longRepeat = computeMarqueeRepeatCount({
    itemCount: 8,
    estimatedTextChars: 420,
    viewportWidthPx: 1440,
  });
  assert.equal(longRepeat, 1);
});

test('computeMarqueeDurationSec clamps duration proportionally to track width', () => {
  const shortDuration = computeMarqueeDurationSec(600, 58);
  assert.equal(shortDuration, 16);

  const mediumDuration = computeMarqueeDurationSec(1740, 58);
  assert.equal(mediumDuration, 30);

  const longDuration = computeMarqueeDurationSec(9000, 58);
  assert.equal(longDuration, 72);
});

test('dedupeQuery coalesces concurrent identical fetches and caches within TTL', async () => {
  invalidateQueryCache();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return { count: calls };
  };

  const [a, b, c] = await Promise.all([
    dedupeQuery('test:orders', fetcher, 5000),
    dedupeQuery('test:orders', fetcher, 5000),
    dedupeQuery('test:orders', fetcher, 5000),
  ]);

  assert.equal(calls, 1);
  assert.deepEqual(a, { count: 1 });
  assert.deepEqual(b, { count: 1 });
  assert.deepEqual(c, { count: 1 });

  const cached = await dedupeQuery('test:orders', fetcher, 5000);
  assert.equal(calls, 1);
  assert.deepEqual(cached, { count: 1 });
  assert.equal(getQueryCacheStats().resolved, 1);

  invalidateQueryCache('test:');
  assert.equal(getQueryCacheStats().resolved, 0);

  const afterInvalidate = await dedupeQuery('test:orders', fetcher, 5000);
  assert.equal(calls, 2);
  assert.deepEqual(afterInvalidate, { count: 2 });
  invalidateQueryCache();
});
