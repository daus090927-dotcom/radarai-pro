// =========================================================================
// APP.JS — RadarAI (WIB + 5 Desimal FX + Anti-Lilin Datar + Anti-Hoaks)
// Terhubung dengan alur Login Google -> Nama Panggilan (firebase-agents.js)
// =========================================================================

const USER_NAME_KEY = "radarai_user_display_name_v2";
const PARTNER_LINKS_KEY = "radarai_partner_links_v1";
const PARTNER_CACHE_TS_KEY = "radarai_partner_links_ts_v1";
const PARTNER_CLICKS_KEY = "radarai_partner_clicks_v1";
const FAV_SYMBOLS_KEY = "radarai_fav_symbols_v1";
const BOARD_CACHE_KEY = "radarai_board_cache_v2";
const INTEL_CACHE_PREFIX = "radarai_intel_cache_v2_";
const SENTIMENT_CACHE_KEY = "radarai_sentiment_cache_v2";

const PARTNER_CACHE_TTL_MS = 15 * 60 * 1000;
const BOARD_CACHE_TTL_MS = 2 * 60 * 1000;
const INTEL_CACHE_TTL_MS = 5 * 60 * 1000;
const CANDLE_MEM_CACHE = new Map();
const IN_FLIGHT_FETCHES = new Map();

const TF_SECONDS_MAP = {
  "1s": 1,
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "30m": 1800,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
};

const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN_PENDEK_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BULAN_PANJANG_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function validateSafeHttpUrl(url, fallback = "#") {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s) ? s : fallback;
}

function getFirebaseDbRef() {
  try {
    return typeof fbDb !== "undefined" && fbDb ? fbDb : window.firebase?.database?.();
  } catch {
    return null;
  }
}

function cloneCandleResult(res) {
  if (!res) return null;
  return {
    ...res,
    candles: Array.isArray(res.candles) ? res.candles.map((c) => ({ ...c })) : [],
  };
}

// =========================================================================
// 0. SINKRONISASI JAM SERVER UTC & FORMAT HARI/TANGGAL/JAM WIB (UTC+7)
// =========================================================================
window.serverTimeOffsetMs = 0;
window.serverClockSynced = false;

window.getSyncedServerNowMs = function () {
  return Date.now() + (window.serverTimeOffsetMs || 0);
};

window.getAccurateWibDateParts = function (customMs = null) {
  const baseMs = Number.isFinite(customMs) ? customMs : window.getSyncedServerNowMs();
  const wib = new Date(baseMs + 7 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, "0");

  const dayName = HARI_ID[wib.getUTCDay()];
  const dayNum = wib.getUTCDate();
  const monthIdx = wib.getUTCMonth();
  const yearNum = wib.getUTCFullYear();
  const hh = pad(wib.getUTCHours());
  const mm = pad(wib.getUTCMinutes());
  const ss = pad(wib.getUTCSeconds());

  return {
    dayName,
    dayNum,
    monthShort: BULAN_PENDEK_ID[monthIdx],
    monthLong: BULAN_PANJANG_ID[monthIdx],
    yearNum,
    hh,
    mm,
    ss,
    shortDate: `${dayNum} ${BULAN_PENDEK_ID[monthIdx]} ${yearNum}`,
    longDate: `${dayName}, ${dayNum} ${BULAN_PANJANG_ID[monthIdx]} ${yearNum}`,
    timeHm: `${hh}:${mm} WIB`,
    timeHms: `${hh}:${mm}:${ss} WIB`,
    fullBadge: `${dayName}, ${dayNum} ${BULAN_PANJANG_ID[monthIdx]} ${yearNum} • ${hh}:${mm} WIB`,
  };
};

function formatWibChartAxisTick(time, tickMarkType) {
  const sec = typeof time === "number" ? time : Math.floor(new Date(time).getTime() / 1000);
  if (!Number.isFinite(sec)) return "";
  const wib = new Date((sec + 7 * 3600) * 1000);
  const pad = (n) => String(n).padStart(2, "0");

  const yr = wib.getUTCFullYear();
  const mo = BULAN_PENDEK_ID[wib.getUTCMonth()];
  const dy = wib.getUTCDate();
  const hh = pad(wib.getUTCHours());
  const mm = pad(wib.getUTCMinutes());
  const ss = pad(wib.getUTCSeconds());

  if (tickMarkType === 0) return `${yr}`;
  if (tickMarkType === 1) return `${mo} ${yr}`;
  if (tickMarkType === 2) return `${dy} ${mo}`;
  if (tickMarkType === 4) return `${hh}:${mm}:${ss}`;
  return `${hh}:${mm}`;
}

function formatWibCrosshairTooltip(time) {
  const sec = typeof time === "number" ? time : Math.floor(new Date(time).getTime() / 1000);
  if (!Number.isFinite(sec)) return "";
  const p = window.getAccurateWibDateParts(sec * 1000);
  return `${p.dayName}, ${p.dayNum} ${p.monthShort} ${p.yearNum} • ${p.hh}:${p.mm}:${p.ss} WIB`;
}

