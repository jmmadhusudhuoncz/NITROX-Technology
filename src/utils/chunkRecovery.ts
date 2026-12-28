import React from 'react';

const CHUNK_RETRY_STORAGE_KEY = 'nitrox_chunk_reload_guard_v1';
const CHUNK_RELOAD_COOLDOWN_MS = 30_000;

export interface ReloadGuardStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

/**
 * Identifies browser errors caused by stale/evicted Vite JS/CSS chunks or transient offline/module fetches.
 */
export function isDynamicImportError(error: unknown): boolean {
  if (!error) return false;
  const message =
    error instanceof Error
      ? `${error.name || ''} ${error.message || ''}`
      : String(error);
  const normalized = message.toLowerCase();
  return (
    normalized.includes('failed to fetch dynamically imported module') ||
    normalized.includes('importing a module script failed') ||
    normalized.includes('error loading dynamically imported module') ||
    normalized.includes('unable to preload css') ||
    normalized.includes('loading chunk') ||
    normalized.includes('chunkloaderror') ||
    normalized.includes('failed to load module script')
  );
}

/**
 * Guards against infinite page-reload loops when a chunk stays unreachable (e.g. offline mode).
 * Permits at most one automatic hard reload per 30-second window per route/chunk signature.
 */
export function canAttemptChunkReload(
  storage: ReloadGuardStorage | null | undefined,
  chunkKey: string,
  nowMs: number = Date.now(),
  cooldownMs: number = CHUNK_RELOAD_COOLDOWN_MS
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(CHUNK_RETRY_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { key?: string; ts?: number };
    if (
      typeof parsed.ts === 'number' &&
      nowMs - parsed.ts < cooldownMs &&
      (!chunkKey || parsed.key === chunkKey || nowMs - parsed.ts < 8_000)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function recordChunkReloadAttempt(
  storage: ReloadGuardStorage | null | undefined,
  chunkKey: string,
  nowMs: number = Date.now()
): void {
  if (!storage) return;
  try {
    storage.setItem(
      CHUNK_RETRY_STORAGE_KEY,
      JSON.stringify({ key: chunkKey, ts: nowMs })
    );
  } catch {
    // Ignore private-browsing quota errors
  }
}

export function clearChunkReloadAttempt(
  storage: ReloadGuardStorage | null | undefined
): void {
  if (!storage) return;
  try {
    storage.removeItem?.(CHUNK_RETRY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Builds a cache-busting browser URL for one-shot HTML revalidation when index.html pointed to an evicted chunk.
 */
export function buildCacheBustedReloadUrl(currentHref: string, nonce: string): string {
  try {
    const u = new URL(currentHref);
    u.searchParams.set('_nitrox_v', nonce);
    return u.toString();
  } catch {
    return currentHref;
  }
}

/**
 * Wraps `React.lazy` with:
 * 1. An immediate in-memory retry (helpful on transient network/cold cache blips).
 * 2. One-shot cache-busted reload ONLY when online AND within reload loop guard budget.
 * 3. Clean error propagation to `ErrorBoundary` when offline or already retried.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  chunkName: string
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const mod = await importer();
      if (typeof window !== 'undefined') {
        clearChunkReloadAttempt(window.sessionStorage);
      }
      return mod;
    } catch (firstErr) {
      if (!isDynamicImportError(firstErr)) {
        throw firstErr;
      }

      // Brief retry in case transient HTTP/2 or SW race caused initial miss
      await new Promise((resolve) => setTimeout(resolve, 180));
      try {
        const retryMod = await importer();
        if (typeof window !== 'undefined') {
          clearChunkReloadAttempt(window.sessionStorage);
        }
        return retryMod;
      } catch (secondErr) {
        const isOnline =
          typeof navigator === 'undefined' ? true : navigator.onLine !== false;
        if (
          isOnline &&
          typeof window !== 'undefined' &&
          canAttemptChunkReload(window.sessionStorage, chunkName)
        ) {
          recordChunkReloadAttempt(window.sessionStorage, chunkName);
          // Revalidate HTML without looping
          const nextUrl = buildCacheBustedReloadUrl(
            window.location.href,
            String(Date.now())
          );
          window.location.replace(nextUrl);
          // Suspend rendering while navigation proceeds
          return new Promise<{ default: T }>(() => {});
        }
        throw secondErr;
      }
    }
  });
}
