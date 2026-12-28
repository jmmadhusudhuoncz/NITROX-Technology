/**
 * Shared singleton IntersectionObserver registry for ScrollReveal instances.
 * Eliminates 30+ duplicate observers and avoids synchronous getBoundingClientRect()
 * forced reflows on mount.
 */

type RevealCallback = () => void;

const callbacksByElement = new WeakMap<Element, RevealCallback>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            const cb = callbacksByElement.get(entry.target);
            if (cb) {
              callbacksByElement.delete(entry.target);
              sharedObserver?.unobserve(entry.target);
              cb();
            }
          }
        }
      },
      {
        rootMargin: '40px 0px -24px 0px',
        threshold: 0.02,
      }
    );
  }
  return sharedObserver;
}

export function observeScrollReveal(
  element: Element,
  onReveal: RevealCallback
): () => void {
  const observer = getSharedObserver();
  if (!observer) {
    onReveal();
    return () => {};
  }

  callbacksByElement.set(element, onReveal);
  observer.observe(element);

  return () => {
    callbacksByElement.delete(element);
    observer.unobserve(element);
  };
}
