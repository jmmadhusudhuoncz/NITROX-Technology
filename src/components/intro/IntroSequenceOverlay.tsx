import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { LoadingIntroPage } from './LoadingIntroPage';
import { WelcomeIntroPage } from './WelcomeIntroPage';
import {
  type IntroPhase,
  INTRO_REFRESH_DURATION_MS,
  INTRO_SESSION_STORAGE_KEY,
  getNextIntroPhase,
  isAdminRoute,
  resolveInitialIntroPhase,
} from '../../utils/introSequence';

interface IntroSequenceOverlayProps {
  currentPathname: string;
}

export const IntroSequenceOverlay: React.FC<IntroSequenceOverlayProps> = ({
  currentPathname,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [phase, setPhase] = useState<IntroPhase>(() => {
    if (typeof window === 'undefined') return 'done';
    let hasSeenInSession = false;
    try {
      hasSeenInSession =
        window.sessionStorage.getItem(INTRO_SESSION_STORAGE_KEY) === 'true';
    } catch {
      hasSeenInSession = false;
    }
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    return resolveInitialIntroPhase({
      pathname: currentPathname,
      search: window.location.search,
      hasSeenInSession,
      prefersReducedMotion: reduced,
    });
  });

  const markIntroSeenInSession = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(INTRO_SESSION_STORAGE_KEY, 'true');
    } catch {
      // ignore sessionStorage restrictions
    }
  }, []);

  // If user navigates to an Admin route or enables reduced motion while intro is active, dismiss immediately
  useEffect(() => {
    if ((isAdminRoute(currentPathname) || prefersReducedMotion) && phase !== 'done') {
      markIntroSeenInSession();
      setPhase('done');
    }
  }, [currentPathname, phase, prefersReducedMotion, markIntroSeenInSession]);

  // Handle short, elegant refresh transition on normal page refresh
  useEffect(() => {
    if (phase !== 'refresh') return;
    const timer = window.setTimeout(() => {
      setPhase((prev) => getNextIntroPhase(prev, 'refresh_complete'));
    }, INTRO_REFRESH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Lock body scroll only while full loading/welcome overlay is visible
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (phase === 'done' || phase === 'refresh') {
      document.body.style.overflow = '';
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [phase]);

  const handleLoadingComplete = useCallback(() => {
    setPhase((prev) => getNextIntroPhase(prev, 'loading_complete'));
  }, []);

  const handleWelcomeComplete = useCallback(() => {
    markIntroSeenInSession();
    setPhase((prev) => getNextIntroPhase(prev, 'welcome_complete'));
  }, [markIntroSeenInSession]);

  const handleSkip = useCallback(() => {
    markIntroSeenInSession();
    setPhase((prev) => getNextIntroPhase(prev, 'skip'));
  }, [markIntroSeenInSession]);

  if (phase === 'done') {
    return null;
  }

  return (
    <AnimatePresence mode="wait">
      {phase === 'loading' && (
        <LoadingIntroPage
          key="phase-loading"
          onComplete={handleLoadingComplete}
          onSkip={handleSkip}
        />
      )}
      {phase === 'welcome' && (
        <WelcomeIntroPage
          key="phase-welcome"
          onEnter={handleWelcomeComplete}
          onComplete={handleWelcomeComplete}
          onSkip={handleSkip}
        />
      )}
      {phase === 'refresh' && (
        <motion.div
          key="phase-refresh"
          data-testid="refresh-transition-overlay"
          initial={{ opacity: 0.92 }}
          animate={{ opacity: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-0 z-[115] flex items-center justify-center bg-[#05080B]"
        >
          <div className="flex items-center gap-3 px-5 py-2.5 rounded-full bg-[#0B1218] border border-[#B7FF00]/40 shadow-[0_0_28px_rgba(183,255,0,0.3)]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B7FF00] animate-ping" />
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-white">
              NITROX <span className="text-[#B7FF00]">TECHNOLOGY</span>
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