function formatUtcClock(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

async function syncOfficialServerClock() {
  if (document.hidden) return;
  for (const url of ["https://data-api.binance.vision/api/v3/time", "https://api1.binance.com/api/v3/time"]) {
    try {
      const t0 = Date.now();
      const res = await fetch(url, { cache: "no-store" });
      const t1 = Date.now();
      if (!res.ok) continue;
      const json = await res.json();
      const srvTime = Number(json?.serverTime);
      if (Number.isFinite(srvTime) && srvTime > 1700000000000) {
        window.serverTimeOffsetMs = srvTime + Math.round((t1 - t0) / 2) - t1;
        window.serverClockSynced = true;
        return;
      }
    } catch {}
  }
}

// =========================================================================
// 0B. IDENTITAS ASET, PRESISI DESIMAL, FORMAT HARGA & STATUS SESI PASAR
// =========================================================================
function isBinanceStreamSymbol(symbol) {
  const s = String(symbol || "").toUpperCase();
  return s.endsWith("USDT") || s === "GC=F";
}

function isIdxStockSymbol(symbol) {
  return String(symbol || "").toUpperCase().endsWith(".JK");
}

function detectPriceKind(symbol, cur = "") {
  const s = String(symbol || "").toUpperCase();
  const c = String(cur || "").toUpperCase();

  if (s.endsWith(".JK") || s === "^JKSE" || c === "IDR" || s.includes("IDR")) return "idr";
  if (s.endsWith("JPY=X") || (c === "JPY" && !s.startsWith("^"))) return "forex_jpy";
  if (s.endsWith("=X")) return "forex";
  if (s.startsWith("^")) return "index";
  if (s === "GC=F" || s === "SI=F" || s === "CL=F") return "commodity";
  if (s.endsWith("USDT")) return "crypto";
  return "us_stock";
}

function getChartPriceFormat(symbol, cur, samplePrice = 0) {
  const kind = detectPriceKind(symbol, cur);
  if (kind === "idr") return { type: "price", precision: 0, minMove: 1 };
  if (kind === "forex") return { type: "price", precision: 5, minMove: 0.00001 };
  if (kind === "forex_jpy") return { type: "price", precision: 3, minMove: 0.001 };
  if (kind === "index") return { type: "price", precision: 2, minMove: 0.01 };
  const p = Number(samplePrice) || 0;
  if (p > 0 && p < 0.01) return { type: "price", precision: 6, minMove: 0.000001 };
  if (p > 0 && p < 10) return { type: "price", precision: 4, minMove: 0.0001 };
  return { type: "price", precision: 2, minMove: 0.01 };
}

function formatAssetPrice(val, cur, symbol = "") {
  const v = Number(val);
  if (!Number.isFinite(v) || v <= 0) return "-";

  const kind = detectPriceKind(symbol, cur);
  if (kind === "idr") return `Rp ${Math.round(v).toLocaleString("id-ID")}`;
  if (kind === "forex_jpy") return v.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  if (kind === "forex") return v.toLocaleString("en-US", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  if (kind === "index") return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const dec = v < 0.01 ? 6 : v < 10 ? 4 : 2;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

function formatSignedDelta(absVal, cur, symbol = "", isUp = true) {
  const v = Math.abs(Number(absVal) || 0);
  if (!Number.isFinite(v) || v === 0) return "";
  return `${isUp ? "+" : "-"}${formatAssetPrice(v, cur, symbol)}`;
}

function formatChangePctText(pct, isIntraday = false, tfLabel = "") {
  const n = Number(pct);
  if (!Number.isFinite(n)) return "0.00%";
  const dec = Math.abs(n) > 0 && Math.abs(n) < 0.05 ? 3 : 2;
  const sign = n > 0 ? "+" : "";
  const suffix = isIntraday && tfLabel ? ` (${tfLabel})` : tfLabel === "1d" ? " (1d)" : "";
  return `${sign}${n.toFixed(dec)}%${suffix}`;
}

function isIdxMarketOpenWib() {
  const wib = new Date(window.getSyncedServerNowMs() + 7 * 3600 * 1000);
  const day = wib.getUTCDay();
  const totalMin = wib.getUTCHours() * 60 + wib.getUTCMinutes();
  if (day === 0 || day === 6) return false;
  if (day === 5) {
    return (totalMin >= 9 * 60 && totalMin <= 11 * 60 + 30) || (totalMin >= 14 * 60 && totalMin <= 16 * 60 + 15);
  }
  return (totalMin >= 9 * 60 && totalMin <= 12 * 60) || (totalMin >= 13 * 60 + 30 && totalMin <= 16 * 60 + 15);
}

function getMarketSessionInfo(symbol) {
  const s = String(symbol || "").toUpperCase();
  const wib = new Date(window.getSyncedServerNowMs() + 7 * 3600 * 1000);
  const day = wib.getUTCDay();
  const min = wib.getUTCHours() * 60 + wib.getUTCMinutes();

  if (s.endsWith("USDT")) {
    return { open: true, shortLabel: "Aktif 24/7", detail: "Pasar kripto berjalan nonstop 24/7." };
  }
  if (s === "GC=F") {
    const isSpotGoldWeekend = (day === 6 && min >= 5 * 60) || day === 0 || (day === 1 && min < 5 * 60);
    return {
      open: true,
      shortLabel: isSpotGoldWeekend ? "Proxy 24/7 (Spot Emas Libur)" : "Proxy PAXG 24/7",
      detail: "Harga memakai token emas kripto PAXG/USDT. Selisih beberapa dolar dari XAU/USD broker dapat terjadi, dan saat Sabtu–Minggu pasar emas spot broker libur.",
    };
  }
  if (s.endsWith(".JK") || s === "^JKSE") {
    const open = isIdxMarketOpenWib();
    return {
      open,
      shortLabel: open ? "Sesi BEI Aktif" : "Bursa BEI Tutup / Jeda",
      detail: "Perdagangan reguler BEI umumnya Sen–Jum ~09:00–16:15 WIB (jeda siang Sen–Kam ~12:00–13:30 WIB, Jum ~11:30–14:00 WIB).",
    };
  }
  if (s.endsWith("=X")) {
    const isWeekendClosed = (day === 6 && min >= 5 * 60) || day === 0 || (day === 1 && min < 4 * 60);
    return {
      open: !isWeekendClosed,
      shortLabel: isWeekendClosed ? "Forex Libur Akhir Pekan" : "Sesi FX Aktif",
      detail: "Pasar Forex umumnya aktif Senin–Jumat 24 jam (dapat bergeser ~1 jam saat DST). Volume OTC tidak tersedia dari feed gratis.",
    };
  }
  if (s === "SI=F" || s === "CL=F") {
    const isWeekendClosed = (day === 6 && min >= 5 * 60) || day === 0 || (day === 1 && min < 5 * 60);
    return {
      open: !isWeekendClosed,
      shortLabel: isWeekendClosed ? "Pasar Libur Akhir Pekan" : "Sesi Aktif / Delay",
      detail: "Data komoditas berjangka dapat tertunda beberapa detik hingga menit tergantung penyedia feed.",
    };
  }
  // Saham & indeks AS / global (beri margin 1 jam untuk pergeseran DST musim dingin/panas)
  const isUsOpenApprox =
    (day >= 1 && day <= 5 && min >= 20 * 60) ||
    (day >= 2 && day <= 6 && min <= 5 * 60);
  return {
    open: isUsOpenApprox,
    shortLabel: isUsOpenApprox ? "Sesi AS Aktif (Perkiraan)" : "Di Luar Jam Reguler",
    detail: "Jam reguler saham AS umumnya malam–dini hari waktu WIB (~20:30/21:30–03:00/04:00 WIB tergantung musim DST).",
  };
}

function isMarketCurrentlyTrading(symbol) {
  return getMarketSessionInfo(symbol).open;
}

function getCategoryExplainBadge(cat, symbol = "") {
  if (String(symbol).toUpperCase() === "GC=F") {
    return {
      label: "🥇 Emas (Proxy PAXG/USDT)",
      desc: "Memakai harga token kripto PAXG/USDT (berbasis emas) sebagai referensi cepat 24/7 — bisa selisih beberapa dolar dari XAU/USD broker & tetap gerak saat spot emas libur akhir pekan.",
    };
  }
  const map = {
    stock: {
      label: "🏢 Saham Perusahaan",
      desc: "Bukti kepemilikan saham emiten nyata — mengikuti jam operasional bursa setempat (data feed gratis dapat mengalami delay).",
    },
    crypto: {
      label: "🪙 Kripto (24/7)",
      desc: "Aset digital blockchain — streaming WebSocket langsung dari Binance market data 24 jam nonstop.",
    },
    commodity: {
      label: "🥇 Komoditas Global",
      desc: "Instrumen berjangka komoditas (perak/minyak) — harga bisa tertunda dan mengikuti jadwal bursa terkait.",
    },
    forex: {
      label: "💱 Forex (Mata Uang)",
      desc: "Nilai tukar mata uang antarnegara (5 desimal, 3 desimal untuk JPY). Feed gratis umumnya tidak menyediakan volume transaksi OTC.",
    },
    index: {
      label: "📊 Indeks Pasar",
      desc: "Gabungan performa banyak saham sekaligus dalam satu angka indeks — bukan harga kontrak CFD broker tertentu.",
    },
  };
  return map[cat] || map.stock;
}

// =========================================================================
// DAFTAR PLATFORM / BROKER (INDEPENDEN, TANPA SERVER HARDCODED)
// =========================================================================
const BROKER_PARTNERS = [
  {
    id: "exness",
    name: "Exness Global (MT4 / MT5)",
    regulator: "FCA • CySEC • FSCA",
    serverNote: "Cek nama server persis di email/aplikasi akun Exness milikmu (tiap akun berbeda).",
    categories: ["commodity", "forex", "index", "crypto"],
    desc: "Platform CFD global untuk Emas XAUUSD, Forex, Indeks & Kripto. Pastikan cek status regulasi di wilayahmu.",
    defaultUrl: "https://www.exness.com",
    partnerUrl: "",
  },
  {
    id: "finex",
    name: "Finex Berjangka",
    regulator: "Bappebti & JFX",
    categories: ["commodity", "forex", "index"],
    desc: "Pialang berjangka resmi Indonesia untuk Emas & Forex.",
    defaultUrl: "https://finex.co.id",
    partnerUrl: "",
  },
  {
    id: "mifx",
    name: "MIFX (Monex Investindo)",
    regulator: "Bappebti & ICDX",
    categories: ["commodity", "forex", "index"],
    desc: "Pialang berjangka resmi Indonesia untuk Emas & Forex.",
    defaultUrl: "https://mifx.com",
    partnerUrl: "",
  },
  {
    id: "tokocrypto",
    name: "Tokocrypto",
    regulator: "Bappebti & OJK",
    categories: ["crypto"],
    desc: "Platform jual-beli aset kripto berizin di Indonesia.",
    defaultUrl: "https://www.tokocrypto.com/trade",
    partnerUrl: "",
  },
  {
    id: "stockbit",
    name: "Stockbit Sekuritas",
    regulator: "OJK & BEI",
    categories: ["stock", "index"],
    desc: "Platform transaksi saham Indonesia resmi diawasi OJK.",
    defaultUrl: "https://stockbit.com",
    partnerUrl: "",
  },
  {
    id: "ajaib",
    name: "Ajaib Sekuritas",
    regulator: "OJK & BEI",
    categories: ["stock"],
    desc: "Platform investasi & transaksi saham Indonesia berizin OJK.",
    defaultUrl: "https://ajaib.co.id",
    partnerUrl: "",
  },
];

let remotePartnerLinks = {};
let remotePartnerClicks = {};

const state = {
  userName: localStorage.getItem(USER_NAME_KEY) || "",
  symbol: "BTCUSDT",
  assetName: "BTC/USD (Bitcoin)",
  cat: "crypto",
  isStock: false,
  currency: "USD",
  timeframe: "1s",
  chartType: "candle",
  rsiPeriod: 3,
  activeEngine: "fibonacci",
  activeIntelTab: "data",
  activePasarFilter: "popular",
  lastCandles: [],
  analysis: null,
  lastSource: "",
  lastIsDailyFallback: false,
  lastHasVolume: true,
  lastIsIntradayChange: true,
  lastPrevClose: 0,
  lastCandleTime: null,
  activeRequestId: 0,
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
  XAUUSD: { symbol: "GC=F", name: "XAU/USD (Emas / Proxy PAXG)", cat: "commodity", isStock: true, currency: "USD" },
  "XAU/USD": { symbol: "GC=F", name: "XAU/USD (Emas / Proxy PAXG)", cat: "commodity", isStock: true, currency: "USD" },
  EMAS: { symbol: "GC=F", name: "XAU/USD (Emas / Proxy PAXG)", cat: "commodity", isStock: true, currency: "USD" },
  XAGUSD: { symbol: "SI=F", name: "XAG/USD (Perak Berjangka)", cat: "commodity", isStock: true, currency: "USD" },
  PERAK: { symbol: "SI=F", name: "XAG/USD (Perak Berjangka)", cat: "commodity", isStock: true, currency: "USD" },
  USOIL: { symbol: "CL=F", name: "USOIL (Minyak WTI)", cat: "commodity", isStock: true, currency: "USD" },
  MINYAK: { symbol: "CL=F", name: "USOIL (Minyak WTI)", cat: "commodity", isStock: true, currency: "USD" },
  EURUSD: { symbol: "EURUSD=X", name: "EUR/USD (Euro / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  "EUR/USD": { symbol: "EURUSD=X", name: "EUR/USD (Euro / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  GBPUSD: { symbol: "GBPUSD=X", name: "GBP/USD (Pound / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  USDJPY: { symbol: "USDJPY=X", name: "USD/JPY (US Dollar / Yen)", cat: "forex", isStock: true, currency: "JPY" },
  USDCHF: { symbol: "USDCHF=X", name: "USD/CHF (US Dollar / Franc)", cat: "forex", isStock: true, currency: "CHF" },
  USDIDR: { symbol: "USDIDR=X", name: "USD/IDR (Dolar / Rupiah)", cat: "forex", isStock: true, currency: "IDR" },
  AUDUSD: { symbol: "AUDUSD=X", name: "AUD/USD (Aussie / US Dollar)", cat: "forex", isStock: true, currency: "USD" },
  USDCAD: { symbol: "USDCAD=X", name: "USD/CAD (US Dollar / Loonie)", cat: "forex", isStock: true, currency: "CAD" },
  EURJPY: { symbol: "EURJPY=X", name: "EUR/JPY (Euro / Yen)", cat: "forex", isStock: true, currency: "JPY" },
  GBPJPY: { symbol: "GBPJPY=X", name: "GBP/JPY (Pound / Yen)", cat: "forex", isStock: true, currency: "JPY" },
  IHSG: { symbol: "^JKSE", name: "IHSG (Indeks Saham Gabungan)", cat: "index", isStock: true, currency: "IDR" },
  NASDAQ: { symbol: "^IXIC", name: "NASDAQ Composite Index", cat: "index", isStock: true, currency: "USD" },
  NAS100: { symbol: "^IXIC", name: "NASDAQ Composite Index", cat: "index", isStock: true, currency: "USD" },
  SP500: { symbol: "SPY", name: "S&P 500 ETF (SPY)", cat: "index", isStock: true, currency: "USD" },
  SPX500: { symbol: "SPY", name: "S&P 500 ETF (SPY)", cat: "index", isStock: true, currency: "USD" },
  US30: { symbol: "^DJI", name: "Dow Jones Industrial (^DJI)", cat: "index", isStock: true, currency: "USD" },
  JPN225: { symbol: "^N225", name: "Nikkei 225 (^N225)", cat: "index", isStock: true, currency: "JPY" },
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

let rsiChart = null;
let rsiLineSeries = null;
let isSyncingTimeScale = false;

let liveStreamWs = null;
let boardTickerWs = null;
let perSecondPollTimer = null;
let boardPollTimer = null;
let historyLoading = false;
const historyExhausted = new Set();

function syncTimeframeButtonsUI() {
  const canUse1s = isBinanceStreamSymbol(state.symbol);
  document.querySelectorAll(".tf-btn[data-tf]").forEach((btn) => {
    const tf = btn.dataset.tf;
    btn.classList.toggle("active", tf === state.timeframe);
    if (tf === "1s") {
      btn.style.opacity = canUse1s ? "1" : "0.4";
      btn.title = canUse1s
        ? "Grafik visual cepat 1 detik (Binance WebSocket)"
        : "Tidak tersedia untuk aset non-kripto (gunakan 1m)";
    }
  });
}

function enforceValidTimeframeForAsset(symbol) {
  if (!isBinanceStreamSymbol(symbol) && state.timeframe === "1s") {
    state.timeframe = "1m";
  }
  syncTimeframeButtonsUI();
}

function updateChartStatusBadge() {
  const badge = document.getElementById("apiStatusBadge");
  if (!badge) return;

  const session = getMarketSessionInfo(state.symbol);
  const candleCount = state.lastCandles.length;
  const updStr = state.lastCandleTime
    ? ` • upd ${window.getAccurateWibDateParts(state.lastCandleTime * 1000).timeHm}`
    : "";

  if (state.lastIsDailyFallback) {
    badge.textContent = `⚠️ Fallback Harian${updStr} • ${candleCount} lilin`;
    badge.className = "status-badge gold";
  } else if (!session.open) {
    badge.textContent = `● ${session.shortLabel}${updStr} • ${candleCount} lilin`;
    badge.className = "status-badge gold";
  } else {
    const srcText = state.lastSource || "Data Pasar";
    const tfTag = state.timeframe ? ` (${state.timeframe})` : "";
    badge.textContent = `● ${srcText}${tfTag}${updStr} • ${candleCount} lilin`;
    badge.className = state.symbol === "GC=F" ? "status-badge gold" : "status-badge live";
  }
}

// =========================================================================
// 1. MESIN UTAMA PER DETIK: JAM WIB, JAM UTC & COUNTDOWN (TANPA LILIN PALSU)
// =========================================================================
function startMasterPerSecondEngine() {
  setInterval(() => {
    if (document.hidden) return;
    const srvMs = window.getSyncedServerNowMs();
    const srvSec = Math.floor(srvMs / 1000);
    const wibParts = window.getAccurateWibDateParts(srvMs);
    const srvUtcStr = formatUtcClock(srvMs);

    const clockEl = document.getElementById("liveSecondClock");
    if (clockEl) clockEl.textContent = `${wibParts.hh}:${wibParts.mm}:${wibParts.ss} WIB`;

    const timeEl = document.getElementById("topGreetingTimeLabel");
    if (timeEl) {
      const hourWib = Number(wibParts.hh);
      const greet =
        hourWib < 11 ? "Selamat pagi" : hourWib < 15 ? "Selamat siang" : hourWib < 19 ? "Selamat sore" : "Selamat malam";
      timeEl.textContent = `${greet} • ${wibParts.dayName}, ${wibParts.shortDate}`;
    }

    const dualClockEl = document.getElementById("syncedDualServerClockText");
    if (dualClockEl) {
      dualClockEl.textContent = `WIB: ${wibParts.hh}:${wibParts.mm}:${wibParts.ss} • UTC: ${srvUtcStr}`;
    }

    const tfSec = TF_SECONDS_MAP[state.timeframe] || 60;
    const remSec = tfSec === 1 ? 1 : tfSec - (srvSec % tfSec);
    const cdEl = document.getElementById("candleCountdownBadge");
    if (cdEl) {
      const session = getMarketSessionInfo(state.symbol);
      if (state.lastIsDailyFallback) {
        cdEl.textContent = "Data Harian (Intraday Fallback)";
      } else if (!session.open) {
        cdEl.textContent = session.shortLabel;
      } else if (state.timeframe === "1s" && isBinanceStreamSymbol(state.symbol)) {
        cdEl.textContent = state.symbol === "GC=F" ? "Proxy 1s (Visual)" : "Visual Cepat 1s";
      } else if (!isBinanceStreamSymbol(state.symbol)) {
        const mins = Math.floor(remSec / 60);
        const secs = remSec % 60;
        const pad = (n) => String(n).padStart(2, "0");
        cdEl.textContent = `⏱️ ${pad(mins)}:${pad(secs)} • REST 15s`;
      } else {
        const hrs = Math.floor(remSec / 3600);
        const mins = Math.floor((remSec % 3600) / 60);
        const secs = remSec % 60;
        const pad = (n) => String(n).padStart(2, "0");
        cdEl.textContent = hrs > 0 ? `⏱️ ${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `⏱️ ${pad(mins)}:${pad(secs)}`;
      }
    }

    // Hanya bentuk bucket 1 detik otomatis untuk stream WebSocket Binance aktif — JANGAN bikin lilin datar palsu di Forex/Saham!
    if (
      state.lastCandles.length > 0 &&
      isBinanceStreamSymbol(state.symbol) &&
      state.timeframe === "1s" &&
      !state.lastIsDailyFallback
    ) {
      const currentBucketTime = srvSec;
      const lastCandle = state.lastCandles[state.lastCandles.length - 1];
      if (currentBucketTime > lastCandle.time) {
        applyIncomingLiveTick(
          lastCandle.close,
          currentBucketTime,
          lastCandle.close,
          lastCandle.close,
          lastCandle.close,
          0
        );
      }
    }
  }, 1000);
}

// =========================================================================
// 2. GERBANG LOGIN 2 TAHAP (GOOGLE -> NAMA PANGGILAN)
// =========================================================================
function checkAndShowLoginGate() {
  const gate = document.getElementById("userLoginGate");
  if (!gate) return;

  if (typeof currentUser !== "undefined" && currentUser) {
    if (typeof hasSavedNicknameForUser === "function" && hasSavedNicknameForUser(currentUser)) {
      const resolvedNick =
        typeof getEffectiveDisplayName === "function"
          ? getEffectiveDisplayName(currentUser)
          : state.userName || "Trader";
      applyUserIdentityToUI(resolvedNick);
      gate.style.display = "none";
    }
    return;
  }

  if (window.__firebaseAuthResolved) {
    if (typeof showGoogleLoginStep === "function") showGoogleLoginStep(false);
    else gate.style.display = "flex";
    return;
  }

  if (state.userName && state.userName.trim()) {
    const topName = document.getElementById("topGreetingUserName");
    if (topName) topName.textContent = `Halo, ${state.userName.trim().slice(0, 24)}`;
  }
}

function applyUserIdentityToUI(name) {
  const cleanName = String(name || "Trader").trim().slice(0, 24) || "Trader";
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
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  if (typeof submitNicknameAfterGoogle === "function") {
    submitNicknameAfterGoogle(e);
    return;
  }
  if (typeof showGoogleLoginStep === "function") showGoogleLoginStep(false);
};

window.loginWithGoogleFromGate = async function () {
  if (typeof loginWithGoogle === "function") await loginWithGoogle();
};

window.promptChangeUserName = function () {
  if (typeof currentUser !== "undefined" && currentUser) {
    const currentNick =
      (state.userName && state.userName.trim()) ||
      (typeof getEffectiveDisplayName === "function" ? getEffectiveDisplayName(currentUser) : "");
    if (typeof showNicknameStep === "function") {
      showNicknameStep(currentNick);
      return;
    }
  }
  if (typeof showGoogleLoginStep === "function") {
    showGoogleLoginStep(false);
    return;
  }
  const gate = document.getElementById("userLoginGate");
  if (gate) gate.style.display = "flex";
};

async function loadDailyGreetingPulse(speakNow = false) {
  const greetBox = document.getElementById("dailyPersonalGreetingText");
  const wib = window.getAccurateWibDateParts();
  const hourWib = Number(wib.hh);
  const timeGreet =
    hourWib < 11 ? "Selamat pagi" : hourWib < 15 ? "Selamat siang" : hourWib < 19 ? "Selamat sore" : "Selamat malam";

  const user = escapeHtml(state.userName || "Trader");
  if (greetBox) {
    greetBox.innerHTML = `${timeGreet}, <strong>Halo ${user}</strong>! (${wib.fullBadge}) — Memeriksa ringkasan harga pasar...`;
  }

  const targets = [
    { symbol: "GC=F", label: "Emas (PAXG Proxy)", spoken: "emas proxy PAXG" },
    { symbol: "BTCUSDT", label: "Bitcoin", spoken: "Bitcoin" },
    { symbol: "BBCA.JK", label: "BBCA", spoken: "saham Bank BCA" },
    { symbol: "EURUSD=X", label: "EUR/USD", spoken: "Euro Dolar" },
  ];

  const results = await Promise.all(
    targets.map(async (t) => {
      const fromBoard = allLoadedBoardRows.find((r) => r.symbol === t.symbol && r.price > 0);
      if (fromBoard) return { ...t, price: fromBoard.price, chg: fromBoard.chg };
      const d = await fetchUniversalCandles(t.symbol, "1d").catch(() => null);
      return { ...t, price: d?.price || 0, chg: d?.changePct || 0 };
    })
  );

  const valid = results.filter((r) => r.price > 0);
  if (valid.length > 0) {
    const htmlParts = valid.map((r) => {
      const arah =
        r.chg >= 0
          ? `<strong style="color:#34d399;">+${r.chg.toFixed(2)}%</strong>`
          : `<strong style="color:#fb7185;">${r.chg.toFixed(2)}%</strong>`;
      return `${r.label} ${arah}`;
    });
    const spokenParts = valid.map((r) => {
      const arah =
        r.chg >= 0
          ? `naik ${r.chg.toFixed(2)} persen`
          : `turun ${Math.abs(r.chg).toFixed(2)} persen`;
      return `${r.spoken} ${arah}`;
    });

    const idxStatusNote = isIdxMarketOpenWib()
      ? "Sesi reguler BEI sedang berlangsung."
      : "Sesi reguler BEI sedang tutup/jeda (angka saham memakai penutupan terakhir).";

    if (greetBox) {
      greetBox.innerHTML = `
        <span style="display:block;font-size:10.5px;color:#facc15;font-weight:700;margin-bottom:3px;">📅 ${wib.fullBadge}</span>
        ${timeGreet}, <strong>Halo ${user}</strong>! Ringkasan harian: ${htmlParts.join(" • ")}. <span style="color:#94a3b8;font-size:11px;">(${idxStatusNote})</span>
      `;
    }

    if (speakNow && typeof window.speakFullVoiceBriefing === "function") {
      window.speakFullVoiceBriefing(
        `Halo ${state.userName || "Trader"}. ${timeGreet}, hari ${wib.longDate} pukul ${wib.hh} lewat ${wib.mm} WIB. Ringkasan harian: ${spokenParts.join(", ")}. ${idxStatusNote}`,
        true
      );
    }
  } else if (greetBox) {
    greetBox.innerHTML = `${timeGreet}, <strong>Halo ${user}</strong>! (${wib.fullBadge}) — Data ringkasan harian belum tersedia sementara.`;
  }
}

// =========================================================================
// 3. KALKULATOR LOT & UKURAN POSISI (DIBEDAKAN PER JENIS ASET + ASUMSI JELAS)
// =========================================================================
function getReferenceRateFromBoard(symbol, fallbackVal) {
  const row = allLoadedBoardRows.find((r) => r.symbol === symbol && r.price > 0);
  if (row) return { rate: row.price, isApprox: false };
  if (state.symbol === symbol && state.lastCandles.length) {
    return { rate: state.lastCandles[state.lastCandles.length - 1].close, isApprox: false };
  }
  return { rate: fallbackVal, isApprox: true };
}

window.calculateSafeLotPlan = function () {
  const capInp = document.getElementById("safeLotCapitalInput");
  const riskSel = document.getElementById("safeLotRiskSelect");
  const outEl = document.getElementById("safeLotResultText");
  if (!capInp || !outEl) return;

  const rawDigits = capInp.value.replace(/\D/g, "");
  const modalRp = parseInt(rawDigits, 10) || 0;
  capInp.value = rawDigits ? modalRp.toLocaleString("id-ID") : "";

  const riskPct = parseFloat(riskSel?.value || "1");
  const maxLossRp = Math.round(modalRp * (riskPct / 100));

  if (modalRp <= 0) {
    outEl.innerHTML = `<span style="color:#94a3b8;">Masukkan nominal modal (Rp) untuk menghitung batas risiko.</span>`;
    return;
  }

  if (state.timeframe === "1s") {
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • <span style="color:#facc15;">Mode Visual 1s — pindah ke minimal 1m/15m untuk menghitung ukuran posisi.</span>`;
    return;
  }

  const a = state.analysis;
  if (!a || !(a.entryPrice > 0) || !(a.slPrice > 0)) {
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Menunggu level Entry & SL dari grafik.`;
    return;
  }

  const slDist = Math.abs(a.entryPrice - a.slPrice);
  const slPct = slDist / a.entryPrice;
  if (!Number.isFinite(slDist) || slDist <= 0 || slPct <= 0) {
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Jarak SL belum valid.`;
    return;
  }

  const kind = detectPriceKind(state.symbol, state.currency);
  const usdIdrRef = getReferenceRateFromBoard("USDIDR=X", 16000);
  const kursNote = usdIdrRef.isApprox
    ? `asumsi ~Rp ${Math.round(usdIdrRef.rate).toLocaleString("id-ID")}/USD`
    : `kurs ref. Rp ${Math.round(usdIdrRef.rate).toLocaleString("id-ID")}/USD`;

  if (kind === "idr" && isIdxStockSymbol(state.symbol)) {
    const riskPerLotRp = slDist * 100;
    const maxLots = Math.floor(maxLossRp / riskPerLotRp);
    const estCost = maxLots * 100 * a.entryPrice;
    if (maxLots < 1) {
      outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • <strong style="color:#fb7185;">⚠️ 1 lot (100 lbr) butuh risiko ~Rp ${Math.round(riskPerLotRp).toLocaleString("id-ID")}</strong> — melebihi batas risiko modalmu.`;
      return;
    }
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Maks <strong style="color:#34d399;">${maxLots} Lot</strong> (${(maxLots * 100).toLocaleString("id-ID")} lembar, nilai ~Rp ${Math.round(estCost).toLocaleString("id-ID")}). <span style="color:#94a3b8;display:block;margin-top:2px;">Belum termasuk fee broker sekuritas.</span>`;
    return;
  }

  if (kind === "forex" || kind === "forex_jpy") {
    const pair = state.symbol.replace("=X", "").toUpperCase();
    const quoteCur = pair.length === 6 ? pair.slice(3, 6) : "USD";
    const pipSize = kind === "forex_jpy" ? 0.01 : 0.0001;
    const pips = slDist / pipSize;

    let pipValUsdPerStdLot = 0;
    let extraNote = "";
    if (quoteCur === "USD") {
      pipValUsdPerStdLot = 10;
    } else if (quoteCur === "JPY") {
      const usdJpyRef = getReferenceRateFromBoard("USDJPY=X", 150);
      pipValUsdPerStdLot = 1000 / usdJpyRef.rate;
      extraNote = usdJpyRef.isApprox ? `, asumsi USDJPY ~${usdJpyRef.rate}` : "";
    } else {
      outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Jarak SL: <strong>${pips.toFixed(1)} pip</strong>. <span style="color:#facc15;">Pasangan ${escapeHtml(quoteCur)} memakai nilai pip silang — cek kalkulator resmi brokermu.</span>`;
      return;
    }

    const riskPer001LotRp = pips * (pipValUsdPerStdLot * 0.01) * usdIdrRef.rate;
    const rawLot = (maxLossRp / riskPer001LotRp) * 0.01;
    const safeLot = Math.floor(rawLot * 100) / 100;

    if (safeLot < 0.01) {
      outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> (SL ${pips.toFixed(1)} pip) • <strong style="color:#fb7185;">⚠️ 0.01 lot sudah berisiko ~Rp ${Math.round(riskPer001LotRp).toLocaleString("id-ID")}</strong> — melebihi anggaran risikomu.`;
      return;
    }
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Estimasi <strong style="color:#34d399;">${safeLot.toFixed(2)} Lot</strong> (SL ~${pips.toFixed(1)} pip, kontrak standar 100k unit; ${kursNote}${extraNote}). <span style="color:#94a3b8;display:block;margin-top:2px;">Cek ulang spread, swap & spesifikasi akun Cent/Standard brokermu.</span>`;
    return;
  }

  if (state.symbol === "GC=F") {
    // Kontrak standar emas FX umumnya 100 oz ($1 gerak = $100 per 1.00 lot, $1 per 0.01 lot)
    const riskPer001LotRp = slDist * 1 * usdIdrRef.rate;
    const rawLot = (maxLossRp / riskPer001LotRp) * 0.01;
    const safeLot = Math.floor(rawLot * 100) / 100;
    if (safeLot < 0.01) {
      outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> (SL $${slDist.toFixed(2)}) • <strong style="color:#fb7185;">⚠️ 0.01 lot emas (1 oz) berisiko ~Rp ${Math.round(riskPer001LotRp).toLocaleString("id-ID")}</strong> — melebihi batas risikomu.`;
      return;
    }
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Estimasi <strong style="color:#34d399;">${safeLot.toFixed(2)} Lot</strong> (asumsi kontrak 100 oz; SL $${slDist.toFixed(2)}; ${kursNote}). <span style="color:#94a3b8;display:block;margin-top:2px;">Harga grafik memakai proxy PAXG/USDT — cek XAU/USD broker dulu.</span>`;
    return;
  }

  if (kind === "crypto") {
    const posSizeRp = maxLossRp / slPct;
    const posSizeUsd = posSizeRp / usdIdrRef.rate;
    const units = posSizeUsd / a.entryPrice;
    const unitDec = units < 0.01 ? 5 : units < 1 ? 4 : 2;
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> • Spot maks <strong style="color:#34d399;">~Rp ${Math.round(posSizeRp).toLocaleString("id-ID")}</strong> (~$${posSizeUsd.toFixed(2)} / ${units.toFixed(unitDec)} unit; ${kursNote}). <span style="color:#94a3b8;display:block;margin-top:2px;">Belum termasuk fee exchange & slippage.</span>`;
    return;
  }

  if (kind === "us_stock") {
    const maxLossUsd = maxLossRp / usdIdrRef.rate;
    const shares = maxLossUsd / slDist;
    const estCostUsd = shares * a.entryPrice;
    outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> (~$${maxLossUsd.toFixed(2)}) • Estimasi <strong style="color:#34d399;">${shares.toFixed(shares < 1 ? 3 : 2)} lembar</strong> (~$${estCostUsd.toFixed(2)}; ${kursNote}). <span style="color:#94a3b8;display:block;margin-top:2px;">Belum termasuk komisi & kurs konversi broker.</span>`;
    return;
  }

  outEl.innerHTML = `Batas rugi (${riskPct}%): <strong style="color:#fb7185;">Rp ${maxLossRp.toLocaleString("id-ID")}</strong> (jarak SL ${(slPct * 100).toFixed(2)}%). <span style="color:#facc15;">Ukuran kontrak indeks/komoditas berbeda tiap broker — cek kalkulator lot resmi brokermu.</span>`;
};

// =========================================================================
// 4. PUSAT INFORMASI PASAR 5 PILAR (BEBAS ANGKA MAKRO STATIS & SENTIMEN PALSU)
// =========================================================================
let cachedIntelNews = [];
let activeNewsTopic = "general";
let cachedSentiment = null;
let cachedPriceMovers = [];

function analyzeNewsImpactForBeginner(headline) {
  const h = String(headline || "").toLowerCase();

  const bullWords = [
    "naik", "menguat", "rekor", "laba", "dividen", "melonjak", "tumbuh",
    "positif", "borong", "ekspansi", "hijau", "rebound", "bullish", "pangkas suku bunga",
  ];
  const bearWords = [
    "turun", "melemah", "anjlok", "rugi", "koreksi", "merah", "tekanan", "jatuh",
    "bearish", "inflasi naik", "perang", "krisis", "jual bersih", "outflow",
  ];

  const isBull = bullWords.some((w) => h.includes(w));
  const isBear = bearWords.some((w) => h.includes(w));

  if (isBull && !isBear) {
    return {
      badge: "🟢 Nada Positif (Kata Kunci)",
      badgeBg: "rgba(16,185,129,0.18)",
      badgeCol: "#34d399",
      plainMeaning: "Judul memuat kata bernada positif. Ini filter kata kunci otomatis (bukan analisis AI) — tetap baca isi berita sumber aslinya.",
    };
  }
  if (isBear && !isBull) {
    return {
      badge: "🔴 Nada Waspada (Kata Kunci)",
      badgeBg: "rgba(244,63,94,0.18)",
      badgeCol: "#fb7185",
      plainMeaning: "Judul memuat kata bernada tekanan/risiko. Ini filter kata kunci otomatis — cek konteks lengkapnya di artikel asli.",
    };
  }
  return {
    badge: "🟡 Info Umum",
    badgeBg: "rgba(234,179,8,0.16)",
    badgeCol: "#facc15",
    plainMeaning: "Berita informasi umum. Buka tautan sumber asli untuk melihat tanggal terbit dan rincian lengkap.",
  };
}

window.speakSingleNewsItem = function (idx) {
  const item = cachedIntelNews[idx];
  if (!item || typeof window.speakFullVoiceBriefing !== "function") return;
  const user = state.userName || "Trader";
  const pubStr = item.publishedAtWib ? `terbit ${item.publishedAtWib}` : "dari daftar berita terbaru";
  const spoken = `Halo ${user}, berita dari ${item.source || "sumber pasar"}, ${pubStr}: ${item.headline}.`;
  window.speakFullVoiceBriefing(spoken, true);
};

window.switchNewsTopicCategory = async function (topicKey, btnEl) {
  activeNewsTopic = topicKey;
  document.querySelectorAll("#newsTopicFilterRow button").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  const box = document.getElementById("marketIntelBodyBox");
  if (box) {
    box.innerHTML = `<div style="font-size:12px;color:#facc15;padding:8px;">⏳ Mengambil berita 7 hari terakhir...</div>`;
  }
  await loadAllMarketIntelData(false);
};

window.selectMarketIntelTab = function (tabKey, btnEl) {
  state.activeIntelTab = tabKey;
  document.querySelectorAll("#marketIntelTabsRow button").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  renderMarketIntelContent();
};

window.jumpToFivePillars = function () {
  handleSidebarNav("pasar", document.querySelector('.nav-btn[data-target="pasar"]'));
  setTimeout(() => {
    document.getElementById("fivePillarsIntelSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 80);
};

async function loadAllMarketIntelData(forceFresh = false) {
  const newsKey = `${INTEL_CACHE_PREFIX}${activeNewsTopic}`;
  let needNewsFetch = true;
  let needSentFetch = true;

  if (!forceFresh) {
    try {
      const savedNews = JSON.parse(localStorage.getItem(newsKey) || "null");
      if (savedNews && Array.isArray(savedNews.data) && Date.now() - savedNews.ts < INTEL_CACHE_TTL_MS) {
        cachedIntelNews = savedNews.data;
        needNewsFetch = false;
      }
    } catch {}
    try {
      const savedSent = JSON.parse(localStorage.getItem(SENTIMENT_CACHE_KEY) || "null");
      if (
        savedSent &&
        savedSent.data &&
        savedSent.data.available !== false &&
        !savedSent.data.fallback &&
        Number.isFinite(Number(savedSent.data.score)) &&
        Date.now() - savedSent.ts < INTEL_CACHE_TTL_MS
      ) {
        cachedSentiment = savedSent.data;
        needSentFetch = false;
      }
    } catch {}
  }

  if (needNewsFetch || needSentFetch) {
    try {
      const tasks = [];
      if (needNewsFetch) {
        tasks.push(
          fetch(`/api/market?type=news&category=${encodeURIComponent(activeNewsTopic)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((n) => {
              if (Array.isArray(n)) {
                cachedIntelNews = n;
                if (n.length) localStorage.setItem(newsKey, JSON.stringify({ ts: Date.now(), data: n }));
              }
            })
            .catch(() => {})
        );
      }
      if (needSentFetch) {
        tasks.push(
          fetch("/api/market?type=sentiment")
            .then((r) => (r.ok ? r.json() : null))
            .then((s) => {
              if (s && s.available !== false && !s.fallback && Number.isFinite(Number(s.score))) {
                cachedSentiment = s;
                localStorage.setItem(SENTIMENT_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: s }));
              } else {
                cachedSentiment = null;
              }
            })
            .catch(() => {
              cachedSentiment = null;
            })
        );
      }
      await Promise.allSettled(tasks);
    } catch {}
  }

  renderMarketIntelContent();
}

function renderMarketIntelContent() {
  const box = document.getElementById("marketIntelBodyBox");
  if (!box) return;

  const tab = state.activeIntelTab;
  const wib = window.getAccurateWibDateParts();

  if (tab === "data") {
    box.innerHTML = `
      <div style="padding:9px 11px;border-radius:11px;background:rgba(250,204,21,0.1);border:1px solid rgba(250,204,21,0.3);font-size:11.5px;color:#fef08a;line-height:1.45;">
        ⚠️ <strong>Belum Tersambung Feed Otomatis:</strong> Agar tidak menampilkan angka lama yang dicap tanggal hari ini, RadarAI tidak menulis angka CPI/NFP/GDP statis. Cek rilis terbaru langsung dari sumber resmi di bawah:
      </div>
      <div class="econ-item">
        <strong style="font-size:12px;color:#fff;display:block;margin-bottom:3px;">🇺🇸 US CPI (Inflasi) & NFP (Tenaga Kerja)</strong>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px;">Laporan bulanan AS yang sering memicu volatilitas tinggi pada Dolar AS, Emas (XAU/USD), dan saham global.</div>
        <a href="https://www.bls.gov/" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#34d399;font-weight:800;text-decoration:none;">Buka Bureau of Labor Statistics (bls.gov) ↗</a>
      </div>
      <div class="econ-item">
        <strong style="font-size:12px;color:#fff;display:block;margin-bottom:3px;">🇮🇩 Inflasi & Pertumbuhan Ekonomi RI</strong>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px;">Data resmi makro Indonesia yang berpengaruh pada sektor perbankan (BBCA, BBRI, BMRI) dan nilai Rupiah.</div>
        <a href="https://www.bps.go.id/" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#34d399;font-weight:800;text-decoration:none;">Buka Badan Pusat Statistik (bps.go.id) ↗</a>
      </div>
      <div class="econ-item">
        <strong style="font-size:12px;color:#fff;display:block;margin-bottom:3px;">🗓️ Kalender Jadwal Rilis Harian</strong>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px;">Lihat jam rilis berita berdampak tinggi (*high-impact*) sebelum membuka posisi trading.</div>
        <a href="https://www.forexfactory.com/calendar" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#38bdf8;font-weight:800;text-decoration:none;">Buka Forex Factory Calendar ↗</a>
      </div>
    `;
    return;
  }

  if (tab === "berita") {
    const guideHtml = `
      <div style="padding:9px 11px;border-radius:11px;background:rgba(234,179,8,0.12);border:1px solid rgba(234,179,8,0.3);font-size:11.5px;color:#fef08a;line-height:1.45;">
        📰 <strong>Berita Pasar (7 Hari Terakhir — Google News RSS):</strong> Tanggal terbit tercantum di tiap berita. Label positif/waspada memakai filter kata kunci sederhana, bukan AI.
      </div>
      <div id="newsTopicFilterRow" class="chart-overlay-pills" style="padding:2px 0 4px;">
        <button type="button" class="ov-pill ${activeNewsTopic === "general" ? "active" : ""}" style="font-size:10.5px;" onclick="switchNewsTopicCategory('general', this)">🏢 Saham IDX</button>
        <button type="button" class="ov-pill ${activeNewsTopic === "forex" ? "active" : ""}" style="font-size:10.5px;" onclick="switchNewsTopicCategory('forex', this)">🥇 Emas & Kurs</button>
        <button type="button" class="ov-pill ${activeNewsTopic === "crypto" ? "active" : ""}" style="font-size:10.5px;" onclick="switchNewsTopicCategory('crypto', this)">🪙 Kripto</button>
      </div>
    `;

    if (!cachedIntelNews.length) {
      box.innerHTML =
        guideHtml +
        `<div style="font-size:12px;color:#94a3b8;padding:6px;">Belum ada berita terbaru yang berhasil dimuat. Coba ganti topik atau segarkan beberapa saat lagi.</div>`;
      return;
    }

    const newsCardsHtml = cachedIntelNews
      .slice(0, 6)
      .map((n, idx) => {
        const impact = analyzeNewsImpactForBeginner(n.headline);
        const pubTime = n.publishedAtWib || (n.publishedAt ? window.getAccurateWibDateParts(Date.parse(n.publishedAt)).fullBadge : "");
        const safeUrl = validateSafeHttpUrl(n.url);
        return `
          <div class="econ-item">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
              <span style="font-size:10px;padding:2px 8px;border-radius:999px;background:${impact.badgeBg};color:${impact.badgeCol};font-weight:800;">
                ${impact.badge}
              </span>
              <span style="font-size:10px;color:#94a3b8;font-weight:700;">${escapeHtml(n.source || "Berita Pasar")}${pubTime ? ` • ${escapeHtml(pubTime)}` : ""}</span>
            </div>

            <div style="font-size:12.5px;font-weight:700;line-height:1.45;color:#ffffff;margin-bottom:6px;">
              ${escapeHtml(n.headline)}
            </div>

            <div style="padding:7px 9px;border-radius:9px;background:#08090e;border:1px solid rgba(255,255,255,0.07);font-size:11px;color:#cbd5e1;line-height:1.45;margin-bottom:7px;">
              💡 ${impact.plainMeaning}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <button type="button" onclick="speakSingleNewsItem(${idx})" class="copy-sig-btn" style="font-size:10.5px!important;color:#facc15;">
                🔊 Bacakan
              </button>
              <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#34d399;font-weight:800;text-decoration:none;">
                Sumber Asli ↗
              </a>
            </div>
          </div>`;
      })
      .join("");

    box.innerHTML = guideHtml + newsCardsHtml;
    return;
  }

  if (tab === "bunga") {
    box.innerHTML = `
      <div style="padding:9px 11px;border-radius:11px;background:rgba(250,204,21,0.1);border:1px solid rgba(250,204,21,0.3);font-size:11.5px;color:#fef08a;line-height:1.45;">
        ⚠️ <strong>Belum Tersambung Feed Otomatis:</strong> Suku bunga bank sentral berubah sesuai keputusan rapat. RadarAI tidak memasang angka tetap — cek suku bunga resmi terkini langsung di situs bank sentral:
      </div>
      <div class="econ-item">
        <strong style="font-size:12px;color:#fff;display:block;margin-bottom:3px;">🏦 The Fed (FOMC — Amerika Serikat)</strong>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px;">Suku bunga acuan USD. Umumnya memengaruhi imbal hasil obligasi AS, Emas (XAU/USD), Forex, dan aset berisiko.</div>
        <a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#34d399;font-weight:800;text-decoration:none;">Jadwal & Keputusan FOMC (federalreserve.gov) ↗</a>
      </div>
      <div class="econ-item">
        <strong style="font-size:12px;color:#fff;display:block;margin-bottom:3px;">🇮🇩 Bank Indonesia (BI-Rate)</strong>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px;">Suku bunga acuan Indonesia yang memengaruhi perbankan IDX dan nilai tukar Rupiah.</div>
        <a href="https://www.bi.go.id/" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#34d399;font-weight:800;text-decoration:none;">Situs Resmi Bank Indonesia (bi.go.id) ↗</a>
      </div>
      <div class="econ-item">
        <strong style="font-size:12px;color:#fff;display:block;margin-bottom:3px;">🇪🇺 European Central Bank (ECB)</strong>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin-bottom:6px;">Keputusan suku bunga Zona Euro yang sering menggerakkan pasangan EUR/USD.</div>
        <a href="https://www.ecb.europa.eu/" target="_blank" rel="noopener noreferrer" style="font-size:11px;color:#34d399;font-weight:800;text-decoration:none;">Situs Resmi ECB (ecb.europa.eu) ↗</a>
      </div>
    `;
    return;
  }

  if (tab === "harga") {
    const guideHtml = `
      <div style="padding:9px 11px;border-radius:11px;background:rgba(56,189,248,0.1);border:1px solid rgba(56,189,248,0.28);font-size:11.5px;color:#e2e8f0;line-height:1.45;">
        📈 <strong>Ringkasan Pergerakan (${wib.fullBadge}):</strong> Warna <strong style="color:#34d399;">hijau (+)</strong> naik dibanding penutupan sebelumnya, <strong style="color:#fb7185;">merah (-)</strong> turun.
      </div>
    `;
    if (!cachedPriceMovers.length) {
      box.innerHTML = guideHtml + `<div style="font-size:12px;color:#94a3b8;padding:6px;">Memuat ringkasan pergerakan harga harian...</div>`;
      return;
    }
    box.innerHTML =
      guideHtml +
      cachedPriceMovers
        .slice(0, 6)
        .map((r) => {
          const up = r.chg >= 0;
          const badgeInfo = getCategoryExplainBadge(r.cat, r.symbol);
          return `
            <div onclick="selectQuoteInstrument('${r.symbol}', '${escapeHtml(r.label)}', '${r.cat}', '${r.cur}')" class="econ-item" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
              <div>
                <strong style="font-size:12.5px;color:#fff;">${r.code} — ${escapeHtml(r.label)}</strong>
                <span style="display:block;font-size:10px;color:#94a3b8;">${badgeInfo.label}</span>
              </div>
              <div style="text-align:right;">
                <strong class="mono-num" style="font-size:12.5px;color:#fff;display:block;">${r.price > 0 ? formatAssetPrice(r.price, r.cur, r.symbol) : "-"}</strong>
                <span style="font-size:11px;font-weight:800;color:${up ? "#34d399" : "#fb7185"};">${up ? "▲ +" : "▼ "}${r.chg.toFixed(2)}%</span>
              </div>
            </div>`;
        })
        .join("");
    return;
  }

  if (tab === "sentimen") {
    if (!cachedSentiment || !Number.isFinite(Number(cachedSentiment.score))) {
      box.innerHTML = `
        <div class="econ-item">
          <strong style="font-size:12.5px;color:#facc15;display:block;margin-bottom:4px;">Sentimen Kripto Sementara Tidak Tersedia</strong>
          <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;">
            Sumber <em>Alternative.me — Crypto Fear & Greed Index</em> gagal dimuat atau belum merespons. Tidak ada angka cadangan/karangan yang ditampilkan.
          </div>
        </div>
      `;
      return;
    }

    const score = Math.round(Number(cachedSentiment.score));
    const barColor = score >= 65 ? "#facc15" : score <= 35 ? "#34d399" : "#38bdf8";
    const updStamp = cachedSentiment.updatedAt
      ? window.getAccurateWibDateParts(Number(cachedSentiment.updatedAt)).fullBadge
      : "-";

    box.innerHTML = `
      <div style="padding:9px 11px;border-radius:11px;background:rgba(56,189,248,0.1);border:1px solid rgba(56,189,248,0.28);font-size:11.5px;color:#e2e8f0;line-height:1.45;">
        🧭 <strong>Khusus Pasar Kripto:</strong> Data berasal dari <em>Alternative.me — Crypto Fear & Greed Index</em>. Indeks ini <strong>tidak berlaku untuk saham IDX, saham AS, atau Forex</strong>.
      </div>
      <div class="econ-item">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:12.5px;color:#fff;">Skor Sentimen Kripto</strong>
          <strong class="mono-num" style="font-size:14px;color:${barColor};">${score} / 100</strong>
        </div>
        <div class="meter-track" style="margin-bottom:8px;">
          <div class="meter-fill" style="width:${score}%;background:${barColor};"></div>
        </div>
        <div style="font-size:12px;color:#facc15;font-weight:700;margin-bottom:3px;">${escapeHtml(cachedSentiment.label || "")}</div>
        <div style="font-size:10.5px;color:#94a3b8;margin-bottom:6px;">Update sumber: ${escapeHtml(updStamp)}</div>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.5;">
          • <strong>0–25 (Extreme Fear):</strong> Tekanan jual & ketakutan tinggi di kripto.<br/>
          • <strong>45–55 (Netral):</strong> Relatif seimbang.<br/>
          • <strong>75–100 (Extreme Greed):</strong> Antusiasme tinggi, rawan aksi ambil untung.
        </div>
      </div>
    `;
  }
}

// =========================================================================
// 5. GRAFIK FULLSCREEN + PRESISI DESIMAL + SUB-CHART RSI
// =========================================================================
function applyChartSeriesPriceFormat(symbol, cur, samplePrice = 0) {
  const pf = getChartPriceFormat(symbol, cur, samplePrice);
  [candleSeries, barSeries, lineSeries, areaSeries].forEach((s) => {
    if (s) {
      try { s.applyOptions({ priceFormat: pf }); } catch {}
    }
  });
}

function resizeChartsToContainer() {
  const container = document.getElementById("tv-chart");
  const isFs = document.body.classList.contains("chart-is-fullscreen");
  if (container && chart) {
    const h = isFs ? Math.max(260, window.innerHeight - 125) : window.innerWidth < 768 ? 315 : 410;
    const w = container.clientWidth;
    if (w > 0) chart.applyOptions({ width: w, height: h });
  }
  const rsiEl = document.getElementById("tv-rsi-chart");
  if (rsiEl && rsiEl.clientWidth > 0 && rsiChart) {
    rsiChart.applyOptions({ width: rsiEl.clientWidth, height: 115 });
  }
  if (typeof renderAllChartDrawingsSvg === "function") {
    requestAnimationFrame(renderAllChartDrawingsSvg);
  }
}

window.toggleChartFullscreen = function () {
  const wrapper = document.getElementById("chartWrapper");
  if (!wrapper) return;
  const active = document.body.classList.toggle("chart-is-fullscreen");

  if (active && wrapper.requestFullscreen && window.innerWidth >= 768) {
    wrapper.requestFullscreen().catch(() => {});
  } else if (!active && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }

  setTimeout(() => {
    resizeChartsToContainer();
    showRecentBars();
  }, 60);
};

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && document.body.classList.contains("chart-is-fullscreen")) {
    document.body.classList.remove("chart-is-fullscreen");
    setTimeout(() => {
      resizeChartsToContainer();
      showRecentBars();
    }, 60);
  }
});

function initChart() {
  const container = document.getElementById("tv-chart");
  if (!container || !window.LightweightCharts) return;

  chart = LightweightCharts.createChart(container, {
    width: container.clientWidth || 340,
    height: window.innerWidth < 768 ? 315 : 410,
    layout: {
      background: { type: "solid", color: "#090a0f" },
      textColor: "#94a3b8",
      fontFamily: "'JetBrains Mono', monospace",
    },
    localization: {
      locale: "id-ID",
      timeFormatter: formatWibCrosshairTooltip,
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.04)" },
      horzLines: { color: "rgba(255, 255, 255, 0.04)" },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    rightPriceScale: {
      borderColor: "rgba(234, 179, 8, 0.22)",
      autoScale: true,
      scaleMargins: { top: 0.1, bottom: 0.16 },
    },
    timeScale: {
      borderColor: "rgba(234, 179, 8, 0.22)",
      timeVisible: true,
      secondsVisible: true,
      rightOffset: 10,
      barSpacing: window.innerWidth < 768 ? 8 : 10,
      minBarSpacing: 2.5,
      tickMarkFormatter: formatWibChartAxisTick,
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

  barSeries = chart.addBarSeries({ upColor: "#10b981", downColor: "#f43f5e", visible: false });
  lineSeries = chart.addLineSeries({ color: "#facc15", lineWidth: 2.2, visible: false });
  areaSeries = chart.addAreaSeries({
    topColor: "rgba(234, 179, 8, 0.35)",
    bottomColor: "rgba(234, 179, 8, 0.0)",
    lineColor: "#facc15",
    lineWidth: 2,
    visible: false,
  });

  ema9Series = chart.addLineSeries({ color: "#38bdf8", lineWidth: 1.6, priceLineVisible: false, lastValueVisible: false });
  ema21Series = chart.addLineSeries({ color: "#facc15", lineWidth: 1.8, priceLineVisible: false, lastValueVisible: false });
  volumeSeries = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "" });
  volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

  initRsiSubChartBelowCandles();
  attachInfiniteHistoryScroll();
  if (typeof initChartDrawingAndIndicators === "function") initChartDrawingAndIndicators();

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => resizeChartsToContainer()).observe(container);
  }
}

function initRsiSubChartBelowCandles() {
  const rsiEl = document.getElementById("tv-rsi-chart");
  if (!rsiEl || !window.LightweightCharts) return;

  rsiChart = LightweightCharts.createChart(rsiEl, {
    width: rsiEl.clientWidth || 320,
    height: 115,
    layout: {
      background: { type: "solid", color: "#090a0f" },
      textColor: "#94a3b8",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 10,
    },
    localization: { locale: "id-ID", timeFormatter: formatWibCrosshairTooltip },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.04)" },
      horzLines: { color: "rgba(255, 255, 255, 0.04)" },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    rightPriceScale: {
      borderColor: "rgba(234, 179, 8, 0.22)",
      autoScale: true,
      scaleMargins: { top: 0.08, bottom: 0.08 },
    },
    timeScale: {
      borderColor: "rgba(234, 179, 8, 0.22)",
      timeVisible: true,
      secondsVisible: true,
      rightOffset: 10,
      tickMarkFormatter: formatWibChartAxisTick,
    },
  });

  rsiLineSeries = rsiChart.addLineSeries({
    color: "#38bdf8",
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: true,
    autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
  });

  rsiLineSeries.createPriceLine({ price: 70, color: "rgba(244, 63, 94, 0.75)", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: "70" });
  rsiLineSeries.createPriceLine({ price: 50, color: "rgba(148, 163, 184, 0.35)", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, axisLabelVisible: false, title: "" });
  rsiLineSeries.createPriceLine({ price: 30, color: "rgba(16, 185, 129, 0.75)", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: "30" });

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (rsiEl.clientWidth > 0 && rsiChart) {
        rsiChart.applyOptions({ width: rsiEl.clientWidth, height: 115 });
        if (state.lastCandles.length) {
          updateRsiPanelDisplay(state.lastCandles, false);
          syncRsiVisibleRangeToMainChart();
        }
      }
    }).observe(rsiEl);
  }

  if (chart) {
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (isSyncingTimeScale || !range || !rsiChart) return;
      isSyncingTimeScale = true;
      try { syncRsiVisibleRangeToMainChart(range); } catch {}
      isSyncingTimeScale = false;
    });

    rsiChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (isSyncingTimeScale || !range || !chart) return;
      isSyncingTimeScale = true;
      try {
        const offset = state.rsiPeriod || 3;
        chart.timeScale().setVisibleLogicalRange({ from: range.from + offset, to: range.to + offset });
      } catch {}
      isSyncingTimeScale = false;
    });
  }
}

