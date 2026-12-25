/* Newest version when online, saved copy when offline. */
const CACHE = 'after-march-9';
const FILES = ['./', 'index.html', 'styles.css?v=9', 'plan.js?v=9', 'tips.js?v=9', 'cards.js?v=9', 'planner.js?v=9', 'study.js?v=9', 'ai.js?v=9', 'speaker.js?v=9', 'edit.js?v=9', 'voice.js?v=9', 'app.js?v=9', 'manifest.webmanifest', 'fonts/schibsted-grotesk.woff2', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('after-march-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  /* The big voice files never change, so the saved copy comes first and is not copied again. */
  if (e.request.url.startsWith(self.registration.scope + 'voice/')) { e.respondWith(caches.open('am-voice-1').then(c => c.match(e.request.url)).then(r => r && e.request.cache !== 'reload' ? r : fetch(e.request))); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await caches.match('index.html')) || Response.error()));
});
