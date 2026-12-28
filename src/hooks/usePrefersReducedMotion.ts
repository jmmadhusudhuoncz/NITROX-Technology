import { useSyncExternalStore } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

let cachedMatches = false;
const listeners = new Set<() => void>();
let initialized = false;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  const mqMatches = Boolean(window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches);
  const htmlReduced =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('nitrox-reduced-motion');
  return mqMatches || htmlReduced;
}

function notifyListeners() {
  const next = readReducedMotion();
  if (next === cachedMatches) return;
  cachedMatches = next;
  listeners.forEach((listener) => listener());
}

function ensureInitialized() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  cachedMatches = readReducedMotion();

  const mq = window.matchMedia?.(REDUCED_MOTION_QUERY);
  if (mq) {
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', notifyListeners);
    } else if (typeof (mq as unknown as { addListener?: (cb: () => void) => void }).addListener === 'function') {
      (mq as unknown as { addListener: (cb: () => void) => void }).addListener(notifyListeners);
    }
  }

  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    const attrObserver = new MutationObserver(notifyListeners);
    attrObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }
}

function subscribe(callback: () => void): () => void {
  ensureInitialized();
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): boolean {
  ensureInitialized();
  return cachedMatches;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Shared singleton hook for reduced-motion preference across the entire app.
 * Replaces dozens of redundant matchMedia listeners with a single shared subscription.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