function syncRsiVisibleRangeToMainChart(mainRange = null) {
  if (!chart || !rsiChart) return;
  const r = mainRange || chart.timeScale().getVisibleLogicalRange();
  if (!r) return;
  const offset = state.rsiPeriod || 3;
  rsiChart.timeScale().setVisibleLogicalRange({ from: r.from - offset, to: r.to - offset });
}

function computeWilderRsiSeries(candles, period = 3) {
  if (!candles || candles.length <= period) return [];
  const res = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgG = gains / period;
  let avgL = losses / period;
  const firstRsi = avgL === 0 ? (avgG === 0 ? 50 : 100) : 100 - 100 / (1 + avgG / avgL);
  res.push({ time: candles[period].time, value: +firstRsi.toFixed(2) });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgG = (avgG * (period - 1) + g) / period;
    avgL = (avgL * (period - 1) + l) / period;
    const val = avgL === 0 ? (avgG === 0 ? 50 : 100) : 100 - 100 / (1 + avgG / avgL);
    res.push({ time: candles[i].time, value: +val.toFixed(2) });
  }
  return res;
}

function updateRsiPanelDisplay(candles, liveOnlyLastPoint = false) {
  if (!rsiLineSeries || !candles || candles.length <= state.rsiPeriod) return;
  const rsiEl = document.getElementById("tv-rsi-chart");
  if (rsiEl && rsiEl.clientWidth > 0 && rsiChart) {
    rsiChart.applyOptions({ width: rsiEl.clientWidth, height: 115 });
  }

  const rsiData = computeWilderRsiSeries(candles, state.rsiPeriod);
  if (!rsiData.length) return;

  if (liveOnlyLastPoint) {
    try { rsiLineSeries.update(rsiData[rsiData.length - 1]); } catch { rsiLineSeries.setData(rsiData); }
  } else {
    rsiLineSeries.setData(rsiData);
    syncRsiVisibleRangeToMainChart();
  }

  const latestVal = rsiData[rsiData.length - 1].value;
  const titleEl = document.getElementById("rsiPanelTitleLabel");
  const badgeEl = document.getElementById("rsiZoneStatusBadge");

  if (titleEl) {
    titleEl.textContent = `RSI(${state.rsiPeriod}) ${latestVal.toFixed(2)}`;
    titleEl.style.color = latestVal >= 70 ? "#fb7185" : latestVal <= 30 ? "#34d399" : "#38bdf8";
  }
  if (badgeEl) {
    if (latestVal >= 70) {
      badgeEl.textContent = "Jenuh Beli (≥70)";
      badgeEl.style.color = "#fb7185";
    } else if (latestVal <= 30) {
      badgeEl.textContent = "Jenuh Jual (≤30)";
      badgeEl.style.color = "#34d399";
    } else {
      badgeEl.textContent = "Area Normal";
      badgeEl.style.color = "#facc15";
    }
  }
}

