// =========================================================================
// APP.JS — RadarAI (Beginner-Clear Verdict + Clean Voice + Multi-Chart + 1000 Candles)
// =========================================================================

const USER_NAME_KEY = "radarai_user_display_name_v2";
const PARTNER_LINKS_KEY = "radarai_partner_links_v1";
const PARTNER_CLICKS_KEY = "radarai_partner_clicks_v1";
const PARTNER_ADMIN_PIN = "090927";

const BROKER_PARTNERS = [
  {
    id: "finex",
    name: "Finex Berjangka",
    regulator: "Bappebti & JFX",
    categories: ["commodity", "forex", "index"],
    desc: "Eksekusi uang asli Emas XAU/USD, Forex & NASDAQ berizin resmi Bappebti.",
    defaultUrl: "https://finex.co.id",
    partnerUrl: "",
  },
  {
    id: "mifx",
    name: "MIFX (Monex Investindo)",
    regulator: "Bappebti & ICDX",
    categories: ["commodity", "forex", "index"],
    desc: "Trading Emas & Forex resmi diawasi Bappebti mulai 0.01 Lot.",
    defaultUrl: "https://mifx.com",
    partnerUrl: "",
  },
  {
    id: "tokocrypto",
    name: "Tokocrypto",
    regulator: "Bappebti & OJK",
    categories: ["crypto"],
    desc: "Jual-beli Bitcoin, Ethereum & Solana uang asli berizin resmi di Indonesia.",
    defaultUrl: "https://www.tokocrypto.com/trade",
    partnerUrl: "",
  },
  {
    id: "indodax",
    name: "Indodax",
    regulator: "Bappebti & OJK",
    categories: ["crypto"],
    desc: "Marketplace aset kripto lokal resmi deposit Rupiah 24 jam.",
    defaultUrl: "https://indodax.com/market",
    partnerUrl: "",
  },
  {
    id: "stockbit",
    name: "Stockbit Sekuritas",
    regulator: "OJK & BEI",
    categories: ["stock", "index"],
    desc: "Beli saham BBCA, BBRI, TLKM & IHSG secara sah diawasi OJK.",
    defaultUrl: "https://stockbit.com",
    partnerUrl: "",
  },
  {
    id: "ajaib",
    name: "Ajaib Sekuritas",
    regulator: "OJK & BEI",
    categories: ["stock"],
    desc: "Aplikasi investasi saham Indonesia praktis dan terdaftar resmi OJK.",
    defaultUrl: "https://ajaib.co.id",
    partnerUrl: "",
  },
];

let remotePartnerLinks = {};
let remotePartnerClicks = {};
let brokerTapCounter = 0;

const state = {
  userName: localStorage.getItem(USER_NAME_KEY) || "",
  symbol: "BTCUSDT",
  assetName: "BTC/USD (Bitcoin)",
  cat: "crypto",
  isStock: false,
  currency: "USD",
  timeframe: "1h",
  chartType: "candle",
  activeEngine: "fibonacci",
  lastCandles: [],
  analysis: null,
  showVolume: true,
  showZones: true,
  showStructure: true,
  showLevels: true,
  showPatterns: true,
};

const IDX_TICKERS = [
  "BBCA", "BBRI", "BMRI", "BBNI", "TLKM", "ASII", "GOTO", "UNVR",
  "ADRO", "ANTM", "BREN", "AMMN", "ICBP", "INDF", "KLBF", "PGAS", "PTBA", "MDKA",
];
const US_TICKERS = ["AAPL", "NVDA", "TSLA", "MSFT", "GOOGL", "AMZN", "META", "NFLX", "SPY", "QQQ"];

const SYMBOL_ALIASES = {
  XAUUSD: { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", isStock: true, currency: "USD" },
  "XAU/USD": { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", isStock: true, currency: "USD" },
  EMAS: { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", isStock: true, currency: "USD" },
  XAGUSD: { symbol: "SI=F", name: "XAG/USD (Perak Dunia)", cat: "commodity", isStock: true, currency: "USD" },
  USOIL: { symbol: "CL=F", name: "USOIL (Minyak WTI)", cat: "commodity", isStock: true, currency: "USD" },
  EURUSD: { symbol: "EURUSD=X", name: "EUR/USD (Euro / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  "EUR/USD": { symbol: "EURUSD=X", name: "EUR/USD (Euro / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  GBPUSD: { symbol: "GBPUSD=X", name: "GBP/USD (Pound / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  USDJPY: { symbol: "USDJPY=X", name: "USD/JPY (US Dollar / Yen)", cat: "forex", isStock: true, currency: "JPY" },
  USDIDR: { symbol: "USDIDR=X", name: "USD/IDR (Dolar / Rupiah)", cat: "forex", isStock: true, currency: "IDR" },
  IHSG: { symbol: "^JKSE", name: "IHSG (Indeks Harga Saham Gabungan)", cat: "index", isStock: true, currency: "IDR" },
  NASDAQ: { symbol: "^IXIC", name: "NASDAQ 100 / Tech Index", cat: "index", isStock: true, currency: "USD" },
  SP500: { symbol: "SPY", name: "S&P 500 Index (SPY)", cat: "index", isStock: true, currency: "USD" },
};

let chart = null;
let candleSeries = null;
let barSeries = null;
let lineSeries = null;
let areaSeries = null;
let volumeSeries = null;
let ema9Series = null;
let ema21Series = null;
let entryLine = null;
let slLine = null;
let tpLine = null;
let fiboLines = [];

let liveStreamWs = null;
let livePollTimer = null;
let historyLoading = false;
const historyExhausted = new Set();

// =========================================================================
// 1. GERBANG LOGIN & SAPAAN SUARA NATURAL ("HALO [NAMA]")
// =========================================================================
function checkAndShowLoginGate() {
  const gate = document.getElementById("userLoginGate");
  if (!gate) return;
  if (state.userName && state.userName.trim()) {
    gate.style.display = "none";
    applyUserIdentityToUI(state.userName);
  } else {
    gate.style.display = "flex";
  }
}

function applyUserIdentityToUI(name) {
  const cleanName = String(name || "Trader").trim().slice(0, 24);
  state.userName = cleanName;
  localStorage.setItem(USER_NAME_KEY, cleanName);

  const topName = document.getElementById("topGreetingUserName");
  const sideName = document.getElementById("sidebarUserName");
  const avatar = document.getElementById("sidebarAvatar");
  if (topName) topName.textContent = `Halo, ${cleanName}`;
  if (sideName) sideName.textContent = cleanName;
  if (avatar) avatar.textContent = cleanName.charAt(0).toUpperCase();
}

window.submitQuickNameLogin = function (e) {
  e.preventDefault();
  const inp = document.getElementById("gateNameInput");
  const val = String(inp?.value || "").trim();
  if (!val) return;
  applyUserIdentityToUI(val);
  const gate = document.getElementById("userLoginGate");
  if (gate) gate.style.display = "none";

  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
  loadDailyGreetingPulse(true);
};

window.loginWithGoogleFromGate = async function () {
  if (typeof loginWithGoogle === "function") {
    await loginWithGoogle();
  }
};

window.promptChangeUserName = function () {
  const gate = document.getElementById("userLoginGate");
  const inp = document.getElementById("gateNameInput");
  if (inp) inp.value = state.userName || "";
  if (gate) gate.style.display = "flex";
};

async function loadDailyGreetingPulse(speakNow = false) {
  const greetBox = document.getElementById("dailyPersonalGreetingText");
  const timeEl = document.getElementById("topGreetingTimeLabel");

  const hourWib = (new Date().getUTCHours() + 7) % 24;
  const timeGreet =
    hourWib < 11 ? "Selamat pagi" : hourWib < 15 ? "Selamat siang" : hourWib < 19 ? "Selamat sore" : "Selamat malam";
  if (timeEl) timeEl.textContent = timeGreet;

  const user = state.userName || "Trader";
  if (greetBox) {
    greetBox.innerHTML = `${timeGreet}, <strong>Halo ${user}</strong>! Sedang memeriksa harga Bitcoin, Emas, dan Saham hari ini...`;
  }

  const targets = [
    { symbol: "BTCUSDT", label: "Bitcoin", spoken: "Bitcoin" },
    { symbol: "GC=F", label: "Emas", spoken: "Emas dunia" },
    { symbol: "BBCA.JK", label: "Saham BCA", spoken: "saham Bank BCA" },
    { symbol: "EURUSD=X", label: "Euro Dolar", spoken: "Euro Dolar" },
  ];

  const results = await Promise.all(
    targets.map(async (t) => {
      const d = await fetchUniversalCandles(t.symbol, "1d").catch(() => null);
      return { ...t, price: d?.price || 0, chg: d?.changePct || 0 };
    })
  );

  const valid = results.filter((r) => r.price > 0);
  if (valid.length > 0) {
    const htmlParts = valid.map((r) => {
      const arah =
        r.chg >= 0
          ? `lagi naik <strong style="color:#34d399;">+${r.chg.toFixed(1)}%</strong>`
          : `lagi turun <strong style="color:#fb7185;">${r.chg.toFixed(1)}%</strong>`;
      return `${r.label} ${arah}`;
    });
    const spokenParts = valid.map((r) => {
      const arah =
        r.chg >= 0
          ? `sedang naik ${r.chg.toFixed(1)} persen`
          : `sedang turun ${Math.abs(r.chg).toFixed(1)} persen`;
      return `${r.spoken} ${arah}`;
    });

    if (greetBox) {
      greetBox.innerHTML = `${timeGreet}, <strong>Halo ${user}</strong>! Kabar pasar hari ini: ${htmlParts.join(", ")}.`;
    }

    if (speakNow && typeof window.speakFullVoiceBriefing === "function") {
      window.speakFullVoiceBriefing(
        `Halo ${user}. ${timeGreet}. Kabar pasar hari ini: ${spokenParts.join(", ")}.`,
        true
      );
    }
  }
}

// =========================================================================
// 2. GRAFIK MULTI-MODE (LILIN, HEIKIN ASHI, BATANG, GARIS, AREA) + 1000+ LILIN
// =========================================================================
function initChart() {
  const container = document.getElementById("tv-chart");
  if (!container || !window.LightweightCharts) return;

  chart = LightweightCharts.createChart(container, {
    width: container.clientWidth || 340,
    height: window.innerWidth < 768 ? 305 : 400,
    layout: {
      background: { type: "solid", color: "#090a0f" },
      textColor: "#94a3b8",
      fontFamily: "'JetBrains Mono', monospace",
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.04)" },
      horzLines: { color: "rgba(255, 255, 255, 0.04)" },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    handleScroll: {
      mouseWheel: true,
      pressedMouseMove: true,
      horzTouchDrag: true,
      vertTouchDrag: false,
    },
    handleScale: {
      axisPressedMouseMove: true,
      mouseWheel: true,
      pinch: true,
    },
    rightPriceScale: {
      borderColor: "rgba(234, 179, 8, 0.22)",
      autoScale: true,
      scaleMargins: { top: 0.12, bottom: 0.18 },
    },
    timeScale: {
      borderColor: "rgba(234, 179, 8, 0.22)",
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 8,
      barSpacing: window.innerWidth < 768 ? 7 : 9,
      minBarSpacing: 2.5,
    },
  });

  candleSeries = chart.addCandlestickSeries({
    upColor: "#10b981",
    downColor: "#f43f5e",
    borderUpColor: "#10b981",
    borderDownColor: "#f43f5e",
    wickUpColor: "#10b981",
    wickDownColor: "#f43f5e",
  });

  barSeries = chart.addBarSeries({
    upColor: "#10b981",
    downColor: "#f43f5e",
    visible: false,
  });

  lineSeries = chart.addLineSeries({
    color: "#facc15",
    lineWidth: 2.2,
    visible: false,
  });

  areaSeries = chart.addAreaSeries({
    topColor: "rgba(234, 179, 8, 0.35)",
    bottomColor: "rgba(234, 179, 8, 0.0)",
    lineColor: "#facc15",
    lineWidth: 2,
    visible: false,
  });

  ema9Series = chart.addLineSeries({
    color: "#38bdf8",
    lineWidth: 1.6,
    priceLineVisible: false,
    lastValueVisible: false,
  });

  ema21Series = chart.addLineSeries({
    color: "#facc15",
    lineWidth: 1.8,
    priceLineVisible: false,
    lastValueVisible: false,
  });

  volumeSeries = chart.addHistogramSeries({
    priceFormat: { type: "volume" },
    priceScaleId: "",
  });
  volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });

  attachInfiniteHistoryScroll();

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (container.clientWidth > 0 && chart) {
        chart.applyOptions({
          width: container.clientWidth,
          height: window.innerWidth < 768 ? 305 : 400,
        });
      }
    }).observe(container);
  }
}

function computeHeikinAshi(candles) {
  if (!candles || !candles.length) return [];
  const ha = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    ha.push({ time: c.time, open: haOpen, high: haHigh, low: haLow, close: haClose });
  }
  return ha;
}

