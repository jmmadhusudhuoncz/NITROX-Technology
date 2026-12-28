import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { INTRO_LOGO_URL } from '../utils/introSequence';

interface GlobalLoadingOverlayProps {
  visible: boolean;
  label?: string;
  sublabel?: string;
}

function NitroxEnergyHexLoader({
  size = 'lg',
  reducedMotion = false,
}: {
  size?: 'sm' | 'lg';
  reducedMotion?: boolean;
}) {
  const dim = size === 'sm' ? 'w-14 h-14' : 'w-28 h-28 sm:w-32 sm:h-32';
  return (
    <div
      data-testid="global-loader-emblem"
      className={`relative ${dim} flex items-center justify-center`}
      role="status"
      aria-label="Loading NITROX Technology"
    >
      <svg
        viewBox="0 0 120 120"
        className={`w-full h-full ${reducedMotion ? '' : 'animate-[spin_6s_linear_infinite]'}`}
        fill="none"
        aria-hidden="true"
      >
        <polygon
          points="60,8 106,34 106,86 60,112 14,86 14,34"
          stroke="rgba(22,75,255,0.35)"
          strokeWidth="2.5"
        />
        <polygon
          points="60,8 106,34 106,86 60,112 14,86 14,34"
          stroke="#164BFF"
          strokeWidth="3.2"
          strokeDasharray="96 220"
          strokeLinecap="round"
        />
      </svg>
      <svg
        viewBox="0 0 80 80"
        className={`absolute inset-3 w-[calc(100%-1.5rem)] h-[calc(100%-1.5rem)] ${
          reducedMotion ? '' : 'animate-[spin_3.6s_linear_infinite_reverse]'
        }`}
        fill="none"
        aria-hidden="true"
      >
        <polygon
          points="40,8 68,24 68,56 40,72 12,56 12,24"
          stroke="#B7FF00"
          strokeWidth="2.4"
          strokeDasharray="48 140"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute w-3.5 h-3.5 rounded-full bg-[#B7FF00] shadow-[0_0_20px_rgba(183,255,0,0.9)]" />
    </div>
  );
}

/**
 * Global NITROX Loading Overlay:
 * Pure code/SVG/Framer Motion neon-green energy loader with official NITROX branding
 * (completely free of the obsolete MP4 video loader).
 */
export function GlobalLoadingOverlay({
  visible,
  label = 'Loading NITROX Technology',
  sublabel = 'International Technology & Digital Solutions Agency',
}: GlobalLoadingOverlayProps) {
  const osReduced = Boolean(useReducedMotion());
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="nitrox-global-loading-overlay"
          data-testid="global-loading-overlay"
          role="status"
          aria-live="polite"
          aria-label={label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: osReduced ? 0.12 : 0.28, ease: [0.22, 1, 0.36, 1] },
          }}
          transition={{ duration: osReduced ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[110] flex flex-col items-center justify-center bg-[#05080B]/96 backdrop-blur-md text-white px-6 select-none overflow-hidden"
        >
          {/* Subtle NITROX technical grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(22, 75, 255, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(22, 75, 255, 0.08) 1px, transparent 1px)',
              backgroundSize: '52px 52px',
              maskImage: 'radial-gradient(ellipse 68% 60% at 50% 50%, #000 18%, transparent 82%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 68% 60% at 50% 50%, #000 18%, transparent 82%)',
            }}
          />

          {/* Soft NITROX brand radial ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-[320px] sm:w-[540px] h-[260px] sm:h-[360px] rounded-full blur-[100px]"
            style={{
              background:
                'radial-gradient(circle, rgba(22, 75, 255, 0.3) 0%, rgba(183, 255, 0, 0.1) 48%, transparent 74%)',
            }}
          />

          {/* Centered Brand + Pure Energy Loader Stage */}
          <div className="relative flex flex-col items-center text-center max-w-md w-full">
            <div className="relative flex items-center justify-center mb-4">
              <NitroxEnergyHexLoader size="lg" reducedMotion={osReduced} />
            </div>

            {/* Official NITROX Branding */}
            <div className="mb-3 flex items-center justify-center">
              {!logoFailed ? (
                <img
                  src={INTRO_LOGO_URL}
                  alt="NITROX Technology"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_0_24px_rgba(22,75,255,0.4)]"
                />
              ) : (
                <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  NITROX <span className="text-[#B7FF00]">TECHNOLOGY</span>
                </span>
              )}
            </div>

            <p className="font-display text-sm sm:text-base font-semibold text-white tracking-wide">
              {label}
            </p>
            <p className="text-xs text-[#9AA9B6] mt-1">{sublabel}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Compact centered loader for in-page sections and Admin data tables.
 */
export function InlineVideoLoader({
  label = 'Loading data...',
}: {
  label?: string;
}) {
  const osReduced = Boolean(useReducedMotion());

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-12 px-4 text-center bg-[#0B1218]/70 border border-white/10 rounded-2xl"
    >
      <div className="w-20 h-20 flex items-center justify-center mb-2">
        <NitroxEnergyHexLoader size="sm" reducedMotion={osReduced} />
      </div>
      <p className="text-xs font-mono text-[#9BA9A0]">{label}</p>
    </div>
  );
}