window.setRsiPeriod = function (period, btnEl) {
  state.rsiPeriod = Number(period) || 3;
  document.querySelectorAll("#btnRsi3, #btnRsi14").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  if (state.lastCandles.length) {
    updateRsiPanelDisplay(state.lastCandles, false);
    showRecentBars();
  }
};

function computeHeikinAshi(candles) {
  if (!candles || !candles.length) return [];
  const ha = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2;
    ha.push({ time: c.time, open: haOpen, high: Math.max(c.high, haOpen, haClose), low: Math.min(c.low, haOpen, haClose), close: haClose });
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
  if (state.lastCandles.length) syncAllChartSeriesData(state.lastCandles);
};

function syncAllChartSeriesData(candles) {
  const ohlc = candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
  const lineData = candles.map((c) => ({ time: c.time, value: c.close }));
  if (candleSeries) candleSeries.setData(state.chartType === "heikin" ? computeHeikinAshi(candles) : ohlc);
  if (barSeries) barSeries.setData(ohlc);
  if (lineSeries) lineSeries.setData(lineData);
  if (areaSeries) areaSeries.setData(lineData);
}

window.showRecentBars = function (customBars) {
  if (!chart || !state.lastCandles.length) return;
  const n = state.lastCandles.length;
  const isFs = document.body.classList.contains("chart-is-fullscreen");
  const visibleCount = customBars || (isFs ? 70 : window.innerWidth < 768 ? 42 : 75);
  const range = { from: Math.max(0, n - visibleCount), to: n + 12 };
  chart.timeScale().setVisibleLogicalRange(range);
  syncRsiVisibleRangeToMainChart(range);
  if (typeof renderAllChartDrawingsSvg === "function") requestAnimationFrame(renderAllChartDrawingsSvg);
};