window.setChartType = function (type, btn) {
  state.chartType = type;
  document.querySelectorAll("#chartTypeBar button").forEach((b) => b.classList.remove("active"));
  if (btn) btn.classList.add("active");

  if (!candleSeries || !barSeries || !lineSeries || !areaSeries) return;

  candleSeries.applyOptions({ visible: type === "candle" || type === "heikin" });
  barSeries.applyOptions({ visible: type === "bar" });
  lineSeries.applyOptions({ visible: type === "line" });
  areaSeries.applyOptions({ visible: type === "area" });

  if (state.lastCandles.length) {
    syncAllChartSeriesData(state.lastCandles);
  }
};

function syncAllChartSeriesData(candles) {
  const ohlc = candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
  const lineData = candles.map((c) => ({ time: c.time, value: c.close }));

  if (candleSeries) {
    candleSeries.setData(state.chartType === "heikin" ? computeHeikinAshi(candles) : ohlc);
  }
  if (barSeries) barSeries.setData(ohlc);
  if (lineSeries) lineSeries.setData(lineData);
  if (areaSeries) areaSeries.setData(lineData);
}

window.showRecentBars = function (customBars) {
  if (!chart || !state.lastCandles.length) return;
  const n = state.lastCandles.length;
  const visibleCount = customBars || (window.innerWidth < 768 ? 55 : 85);
  chart.timeScale().setVisibleLogicalRange({
    from: Math.max(0, n - visibleCount),
    to: n + 5,
  });
};

