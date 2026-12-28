import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  BASELINE_ANIMATION_SETTINGS,
  computeCardTiltAngles,
  getPageTransitionMotion,
} from '../utils/agencyUpgrade';

const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function useAgencyMotionConfig() {
  const { settings } = useSite();
  const osReduced = Boolean(useReducedMotion());
  const globalEnabled = settings.theme_settings?.enable_animations !== false;
  const respectOs = settings.theme_settings?.respect_reduced_motion !== false;
  const reduced = (respectOs && osReduced) || !globalEnabled;
  const anim = {
    ...BASELINE_ANIMATION_SETTINGS,
    ...(settings.animation_settings || {}),
  };

  return {
    reduced,
    anim,
    enableScrollReveal: !reduced && anim.scroll_reveal_enabled,
    enableTextAnim: !reduced && anim.text_animations_enabled,
    enableCardTilt: !reduced && anim.card_tilt_enabled,
    enableParallax: !reduced && anim.parallax_enabled,
    enableScrollProgress: anim.scroll_progress_enabled,
    enableBackToTop: anim.back_to_top_enabled,
  };
}

/**
 * Creative Vector Arrow Graphic (Reference Image 1 & 2 motif)
 */
export function CreativeArrowGraphic({
  variant = 'lime',
  className = '',
  size = 52,
}: {
  variant?: 'lime' | 'blue' | 'white' | 'loop';
  className?: string;
  size?: number;
}) {
  const strokeColor =
    variant === 'lime'
      ? '#B7FF00'
      : variant === 'blue'
      ? '#164BFF'
      : '#FFFFFF';

  if (variant === 'loop') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none select-none ${className}`}
      >
        <path
          d="M10 46C18 18 42 12 52 24C60 34 44 46 34 36C25 27 36 12 54 14"
          stroke="#B7FF00"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M46 8L55 14L48 22"
          stroke="#B7FF00"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <path
        d="M12 44L44 12M44 12H18M44 12V38"
        stroke={strokeColor}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Lightweight Page Transition wrapper:
 * - Fast non-blocking route transition (zero loading screen, zero input blocking)
 * - Subtle Royal Blue & Neon Lime top sweep on route change
 */
export function PageTransitionShell({
  routeKey,
  className = '',
  children,
}: {
  routeKey: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { reduced, anim } = useAgencyMotionConfig();
  const motionSpec = getPageTransitionMotion(anim, reduced);
  const showAmbientSweep = !reduced && anim.page_transitions_enabled;

  return (
    <div className={`relative flex-1 flex flex-col ${className}`}>
      {showAmbientSweep && (
        <motion.div
          key={`sweep-${routeKey}`}
          aria-hidden="true"
          initial={{ opacity: 0.9, scaleX: 0 }}
          animate={{ opacity: 0, scaleX: 1 }}
          transition={{ duration: 0.28, ease: LUXURY_EASE }}
          className="pointer-events-none fixed top-0 left-0 right-0 h-[3px] z-[60] origin-left bg-gradient-to-r from-[#164BFF] via-[#B7FF00] to-transparent"
        />
      )}

      <motion.main
        key={routeKey}
        initial={motionSpec.initial}
        animate={motionSpec.animate}
        transition={{
          duration: Math.min(0.22, motionSpec.duration),
          ease: LUXURY_EASE,
        }}
        className="relative z-10 flex-1"
      >
        {children}
      </motion.main>
    </div>
  );
}

/**
 * Lightweight animated heading reveal using a SINGLE IntersectionObserver on the heading.
 */
export function WordRevealHeading({
  as = 'h2',
  text,
  highlightWord,
  highlightStyle = 'gradient',
  className = '',
  immediate = false,
}: {
  as?: 'h1' | 'h2' | 'h3';
  text: string;
  highlightWord?: string;
  highlightStyle?: 'gradient' | 'pill' | 'blue';
  className?: string;
  immediate?: boolean;
}) {
  const { enableTextAnim } = useAgencyMotionConfig();
  const words = text.split(/\s+/).filter(Boolean);
  const MotionTag = as === 'h1' ? motion.h1 : as === 'h3' ? motion.h3 : motion.h2;
  const StaticTag = as;

  const isHighlighted = (word: string) => {
    if (!highlightWord) return false;
    const cleanWord = word.replace(/[^a-zA-Z0-9'-]/g, '').toLowerCase();
    const cleanTarget = highlightWord.replace(/[^a-zA-Z0-9'-]/g, '').toLowerCase();
    return Boolean(cleanTarget && cleanWord === cleanTarget);
  };

  const renderWords = () =>
    words.map((word, idx) => (
      <span
        key={`${word}-${idx}`}
        className={
          isHighlighted(word)
            ? highlightStyle === 'pill'
              ? 'nitrox-highlight-word'
              : highlightStyle === 'blue'
              ? 'nitrox-highlight-blue'
              : 'nitrox-gradient-text'
            : undefined
        }
      >
        {word}
        {idx < words.length - 1 ? ' ' : ''}
      </span>
    ));

  if (!enableTextAnim) {
    return <StaticTag className={`[text-wrap:balance] ${className}`}>{renderWords()}</StaticTag>;
  }

  return (
    <MotionTag
      initial={{ opacity: 0, y: 10 }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : {
            whileInView: { opacity: 1, y: 0 },
            viewport: { once: true, amount: 0.2 },
          })}
      transition={{ duration: 0.28, ease: LUXURY_EASE }}
      className={`[text-wrap:balance] ${className}`}
    >
      {renderWords()}
    </MotionTag>
  );
}

/**
 * Lightweight eyebrow/badge reveal.
 */
export function CharacterRevealText({
  text,
  className = '',
  immediate = false,
}: {
  text: string;
  className?: string;
  immediate?: boolean;
}) {
  const { enableTextAnim } = useAgencyMotionConfig();
  if (!enableTextAnim) {
    return <span className={className}>{text}</span>;
  }

  return (
    <motion.span
      initial={{ opacity: 0, y: 6 }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : {
            whileInView: { opacity: 1, y: 0 },
            viewport: { once: true, amount: 0.25 },
          })}
      transition={{ duration: 0.22, ease: LUXURY_EASE }}
      className={className}
    >
      {text}
    </motion.span>
  );
}

/**
 * Smooth Image Reveal container on scroll (scale settle + opacity).
 */
export function ImageReveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const { enableScrollReveal } = useAgencyMotionConfig();
  if (!enableScrollReveal) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.32, delay, ease: LUXURY_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle GPU-only vertical parallax layer.
 */
export function ParallaxBox({
  children,
  offset = 16,
  className = '',
}: {
  children: React.ReactNode;
  offset?: number;
  className?: string;
}) {
  const { enableParallax } = useAgencyMotionConfig();
  const ref = useRef<HTMLDivElement | null>(null);
  const [isTouch, setIsTouch] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);

  if (!enableParallax || isTouch) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

  return (
    <motion.div ref={ref} style={{ y }} className={className}>
      {children}
    </motion.div>
  );
}

/**
 * Minimalist International Agency Card with hover lift, subtle borders, and rAF-throttled desktop tilt.
 */
export function GlassTiltCard({
  children,
  className = '',
  variant = 'editorial',
  onClick,
  asButton = false,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: 'editorial' | 'lime' | 'dark-glass' | 'blue';
  onClick?: () => void;
  asButton?: boolean;
  ariaLabel?: string;
}) {
  const { enableCardTilt } = useAgencyMotionConfig();
  const cardRef = useRef<HTMLElement | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number>(0);
  const [isCoarse, setIsCoarse] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsCoarse(window.matchMedia('(pointer: coarse)').matches);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
    if (!enableCardTilt || isCoarse) return;
    rectRef.current = e.currentTarget.getBoundingClientRect();
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!enableCardTilt || isCoarse) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    const el = e.currentTarget;
    if (rafRef.current) return;

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const rect = rectRef.current || el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const normX = (clientX - rect.left) / rect.width - 0.5;
      const normY = (clientY - rect.top) / rect.height - 0.5;
      const { rotateX, rotateY } = computeCardTiltAngles(normX, normY, 2.8);
      el.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-3px)`;
    });
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLElement>) => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    rectRef.current = null;
    e.currentTarget.style.transform = '';
  };

  const baseVariantClass =
    variant === 'dark-glass'
      ? 'nitrox-glass-card hover:border-[#164BFF]/70 hover:shadow-[0_22px_48px_-14px_rgba(22, 75, 255,0.32)]'
      : variant === 'blue'
      ? 'bg-[#164BFF] text-white border border-white/15 hover:border-[#B7FF00] shadow-[0_18px_42px_-14px_rgba(22, 75, 255,0.45)]'
      : variant === 'lime'
      ? 'editorial-card-lime hover:border-[#164BFF]/55 hover:shadow-[0_18px_38px_-12px_rgba(22, 75, 255,0.16)]'
      : 'editorial-card hover:border-[#164BFF]/45 hover:shadow-[0_18px_36px_-12px_rgba(22, 75, 255,0.14)]';

  if (asButton || onClick) {
    return (
      <button
        ref={(el) => {
          cardRef.current = el;
        }}
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={`text-left w-full rounded-2xl transition-[transform,border-color,box-shadow] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF] ${baseVariantClass} ${className}`}
      >
        {children}
      </button>
    );
  }

  return (
    <div
      ref={(el) => {
        cardRef.current = el;
      }}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`rounded-2xl transition-[transform,border-color,box-shadow] duration-200 ease-out ${baseVariantClass} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Primary/Secondary Agency CTA Button with Royal Blue (#164BFF) & Neon Lime (#B7FF00) styling.
 */
export function AgencyButton({
  children,
  onClick,
  variant = 'primary',
  type = 'button',
  disabled = false,
  showArrow = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'dark-outline' | 'blue';
  type?: 'button' | 'submit';
  disabled?: boolean;
  showArrow?: boolean;
  className?: string;
}) {
  const styleClass =
    variant === 'primary'
      ? 'bg-[#B7FF00] hover:bg-[#B7FF26] text-[#050814] font-bold shadow-[0_10px_28px_rgba(183, 255, 0,0.34)] hover:shadow-[0_14px_34px_rgba(183, 255, 0,0.48)] hover:-translate-y-0.5 active:scale-[0.98]'
      : variant === 'blue'
      ? 'bg-[#164BFF] hover:bg-[#0D39C4] text-[#FFFFFF] font-bold shadow-[0_10px_28px_rgba(22, 75, 255,0.34)] hover:-translate-y-0.5 active:scale-[0.98]'
      : variant === 'dark-outline'
      ? 'bg-white/10 backdrop-blur-md border border-white/25 text-white hover:border-[#B7FF00] hover:bg-white/15 font-semibold hover:-translate-y-0.5 active:scale-[0.98]'
      : 'bg-[#FFFFFF] border border-[#050814]/15 text-[#050814] hover:border-[#164BFF] hover:text-[#164BFF] font-semibold hover:-translate-y-0.5 active:scale-[0.98]';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`group inline-flex items-center justify-center gap-2 px-6 py-3 text-sm rounded-full whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#164BFF] disabled:opacity-55 ${styleClass} ${className}`}
    >
      <span>{children}</span>
      {showArrow && (
        <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      )}
    </button>
  );
}

