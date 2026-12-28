/* Manga Office — offline shell. Keeps the app's own files on the phone so it opens
   without internet. Records live in the page's own storage (IndexedDB), not here.
   Change VERSION whenever app.js or style.css changes, so phones take the new files. */
const VERSION = 'manga-office-v2';
const SHELL = ['./', 'index.html', 'style.css?v=2', 'config.js?v=2', 'app.js?v=2', 'demo.js?v=2', 'manifest.webmanifest',
  'img/manga-logo.png', 'img/ais-logo.png', 'img/icon-192.png', 'img/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // the sheet's link is never cached
  // network first (fresh files when online), the saved copy when offline
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match('index.html'))));
});
