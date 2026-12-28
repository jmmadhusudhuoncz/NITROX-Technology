import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { getAppBasePath, withBasePath } from './utils/basePath';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    (
      window as unknown as { __nitroxDeferredInstallPrompt?: Event }
    ).__nitroxDeferredInstallPrompt = e;
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      const swScope = getAppBasePath();
      const swUrl = withBasePath('/sw.js', swScope);
      navigator.serviceWorker
        .register(swUrl, { scope: swScope })
        .then((registration) => {
          if (registration.waiting) {
            window.dispatchEvent(
              new CustomEvent('nitrox:sw-waiting', { detail: registration.waiting })
            );
          }
          registration.addEventListener('updatefound', () => {
            const nextWorker = registration.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener('statechange', () => {
              if (
                nextWorker.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                window.dispatchEvent(
                  new CustomEvent('nitrox:sw-waiting', { detail: nextWorker })
                );
              }
            });
          });
        })
        .catch(() => {
          // Non-fatal in private browsing or restricted WebViews
        });
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary title="NITROX Platform Recovery">
    <App />
  </ErrorBoundary>
);
