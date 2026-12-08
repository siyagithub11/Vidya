// Vidya service worker: lets a teacher open attendance with no internet.
// - /_next/static/* (built JS/CSS, names change every build): cache first.
// - Page loads: always the network. If the network fails, show the saved "/attendance/offline" page,
//   which takes attendance from the class list kept on the phone and sends it later.
// - /api/* is never cached.
const STATIC = 'vidya-static-v1';
const PAGES = 'vidya-pages';
const OFFLINE_URL = '/attendance/offline';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vidya-static-') && k !== STATIC) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** Save the offline page and the JS/CSS it needs. Called by the app while online (message "save-offline"). */
async function saveOfflinePage() {
  const res = await fetch(OFFLINE_URL, { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);
  const st = await caches.open(STATIC);
  await Promise.all(assets.map(async (a) => { if (!(await st.match(a))) { const r = await fetch(a); if (r.ok) await st.put(a, r); } }));
  await (await caches.open(PAGES)).put(OFFLINE_URL, res);
}

self.addEventListener('message', (e) => {
  if (e.data === 'save-offline') e.waitUntil(saveOfflinePage().catch(() => null));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

  if (url.pathname.startsWith('/_next/static/')) {
    e.respondWith((async () => {
      const st = await caches.open(STATIC);
      const hit = await st.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) st.put(req, res.clone());
      return res;
    })());
    return;
  }

  // Staff pages only (not the parent app or the login page).
  if (req.mode === 'navigate' && !url.pathname.startsWith('/parent') && url.pathname !== '/login') {
    e.respondWith((async () => {
      try {
        return await fetch(req);
      } catch {
        const page = await (await caches.open(PAGES)).match(OFFLINE_URL);
        return page ?? new Response('<h1>No internet</h1><p>Open Vidya once with internet first.</p>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
  }
});
