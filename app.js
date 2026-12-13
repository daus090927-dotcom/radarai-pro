// =========================================================================
// APP.JS — RadarAI Professional Analysis, Demo Simulator & IB Broker Hub (v5.1)
// =========================================================================

const USER_NAME_KEY = "radarai_user_display_name_v1";
const PARTNER_LINKS_KEY = "radarai_partner_links_v1";
const PARTNER_CLICKS_KEY = "radarai_partner_clicks_v1";
const PARTNER_ADMIN_PIN = "090927";

// KONFIGURASI KEMITRAAN BROKER (INTRODUCING BROKER / AFILIASI)
// Kamu bisa isi partnerUrl langsung di sini ATAU lewat Panel Mitra (tap judul Brokers 5x)
const BROKER_PARTNERS = [
  {
    id: "finex",
    name: "Finex Berjangka",
    regulator: "Bappebti & JFX",
    categories: ["commodity", "forex", "index"],
    badge: "Mitra Resmi • Spread Rendah",
    desc: "Eksekusi uang asli Emas XAU/USD, Forex & NASDAQ berizin resmi Bappebti.",
    defaultUrl: "https://finex.co.id",
    partnerUrl: "",
  },
  {
    id: "mifx",
    name: "MIFX (Monex Investindo)",
    regulator: "Bappebti & ICDX",
    categories: ["commodity", "forex", "index"],
    badge: "Pialang Terpopuler • 0.01 Lot",
    desc: "Trading Emas & Forex resmi diawasi Bappebti dengan eksekusi cepat.",
    defaultUrl: "https://mifx.com",
    partnerUrl: "",
  },
  {
    id: "tokocrypto",
    name: "Tokocrypto",
    regulator: "Bappebti & OJK",
    categories: ["crypto"],
    badge: "Bursa Kripto Resmi",
    desc: "Jual-beli Bitcoin, Ethereum & Solana uang asli berizin resmi di Indonesia.",
    defaultUrl: "https://www.tokocrypto.com/trade",
    partnerUrl: "",
  },
  {
    id: "indodax",
    name: "Indodax",
    regulator: "Bappebti & OJK",
    categories: ["crypto"],
    badge: "Deposit Rupiah 24 Jam",
    desc: "Marketplace aset kripto lokal resmi dengan pilihan koin lengkap.",
    defaultUrl: "https://indodax.com/market",
    partnerUrl: "",
  },
  {
    id: "stockbit",
    name: "Stockbit Sekuritas",
    regulator: "OJK & BEI",
    categories: ["stock", "index"],
    badge: "Saham IDX Resmi",
    desc: "Beli saham BBCA, BBRI, TLKM & IHSG secara sah diawasi OJK.",
    defaultUrl: "https://stockbit.com",
    partnerUrl: "",
  },
  {
    id: "ajaib",
    name: "Ajaib Sekuritas",
    regulator: "OJK & BEI",
    categories: ["stock"],
    badge: "Saham & Reksa Dana",
    desc: "Aplikasi investasi saham Indonesia praktis dan terdaftar resmi OJK.",
    defaultUrl: "https://ajaib.co.id",
    partnerUrl: "",
  },
];

let remotePartnerLinks = {};
let remotePartnerClicks = {};
let activeBrokerFilter = "matched";
let brokerHeaderTapCount = 0;

