/**
 * Lightweight in-memory TTL + in-flight deduplication cache for Supabase & Admin queries.
 * - Coalesces simultaneous identical reads (prevents N+1 burst waterfalls)
 * - Short TTL avoids stale data across mutations and supports instant prefix invalidation
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const resolvedCache = new Map<string, CacheEntry<unknown>>();
const inFlightCache = new Map<string, Promise<unknown>>();

export const DEFAULT_QUERY_TTL_MS = 12_000;

export async function dedupeQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs: number = DEFAULT_QUERY_TTL_MS
): Promise<T> {
  const now = Date.now();
  if (ttlMs > 0) {
    const existing = resolvedCache.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value as T;
    }
  }

  const inflight = inFlightCache.get(key);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const promise = (async () => {
    try {
      const value = await fetcher();
      if (ttlMs > 0) {
        resolvedCache.set(key, {
          value,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return value;
    } finally {
      inFlightCache.delete(key);
    }
  })();

  inFlightCache.set(key, promise);
  return promise;
}

export function invalidateQueryCache(keyOrPrefix?: string): void {
  if (!keyOrPrefix) {
    resolvedCache.clear();
    inFlightCache.clear();
    return;
  }

  for (const key of resolvedCache.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      resolvedCache.delete(key);
    }
  }

  for (const key of inFlightCache.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      inFlightCache.delete(key);
    }
  }
}

export function getQueryCacheStats(): { resolved: number; inFlight: number } {
  return {
    resolved: resolvedCache.size,
    inFlight: inFlightCache.size,
  };
}
