import { useCallback, useEffect, useState } from 'react';
import { getAppBasePath } from '../utils/basePath';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __nitroxDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

export function isIosSafariDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() =>
      typeof window !== 'undefined' ? window.__nitroxDeferredInstallPrompt || null : null
    );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isRunningStandalone());
  const [isIosInstallable, setIsIosInstallable] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone = isRunningStandalone();
    setIsInstalled(standalone);
    setIsIosInstallable(!standalone && isIosSafariDevice());

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      window.__nitroxDeferredInstallPrompt = evt;
      setDeferredPrompt(evt);
    };

    const handleAppInstalled = () => {
      window.__nitroxDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      setIsIosInstallable(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'ios_instructions' | 'unavailable'
  > => {
    if (isInstalled) return 'unavailable';
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      window.__nitroxDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      return choice.outcome;
    }
    if (isIosInstallable) {
      return 'ios_instructions';
    }
    return 'unavailable';
  }, [deferredPrompt, isInstalled, isIosInstallable]);

  return {
    canInstall: !isInstalled && (Boolean(deferredPrompt) || isIosInstallable),
    isInstalled,
    isIosInstallable,
    promptInstall,
  };
}

export function useServiceWorkerUpdate() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let active = true;

    const handleWaiting = (reg: ServiceWorkerRegistration) => {
      if (!active) return;
      if (reg.waiting) {
        setWaitingWorker(reg.waiting);
      }
    };

    navigator.serviceWorker
      .getRegistration(getAppBasePath())
      .then((reg) => {
        if (!reg || !active) return;
        handleWaiting(reg);
        reg.addEventListener('updatefound', () => {
          const next = reg.installing;
          if (!next) return;
          next.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(next);
            }
          });
        });
      })
      .catch(() => undefined);

    const onSwUpdateEvent = (e: Event) => {
      const custom = e as CustomEvent<ServiceWorker | undefined>;
      if (custom.detail) {
        setWaitingWorker(custom.detail);
      }
    };
    window.addEventListener('nitrox:sw-waiting', onSwUpdateEvent);

    return () => {
      active = false;
      window.removeEventListener('nitrox:sw-waiting', onSwUpdateEvent);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (!waitingWorker) return;
    const handleControllerChange = () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }, [waitingWorker]);

  return {
    updateAvailable: Boolean(waitingWorker),
    applyUpdate,
  };
}
