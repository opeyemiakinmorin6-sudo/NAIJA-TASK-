/* NAIJA TASK PWA service worker.
   Optional shell files are cached independently so one missing/blocked asset
   cannot cancel the entire installation. HTML/CSS/JS stay network-first. */
const CACHE_NAME = 'naija-task-shell-v25-android-compat';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/manifest.webmanifest',
  '/assets/naija-task-logo.svg',
  '/assets/naija-task-logo-seasonal.svg',
  '/assets/naija-task-tasker.svg',
  '/assets/naija-task-tasker-seasonal.svg',
  '/assets/naija-task-share.jpg',
  '/brain-battle.html',
  '/naija-games.html',
  '/arena.html'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Use Promise.all with individually caught requests for older Android Chrome.
    // Promise.allSettled is unavailable in some older WebView/Chrome versions.
    await Promise.all(APP_SHELL.map(path => {
      return fetch(path, { cache: 'reload' }).then(response => {
        if (response && response.ok && response.type !== 'opaque') {
          return cache.put(path, response);
        }
        return Promise.resolve();
      }).catch(() => Promise.resolve());
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('naija-task-shell-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isNavigation = request.mode === 'navigate';
  const isFreshAsset = /\.(?:html?|css|js)$/i.test(url.pathname);

  if (isNavigation || isFreshAsset) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNavigation) {
          const home = await caches.match('/index.html');
          if (home) return home;
        }
        return new Response(
          isNavigation
            ? 'NAIJA TASK is temporarily unavailable offline. Please reconnect and try again.'
            : 'This file is not available offline.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
