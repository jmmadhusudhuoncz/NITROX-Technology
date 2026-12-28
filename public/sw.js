/* NITROX Technology Service Worker (Safe Public Shell + Static Assets Only) */
const SHELL_CACHE = 'nitrox-shell-v2';
const ASSETS_CACHE = 'nitrox-assets-v2';
const MEDIA_CACHE = 'nitrox-media-v2';
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSETS_CACHE, MEDIA_CACHE]);

const SW_BASE = (() => {
  try {
    const p = (self.location && self.location.pathname) || '/sw.js';
    const stripped = p.replace(/sw\.js$/i, '');
    return stripped.endsWith('/') ? stripped : `${stripped}/`;
  } catch {
    return '/';
  }
})();

const withSwBase = (rel) => `${SW_BASE}${String(rel || '').replace(/^\/+/, '')}`;

const PRECACHE_URLS = [
  SW_BASE,
  withSwBase('offline.html'),
  withSwBase('manifest.webmanifest'),
  withSwBase('favicon.png'),
  withSwBase('pwa-192x192.png'),
  withSwBase('pwa-512x512.png'),
  withSwBase('apple-touch-icon.png'),
  withSwBase('assets/nitrox-logo-official.png'),
];

const BYPASS_PATH_PREFIXES = [
  '/admin',
  '/studio',
  '/api',
  '/auth',
  '/functions/v1',
  '/rest/v1',
  '/src/',
  '/@',
  '/node_modules/',
];

const BYPASS_FRAGMENTS = [
  'private-attachments',
  'enquiry-attachments',
  'private-documents',
  '/storage/v1/object/sign/',
  '/storage/v1/object/authenticated/',
];

function stripSwBase(pathname) {
  if (SW_BASE === '/') return pathname;
  const noTrail = SW_BASE.slice(0, -1);
  if (pathname === noTrail || pathname === SW_BASE) return '/';
  if (pathname.startsWith(SW_BASE)) return pathname.slice(noTrail.length);
  return pathname;
}

function shouldBypass(request) {
  if (!request || request.method !== 'GET') return true;
  if (request.headers.has('range')) return true;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  const lowerHref = url.href.toLowerCase();
  const lowerPath = stripSwBase(url.pathname).toLowerCase();

  for (const prefix of BYPASS_PATH_PREFIXES) {
    if (lowerPath === prefix || lowerPath.startsWith(prefix + '/') || (prefix.endsWith('/') && lowerPath.startsWith(prefix))) {
      return true;
    }
  }

  for (const frag of BYPASS_FRAGMENTS) {
    if (lowerHref.includes(frag)) return true;
  }

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !ACTIVE_CACHES.has(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypass(request)) return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const appRelativePath = stripSwBase(url.pathname);

  // 1. Navigation requests (HTML routes): Network-first so fresh deploy hashes always load,
  //    falling back to cached SPA shell or offline fallback when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && isSameOrigin) {
            const ct = (response.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('text/html')) {
              const clone = response.clone();
              caches.open(SHELL_CACHE).then((cache) => {
                cache.put(SW_BASE, clone).catch(() => undefined);
              });
            }
          }
          return response;
        })
        .catch(async () => {
          const shellMatch = await caches.match(SW_BASE);
          if (shellMatch) return shellMatch;
          const offlineFallback = await caches.match(withSwBase('offline.html'));
          if (offlineFallback) return offlineFallback;
          return new Response('Offline — NITROX Technology', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // 2. Hashed build bundles & immutable static assets (/assets/*.js, *.css):
  //    Cache-first ONLY if valid non-HTML response, keeping dynamic routes working offline once visited.
  if (isSameOrigin && appRelativePath.startsWith('/assets/')) {
    event.respondWith(
      caches.open(ASSETS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;

        const networkRes = await fetch(request);
        const ct = (networkRes.headers.get('content-type') || '').toLowerCase();
        // Never poison asset cache with an SPA HTML fallback page
        if (networkRes.ok && !ct.includes('text/html')) {
          cache.put(request, networkRes.clone()).catch(() => undefined);
        }
        return networkRes;
      })
    );
    return;
  }

  // 3. Public same-origin icons, manifest & Google Fonts stylesheets/fonts: Stale-while-revalidate
  const isPublicFontOrIcon =
    isSameOrigin ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com';

  if (
    isPublicFontOrIcon &&
    (request.destination === 'image' ||
      request.destination === 'font' ||
      request.destination === 'style' ||
      url.pathname.endsWith('.webmanifest'))
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) {
              cache.put(request, res.clone()).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetchPromise;
      })
    );
  }
});