const state = {
  userName: localStorage.getItem(USER_NAME_KEY) || "Daus",
  symbol: "GC=F",
  assetName: "XAU/USD (Emas Dunia)",
  cat: "commodity",
  isStock: true,
  currency: "USD",
  timeframe: "4h",
  chartMode: "candle",
  lastCandles: [],
  analysis: null,
  showIndicators: true,
  showBB: true,
  showFibo: true,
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
let liveAreaSeries = null;
let volumeSeries = null;
let ema9Series = null;
let ema21Series = null;
let bbUpperSeries = null;
let bbLowerSeries = null;
let supportLine = null;
let resistanceLine = null;
let fiboPriceLines = [];

let rsiChart = null;
let rsiLineSeries = null;
let macdChart = null;
let macdLineSeries = null;
let macdSignalSeries = null;
let macdHistSeries = null;

let binanceWs = null;
let deferredInstallPrompt = null;
let historyLoading = false;
const historyExhausted = new Set();

// =========================================================================
// 1. SISTEM KEMITRAAN BROKER (INTRODUCING BROKER / AFILIASI & TRACKING)
// =========================================================================
function getSavedPartnerLinks() {
  try {
    return JSON.parse(localStorage.getItem(PARTNER_LINKS_KEY) || "{}");
  } catch {
    return {};
  }
}

function getSavedPartnerClicks() {
  try {
    return JSON.parse(localStorage.getItem(PARTNER_CLICKS_KEY) || "{}");
  } catch {
    return {};
  }
}

function resolvePartnerUrl(partner) {
  const localLinks = getSavedPartnerLinks();
  const rawUrl = (
    remotePartnerLinks[partner.id] ||
    localLinks[partner.id] ||
    partner.partnerUrl ||
    partner.defaultUrl
  ).trim();

  const isAffiliateSet = Boolean(
    (remotePartnerLinks[partner.id] || localLinks[partner.id] || partner.partnerUrl || "").trim()
  );

  try {
    const u = new URL(rawUrl);
    if (!u.searchParams.has("utm_source")) {
      u.searchParams.set("utm_source", "radarai");
      u.searchParams.set("utm_medium", "ib_partner");
    }
    return { url: u.toString(), isAffiliateSet };
  } catch {
    return { url: rawUrl || partner.defaultUrl, isAffiliateSet };
  }
}

function initPartnerFirebaseSync() {
  try {
    const dbRef = typeof fbDb !== "undefined" && fbDb ? fbDb : window.firebase?.database?.();
    if (!dbRef) return;

    dbRef.ref("partner_links").on("value", (snap) => {
      const val = snap.val();
      if (val && typeof val === "object") {
        remotePartnerLinks = val;
        localStorage.setItem(PARTNER_LINKS_KEY, JSON.stringify(val));
        renderInAppBrokerLinks();
      }
    });

    dbRef.ref("partner_stats").on("value", (snap) => {
      const val = snap.val();
      if (val && typeof val === "object") {
        remotePartnerClicks = val;
      }
    });
  } catch {}
}

window.trackPartnerReferralClick = function (partnerId) {
  const clicks = getSavedPartnerClicks();
  clicks[partnerId] = (Number(clicks[partnerId]) || 0) + 1;
  localStorage.setItem(PARTNER_CLICKS_KEY, JSON.stringify(clicks));

  try {
    const dbRef = typeof fbDb !== "undefined" && fbDb ? fbDb : window.firebase?.database?.();
    if (dbRef) {
      dbRef.ref(`partner_stats/${partnerId}`).transaction((cur) => (Number(cur) || 0) + 1);
    }
  } catch {}
};

window.setBrokerTabFilter = function (filterMode) {
  activeBrokerFilter = filterMode;
  renderInAppBrokerLinks();
};

function renderInAppBrokerLinks() {
  const box = document.getElementById("inAppBrokerLinksList");
  if (!box) return;

  let filtered = BROKER_PARTNERS;
  if (activeBrokerFilter === "matched") {
    filtered = BROKER_PARTNERS.filter((b) => b.categories.includes(state.cat));
    if (!filtered.length) filtered = BROKER_PARTNERS;
  } else if (activeBrokerFilter !== "all") {
    filtered = BROKER_PARTNERS.filter((b) => b.categories.includes(activeBrokerFilter));
  }

  const filterTabs = [
    { id: "matched", label: "Sesuai Aset" },
    { id: "all", label: "Semua Mitra" },
    { id: "commodity", label: "Emas & Forex" },
    { id: "crypto", label: "Kripto" },
    { id: "stock", label: "Saham IDX" },
  ];

  const tabsHtml = `
    <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none;">
      ${filterTabs
        .map(
          (t) => `<button type="button" onclick="setBrokerTabFilter('${t.id}')" style="flex:0 0 auto;padding:5px 11px;border-radius:999px;border:1px solid ${
            activeBrokerFilter === t.id ? "#ffffff" : "rgba(129,140,248,0.3)"
          };background:${activeBrokerFilter === t.id ? "#ffffff" : "rgba(8,11,24,0.85)"};color:${
            activeBrokerFilter === t.id ? "#090d1c" : "#cbd5e1"
          };font-size:11px;font-weight:800;">${t.label}</button>`
        )
        .join("")}
    </div>
  `;

  const setupBarHtml = state.analysis
    ? `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:13px;background:rgba(6,9,20,0.82);border:1px solid rgba(52,211,153,0.3);">
      <div style="font-size:11px;color:#e2e8f0;line-height:1.4;">
        Setup Aktif: <strong>${state.assetName}</strong> • Entry <strong>${state.analysis.entryFormatted}</strong> • TP <strong style="color:#34d399;">${state.analysis.tpFormatted}</strong>
      </div>
      <button type="button" onclick="copyBrokerSignalSetup()" class="copy-sig-btn" style="flex-shrink:0;">📋 Salin</button>
    </div>`
    : "";

  const cardsHtml = filtered
    .map((p) => {
      const { url, isAffiliateSet } = resolvePartnerUrl(p);
      return `
        <a href="${url}" target="_blank" rel="noopener noreferrer" onclick="trackPartnerReferralClick('${p.id}')"
           style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border-radius:15px;background:rgba(37,99,235,0.14);border:1px solid rgba(129,140,248,0.35);text-decoration:none;color:#ffffff;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
              <strong style="font-size:13.5px;color:#ffffff;">${p.name}</strong>
              <span style="font-size:10px;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,0.2);color:#34d399;font-weight:800;">${p.regulator}</span>
              ${
                isAffiliateSet
                  ? `<span style="font-size:10px;padding:2px 7px;border-radius:999px;background:rgba(245,158,11,0.22);color:#fbbf24;font-weight:800;">✓ Mitra Resmi</span>`
                  : ""
              }
            </div>
            <span style="display:block;font-size:11.5px;color:#cbd5e1;line-height:1.4;">${p.desc}</span>
          </div>
          <span style="padding:7px 12px;border-radius:999px;background:linear-gradient(135deg,#059669,#10b981);color:#ffffff;font-size:11px;font-weight:800;white-space:nowrap;flex-shrink:0;">
            Buka Akun ↗
          </span>
        </a>`;
    })
    .join("");

  box.innerHTML = `${tabsHtml}${setupBarHtml}${cardsHtml}`;
}

window.openPartnerAffiliateManager = function () {
  let modal = document.getElementById("partnerManagerModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "partnerManagerModal";
    modal.className = "modal-backdrop";
    modal.onclick = (e) => {
      if (e.target === modal) modal.style.display = "none";
    };
    document.body.appendChild(modal);
  }

  const savedLinks = getSavedPartnerLinks();
  const localClicks = getSavedPartnerClicks();

  const rowsHtml = BROKER_PARTNERS.map((p) => {
    const curVal = remotePartnerLinks[p.id] || savedLinks[p.id] || p.partnerUrl || "";
    const clicks = Math.max(Number(remotePartnerClicks[p.id]) || 0, Number(localClicks[p.id]) || 0);
    return `
      <div style="padding:10px;border-radius:12px;background:rgba(6,9,20,0.85);border:1px solid rgba(129,140,248,0.24);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
          <strong style="font-size:12.5px;color:#fff;">${p.name} <small style="color:#94a3b8;">(${p.regulator})</small></strong>
          <span style="font-size:11px;color:#34d399;font-weight:800;">👆 ${clicks} Klik</span>
        </div>
        <input type="url" data-partner-id="${p.id}" value="${curVal}" placeholder="Tempel link IB / Referral ${p.name}..."
          style="width:100%;min-height:38px;border-radius:10px;background:#0f172a;border:1px solid rgba(129,140,248,0.35);color:#fff;padding:0 10px;font-size:12px;" />
      </div>
    `;
  }).join("");

  modal.style.display = "flex";
  modal.innerHTML = `
    <div class="modal-window glass-panel" style="max-width:480px;">
      <div class="modal-top-bar">
        <strong style="font-size:14.5px;color:#fbbf24;">🤝 Pengelola Link Kemitraan Broker (IB / Afiliasi)</strong>
        <button type="button" class="close-modal-btn" onclick="document.getElementById('partnerManagerModal').style.display='none'">✕ Tutup</button>
      </div>
      <div class="modal-body-scroll" style="display:flex;flex-direction:column;gap:10px;">
        <p style="font-size:11.5px;color:#cbd5e1;margin:0;line-height:1.45;">
          Tempel tautan mitra resmi milikmu dari dashboard IB <strong>Finex, MIFX, Tokocrypto, Indodax, atau Stockbit</strong>. Link otomatis tersimpan dan dipakai oleh seluruh pengguna RadarAI.
        </p>
        ${rowsHtml}
        <button type="button" onclick="savePartnerAffiliateLinks()" style="padding:12px;border-radius:14px;border:none;background:linear-gradient(135deg,#059669,#10b981);color:#fff;font-size:13px;font-weight:800;">
          💾 Simpan Semua Link Mitra
        </button>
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
    if (dbRef) {
      await dbRef.ref("partner_links").set(updated);
    }
  } catch {}

  renderInAppBrokerLinks();
  const modal = document.getElementById("partnerManagerModal");
  if (modal) modal.style.display = "none";
  showOrderToast("✅ Link kemitraan broker berhasil disimpan!");
};

