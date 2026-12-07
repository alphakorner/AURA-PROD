/* JobHub v2 — service worker (PWA).
   Réseau d'abord pour les fichiers de l'interface (même origine), cache en secours hors ligne.
   jobs.json et les API d'offres ne sont jamais mis en cache ici. */
const VERSION = 'jobhub-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/jobs.json')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match(new URL('./', self.registration.scope).href))));
});
