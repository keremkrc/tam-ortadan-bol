const CACHE_NAME = 'tam-ortadan-bol-v3';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './geometry.js',
  './audio.js',
  './i18n.js',
  './modes.js',
  './share-card.js',
  './game.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;

      if (request.mode === 'navigate') {
        return caches.match('./index.html').then((indexRes) => {
          if (indexRes) return indexRes;
          return fetch(request);
        });
      }

      return fetch(request);
    })
  );
});