function attachInfiniteHistoryScroll() {
  if (!chart) return;
  chart.timeScale().subscribeVisibleLogicalRangeChange(async (range) => {
    if (!range || historyLoading || !state.lastCandles.length) return;
    if (range.from > 45 || state.lastCandles.length > 6000) return;

    const key = `${state.symbol}_${state.timeframe}`;
    if (historyExhausted.has(key)) return;

    const binancePair = state.symbol.endsWith("USDT")
      ? state.symbol
      : state.symbol === "GC=F"
      ? "PAXGUSDT"
      : null;

    if (!binancePair) {
      historyExhausted.add(key);
      return;
    }

    historyLoading = true;
    const statusBadge = document.getElementById("apiStatusBadge");
    if (statusBadge) statusBadge.textContent = "⏳ Memuat riwayat lama...";

    try {
      const oldestSec = state.lastCandles[0].time;
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${binancePair}&interval=${state.timeframe}&limit=1000&endTime=${oldestSec * 1000 - 1}`
      );
      if (!res.ok) return;
      const rows = await res.json();
      if (`${state.symbol}_${state.timeframe}` !== key) return;
      if (!Array.isArray(rows) || rows.length === 0) {
        historyExhausted.add(key);
        return;
      }
      if (rows.length < 1000) historyExhausted.add(key);

      const older = normalizeCandles(
        rows.map((r) => ({
          time: Math.floor(Number(r[0]) / 1000),
          open: parseFloat(r[1]),
          high: parseFloat(r[2]),
          low: parseFloat(r[3]),
          close: parseFloat(r[4]),
          volume: parseFloat(r[5]),
        }))
      );

      if (older.length > 0) {
        const beforeRange = chart.timeScale().getVisibleLogicalRange();
        const merged = normalizeCandles([...older, ...state.lastCandles]);
        const addedCount = merged.length - state.lastCandles.length;
        state.lastCandles = merged;

        syncAllChartSeriesData(merged);
        renderChartOverlays(merged);

        if (beforeRange && addedCount > 0) {
          chart.timeScale().setVisibleLogicalRange({
            from: beforeRange.from + addedCount,
            to: beforeRange.to + addedCount,
          });
        }
      }
    } catch {} finally {
      historyLoading = false;
      if (statusBadge) {
        statusBadge.textContent = `● Live (${state.lastCandles.length} lilin)`;
      }
    }
  });
}

// =========================================================================
// 3. STREAMING REAL-TIME (LILIN BERGERAK TIAP DETIK + STATUS JAM BURSA)
// =========================================================================
function stopAllLiveStreams() {
  if (liveStreamWs) {
    try {
      liveStreamWs.onclose = null;
      liveStreamWs.close();
    } catch {}
    liveStreamWs = null;
  }
  if (livePollTimer) {
    clearInterval(livePollTimer);
    livePollTimer = null;
  }
}

function isIdxMarketOpenWib() {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600 * 1000);
  const day = wib.getUTCDay();
  const hour = wib.getUTCHours();
  const min = wib.getUTCMinutes();
  const totalMin = hour * 60 + min;
  if (day === 0 || day === 6) return false;
  return totalMin >= 9 * 60 && totalMin <= 16 * 60 + 15;
}

function applyIncomingLiveTick(newPrice, candleTimeSec = null, openP = null, highP = null, lowP = null, volP = null) {
  if (!state.lastCandles.length || !Number.isFinite(newPrice) || newPrice <= 0) return;

  const lastIdx = state.lastCandles.length - 1;
  const cur = { ...state.lastCandles[lastIdx] };
  const oldClose = cur.close;

  if (candleTimeSec && candleTimeSec > cur.time) {
    const freshCandle = {
      time: candleTimeSec,
      open: openP || newPrice,
      high: Math.max(highP || newPrice, newPrice),
      low: Math.min(lowP || newPrice, newPrice),
      close: newPrice,
      volume: volP || 0,
    };
    state.lastCandles.push(freshCandle);
    if (candleSeries) {
      if (state.chartType === "heikin") {
        candleSeries.setData(computeHeikinAshi(state.lastCandles));
      } else {
        candleSeries.update(freshCandle);
      }
    }
    if (barSeries) barSeries.update(freshCandle);
    if (lineSeries) lineSeries.update({ time: freshCandle.time, value: freshCandle.close });
    if (areaSeries) areaSeries.update({ time: freshCandle.time, value: freshCandle.close });
  } else {
    cur.close = newPrice;
    if (openP) cur.open = openP;
    cur.high = Math.max(cur.high, highP || newPrice, newPrice);
    cur.low = Math.min(cur.low, lowP || newPrice, newPrice);
    if (volP != null) cur.volume = volP;
    state.lastCandles[lastIdx] = cur;

    if (candleSeries) {
      if (state.chartType === "heikin") {
        candleSeries.setData(computeHeikinAshi(state.lastCandles));
      } else {
        candleSeries.update({
          time: cur.time,
          open: cur.open,
          high: cur.high,
          low: cur.low,
          close: cur.close,
        });
      }
    }
    if (barSeries) barSeries.update({ time: cur.time, open: cur.open, high: cur.high, low: cur.low, close: cur.close });
    if (lineSeries) lineSeries.update({ time: cur.time, value: cur.close });
    if (areaSeries) areaSeries.update({ time: cur.time, value: cur.close });

    if (state.showVolume && volumeSeries) {
      volumeSeries.update({
        time: cur.time,
        value: cur.volume,
        color: cur.close >= cur.open ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)",
      });
    }
  }

  const priceFmt = formatAssetPrice(newPrice, state.currency);
  const priceEl = document.getElementById("livePrice");
  if (priceEl) {
    priceEl.textContent = priceFmt;
    if (newPrice > oldClose) priceEl.style.color = "#34d399";
    else if (newPrice < oldClose) priceEl.style.color = "#fb7185";
    clearTimeout(priceEl._flash);
    priceEl._flash = setTimeout(() => {
      priceEl.style.color = "#ffffff";
    }, 320);
  }

  const heroPrice = document.getElementById("heroCardPrice");
  if (heroPrice && state.symbol === (heroPrice.dataset.symbol || state.symbol)) {
    heroPrice.textContent = priceFmt;
  }
}

function startLiveFeedForActiveSymbol() {
  stopAllLiveStreams();
  const sym = state.symbol;
  const tf = state.timeframe;

  const wsPair = sym.endsWith("USDT") ? sym.toLowerCase() : sym === "GC=F" ? "paxgusdt" : null;
  if (wsPair) {
    const validTf = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"].includes(tf) ? tf : "1h";
    const wsUrl = `wss://data-stream.binance.vision/stream?streams=${wsPair}@kline_${validTf}/${wsPair}@trade`;
    try {
      liveStreamWs = new WebSocket(wsUrl);
      liveStreamWs.onmessage = (ev) => {
        try {
          const pkt = JSON.parse(ev.data);
          const stream = pkt.stream || "";
          const d = pkt.data;
          if (!d) return;

          if (stream.includes("@kline_") && d.k) {
            const k = d.k;
            applyIncomingLiveTick(
              parseFloat(k.c),
              Math.floor(k.t / 1000),
              parseFloat(k.o),
              parseFloat(k.h),
              parseFloat(k.l),
              parseFloat(k.v)
            );
          } else if (stream.endsWith("@trade") && d.p) {
            applyIncomingLiveTick(parseFloat(d.p));
          }
        } catch {}
      };
      liveStreamWs.onclose = () => {
        liveStreamWs = null;
        if (state.symbol === sym && state.timeframe === tf && !document.hidden) {
          setTimeout(() => {
            if (!liveStreamWs && state.symbol === sym) startLiveFeedForActiveSymbol();
          }, 2500);
        }
      };
    } catch {}

    livePollTimer = setInterval(async () => {
      if (document.hidden || state.symbol !== sym) return;
      if (liveStreamWs && liveStreamWs.readyState === WebSocket.OPEN) return;
      try {
        const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${wsPair.toUpperCase()}`);
        const j = await r.json();
        const p = parseFloat(j?.price);
        if (p > 0) applyIncomingLiveTick(p);
      } catch {}
    }, 2500);
    return;
  }

  livePollTimer = setInterval(async () => {
    if (document.hidden || state.symbol !== sym) return;
    try {
      const res = await fetch(`/api/stock?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(tf)}`);
      const json = await res.json();
      const liveP = Number(json?.price || json?.livePrice);
      if (liveP > 0) applyIncomingLiveTick(liveP);
    } catch {}
  }, 6000);
}

// =========================================================================
// 4. PENGAMBIL DATA HISTORIS (1.000 LILIN) & LIVE LINTAS PASAR
// =========================================================================
function normalizeCandles(list) {
  const seen = new Set();
  const out = [];
  for (const c of list || []) {
    const t = Math.floor(Number(c.time));
    const o = Number(c.open), h = Number(c.high), l = Number(c.low), cl = Number(c.close);
    if (!Number.isFinite(t) || !Number.isFinite(o) || !Number.isFinite(cl) || o <= 0 || cl <= 0) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push({
      time: t,
      open: o,
      high: Number.isFinite(h) && h > 0 ? Math.max(h, o, cl) : Math.max(o, cl),
      low: Number.isFinite(l) && l > 0 ? Math.min(l, o, cl) : Math.min(o, cl),
      close: cl,
      volume: Number(c.volume) || 0,
    });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

async function fetchUniversalCandles(symbol, tf) {
  const binanceSym = symbol.endsWith("USDT") ? symbol : symbol === "GC=F" ? "PAXGUSDT" : null;
  if (binanceSym) {
    const validTf = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"].includes(tf) ? tf : "1h";
    for (const host of ["https://data-api.binance.vision", "https://api1.binance.com"]) {
      try {
        const res = await fetch(`${host}/api/v3/klines?symbol=${binanceSym}&interval=${validTf}&limit=1000`);
        if (!res.ok) continue;
        const rows = await res.json();
        if (!Array.isArray(rows) || rows.length < 5) continue;
        const candles = normalizeCandles(
          rows.map((r) => ({
            time: Math.floor(Number(r[0]) / 1000),
            open: parseFloat(r[1]),
            high: parseFloat(r[2]),
            low: parseFloat(r[3]),
            close: parseFloat(r[4]),
            volume: parseFloat(r[5]),
          }))
        );
        const last = candles[candles.length - 1].close;
        const prev = candles[candles.length - 2].close;
        return {
          price: last,
          changePct: +(((last - prev) / prev) * 100).toFixed(2),
          source: symbol === "GC=F" ? "Live Gold XAU" : "Live Crypto",
          candles,
        };
      } catch {}
    }
  }

  try {
    const res = await fetch(`/api/stock?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(tf)}`);
    if (res.ok) {
      const json = await res.json();
      const liveP = Number(json.price || json.livePrice || json.regularMarketPrice) || 0;
      const candles = normalizeCandles(json.candles || json.data || []);
      if (json.ok && candles.length >= 4 && liveP > 0) {
        return {
          price: liveP,
          changePct: Number(json.changePercent ?? json.changePct) || 0,
          source: json.source || "Live Market",
          candles,
        };
      }
    }
  } catch {}

  if (symbol.endsWith("=X")) {
    try {
      const pair = symbol.replace("=X", "");
      const base = pair.slice(0, 3), quote = pair.slice(3, 6);
      const end = new Date(), start = new Date(Date.now() - 1095 * 86400 * 1000);
      const fmt = (d) => d.toISOString().slice(0, 10);
      const [hRes, sRes] = await Promise.allSettled([
        fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${base}&to=${quote}`),
        fetch(`https://open.er-api.com/v6/latest/${base}`),
      ]);
      const raw = [];
      let prev = null;
      if (hRes.status === "fulfilled" && hRes.value.ok) {
        const hj = await hRes.value.json();
        const rates = hj?.rates || {};
        for (const dt of Object.keys(rates).sort()) {
          const val = Number(rates[dt]?.[quote]);
          if (!Number.isFinite(val) || val <= 0) continue;
          const o = prev || val;
          raw.push({
            time: Math.floor(new Date(`${dt}T00:00:00Z`).getTime() / 1000),
            open: o, high: Math.max(o, val) * 1.0012, low: Math.min(o, val) * 0.9988, close: val, volume: 1000,
          });
          prev = val;
        }
      }
      let spot = raw.length ? raw[raw.length - 1].close : 0;
      if (sRes.status === "fulfilled" && sRes.value.ok) {
        const sj = await sRes.value.json();
        const r = Number(sj?.rates?.[quote]);
        if (Number.isFinite(r) && r > 0) {
          spot = r;
          if (raw.length) raw[raw.length - 1].close = r;
        }
      }
      const candles = normalizeCandles(raw);
      if (candles.length >= 4 && spot > 0) {
        const p2 = candles[candles.length - 2].close;
        return { price: spot, changePct: +(((spot - p2) / p2) * 100).toFixed(2), source: "Live Forex FX", candles };
      }
    } catch {}
  }

  return null;
}

