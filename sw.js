/* TIMPEX Cardio service worker: application files only. Patient data never passes through here.
   A new version waits until the user taps Update, so the app never changes mid-assessment. */
const BUILD = {"id":"1653305c8cba","assets":["./","./index.html","./app.js","./app.css","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/apple-touch-icon.png"]};
const PREFIX = 'timpex-cardio-';
const CACHE = PREFIX + BUILD.id;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BUILD.assets.map((u) => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    if (r.mode === 'navigate') return (await c.match('./index.html', { ignoreVary: true })) || fetch(r);
    return (await c.match(r, { ignoreSearch: true, ignoreVary: true })) || fetch(r);
  }));
});
