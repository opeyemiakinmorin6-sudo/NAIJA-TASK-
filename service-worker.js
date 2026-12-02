/* NAIJA TASK PWA service worker.
   Cache failures must never prevent a successful network response from opening.
   Keep the worker compatible with older Android Chrome versions. */
const CACHE_NAME = 'naija-task-shell-v28-new-profile-ready';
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

function cacheResponse(cache, request, response) {
  if (!response || !response.ok || response.type === 'opaque' || response.status === 206) {
    return Promise.resolve();
  }
  return cache.put(request, response.clone()).catch(function () {
    // Storage quota, private browsing, or an unsupported cache response
    // must not turn a valid network response into a failed page load.
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(APP_SHELL.map(function (path) {
        return fetch(path, { cache: 'reload' }).then(function (response) {
          return cacheResponse(cache, path, response);
        }).catch(function () {
          // One missing asset must not cancel installation of the worker.
        });
      }));
    }).catch(function () {
      // The app remains usable online even if shell caching is unavailable.
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf('naija-task-shell-') === 0 && key !== CACHE_NAME) {
          return caches.delete(key).catch(function () {});
        }
        return Promise.resolve();
      }));
    }).catch(function () {
      // Do not block activation when cache storage is unavailable.
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (!request || request.method !== 'GET') return;

  var url;
  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  var isNavigation = request.mode === 'navigate';
  var isFreshAsset = /\.(?:html?|css|js)$/i.test(url.pathname);

  if (isNavigation || isFreshAsset) {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).then(function (response) {
        // Return the network response immediately; caching is best-effort only.
        caches.open(CACHE_NAME).then(function (cache) {
          return cacheResponse(cache, request, response);
        }).catch(function () {});
        return response;
      }).catch(function () {
        return caches.match(request).then(function (cached) {
          if (cached) return cached;
          if (isNavigation) {
            return caches.match('/index.html').then(function (home) {
              if (home) return home;
              return new Response(
                'NAIJA TASK is temporarily unavailable offline. Please reconnect and try again.',
                { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
              );
            });
          }
          return new Response('This file is not available offline.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        }).catch(function () {
          return new Response(
            'NAIJA TASK is temporarily unavailable. Please reconnect and try again.',
            { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
          );
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        caches.open(CACHE_NAME).then(function (cache) {
          return cacheResponse(cache, request, response);
        }).catch(function () {});
        return response;
      });
    }).catch(function () {
      return fetch(request);
    })
  );
});
