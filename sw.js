const CACHE_NAME = "radarai-v1";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./native.css",
  "./analyzer.js",
  "./firebase-agents.js",
  "./fast-ticks.js",
  "./academy.js",
  "./app.js",
  "./pro-modules.js",
  "./ui-pro.js",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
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
  const url = event.request.url;
  if (
    event.request.method !== "GET" ||
    url.includes("/api/") ||
    url.includes("binance") ||
    url.includes("firebase") ||
    url.includes("googleapis") ||
    url.includes("coingecko")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
