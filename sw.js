/* Bump CACHE_VERSION on every release. This only replaces cached app files
   (HTML/CSS/JS) — it never touches IndexedDB, so transaction data always survives
   an update. Users never need to clear browser/site data to get the new version. */
const CACHE_VERSION = 'v6';
const CACHE_NAME = `keuangan-app-${CACHE_VERSION}`;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/format.js',
  './js/db.js',
  './js/ui.js',
  './js/page-transaksi.js',
  './js/page-rekening.js',
  './js/page-rekap.js',
  './js/page-anggaran.js',
  './js/page-hutang.js',
  './js/page-kategori.js',
  './js/page-setting.js',
  './js/page-backup.js',
  './js/page-investasi.js',
  './js/page-lainnya.js',
  './js/app.js',
  './icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        const copy = networkRes.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return networkRes;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
