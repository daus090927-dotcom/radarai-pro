/**
 * RadarAI 60 FPS Live Stream Accelerator
 * Menyuntikkan aliran transaksi @trade & @bookTicker langsung ke mesin grafik RadarAI
 */
(function () {
  if (window.__radar60FpsActive) return;
  window.__radar60FpsActive = true;

  let activeWs = null;
  let activeSymbol = null;
  let lastKlinePacket = null;
  let tradeSocket = null;
  let tickerSocket = null;
  let frameScheduled = false;
  let latestPrice = null;
  let latestIsRealTrade = false;

  function markBadgeActive() {
    const nodes = document.querySelectorAll('span, div, small');
    for (const el of nodes) {
      if (el.children.length === 0 && el.textContent.includes('Live Binance') && !el.textContent.includes('60FPS')) {
        el.textContent = el.textContent.replace('Live Binance', 'Live Binance • 60FPS');
        break;
      }
    }
  }

  function scheduleChartPush() {
    if (frameScheduled || !activeWs || activeWs.readyState !== 1 || !lastKlinePacket || latestPrice === null) {
      return;
    }
    frameScheduled = true;

    requestAnimationFrame(() => {
      frameScheduled = false;
      if (!activeWs || activeWs.readyState !== 1 || !lastKlinePacket || latestPrice === null) return;

      const k = lastKlinePacket.k;
      const prevHigh = parseFloat(k.h);
      const prevLow = parseFloat(k.l);

      if (latestIsRealTrade) {
        k.c = String(latestPrice);
        if (latestPrice > prevHigh) k.h = String(latestPrice);
        if (latestPrice < prevLow) k.l = String(latestPrice);
      } else {
        // Getaran halus antrean bid/ask di dalam batas High/Low lilin aktif
        const clamped = Math.min(prevHigh, Math.max(prevLow, latestPrice));
        k.c = String(clamped);
      }

      // Pastikan lilin selalu dianggap sedang berjalan agar tidak menggandakan batang lilin
      k.x = false;

      const outData = lastKlinePacket.wrapped
        ? JSON.stringify({ stream: lastKlinePacket.stream, data: lastKlinePacket.raw })
        : JSON.stringify(lastKlinePacket.raw);

      try {
        activeWs.dispatchEvent(new MessageEvent('message', { data: outData }));
        markBadgeActive();
      } catch (_) {}
    });
  }

  function startMillisecondFeeds(symbol) {
    const clean = symbol.toLowerCase();
    if (activeSymbol === clean && tradeSocket && tradeSocket.readyState <= 1) return;

    stopMillisecondFeeds();
    activeSymbol = clean;

    // 1. Aliran transaksi nyata per milidetik (@trade)
    tradeSocket = new WebSocket(`wss://stream.binance.com:9443/ws/${clean}@trade`);
    tradeSocket.onmessage = function (ev) {
      try {
        const d = JSON.parse(ev.data);
        const p = parseFloat(d.p);
        if (!Number.isFinite(p)) return;
        latestPrice = p;
        latestIsRealTrade = true;
        scheduleChartPush();
      } catch (_) {}
    };

    // 2. Aliran antrean beli/jual tertinggi (@bookTicker) agar garis harga bergetar mulus
    tickerSocket = new WebSocket(`wss://stream.binance.com:9443/ws/${clean}@bookTicker`);
    tickerSocket.onmessage = function (ev) {
      try {
        const d = JSON.parse(ev.data);
        const bid = parseFloat(d.b);
        const ask = parseFloat(d.a);
        if (!Number.isFinite(bid) || !Number.isFinite(ask)) return;
        latestPrice = (bid + ask) / 2;
        latestIsRealTrade = false;
        scheduleChartPush();
      } catch (_) {}
    };

    tradeSocket.onclose = function () {
      if (activeSymbol === clean) {
        setTimeout(() => {
          if (activeSymbol === clean) startMillisecondFeeds(clean);
        }, 1200);
      }
    };
  }

  function stopMillisecondFeeds() {
    activeSymbol = null;
    latestPrice = null;
    if (tradeSocket) { try { tradeSocket.close(); } catch (_) {} tradeSocket = null; }
    if (tickerSocket) { try { tickerSocket.close(); } catch (_) {} tickerSocket = null; }
  }

  // Kaitkan ke WebSocket Binance yang dibuka oleh app.js
  const NativeWS = window.WebSocket;
  window.WebSocket = function (url, protocols) {
    const ws = protocols ? new NativeWS(url, protocols) : new NativeWS(url);

    if (typeof url === 'string' && url.includes('binance')) {
      const match = url.match(/(?:\/|=)([a-z0-9]+)@kline/i);
      if (match && match[1]) {
        activeWs = ws;
        lastKlinePacket = null;
        startMillisecondFeeds(match[1]);

        ws.addEventListener('message', function (event) {
          // Abaikan event sintetis buatan kita sendiri agar tidak berputar berulang
          if (!event.isTrusted) return;
          try {
            const parsed = JSON.parse(event.data);
            if (parsed && parsed.e === 'kline' && parsed.k) {
              lastKlinePacket = { wrapped: false, raw: parsed, k: parsed.k };
            } else if (parsed && parsed.data && parsed.data.e === 'kline' && parsed.data.k) {
              lastKlinePacket = { wrapped: true, stream: parsed.stream, raw: parsed.data, k: parsed.data.k };
            }
          } catch (_) {}
        });

        ws.addEventListener('close', function () {
          if (activeWs === ws) {
            activeWs = null;
            stopMillisecondFeeds();
          }
        });
      }
    }
    return ws;
  };
  window.WebSocket.prototype = NativeWS.prototype;
})();