// En ligne : toujours la dernière version. Hors ligne : la copie gardée sur le téléphone.
const C = 'ce-soir-1', F = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'qr.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ce-soir-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.open(C).then(c => c.match(e.request, { ignoreSearch: true }))));
});
