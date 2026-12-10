// ALL DRIVE service worker: lets Chrome install the game as an app and run it offline after the first play.
const VERSION = 'alldrive-v33';
const CORE = ['./', './index.html', './manifest.webmanifest', './main.js', './cars.js', './vehicles2.js', './maps.js', './physics.js', './audio.js', './util.js', './vehicles3.js', './vehicles4.js', './vehicles5.js', './tutorial.js', './fx.js', './cockpit.js', './rocket.js', './spacemaps.js', './walker.js', './net.js', './engine-worklet.js', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Game files: network first (so updates show up right away), cache when offline.
// Libraries and fonts from CDNs: cache first (they never change for a fixed version).
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const cdn = url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('gstatic.com') || url.hostname === 'fonts.googleapis.com';
  if (cdn) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; })));
    return;
  }
  if (url.origin !== self.location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))));
});
