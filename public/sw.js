/* CEDAR Moments service worker.
 *
 * Caching policy (kept deliberately small and privacy-safe):
 *  - App shell assets (/_next/static, icons): cache-first.
 *  - Meditation pages (/m/*) and the main public pages: network-first, falling back to the last copy.
 *    These pages contain public CEDAR content only; user data (favourites/history) lives in the
 *    browser's own storage and is never part of cached HTML.
 *  - NEVER cached: /api/*, /admin*, /account*, /login, /register, /auth/*, cross-origin requests
 *    (Supabase, storage) and audio (so we never claim audio is available offline).
 *  - Offline navigation that is not cached falls back to /offline.
 */
const VERSION = 'v1';
const SHELL = `cedar-shell-${VERSION}`;
const PAGES = `cedar-pages-${VERSION}`;
const MAX_PAGES = 40;
const NEVER = [/^\/api\//, /^\/admin/, /^\/account/, /^\/login/, /^\/register/, /^\/auth\//, /^\/forgot-password/, /^\/reset-password/];
const PUBLIC_PAGES = [/^\/$/, /^\/explore/, /^\/about/, /^\/for-me/, /^\/saved/, /^\/m\//, /^\/privacy/, /^\/offline/];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(['/offline', '/icons/192', '/icons/512'])).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, PAGES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch Supabase/storage/audio hosts
  if (req.headers.has('range')) return; // media range requests: leave to the network
  if (NEVER.some((re) => re.test(url.pathname))) return;

  // static, content-hashed assets
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  // page navigations
  if (req.mode === 'navigate') {
    const cacheable = PUBLIC_PAGES.some((re) => re.test(url.pathname));
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Next marks dynamic pages "no-store" for shared caches; these allow-listed routes contain public content only.
          if (cacheable && res.ok) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy)).then(() => trim(PAGES, MAX_PAGES));
          }
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match('/offline')) || Response.error()),
    );
  }
});
