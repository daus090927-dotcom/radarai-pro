/**
 * RadarAI 60 FPS + Extended History (1000 Candles) + Mobile Layout Fix
 */
(function () {
  if (window.__radarProFixLoaded) return;
  window.__radarProFixLoaded = true;

  let activeWs = null;
  let activeSymbol = null;
  let lastKlinePacket = null;
  let tradeSocket = null;
  let tickerSocket = null;
  let frameScheduled = false;
  let latestPrice = null;
  let latestIsRealTrade = false;
  let autoZoomDoneForSymbol = null;

  // 1. Perpanjang riwayat lilin dari ~100 menjadi 1.000 lilin agar panjang saat digeser ke belakang
  const origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.includes('klines')) {
        const upgradedUrl = url.includes('limit=')
          ? url.replace(/limit=\d+/, 'limit=1000')
          : url + (url.includes('?') ? '&limit=1000' : '?limit=1000');

        if (typeof input === 'string') {
          input = upgradedUrl;
        } else if (input instanceof Request) {
          input = new Request(upgradedUrl, input);
        }
      }
    } catch (_) {}
    return origFetch(input, init);
  };

  // 2. Perbaiki tampilan HP yang bertabrakan (OHLC vs Timer & Tombol Ke Live)
  function injectMobileFixStyles() {
    if (document.getElementById('radar-mobile-fix-css')) return;
    const style = document.createElement('style');
    style.id = 'radar-mobile-fix-css';
    style.textContent = `
      @media (max-width: 768px) {
        canvas {
          touch-action: pan-x pan-y !important;
        }
        /* Rapikan badge OHLC dan tombol kanan atas grafik di layar HP */
        [class*="ohlc" i], [id*="ohlc" i] {
          font-size: 9.5px !important;
          padding: 3px 6px !important;
          max-width: 56% !important;
          white-space: nowrap !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
        }
        #radar-mt5-zoom-btn {
          top: auto !important;
          bottom: 34px !important;
          left: 8px !important;
          right: auto !important;
          font-size: 10px !important;
          padding: 3px 7px !important;
        }
      }
    `;
    document.head.appendChild(style);
  }
  injectMobileFixStyles();

  // 3. Cari kanvas grafik lilin utama
  function getMainChartCanvas() {
    const canvases = Array.from(document.querySelectorAll('canvas'));
    let best = null;
    let maxArea = 0;
    for (const c of canvases) {
      const r = c.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width > 240 && r.height > 140 && area > maxArea) {
        maxArea = area;
        best = c;
      }
    }
    return best;
  }

  // 4. Zoom rapat ala MT5 (lebih dalam di HP agar label Engulfing tidak menumpuk)
  function triggerMt5Zoom(steps) {
    const canvas = getMainChartCanvas();
    if (!canvas) return;
    const isMobile = window.innerWidth <= 768;
    const totalSteps = steps || (isMobile ? 14 : 8);
    const rect = canvas.getBoundingClientRect();
    const clientX = rect.left + rect.width * 0.88;
    const clientY = rect.top + rect.height * 0.5;

    let count = 0;
    const zoomInterval = setInterval(() => {
      if (count >= totalSteps) {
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

  function ensureZoomButton() {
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
      Object.assign(btn.style, {
        position: 'absolute',
        top: '10px',
        right: '175px',
        zIndex: '25',
        background: 'rgba(15, 23, 42, 0.88)',
        color: '#38bdf8',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        borderRadius: '6px',
        padding: '4px 9px',
        fontSize: '11px',
        fontWeight: '600',
        cursor: 'pointer'
      });
      btn.addEventListener('click', () => triggerMt5Zoom(8));
      parent.appendChild(btn);
    }
  }

  function markBadgeActive() {
    const nodes = document.querySelectorAll('span, div, small');
    for (const el of nodes) {
      if (el.children.length === 0 && el.textContent.includes('Live Binance') && !el.textContent.includes('60FPS')) {
        el.textContent = el.textContent.replace('Live Binance', 'Live Binance • 60FPS');
        break;
      }
    }
  }

  // 5. Aliran 60 FPS (@trade + @bookTicker) ke mesin grafik RadarAI
  function scheduleChartPush() {
    ensureZoomButton();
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
      setTimeout(() => triggerMt5Zoom(), 850);
    }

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