async function loadMarketData() {
  stopAllLiveStreams();
  const badge = document.getElementById("apiStatusBadge");
  if (badge) badge.textContent = "● Memuat Live...";

  const data = await fetchUniversalCandles(state.symbol, state.timeframe);
  if (data && data.candles.length >= 4) {
    applyChartData(data.candles, data.source, data.price, data.changePct);
    startLiveFeedForActiveSymbol();
    return;
  }

  if (badge) {
    badge.textContent = "⚠️ Data Belum Tersedia";
    badge.className = "status-badge gold";
  }
}

function applyChartData(candles, sourceLabel, livePrice, changePct) {
  state.lastCandles = candles;
  const latest = candles[candles.length - 1];
  const displayPrice = Number(livePrice) || latest.close;
  const priceFmt = formatAssetPrice(displayPrice, state.currency);

  const isIdxSymbol = state.symbol.endsWith(".JK") || state.symbol === "^JKSE";
  const badge = document.getElementById("apiStatusBadge");
  if (badge) {
    if (isIdxSymbol && !isIdxMarketOpenWib()) {
      badge.textContent = `● Bursa Tutup • ${candles.length} lilin`;
      badge.className = "status-badge gold";
    } else {
      badge.textContent = `● ${sourceLabel} • ${candles.length} lilin`;
      badge.className = "status-badge live";
    }
  }

  const priceEl = document.getElementById("livePrice");
  if (priceEl) priceEl.textContent = priceFmt;

  const pct = Number.isFinite(changePct)
    ? changePct
    : candles.length >= 2
    ? +(((displayPrice - candles[candles.length - 2].close) / candles[candles.length - 2].close) * 100).toFixed(2)
    : 0;
  const chgText = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;

  const changeEl = document.getElementById("priceChange");
  if (changeEl) {
    changeEl.textContent = chgText;
    changeEl.className = `change-pill ${pct >= 0 ? "positive" : "negative"}`;
  }

  const heroAsset = document.getElementById("heroCardAssetName");
  const heroPrice = document.getElementById("heroCardPrice");
  const heroChg = document.getElementById("heroCardChange");
  if (heroAsset) heroAsset.textContent = state.assetName;
  if (heroPrice) {
    heroPrice.textContent = priceFmt;
    heroPrice.dataset.symbol = state.symbol;
  }
  if (heroChg) {
    heroChg.textContent = chgText;
    heroChg.style.color = pct >= 0 ? "#34d399" : "#fb7185";
  }

  syncAllChartSeriesData(candles);
  renderChartOverlays(candles);
  renderAnalysisUI();
  showRecentBars();
}

// =========================================================================
// 5. OVERLAY GRAFIK, 5 MESIN ANALISIS & BACAAN JUJUR RAMAH PEMULA
// =========================================================================
function computeEMASeries(candles, period) {
  if (!candles.length) return [];
  const k = 2 / (period + 1);
  let ema = candles[0].close;
  return candles.map((c, i) => {
    if (i > 0) ema = c.close * k + ema * (1 - k);
    return { time: c.time, value: ema };
  });
}

function detectPatterns(candles) {
  const markers = [];
  for (let i = 2; i < candles.length; i++) {
    const prev = candles[i - 1], curr = candles[i];
    const body = Math.abs(curr.close - curr.open);
    const range = curr.high - curr.low;
    if (range <= 0) continue;
    const lowerWick = Math.min(curr.open, curr.close) - curr.low;
    const upperWick = curr.high - Math.max(curr.open, curr.close);
    if (prev.close < prev.open && curr.close > curr.open && curr.close >= prev.open && curr.open <= prev.close) {
      markers.push({ time: curr.time, position: "belowBar", color: "#10b981", shape: "arrowUp", text: "Engulf" });
    } else if (lowerWick >= body * 2.1 && upperWick <= body * 0.6 && prev.close < prev.open) {
      markers.push({ time: curr.time, position: "belowBar", color: "#facc15", shape: "circle", text: "Hammer" });
    }
  }
  return markers.slice(-10);
}

function renderChartOverlays(candles) {
  if (!candleSeries) return;

  if (volumeSeries) {
    if (state.showVolume) {
      volumeSeries.setData(
        candles.map((c) => ({
          time: c.time,
          value: c.volume,
          color: c.close >= c.open ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)",
        }))
      );
    } else {
      volumeSeries.setData([]);
    }
  }

  if (ema9Series && ema21Series) {
    if (state.showStructure) {
      ema9Series.setData(computeEMASeries(candles, 9));
      ema21Series.setData(computeEMASeries(candles, 21));
    } else {
      ema9Series.setData([]);
      ema21Series.setData([]);
    }
  }

  fiboLines.forEach((pl) => { try { candleSeries.removePriceLine(pl); } catch {} });
  fiboLines = [];
  if (state.showLevels && candles.length >= 15) {
    const slice = candles.slice(-40);
    const hi = Math.max(...slice.map((c) => c.high));
    const lo = Math.min(...slice.map((c) => c.low));
    const diff = hi - lo;
    if (diff > 0) {
      fiboLines.push(candleSeries.createPriceLine({ price: hi - diff * 0.618, color: "rgba(250,204,21,0.75)", lineWidth: 1, lineStyle: 3, axisLabelVisible: true, title: "Fib 61.8%" }));
    }
  }

  candleSeries.setMarkers(state.showPatterns ? detectPatterns(candles) : []);
}

window.toggleChartOverlay = function (key, btn) {
  state[key] = !state[key];
  if (btn) btn.classList.toggle("active", state[key]);
  if (state.lastCandles.length) renderChartOverlays(state.lastCandles);
};

function drawPlanLinesOnChart(entry, sl, tp) {
  if (!candleSeries) return;
  if (entryLine) try { candleSeries.removePriceLine(entryLine); } catch {}
  if (slLine) try { candleSeries.removePriceLine(slLine); } catch {}
  if (tpLine) try { candleSeries.removePriceLine(tpLine); } catch {}

  if (!state.showZones || !entry || !sl || !tp) return;
  tpLine = candleSeries.createPriceLine({ price: tp, color: "#10b981", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "Target" });
  entryLine = candleSeries.createPriceLine({ price: entry, color: "#38bdf8", lineWidth: 1, lineStyle: 0, axisLabelVisible: true, title: "Beli" });
  slLine = candleSeries.createPriceLine({ price: sl, color: "#f43f5e", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "Batas Rugi" });
}

window.selectAnalysisEngine = function (engineId) {
  state.activeEngine = engineId;
  renderAnalysisUI();
};

