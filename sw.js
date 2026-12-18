// Offline support for the whole site (registered from the 2D CAD page).
// Pages and files of this site: network first, so updates show up as soon as there is a connection;
// when the network is down or too slow, the last copy kept in the cache is used.
// Web fonts (kept on this site under fonts/): cache first (they never change).
const CACHE = 'site-v1';
const PRECACHE = [
  './', './index.html', './icon.png',
  './cad/', './cad/icon.png?v=4',
  './timer/', './timer/icon.png?v=2',
  './fonts/fonts.css', './shiori/', './shiori/Sortable.min.js', './near/', './est/', './loan/', './press/'
];
const TIMEOUT_MS = 4000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c =>
    Promise.all(PRECACHE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // web fonts kept on this site: cache first (they never change)
  if (url.origin === self.location.origin && url.pathname.includes('/fonts/files/')) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }

  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      });
      const cached = () => cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      // the network gets TIMEOUT_MS; after that (or on failure) the cached copy is used if there is one
      const timer = new Promise(r => setTimeout(() => r('timeout'), TIMEOUT_MS));
      const first = await Promise.race([net.catch(() => 'error'), timer]);
      if (first !== 'timeout' && first !== 'error') return first;
      const hit = await cached();
      if (hit) return hit;
      return net; // nothing kept yet: keep waiting for the network (or fail as usual)
    })());
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
      return res;
    })());
  }
  // anything else (map / search services etc.) goes straight to the network
});