/**
 * Scroll-linked animated vertical timeline rail wrapper for Development Process.
 */
export function AnimatedScrollRail({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
}) {
  const { enableScrollReveal } = useAgencyMotionConfig();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 75%', 'end 65%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  if (!enableScrollReveal) {
    return (
      <div
        aria-hidden="true"
        className="absolute left-5 top-4 bottom-4 w-[2px] bg-[#164BFF]/45 rounded-full"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="absolute left-5 top-4 bottom-4 w-[2px] bg-[#050814]/10 rounded-full overflow-hidden"
    >
      <motion.div
        style={{ scaleY: smoothProgress }}
        className="w-full h-full origin-top bg-gradient-to-b from-[#164BFF] via-[#164BFF] to-[#B7FF00]"
      />
    </div>
  );
}

/**
 * Floating Back-to-Top button respecting native scrolling and reduced motion.
 */
export function BackToTopButton() {
  const { reduced, enableBackToTop } = useAgencyMotionConfig();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enableBackToTop || typeof window === 'undefined') return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        setVisible((window.scrollY || 0) > 420);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [enableBackToTop]);

  if (!enableBackToTop) return null;

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={scrollToTop}
          aria-label="Back to top"
          title="Back to top"
          data-testid="back-to-top-button"
          initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.9, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 10 }}
          transition={{ duration: 0.16, ease: LUXURY_EASE }}
          className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-40 w-11 h-11 rounded-full bg-[#164BFF] border border-white/25 text-[#B7FF00] hover:bg-[#B7FF00] hover:text-[#050814] shadow-[0_14px_32px_rgba(22,75,255,0.45)] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7FF00]"
        >
          <ArrowUp className="w-5 h-5" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
