const CACHE_NAME = 'borderline-shell-v5';
const FLAG_MANIFEST_URL = '/flags/manifest.json';
const SHAPES_URL = '/data/country-shapes.json';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/app-icon.svg',
  '/icons/app-icon-dark.svg',
  '/icons/app-icon-maskable.svg',
  '/icons/app-icon-monochrome.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/icon-monochrome-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
  '/icons/favicon-16.png',
  SHAPES_URL,
  FLAG_MANIFEST_URL,
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const shellResponse = await fetch('/', { cache: 'reload' });
    if (!shellResponse.ok) throw new Error('Unable to precache the app shell');
    await cache.put('/', shellResponse.clone());
    await cache.put('/index.html', shellResponse.clone());

    const html = await shellResponse.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)]
      .map((match) => new URL(match[1], self.location.origin).pathname);
    await cache.addAll(APP_SHELL.filter((url) => url !== '/' && url !== '/index.html'));
    if (assets.length) await cache.addAll(assets);

    const flagResponse = await cache.match(FLAG_MANIFEST_URL);
    if (flagResponse) {
      const flagUrls = await flagResponse.json();
      await cache.addAll(flagUrls);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('borderline-') && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        await cache.put('/index.html', response.clone());
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('/')) || (await cache.match('/index.html'));
      }
    })());
    return;
  }

  const isLocalAsset = url.pathname.startsWith('/flags/')
    || url.pathname.startsWith('/data/')
    || url.pathname.startsWith('/icons/')
    || url.pathname === '/favicon.svg'
    || url.pathname === '/manifest.webmanifest'
    || /\.(?:js|css|svg|png|webp|json)$/.test(url.pathname);
  if (!isLocalAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const fallback = await cache.match(request, { ignoreSearch: true });
      if (fallback) return fallback;
      throw error;
    }
  })());
});