function attachInfiniteHistoryScroll() {
  if (!chart) return;
  chart.timeScale().subscribeVisibleLogicalRangeChange(async (range) => {
    if (!range || historyLoading || !state.lastCandles.length) return;
    if (range.from > 45 || state.lastCandles.length > 6000) return;

    const key = `${state.symbol}_${state.timeframe}`;
    if (historyExhausted.has(key)) return;
    const binancePair = state.symbol.endsWith("USDT") ? state.symbol : state.symbol === "GC=F" ? "PAXGUSDT" : null;
    if (!binancePair) {
      historyExhausted.add(key);
      return;
    }

    historyLoading = true;
    const statusBadge = document.getElementById("apiStatusBadge");
    if (statusBadge) statusBadge.textContent = "⏳ Memuat riwayat lama...";
    try {
      const oldestSec = state.lastCandles[0].time;
      const apiTf = state.timeframe === "1s" ? "1s" : state.timeframe;
      const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${binancePair}&interval=${apiTf}&limit=1000&endTime=${oldestSec * 1000 - 1}`);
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
          open: parseFloat(r[1]), high: parseFloat(r[2]), low: parseFloat(r[3]), close: parseFloat(r[4]), volume: parseFloat(r[5]),
        }))
      );
      if (older.length > 0) {
        const beforeRange = chart.timeScale().getVisibleLogicalRange();
        const merged = normalizeCandles([...older, ...state.lastCandles]);
        const addedCount = merged.length - state.lastCandles.length;
        state.lastCandles = merged;
        syncAllChartSeriesData(merged);
        renderChartOverlays(merged);
        if (typeof updateBollingerBandsOnChart === "function") updateBollingerBandsOnChart(merged);
        updateRsiPanelDisplay(merged, false);
        if (typeof runMlPredictionAndRender === "function") runMlPredictionAndRender();
        if (beforeRange && addedCount > 0) {
          const newRange = { from: beforeRange.from + addedCount, to: beforeRange.to + addedCount };
          chart.timeScale().setVisibleLogicalRange(newRange);
          syncRsiVisibleRangeToMainChart(newRange);
        }
      }
    } catch {} finally {
      historyLoading = false;
      updateChartStatusBadge();
    }
  });
}

// =========================================================================
// 6. STREAMING REAL-TIME (KRIPTO WS + NON-KRIPTO REST 15s SINKRON SERVER)
// =========================================================================
function stopAllLiveStreams() {
  if (liveStreamWs) { try { liveStreamWs.onclose = null; liveStreamWs.close(); } catch {} liveStreamWs = null; }
  if (perSecondPollTimer) { clearInterval(perSecondPollTimer); perSecondPollTimer = null; }
}

function updateLivePriceAndPctDom(newPrice, oldClose = 0) {
  const priceFmt = formatAssetPrice(newPrice, state.currency, state.symbol);
  const priceEl = document.getElementById("livePrice");
  const fsPriceEl = document.getElementById("fsLivePriceLabel");
  if (fsPriceEl) fsPriceEl.textContent = `${state.assetName} • ${priceFmt}`;

  if (priceEl) {
    priceEl.textContent = priceFmt;
    if (oldClose > 0 && newPrice > oldClose) priceEl.style.color = "#34d399";
    else if (oldClose > 0 && newPrice < oldClose) priceEl.style.color = "#fb7185";
    clearTimeout(priceEl._flash);
    priceEl._flash = setTimeout(() => { priceEl.style.color = "#ffffff"; }, 300);
  }

  const heroPrice = document.getElementById("heroCardPrice");
  if (heroPrice && state.symbol === (heroPrice.dataset.symbol || state.symbol)) {
    heroPrice.textContent = priceFmt;
  }

  if (state.lastPrevClose > 0) {
    const pct = ((newPrice - state.lastPrevClose) / state.lastPrevClose) * 100;
    const chgText = formatChangePctText(pct, state.lastIsIntradayChange, state.lastIsDailyFallback ? "1d" : state.timeframe);
    const changeEl = document.getElementById("priceChange");
    if (changeEl) {
      changeEl.textContent = chgText;
      changeEl.className = `change-pill ${pct >= 0 ? "positive" : "negative"}`;
    }
    const heroChg = document.getElementById("heroCardChange");
    if (heroChg && state.symbol === (heroPrice?.dataset.symbol || state.symbol)) {
      heroChg.textContent = chgText;
      heroChg.style.color = pct >= 0 ? "#34d399" : "#fb7185";
    }
  }
}

function applyIncomingLiveTick(newPrice, candleTimeSec = null, openP = null, highP = null, lowP = null, volP = null) {
  if (!state.lastCandles.length || !Number.isFinite(newPrice) || newPrice <= 0) return;

  const tfSec = TF_SECONDS_MAP[state.timeframe] || 60;
  const nowBucket = Math.floor(Math.floor(window.getSyncedServerNowMs() / 1000) / tfSec) * tfSec;
  const lastIdx = state.lastCandles.length - 1;
  const cur = { ...state.lastCandles[lastIdx] };
  const targetTime = candleTimeSec || (isBinanceStreamSymbol(state.symbol) ? nowBucket : cur.time);

  // Abaikan tick yang lebih lama dari lilin terbaru
  if (targetTime < cur.time) return;

  const oldClose = cur.close;

  if (targetTime > cur.time) {
    const freshCandle = {
      time: targetTime,
      open: openP || cur.close,
      high: Math.max(highP || newPrice, newPrice, openP || cur.close),
      low: Math.min(lowP || newPrice, newPrice, openP || cur.close),
      close: newPrice,
      volume: volP || 0,
    };
    state.lastCandles.push(freshCandle);
    state.lastCandleTime = targetTime;
    if (candleSeries) {
      if (state.chartType === "heikin") candleSeries.setData(computeHeikinAshi(state.lastCandles));
      else candleSeries.update(freshCandle);
    }
    if (barSeries) barSeries.update(freshCandle);
    if (lineSeries) lineSeries.update({ time: freshCandle.time, value: freshCandle.close });
    if (areaSeries) areaSeries.update({ time: freshCandle.time, value: freshCandle.close });
    if (state.showVolume && state.lastHasVolume && volumeSeries) {
      volumeSeries.update({ time: freshCandle.time, value: freshCandle.volume, color: "rgba(16,185,129,0.28)" });
    }
    if (typeof runMlPredictionAndRender === "function") runMlPredictionAndRender();
  } else {
    cur.close = newPrice;
    if (openP) cur.open = openP;
    cur.high = Math.max(cur.high, highP || newPrice, newPrice);
    cur.low = Math.min(cur.low, lowP || newPrice, newPrice);
    if (volP != null) cur.volume = volP;
    state.lastCandles[lastIdx] = cur;

    if (candleSeries) {
      if (state.chartType === "heikin") candleSeries.setData(computeHeikinAshi(state.lastCandles));
      else candleSeries.update({ time: cur.time, open: cur.open, high: cur.high, low: cur.low, close: cur.close });
    }
    if (barSeries) barSeries.update({ time: cur.time, open: cur.open, high: cur.high, low: cur.low, close: cur.close });
    if (lineSeries) lineSeries.update({ time: cur.time, value: cur.close });
    if (areaSeries) areaSeries.update({ time: cur.time, value: cur.close });
    if (state.showVolume && state.lastHasVolume && volumeSeries) {
      volumeSeries.update({ time: cur.time, value: cur.volume, color: cur.close >= cur.open ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)" });
    }
  }

  updateRsiPanelDisplay(state.lastCandles, true);
  updateLivePriceAndPctDom(newPrice, oldClose);
}

function startLiveFeedForActiveSymbol() {
  stopAllLiveStreams();
  if (document.hidden) return;
  const sym = state.symbol;
  const tf = state.timeframe;
  const wsPair = sym.endsWith("USDT") ? sym.toLowerCase() : sym === "GC=F" ? "paxgusdt" : null;

  if (wsPair) {
    const validTf = ["1s", "1m", "5m", "15m", "30m", "1h", "4h", "1d"].includes(tf) ? tf : "1m";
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
            applyIncomingLiveTick(parseFloat(k.c), Math.floor(k.t / 1000), parseFloat(k.o), parseFloat(k.h), parseFloat(k.l), parseFloat(k.v));
          } else if (stream.endsWith("@trade") && d.p) {
            applyIncomingLiveTick(parseFloat(d.p));
          }
        } catch {}
      };
      liveStreamWs.onclose = () => {
        liveStreamWs = null;
        if (state.symbol === sym && state.timeframe === tf && !document.hidden) {
          setTimeout(() => { if (!liveStreamWs && state.symbol === sym && !document.hidden) startLiveFeedForActiveSymbol(); }, 1500);
        }
      };
    } catch {}

    let busyCrypto = false;
    perSecondPollTimer = setInterval(async () => {
      if (document.hidden || state.symbol !== sym || busyCrypto) return;
      if (liveStreamWs && liveStreamWs.readyState === WebSocket.OPEN) return;
      busyCrypto = true;
      try {
        const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${wsPair.toUpperCase()}`);
        const j = await r.json();
        const p = parseFloat(j?.price);
        if (p > 0) applyIncomingLiveTick(p);
      } catch {} finally {
        busyCrypto = false;
      }
    }, 1500);
    return;
  }

  // Non-kripto (/api/stock): sinkronkan lilin asli dari server setiap 15 detik (saat sesi aktif)
  let stockTickBusy = false;
  const session = getMarketSessionInfo(sym);
  const pollDelayMs = session.open ? 15000 : 5 * 60 * 1000;
  perSecondPollTimer = setInterval(async () => {
    if (document.hidden || state.symbol !== sym || state.timeframe !== tf || stockTickBusy) return;
    if (!getMarketSessionInfo(sym).open) return;
    stockTickBusy = true;
    try {
      const apiTf = tf === "1s" ? "1m" : tf;
      const res = await fetch(`/api/stock?symbol=${encodeURIComponent(sym)}&interval=${encodeURIComponent(apiTf)}`);
      if (!res.ok || state.symbol !== sym || state.timeframe !== tf) return;
      const json = await res.json();
      if (!json?.ok) return;

      const liveP = Number(json.price || json.regularMarketPrice || 0);
      const serverCandles = normalizeCandles(json.candles || json.data || []);
      state.lastSource = json.source || state.lastSource;
      state.lastIsDailyFallback = Boolean(json.isDailyFallback);
      state.lastHasVolume = typeof json.hasVolume === "boolean" ? json.hasVolume : serverCandles.slice(-20).some((c) => c.volume > 0);
      state.lastIsIntradayChange = typeof json.isIntradayChange === "boolean" ? json.isIntradayChange : apiTf !== "1d";
      if (Number(json.previousClose) > 0) state.lastPrevClose = Number(json.previousClose);

      if (serverCandles.length >= 2) {
        const prevLast = state.lastCandles[state.lastCandles.length - 1];
        const prevCloseVal = prevLast ? prevLast.close : 0;
        let changed = false;

        for (const sc of serverCandles.slice(-4)) {
          const idx = state.lastCandles.findIndex((c) => c.time === sc.time);
          if (idx >= 0) {
            const cur = state.lastCandles[idx];
            if (cur.close !== sc.close || cur.high !== sc.high || cur.low !== sc.low || cur.open !== sc.open) {
              state.lastCandles[idx] = { ...sc };
              changed = true;
            }
          } else if (!prevLast || sc.time > prevLast.time) {
            state.lastCandles.push({ ...sc });
            changed = true;
          }
        }
        state.lastCandleTime = state.lastCandles[state.lastCandles.length - 1]?.time || state.lastCandleTime;
        if (changed) {
          syncAllChartSeriesData(state.lastCandles);
          renderChartOverlays(state.lastCandles);
          if (typeof updateBollingerBandsOnChart === "function") updateBollingerBandsOnChart(state.lastCandles);
          updateRsiPanelDisplay(state.lastCandles, false);
          renderAnalysisUI();
          if (typeof runMlPredictionAndRender === "function") runMlPredictionAndRender();
        }
        if (liveP > 0) updateLivePriceAndPctDom(liveP, prevCloseVal);
      } else if (liveP > 0) {
        applyIncomingLiveTick(liveP);
      }
      updateChartStatusBadge();
    } catch {} finally {
      stockTickBusy = false;
    }
  }, pollDelayMs);
}

function updateBoardRowLiveDom(symbol, price, chg, cur) {
  const up = chg >= 0;
  const deltaAbs = price > 0 ? Math.abs(price * (chg / 100)) : 0;
  const deltaFmt = formatSignedDelta(deltaAbs, cur, symbol, up);
  const priceFmt = formatAssetPrice(price, cur, symbol);

  document.querySelectorAll(`[data-board-price="${symbol}"]`).forEach((el) => {
    el.textContent = priceFmt;
  });
  const pctEl = document.querySelector(`[data-board-pct="${symbol}"]`);
  if (pctEl) {
    pctEl.textContent = `${deltaFmt ? `${deltaFmt} ` : ""}(${up ? "+" : ""}${chg.toFixed(2)}%)`;
    pctEl.style.color = up ? "#34d399" : "#fb7185";
  }
  const homePctEl = document.querySelector(`[data-home-fav-pct="${symbol}"]`);
  if (homePctEl) {
    homePctEl.textContent = `${up ? "+" : ""}${chg.toFixed(2)}%`;
    homePctEl.style.color = up ? "#34d399" : "#fb7185";
  }
}

function startBoardLiveMultiTicker() {
  if (!document.hidden && (!boardTickerWs || boardTickerWs.readyState > 1)) {
    try {
      boardTickerWs = new WebSocket("wss://data-stream.binance.vision/ws/!miniTicker@arr");
      boardTickerWs.onmessage = (ev) => {
        try {
          const list = JSON.parse(ev.data);
          if (!Array.isArray(list)) return;

          for (const t of list) {
            const bSym = t.s;
            const mappedSym = bSym === "PAXGUSDT" ? "GC=F" : bSym;
            const rowObj = allLoadedBoardRows.find((r) => r.symbol === mappedSym);
            if (!rowObj) continue;

            const lastP = parseFloat(t.c);
            const openP = parseFloat(t.o);
            if (!Number.isFinite(lastP) || lastP <= 0) continue;

            const pct = openP > 0 ? ((lastP - openP) / openP) * 100 : rowObj.chg;
            rowObj.price = lastP;
            rowObj.chg = pct;
            updateBoardRowLiveDom(mappedSym, lastP, pct, rowObj.cur);
          }
        } catch {}
      };
      boardTickerWs.onclose = () => {
        boardTickerWs = null;
        if (!document.hidden) setTimeout(startBoardLiveMultiTicker, 2000);
      };
    } catch {}
  }

  if (boardPollTimer) clearInterval(boardPollTimer);
  boardPollTimer = setInterval(async () => {
    if (document.hidden || !allLoadedBoardRows.length) return;
    const isMobilePasarHidden =
      window.innerWidth < 768 && !document.body.classList.contains("mobile-tab-pasar");
    if (isMobilePasarHidden) return;

    const nonCryptoOpen = allLoadedBoardRows.filter(
      (r) => r.cat !== "crypto" && r.symbol !== "GC=F" && isMarketCurrentlyTrading(r.symbol)
    );
    let updatedAny = false;
    for (const item of nonCryptoOpen.slice(0, 8)) {
      try {
        const d = await fetchUniversalCandles(item.symbol, "1d");
        if (d && d.price > 0) {
          item.price = d.price;
          item.chg = d.changePct;
          if (d.candles?.length) item.sparkCloses = d.candles.slice(-26).map((c) => c.close);
          updateBoardRowLiveDom(item.symbol, d.price, d.changePct, item.cur);
          updatedAny = true;
        }
      } catch {}
    }
    if (updatedAny) {
      try {
        localStorage.setItem(BOARD_CACHE_KEY, JSON.stringify({ ts: Date.now(), rows: allLoadedBoardRows }));
      } catch {}
    }
  }, 60000);
}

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
      volume: Math.max(0, Number(c.volume) || 0),
    });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

async function fetchUniversalCandles(symbol, tf, options = {}) {
  const forceFresh = Boolean(options.forceFresh);
  const cacheKey = `${symbol}_${tf}`;
  const isBinance = isBinanceStreamSymbol(symbol);
  const ttlMs = isBinance
    ? 10000
    : !isMarketCurrentlyTrading(symbol)
    ? 10 * 60 * 1000
    : tf === "1d"
    ? 2 * 60 * 1000
    : 15000;

  if (!forceFresh) {
    const cached = CANDLE_MEM_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.ts < ttlMs) return cloneCandleResult(cached.data);
  }

  if (IN_FLIGHT_FETCHES.has(cacheKey)) {
    const shared = await IN_FLIGHT_FETCHES.get(cacheKey);
    return cloneCandleResult(shared);
  }

  const reqPromise = (async () => {
    const binanceSym = symbol.endsWith("USDT") ? symbol : symbol === "GC=F" ? "PAXGUSDT" : null;
    if (binanceSym) {
      const validTf = ["1s", "1m", "5m", "15m", "30m", "1h", "4h", "1d"].includes(tf) ? tf : "1m";
      for (const host of ["https://data-api.binance.vision", "https://api1.binance.com"]) {
        try {
          const res = await fetch(`${host}/api/v3/klines?symbol=${binanceSym}&interval=${validTf}&limit=1000`);
          if (!res.ok) continue;
          const rows = await res.json();
          if (!Array.isArray(rows) || rows.length < 5) continue;
          const candles = normalizeCandles(
            rows.map((r) => ({
              time: Math.floor(Number(r[0]) / 1000),
              open: parseFloat(r[1]), high: parseFloat(r[2]), low: parseFloat(r[3]), close: parseFloat(r[4]), volume: parseFloat(r[5]),
            }))
          );
          const last = candles[candles.length - 1];
          const prev = candles[candles.length - 2];
          return {
            price: last.close,
            previousClose: prev.close,
            changePct: +(((last.close - prev.close) / prev.close) * 100).toFixed(3),
            source: symbol === "GC=F" ? "PAXG/USDT (Proxy Emas)" : "Binance Market Data",
            isDailyFallback: false,
            hasVolume: true,
            isIntradayChange: validTf !== "1d",
            lastCandleTime: last.time,
            candles,
          };
        } catch {}
      }
    }

    try {
      const apiTf = tf === "1s" ? "1m" : tf;
      const res = await fetch(`/api/stock?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(apiTf)}`);
      if (res.ok) {
        const json = await res.json();
        const liveP = Number(json.price || json.regularMarketPrice) || 0;
        const candles = normalizeCandles(json.candles || json.data || []);
        if (json.ok && candles.length >= 3 && liveP > 0) {
          const last = candles[candles.length - 1];
          const prevClose = Number(json.previousClose) || candles[candles.length - 2].close;
          const computedPct = prevClose > 0 ? ((liveP - prevClose) / prevClose) * 100 : 0;
          const hasVol =
            typeof json.hasVolume === "boolean"
              ? json.hasVolume
              : candles.slice(-20).filter((c) => c.volume > 0).length >= 3;
          return {
            price: liveP,
            previousClose: prevClose,
            changePct: Number.isFinite(computedPct) ? +computedPct.toFixed(4) : Number(json.changePercent ?? json.changePct) || 0,
            source: json.source || "Server Market Feed",
            isDailyFallback: Boolean(json.isDailyFallback),
            hasVolume: hasVol,
            isIntradayChange: typeof json.isIntradayChange === "boolean" ? json.isIntradayChange : apiTf !== "1d" && !json.isDailyFallback,
            lastCandleTime: Number(json.lastCandleTime) || last.time,
            candles,
          };
        }
      }
    } catch {}

    // Fallback klien Frankfurter Forex: jujur tanpa sumbu ±0.12% & tanpa volume palsu!
    if (symbol.endsWith("=X")) {
      try {
        const pair = symbol.replace("=X", "");
        const base = pair.slice(0, 3), quote = pair.slice(3, 6);
        const end = new Date(), start = new Date(Date.now() - 500 * 86400 * 1000);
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
              open: o,
              high: Math.max(o, val),
              low: Math.min(o, val),
              close: val,
              volume: 0,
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
            if (raw.length) {
              raw[raw.length - 1].close = r;
              raw[raw.length - 1].high = Math.max(raw[raw.length - 1].high, r);
              raw[raw.length - 1].low = Math.min(raw[raw.length - 1].low, r);
            }
          }
        }
        const candles = normalizeCandles(raw);
        if (candles.length >= 3 && spot > 0) {
          const last = candles[candles.length - 1];
          const p2 = candles[candles.length - 2].close;
          return {
            price: spot,
            previousClose: p2,
            changePct: +(((spot - p2) / p2) * 100).toFixed(3),
            source: tf === "1d" ? "Kurs Harian FX" : "Kurs Harian (Fallback)",
            isDailyFallback: tf !== "1d",
            hasVolume: false,
            isIntradayChange: false,
            lastCandleTime: last.time,
            candles,
          };
        }
      } catch {}
    }

    return null;
  })();

  IN_FLIGHT_FETCHES.set(cacheKey, reqPromise);
  try {
    const result = await reqPromise;
    if (result) CANDLE_MEM_CACHE.set(cacheKey, { ts: Date.now(), data: result });
    return cloneCandleResult(result);
  } finally {
    IN_FLIGHT_FETCHES.delete(cacheKey);
  }
}