// =========================================================================
// 2. INISIALISASI GRAFIK CANDLESTICK + ZOOM IDEAL + GESER RIWAYAT LAMA
// =========================================================================
function initChart() {
  const container = document.getElementById("tv-chart");
  if (!container || !window.LightweightCharts) return;

  chart = LightweightCharts.createChart(container, {
    width: container.clientWidth || 340,
    height: window.innerWidth < 768 ? 290 : 385,
    layout: {
      background: { type: "solid", color: "transparent" },
      textColor: "#94a3b8",
      fontFamily: "'JetBrains Mono', monospace",
    },
    grid: {
      vertLines: { color: "rgba(129, 140, 248, 0.06)" },
      horzLines: { color: "rgba(129, 140, 248, 0.06)" },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    rightPriceScale: {
      borderColor: "rgba(129, 140, 248, 0.2)",
      autoScale: true,
      scaleMargins: { top: 0.12, bottom: 0.18 },
    },
    timeScale: {
      borderColor: "rgba(129, 140, 248, 0.2)",
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 8,
      barSpacing: window.innerWidth < 768 ? 7 : 9,
      minBarSpacing: 3,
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

  liveAreaSeries = chart.addAreaSeries({
    topColor: "rgba(56, 189, 248, 0.35)",
    bottomColor: "rgba(56, 189, 248, 0.0)",
    lineColor: "#38bdf8",
    lineWidth: 2,
    visible: false,
  });

  ema9Series = chart.addLineSeries({
    color: "#38bdf8",
    lineWidth: 1.8,
    priceLineVisible: false,
    lastValueVisible: false,
  });

  ema21Series = chart.addLineSeries({
    color: "#fbbf24",
    lineWidth: 1.8,
    priceLineVisible: false,
    lastValueVisible: false,
  });

  bbUpperSeries = chart.addLineSeries({
    color: "rgba(168, 85, 247, 0.65)",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dotted,
    priceLineVisible: false,
    lastValueVisible: false,
  });

  bbLowerSeries = chart.addLineSeries({
    color: "rgba(168, 85, 247, 0.65)",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dotted,
    priceLineVisible: false,
    lastValueVisible: false,
  });

  volumeSeries = chart.addHistogramSeries({
    priceFormat: { type: "volume" },
    priceScaleId: "",
  });
  volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

  injectProControls(container);
  initSubCharts(container);
  attachInfiniteHistoryScroll();

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      if (container.clientWidth > 0 && chart) {
        chart.applyOptions({
          width: container.clientWidth,
          height: window.innerWidth < 768 ? 290 : 385,
        });
        if (rsiChart) rsiChart.applyOptions({ width: container.clientWidth });
        if (macdChart) macdChart.applyOptions({ width: container.clientWidth });
      }
    }).observe(container);
  }
}

function showRecentBars(customBars) {
  if (!chart || !state.lastCandles.length) return;
  const n = state.lastCandles.length;
  const visibleCount = customBars || (window.innerWidth < 768 ? 55 : 90);
  chart.timeScale().setVisibleLogicalRange({
    from: Math.max(0, n - visibleCount),
    to: n + 5,
  });
}

function attachInfiniteHistoryScroll() {
  if (!chart) return;
  chart.timeScale().subscribeVisibleLogicalRangeChange(async (range) => {
    if (!range || historyLoading || !state.lastCandles.length) return;
    if (range.from > 20 || state.lastCandles.length > 5000) return;

    const key = `${state.symbol}_${state.timeframe}`;
    if (historyExhausted.has(key)) return;

    if (!state.symbol.endsWith("USDT")) {
      historyExhausted.add(key);
      return;
    }

    historyLoading = true;
    try {
      const oldestSec = state.lastCandles[0].time;
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(state.symbol)}&interval=${state.timeframe}&limit=1000&endTime=${oldestSec * 1000 - 1}`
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

        candleSeries.setData(merged.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
        if (liveAreaSeries) liveAreaSeries.setData(merged.map((c) => ({ time: c.time, value: c.close })));
        if (volumeSeries) {
          volumeSeries.setData(
            merged.map((c) => ({
              time: c.time,
              value: c.volume,
              color: c.close >= c.open ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)",
            }))
          );
        }
        renderIndicators(merged);

        if (beforeRange && addedCount > 0) {
          chart.timeScale().setVisibleLogicalRange({
            from: beforeRange.from + addedCount,
            to: beforeRange.to + addedCount,
          });
        }
      }
    } catch {} finally {
      historyLoading = false;
    }
  });
}

function injectProControls(chartEl) {
  if (document.getElementById("indicatorControlBar")) return;
  const bar = document.createElement("div");
  bar.id = "indicatorControlBar";
  bar.innerHTML = `
    <button type="button" class="active" onclick="setChartVisualMode('candle', this)">🕯️ Lilin</button>
    <button type="button" onclick="setChartVisualMode('line', this)">📈 Garis</button>
    <button type="button" id="toggleIndBtn" class="active" onclick="toggleChartIndicators()">EMA 9/21</button>
    <button type="button" id="toggleBBBtn" class="active" onclick="toggleBollingerBands()">Bollinger</button>
    <button type="button" id="toggleFiboBtn" class="active" onclick="toggleFibonacciLevels()">Fibonacci</button>
    <button type="button" onclick="showRecentBars()">🎯 Fokus Terbaru</button>
    <button type="button" onclick="scanCurrentRadarChartWithAI()">📸 Scan Vision AI</button>
  `;
  chartEl.parentNode.insertBefore(bar, chartEl);
}

function initSubCharts(mainEl) {
  const anchor = document.getElementById("chartWrapper") || mainEl;
  if (!document.getElementById("rsiChartWrapper")) {
    const rsiWrap = document.createElement("div");
    rsiWrap.id = "rsiChartWrapper";
    rsiWrap.className = "glass-panel";
    rsiWrap.style.padding = "10px 12px 4px";
    rsiWrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-bottom:4px;">
        <strong>RSI Wilder (14)</strong>
        <span id="rsiSubStatusText" style="font-weight:700;color:#d8b4fe;">-</span>
      </div>
      <div id="tv-rsi-chart" style="width:100%;height:90px;"></div>
    `;
    anchor.insertAdjacentElement("afterend", rsiWrap);

    rsiChart = LightweightCharts.createChart(document.getElementById("tv-rsi-chart"), {
      width: mainEl.clientWidth || 320,
      height: 90,
      layout: { background: { type: "solid", color: "transparent" }, textColor: "#64748b", fontSize: 10 },
      grid: { vertLines: { color: "rgba(255,255,255,0.03)" }, horzLines: { color: "rgba(255,255,255,0.03)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true },
    });
    rsiLineSeries = rsiChart.addLineSeries({ color: "#c084fc", lineWidth: 2, priceLineVisible: false });
    rsiLineSeries.createPriceLine({ price: 70, color: "rgba(244,63,94,0.6)", lineStyle: 2, title: "70" });
    rsiLineSeries.createPriceLine({ price: 30, color: "rgba(16,185,129,0.6)", lineStyle: 2, title: "30" });
  }

  if (!document.getElementById("macdChartWrapper")) {
    const macdWrap = document.createElement("div");
    macdWrap.id = "macdChartWrapper";
    macdWrap.className = "glass-panel";
    macdWrap.style.padding = "10px 12px 4px";
    macdWrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-bottom:4px;">
        <strong>MACD (12, 26, 9)</strong>
        <span id="macdStatusText" style="font-weight:700;">-</span>
      </div>
      <div id="tv-macd-chart" style="width:100%;height:95px;"></div>
    `;
    document.getElementById("rsiChartWrapper").insertAdjacentElement("afterend", macdWrap);

    macdChart = LightweightCharts.createChart(document.getElementById("tv-macd-chart"), {
      width: mainEl.clientWidth || 320,
      height: 95,
      layout: { background: { type: "solid", color: "transparent" }, textColor: "#64748b", fontSize: 10 },
      grid: { vertLines: { color: "rgba(255,255,255,0.03)" }, horzLines: { color: "rgba(255,255,255,0.03)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true },
    });
    macdHistSeries = macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
    macdLineSeries = macdChart.addLineSeries({ color: "#38bdf8", lineWidth: 1.8, priceLineVisible: false });
    macdSignalSeries = macdChart.addLineSeries({ color: "#f59e0b", lineWidth: 1.8, priceLineVisible: false });
  }
}

// =========================================================================
// 3. SAPAAN PERSONAL & RINGKASAN PASAR HARIAN (BITCOIN, EMAS, FOREX, IHSG)
// =========================================================================
window.promptChangeUserName = function () {
  const next = prompt("Masukkan nama panggilanmu untuk sapaan RadarAI:", state.userName);
  if (next && next.trim()) {
    state.userName = next.trim().slice(0, 24);
    localStorage.setItem(USER_NAME_KEY, state.userName);
    const sideName = document.getElementById("sidebarUserName");
    if (sideName) sideName.textContent = state.userName;
    renderAnalysisUI();
    loadDailyGreetingPulse();
  }
};

async function loadDailyGreetingPulse() {
  const greetBox = document.getElementById("dailyPersonalGreetingText");
  const pulseChips = document.getElementById("dailyMarketPulseChips");
  if (!greetBox) return;

  const hourWib = (new Date().getUTCHours() + 7) % 24;
  const timeGreet =
    hourWib < 11 ? "Selamat pagi" : hourWib < 15 ? "Selamat siang" : hourWib < 19 ? "Selamat sore" : "Selamat malam";

  greetBox.innerHTML = `${timeGreet}, <strong>${state.userName}</strong>! Memeriksa kondisi Emas, Bitcoin, Forex & IHSG hari ini...`;

  const targets = [
    { symbol: "BTCUSDT", label: "Bitcoin", cur: "USD" },
    { symbol: "GC=F", label: "Emas XAU", cur: "USD" },
    { symbol: "EURUSD=X", label: "EUR/USD", cur: "USD" },
    { symbol: "^JKSE", label: "IHSG", cur: "IDR" },
  ];

  const results = await Promise.all(
    targets.map(async (t) => {
      const d = await fetchUniversalCandles(t.symbol, "1d").catch(() => null);
      return { ...t, price: d?.price || 0, chg: d?.changePct || 0 };
    })
  );

  const valid = results.filter((r) => r.price > 0);
  if (valid.length > 0) {
    const summarySentences = valid.map((r) => {
      const arah = r.chg >= 0 ? `naik <strong>+${r.chg.toFixed(2)}%</strong>` : `turun <strong>${r.chg.toFixed(2)}%</strong>`;
      return `${r.label} ${arah}`;
    });
    greetBox.innerHTML = `👋 ${timeGreet}, <strong>${state.userName}</strong>! Hari ini ${summarySentences.join(", ")}.`;

    if (pulseChips) {
      pulseChips.innerHTML = valid
        .map((r) => {
          const up = r.chg >= 0;
          return `<button type="button" onclick="selectQuoteInstrument('${r.symbol}')" style="padding:4px 9px;border-radius:999px;border:1px solid ${up ? "rgba(52,211,153,0.4)" : "rgba(251,113,133,0.4)"};background:rgba(6,9,20,0.75);color:#fff;font-size:11px;font-weight:700;white-space:nowrap;">
            ${r.label}: <span style="color:${up ? "#34d399" : "#fb7185"};">${up ? "+" : ""}${r.chg.toFixed(2)}%</span>
          </button>`;
        })
        .join("");
    }
  }
}

window.speakDailyGreeting = function () {
  if (!("speechSynthesis" in window)) return;
  const text = document.getElementById("dailyPersonalGreetingText")?.innerText || "";
  if (!text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "id-ID";
  u.rate = 1.03;
  window.speechSynthesis.speak(u);
};

// =========================================================================
// 4. PENGAMBIL DATA UNIVERSAL (1000 CANDLE KRIPTO + MULTI-SOURCE GLOBAL)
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
  if (symbol.endsWith("USDT")) {
    for (const host of ["https://data-api.binance.vision", "https://api1.binance.com"]) {
      try {
        const res = await fetch(`${host}/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${tf}&limit=1000`);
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
          source: "Live Binance",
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
          source: json.source || "Twelve Data Live",
          candles,
        };
      }
    }
  } catch {}

  if (symbol === "GC=F") {
    try {
      const bTf = ["15m", "1h", "4h", "1d"].includes(tf) ? tf : "4h";
      const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=${bTf}&limit=500`);
      if (res.ok) {
        const rows = await res.json();
        const candles = normalizeCandles(
          rows.map((r) => ({
            time: Math.floor(Number(r[0]) / 1000),
            open: parseFloat(r[1]), high: parseFloat(r[2]), low: parseFloat(r[3]), close: parseFloat(r[4]), volume: parseFloat(r[5]),
          }))
        );
        if (candles.length >= 5) {
          const last = candles[candles.length - 1].close;
          const prev = candles[candles.length - 2].close;
          return { price: last, changePct: +(((last - prev) / prev) * 100).toFixed(2), source: "Live Bullion XAU", candles };
        }
      }
    } catch {}
  }

  if (symbol.endsWith("=X")) {
    try {
      const pair = symbol.replace("=X", "");
      const base = pair.slice(0, 3), quote = pair.slice(3, 6);
      const end = new Date(), start = new Date(Date.now() - 180 * 86400 * 1000);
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
  stopBinanceWebSocket();
  const badge = document.getElementById("apiStatusBadge");
  if (badge) badge.textContent = "● Memuat Live...";
  if (typeof updateFavoriteButtonUI === "function") updateFavoriteButtonUI();
  renderInAppBrokerLinks();

  const data = await fetchUniversalCandles(state.symbol, state.timeframe);
  if (data && data.candles.length >= 4) {
    applyChartData(data.candles, data.source, data.price, data.changePct);
    if (!state.isStock && state.symbol.endsWith("USDT")) {
      connectBinanceWebSocket(state.symbol, state.timeframe);
    }
    return;
  }

  if (badge) {
    badge.textContent = "⚠️ Data Belum Tersedia";
    badge.className = "status-badge sim";
  }
  const plainBox = document.getElementById("easyPlainVerdict");
  if (plainBox) {
    plainBox.innerHTML = `<strong>Info Jujur:</strong> Data pasar untuk <strong>${state.assetName}</strong> sedang tidak tersedia dari server bursa. Klik <strong>🔄 Segarkan</strong> atau pilih instrumen lain.`;
  }
}

function applyChartData(candles, sourceLabel, livePrice, changePct) {
  state.lastCandles = candles;
  const latest = candles[candles.length - 1];
  const displayPrice = Number(livePrice) || latest.close;

  const badge = document.getElementById("apiStatusBadge");
  if (badge) {
    badge.textContent = `● ${sourceLabel} (${candles.length} lilin)`;
    badge.className = "status-badge live";
  }

  const priceEl = document.getElementById("livePrice");
  if (priceEl) priceEl.textContent = formatAssetPrice(displayPrice, state.currency);

  const pct = Number.isFinite(changePct)
    ? changePct
    : candles.length >= 2
    ? +(((displayPrice - candles[candles.length - 2].close) / candles[candles.length - 2].close) * 100).toFixed(2)
    : 0;
  const changeEl = document.getElementById("priceChange");
  if (changeEl) {
    changeEl.textContent = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
    changeEl.className = `change-pill ${pct >= 0 ? "positive" : "negative"}`;
  }

  if (candleSeries) {
    candleSeries.setData(candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  }
  if (liveAreaSeries) {
    liveAreaSeries.setData(candles.map((c) => ({ time: c.time, value: c.close })));
  }
  if (volumeSeries) {
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time,
        value: c.volume,
        color: c.close >= c.open ? "rgba(16,185,129,0.28)" : "rgba(244,63,94,0.28)",
      }))
    );
  }

  renderIndicators(candles);
  renderAnalysisUI();
  renderInAppBrokerLinks();
  renderInAppPositions();
  calculateRiskReward();

  showRecentBars();
}

// =========================================================================
// 5. INDIKATOR GRAFIK (EMA 9/21, BOLLINGER, FIBONACCI, RSI, MACD)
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

function computeBollinger(candles, period = 20, mult = 2) {
  const upper = [], lower = [];
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) sum += candles[i - j].close;
    const sma = sum / period;
    let sq = 0;
    for (let j = 0; j < period; j++) sq += Math.pow(candles[i - j].close - sma, 2);
    const sd = Math.sqrt(sq / period);
    upper.push({ time: candles[i].time, value: sma + mult * sd });
    lower.push({ time: candles[i].time, value: sma - mult * sd });
  }
  return { upper, lower };
}

