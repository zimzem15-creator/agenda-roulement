const CACHE_NAME = 'agenda-roulement-pwa-v1.38';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './js/constants.js',
  './js/utils.js',
  './js/storage.js',
  './js/rh-calc.js',
  './js/rh-alerts.js',
  './js/evs.js',
  './js/mileage.js',
  './js/notes.js',
  './js/grilles.js',
  './js/catalog.js',
  './js/rh-ui.js',
  './js/day-editor.js',
  './js/admin-modal.js',
  './js/calendar.js',
  './js/roulement.js',
  './js/share.js',
  './js/viabs.js',
  './js/backup.js',
  './js/anchors.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Stratégie Cache-First + mise à jour en arrière-plan (ouverture instantanée hors ligne)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        const networkUpdate = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkUpdate);
          return cached;
        }
        return networkUpdate.then((res) => res || caches.match('./index.html'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkUpdate = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkUpdate);
        return cached;
      }
      return networkUpdate.then((res) => res || caches.match('./index.html'));
    })
  );
});