async function loadMarketData() {
  stopAllLiveStreams();
  enforceValidTimeframeForAsset(state.symbol);

  const reqId = ++state.activeRequestId;
  const reqSymbol = state.symbol;
  const reqTf = state.timeframe;

  const badge = document.getElementById("apiStatusBadge");
  if (badge) {
    badge.textContent = "● Memuat data...";
    badge.className = "status-badge gold";
  }

  const catInfo = getCategoryExplainBadge(state.cat, state.symbol);
  const catBadgeEl = document.getElementById("assetCategoryExplainBadge");
  const catDescEl = document.getElementById("assetCategoryExplainDesc");
  if (catBadgeEl) catBadgeEl.textContent = catInfo.label;
  if (catDescEl) catDescEl.textContent = catInfo.desc;

  const data = await fetchUniversalCandles(reqSymbol, reqTf);
  // Abaikan respons lama jika pengguna sudah pindah aset/timeframe
  if (reqId !== state.activeRequestId || state.symbol !== reqSymbol || state.timeframe !== reqTf) return;

  if (data && data.candles.length >= 3) {
    applyChartData(data);
    startLiveFeedForActiveSymbol();
    return;
  }

  state.lastCandles = [];
  if (badge) {
    badge.textContent = "⚠️ Data Belum Tersedia";
    badge.className = "status-badge gold";
  }
}

function applyChartData(data) {
  const candles = data.candles || [];
  state.lastCandles = candles;
  state.lastSource = data.source || "Data Pasar";
  state.lastIsDailyFallback = Boolean(data.isDailyFallback);
  state.lastHasVolume = typeof data.hasVolume === "boolean" ? data.hasVolume : candles.slice(-20).some((c) => c.volume > 0);
  state.lastIsIntradayChange = typeof data.isIntradayChange === "boolean" ? data.isIntradayChange : state.timeframe !== "1d";
  state.lastCandleTime = Number(data.lastCandleTime) || candles[candles.length - 1]?.time || null;

  const latest = candles[candles.length - 1];
  const displayPrice = Number(data.price) || latest.close;
  state.lastPrevClose = Number(data.previousClose) || (candles.length >= 2 ? candles[candles.length - 2].close : displayPrice);

  applyChartSeriesPriceFormat(state.symbol, state.currency, displayPrice);
  updateChartStatusBadge();

  const priceFmt = formatAssetPrice(displayPrice, state.currency, state.symbol);
  const priceEl = document.getElementById("livePrice");
  if (priceEl) priceEl.textContent = priceFmt;
  const fsPriceEl = document.getElementById("fsLivePriceLabel");
  if (fsPriceEl) fsPriceEl.textContent = `${state.assetName} • ${priceFmt}`;

  const pct = Number.isFinite(data.changePct)
    ? data.changePct
    : state.lastPrevClose > 0
    ? ((displayPrice - state.lastPrevClose) / state.lastPrevClose) * 100
    : 0;
  const chgText = formatChangePctText(pct, state.lastIsIntradayChange, state.lastIsDailyFallback ? "1d" : state.timeframe);

  const changeEl = document.getElementById("priceChange");
  if (changeEl) {
    changeEl.textContent = chgText;
    changeEl.className = `change-pill ${pct >= 0 ? "positive" : "negative"}`;
  }

  const heroAsset = document.getElementById("heroCardAssetName");
  const heroPrice = document.getElementById("heroCardPrice");
  const heroChg = document.getElementById("heroCardChange");
  if (heroAsset) heroAsset.textContent = `${state.assetName} • ${getCategoryExplainBadge(state.cat, state.symbol).label}`;
  if (heroPrice) { heroPrice.textContent = priceFmt; heroPrice.dataset.symbol = state.symbol; }
  if (heroChg) { heroChg.textContent = chgText; heroChg.style.color = pct >= 0 ? "#34d399" : "#fb7185"; }

  syncAllChartSeriesData(candles);
  renderChartOverlays(candles);
  if (typeof updateBollingerBandsOnChart === "function") updateBollingerBandsOnChart(candles);
  updateRsiPanelDisplay(candles, false);
  renderAnalysisUI();
  if (typeof runMlPredictionAndRender === "function") runMlPredictionAndRender();
  calculateSafeLotPlan();
  showRecentBars();
}

