const CACHE_NAME = "radarai-v55-anti-hoax-audit";
const ASSETS = [
  "/",
  "/index.html",
  "/native.css",
  "/api-auth.js",
  "/analyzer.js",
  "/ml-predictor.js",
  "/firebase-agents.js",
  "/academy.js",
  "/chart-tools.js",
  "/app.js",
  "/notifications.js",
  "/ai-workers.js",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/favicon.jpg",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin || reqUrl.pathname.startsWith("/api/")) return;

  // HTML utama: Network-First agar struktur halaman selalu terbaru
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Gambar & ikon: Cache-First (hemat bandwidth Vercel)
  if (/\.(png|jpe?g|svg|ico|webp)$/i.test(reqUrl.pathname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // File JS/CSS/JSON lokal: Network-First dengan fallback cache (cegah kode lama nyangkut)
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});