// Bahasa penjelasan yang jelas dan mudah dipahami oleh pemula
function buildBeginnerClearVerdictHtml(a, userName) {
  const todayStr = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (a.action === "BUY") {
    return `
      Halo <strong>${userName}</strong>! Per ${todayStr}, kondisi <strong>${state.assetName}</strong> lagi <strong>BAGUS UNTUK MULAI BELI</strong> karena pembeli mulai ramai masuk.<br/>
      • <strong>Harga Beli Sekarang:</strong> ${a.entryFormatted}<br/>
      • <strong>Target Untung:</strong> ${a.tpFormatted} (+${a.tpPercent}%)<br/>
      • <strong>Batas Aman Rugi:</strong> ${a.slFormatted} (-${a.slPercent}%)<br/>
      <span style="font-size:11px;color:#94a3b8;">Catatan jujur: Ini analisa data pasar asli, bukan jaminan pasti untung. Tetap pakai uang dingin.</span>
    `;
  }

  if (a.action === "SELL") {
    return `
      Halo <strong>${userName}</strong>, waspada pada <strong>${state.assetName}</strong> per ${todayStr}: tekanan jual sedang kuat dan harga cenderung <strong>TURUN</strong>. Bagi pemula yang hanya beli spot, sebaiknya <strong>TAHAN DULU</strong> sampai harga berhenti turun di sekitar <strong>${a.tpFormatted}</strong>. Bagi trader futures posisi turun, batas aman rugi ada di <strong>${a.slFormatted}</strong> (-${a.slPercent}%).
    `;
  }

  const rsiVal = parseFloat(a.rsi || "50");
  const simpleReason =
    rsiVal >= 70
      ? "harganya sudah naik terlalu tinggi dalam waktu singkat sehingga rawan turun dulu kalau dipaksa beli sekarang"
      : "arah harga masih bergerak mendatar dan belum ada dorongan naik yang kuat";

  return `
    Halo <strong>${userName}</strong>, untuk <strong>${state.assetName}</strong> hari ini sebaiknya <strong>TUNGGU DULU (Jangan Beli Dulu)</strong> karena ${simpleReason}.<br/>
    • <strong>Boleh Pantau Beli Jika Naik Tembus:</strong> ${a.resistanceFormatted}<br/>
    • <strong>Batas Aman Bawah:</strong> ${a.supportFormatted}<br/>
    <span style="font-size:11px;color:#94a3b8;">Sabar menunggu momen yang aman membantu menjaga modalmu agar tidak nyangkut.</span>
  `;
}

function renderAnalysisUI() {
  if (!state.lastCandles.length || typeof runMarketAnalysis !== "function") return;
  const user = state.userName || "Trader";
  const a = runMarketAnalysis(
    state.lastCandles,
    { symbol: state.symbol, name: state.assetName, isStock: state.isStock, currency: state.currency },
    user
  );
  state.analysis = a;
  const eng = a.activeEngineObj;

  drawPlanLinesOnChart(a.entryPrice, a.slPrice, a.tpPrice);

  const tabsRow = document.getElementById("fiveEnginesTabsRow");
  if (tabsRow && a.engines?.list) {
    tabsRow.innerHTML = a.engines.list
      .map(
        (item) => `
        <button type="button" class="engine-pill ${item.id === state.activeEngine ? "active" : ""}" onclick="selectAnalysisEngine('${item.id}')">
          <strong>${item.name}</strong>
          <span>${item.passedCount}/${item.totalCount}</span>
        </button>`
      )
      .join("");
  }

  const verdictHtml = buildBeginnerClearVerdictHtml(a, user);
  const verdictBox = document.getElementById("detailedHonestVerdictText");
  if (verdictBox) verdictBox.innerHTML = verdictHtml;

  const setTxt = (id, txt, col) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = txt;
    if (col) el.style.color = col;
  };

  if (eng) {
    setTxt("planEngineTfLabel", `${eng.name.toUpperCase()} • ${state.timeframe.toUpperCase()}`);
    setTxt("planSyaratLabel", `Pantau • ${eng.passedCount} dari ${eng.totalCount}`);
    setTxt("planAtrBadge", `ATR ${a.atrFormatted}`);
    setTxt("planFeeBadge", `Biaya ${eng.feePctOfRisk}% risiko`);
    setTxt("heroCardSyaratBadge", `Pantau • ${eng.passedCount} dari ${eng.totalCount} Syarat`);
  }

  setTxt("qaEntryText", a.entryFormatted);
  setTxt("qaSupportText", a.slFormatted, "#fb7185");
  setTxt("qaTargetText", a.tpFormatted, "#34d399");
  setTxt("qaTrendText", `${a.rrRatio}`, "#facc15");
}

// =========================================================================
// 6. AI CHART VISION (UPLOAD SCREENSHOT / SCAN GRAFIK & JAWAB DENGAN JUJUR)
// =========================================================================
window.scanCurrentChartWithVisionAI = async function () {
  if (!chart || typeof chart.takeScreenshot !== "function") return;
  try {
    const dataUrl = chart.takeScreenshot().toDataURL("image/png");
    const customQ = document.getElementById("chartVisionQuestionInput")?.value?.trim() || "";
    await analyzeScreenshotWithHonestAI(
      dataUrl,
      customQ || `Jelaskan kondisi grafik ${state.assetName} (${state.timeframe.toUpperCase()}) dengan bahasa sederhana untuk pemula secara jujur.`
    );
  } catch {}
};

window.handleUploadedChartScreenshot = function (e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const dataUrl = ev.target?.result;
    if (dataUrl) {
      const customQ = document.getElementById("chartVisionQuestionInput")?.value?.trim() || "";
      await analyzeScreenshotWithHonestAI(
        dataUrl,
        customQ || "Pengguna mengunggah screenshot grafik dari aplikasi trading. Jelaskan dengan bahasa yang mudah dipahami pemula secara jujur: apakah trennya sedang naik/turun, apakah aman masuk sekarang atau rawan rugi, dan di mana batas amannya."
      );
    }
  };
  reader.readAsDataURL(file);
  e.target.value = "";
};

window.askVisionTextOnlyHonest = async function (e) {
  if (e) e.preventDefault();
  const inp = document.getElementById("chartVisionQuestionInput");
  const q = String(inp?.value || "").trim();
  if (!q) return;
  inp.value = "";
  await analyzeScreenshotWithHonestAI(null, `${q} (Jawab dengan bahasa yang sederhana dan jelas untuk pemula secara jujur)`);
};

async function analyzeScreenshotWithHonestAI(imageBase64, questionText) {
  const outBox = document.getElementById("chartVisionReplyBox");
  if (!outBox) return;

  const user = state.userName || "Trader";
  outBox.innerHTML = `<span style="color:#facc15;">🧠 Sedang membaca ${imageBase64 ? "screenshot grafik" : "pertanyaan"} dengan bahasa yang jelas untuk pemula...</span>`;

  try {
    const res = await fetch("/api/ai-analyst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: questionText,
        userName: user,
        assetName: state.assetName,
        symbol: state.symbol,
        livePrice: formatAssetPrice(state.lastCandles[state.lastCandles.length - 1]?.close, state.currency),
        analysis: state.analysis,
        imageBase64,
      }),
    });

    const data = await res.json();
    const reply = data?.reply || data?.consensus;
    if (reply) {
      outBox.innerHTML = `<strong style="color:#34d399;">👁️ Jawaban Jujur AI untuk ${user}:</strong><div style="white-space:pre-line;margin-top:4px;color:#f8fafc;">${reply}</div>`;
      if (typeof window.speakFullVoiceBriefing === "function" && window.isAutoVoiceBriefEnabled()) {
        window.speakFullVoiceBriefing(reply, true);
      }
      return;
    }
  } catch {}

  const a = state.analysis;
  const fallback = a
    ? `Halo ${user}, berdasarkan data ${state.assetName} saat ini, baru ${a.activeEngineObj?.passedCount} dari ${a.activeEngineObj?.totalCount} syarat aman yang terpenuhi. Secara jujur, ${a.action === "WAIT" ? "lebih aman menunggu dulu daripada terburu-buru masuk dan berisiko nyangkut." : "ada peluang masuk terukur dengan batas aman rugi di " + a.slFormatted + "."}`
    : `Halo ${user}, gambar sudah diterima. Pastikan selalu memasang batas rugi sebelum masuk posisi.`;
  outBox.innerHTML = `<strong style="color:#facc15;">🤖 Penjelasan untuk ${user}:</strong><div style="margin-top:4px;color:#f8fafc;">${fallback}</div>`;
}