function computeRsiSeries(candles, period = 14) {
  if (candles.length <= period) return [];
  const res = [];
  let g = 0, l = 0;
  for (let i = 1; i <= period; i++) {
    const d = candles[i].close - candles[i - 1].close;
    if (d >= 0) g += d; else l -= d;
  }
  let ag = g / period, al = l / period;
  res.push({ time: candles[period].time, value: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
  for (let i = period + 1; i < candles.length; i++) {
    const d = candles[i].close - candles[i - 1].close;
    ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
    al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
    res.push({ time: candles[i].time, value: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
  }
  return res;
}

function computeMacdSeries(candles) {
  const e12 = computeEMASeries(candles, 12);
  const e26 = computeEMASeries(candles, 26);
  const macdLine = candles.map((c, i) => ({ time: c.time, value: e12[i].value - e26[i].value }));
  const k9 = 2 / 10;
  let sig = macdLine[0]?.value || 0;
  const signalLine = macdLine.map((m, i) => {
    if (i > 0) sig = m.value * k9 + sig * (1 - k9);
    return { time: m.time, value: sig };
  });
  const hist = macdLine.map((m, i) => {
    const d = m.value - signalLine[i].value;
    return { time: m.time, value: d, color: d >= 0 ? "rgba(16,185,129,0.65)" : "rgba(244,63,94,0.65)" };
  });
  return { macdLine, signalLine, hist };
}

function renderIndicators(candles) {
  if (!ema9Series || !ema21Series) return;
  if (state.showIndicators) {
    ema9Series.setData(computeEMASeries(candles, 9));
    ema21Series.setData(computeEMASeries(candles, 21));
  } else {
    ema9Series.setData([]);
    ema21Series.setData([]);
  }

  if (bbUpperSeries && bbLowerSeries) {
    if (state.showBB && candles.length >= 20) {
      const bb = computeBollinger(candles);
      bbUpperSeries.setData(bb.upper);
      bbLowerSeries.setData(bb.lower);
    } else {
      bbUpperSeries.setData([]);
      bbLowerSeries.setData([]);
    }
  }

  drawFibonacciLevels(candles);

  if (rsiLineSeries && candles.length > 15) {
    const rData = computeRsiSeries(candles);
    rsiLineSeries.setData(rData);
    if (rsiChart) rsiChart.timeScale().fitContent();
    const lastR = rData[rData.length - 1]?.value || 50;
    const rTxt = document.getElementById("rsiSubStatusText");
    if (rTxt) {
      rTxt.textContent = lastR >= 70 ? `🔥 ${lastR.toFixed(1)} (Jenuh Beli)` : lastR <= 30 ? `💎 ${lastR.toFixed(1)} (Diskon)` : `⚖️ ${lastR.toFixed(1)} (Sehat)`;
      rTxt.style.color = lastR >= 70 ? "#fb7185" : lastR <= 30 ? "#34d399" : "#d8b4fe";
    }
  }

  if (macdLineSeries && candles.length > 26) {
    const m = computeMacdSeries(candles);
    macdHistSeries.setData(m.hist);
    macdLineSeries.setData(m.macdLine);
    macdSignalSeries.setData(m.signalLine);
    if (macdChart) macdChart.timeScale().fitContent();
    const lastH = m.hist[m.hist.length - 1]?.value || 0;
    const mTxt = document.getElementById("macdStatusText");
    if (mTxt) {
      mTxt.textContent = lastH >= 0 ? "🟢 Momentum Naik" : "🔴 Momentum Turun";
      mTxt.style.color = lastH >= 0 ? "#34d399" : "#fb7185";
    }
  }
}

function drawSupportResistanceLines(sup, res) {
  if (!candleSeries) return;
  if (supportLine) try { candleSeries.removePriceLine(supportLine); } catch {}
  if (resistanceLine) try { candleSeries.removePriceLine(resistanceLine); } catch {}
  if (state.chartMode === "line" || !sup || !res) return;

  resistanceLine = candleSeries.createPriceLine({
    price: res, color: "#10b981", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "Atap / Res",
  });
  supportLine = candleSeries.createPriceLine({
    price: sup, color: "#f43f5e", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "Lantai / Sup",
  });
}

function drawFibonacciLevels(candles) {
  fiboPriceLines.forEach((pl) => { try { candleSeries.removePriceLine(pl); } catch {} });
  fiboPriceLines = [];
  if (!state.showFibo || !candleSeries || candles.length < 15 || state.chartMode === "line") return;

  const slice = candles.slice(-50);
  const hi = Math.max(...slice.map((c) => c.high));
  const lo = Math.min(...slice.map((c) => c.low));
  const diff = hi - lo;
  if (diff <= 0) return;

  [
    { r: 0.382, lbl: "Fibo 38.2%", col: "rgba(56,189,248,0.65)" },
    { r: 0.618, lbl: "Fibo 61.8%", col: "rgba(244,114,182,0.8)" },
  ].forEach((lv) => {
    fiboPriceLines.push(
      candleSeries.createPriceLine({ price: hi - diff * lv.r, color: lv.col, lineWidth: 1, lineStyle: 3, axisLabelVisible: true, title: lv.lbl })
    );
  });
}

function setChartVisualMode(mode, btn) {
  state.chartMode = mode;
  document.querySelectorAll("#indicatorControlBar button").forEach((b) => {
    if (b.textContent.includes("Lilin") || b.textContent.includes("Garis")) b.classList.remove("active");
  });
  if (btn) btn.classList.add("active");
  if (candleSeries && liveAreaSeries) {
    candleSeries.applyOptions({ visible: mode === "candle" });
    liveAreaSeries.applyOptions({ visible: mode === "line" });
  }
}

function toggleChartIndicators() {
  state.showIndicators = !state.showIndicators;
  document.getElementById("toggleIndBtn")?.classList.toggle("active", state.showIndicators);
  if (state.lastCandles.length) renderIndicators(state.lastCandles);
}

function toggleBollingerBands() {
  state.showBB = !state.showBB;
  document.getElementById("toggleBBBtn")?.classList.toggle("active", state.showBB);
  if (state.lastCandles.length) renderIndicators(state.lastCandles);
}

function toggleFibonacciLevels() {
  state.showFibo = !state.showFibo;
  document.getElementById("toggleFiboBtn")?.classList.toggle("active", state.showFibo);
  if (state.lastCandles.length) drawFibonacciLevels(state.lastCandles);
}

function toggleProChartTools() {
  const active = document.body.classList.toggle("show-pro-tools");
  const btn = document.getElementById("toggleProToolsBtn");
  if (btn) btn.textContent = active ? "✕ Tutup Indikator" : "⚙️ Indikator";
}

function toggleFullscreenChart() {
  document.getElementById("chartWrapper")?.classList.toggle("fullscreen-mode");
}

// =========================================================================
// 6. TAMPILAN ANALISIS TAJAM & JUJUR + VISION AI
// =========================================================================
function renderAnalysisUI() {
  if (!state.lastCandles.length || typeof runMarketAnalysis !== "function") return;
  const a = runMarketAnalysis(
    state.lastCandles,
    { symbol: state.symbol, name: state.assetName, isStock: state.isStock, currency: state.currency },
    state.userName
  );
  state.analysis = a;
  drawSupportResistanceLines(a.support, a.resistance);

  const dirBadge = document.getElementById("signalDirectionBadge");
  if (dirBadge) {
    dirBadge.textContent = a.actionLabel;
    dirBadge.className = `sig-pill ${a.action === "BUY" ? "buy" : a.action === "SELL" ? "sell" : "wait"}`;
  }
  const confTag = document.getElementById("signalConfidenceTag");
  if (confTag) confTag.textContent = `Skor ${a.score}% • R:R ${a.rrRatio}:1 • RSI ${a.rsi}`;

  const plainBox = document.getElementById("easyPlainVerdict");
  if (plainBox) {
    if (a.action === "BUY") {
      plainBox.innerHTML = `<strong>Kesimpulan Jujur:</strong> Struktur mendukung <strong>BELI</strong> di <strong>${a.entryFormatted}</strong> (Target <strong>${a.tpFormatted}</strong>, Batas Rugi <strong>${a.slFormatted}</strong>).`;
    } else if (a.action === "SELL") {
      plainBox.innerHTML = `<strong>Kesimpulan Jujur:</strong> Tekanan jual aktif — peluang <strong>JUAL</strong> menuju <strong>${a.tpFormatted}</strong> dengan batas aman <strong>${a.slFormatted}</strong>.`;
    } else {
      plainBox.innerHTML = `<strong>Kesimpulan Jujur:</strong> Disarankan <strong>TUNGGU (WAIT)</strong> — tunggu tembus atap <strong>${a.resistanceFormatted}</strong> atau pantulan di lantai <strong>${a.supportFormatted}</strong>.`;
    }
  }

  const setTxt = (id, txt, col) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = txt;
    if (col) el.style.color = col;
  };
  setTxt("qaEntryText", a.entryFormatted);
  setTxt("qaTargetText", `${a.tpFormatted} (+${a.tpPercent}%)`, "#34d399");
  setTxt("qaSupportText", `${a.slFormatted} (-${a.slPercent}%)`, "#fb7185");
  setTxt(
    "qaTrendText",
    a.status === "BULLISH" ? "Naik (Bullish) ↗" : a.status === "BEARISH" ? "Turun (Bearish) ↘" : "Mendatar / Tunggu ⚖️",
    a.status === "BULLISH" ? "#34d399" : a.status === "BEARISH" ? "#fb7185" : "#fbbf24"
  );

  const reasonsBox = document.getElementById("honestReasonsList");
  if (reasonsBox && Array.isArray(a.reasons)) {
    reasonsBox.innerHTML = a.reasons.map((r) => `<li>${r}</li>`).join("");
  }

  const isPro = Boolean(document.getElementById("proModeToggle")?.checked);
  setTxt("modeLabel", isPro ? "Mode Pro" : "Bahasa Manusia");
  const aiEl = document.getElementById("aiGreetingText");
  if (aiEl) aiEl.innerHTML = isPro ? a.proText : a.humanText;
  setTxt("riseDateText", a.riseWindow);
  setTxt("dropDateText", a.dropWindow);
  setTxt("bullScoreText", `${a.score}%`);
  const bar = document.getElementById("bullScoreBar");
  if (bar) bar.style.width = `${a.score}%`;

  if (typeof updateAIWorkforce === "function") {
    updateAIWorkforce(
      { symbol: state.symbol, name: state.assetName, isStock: state.isStock },
      a,
      state.lastCandles
    );
  }
}

function copyBrokerSignalSetup() {
  const a = state.analysis;
  if (!a) return;
  const text = `📊 ANALISIS RADARAI (${state.timeframe.toUpperCase()})\nAset: ${state.assetName}\nAksi: ${a.actionLabel}\nEntry: ${a.entryFormatted}\nTake Profit: ${a.tpFormatted} (+${a.tpPercent}%)\nStop Loss: ${a.slFormatted} (-${a.slPercent}%)\nRasio R:R: ${a.rrRatio}:1 | RSI: ${a.rsi}`;
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  showOrderToast("📋 Setup sinyal berhasil disalin!");
}

async function scanCurrentRadarChartWithAI() {
  if (!chart || typeof chart.takeScreenshot !== "function") {
    showOrderToast("⚠️ Grafik belum siap dipindai.", true);
    return;
  }
  handleSidebarNav("ai", document.querySelector('.nav-btn[data-target="ai"]'));
  const replyBox = document.getElementById("assistantReplyBox");
  if (replyBox) replyBox.innerHTML = `<span style="color:#38bdf8;">📸 Memindai kanvas grafik dengan Gemini Vision AI...</span>`;
  try {
    const dataUrl = chart.takeScreenshot().toDataURL("image/png");
    const res = await fetch("/api/ai-analyst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: `Pindai grafik ${state.assetName} (${state.timeframe}) secara tajam dan jujur.`,
        assetName: state.assetName,
        symbol: state.symbol,
        livePrice: formatAssetPrice(state.lastCandles[state.lastCandles.length - 1]?.close, state.currency),
        analysis: state.analysis,
        imageBase64: dataUrl,
      }),
    });
    const json = await res.json();
    if (replyBox) {
      replyBox.innerHTML = `<strong style="color:#34d399;">👁️ Gemini Chart Vision:</strong><div style="white-space:pre-line;margin-top:4px;">${json.reply || json.consensus}</div>`;
    }
  } catch {
    if (replyBox) replyBox.textContent = "⚠️ Koneksi Vision terganggu. Gunakan data kuantitatif di atas.";
  }
}

