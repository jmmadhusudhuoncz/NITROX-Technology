/* NITROX Technology Service Worker (Safe Public Shell + Static Assets Only) */
const SHELL_CACHE = 'nitrox-shell-v1';
const ASSETS_CACHE = 'nitrox-assets-v1';
const MEDIA_CACHE = 'nitrox-media-v1';
const ACTIVE_CACHES = new Set([SHELL_CACHE, ASSETS_CACHE, MEDIA_CACHE]);

const PRECACHE_URLS = [
  '/',
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/assets/nitrox-logo-official.png',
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
  const lowerPath = url.pathname.toLowerCase();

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

  // 1. Navigation requests (HTML routes): Network-first so fresh deploy hashes always load,
  //    falling back to cached '/' SPA shell or '/offline.html' when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && isSameOrigin) {
            const ct = (response.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('text/html')) {
              const clone = response.clone();
              caches.open(SHELL_CACHE).then((cache) => {
                cache.put('/', clone).catch(() => undefined);
              });
            }
          }
          return response;
        })
        .catch(async () => {
          const shellMatch = await caches.match('/');
          if (shellMatch) return shellMatch;
          const offlineFallback = await caches.match('/offline.html');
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
  if (isSameOrigin && url.pathname.startsWith('/assets/')) {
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