// =========================================================================
// 7. BERITA SAHAM & PASAR SEKARANG
// =========================================================================
async function loadLiveStockNewsFeed() {
  const box = document.getElementById("stockNewsFeedList");
  if (!box) return;

  try {
    const res = await fetch("/api/market?type=news&category=general");
    const items = await res.json();
    if (Array.isArray(items) && items.length > 0) {
      box.innerHTML = items
        .slice(0, 5)
        .map(
          (n) => `
          <a href="${n.url}" target="_blank" rel="noopener noreferrer" class="econ-item" style="text-decoration:none;display:block;color:#f8fafc;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
              <span style="font-size:10.5px;color:#facc15;font-weight:800;">📰 ${n.source || "Berita Saham"}</span>
              <span style="font-size:10px;color:#34d399;font-weight:700;">Baca ↗</span>
            </div>
            <div style="font-size:12px;font-weight:600;line-height:1.45;color:#e2e8f0;">${n.headline}</div>
          </a>`
        )
        .join("");
      return;
    }
  } catch {}

  box.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;">Memuat berita saham & ekonomi terbaru...</div>`;
}

// =========================================================================
// 8. DRAWER BACAAN JUJUR & JALAN PINTAS EKSEKUSI UANG ASLI KE BROKER
// =========================================================================
window.openBacaanModal = function (tab = "bacaan") {
  const modal = document.getElementById("bacaanModal");
  if (!modal) return;
  modal.style.display = "flex";
  renderBacaanDrawerContent(tab);
};

