// ALL DRIVE service worker: lets Chrome install the game as an app and run it offline after the first play.
const VERSION = 'alldrive-v56';
const CORE = ['./', './index.html', './manifest.webmanifest', './main.js?v=56', './cars.js?v=56', './vehicles2.js?v=56', './maps.js?v=56', './physics.js?v=56', './audio.js?v=56', './util.js?v=56', './vehicles3.js?v=56', './vehicles4.js?v=56', './vehicles5.js?v=56', './weird.js?v=56', './tutorial.js?v=56', './fx.js?v=56', './cockpit.js?v=56', './rocket.js?v=56', './spacemaps.js?v=56', './walker.js?v=56', './weapons.js?v=56', './net.js?v=56', './engine-worklet.js?v=56', './icon-192.png', './icon-512.png'];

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