function speakAnalysis() {
  if (!("speechSynthesis" in window)) return;
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    return;
  }
  const text = document.getElementById("aiGreetingText")?.innerText || "";
  if (!text) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "id-ID";
  u.rate = 1.02;
  window.speechSynthesis.speak(u);
}

// =========================================================================
// 7. WEBSOCKET LIVE BINANCE (KRIPTO REAL-TIME TICK)
// =========================================================================
function stopBinanceWebSocket() {
  if (binanceWs) {
    try { binanceWs.onclose = null; binanceWs.close(); } catch {}
    binanceWs = null;
  }
}

function connectBinanceWebSocket(symbol, timeframe) {
  stopBinanceWebSocket();
  const wsUrl = `wss://data-stream.binance.vision/ws/${symbol.toLowerCase()}@kline_${timeframe}`;
  try {
    binanceWs = new WebSocket(wsUrl);
    binanceWs.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        const k = msg?.k;
        if (!k || !state.lastCandles.length) return;
        const c = {
          time: Math.floor(k.t / 1000),
          open: parseFloat(k.o), high: parseFloat(k.h), low: parseFloat(k.l), close: parseFloat(k.c), volume: parseFloat(k.v),
        };
        const lastIdx = state.lastCandles.length - 1;
        if (c.time === state.lastCandles[lastIdx].time) state.lastCandles[lastIdx] = c;
        else if (c.time > state.lastCandles[lastIdx].time) state.lastCandles.push(c);
        else return;

        if (candleSeries) candleSeries.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close });
        if (liveAreaSeries) liveAreaSeries.update({ time: c.time, value: c.close });
        const priceEl = document.getElementById("livePrice");
        if (priceEl) priceEl.textContent = formatAssetPrice(c.close, state.currency);
        renderInAppPositions();
      } catch {}
    };
  } catch {}
}

