const CACHE_NAME = "radarai-v24-notifications";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Selalu ambil data API langsung dari internet (jangan pernah pakai cache offline)
  if (req.url.includes("/api/") || req.url.includes("binance") || req.url.includes("yahoo")) {
    event.respondWith(fetch(req));
    return;
  }

  // Network-first untuk HTML, CSS, dan JS agar update terbaru langsung aktif
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req))
  );
});