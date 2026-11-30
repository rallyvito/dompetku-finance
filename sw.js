// Nama cache aplikasi DompetKu. Ubah versi (misal v2) jika Anda mengupdate aset statis.
const CACHE_NAME = 'dompetku-pwa-v1';

// Daftar aset relatif agar tetap aman baik di root domain maupun sub-folder GitHub Pages
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json'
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
  // Aktifkan service worker baru lebih cepat tanpa menunggu tab lama ditutup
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

// Tahap Fetch: strategi cache-first untuk aset lokal & fallback ke index.html untuk navigasi halaman
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Abaikan request selain GET
  if (request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(request.url);

  // Tangani request yang berasal dari origin yang sama (index.html, manifest.json, ikon, dll.)
  if (requestUrl.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const cachedResponse = await caches.match(request);
          if (cachedResponse) {
            return cachedResponse;
          }

          const networkResponse = await fetch(request);

          // Simpan salinan response valid ke cache
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, networkResponse.clone());
          }

          return networkResponse;
        } catch (err) {
          // Jika navigasi halaman gagal karena offline, kembalikan index.html dari cache
          if (request.mode === 'navigate') {
            const fallbackPage = await caches.match('./index.html') || await caches.match('./');
            if (fallbackPage) {
              return fallbackPage;
            }
          }
          throw err;
        }
      })()
    );
    return;
  }

  // Untuk aset pihak ketiga (seperti Tailwind CSS, Google Fonts, atau Font Awesome):
  // Coba ambil dari jaringan, lalu simpan/fallback ke cache jika tersedia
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