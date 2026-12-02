const CACHE_NAME = 'borderline-static-v1';
const FLAG_MANIFEST_URL = '/flags/manifest.json';
const ATLAS_URL = '/data/countries-50m.json';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const manifestResponse = await fetch(FLAG_MANIFEST_URL);
    if (!manifestResponse.ok) throw new Error('Unable to load local flag manifest');
    const flagUrls = await manifestResponse.json();
    await cache.addAll([ATLAS_URL, ...flagUrls]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('borderline-static-') && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isFlag = url.pathname.startsWith('/flags/');
  const isAtlas = url.pathname === ATLAS_URL;
  if (!isFlag && !isAtlas) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