// =========================================================================
// 7. OVERLAY GRAFIK, 5 MESIN & BACAAN JUJUR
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
    volumeSeries.setData(
      state.showVolume && state.lastHasVolume
        ? candles.map((c) => ({ time: c.time, value: c.volume, color: c.close >= c.open ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)" }))
        : []
    );
  }
  if (ema9Series && ema21Series) {
    ema9Series.setData(state.showStructure ? computeEMASeries(candles, 9) : []);
    ema21Series.setData(state.showStructure ? computeEMASeries(candles, 21) : []);
  }
  fiboLines.forEach((pl) => { try { candleSeries.removePriceLine(pl); } catch {} });
  fiboLines = [];
  if (state.showLevels && candles.length >= 15) {
    const slice = candles.slice(-40);
    const hi = Math.max(...slice.map((c) => c.high)), lo = Math.min(...slice.map((c) => c.low));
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

function drawPlanLinesOnChart(entry, sl, tp, bias = "BUY") {
  if (!candleSeries) return;
  if (entryLine) try { candleSeries.removePriceLine(entryLine); entryLine = null; } catch {}
  if (slLine) try { candleSeries.removePriceLine(slLine); slLine = null; } catch {}
  if (tpLine) try { candleSeries.removePriceLine(tpLine); tpLine = null; } catch {}
  if (!state.showZones || state.timeframe === "1s" || !entry || !sl || !tp) return;
  const entryLabel = bias === "SELL" ? (isIdxStockSymbol(state.symbol) ? "Acuan" : "Sell") : "Buy";
  tpLine = candleSeries.createPriceLine({ price: tp, color: "#10b981", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "Target" });
  entryLine = candleSeries.createPriceLine({ price: entry, color: "#38bdf8", lineWidth: 1, lineStyle: 0, axisLabelVisible: true, title: entryLabel });
  slLine = candleSeries.createPriceLine({ price: sl, color: "#f43f5e", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "SL" });
}

window.selectAnalysisEngine = function (engineId) {
  state.activeEngine = engineId;
  renderAnalysisUI();
};

function buildBeginnerClearVerdictHtml(a, userName) {
  const safeUser = escapeHtml(userName);
  const safeAsset = escapeHtml(state.assetName);
  const wib = window.getAccurateWibDateParts();
  const isIdx = isIdxStockSymbol(state.symbol);

  if (state.timeframe === "1s") {
    return `
      Halo <strong>${safeUser}</strong>, kamu sedang membuka <strong>Mode Visual Cepat (1s)</strong> pada <strong>${safeAsset}</strong>.<br/>
      Lilin 1 detik sangat dipengaruhi fluktuasi acak (*noise*) dan biaya spread, sehingga <strong>tidak dipakai untuk sinyal entry</strong>. Pindah ke minimal <strong>1m / 15m / 1h</strong> untuk membaca syarat teknikal.
    `;
  }

  const fallbackNote = state.lastIsDailyFallback
    ? `<span style="display:block;margin-top:4px;font-size:11px;color:#facc15;">⚠️ Catatan: Sumber intraday sedang tidak tersedia — analisa ini dihitung dari data harian (fallback).</span>`
    : "";
  const volNote = !state.lastHasVolume
    ? `<span style="display:block;margin-top:3px;font-size:10.5px;color:#94a3b8;">ℹ️ Feed data tidak menyediakan volume transaksi (umum pada Forex OTC), sehingga syarat volume dilewati agar tidak memberi centang palsu.</span>`
    : "";
  const paxgNote = state.symbol === "GC=F"
    ? `<span style="display:block;margin-top:3px;font-size:10.5px;color:#facc15;">ℹ️ Harga memakai proxy kripto PAXG/USDT — cek XAU/USD broker sebelum transaksi.</span>`
    : "";

  if (a.action === "BUY") {
    return `
      Halo <strong>${safeUser}</strong>! Per <strong>${wib.fullBadge}</strong>, <strong>${safeAsset}</strong> memenuhi syarat terukur untuk skenario <strong>BELI TERUKUR</strong>.<br/>
      • <strong>Harga Masuk (est. biaya):</strong> ${a.entryFormatted}<br/>
      • <strong>Target Untung:</strong> ${a.tpFormatted} (+${a.tpPercent}%)<br/>
      • <strong>Batas Rugi (SL):</strong> ${a.slFormatted} (-${a.slPercent}%)<br/>
      <span style="font-size:10.5px;color:#94a3b8;">Bukan jaminan profit atau saran investasi. Selalu sesuaikan ukuran posisi dan patuhi SL.</span>
      ${fallbackNote}${volNote}${paxgNote}
    `;
  }

  if (a.action === "SELL") {
    if (isIdx) {
      return `
        Halo <strong>${safeUser}</strong>, tekanan jual pada saham IDX <strong>${safeAsset}</strong> (${wib.fullBadge}) sedang kuat. Status: <strong>HINDARI BELI / AMBIL UNTUNG</strong>.<br/>
        • Saham reguler ritel BEI umumnya tidak untuk *short selling* bebas — pertimbangkan tahan diri jika belum punya, atau evaluasi batas rugi/amankan laba jika sudah memegang posisi.<br/>
        • Area pantau bawah: <strong>${a.tpFormatted}</strong> • Batas pembatalan tren turun: <strong>${a.slFormatted}</strong>.
        ${fallbackNote}${volNote}
      `;
    }
    return `
      Halo <strong>${safeUser}</strong>, tekanan jual pada <strong>${safeAsset}</strong> (${wib.fullBadge}) memenuhi syarat terukur untuk skenario <strong>TURUN / SELL</strong>.<br/>
      • <strong>Acuan Masuk:</strong> ${a.entryFormatted} • <strong>Target:</strong> ${a.tpFormatted} • <strong>SL:</strong> ${a.slFormatted}<br/>
      <span style="font-size:10.5px;color:#94a3b8;">Untuk pembeli spot (tanpa short), sebaiknya tunggu konfirmasi pembalikan dulu. Bukan nasihat keuangan.</span>
      ${fallbackNote}${volNote}${paxgNote}
    `;
  }

  const rsiVal = parseFloat(a.rsi || "50");
  const simpleReason =
    rsiVal >= 72
      ? "momentum RSI sudah jenuh beli (rawan koreksi dulu)"
      : rsiVal <= 28
      ? "momentum RSI sudah jenuh jual ekstrem (rawan pantulan balik)"
      : a.activeEngineObj?.failedList?.[0]?.reason?.toLowerCase() || "konfirmasi arah dan risiko belum selaras";

  return `
    Halo <strong>${safeUser}</strong>, untuk <strong>${safeAsset}</strong> (${wib.fullBadge}) sebaiknya <strong>TUNGGU (WAIT)</strong> karena ${escapeHtml(simpleReason)}.<br/>
    • <strong>Batas Atas (Resistance):</strong> ${a.resistanceFormatted}<br/>
    • <strong>Batas Bawah (Support):</strong> ${a.supportFormatted}<br/>
    <span style="font-size:10.5px;color:#94a3b8;">Menunggu syarat lengkap lebih aman daripada memaksakan entry di pasar acak.</span>
    ${fallbackNote}${volNote}${paxgNote}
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
  const isOneSec = state.timeframe === "1s";
  const isIdx = isIdxStockSymbol(state.symbol);

  drawPlanLinesOnChart(a.entryPrice, a.slPrice, a.tpPrice, eng?.bias || "BUY");

  const tabsRow = document.getElementById("fiveEnginesTabsRow");
  if (tabsRow && a.engines?.list) {
    tabsRow.innerHTML = a.engines.list
      .map(
        (item) => `
        <button type="button" class="engine-pill ${item.id === state.activeEngine ? "active" : ""}" onclick="selectAnalysisEngine('${item.id}')">
          <strong>${item.name}</strong>
          <span>${isOneSec ? "Visual" : `${item.passedCount}/${item.totalCount}`}</span>
        </button>`
      )
      .join("");
  }

  const verdictBox = document.getElementById("detailedHonestVerdictText");
  if (verdictBox) verdictBox.innerHTML = buildBeginnerClearVerdictHtml(a, user);

  const setTxt = (id, txt, col) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = txt;
    if (col) el.style.color = col;
  };

  if (eng) {
    const statusShort = isOneSec
      ? "Mode Visual Cepat (1s)"
      : eng.readyToEnter
      ? eng.bias === "SELL" && isIdx
        ? `HINDARI / AMBIL UNTUNG (${eng.passedCount}/${eng.totalCount})`
        : `SIAP ${eng.bias} • ${eng.passedCount}/${eng.totalCount}`
      : `Pantau • ${eng.passedCount} dari ${eng.totalCount}`;

    setTxt("planEngineTfLabel", `${eng.name.toUpperCase()} • ${state.timeframe.toUpperCase()}${state.lastIsDailyFallback ? " (DAILY FALLBACK)" : ""}`);
    setTxt("planSyaratLabel", statusShort);
    setTxt("planAtrBadge", `ATR ${a.atrFormatted}`);
    setTxt("planFeeBadge", `Est. Biaya ${eng.feePctOfRisk}% risiko`);
    setTxt("heroCardSyaratBadge", statusShort);
  }

  if (isOneSec) {
    setTxt("qaEntryText", "—");
    setTxt("qaSupportText", "—", "#94a3b8");
    setTxt("qaTargetText", "—", "#94a3b8");
    setTxt("qaTrendText", "Visual 1s", "#facc15");
  } else {
    setTxt("qaEntryText", a.entryFormatted);
    setTxt("qaSupportText", a.slFormatted, "#fb7185");
    setTxt("qaTargetText", a.tpFormatted, "#34d399");
    setTxt("qaTrendText", `1:${a.rrRatio}`, "#facc15");
  }
}

// =========================================================================
// 8. AI CHART VISION (JUJUR FALLBACK LOKAL vs MODEL AI AKTIF), BACAAN & BROKER
// =========================================================================
function compressDataUrlIfLarge(dataUrl, maxWidth = 1024, quality = 0.72) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/") || dataUrl.length < 180000) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

window.scanCurrentChartWithVisionAI = async function () {
  if (!chart || typeof chart.takeScreenshot !== "function") return;
  try {
    const rawUrl = chart.takeScreenshot().toDataURL("image/jpeg", 0.75);
    const dataUrl = await compressDataUrlIfLarge(rawUrl);
    const customQ = document.getElementById("chartVisionQuestionInput")?.value?.trim() || "";
    await analyzeScreenshotWithHonestAI(
      dataUrl,
      customQ || `Jelaskan kondisi grafik ${state.assetName} (${state.timeframe.toUpperCase()}) secara objektif dan sederhana.`
    );
  } catch {}
};

window.handleUploadedChartScreenshot = function (e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    const rawUrl = ev.target?.result;
    if (rawUrl) {
      const dataUrl = await compressDataUrlIfLarge(rawUrl);
      const customQ = document.getElementById("chartVisionQuestionInput")?.value?.trim() || "";
      await analyzeScreenshotWithHonestAI(
        dataUrl,
        customQ || "Analisa screenshot grafik ini secara jujur: tren, area support/resistance, risiko utama, dan apakah layak entry atau tunggu."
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
  await analyzeScreenshotWithHonestAI(null, q);
};

function buildCompactAnalysisForAi(a) {
  if (!a || typeof a !== "object") return null;
  return {
    score: a.score,
    status: a.status,
    action: a.action,
    rsi: a.rsi,
    ema9: a.ema9,
    ema21: a.ema21,
    ema50: a.ema50,
    atr: a.atr,
    support: a.support,
    resistance: a.resistance,
    supportFormatted: a.supportFormatted,
    resistanceFormatted: a.resistanceFormatted,
    rrRatio: a.rrRatio,
    hasRealVolume: Boolean(state.lastHasVolume),
    hasVolume: Boolean(state.lastHasVolume),
  };
}

async function analyzeScreenshotWithHonestAI(imageBase64, questionText) {
  const outBox = document.getElementById("chartVisionReplyBox");
  if (!outBox) return;

  const user = state.userName || "Trader";
  const wib = window.getAccurateWibDateParts();
  outBox.innerHTML = `<span style="color:#facc15;">⏳ Memproses ${imageBase64 ? "screenshot grafik" : "pertanyaan"}...</span>`;

  try {
    const res = await fetch("/api/ai-analyst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: questionText,
        userName: user,
        assetName: state.assetName,
        symbol: state.symbol,
        assetType: state.cat === "crypto" ? "crypto" : "non_crypto",
        currency: state.currency,
        isIntradayChange: state.lastIsIntradayChange,
        livePrice: formatAssetPrice(state.lastCandles[state.lastCandles.length - 1]?.close, state.currency, state.symbol),
        analysis: buildCompactAnalysisForAi(state.analysis),
        mlPrediction: window.mlState?.lastPrediction || null,
        imageBase64,
      }),
    });

    const data = await res.json();
    const reply = data?.reply || data?.consensus;
    if (reply) {
      const isFallback = Boolean(data.isFallback) || !res.ok;
      const modelsLabel = Array.isArray(data.modelsActive) && data.modelsActive.length
        ? data.modelsActive.join(" + ")
        : "Model AI";
      const headerHtml = isFallback
        ? `<strong style="color:#facc15;">⚠️ Fallback Lokal (API AI tidak aktif) • ${escapeHtml(wib.fullBadge)}:</strong>`
        : `<strong style="color:#34d399;">🧠 ${escapeHtml(modelsLabel)} • ${escapeHtml(wib.fullBadge)}:</strong>`;
      outBox.innerHTML = `${headerHtml}<div style="white-space:pre-line;margin-top:4px;color:#f8fafc;">${escapeHtml(reply)}</div>`;
      if (!isFallback && typeof window.speakFullVoiceBriefing === "function" && window.isAutoVoiceBriefEnabled()) {
        window.speakFullVoiceBriefing(reply, true);
      }
      return;
    }
  } catch {}

  const a = state.analysis;
  const fallback = a
    ? `Halo ${user} (${wib.fullBadge}), server AI sedang tidak merespons. Berdasarkan indikator lokal ${state.assetName} saat ini, ${a.activeEngineObj?.passedCount || 0} dari ${a.activeEngineObj?.totalCount || 0} syarat terukur terpenuhi (status: ${a.action}).`
    : `Halo ${user}, server AI sedang tidak merespons. Pastikan tetap memeriksa grafik dan memasang Stop Loss.`;
  outBox.innerHTML = `<strong style="color:#facc15;">⚠️ Fallback Lokal (API AI tidak terhubung):</strong><div style="margin-top:4px;color:#f8fafc;">${escapeHtml(fallback)}</div>`;
}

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
  const isOneSec = state.timeframe === "1s";
  const isIdx = isIdxStockSymbol(state.symbol);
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
      .map((m) => {
        const badgeTxt = isOneSec
          ? "VISUAL 1s"
          : m.readyToEnter
          ? m.bias === "SELL" && isIdx
            ? `HINDARI ${m.passedCount}/${m.totalCount}`
            : `SIAP ${m.bias} ${m.passedCount}/${m.totalCount}`
          : `PANTAU ${m.passedCount}/${m.totalCount}`;
        return `
        <div onclick="selectAnalysisEngine('${m.id}'); renderBacaanDrawerContent('bacaan');"
             style="display:grid;grid-template-columns:1.1fr 1.4fr 0.65fr 0.75fr;align-items:center;gap:6px;padding:10px;border-radius:12px;background:${
               m.id === state.activeEngine ? "rgba(234,179,8,0.16)" : "#0d0f17"
             };border:1px solid ${m.id === state.activeEngine ? "#facc15" : "rgba(148,163,184,0.2)"};cursor:pointer;font-size:11.5px;">
          <strong style="color:#fff;">● ${m.name}</strong>
          <span style="color:${!isOneSec && m.readyToEnter ? "#34d399" : "#facc15"};font-weight:800;">${badgeTxt}</span>
          <span class="mono-num" style="color:#cbd5e1;">${!isOneSec && m.readyToEnter ? `1:${m.rr}` : "—"}</span>
          <span class="mono-num" style="color:#94a3b8;text-align:right;">${m.distanceAtr}</span>
        </div>`;
      })
      .join("");

    body.innerHTML = `
      ${tabsHtml}
      <div style="display:grid;grid-template-columns:1.1fr 1.4fr 0.65fr 0.75fr;padding:0 10px 6px;font-size:10px;color:#94a3b8;font-weight:800;">
        <span>MESIN</span><span>STATUS</span><span>RR</span><span style="text-align:right;">JARAK</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">${rowsHtml}</div>
      <button type="button" onclick="openBrokerShortcutModal()" class="gold-cta-btn">Buka Link Broker Resmi ↗</button>
    `;
    return;
  }

  const unmetHtml = eng.failedList.length
    ? `
      <div class="syarat-unmet-box">
        <div class="syarat-unmet-title">SYARAT YANG BELUM TERPENUHI</div>
        ${eng.failedList.map((f) => `<div class="syarat-unmet-item">✕ <strong>${escapeHtml(f.title)}</strong><br/><span style="opacity:0.88;">${escapeHtml(f.reason)}</span></div>`).join("")}
      </div>`
    : `<div style="padding:10px;border-radius:12px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#6ee7b7;font-size:12px;font-weight:700;margin-bottom:10px;">✓ Semua syarat terukur terpenuhi (bukan jaminan hasil).</div>`;

  const skippedHtml = Array.isArray(eng.skippedList) && eng.skippedList.length
    ? `<div style="padding:9px 11px;border-radius:11px;background:rgba(148,163,184,0.1);border:1px solid rgba(148,163,184,0.22);margin-bottom:10px;font-size:11px;color:#cbd5e1;">
         <strong style="display:block;color:#e2e8f0;margin-bottom:3px;">DILEWATI (TRANSPARAN):</strong>
         ${eng.skippedList.map((s) => `<div>— ${escapeHtml(s)}</div>`).join("")}
       </div>`
    : "";

  const metHtml = `<div class="syarat-met-list" style="margin-bottom:12px;">${eng.passedList.map((lbl) => `<div><span style="color:#34d399;font-weight:800;">✓</span> ${escapeHtml(lbl)}</div>`).join("")}</div>`;

  const headStatus = isOneSec
    ? "Mode Visual Cepat (1s)"
    : eng.readyToEnter && eng.bias === "SELL" && isIdx
    ? "HINDARI / AMBIL UNTUNG (IDX)"
    : eng.statusLabel;

  body.innerHTML = `
    ${tabsHtml}
    <div style="padding:12px;border-radius:14px;background:#0a0b10;border:1px solid rgba(234,179,8,0.22);margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <div>
          <span style="font-size:10px;color:#94a3b8;display:block;">KESIMPULAN RENCANA</span>
          <strong style="font-size:13.5px;color:${!isOneSec && eng.readyToEnter ? "#34d399" : "#facc15"};">${escapeHtml(headStatus)}</strong>
        </div>
        <span style="font-size:11px;color:#cbd5e1;font-weight:700;">${isOneSec ? "—" : `RR 1:${eng.rr}`}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
        <div class="qa-box"><span>HARGA MASUK</span><strong class="mono-num">${isOneSec ? "—" : eng.entryFmt}</strong></div>
        <div class="qa-box"><span>BATAS RUGI</span><strong class="mono-num" style="color:#fb7185;">${isOneSec ? "—" : eng.slFmt}</strong></div>
        <div class="qa-box"><span>TARGET</span><strong class="mono-num" style="color:#34d399;">${isOneSec ? "—" : eng.tpFmt}</strong></div>
      </div>
      <div style="font-size:11.5px;color:#e2e8f0;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);">
        <strong>CATATAN:</strong> ${isOneSec ? "Timeframe 1 detik terlalu bising untuk sinyal transaksi. Ganti ke minimal 1m/15m." : escapeHtml(eng.arahanText)}
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <strong style="font-size:11.5px;color:#ffffff;">SYARAT ${eng.name.toUpperCase()}</strong>
      <span style="font-size:11px;color:#94a3b8;">${eng.passedCount} dari ${eng.totalCount} lolos</span>
    </div>
    ${unmetHtml}
    ${skippedHtml}
    ${metHtml}

    <button type="button" onclick="openBrokerShortcutModal()" class="gold-cta-btn">
      Buka Link Broker Resmi ↗
    </button>
  `;
};

// =========================================================================
// 8B. LINK BROKER (TANPA PIN POLOS DI KODE BROWSER & TANPA SERVER PALSU)
// =========================================================================
function getSavedPartnerLinks() {
  try { return JSON.parse(localStorage.getItem(PARTNER_LINKS_KEY) || "{}"); } catch { return {}; }
}
function getSavedPartnerClicks() {
  try { return JSON.parse(localStorage.getItem(PARTNER_CLICKS_KEY) || "{}"); } catch { return {}; }
}

function resolvePartnerUrl(partner) {
  const localLinks = getSavedPartnerLinks();
  const custom = (remotePartnerLinks[partner.id] || localLinks[partner.id] || partner.partnerUrl || "").trim();
  const isAffiliateSet = Boolean(custom && /^https?:\/\//i.test(custom));
  const rawUrl = isAffiliateSet ? custom : partner.defaultUrl;
  return { url: validateSafeHttpUrl(rawUrl, partner.defaultUrl), isAffiliateSet };
}

window.trackPartnerReferralClick = function (partnerId) {
  const clicks = getSavedPartnerClicks();
  clicks[partnerId] = (Number(clicks[partnerId]) || 0) + 1;
  localStorage.setItem(PARTNER_CLICKS_KEY, JSON.stringify(clicks));
  const dbRef = getFirebaseDbRef();
  if (dbRef) {
    try { dbRef.ref(`partner_stats/${partnerId}`).transaction((cur) => (Number(cur) || 0) + 1); } catch {}
  }
};

window.promptOpenPartnerAdmin = function () {
  // Tidak ada PIN polos di kode browser — autentikasi dikunci lewat Firebase Auth & Rules
  if (typeof currentUser === "undefined" || !currentUser) {
    alert("Masuk dengan akun Google admin terlebih dahulu. Izin ubah link mitra dikunci di Firebase Rules.");
    return;
  }
  const shortcutModal = document.getElementById("brokerShortcutModal");
  if (shortcutModal) shortcutModal.style.display = "none";
  openPartnerAffiliateManager();
};

window.openBrokerShortcutModal = function () {
  const a = state.analysis;
  const isOneSec = state.timeframe === "1s";
  if (a && !isOneSec && a.entryPrice > 0) {
    const planText = `Referensi ${state.assetName} (${state.timeframe.toUpperCase()}): Masuk ${a.entryFormatted} | SL ${a.slFormatted} | Target ${a.tpFormatted}`;
    if (navigator.clipboard) navigator.clipboard.writeText(planText).catch(() => {});
  }

  const modal = document.getElementById("brokerShortcutModal");
  const listEl = document.getElementById("brokerShortcutList");
  const setupSummary = document.getElementById("brokerShortcutSetupSummary");
  if (!modal || !listEl) return;

  if (setupSummary) {
    setupSummary.innerHTML =
      !isOneSec && a && a.entryPrice > 0
        ? `Referensi <strong>${escapeHtml(state.assetName)}</strong> (${escapeHtml(a.action)} • Masuk ${a.entryFormatted} • SL ${a.slFormatted} • Target ${a.tpFormatted}) disalin ke clipboard. <em>RadarAI independen — bukan penasihat investasi. Selalu cek harga asli di brokermu.</em>`
        : `Pilih platform eksekusi resmi sesuai jenis aset. <em>RadarAI independen — selalu cek harga dan spread real-time langsung di platform broker.</em>`;
  }

  const matched = BROKER_PARTNERS.filter((b) => b.categories.includes(state.cat));
  const others = BROKER_PARTNERS.filter((b) => !b.categories.includes(state.cat));
  const ordered = [...matched, ...others];

  const cardsHtml = ordered
    .map((p) => {
      const { url, isAffiliateSet } = resolvePartnerUrl(p);
      const isRecommended = p.categories.includes(state.cat);
      const serverHtml = p.serverNote
        ? `<span style="display:block;font-size:10px;color:#facc15;margin-top:4px;">${escapeHtml(p.serverNote)}</span>`
        : "";

      return `
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" onclick="trackPartnerReferralClick('${p.id}')"
           style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border-radius:14px;background:${
             isRecommended ? "rgba(234,179,8,0.12)" : "#0d0f17"
           };border:1px solid ${isRecommended ? "rgba(250,204,21,0.45)" : "rgba(148,163,184,0.2)"};text-decoration:none;color:#fff;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px;">
              <strong style="font-size:13px;">${escapeHtml(p.name)}</strong>
              <span style="font-size:9.5px;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,0.2);color:#34d399;font-weight:800;">${escapeHtml(p.regulator)}</span>
              ${isAffiliateSet ? `<span style="font-size:9.5px;padding:2px 7px;border-radius:999px;background:rgba(234,179,8,0.22);color:#facc15;font-weight:800;">Link Mitra</span>` : ""}
            </div>
            <span style="display:block;font-size:11px;color:#cbd5e1;">${escapeHtml(p.desc)}</span>
            ${serverHtml}
          </div>
          <span style="padding:7px 12px;border-radius:999px;background:linear-gradient(135deg,#eab308,#f59e0b);color:#090a0f;font-size:11px;font-weight:800;white-space:nowrap;flex-shrink:0;">
            Buka ↗
          </span>
        </a>`;
    })
    .join("");

  const adminFooterBtn = `
    <button type="button" onclick="promptOpenPartnerAdmin()" class="dark-outline-btn" style="margin-top:6px;min-height:36px;font-size:11.5px;color:#facc15;">
      ⚙️ Kelola Link Mitra (Admin Firebase)
    </button>
  `;

  listEl.innerHTML = `${cardsHtml}${adminFooterBtn}`;
  modal.style.display = "flex";
};

function initPartnerFirebaseSync() {
  const lastFetch = Number(localStorage.getItem(PARTNER_CACHE_TS_KEY) || "0");
  if (Date.now() - lastFetch < PARTNER_CACHE_TTL_MS) {
    remotePartnerLinks = getSavedPartnerLinks();
    return;
  }

  const dbRef = getFirebaseDbRef();
  if (!dbRef) return;
  try {
    dbRef.ref("partner_links").once("value").then((snap) => {
      const val = snap.val();
      if (val && typeof val === "object") {
        remotePartnerLinks = val;
        localStorage.setItem(PARTNER_LINKS_KEY, JSON.stringify(val));
        localStorage.setItem(PARTNER_CACHE_TS_KEY, String(Date.now()));
      }
    }).catch(() => {});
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
          <strong style="font-size:12.5px;color:#fff;">${escapeHtml(p.name)}</strong>
          <span style="font-size:11px;color:#34d399;font-weight:800;">${clicks} Klik</span>
        </div>
        <input type="url" data-partner-id="${p.id}" value="${escapeHtml(curVal)}" placeholder="Tempel link referral ${escapeHtml(p.name)}..."
          style="width:100%;min-height:38px;border-radius:10px;background:#121520;border:1px solid rgba(234,179,8,0.3);color:#fff;padding:0 10px;font-size:12px;" />
      </div>
    `;
  }).join("");

  modal.style.display = "flex";
  modal.innerHTML = `
    <div class="modal-window glass-panel" style="max-width:480px;">
      <div class="modal-top-bar">
        <strong style="font-size:14.5px;color:#facc15;">Kelola Link Mitra Broker</strong>
        <button type="button" class="close-modal-btn" onclick="document.getElementById('partnerManagerModal').style.display='none'">✕ Tutup</button>
      </div>
      <div class="modal-body-scroll" style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:11px;color:#94a3b8;">Penyimpanan ke cloud hanya diizinkan untuk akun admin sesuai Firebase Realtime Database Rules.</div>
        ${rowsHtml}
        <button type="button" onclick="savePartnerAffiliateLinks()" class="gold-cta-btn">💾 Simpan Link Mitra</button>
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
    if (id && val && /^https?:\/\//i.test(val)) updated[id] = val;
  });

  const dbRef = getFirebaseDbRef();
  if (!dbRef) {
    alert("Database Firebase belum terhubung.");
    return;
  }
  try {
    await dbRef.ref("partner_links").set(updated);
    localStorage.setItem(PARTNER_LINKS_KEY, JSON.stringify(updated));
    localStorage.setItem(PARTNER_CACHE_TS_KEY, String(Date.now()));
    remotePartnerLinks = updated;
    const modal = document.getElementById("partnerManagerModal");
    if (modal) modal.style.display = "none";
    if (typeof showRadarToast === "function") showRadarToast("✅ Tersimpan", "Link mitra berhasil diperbarui di Firebase.");
  } catch (err) {
    alert("Ditolak oleh izin Firebase Rules. Pastikan akun ini ditetapkan sebagai admin di Realtime Database Rules.");
  }
};

// =========================================================================
// 9. WATCHLIST PASAR (SATU HARGA REFERENSI JUJUR & SPARKLINE ASLI SAJA)
// =========================================================================
function getFavoriteSymbolsSet() {
  try {
    const arr = JSON.parse(localStorage.getItem(FAV_SYMBOLS_KEY) || "null");
    if (Array.isArray(arr)) return new Set(arr);
  } catch {}
  return new Set(["BTCUSDT", "GC=F", "BBCA.JK", "NVDA", "EURUSD=X", "^IXIC"]);
}

window.toggleFavoriteWatchlistSymbol = function (symbol, ev) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  const favs = getFavoriteSymbolsSet();
  if (favs.has(symbol)) favs.delete(symbol);
  else favs.add(symbol);
  localStorage.setItem(FAV_SYMBOLS_KEY, JSON.stringify(Array.from(favs)));
  renderBrokerQuotesRows();
};

function buildMiniSparklineSvg(closes, isUp, uid) {
  // Tidak lagi menggambar garis zigzag buatan saat data asli belum tersedia
  if (!Array.isArray(closes) || closes.length < 2) {
    return `<div style="height:32px;display:flex;align-items:center;font-size:10px;color:#64748b;">Grafik mini menunggu data...</div>`;
  }

  const strokeCol = isUp ? "#10b981" : "#f43f5e";
  const gradId = `spk_${String(uid).replace(/[^a-zA-Z0-9]/g, "")}`;
  const pts = closes.slice(-26);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 135;
  const h = 34;

  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${coords.join(" L ")}`;
  const areaPath = `${linePath} L ${w},${h} L 0,${h} Z`;

  return `
    <svg width="100%" height="34" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;max-width:155px;">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeCol}" stop-opacity="0.34" />
          <stop offset="100%" stop-color="${strokeCol}" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#${gradId})" />
      <path d="${linePath}" fill="none" stroke="${strokeCol}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `;
}

