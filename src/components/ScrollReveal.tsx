import React, { useEffect, useRef, useState } from 'react';
import { useSite } from '../context/SiteContext';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { observeScrollReveal } from '../utils/scrollRevealRegistry';

interface ScrollRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

/**
 * Reusable zero-dependency IntersectionObserver scroll-reveal animation.
 * Smoothly elevates and fades content into view using a single pooled observer,
 * automatically respecting prefers-reduced-motion and CMS animation toggles.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  delayMs = 0,
  className = '',
}) => {
  const { settings } = useSite();
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const enabled =
    !prefersReducedMotion && settings.theme_settings?.enable_animations !== false;

  const [visible, setVisible] = useState(!enabled);

  useEffect(() => {
    if (!enabled) {
      setVisible(true);
      return;
    }

    const el = ref.current;
    if (!el) {
      setVisible(true);
      return;
    }

    return observeScrollReveal(el, () => setVisible(true));
  }, [enabled]);

  return (
    <div
      ref={ref}
      style={enabled && delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-100 translate-y-2.5'
      } ${className}`}
    >
      {children}
    </div>
  );
};
