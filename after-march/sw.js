/* Newest version when online, saved copy when offline. */
const CACHE = 'after-march-6';
const FILES = ['./', 'index.html', 'styles.css?v=6', 'plan.js?v=6', 'tips.js?v=6', 'cards.js?v=6', 'planner.js?v=6', 'study.js?v=6', 'voice.js?v=6', 'app.js?v=6', 'manifest.webmanifest', 'fonts/schibsted-grotesk.woff2', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('after-march-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await caches.match('index.html')) || Response.error()));
});
