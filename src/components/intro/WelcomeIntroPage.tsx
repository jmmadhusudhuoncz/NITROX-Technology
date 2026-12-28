import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { INTRO_LOGO_URL } from '../../utils/introSequence';

interface WelcomeIntroPageProps {
  onEnter?: () => void;
  onComplete?: () => void;
  onSkip?: () => void;
  reducedMotion?: boolean;
}

export function WelcomeIntroPage({
  onEnter,
  onComplete,
  onSkip,
  reducedMotion = false,
}: WelcomeIntroPageProps) {
  const [logoFailed, setLogoFailed] = useState<boolean>(false);
  const autoAdvanceMs = reducedMotion ? 900 : 1800;
  const triggerEnter = onEnter || onComplete || onSkip || (() => {});

  useEffect(() => {
    const timer = setTimeout(() => {
      triggerEnter();
    }, autoAdvanceMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        triggerEnter();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [triggerEnter, autoAdvanceMs]);

  return (
    <motion.section
      key="nitrox-welcome-page"
      data-testid="intro-welcome-page"
      aria-label="Welcome to NITROX Technology"
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={
        reducedMotion
          ? { opacity: 0, transition: { duration: 0.25 } }
          : {
              opacity: 0,
              y: -18,
              scale: 1.02,
              transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
            }
      }
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      onClick={triggerEnter}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#05080B] text-white overflow-hidden select-none px-6"
    >
      {/* Subtle precision grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-55"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(22, 75, 255, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(22, 75, 255, 0.08) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 75% 65% at 50% 50%, #000 16%, transparent 82%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 65% at 50% 50%, #000 16%, transparent 82%)',
        }}
      />

      {/* Luminous Royal Blue & Neon Lime expanding radial aurora */}
      <motion.div
        aria-hidden="true"
        initial={reducedMotion ? { opacity: 0.3 } : { opacity: 0, scale: 0.72 }}
        animate={{ opacity: 0.42, scale: 1.08 }}
        transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute w-[420px] sm:w-[760px] h-[280px] sm:h-[420px] rounded-full blur-[110px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(22, 75, 255, 0.5) 0%, rgba(183, 255, 0, 0.14) 44%, transparent 74%)',
        }}
      />

      {/* Subtle top-to-bottom accent rim highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-5 sm:inset-8 border border-[#164BFF]/25 rounded-2xl shadow-[inset_0_0_80px_rgba(22,75,255,0.08)]"
      />

      {/* Main Welcome Composition */}
      <div className="relative z-10 w-full max-w-4xl flex flex-col items-center text-center">
        {/* Animated Official NITROX Logo */}
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-[230px] sm:w-[320px] md:w-[370px] h-[94px] sm:h-[126px] md:h-[146px] flex items-center justify-center mb-6 sm:mb-8"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 inset-y-4 rounded-full bg-[#164BFF]/25 blur-2xl"
          />
          {!logoFailed ? (
            <img
              src={INTRO_LOGO_URL}
              alt="NITROX Technologies Logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="relative z-10 w-full h-auto object-contain drop-shadow-[0_0_38px_rgba(22,75,255,0.5)]"
            />
          ) : (
            <div className="relative z-10 font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
              NITROX
            </div>
          )}
        </motion.div>

        {/* Glowing Horizontal Accent Line */}
        <motion.div
          aria-hidden="true"
          initial={reducedMotion ? { opacity: 1 } : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="w-36 sm:w-56 h-[2px] mb-7 sm:mb-8 origin-center bg-gradient-to-r from-transparent via-[#B7FF00] to-transparent shadow-[0_0_18px_rgba(183,255,0,0.85)]"
        />

        {/* Monumental Welcome Headline */}
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2.5 sm:space-y-3"
        >
          <p className="font-display text-xs sm:text-sm md:text-base font-semibold tracking-[0.38em] text-[#C8D3DC] uppercase">
            WELCOME TO
          </p>
          <h1
            className="font-display font-extrabold tracking-tight leading-[1.06] text-balance"
            style={{ fontSize: 'clamp(2.15rem, 5.4vw, 4.75rem)' }}
          >
            <span className="text-white">NITROX </span>
            <span
              className="text-[#B7FF00]"
              style={{
                filter: 'drop-shadow(0 0 26px rgba(183, 255, 0, 0.38))',
              }}
            >
              TECHNOLOGY
            </span>
          </h1>
        </motion.div>

        {/* Grounded Tagline */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="mt-5 sm:mt-6 text-sm sm:text-base md:text-lg text-[#AAB8C4] max-w-xl leading-relaxed"
        >
          Engineering Intelligent Digital Experiences.
        </motion.p>

        {/* Immediate Enter CTA (also auto-transitions smoothly to Home) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 sm:mt-10"
        >
          <button
            type="button"
            onClick={triggerEnter}
            className="group inline-flex items-center gap-2.5 min-h-[44px] px-7 py-3 rounded-lg bg-[#B7FF00] hover:brightness-105 text-[#050814] font-display font-bold text-sm tracking-wide shadow-[0_0_32px_rgba(183,255,0,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#050814] transition-all whitespace-nowrap"
          >
            <span>Enter Website</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
          </button>
        </motion.div>
      </div>

      {/* Subtle bottom-edge auto-transition progress hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-white/[0.06]"
      >
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: autoAdvanceMs / 1000, ease: 'linear' }}
          className="h-full w-full origin-left bg-gradient-to-r from-[#164BFF] to-[#B7FF00]"
        />
      </div>
    </motion.section>
  );
}
