/**
 * RadarAI 60 FPS + MT5 M1 Zoom & Countdown Engine
 * 100% Real Binance Market Data (@trade + @bookTicker)
 */
(function () {
  if (window.__radarMt5EngineLoaded) return;
  window.__radarMt5EngineLoaded = true;

  let activeWs = null;
  let activeSymbol = null;
  let lastKlinePacket = null;
  let tradeSocket = null;
  let tickerSocket = null;
  let frameScheduled = false;
  let latestPrice = null;
  let latestIsRealTrade = false;
  let prevDisplayedPrice = null;
  let autoZoomDoneForSymbol = null;

  // 1. Cari kanvas grafik lilin utama (abaikan sub-grafik RSI/MACD yang lebih kecil)
  function getMainChartCanvas() {
    const canvases = Array.from(document.querySelectorAll('canvas'));
    let best = null;
    let maxArea = 0;
    for (const c of canvases) {
      const r = c.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width > 300 && r.height > 150 && area > maxArea) {
        maxArea = area;
        best = c;
      }
    }
    return best;
  }

  // 2. Zoom rapat ala MT5 M1 berpusat di sisi kanan (lilin terbaru)
  function triggerMt5Zoom(steps = 9) {
    const canvas = getMainChartCanvas();
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clientX = rect.left + rect.width * 0.88;
    const clientY = rect.top + rect.height * 0.5;

    let count = 0;
    const zoomInterval = setInterval(() => {
      if (count >= steps) {
        clearInterval(zoomInterval);
        return;
      }
      count++;
      canvas.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -120,
          deltaMode: 0,
          clientX,
          clientY,
          bubbles: true,
          cancelable: true
        })
      );
    }, 35);
  }

  // 3. Deteksi durasi timeframe aktif (1m, 5m, 15m, 1H, 4H, 1D) untuk timer detik lilin
  function getActiveTimeframeSeconds() {
    const buttons = document.querySelectorAll('button, span, div');
    for (const el of buttons) {
      if (el.children.length > 0) continue;
      const txt = el.textContent.trim();
      if (/^(1m|5m|15m|1H|4H|1D)$/.test(txt)) {
        const bg = window.getComputedStyle(el).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && !bg.includes('15, 23, 42')) {
          if (txt === '1m') return 60;
          if (txt === '5m') return 300;
          if (txt === '15m') return 900;
          if (txt === '1H') return 3600;
          if (txt === '4H') return 14400;
          if (txt === '1D') return 86400;
        }
      }
    }
    return 60;
  }

  // 4. Pasang HUD ala MetaTrader 5 (Tombol Zoom MT5 + Kotak Harga Berkedip & Timer Detik)
  function ensureMt5Hud() {
    const canvas = getMainChartCanvas();
    if (!canvas || !canvas.parentElement) return;
    const parent = canvas.parentElement;
    if (window.getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
    }

    if (!document.getElementById('radar-mt5-zoom-btn')) {
      const btn = document.createElement('button');
      btn.id = 'radar-mt5-zoom-btn';
      btn.type = 'button';
      btn.textContent = '🔍 Zoom MT5';
      btn.title = 'Perbesar skala vertikal lilin seperti MetaTrader 5 M1';
      Object.assign(btn.style, {
        position: 'absolute',
        top: '10px',
        right: '96px',
        zIndex: '25',
        background: 'rgba(15, 23, 42, 0.85)',
        color: '#38bdf8',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        borderRadius: '6px',
        padding: '3px 9px',
        fontSize: '11px',
        fontWeight: '600',
        cursor: 'pointer',
        backdropFilter: 'blur(6px)'
      });
      btn.addEventListener('click', () => triggerMt5Zoom(8));
      parent.appendChild(btn);
    }

    if (!document.getElementById('radar-mt5-ticker-hud')) {
      const hud = document.createElement('div');
      hud.id = 'radar-mt5-ticker-hud';
      Object.assign(hud.style, {
        position: 'absolute',
        right: '8px',
        bottom: '28px',
        zIndex: '24',
        pointerEvents: 'none',
        background: 'rgba(15, 23, 42, 0.9)',
        border: '1px solid rgba(148, 163, 184, 0.35)',
        borderRadius: '6px',
        padding: '4px 8px',
        fontFamily: 'monospace',
        fontSize: '11px',
        lineHeight: '1.35',
        textAlign: 'right',
        boxShadow: '0 4px 12px rgba(0,0,0,0.4)'
      });
      hud.innerHTML = `
        <div id="radar-mt5-price" style="font-weight:700;color:#e2e8f0;">--</div>
        <div id="radar-mt5-timer" style="color:#94a3b8;font-size:10px;">⏱ 00:00</div>
      `;
      parent.appendChild(hud);
    }
  }

  function updateMt5Hud(price) {
    ensureMt5Hud();
    const priceEl = document.getElementById('radar-mt5-price');
    if (priceEl && typeof price === 'number') {
      const decimals = price >= 1000 ? 2 : price >= 1 ? 4 : 6;
      priceEl.textContent = '$' + price.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
      if (prevDisplayedPrice !== null && price !== prevDisplayedPrice) {
        const isUp = price > prevDisplayedPrice;
        priceEl.style.color = isUp ? '#10b981' : '#f43f5e';
        priceEl.parentElement.style.borderColor = isUp
          ? 'rgba(16, 185, 129, 0.7)'
          : 'rgba(244, 63, 94, 0.7)';
      }
      prevDisplayedPrice = price;
    }
  }

  // Perbarui hitung mundur detik lilin setiap 250ms
  setInterval(() => {
    ensureMt5Hud();
    const timerEl = document.getElementById('radar-mt5-timer');
    if (!timerEl) return;
    const tfSec = getActiveTimeframeSeconds();
    const nowSec = Math.floor(Date.now() / 1000);
    const rem = tfSec - (nowSec % tfSec);
    const mins = String(Math.floor(rem / 60)).padStart(2, '0');
    const secs = String(rem % 60).padStart(2, '0');
    timerEl.textContent = `⏱ ${mins}:${secs}`;
  }, 250);

  function markBadgeActive() {
    const nodes = document.querySelectorAll('span, div, small');
    for (const el of nodes) {
      if (el.children.length === 0 && el.textContent.includes('Live Binance') && !el.textContent.includes('60FPS')) {
        el.textContent = el.textContent.replace('Live Binance', 'Live Binance • 60FPS');
        break;
      }
    }
  }

  // 5. Dorong setiap transaksi ke mesin grafik RadarAI pada 60 FPS
  function scheduleChartPush() {
    if (latestPrice !== null) updateMt5Hud(latestPrice);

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
        const clamped = Math.min(prevHigh, Math.max(prevLow, latestPrice));
        k.c = String(clamped);
      }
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

    if (autoZoomDoneForSymbol !== clean) {
      autoZoomDoneForSymbol = clean;
      setTimeout(() => triggerMt5Zoom(9), 700);
    }

    // Jalur transaksi nyata per milidetik (@trade)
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

    // Jalur antrean beli/jual tertinggi (@bookTicker)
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
    prevDisplayedPrice = null;
    if (tradeSocket) { try { tradeSocket.close(); } catch (_) {} tradeSocket = null; }
    if (tickerSocket) { try { tickerSocket.close(); } catch (_) {} tickerSocket = null; }
  }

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
