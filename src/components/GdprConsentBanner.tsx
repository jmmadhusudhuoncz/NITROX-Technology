import { useState, useEffect } from 'react';
import { ShieldCheck, Check, X } from 'lucide-react';
import {
  getStoredGdprConsent,
  setStoredGdprConsent,
  isBrowserPrivacySignalActive,
  recordPrivacySafePageview,
  type GdprConsentState,
} from '../utils/seoTraffic';

interface GdprConsentBannerProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

/**
 * Privacy-first GDPR consent banner for anonymous first-party site traffic monitoring.
 * Respects Do-Not-Track (DNT) / Global Privacy Control (GPC) and never records
 * analytics until the visitor explicitly clicks "Accept Analytics".
 */
export function GdprConsentBanner({ currentPath, onNavigate }: GdprConsentBannerProps) {
  const [consent, setConsent] = useState<GdprConsentState>('undecided');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const stored = getStoredGdprConsent();
    setConsent(stored);

    // If user hasn't decided yet and DNT/GPC is not blocking, show banner after short delay
    if (stored === 'undecided' && !isBrowserPrivacySignalActive()) {
      const timer = window.setTimeout(() => {
        setVisible(true);
      }, 600);
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    const handleConsentChange = (e: Event) => {
      const custom = e as CustomEvent<GdprConsentState>;
      if (custom.detail) {
        setConsent(custom.detail);
      } else {
        setConsent(getStoredGdprConsent());
      }
    };
    const handleOpenPreferences = () => {
      setVisible(true);
    };
    window.addEventListener('nitrox:gdpr-consent-changed', handleConsentChange);
    window.addEventListener('nitrox:open-privacy-preferences', handleOpenPreferences);
    return () => {
      window.removeEventListener('nitrox:gdpr-consent-changed', handleConsentChange);
      window.removeEventListener('nitrox:open-privacy-preferences', handleOpenPreferences);
    };
  }, []);

  const handleAccept = () => {
    setStoredGdprConsent('granted');
    setConsent('granted');
    setVisible(false);
    recordPrivacySafePageview({
      path: currentPath,
      pageTitle: document.title,
    });
  };

  const handleDecline = () => {
    setStoredGdprConsent('declined');
    setConsent('declined');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <aside
      role="region"
      aria-label="GDPR Privacy and Cookie Consent"
      data-testid="gdpr-consent-banner"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-40 rounded-2xl bg-[#050814]/96 md:backdrop-blur-xl border border-[#164BFF]/60 p-4 sm:p-5 text-white shadow-[0_20px_50px_rgba(5,8,20,0.85),0_0_25px_rgba(22,75,255,0.25)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
          <ShieldCheck className="w-4 h-4 text-[#B7FF00] shrink-0" />
          <span>Privacy &amp; GDPR Traffic Preferences</span>
        </div>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="Close privacy banner"
          className="text-white/60 hover:text-white p-1 rounded-lg"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="text-xs text-white/85 leading-relaxed mt-2">
        We use cookieless, privacy-first traffic monitoring to understand which agency services and
        projects are most helpful. No personal data, IP addresses, or cross-site trackers are ever
        collected.{' '}
        <button
          type="button"
          onClick={() => {
            setVisible(false);
            onNavigate('/privacy-policy');
          }}
          className="text-[#B7FF00] underline underline-offset-2 font-semibold"
        >
          Privacy Policy
        </button>
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2 mt-3.5">
        <button
          type="button"
          onClick={handleDecline}
          data-testid="gdpr-decline-btn"
          className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={handleAccept}
          data-testid="gdpr-accept-btn"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B7FF00] hover:bg-[#C6FF33] text-[#050814] text-xs font-extrabold shadow-[0_6px_18px_rgba(183,255,0,0.3)] transition-all cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Accept Analytics</span>
        </button>
      </div>
      {consent !== 'undecided' && (
        <p className="text-[10px] font-mono text-white/60 mt-2">
          Current Status: {consent === 'granted' ? 'Opted In (Anonymous)' : 'Opted Out (Essential Only)'}
        </p>
      )}
    </aside>
  );
}
