/* JobHub — sw.js : service worker (PWA).
   Met en cache uniquement les fichiers de l'interface (même origine) pour un
   démarrage hors ligne. Les réponses des API d'offres ne sont JAMAIS mises en
   cache ici : une offre affichée provient toujours d'un appel réel, et sa date
   de récupération/vérification est conservée dans l'application. */
const VERSION = 'jobhub-v1';
const SHELL = ['./', 'index.html', 'styles.css', 'theme.js', 'app.js', 'api.js', 'data.js', 'ui.js', 'icons.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // API externes : réseau direct
  // Réseau d'abord (mises à jour immédiates), cache en secours hors ligne
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
