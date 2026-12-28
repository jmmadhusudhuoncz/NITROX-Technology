import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCacheBustedReloadUrl,
  canAttemptChunkReload,
  clearChunkReloadAttempt,
  isDynamicImportError,
  recordChunkReloadAttempt,
  type ReloadGuardStorage,
} from './chunkRecovery';

function createMemoryStorage(): ReloadGuardStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('isDynamicImportError accurately detects module/chunk fetch failures across browsers', () => {
  assert.equal(
    isDynamicImportError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://nitrox.technology/assets/ProjectDetailPage-abc123.js'
      )
    ),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('Importing a module script failed.')),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('ChunkLoadError: Loading chunk 14 failed.')),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('Unable to preload CSS for /assets/style.css')),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('Cannot read properties of undefined (reading id)')),
    false
  );
});

test('canAttemptChunkReload prevents infinite reload loops within cooldown window', () => {
  const storage = createMemoryStorage();
  const t0 = 1_700_000_000_000;

  assert.equal(canAttemptChunkReload(storage, 'ProjectDetailPage', t0), true);

  recordChunkReloadAttempt(storage, 'ProjectDetailPage', t0);
  // 5 seconds later -> blocked
  assert.equal(canAttemptChunkReload(storage, 'ProjectDetailPage', t0 + 5_000), false);
  // 31 seconds later -> allowed again
  assert.equal(canAttemptChunkReload(storage, 'ProjectDetailPage', t0 + 31_000), true);

  clearChunkReloadAttempt(storage);
  assert.equal(canAttemptChunkReload(storage, 'ProjectDetailPage', t0 + 100), true);
});

test('buildCacheBustedReloadUrl preserves route path and existing query params', () => {
  const out = buildCacheBustedReloadUrl(
    'https://nitrox.technology/projects/vyro-social?lang=en',
    '12345'
  );
  assert.equal(
    out,
    'https://nitrox.technology/projects/vyro-social?lang=en&_nitrox_v=12345'
  );
});
