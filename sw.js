// Offline support for the whole site (registered from the 2D CAD page).
// Pages and files of this site: network first, so updates show up as soon as there is a connection;
// when a copy is kept in the cache, the network gets only a short time (FAST_MS) so a tap opens the app quickly
// on a slow line; the network answer still updates the cache in the background for the next time.
// Web fonts (kept on this site under fonts/): cache first (they never change).
const CACHE = 'site-v21';
const PRECACHE = [
  './', './index.html', './icon.png?v=20',
  './cad/', './cad/icon.png?v=20',
  './fonts/fonts.css', './shiori/', './shiori/Sortable.min.js', './est/', './fin/', './loan/', './net/', './travel/'
];
const FAST_MS = 900;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c =>
    // fetched with a new mark (?_=time) so a Wi-Fi network's old copy is not taken; kept under the plain address
    Promise.all(PRECACHE.map(u => fetch(new URL(u, self.location).href + (u.includes('?') ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store' })
      .then(res => res.ok ? c.put(u, res) : null).catch(() => {})))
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
    // ask the server every time (no-cache): iPhone could otherwise keep answering with its own older copy.
    // The fetch and the cache update start here, inside the event handler itself, so waitUntil is called in time
    // (Safari does not take a waitUntil that comes later, and the cache then never got the new version).
    // Pages: a new mark (?_=time) on every request. Some Wi-Fi networks keep their own copy of a page and handed back
    // an old version even when asked for a fresh one; with a URL never seen before they have to fetch it from GitHub.
    const bust = u => { const x = new URL(u); x.searchParams.set('_', Date.now()); return x.href; };
    const net = (req.mode === 'navigate'
      ? fetch(bust(req.url), { cache: 'no-store', credentials: 'same-origin' })
      : fetch(req, { cache: 'no-cache' }));
    const saved = net.then(res => res && res.ok
      ? caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? req.url.split('?')[0] : req, res.clone())) : null);
    e.waitUntil(saved.catch(() => {}));
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (!hit) return net; // nothing kept yet: wait for the network (or fail as usual)
      // a copy is kept: the network gets FAST_MS; after that (or on failure) the kept copy is used
      const timer = new Promise(r => setTimeout(() => r('timeout'), FAST_MS));
      const first = await Promise.race([net.then(r => r.clone()).catch(() => 'error'), timer]);
      return first !== 'timeout' && first !== 'error' && first.ok ? first : hit;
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
