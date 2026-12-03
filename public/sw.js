const CACHE = 'map63-v2';
const PRECACHE = ['/', '/index.html', '/manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(clients.claim());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // 파토금지(/pato)는 63맵 서비스워커가 건드리지 않는다.
  const url = new URL(e.request.url);
  if (url.origin === location.origin && (url.pathname === '/pato' || url.pathname.startsWith('/pato/'))) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