// =========================================================================
// 8. SINGLE TERMINAL SIMULATOR DEMO (Rp 10.000.000) & RIWAYAT LATIHAN
// =========================================================================
const KEY_DEMO_BAL = "radarai_demo_bal_v4";
const KEY_POS_LIST = "radarai_positions_v3";
const KEY_HIST_LIST = "radarai_history_v4";

const getDemoBalance = () => { const v = parseFloat(localStorage.getItem(KEY_DEMO_BAL)); return Number.isFinite(v) ? v : 10000000; };
const setDemoBalance = (v) => { localStorage.setItem(KEY_DEMO_BAL, String(Math.max(0, Math.round(v)))); syncDemoBalanceUI(); };
const getPositionsList = () => { try { return JSON.parse(localStorage.getItem(KEY_POS_LIST) || "[]"); } catch { return []; } };
const savePositionsList = (list) => localStorage.setItem(KEY_POS_LIST, JSON.stringify(list));
const getHistoryList = () => { try { return JSON.parse(localStorage.getItem(KEY_HIST_LIST) || "[]"); } catch { return []; } };
const saveHistoryList = (list) => localStorage.setItem(KEY_HIST_LIST, JSON.stringify(list.slice(0, 15)));

function formatShortRp(n) {
  if (n >= 1000000) return `Rp ${(n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1)}jt`;
  if (n >= 1000) return `Rp ${Math.round(n / 1000)}rb`;
  return `Rp ${n}`;
}

function syncDemoBalanceUI() {
  const demo = getDemoBalance();
  const topDemo = document.getElementById("topDemoBal");
  if (topDemo) topDemo.textContent = formatShortRp(demo);

  const balTxt = document.getElementById("activeAccountBalanceText");
  if (balTxt) balTxt.textContent = `Saldo Demo: Rp ${demo.toLocaleString("id-ID")}`;
}

function setInAppNominal(val) {
  const inp = document.getElementById("inAppOrderNominal");
  if (inp) inp.value = Number(val).toLocaleString("id-ID");
}

function resetDemoAccount() {
  setDemoBalance(10000000);
  saveHistoryList([]);
  renderInAppHistory();
  showOrderToast("✅ Saldo Akun Demo di-reset ke Rp 10.000.000");
}

function showOrderToast(msg, isError = false) {
  const fb = document.getElementById("inAppOrderFeedback");
  if (!fb) return;
  fb.style.display = "block";
  fb.style.background = isError ? "rgba(244,63,94,0.2)" : "rgba(16,185,129,0.18)";
  fb.style.border = `1px solid ${isError ? "rgba(251,113,133,0.5)" : "rgba(52,211,153,0.45)"}`;
  fb.style.color = isError ? "#fda4af" : "#6ee7b7";
  fb.textContent = msg;
  setTimeout(() => (fb.style.display = "none"), 3600);
}