const QUOTE_WATCHLIST = [
  { symbol: "BTCUSDT", code: "BTCUSD", label: "Bitcoin", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "GC=F", code: "XAU (PAXG)", label: "Emas (PAXG Proxy)", typeTag: "Proxy Emas", cat: "commodity", cur: "USD" },
  { symbol: "^IXIC", code: "NASDAQ", label: "NASDAQ Composite", typeTag: "Indeks", cat: "index", cur: "USD" },
  { symbol: "SPY", code: "SPY", label: "S&P 500 ETF (SPY)", typeTag: "ETF Indeks", cat: "index", cur: "USD" },
  { symbol: "^DJI", code: "US30", label: "Dow Jones (^DJI)", typeTag: "Indeks", cat: "index", cur: "USD" },
  { symbol: "^JKSE", code: "IHSG", label: "Indeks Saham IDX", typeTag: "Indeks", cat: "index", cur: "IDR" },
  { symbol: "EURUSD=X", code: "EURUSD", label: "Euro vs US Dollar", typeTag: "Forex", cat: "forex", cur: "USD" },
  { symbol: "GBPUSD=X", code: "GBPUSD", label: "British Pound vs USD", typeTag: "Forex", cat: "forex", cur: "USD" },
  { symbol: "USDJPY=X", code: "USDJPY", label: "US Dollar vs Yen", typeTag: "Forex", cat: "forex", cur: "JPY" },
  { symbol: "ETHUSDT", code: "ETHUSD", label: "Ethereum", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "SOLUSDT", code: "SOLUSD", label: "Solana", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "BBCA.JK", code: "BBCA", label: "Bank Central Asia", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "BBRI.JK", code: "BBRI", label: "Bank Rakyat Indonesia", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "BMRI.JK", code: "BMRI", label: "Bank Mandiri", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "BBNI.JK", code: "BBNI", label: "Bank Negara Indonesia", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "TLKM.JK", code: "TLKM", label: "Telkom Indonesia", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "ASII.JK", code: "ASII", label: "Astra International", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "ADRO.JK", code: "ADRO", label: "Alamtri Resources", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "ANTM.JK", code: "ANTM", label: "Aneka Tambang", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "ICBP.JK", code: "ICBP", label: "Indofood CBP", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "INDF.JK", code: "INDF", label: "Indofood Sukses Makmur", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "UNVR.JK", code: "UNVR", label: "Unilever Indonesia", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "PTBA.JK", code: "PTBA", label: "Bukit Asam", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "MDKA.JK", code: "MDKA", label: "Merdeka Copper Gold", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "GOTO.JK", code: "GOTO", label: "GoTo Gojek Tokopedia", typeTag: "Saham", cat: "stock", cur: "IDR" },
  { symbol: "NVDA", code: "NVDA", label: "NVIDIA Corporation", typeTag: "Saham US", cat: "stock", cur: "USD" },
  { symbol: "AAPL", code: "AAPL", label: "Apple Inc.", typeTag: "Saham US", cat: "stock", cur: "USD" },
  { symbol: "TSLA", code: "TSLA", label: "Tesla Inc.", typeTag: "Saham US", cat: "stock", cur: "USD" },
  { symbol: "SI=F", code: "XAGUSD", label: "Perak Berjangka", typeTag: "Komoditas", cat: "commodity", cur: "USD" },
  { symbol: "CL=F", code: "USOIL", label: "Minyak Mentah WTI", typeTag: "Komoditas", cat: "commodity", cur: "USD" },
  { symbol: "XRPUSDT", code: "XRPUSD", label: "Ripple (XRP)", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "DOGEUSDT", code: "DOGEUSD", label: "Dogecoin", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "BNBUSDT", code: "BNBUSD", label: "BNB Coin", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "SUIUSDT", code: "SUIUSD", label: "Sui Network", typeTag: "Kripto", cat: "crypto", cur: "USD" },
  { symbol: "USDIDR=X", code: "USDIDR", label: "US Dollar vs Rupiah", typeTag: "Forex", cat: "forex", cur: "IDR" },
  { symbol: "AUDUSD=X", code: "AUDUSD", label: "Australian Dollar vs USD", typeTag: "Forex", cat: "forex", cur: "USD" },
  { symbol: "GBPJPY=X", code: "GBPJPY", label: "British Pound vs JPY", typeTag: "Forex", cat: "forex", cur: "JPY" },
  { symbol: "^N225", code: "JPN225", label: "Nikkei 225 (^N225)", typeTag: "Indeks", cat: "index", cur: "JPY" },
];

let allLoadedBoardRows = [];
let activePasarSort = "default";
window.getLatestBoardQuotes = () => allLoadedBoardRows;

window.filterPasarBoardCategory = function (catKey, btnEl) {
  state.activePasarFilter = catKey;
  document.querySelectorAll("#pasarFilterTabsRow button").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  renderBrokerQuotesRows();
};

window.changePasarBoardSort = function (sortKey) {
  activePasarSort = sortKey || "default";
  renderBrokerQuotesRows();
};

function renderHomeFavCards() {
  const favCards = document.getElementById("homeFavoriteMarketCards");
  if (!favCards || !allLoadedBoardRows.length) return;
  const featured = allLoadedBoardRows.slice(0, 6);
  favCards.innerHTML = featured
    .map((r) => {
      const up = r.chg >= 0;
      return `
        <div onclick="selectQuoteInstrument('${r.symbol}', '${escapeHtml(r.label)}', '${r.cat}', '${r.cur}')" style="flex:0 0 142px;padding:11px;border-radius:14px;background:#0d0f17;border:1px solid rgba(234,179,8,0.2);cursor:pointer;">
          <span style="display:block;font-size:9.5px;color:#facc15;font-weight:700;">${escapeHtml(r.typeTag)}</span>
          <strong style="display:block;font-size:12px;color:#fff;margin-top:2px;">${escapeHtml(r.label)}</strong>
          <strong data-board-price="${r.symbol}" class="mono-num" style="display:block;font-size:13px;color:#fff;margin-top:3px;">${r.price > 0 ? formatAssetPrice(r.price, r.cur, r.symbol) : "-"}</strong>
          <span data-home-fav-pct="${r.symbol}" style="font-size:11px;font-weight:800;color:${up ? "#34d399" : "#fb7185"};">${r.price > 0 ? `${up ? "+" : ""}${r.chg.toFixed(2)}%` : "—"}</span>
        </div>`;
    })
    .join("");
}

function renderBrokerQuotesRows() {
  const board = document.getElementById("brokerQuotesBoard");
  const countBadge = document.getElementById("pasarCountBadge");
  if (!board) return;

  const favs = getFavoriteSymbolsSet();
  let list = [...allLoadedBoardRows];

  if (state.activePasarFilter === "fav") {
    list = list.filter((r) => favs.has(r.symbol));
  } else if (state.activePasarFilter !== "popular" && state.activePasarFilter !== "all") {
    list = list.filter((r) => r.cat === state.activePasarFilter);
  }

  if (activePasarSort === "gainers") list.sort((a, b) => b.chg - a.chg);
  else if (activePasarSort === "losers") list.sort((a, b) => a.chg - b.chg);
  else if (activePasarSort === "alpha") list.sort((a, b) => a.code.localeCompare(b.code));

  if (countBadge) countBadge.textContent = `${list.length} instrumen`;

  if (!list.length) {
    board.innerHTML = `<div style="padding:14px;border-radius:12px;background:#0a0b10;color:#94a3b8;font-size:12px;">Belum ada instrumen di kategori ini. Ketuk ikon bintang (☆) untuk menambahkannya ke Fav.</div>`;
    return;
  }

  const refNote = `<div style="font-size:10.5px;color:#94a3b8;padding:0 2px 4px;">Menampilkan 1 harga referensi pasar (bukan spread Jual/Beli real-time broker).</div>`;

  board.innerHTML =
    refNote +
    list
      .map((r) => {
        const up = r.chg >= 0;
        const isFav = favs.has(r.symbol);
        const deltaAbs = r.price > 0 ? Math.abs(r.price * (r.chg / 100)) : 0;
        const deltaFmt = formatSignedDelta(deltaAbs, r.cur, r.symbol, up);
        const sparkHtml = buildMiniSparklineSvg(r.sparkCloses, up, r.symbol);

        return `
          <div onclick="selectQuoteInstrument('${r.symbol}', '${escapeHtml(r.label)}', '${r.cat}', '${r.cur}')"
               style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px;border-radius:14px;background:#0b0d13;border:1px solid rgba(255,255,255,0.08);cursor:pointer;">
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                <button type="button" onclick="toggleFavoriteWatchlistSymbol('${r.symbol}', event)"
                  style="background:none;border:none;padding:0;font-size:14px;line-height:1;color:${isFav ? "#facc15" : "#475569"};cursor:pointer;">
                  ${isFav ? "★" : "☆"}
                </button>
                <strong style="color:#ffffff;font-size:13.5px;letter-spacing:0.2px;">${escapeHtml(r.code)}</strong>
                <span style="font-size:9.5px;color:#94a3b8;">${escapeHtml(r.typeTag)}</span>
              </div>
              ${sparkHtml}
            </div>

            <div style="text-align:right;flex-shrink:0;min-width:118px;">
              <span style="display:block;font-size:9.5px;color:#94a3b8;margin-bottom:1px;">Ref. Pasar</span>
              <strong data-board-price="${r.symbol}" class="mono-num" style="display:block;font-size:13.5px;color:#ffffff;font-weight:800;">
                ${r.price > 0 ? formatAssetPrice(r.price, r.cur, r.symbol) : "-"}
              </strong>
              <span data-board-pct="${r.symbol}" class="mono-num" style="font-size:11px;font-weight:700;color:${r.price > 0 ? (up ? "#34d399" : "#fb7185") : "#64748b"};">
                ${r.price > 0 ? `${deltaFmt ? `${deltaFmt} ` : ""}(${up ? "+" : ""}${r.chg.toFixed(2)}%)` : "Memuat..."}
              </span>
            </div>
          </div>`;
      })
      .join("");
}

async function loadBrokerQuotesBoard() {
  let cacheFresh = false;
  try {
    const saved = JSON.parse(localStorage.getItem(BOARD_CACHE_KEY) || "null");
    if (saved && Array.isArray(saved.rows) && saved.rows.length > 0) {
      allLoadedBoardRows = saved.rows;
      cachedPriceMovers = allLoadedBoardRows.filter((r) => r.price > 0);
      renderMarketIntelContent();
      renderBrokerQuotesRows();
      renderHomeFavCards();
      cacheFresh = Date.now() - Number(saved.ts || 0) < BOARD_CACHE_TTL_MS;
    }
  } catch {}

  if (cacheFresh) {
    startBoardLiveMultiTicker();
    return;
  }

  const cryptoItems = QUOTE_WATCHLIST.filter((i) => i.cat === "crypto" || i.symbol === "GC=F");
  const serverItems = QUOTE_WATCHLIST.filter((i) => !(i.cat === "crypto" || i.symbol === "GC=F"));

  const cryptoRows = await Promise.all(
    cryptoItems.map(async (item) => {
      const d = await fetchUniversalCandles(item.symbol, "1d").catch(() => null);
      const sparkCloses = d?.candles?.length ? d.candles.slice(-26).map((c) => c.close) : [];
      return { ...item, price: d?.price || 0, chg: d?.changePct || 0, sparkCloses };
    })
  );

  const fetchedMap = new Map(cryptoRows.map((r) => [r.symbol, r]));
  const mergeAndRender = () => {
    allLoadedBoardRows = QUOTE_WATCHLIST.map(
      (item) => fetchedMap.get(item.symbol) || allLoadedBoardRows.find((r) => r.symbol === item.symbol) || { ...item, price: 0, chg: 0, sparkCloses: [] }
    );
    cachedPriceMovers = allLoadedBoardRows.filter((r) => r.price > 0);
    renderMarketIntelContent();
    renderBrokerQuotesRows();
    renderHomeFavCards();
  };

  mergeAndRender();
  startBoardLiveMultiTicker();

  const BATCH_SIZE = 4;
  for (let i = 0; i < serverItems.length; i += BATCH_SIZE) {
    const batch = serverItems.slice(i, i + BATCH_SIZE);
    const batchRows = await Promise.all(
      batch.map(async (item) => {
        const d = await fetchUniversalCandles(item.symbol, "1d").catch(() => null);
        const sparkCloses = d?.candles?.length ? d.candles.slice(-26).map((c) => c.close) : [];
        return { ...item, price: d?.price || 0, chg: d?.changePct || 0, sparkCloses };
      })
    );
    batchRows.forEach((r) => fetchedMap.set(r.symbol, r));
    mergeAndRender();
  }

  try {
    localStorage.setItem(BOARD_CACHE_KEY, JSON.stringify({ ts: Date.now(), rows: allLoadedBoardRows }));
  } catch {}
}

window.selectQuoteInstrument = function (symbol, label = "", cat = "stock", cur = "USD") {
  const pill = document.querySelector(`.asset-pill[data-symbol="${symbol}"]`);
  if (pill) {
    selectAsset(pill);
  } else {
    const isCrypto = cat === "crypto";
    switchToAsset(symbol, label || symbol, !isCrypto, cur);
  }
  handleSidebarNav("chart", document.querySelector('.nav-btn[data-target="chart"]'));
};

window.selectAsset = function (btn) {
  document.querySelectorAll(".asset-pill").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.symbol = btn.dataset.symbol;
  state.assetName = btn.dataset.name;
  state.cat = btn.dataset.cat || "stock";
  state.isStock = btn.dataset.type !== "crypto";
  state.currency = btn.dataset.currency || "USD";
  enforceValidTimeframeForAsset(state.symbol);

  const titleEl = document.getElementById("activeAssetName");
  if (titleEl) titleEl.textContent = state.assetName;
  if (typeof window.loadDrawingsForCurrentSymbol === "function") window.loadDrawingsForCurrentSymbol();
  else if (typeof initChartDrawingAndIndicators === "function") initChartDrawingAndIndicators();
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
  enforceValidTimeframeForAsset(state.symbol);

  const titleEl = document.getElementById("activeAssetName");
  if (titleEl) titleEl.textContent = name;
  if (typeof window.loadDrawingsForCurrentSymbol === "function") window.loadDrawingsForCurrentSymbol();
  else if (typeof initChartDrawingAndIndicators === "function") initChartDrawingAndIndicators();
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
    switchToAsset(`${raw}=X`, `${base}/${quote} (Forex)`, true, quote === "JPY" ? "JPY" : quote === "IDR" ? "IDR" : quote);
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
  const nextTf = btn?.dataset?.tf || "1m";
  if (nextTf === "1s" && !isBinanceStreamSymbol(state.symbol)) {
    if (typeof window.showRadarToast === "function") {
      window.showRadarToast(
        "ℹ️ Timeframe 1s Khusus Kripto/PAXG",
        `Aset <strong>${escapeHtml(state.assetName)}</strong> memakai data interval minimal <strong>1m</strong> (bukan WebSocket 1 detik). Grafik tetap memakai 1m agar tidak membentuk garis datar palsu.`
      );
    }
    state.timeframe = "1m";
    syncTimeframeButtonsUI();
    return;
  }
  state.timeframe = nextTf;
  syncTimeframeButtonsUI();
  if (typeof window.loadDrawingsForCurrentSymbol === "function") window.loadDrawingsForCurrentSymbol();
  loadMarketData();
};

window.handleSidebarNav = function (target, btnEl) {
  document.body.classList.remove("mobile-tab-home", "mobile-tab-pasar", "mobile-tab-chart", "mobile-tab-academy", "mobile-tab-kabar");
  document.body.classList.add(`mobile-tab-${target}`);
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  if (target === "chart") {
    setTimeout(() => {
      resizeChartsToContainer();
      if (state.lastCandles.length) {
        syncAllChartSeriesData(state.lastCandles);
        updateRsiPanelDisplay(state.lastCandles, false);
        if (typeof runMlPredictionAndRender === "function") runMlPredictionAndRender();
      }
      showRecentBars();
    }, 60);
  }

  if (window.innerWidth < 768) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    document.querySelector(`[data-section="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
};
const switchMobileTab = window.handleSidebarNav;

// =========================================================================
// 10. AUTO-OFFLINE FIREBASE & PAUSE WEBSOCKET SAAT TAB DISEMBUNYIKAN
// =========================================================================
document.addEventListener("visibilitychange", () => {
  const dbRef = getFirebaseDbRef();
  if (document.hidden) {
    if (dbRef) { try { dbRef.goOffline(); } catch {} }
    if (liveStreamWs) { try { liveStreamWs.onclose = null; liveStreamWs.close(); } catch {} liveStreamWs = null; }
    if (boardTickerWs) { try { boardTickerWs.onclose = null; boardTickerWs.close(); } catch {} boardTickerWs = null; }
  } else {
    if (dbRef) { try { dbRef.goOnline(); } catch {} }
    if (!liveStreamWs || liveStreamWs.readyState > 1) startLiveFeedForActiveSymbol();
    if (!boardTickerWs || boardTickerWs.readyState > 1) startBoardLiveMultiTicker();
  }
});

window.addEventListener("DOMContentLoaded", async () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").then((reg) => reg.update()).catch(() => {});
  }

  await syncOfficialServerClock();
  setInterval(syncOfficialServerClock, 5 * 60 * 1000);

  enforceValidTimeframeForAsset(state.symbol);
  startMasterPerSecondEngine();
  if (typeof initFirebaseService === "function") initFirebaseService();
  checkAndShowLoginGate();
  initChart();
  initPartnerFirebaseSync();
  loadMarketData();
  loadBrokerQuotesBoard();
  loadDailyGreetingPulse(false);
  loadAllMarketIntelData(false);

  const startTab = new URLSearchParams(window.location.search).get("tab");
  if (startTab && ["home", "pasar", "chart", "academy", "kabar"].includes(startTab)) {
    handleSidebarNav(startTab, document.querySelector(`.nav-btn[data-target="${startTab}"]`));
  }
});