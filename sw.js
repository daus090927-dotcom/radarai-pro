const CACHE_NAME = "radarai-pwa-v1";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./analyzer.js",
  "./firebase-agents.js",
  "./academy.js",
  "./manifest.json"
];

// Simpan file inti aplikasi saat pertama kali dibuka
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// Bersihkan cache versi lama jika ada pembaruan
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Strategi Fetch: Network-First untuk data harga API, Cache-First untuk UI
self.addEventListener("fetch", (event) => {
  const reqUrl = event.request.url;

  if (reqUrl.includes("binance.vision") || reqUrl.includes("googleapis.com") || reqUrl.includes("gstatic.com")) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      return (
        cachedResponse ||
        fetch(event.request).then((networkResponse) => {
          return caches.open(CACHE_NAME).then((cache) => {
            if (event.request.method === "GET" && reqUrl.startsWith("http")) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          });
        })
      );
    })
  );
});