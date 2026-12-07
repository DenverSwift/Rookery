/* Rookery PWA Service Worker — Network-First HTML + Stale-While-Revalidate Assets */
const CACHE_PREFIX = 'rookery-pwa-';
const CACHE_NAME = 'rookery-pwa-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept cross-origin APIs (Chess.com, Lichess, fonts)
  if (url.origin !== self.location.origin) return;

  // 1. Navigation requests: network-first so GitHub Pages deploys apply immediately
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./'))),
    );
    return;
  }

  // 2. Static same-origin assets (JS/CSS/WASM/JSON/SVG/PNG): stale-while-revalidate
  const isCacheableStatic = /\.(?:js|css|wasm|json|svg|png|webp|webmanifest)$/i.test(url.pathname);
  if (!isCacheableStatic) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);

        return cached || networkPromise;
      }),
    ),
  );
});
