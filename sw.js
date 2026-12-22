/* Service Worker: macht Solitaire offline spielbar.
   Bei jeder Änderung an den Dateien VERSION erhöhen, damit Geräte die neue Fassung laden. */
const VERSION = 'solitaire-v4';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'solver.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'fonts/playfair-display-latin-700-normal.woff2',
  'fonts/playfair-display-latin-900-normal.woff2',
  'fonts/dm-sans-latin-400-normal.woff2',
  'fonts/dm-sans-latin-600-normal.woff2',
  ...['j', 'q', 'k'].flatMap(r => ['S', 'H', 'D', 'C'].map(s => `img/${r}${s}.webp`))
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Aus dem Cache antworten und im Hintergrund aktualisieren (stale-while-revalidate). */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async cache => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req)
        .then(res => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => hit || (req.mode === 'navigate' ? cache.match('index.html') : Response.error()));
      return hit || net;
    })
  );
});