function executeInAppOrder(side) {
  if (!state.lastCandles.length) return showOrderToast("⚠️ Menunggu harga live termuat...", true);
  const inp = document.getElementById("inAppOrderNominal");
  const lot = parseFloat(document.getElementById("inAppLeverageSelect")?.value || "0.01");
  const nominal = parseFloat((inp?.value || "500000").replace(/[^0-9]/g, "")) || 0;
  const balance = getDemoBalance();

  if (nominal < 50000) return showOrderToast("⚠️ Minimal margin Rp 50.000", true);
  if (nominal > balance) return showOrderToast("⚠️ Saldo Demo tidak mencukupi! Klik Reset Demo.", true);

  const entryPrice = state.lastCandles[state.lastCandles.length - 1].close;
  const tpPrice =
    side === "BUY"
      ? state.analysis?.tpPrice && state.analysis.tpPrice > entryPrice
        ? state.analysis.tpPrice
        : entryPrice * 1.015
      : state.analysis?.tpPrice && state.analysis.tpPrice < entryPrice
      ? state.analysis.tpPrice
      : entryPrice * 0.985;
  const slPrice =
    side === "BUY"
      ? state.analysis?.slPrice && state.analysis.slPrice < entryPrice
        ? state.analysis.slPrice
        : entryPrice * 0.992
      : state.analysis?.slPrice && state.analysis.slPrice > entryPrice
      ? state.analysis.slPrice
      : entryPrice * 1.008;

  setDemoBalance(balance - nominal);

  const list = getPositionsList();
  list.unshift({
    id: Date.now(),
    symbol: state.symbol,
    name: state.assetName,
    cur: state.currency,
    side,
    lot,
    nominal,
    entryPrice,
    currentPrice: entryPrice,
    tpPrice,
    slPrice,
  });
  savePositionsList(list);
  renderInAppPositions();
  showOrderToast(`✅ Order Demo ${side} ${state.assetName} (${lot} Lot) aktif!`);
}

window.closeInAppPosition = function (id) {
  const list = getPositionsList();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return;

  const pos = list[idx];
  const lev = Math.max(1, (pos.lot || 0.01) * 100);
  const move = ((pos.currentPrice - pos.entryPrice) / Math.max(pos.entryPrice, 0.0001)) * lev;
  const signed = pos.side === "BUY" ? move : -move;
  const pnlRp = Math.round(pos.nominal * signed);
  const ret = Math.max(0, pos.nominal + pnlRp);

  setDemoBalance(getDemoBalance() + ret);

  const hist = getHistoryList();
  hist.unshift({
    name: pos.name,
    side: pos.side,
    lot: pos.lot,
    pnlRp,
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
  });
  saveHistoryList(hist);

  list.splice(idx, 1);
  savePositionsList(list);
  renderInAppPositions();
  renderInAppHistory();

  showOrderToast(
    pnlRp >= 0
      ? `💰 Profit Demo +Rp ${pnlRp.toLocaleString("id-ID")} dikunci ke saldo!`
      : `🛡️ Posisi ditutup (-Rp ${Math.abs(pnlRp).toLocaleString("id-ID")}).`
  );
};

function renderInAppPositions() {
  const container = document.getElementById("inAppOpenPositions");
  if (!container) return;
  const all = getPositionsList();
  const liveP = state.lastCandles.length ? state.lastCandles[state.lastCandles.length - 1].close : 0;

  let changed = false;
  all.forEach((p) => {
    if (p.symbol === state.symbol && liveP > 0) {
      p.currentPrice = liveP;
      changed = true;
    }
  });
  if (changed) savePositionsList(all);

  if (!all.length) {
    container.innerHTML = `<div style="font-size:11.5px;color:#94a3b8;text-align:center;padding:6px 0;">Belum ada posisi demo aktif. Pilih aset lalu klik <strong>BELI</strong> atau <strong>JUAL</strong>.</div>`;
    return;
  }

  container.innerHTML = all
    .map((pos) => {
      const lev = Math.max(1, (pos.lot || 0.01) * 100);
      const move = ((pos.currentPrice - pos.entryPrice) / Math.max(pos.entryPrice, 0.0001)) * lev;
      const signed = pos.side === "BUY" ? move : -move;
      const pnlRp = Math.round(pos.nominal * signed);
      const up = pnlRp >= 0;
      return `
        <div class="active-pos-item">
          <div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="padding:2px 7px;border-radius:6px;font-size:10px;font-weight:800;background:${pos.side === "BUY" ? "rgba(16,185,129,0.22)" : "rgba(244,63,94,0.22)"};color:${pos.side === "BUY" ? "#34d399" : "#fda4af"};">${pos.side} ${pos.lot}L</span>
              <strong style="font-size:12.5px;color:#fff;">${pos.name}</strong>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">
              Entry ${formatAssetPrice(pos.entryPrice, pos.cur)} • TP ${formatAssetPrice(pos.tpPrice, pos.cur)} • SL ${formatAssetPrice(pos.slPrice, pos.cur)}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <strong class="mono-num" style="font-size:12px;color:${up ? "#34d399" : "#fb7185"};">${up ? "+" : "-"}Rp ${Math.abs(pnlRp).toLocaleString("id-ID")}</strong>
            <button type="button" class="close-pos-btn" onclick="closeInAppPosition(${pos.id})">Tutup</button>
          </div>
        </div>`;
    })
    .join("");
}

function renderInAppHistory() {
  const box = document.getElementById("inAppTradeHistory");
  if (!box) return;
  const hist = getHistoryList();
  if (!hist.length) {
    box.innerHTML = "";
    return;
  }
  const wins = hist.filter((h) => h.pnlRp > 0).length;
  const wr = Math.round((wins / hist.length) * 100);

  box.innerHTML = `
    <div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(129,140,248,0.2);">
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1;margin-bottom:6px;">
        <strong>📜 Riwayat Latihan Terakhir</strong>
        <span>Win Rate: <strong style="color:#34d399;">${wr}%</strong> (${wins}/${hist.length})</span>
      </div>
      ${hist
        .slice(0, 4)
        .map(
          (h) => `
          <div style="display:flex;justify-content:space-between;font-size:11px;padding:4px 8px;border-radius:8px;background:rgba(15,23,42,0.7);margin-bottom:4px;">
            <span><strong>${h.side}</strong> ${h.name} (${h.time})</span>
            <strong class="mono-num" style="color:${h.pnlRp >= 0 ? "#34d399" : "#fb7185"};">${h.pnlRp >= 0 ? "+" : "-"}Rp ${Math.abs(h.pnlRp).toLocaleString("id-ID")}</strong>
          </div>`
        )
        .join("")}
    </div>
  `;
}

// =========================================================================
// 9. KALKULATOR LOT & RISIKO AMAN (TANPA DUPLIKAT DOMPET)
// =========================================================================
function calculateRiskReward() {
  const inp = document.getElementById("capitalInput");
  const riskSel = document.getElementById("riskPercentSelect");
  if (!inp) return;

  const raw = inp.value.replace(/\D/g, "");
  const modal = parseInt(raw, 10) || 0;
  inp.value = raw ? modal.toLocaleString("id-ID") : "";

  const riskPct = parseFloat(riskSel?.value || "2");
  const slPct = state.analysis ? Math.max(0.3, state.analysis.slPercent) : 1.5;
  const tpPct = state.analysis ? Math.max(0.5, state.analysis.tpPercent) : 3.0;

  const maxLossRp = Math.round(modal * (riskPct / 100));
  const safePositionRp = Math.round(maxLossRp / (slPct / 100));
  const targetProfitRp = Math.round(safePositionRp * (tpPct / 100));
  const ratio = (tpPct / slPct).toFixed(1);

  const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setTxt("tpLabel", `Target Untung (+${tpPct}%)`);
  setTxt("slLabel", `Batas Rugi (${riskPct}% Modal)`);
  setTxt("estProfitText", `+Rp ${targetProfitRp.toLocaleString("id-ID")}`);
  setTxt("estLossText", `-Rp ${maxLossRp.toLocaleString("id-ID")}`);

  const v = document.getElementById("rrVerdict");
  if (v) {
    v.innerHTML = `📐 Ukuran entry aman maksimal <strong>Rp ${safePositionRp.toLocaleString("id-ID")}</strong> (Rasio R:R <strong>${ratio}:1</strong>).`;
    v.style.color = parseFloat(ratio) >= 1.4 ? "#34d399" : "#fbbf24";
  }
}