window.renderBacaanDrawerContent = function (tab = "bacaan") {
  const body = document.getElementById("bacaanModalBody");
  const titleEl = document.getElementById("bacaanModalHeaderTitle");
  const a = state.analysis;
  if (!body || !a || !a.activeEngineObj) return;

  const eng = a.activeEngineObj;
  if (titleEl) {
    titleEl.textContent = `BACAAN • ${state.symbol.replace(".JK", "").replace("=F", "").replace("=X", "")} ${state.timeframe.toUpperCase()} • ${eng.name.toUpperCase()}`;
  }

  const tabsHtml = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px;">
      <button type="button" onclick="renderBacaanDrawerContent('bacaan')" class="${tab === "bacaan" ? "gold-cta-btn" : "dark-outline-btn"}" style="min-height:36px;font-size:12px;">
        Syarat & Rencana
      </button>
      <button type="button" onclick="renderBacaanDrawerContent('banding')" class="${tab === "banding" ? "gold-cta-btn" : "dark-outline-btn"}" style="min-height:36px;font-size:12px;">
        Banding 5 Mesin
      </button>
    </div>
  `;

  if (tab === "banding" && a.engines?.list) {
    const rowsHtml = a.engines.list
      .map(
        (m) => `
        <div onclick="selectAnalysisEngine('${m.id}'); renderBacaanDrawerContent('bacaan');"
             style="display:grid;grid-template-columns:1.1fr 1.3fr 0.7fr 0.8fr;align-items:center;gap:6px;padding:10px;border-radius:12px;background:${
               m.id === state.activeEngine ? "rgba(234,179,8,0.16)" : "#0d0f17"
             };border:1px solid ${m.id === state.activeEngine ? "#facc15" : "rgba(148,163,184,0.2)"};cursor:pointer;font-size:11.5px;">
          <strong style="color:#fff;">● ${m.name}</strong>
          <span style="color:${m.readyToEnter ? "#34d399" : "#facc15"};font-weight:800;">PANTAU ${m.passedCount}/${m.totalCount}</span>
          <span class="mono-num" style="color:#cbd5e1;">${m.readyToEnter ? m.rr : "—"}</span>
          <span class="mono-num" style="color:#94a3b8;text-align:right;">${m.distanceAtr}</span>
        </div>`
      )
      .join("");

    body.innerHTML = `
      ${tabsHtml}
      <div style="display:grid;grid-template-columns:1.1fr 1.3fr 0.7fr 0.8fr;padding:0 10px 6px;font-size:10px;color:#94a3b8;font-weight:800;">
        <span>MESIN</span><span>STATUS</span><span>RR</span><span style="text-align:right;">JARAK</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">${rowsHtml}</div>
      <button type="button" onclick="openBrokerShortcutModal()" class="gold-cta-btn">⚡ Lanjut Eksekusi Uang Asli via Broker ↗</button>
    `;
    return;
  }

  const unmetHtml = eng.failedList.length
    ? `
      <div class="syarat-unmet-box">
        <div class="syarat-unmet-title">KENAPA BELUM DISARANKAN MASUK</div>
        ${eng.failedList
          .map(
            (f) => `<div class="syarat-unmet-item">✕ <strong>${f.title}</strong><br/><span style="opacity:0.88;">${f.reason}</span></div>`
          )
          .join("")}
      </div>`
    : `<div style="padding:10px;border-radius:12px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;font-size:12px;font-weight:700;margin-bottom:10px;">✓ Semua syarat aman terpenuhi!</div>`;

  const metHtml = `
    <div class="syarat-met-list" style="margin-bottom:12px;">
      ${eng.passedList.map((lbl) => `<div><span style="color:#34d399;font-weight:800;">✓</span> ${lbl}</div>`).join("")}
    </div>
  `;

  body.innerHTML = `
    ${tabsHtml}
    <div style="padding:12px;border-radius:14px;background:#0a0b10;border:1px solid rgba(234,179,8,0.22);margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <div>
          <span style="font-size:10px;color:#94a3b8;display:block;">KESIMPULAN RENCANA</span>
          <strong style="font-size:13.5px;color:${eng.readyToEnter ? "#34d399" : "#facc15"};">${eng.statusLabel}</strong>
        </div>
        <span style="font-size:11px;color:#cbd5e1;font-weight:700;">Rasio 1:${eng.rr}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
        <div class="qa-box"><span>HARGA BELI</span><strong class="mono-num">${eng.entryFmt}</strong></div>
        <div class="qa-box"><span>BATAS RUGI</span><strong class="mono-num" style="color:#fb7185;">${eng.slFmt}</strong></div>
        <div class="qa-box"><span>TARGET UNTUNG</span><strong class="mono-num" style="color:#34d399;">${eng.tpFmt}</strong></div>
      </div>
      <div style="font-size:11.5px;color:#e2e8f0;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);">
        <strong>SARAN JUJUR:</strong> ${eng.arahanText}
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <strong style="font-size:11.5px;color:#ffffff;">SYARAT ${eng.name.toUpperCase()}</strong>
      <span style="font-size:11px;color:#94a3b8;">${eng.passedCount} dari ${eng.totalCount} lolos</span>
    </div>
    ${unmetHtml}
    ${metHtml}

    <button type="button" onclick="openBrokerShortcutModal()" class="gold-cta-btn">
      ⚡ Jalan Pintas Eksekusi Uang Asli via Broker ↗
    </button>
  `;
};

function getSavedPartnerLinks() {
  try { return JSON.parse(localStorage.getItem(PARTNER_LINKS_KEY) || "{}"); } catch { return {}; }
}
function getSavedPartnerClicks() {
  try { return JSON.parse(localStorage.getItem(PARTNER_CLICKS_KEY) || "{}"); } catch { return {}; }
}

function resolvePartnerUrl(partner) {
  const localLinks = getSavedPartnerLinks();
  const rawUrl = (remotePartnerLinks[partner.id] || localLinks[partner.id] || partner.partnerUrl || partner.defaultUrl).trim();
  const isAffiliateSet = Boolean((remotePartnerLinks[partner.id] || localLinks[partner.id] || partner.partnerUrl || "").trim());
  try {
    const u = new URL(rawUrl);
    if (!u.searchParams.has("utm_source")) {
      u.searchParams.set("utm_source", "radarai");
      u.searchParams.set("utm_medium", "ib_shortcut");
    }
    return { url: u.toString(), isAffiliateSet };
  } catch {
    return { url: rawUrl || partner.defaultUrl, isAffiliateSet };
  }
}

window.trackPartnerReferralClick = function (partnerId) {
  const clicks = getSavedPartnerClicks();
  clicks[partnerId] = (Number(clicks[partnerId]) || 0) + 1;
  localStorage.setItem(PARTNER_CLICKS_KEY, JSON.stringify(clicks));
  try {
    const dbRef = typeof fbDb !== "undefined" && fbDb ? fbDb : window.firebase?.database?.();
    if (dbRef) dbRef.ref(`partner_stats/${partnerId}`).transaction((cur) => (Number(cur) || 0) + 1);
  } catch {}
};

window.openBrokerShortcutModal = function () {
  const a = state.analysis;
  if (a) {
    const planText = `Setup ${state.assetName} (${state.timeframe.toUpperCase()}): Harga Beli ${a.entryFormatted} | Batas Rugi ${a.slFormatted} | Target Untung ${a.tpFormatted}`;
    if (navigator.clipboard) navigator.clipboard.writeText(planText).catch(() => {});
  }

  const modal = document.getElementById("brokerShortcutModal");
  const listEl = document.getElementById("brokerShortcutList");
  const setupSummary = document.getElementById("brokerShortcutSetupSummary");
  if (!modal || !listEl) return;

  if (setupSummary && a) {
    setupSummary.innerHTML = `Angka rencana <strong>${state.assetName}</strong> (Beli <strong>${a.entryFormatted}</strong> • Batas Rugi <strong>${a.slFormatted}</strong> • Target <strong>${a.tpFormatted}</strong>) otomatis disalin. Pilih broker resmi di bawah:`;
  }

  const matched = BROKER_PARTNERS.filter((b) => b.categories.includes(state.cat));
  const others = BROKER_PARTNERS.filter((b) => !b.categories.includes(state.cat));
  const ordered = [...matched, ...others];

  listEl.innerHTML = ordered
    .map((p) => {
      const { url, isAffiliateSet } = resolvePartnerUrl(p);
      const isRecommended = p.categories.includes(state.cat);
      return `
        <a href="${url}" target="_blank" rel="noopener noreferrer" onclick="trackPartnerReferralClick('${p.id}')"
           style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border-radius:14px;background:${
             isRecommended ? "rgba(234,179,8,0.12)" : "#0d0f17"
           };border:1px solid ${isRecommended ? "rgba(250,204,21,0.45)" : "rgba(148,163,184,0.2)"};text-decoration:none;color:#fff;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px;">
              <strong style="font-size:13px;">${p.name}</strong>
              <span style="font-size:9.5px;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,0.2);color:#34d399;font-weight:800;">${p.regulator}</span>
              ${isAffiliateSet ? `<span style="font-size:9.5px;padding:2px 7px;border-radius:999px;background:rgba(234,179,8,0.22);color:#facc15;font-weight:800;">Mitra Resmi</span>` : ""}
            </div>
            <span style="display:block;font-size:11px;color:#cbd5e1;">${p.desc}</span>
          </div>
          <span style="padding:7px 12px;border-radius:999px;background:linear-gradient(135deg,#eab308,#f59e0b);color:#090a0f;font-size:11px;font-weight:800;white-space:nowrap;flex-shrink:0;">
            Buka ↗
          </span>
        </a>`;
    })
    .join("");

  modal.style.display = "flex";
};

function initPartnerFirebaseSync() {
  try {
    const dbRef = typeof fbDb !== "undefined" && fbDb ? fbDb : window.firebase?.database?.();
    if (!dbRef) return;
    dbRef.ref("partner_links").on("value", (snap) => {
      const val = snap.val();
      if (val && typeof val === "object") {
        remotePartnerLinks = val;
        localStorage.setItem(PARTNER_LINKS_KEY, JSON.stringify(val));
      }
    });
    dbRef.ref("partner_stats").on("value", (snap) => {
      const val = snap.val();
      if (val && typeof val === "object") remotePartnerClicks = val;
    });
  } catch {}
}

window.openPartnerAffiliateManager = function () {
  let modal = document.getElementById("partnerManagerModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "partnerManagerModal";
    modal.className = "modal-backdrop";
    modal.onclick = (e) => { if (e.target === modal) modal.style.display = "none"; };
    document.body.appendChild(modal);
  }

  const savedLinks = getSavedPartnerLinks();
  const localClicks = getSavedPartnerClicks();
  const rowsHtml = BROKER_PARTNERS.map((p) => {
    const curVal = remotePartnerLinks[p.id] || savedLinks[p.id] || p.partnerUrl || "";
    const clicks = Math.max(Number(remotePartnerClicks[p.id]) || 0, Number(localClicks[p.id]) || 0);
    return `
      <div style="padding:10px;border-radius:12px;background:#0a0b10;border:1px solid rgba(234,179,8,0.25);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
          <strong style="font-size:12.5px;color:#fff;">${p.name}</strong>
          <span style="font-size:11px;color:#34d399;font-weight:800;">${clicks} Klik</span>
        </div>
        <input type="url" data-partner-id="${p.id}" value="${curVal}" placeholder="Tempel link IB / Referral ${p.name}..."
          style="width:100%;min-height:38px;border-radius:10px;background:#121520;border:1px solid rgba(234,179,8,0.3);color:#fff;padding:0 10px;font-size:12px;" />
      </div>
    `;
  }).join("");

  modal.style.display = "flex";
  modal.innerHTML = `
    <div class="modal-window glass-panel" style="max-width:480px;">
      <div class="modal-top-bar">
        <strong style="font-size:14.5px;color:#facc15;">Pengelola Link Kemitraan Broker (IB)</strong>
        <button type="button" class="close-modal-btn" onclick="document.getElementById('partnerManagerModal').style.display='none'">✕ Tutup</button>
      </div>
      <div class="modal-body-scroll" style="display:flex;flex-direction:column;gap:10px;">
        ${rowsHtml}
        <button type="button" onclick="savePartnerAffiliateLinks()" class="gold-cta-btn">Simpan Semua Link Mitra</button>
      </div>
    </div>
  `;
};

window.savePartnerAffiliateLinks = async function () {
  const inputs = document.querySelectorAll("#partnerManagerModal input[data-partner-id]");
  const updated = {};
  inputs.forEach((inp) => {
    const id = inp.dataset.partnerId;
    const val = inp.value.trim();
    if (id && val) updated[id] = val;
  });
  localStorage.setItem(PARTNER_LINKS_KEY, JSON.stringify(updated));
  remotePartnerLinks = updated;
  try {
    const dbRef = typeof fbDb !== "undefined" && fbDb ? fbDb : window.firebase?.database?.();
    if (dbRef) await dbRef.ref("partner_links").set(updated);
  } catch {}
  const modal = document.getElementById("partnerManagerModal");
  if (modal) modal.style.display = "none";
  if (typeof showRadarToast === "function") showRadarToast("Tersimpan", "Link kemitraan broker berhasil diperbarui.");
};

// =========================================================================
// 9. DAFTAR PASAR, FAVORIT & NAVIGASI TAB
// =========================================================================
function formatAssetPrice(val, cur) {
  if (!Number.isFinite(val) || val <= 0) return "-";
  if (cur === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
  if (cur === "JPY") return `¥${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dec = val < 10 ? 4 : 2;
  return `$${val.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

const QUOTE_WATCHLIST = [
  { symbol: "BTCUSDT", code: "BTCUSDT", label: "Bitcoin", cat: "crypto", cur: "USD" },
  { symbol: "GC=F", code: "XAUUSD", label: "Emas", cat: "commodity", cur: "USD" },
  { symbol: "ETHUSDT", code: "ETHUSDT", label: "Ethereum", cat: "crypto", cur: "USD" },
  { symbol: "SOLUSDT", code: "SOLUSDT", label: "Solana", cat: "crypto", cur: "USD" },
  { symbol: "EURUSD=X", code: "EURUSD", label: "Euro / Dolar AS", cat: "forex", cur: "USD" },
  { symbol: "GBPUSD=X", code: "GBPUSD", label: "Pound / Dolar AS", cat: "forex", cur: "USD" },
  { symbol: "USDJPY=X", code: "USDJPY", label: "Dolar AS / Yen", cat: "forex", cur: "JPY" },
  { symbol: "USDIDR=X", code: "USDIDR", label: "Dolar AS / Rupiah", cat: "forex", cur: "IDR" },
  { symbol: "^IXIC", code: "NASDAQ", label: "Indeks Tech AS", cat: "index", cur: "USD" },
  { symbol: "^JKSE", code: "IHSG", label: "Indeks Saham IDX", cat: "index", cur: "IDR" },
  { symbol: "BBCA.JK", code: "BBCA", label: "Bank Central Asia", cat: "stock", cur: "IDR" },
  { symbol: "BBRI.JK", code: "BBRI", label: "Bank Rakyat Indonesia", cat: "stock", cur: "IDR" },
];

async function loadBrokerQuotesBoard() {
  const board = document.getElementById("brokerQuotesBoard");
  const favCards = document.getElementById("homeFavoriteMarketCards");
  const rows = await Promise.all(
    QUOTE_WATCHLIST.map(async (item) => {
      const d = await fetchUniversalCandles(item.symbol, "1d").catch(() => null);
      return { ...item, price: d?.price || 0, chg: d?.changePct || 0 };
    })
  );

  if (board) {
    board.innerHTML = rows
      .map((r) => {
        const up = r.chg >= 0;
        return `
          <div class="quote-row" onclick="selectQuoteInstrument('${r.symbol}')">
            <div>
              <div style="display:flex;align-items:center;gap:6px;">
                <strong style="color:#fff;font-size:13px;">${r.code}</strong>
                <span style="font-size:9.5px;padding:1px 6px;border-radius:6px;background:rgba(234,179,8,0.16);color:#facc15;font-weight:700;">AKTIF</span>
              </div>
              <span style="display:block;font-size:11px;color:#94a3b8;">${r.label}</span>
            </div>
            <div style="text-align:right;">
              <strong class="mono-num" style="color:#fff;font-size:13px;">${r.price > 0 ? formatAssetPrice(r.price, r.cur) : "-"}</strong>
              <span style="display:block;font-size:11px;color:${up ? "#34d399" : "#fb7185"};font-weight:700;">${up ? "+" : ""}${r.chg.toFixed(2)}%</span>
            </div>
            <span class="quote-sig-badge ${up ? "buy" : "sell"}">Chart →</span>
          </div>`;
      })
      .join("");
  }

  if (favCards) {
    favCards.innerHTML = rows
      .slice(0, 6)
      .map((r) => {
        const up = r.chg >= 0;
        return `
          <div onclick="selectQuoteInstrument('${r.symbol}')" style="flex:0 0 132px;padding:11px;border-radius:14px;background:#0d0f17;border:1px solid rgba(234,179,8,0.2);cursor:pointer;">
            <strong style="display:block;font-size:12.5px;color:#fff;">${r.label}</strong>
            <span style="display:block;font-size:10px;color:#94a3b8;margin-bottom:4px;">${r.code}</span>
            <strong class="mono-num" style="display:block;font-size:13.5px;color:#fff;">${r.price > 0 ? formatAssetPrice(r.price, r.cur) : "-"}</strong>
            <span style="font-size:11px;font-weight:800;color:${up ? "#34d399" : "#fb7185"};">${up ? "+" : ""}${r.chg.toFixed(2)}%</span>
          </div>`;
      })
      .join("");
  }
}

window.selectQuoteInstrument = function (symbol) {
  const pill = document.querySelector(`.asset-pill[data-symbol="${symbol}"]`);
  if (pill) {
    selectAsset(pill);
  }
  handleSidebarNav("chart", document.querySelector('.nav-btn[data-target="chart"]'));
};

function renderMarketCalendar() {
  const calEl = document.getElementById("econCalendarList");
  if (!calEl) return;
  const events = [
    { time: "09:00 WIB", pair: "IHSG • IDX", title: "Pembukaan Perdagangan Saham Bursa Efek Indonesia (BEI)" },
    { time: "14:00 WIB", pair: "EUR • GBP", title: "Pembukaan Sesi Eropa / London (Likuiditas Forex Meningkat)" },
    { time: "19:30 WIB", pair: "XAUUSD • USD", title: "Jendela Rilis Data Ekonomi AS (CPI / NFP / Klaim Pengangguran)" },
  ];
  calEl.innerHTML = events
    .map(
      (ev) => `
      <div class="econ-item">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;">
          <span style="font-size:11px;font-weight:700;color:#facc15;">${ev.time} • ${ev.pair}</span>
          <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(244,63,94,0.22);color:#fda4af;font-weight:800;">High Impact</span>
        </div>
        <div style="font-size:12px;color:#e2e8f0;font-weight:600;">${ev.title}</div>
      </div>`
    )
    .join("");
}

window.selectAsset = function (btn) {
  document.querySelectorAll(".asset-pill").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.symbol = btn.dataset.symbol;
  state.assetName = btn.dataset.name;
  state.cat = btn.dataset.cat || "stock";
  state.isStock = btn.dataset.type !== "crypto";
  state.currency = btn.dataset.currency || "USD";
  const titleEl = document.getElementById("activeAssetName");
  if (titleEl) titleEl.textContent = state.assetName;
  loadMarketData();
};

window.switchToAsset = function (symbol, name, isStock, currency) {
  const existing = document.querySelector(`.asset-pill[data-symbol="${symbol}"]`);
  if (existing) return selectAsset(existing);
  document.querySelectorAll(".asset-pill").forEach((b) => b.classList.remove("active"));
  state.symbol = symbol;
  state.assetName = name;
  state.isStock = isStock;
  state.currency = currency;
  state.cat = !isStock ? "crypto" : symbol.endsWith("=X") ? "forex" : symbol.endsWith("=F") ? "commodity" : symbol.startsWith("^") ? "index" : "stock";
  const titleEl = document.getElementById("activeAssetName");
  if (titleEl) titleEl.textContent = name;
  loadMarketData();
};

window.searchUniversalAsset = function (e) {
  e.preventDefault();
  const inp = document.getElementById("customSymbolInput");
  const raw = String(inp?.value || "").trim().toUpperCase();
  if (!raw) return;

  if (SYMBOL_ALIASES[raw]) {
    const a = SYMBOL_ALIASES[raw];
    switchToAsset(a.symbol, a.name, a.isStock, a.currency);
  } else if (/^[A-Z]{6}$/.test(raw)) {
    const base = raw.slice(0, 3), quote = raw.slice(3, 6);
    switchToAsset(`${raw}=X`, `${base}/${quote} (Forex)`, true, quote === "JPY" ? "JPY" : quote === "IDR" ? "IDR" : "USD");
  } else if (raw.endsWith(".JK") || IDX_TICKERS.includes(raw)) {
    const sym = raw.endsWith(".JK") ? raw : `${raw}.JK`;
    switchToAsset(sym, `Saham ${sym.replace(".JK", "")} (IDX)`, true, "IDR");
  } else if (US_TICKERS.includes(raw)) {
    switchToAsset(raw, `Saham ${raw} (US)`, true, "USD");
  } else {
    const sym = raw.endsWith("USDT") ? raw : `${raw}USDT`;
    switchToAsset(sym, `${sym.replace("USDT", "")}/USD (Kripto)`, false, "USD");
  }
  inp.value = "";
  handleSidebarNav("chart", document.querySelector('.nav-btn[data-target="chart"]'));
};

window.selectTimeframe = function (btn) {
  document.querySelectorAll(".tf-btn[data-tf]").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.timeframe = btn.dataset.tf;
  loadMarketData();
};

window.handleSidebarNav = function (target, btnEl) {
  document.body.classList.remove("mobile-tab-home", "mobile-tab-pasar", "mobile-tab-chart", "mobile-tab-academy", "mobile-tab-kabar");
  document.body.classList.add(`mobile-tab-${target}`);
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  if (target === "chart" && chart) {
    setTimeout(() => {
      const el = document.getElementById("tv-chart");
      if (el && el.clientWidth > 0) {
        chart.applyOptions({ width: el.clientWidth, height: window.innerWidth < 768 ? 305 : 400 });
        showRecentBars();
      }
    }, 40);
  }

  if (window.innerWidth < 768) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    document.querySelector(`[data-section="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
};
const switchMobileTab = window.handleSidebarNav;

window.addEventListener("DOMContentLoaded", () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").then((reg) => reg.update()).catch(() => {});
  }

  const shortcutTitle = document.getElementById("brokerShortcutModalTitle");
  if (shortcutTitle) {
    shortcutTitle.style.cursor = "pointer";
    shortcutTitle.onclick = () => {
      brokerTapCounter++;
      if (brokerTapCounter >= 5) {
        brokerTapCounter = 0;
        const pin = prompt("Masukkan PIN Admin Kemitraan Broker:");
        if (pin === PARTNER_ADMIN_PIN) {
          document.getElementById("brokerShortcutModal").style.display = "none";
          openPartnerAffiliateManager();
        } else if (pin !== null) {
          alert("PIN salah.");
        }
      }
    };
  }

  if (window.firebase?.auth) {
    try {
      firebase.auth().onAuthStateChanged((user) => {
        if (user) {
          const first = (user.displayName || "Trader").split(" ")[0];
          applyUserIdentityToUI(first);
          const gate = document.getElementById("userLoginGate");
          if (gate && gate.style.display !== "none") {
            gate.style.display = "none";
            loadDailyGreetingPulse(true);
          }
        }
      });
    } catch {}
  }

  checkAndShowLoginGate();
  initChart();
  renderMarketCalendar();
  if (typeof initFirebaseService === "function") initFirebaseService();
  initPartnerFirebaseSync();
  loadMarketData();
  loadDailyGreetingPulse(false);
  loadBrokerQuotesBoard();
  loadLiveStockNewsFeed();
});