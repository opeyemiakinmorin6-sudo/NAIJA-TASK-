/* NAIJA TASK PWA service worker.
   Cache failures must never prevent a successful network response from opening.
   Keep the worker compatible with older Android Chrome versions. */
const CACHE_NAME = 'naija-task-shell-v69-night-bundle-category-visible';
const APP_SHELL = [
  '/',
  '/index.html',
  '/main-dashboard.html',
  '/naijaone-services.html',
  '/naijaone-more.html',
  '/naijaone-dstv.html',
  '/naijaone-gotv.html',
  '/naijaone-startimes.html',
  '/naijaone-tv.html',
  '/naijaone-jamb.html',
  '/naijaone-waec.html',
  '/naijaone-electricity.html',
  '/naijaone-wallet.html',
  '/naijaone-referrals.html',
  '/naijaone-account.html',
  '/airtime-data.html',
  '/naijaone-airtime.html',
  '/naijaone-data.html',
  '/notifications.html',
  '/support-centre.html',
  '/module-centre.js',
  '/nt-back-navigation.js',
  '/tasker.html',
  '/poster.html',
  '/platform-login.html',
  '/platform-signup.html',
  '/app-home.html',
  '/welcome.html',
  '/manifest.json',
  '/manifest.webmanifest',
  '/assets/naija-task-logo.svg',
  '/assets/naija-task-tasker.svg',
  '/assets/naija-task-share.jpg',
  '/brain-battle.html',
  '/naija-games.html',
  '/gaming-topups.html',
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


/* Display server-delivered web push alerts even when the site is not open.
   Push delivery still requires a registered subscription and configured sender. */
self.addEventListener('push', function (event) {
  var payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = { title: 'NAIJA TASK update', body: event.data ? event.data.text() : 'You have a new update.' };
  }
  var title = payload.title || 'NAIJA TASK update';
  var options = {
    body: payload.body || payload.message || 'Open NAIJA TASK to view the latest update.',
    icon: payload.icon || '/assets/naija-task-logo.svg',
    badge: payload.badge || '/assets/naija-task-logo.svg',
    tag: payload.tag || ('naija-task-' + (payload.id || title)),
    renotify: false,
    data: { url: payload.url || '/notifications.html' }
  };
  if (payload.severity === 'critical') {
    options.requireInteraction = true;
    options.vibrate = [220, 90, 220, 90, 320];
  } else {
    options.vibrate = [120, 70, 120];
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = '/notifications.html';
  try {
    target = new URL((event.notification.data && event.notification.data.url) || target, self.location.origin).href;
  } catch (error) {}
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (windows) {
      for (var i = 0; i < windows.length; i++) {
        if (windows[i].url.indexOf(self.location.origin) === 0 && 'focus' in windows[i]) {
          windows[i].navigate(target);
          return windows[i].focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(target);
      return undefined;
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
            /* Never replace a requested member page with the public homepage.
               That makes refresh/back look like an account redirect and can hide
               the real network failure. Serve only the exact requested page. */
            var requestedPath = url.pathname;
            return caches.match(requestedPath).then(function (cachedPage) {
              if (cachedPage) return cachedPage;
              return new Response(
                '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NAIJA TASK connection unavailable</title><body style="font-family:Arial,sans-serif;padding:28px;color:#183b27"><h2>Connection temporarily unavailable</h2><p>NAIJA TASK could not reload this page. Your account has not been redirected or signed out. Check your internet connection and reload this page.</p><p><a href="' + requestedPath.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;') + '">Try this page again</a></p></body></html>',
                { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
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
