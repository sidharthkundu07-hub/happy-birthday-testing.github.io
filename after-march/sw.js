/* Newest version when online, saved copy when offline. */
const CACHE = 'after-march-10';
const FILES = ['./', 'index.html', 'styles.css?v=10', 'plan.js?v=10', 'tips.js?v=10', 'cards.js?v=10', 'planner.js?v=10', 'study.js?v=10', 'stories-science.js?v=10', 'stories-sst.js?v=10', 'ai.js?v=10', 'speaker.js?v=10', 'speech.js?v=10', 'story.js?v=10', 'edit.js?v=10', 'voice.js?v=10', 'app.js?v=10', 'manifest.webmanifest', 'fonts/schibsted-grotesk.woff2', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('after-march-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  /* The big voice files never change, so the saved copy comes first and is not copied again. */
  if (e.request.url.startsWith(self.registration.scope + 'voice/')) { e.respondWith(caches.open('am-voice-1').then(c => c.match(e.request.url)).then(r => r && e.request.cache !== 'reload' ? r : fetch(e.request))); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await caches.match('index.html')) || Response.error()));
});
