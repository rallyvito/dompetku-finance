// Nama cache aplikasi DompetKu. Naikkan versi (misal v3) setiap kali rilis update.
const CACHE_NAME = 'dompetku-pwa-v2';

// Daftar aset inti agar tetap aman di root domain maupun sub-folder GitHub Pages
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// Tahap Install: simpan aset inti ke dalam cache browser
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(CORE_ASSETS);
      } catch (err) {
        console.warn('[DompetKu SW] Gagal pre-cache sebagian aset:', err);
      }
    })()
  );
  // Aktifkan service worker baru lebih cepat
  self.skipWaiting();
});

// Tahap Activate: bersihkan cache versi lama yang sudah tidak dipakai
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheKeys = await caches.keys();
        await Promise.all(
          cacheKeys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        );
      } catch (err) {
        console.warn('[DompetKu SW] Gagal membersihkan cache lama:', err);
      }
    })()
  );
  self.clients.claim();
});

// Tahap Fetch
self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(request.url);

  if (requestUrl.origin === self.location.origin) {
    const isHtmlPage =
      request.mode === 'navigate' ||
      requestUrl.pathname.endsWith('/') ||
      requestUrl.pathname.endsWith('/index.html');

    // Network-first untuk halaman/index.html agar update langsung muncul saat online
    if (isHtmlPage) {
      event.respondWith(
        (async () => {
          try {
            const networkResponse = await fetch(request, { cache: 'no-store' });
            if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
              const cache = await caches.open(CACHE_NAME);
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          } catch (err) {
            const cachedPage =
              (await caches.match(request)) ||
              (await caches.match('./index.html')) ||
              (await caches.match('./'));
            if (cachedPage) {
              return cachedPage;
            }
            throw err;
          }
        })()
      );
      return;
    }

    // Cache-first untuk aset statis lokal (ikon, manifest, dll.)
    event.respondWith(
      (async () => {
        try {
          const cachedResponse = await caches.match(request);
          if (cachedResponse) {
            return cachedResponse;
          }

          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, networkResponse.clone());
          }

          return networkResponse;
        } catch (err) {
          throw err;
        }
      })()
    );
    return;
  }

  // Untuk aset pihak ketiga: utamakan jaringan, fallback ke cache jika offline
  event.respondWith(
    (async () => {
      try {
        const networkResponse = await fetch(request);
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          try {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, networkResponse.clone());
          } catch (_) {
            // Abaikan jika quota cache penuh
          }
        }
        return networkResponse;
      } catch (err) {
        const cachedExternal = await caches.match(request);
        if (cachedExternal) {
          return cachedExternal;
        }
        throw err;
      }
    })()
  );
});