// =========================================================================
// 10. MARKET QUOTES, NEWS & NAVIGASI
// =========================================================================
function formatAssetPrice(val, cur) {
  if (!Number.isFinite(val) || val <= 0) return "-";
  if (cur === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
  if (cur === "JPY") return `¥${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dec = val < 10 ? 4 : 2;
  return `$${val.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

const QUOTE_WATCHLIST = [
  { symbol: "GC=F", code: "XAU/USD", label: "Emas Dunia", cat: "commodity", cur: "USD" },
  { symbol: "EURUSD=X", code: "EUR/USD", label: "Euro / Dolar AS", cat: "forex", cur: "USD" },
  { symbol: "GBPUSD=X", code: "GBP/USD", label: "Pound / Dolar AS", cat: "forex", cur: "USD" },
  { symbol: "USDJPY=X", code: "USD/JPY", label: "Dolar AS / Yen", cat: "forex", cur: "JPY" },
  { symbol: "USDIDR=X", code: "USD/IDR", label: "Dolar AS / Rupiah", cat: "forex", cur: "IDR" },
  { symbol: "^IXIC", code: "NASDAQ", label: "Indeks Tech AS", cat: "index", cur: "USD" },
  { symbol: "^JKSE", code: "IHSG", label: "Indeks Saham IDX", cat: "index", cur: "IDR" },
  { symbol: "BTCUSDT", code: "BTC/USD", label: "Bitcoin Spot", cat: "crypto", cur: "USD" },
  { symbol: "BBCA.JK", code: "BBCA", label: "Bank Central Asia", cat: "stock", cur: "IDR" },
];

async function loadBrokerQuotesBoard() {
  const board = document.getElementById("brokerQuotesBoard");
  if (!board) return;
  const rows = await Promise.all(
    QUOTE_WATCHLIST.map(async (item) => {
      const d = await fetchUniversalCandles(item.symbol, "1d").catch(() => null);
      return { ...item, price: d?.price || 0, chg: d?.changePct || 0 };
    })
  );
  board.innerHTML = rows
    .map((r) => {
      const up = r.chg >= 0;
      return `
        <div class="quote-row" onclick="selectQuoteInstrument('${r.symbol}')">
          <div>
            <strong style="color:#fff;font-size:13px;">${r.code}</strong>
            <span style="display:block;font-size:11px;color:#94a3b8;">${r.label}</span>
          </div>
          <div style="text-align:right;">
            <strong class="mono-num" style="color:#fff;font-size:13px;">${r.price > 0 ? formatAssetPrice(r.price, r.cur) : "-"}</strong>
            <span style="display:block;font-size:11px;color:${up ? "#34d399" : "#fb7185"};font-weight:700;">${up ? "+" : ""}${r.chg.toFixed(2)}%</span>
          </div>
          <span class="quote-sig-badge ${up ? "buy" : "sell"}">${up ? "NAIK" : "TURUN"}</span>
        </div>`;
    })
    .join("");
}

function selectQuoteInstrument(symbol) {
  const pill = document.querySelector(`.asset-pill[data-symbol="${symbol}"]`);
  if (pill) {
    selectAsset(pill);
    handleSidebarNav("chart", document.querySelector('.nav-btn[data-target="chart"]'));
  }
}

async function loadMarketNewsFeed() {
  const listEl = document.getElementById("trendingList");
  if (!listEl) return;
  try {
    const cat = state.cat === "crypto" ? "crypto" : "general";
    const res = await fetch(`/api/market?type=news&category=${cat}`);
    const items = await res.json();
    if (Array.isArray(items) && items.length) {
      listEl.innerHTML = items
        .slice(0, 5)
        .map(
          (n) => `
          <a href="${n.url}" target="_blank" rel="noopener noreferrer" class="econ-item" style="text-decoration:none;display:block;color:#e2e8f0;">
            <span style="font-size:10.5px;color:#60a5fa;font-weight:700;">📰 ${n.source}</span>
            <div style="font-size:12px;font-weight:600;margin-top:2px;line-height:1.4;">${n.headline}</div>
          </a>`
        )
        .join("");
    }
  } catch {}
}

function renderMarketSessionsAndCalendar() {
  const wibH = (new Date().getUTCHours() + 7) % 24;
  let label = "🌏 Sesi Asia (Tokyo & Sydney)";
  if (wibH >= 14 && wibH < 19) label = "🇬🇧 Sesi London Aktif";
  else if (wibH >= 19 && wibH < 23) label = "🔥 Overlap London × New York";
  else if (wibH >= 23 || wibH < 4) label = "🇺🇸 Sesi New York Aktif";
  const badge = document.getElementById("activeSessionBadge");
  if (badge) badge.textContent = label;

  const calEl = document.getElementById("econCalendarList");
  if (!calEl) return;
  const events = [
    { time: "14:00 WIB", pair: "EUR • GBP", title: "Pembukaan Sesi Eropa / London (Likuiditas Forex Meningkat)" },
    { time: "19:30 WIB", pair: "XAU/USD • USD", title: "Jendela Rilis Data Ekonomi AS (CPI / NFP / Klaim Pengangguran)" },
    { time: "20:30 WIB", pair: "NASDAQ • S&P 500", title: "Pembukaan Bursa Wall Street New York" },
  ];
  calEl.innerHTML = events
    .map(
      (ev) => `
      <div class="econ-item">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;">
          <span style="font-size:11px;font-weight:700;color:#93c5fd;">🕒 ${ev.time} • ${ev.pair}</span>
          <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(244,63,94,0.22);color:#fda4af;font-weight:800;">High Impact</span>
        </div>
        <div style="font-size:12px;color:#e2e8f0;font-weight:600;">${ev.title}</div>
      </div>`
    )
    .join("");
}

function selectAsset(btn) {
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
  loadMarketNewsFeed();
}

function switchToAsset(symbol, name, isStock, currency) {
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
  loadMarketNewsFeed();
}

function searchUniversalAsset(e) {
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
}

function selectTimeframe(btn) {
  document.querySelectorAll(".tf-btn[data-tf]").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.timeframe = btn.dataset.tf;
  loadMarketData();
}

function filterAssetCategory(cat, btn) {
  document.querySelectorAll(".cat-tab").forEach((t) => t.classList.remove("active"));
  if (btn) btn.classList.add("active");
  const pills = Array.from(document.querySelectorAll("#assetSelectorList .asset-pill"));
  pills.forEach((p) => { p.style.display = cat === "all" || p.dataset.cat === cat ? "" : "none"; });
  if (cat !== "all") {
    const first = pills.find((p) => p.dataset.cat === cat);
    if (first) selectAsset(first);
  }
}

function handleSidebarNav(target, btnEl) {
  document.body.classList.remove("mobile-tab-chart", "mobile-tab-ai", "mobile-tab-trending", "mobile-tab-brokers", "mobile-tab-academy");
  document.body.classList.add(`mobile-tab-${target}`);
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  if (window.innerWidth < 768) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    document.querySelector(`[data-section="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}
const switchMobileTab = handleSidebarNav;

async function triggerPWAInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById("installAppBtn");
  if (btn) btn.style.display = "block";
});

window.addEventListener("DOMContentLoaded", () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").then((reg) => reg.update()).catch(() => {});
  }
  const sideName = document.getElementById("sidebarUserName");
  if (sideName) sideName.textContent = state.userName;

  // Pasang pemicu rahasia 5x klik pada judul tab Brokers untuk membuka Pengelola Link IB/Afiliasi
  const brokersTitle = document.querySelector(".brokers-hub-card .section-head h3");
  if (brokersTitle) {
    brokersTitle.style.cursor = "pointer";
    brokersTitle.onclick = () => {
      brokerHeaderTapCount++;
      if (brokerHeaderTapCount >= 5) {
        brokerHeaderTapCount = 0;
        const pin = prompt("Masukkan PIN Admin Kemitraan Broker:");
        if (pin === PARTNER_ADMIN_PIN) {
          openPartnerAffiliateManager();
        } else if (pin !== null) {
          alert("PIN salah.");
        }
      }
    };
  }

  initChart();
  syncDemoBalanceUI();
  renderInAppPositions();
  renderInAppHistory();
  renderInAppBrokerLinks();
  renderMarketSessionsAndCalendar();
  if (typeof initFirebaseService === "function") initFirebaseService();
  initPartnerFirebaseSync();
  loadMarketData();
  loadDailyGreetingPulse();
  loadBrokerQuotesBoard();
  loadMarketNewsFeed();
  setInterval(() => { if (state.isStock && !document.hidden) loadMarketData(); }, 45000);
});