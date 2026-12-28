import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let initialized = false;

function notify() {
  listeners.forEach((listener) => listener());
}

function ensureInitialized() {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;
  document.addEventListener('visibilitychange', notify);
}

function subscribe(callback: () => void): () => void {
  ensureInitialized();
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): boolean {
  if (typeof document === 'undefined') return true;
  return !document.hidden;
}

function getServerSnapshot(): boolean {
  return true;
}

/**
 * Returns true while the browser tab is active/visible, false when backgrounded.
 * Uses a single shared visibilitychange listener across all components.
 */
export function useDocumentVisibility(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
