/* Tayarishe service worker: makes the app installable and opens offline to the cached shell.
 * It never stores learner data: API calls, sign-in and payments always use the network. */
importScripts('/sw-strategy.js');
var REVISION = '__SHELL_REVISION__';
var SHELL = 'prep-shell-' + REVISION;
var RUNTIME = 'prep-runtime-' + REVISION;
var PRECACHE = ['/', '/prepare', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png',
  '/brand/logo.png', '/study/notes.webp', '/study/tutor.webp', '/study/code.webp', '/study/cards.webp',
  '/study/quiz.webp', '/study/trophy.webp', '/study/sprout.webp'];

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    var cache = await caches.open(SHELL);
    try {
      await cache.addAll(PRECACHE);
      var shell = await cache.match('/prepare');
      var html = await shell.text();
      var assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g), function (match) { return match[1]; });
      if (!assets.some(function (url) { return url.endsWith('.js'); })) throw new Error('Study shell scripts missing');
      await cache.addAll(assets);
      for (var url of assets) {
        var response = await cache.match(url);
        var type = response && response.headers.get('Content-Type') || '';
        if (!(url.endsWith('.js') ? /javascript/i : /text\/css/i).test(type)) throw new Error('Invalid shell asset');
      }
    } catch (error) {
      await caches.delete(SHELL);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return /^prep-(shell|runtime)-/.test(k) && k !== SHELL && k !== RUNTIME; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var how = self.swStrategy(request.url, request.method, request.mode, self.location.origin);
  if (how === 'network') return;                                            // let the browser handle it untouched
  function cached(key) {
    return caches.match(key, { cacheName: SHELL }).then(function (hit) {
      return hit || caches.match(key, { cacheName: RUNTIME });
    });
  }
  if (how === 'cache-first') {
    // Installation uses URL keys. Module requests can carry an Origin header
    // that misses those entries under Vary: Origin. Only public, hashed,
    // same-origin assets are eligible for this strategy.
    var asset = request.url;
    event.respondWith(cached(asset).then(async function (hit) {
      if (hit) return hit;
      var response = await fetch(request);
      if (response.ok) {
        try {
          var cache = await caches.open(RUNTIME);
          await cache.put(asset, response.clone());
        } catch { /* A full device must still get the network response. */ }
      }
      return response;
    }));
  } else if (how === 'page') {
    event.respondWith(fetch(request).catch(function () {
      return caches.match(new URL(request.url).pathname === '/' ? '/' : '/prepare', { cacheName: SHELL });
    }));
  } else {
    event.respondWith(cached(request).then(function (hit) {
      var refresh = fetch(request).then(function (response) {
        if (response.ok) {
          var copy = response.clone();
          caches.open(RUNTIME).then(function (c) { return c.put(request, copy); }).catch(function () {});
        }
        return response;
      }).catch(function () { return hit; });
      return hit || refresh;
    }));
  }
});
