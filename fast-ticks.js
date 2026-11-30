/**
 * RadarAI Live Tick Accelerator (v2)
 * Menyuntikkan harga transaksi asli (@trade) ke candle yang SEDANG berjalan.
 * Perbaikan: tidak menimpa candle yang sudah tutup, hanya memakai trade
 * di dalam jendela waktu candle aktif, 1 socket saja, jeda saat tab tersembunyi,
 * dan dibatasi ~10 pembaruan/detik agar hemat baterai.
 */
(function () {
  if (window.__radarTicksActive) return;
  window.__radarTicksActive = true;

  const MIN_INTERVAL_MS = 100;
  let activeWs = null;
  let activeSymbol = null;
  let lastPacket = null; // { wrapped, stream, raw, k }
  let tradeSocket = null;
  let latest = null; // { price, time }
  let scheduled = false;
  let lastPush = 0;
  let retry = 0;

  function markBadge() {
    const nodes = document.querySelectorAll("span, div, small");
    for (const el of nodes) {
      if (el.children.length === 0 && el.textContent.includes("Live Binance") && !el.textContent.includes("Tick")) {
        el.textContent = el.textContent.replace("Live Binance", "Live Binance • Tick");
        break;
      }
    }
  }

  function schedulePush() {
    if (scheduled) return;
    scheduled = true;
    const wait = Math.max(0, MIN_INTERVAL_MS - (performance.now() - lastPush));
    setTimeout(() => requestAnimationFrame(push), wait);
  }

  function push() {
    scheduled = false;
    if (!activeWs || activeWs.readyState !== 1 || !lastPacket || !latest) return;

    const k = lastPacket.k;
    // Hanya terapkan trade yang terjadi di dalam jendela candle aktif
    if (latest.time < k.t || latest.time > k.T) return;

    const price = latest.price;
    const out = JSON.parse(JSON.stringify(lastPacket.raw)); // salinan: tidak mengubah paket asli
    out.k.c = String(price);
    if (price > parseFloat(out.k.h)) out.k.h = String(price);
    if (price < parseFloat(out.k.l)) out.k.l = String(price);
    out.k.x = false;

    // Simpan high/low baru agar paket berikutnya konsisten
    lastPacket.raw.k.h = out.k.h;
    lastPacket.raw.k.l = out.k.l;

    const payload = lastPacket.wrapped ? { stream: lastPacket.stream, data: out } : out;
    lastPush = performance.now();
    try {
      activeWs.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(payload) }));
      markBadge();
    } catch (_) {}
  }

  function startFeed(symbol) {
    const clean = symbol.toLowerCase();
    if (activeSymbol === clean && tradeSocket && tradeSocket.readyState <= 1) return;
    stopFeed();
    activeSymbol = clean;

    tradeSocket = new WebSocket(`wss://stream.binance.com:9443/ws/${clean}@trade`);
    tradeSocket.onopen = () => (retry = 0);
    tradeSocket.onmessage = (ev) => {
      try {
        const d = JSON.parse(ev.data);
        const p = parseFloat(d.p);
        if (!Number.isFinite(p)) return;
        latest = { price: p, time: Number(d.T) };
        schedulePush();
      } catch (_) {}
    };
    tradeSocket.onclose = () => {
      if (activeSymbol !== clean || document.hidden) return;
      retry = Math.min(retry + 1, 6);
      setTimeout(() => activeSymbol === clean && startFeed(clean), 1000 * retry);
    };
  }

  function stopFeed() {
    const s = tradeSocket;
    tradeSocket = null;
    activeSymbol = null;
    latest = null;
    if (s) {
      s.onclose = null;
      try { s.close(); } catch (_) {}
    }
  }

  // Hemat baterai: matikan feed saat tab tersembunyi
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      const sym = activeSymbol;
      stopFeed();
      activeSymbol = null;
      window.__radarResumeSymbol = sym;
    } else if (window.__radarResumeSymbol && activeWs && activeWs.readyState === 1) {
      startFeed(window.__radarResumeSymbol);
      window.__radarResumeSymbol = null;
    }
  });

  const NativeWS = window.WebSocket;
  function PatchedWS(url, protocols) {
    const ws = protocols ? new NativeWS(url, protocols) : new NativeWS(url);

    if (typeof url === "string" && url.includes("binance")) {
      const match = url.match(/(?:\/|=)([a-z0-9]+)@kline/i);
      if (match && match[1]) {
        activeWs = ws;
        lastPacket = null;
        startFeed(match[1]);

        ws.addEventListener("message", (event) => {
          if (!event.isTrusted) return; // abaikan event buatan sendiri
          try {
            const parsed = JSON.parse(event.data);
            const raw = parsed && parsed.e === "kline" ? parsed : parsed && parsed.data && parsed.data.e === "kline" ? parsed.data : null;
            if (!raw || !raw.k) return;
            // Candle sudah tutup -> jangan disentuh sampai candle baru datang
            if (raw.k.x === true) {
              lastPacket = null;
              return;
            }
            lastPacket = { wrapped: raw !== parsed, stream: parsed.stream, raw, k: raw.k };
          } catch (_) {}
        });

        ws.addEventListener("close", () => {
          if (activeWs === ws) {
            activeWs = null;
            lastPacket = null;
            stopFeed();
          }
        });
      }
    }
    return ws;
  }
  PatchedWS.prototype = NativeWS.prototype;
  PatchedWS.CONNECTING = NativeWS.CONNECTING;
  PatchedWS.OPEN = NativeWS.OPEN;
  PatchedWS.CLOSING = NativeWS.CLOSING;
  PatchedWS.CLOSED = NativeWS.CLOSED;
  window.WebSocket = PatchedWS;
})();
