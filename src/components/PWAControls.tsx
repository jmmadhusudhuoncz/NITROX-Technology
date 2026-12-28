import { useState } from 'react';
import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import {
  useOnlineStatus,
  usePWAInstall,
  useServiceWorkerUpdate,
} from '../hooks/usePWA';

export function PWAInstallButton({
  className = '',
  label = 'Install App',
}: {
  className?: string;
  label?: string;
}) {
  const { canInstall, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (!canInstall) return null;

  const handleClick = async () => {
    const res = await promptInstall();
    if (res === 'ios_instructions') {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        data-testid="pwa-install-btn"
        className={
          className ||
          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#050814] hover:bg-[#164BFF] text-[#B7FF00] hover:text-white text-xs font-bold transition-colors cursor-pointer'
        }
      >
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install NITROX Technology on iOS"
          className="fixed inset-0 z-[110] bg-[#050814]/85 flex items-center justify-center p-4"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="max-w-sm w-full rounded-2xl bg-[#0B122B] border border-[#164BFF]/50 p-6 text-white space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#B7FF00]">
                  Install NITROX App
                </p>
                <h2 className="font-display text-lg font-bold text-white mt-0.5">
                  Add to Home Screen
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Close installation guide"
                className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2 text-xs text-white/85 leading-relaxed list-decimal list-inside">
              <li>
                Tap the <Share className="inline w-3.5 h-3.5 text-[#B7FF00] mx-0.5" />{' '}
                <strong>Share</strong> button in Safari.
              </li>
              <li>
                Scroll down and select <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> to install NITROX Technology for offline access.
              </li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}

export function PWAStatusBars() {
  const isOnline = useOnlineStatus();
  const { updateAvailable, applyUpdate } = useServiceWorkerUpdate();
  const [dismissedOffline, setDismissedOffline] = useState(false);

  return (
    <>
      {!isOnline && !dismissedOffline && (
        <div
          role="status"
          data-testid="pwa-offline-banner"
          className="fixed bottom-4 left-4 right-4 sm:right-auto z-[85] sm:max-w-md rounded-xl bg-[#050814] border border-[#B7FF00]/55 px-4 py-2.5 text-xs text-white shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="w-4 h-4 text-[#B7FF00] shrink-0" />
              <span className="leading-snug">
                You are offline. Cached pages work; order submission &amp; tracking require internet.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedOffline(true)}
              aria-label="Dismiss offline notice"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/75 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          data-testid="pwa-update-toast"
          className="fixed bottom-4 left-4 z-[90] max-w-xs rounded-xl bg-[#0B122B] border border-[#164BFF] px-4 py-3 text-white shadow-2xl flex items-center justify-between gap-3"
        >
          <span className="text-xs font-medium text-white/90">
            Update ready for NITROX app.
          </span>
          <button
            type="button"
            onClick={applyUpdate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B7FF00] text-[#050814] text-xs font-extrabold whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Reload</span>
          </button>
        </div>
      )}
    </>
  );
}
