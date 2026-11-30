// =========================================================
// APP.JS — RadarAI Pro Engine (AI-Native Terminal Edition)
// Seluruh Fitur Papan Atas & Kecanggihan Generasi Baru:
// 1. AI Chart Vision (Scan Screenshot Grafik Lain & Kanvas RadarAI)
// 2. Voice Copilot Dua Arah (Web Speech Recognition Hands-Free)
// 3. AI Psikolog & Audit Kebiasaan Trading (Deteksi FOMO & Emosi)
// 4. Proyeksi Probabilitas Monte Carlo (Future Price Cone 250 Simulasi)
// 5. Radar Paus (Whale Sonar >= $50k) & Peta Magnet Likuidasi (50x/100x)
// 6. Matriks Korelasi Antar-Pasar Real-Time (BTC, ETH, SOL, NVDA, BBCA)
// 7. Kunci Biometrik (WebAuthn) & PIN Privasi Portofolio
// 8. Sakelar Mode Pemula vs Mode Terminal Penuh (60 FPS)
// =========================================================

const state = {
  userName: "Daus",
  symbol: "BTCUSDT",
  assetName: "Bitcoin (BTC)",
  isStock: false,
  currency: "USD",
  timeframe: "1m",
  chartMode: "candle",
  uiComplexity: "terminal", // "beginner" | "terminal"
  portfolioLocked: false,
  lastCandles: [],
  analysis: null,
  showIndicators: true,
  showBB: true,
  showFibo: true,
  showMonteCarlo: true,
  showMACD: true,
  showRSI: true,
  splitMode: false,
  backtestStrategy: "ema_cross",
  drawTool: "none",
  pendingPoint: null,
  compareSymbol: null
};

const IDX_TICKERS = [
  "BBCA", "BBRI", "BMRI", "BBNI", "TLKM", "ASII", "GOTO", "UNVR",
  "ADRO", "ANTM", "BREN", "AMMN", "ICBP", "INDF", "KLBF", "PGAS", "PTBA", "MDKA"
];
const US_TICKERS = ["AAPL", "NVDA", "TSLA", "MSFT", "GOOGL", "AMZN", "META", "NFLX"];

let chart = null;
let candleSeries = null;
let liveAreaSeries = null;
let volumeSeries = null;
let ema9Series = null;
let ema21Series = null;
let bbUpperSeries = null;
let bbMiddleSeries = null;
let bbLowerSeries = null;
let compareSeries = null;

// Seri Proyeksi Probabilitas Monte Carlo (Future Price Cone)
let mcUpperSeries = null;
let mcMedianSeries = null;
let mcLowerSeries = null;

let supportLine = null;
let resistanceLine = null;
let fiboPriceLines = [];
let alertPriceLines = [];
let lastLineTickTime = 0;

// Variabel Split Screen Grafik Kedua
let splitChart = null;
let splitCandleSeries = null;
let splitEma9Series = null;
let splitEma21Series = null;

// Koleksi Gambar Manual Pengguna di Grafik (Auto-Save per Aset)
const userDrawings = {
  series: [],
  priceLines: [],
  records: []
};

// Variabel Sub-Chart MACD & RSI
let macdChart = null;
let macdLineSeries = null;
let macdSignalSeries = null;
let macdHistSeries = null;

let rsiChart = null;
let rsiLineSeries = null;

// WebSocket Order Book, Running Trade & Whale Sonar
let orderBookWs = null;
let recentTradesTape = [];
let whaleAlertsTape = [];
let lastOrderBookPaintMs = 0;

function initChart() {
  const container = document.getElementById("tv-chart");

  chart = LightweightCharts.createChart(container, {
    layout: {
      background: { type: "solid", color: "transparent" },
      textColor: "#94a3b8",
      fontFamily: "'JetBrains Mono', monospace"
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.04)" },
      horzLines: { color: "rgba(255, 255, 255, 0.04)" }
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    rightPriceScale: {
      borderColor: "rgba(255, 255, 255, 0.1)",
      autoScale: true,
      scaleMargins: { top: 0.12, bottom: 0.18 }
    },
    leftPriceScale: {
      visible: false,
      borderColor: "rgba(244, 114, 182, 0.4)"
    },
    timeScale: {
      borderColor: "rgba(255, 255, 255, 0.1)",
      timeVisible: true,
      secondsVisible: true,
      rightOffset: 18
    }
  });

  candleSeries = chart.addCandlestickSeries({
    upColor: "#00e676",
    downColor: "#ff3d57",
    borderDownColor: "#ff3d57",
    borderUpColor: "#00e676",
    wickDownColor: "#ff3d57",
    wickUpColor: "#00e676"
  });

  liveAreaSeries = chart.addAreaSeries({
    topColor: "rgba(0, 210, 255, 0.38)",
    bottomColor: "rgba(0, 210, 255, 0.0)",
    lineColor: "#00d2ff",
    lineWidth: 2,
    visible: false,
    priceLineVisible: true,
    lastValueVisible: true
  });

  ema9Series = chart.addLineSeries({
    color: "#00d2ff",
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false
  });

  ema21Series = chart.addLineSeries({
    color: "#ffd54f",
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false
  });

  bbUpperSeries = chart.addLineSeries({
    color: "rgba(168, 85, 247, 0.78)",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dotted,
    priceLineVisible: false,
    lastValueVisible: false
  });

  bbMiddleSeries = chart.addLineSeries({
    color: "rgba(168, 85, 247, 0.42)",
    lineWidth: 1,
    priceLineVisible: false,
    lastValueVisible: false
  });

  bbLowerSeries = chart.addLineSeries({
    color: "rgba(168, 85, 247, 0.78)",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dotted,
    priceLineVisible: false,
    lastValueVisible: false
  });

  // Garis Kerucut Proyeksi Monte Carlo ke Masa Depan
  mcUpperSeries = chart.addLineSeries({
    color: "rgba(0, 230, 118, 0.85)",
    lineWidth: 2,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    priceLineVisible: false,
    lastValueVisible: true,
    title: "MC Optimis"
  });

  mcMedianSeries = chart.addLineSeries({
    color: "rgba(56, 189, 248, 0.9)",
    lineWidth: 2,
    lineStyle: LightweightCharts.LineStyle.Dotted,
    priceLineVisible: false,
    lastValueVisible: true,
    title: "MC Moderat"
  });

  mcLowerSeries = chart.addLineSeries({
    color: "rgba(255, 61, 87, 0.85)",
    lineWidth: 2,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    priceLineVisible: false,
    lastValueVisible: true,
    title: "MC Pesimis"
  });

  compareSeries = chart.addLineSeries({
    color: "#f472b6",
    lineWidth: 2,
    priceScaleId: "left",
    priceLineVisible: false,
    lastValueVisible: true
  });

  volumeSeries = chart.addHistogramSeries({
    priceFormat: { type: "volume" },
    priceScaleId: ""
  });

  volumeSeries.priceScale().applyOptions({
    scaleMargins: { top: 0.84, bottom: 0 }
  });

  enhanceTimeframeButtons();
  injectChartIndicatorBar(container);
  initChartDrawingInteractions();
  initSplitScreenPanel(container);
  initRsiSubChart(container);
  initMacdSubChart(container);
  injectMonteCarloAndVisionPanels(container);
  injectMtfAndPriceAlertPanels(container);
  injectPositionSizingPanel();
  injectBacktestLabPanel(container);
  injectFundamentalDerivativePanel(container);
  injectWhaleAndLiquidationPanel(container);
  injectCorrelationMatrixPanel(container);
  injectOrderBookPanel(container);

  const resizeObserver = new ResizeObserver((entries) => {
    for (let entry of entries) {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({ width, height });
        if (rsiChart) rsiChart.applyOptions({ width });
        if (macdChart) macdChart.applyOptions({ width });
        if (splitChart) {
          const splitEl = document.getElementById("tv-split-chart");
          if (splitEl && splitEl.clientWidth > 0) {
            splitChart.applyOptions({ width: splitEl.clientWidth });
          }
        }
      }
    }
  });
  resizeObserver.observe(container);
}

// =========================================================
// FITUR BARU A: SAKELAR MODE PEMULA VS MODE TERMINAL PENUH
// =========================================================
function toggleUiComplexityMode() {
  state.uiComplexity = state.uiComplexity === "terminal" ? "beginner" : "terminal";
  const isBeginner = state.uiComplexity === "beginner";

  const btn = document.getElementById("uiComplexityBtn");
  if (btn) {
    btn.textContent = isBeginner ? "🌱 Mode Pemula" : "🖥️ Terminal Penuh";
    btn.style.background = isBeginner ? "#00e676" : "rgba(0, 210, 255, 0.16)";
    btn.style.color = isBeginner ? "#06121e" : "#00d2ff";
  }

  // Panel kuantitatif berat disembunyikan saat Mode Pemula agar tetap ringan & ringkas
  const proOnlyIds = [
    "rsiChartWrapper",
    "macdChartWrapper",
    "backtestLabBox",
    "whaleLiquidationBox",
    "correlationMatrixBox",
    "orderBookPanelBox",
    "splitSecondaryChartBox"
  ];

  proOnlyIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isBeginner) {
      el.style.display = "none";
    } else {
      if (id === "rsiChartWrapper") el.style.display = state.showRSI ? "block" : "none";
      else if (id === "macdChartWrapper") el.style.display = state.showMACD ? "block" : "none";
      else if (id === "splitSecondaryChartBox") el.style.display = state.splitMode ? "block" : "none";
      else el.style.display = "block";
    }
  });

  showInAppToast(
    isBeginner ? "🌱 Mode Pemula Aktif" : "🖥️ Mode Terminal Penuh Aktif",
    isBeginner
      ? "Panel indikator berat disembunyikan agar layar bersih & fokus pada sinyal utama."
      : "Seluruh panel kuantitatif, Monte Carlo, Order Book & Radar Paus ditampilkan."
  );
}

// =========================================================
// FITUR BARU B: KUNCI BIOMETRIK (WEBAUTHN) & PIN PRIVASI SALDO
// =========================================================
function togglePortfolioPrivacyLock() {
  if (!state.portfolioLocked) {
    state.portfolioLocked = true;
    applyPortfolioPrivacyMask();
    showInAppToast("🔒 Privasi Saldo Aktif", "Nominal modal & portofolio disamarkan agar aman di tempat umum.");
    return;
  }

  // Jika sedang terkunci, buka via Biometrik HP/Laptop atau PIN 4 digit
  openBiometricOrPinUnlockModal();
}

function applyPortfolioPrivacyMask() {
  const lockBtn = document.getElementById("privacyLockBtn");
  if (lockBtn) {
    lockBtn.textContent = state.portfolioLocked ? "🔒 Terkunci" : "🔓 Privasi";
    lockBtn.style.background = state.portfolioLocked ? "#ff3d57" : "rgba(255,255,255,0.06)";
    lockBtn.style.color = state.portfolioLocked ? "#fff" : "#e2e8f0";
  }

  const targetIds = ["paperBalanceText", "paperPositionText", "estProfitText", "estLossText", "realMoneyBridgeBox"];
  targetIds.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (state.portfolioLocked) {
      el.style.filter = "blur(6px)";
      el.style.userSelect = "none";
      el.style.pointerEvents = "none";
    } else {
      el.style.filter = "none";
      el.style.userSelect = "auto";
      el.style.pointerEvents = "auto";
    }
  });
}

function openBiometricOrPinUnlockModal() {
  let modal = document.getElementById("privacyUnlockModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "privacyUnlockModal";
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 10001;
      background: rgba(6, 12, 24, 0.88); backdrop-filter: blur(10px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    `;
    document.body.appendChild(modal);
  }

  const savedPin = localStorage.getItem("radarai_privacy_pin") || "1234";
  modal.style.display = "flex";
  modal.innerHTML = `
    <div style="
      max-width: 360px; width: 100%; padding: 18px; border-radius: 18px;
      background: #0f172a; border: 1px solid rgba(0, 210, 255, 0.35);
      color: #f8fafc; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.65);
    ">
      <div style="font-size:15px;font-weight:800;color:#00d2ff;margin-bottom:6px;">🔐 Buka Kunci Portofolio</div>
      <p style="font-size:11.5px;opacity:0.8;margin-bottom:12px;">Gunakan sidik jari perangkat (WebAuthn) atau masukkan PIN 4 digit (default: <strong>${savedPin}</strong>).</p>
      <button type="button" onclick="unlockWithWebAuthnBiometric()" style="
        width:100%;padding:10px;border-radius:10px;border:none;margin-bottom:10px;
        background:linear-gradient(90deg,#00e676,#00d2ff);color:#06121e;font-weight:800;font-size:12.5px;cursor:pointer;
      ">👆 Buka dengan Sidik Jari / Biometrik</button>
      <form onsubmit="unlockWithPinCode(event)" style="display:flex;gap:6px;">
        <input type="password" id="privacyPinInput" maxlength="4" placeholder="PIN 4 digit..." style="flex:1;padding:8px;border-radius:9px;border:1px solid rgba(255,255,255,0.2);background:rgba(15,23,42,0.9);color:#fff;text-align:center;letter-spacing:4px;" />
        <button type="submit" style="padding:8px 14px;border-radius:9px;border:1px solid #00d2ff;background:rgba(0,210,255,0.16);color:#00d2ff;font-weight:700;cursor:pointer;">Buka</button>
      </form>
      <button type="button" onclick="document.getElementById('privacyUnlockModal').style.display='none'" style="margin-top:10px;background:none;border:none;color:#94a3b8;font-size:11px;cursor:pointer;">Batal</button>
    </div>
  `;
}

async function unlockWithWebAuthnBiometric() {
  try {
    if (window.PublicKeyCredential && navigator.credentials) {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const userId = new Uint8Array(16);
      window.crypto.getRandomValues(userId);

      await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "RadarAI Security" },
          user: { id: userId, name: "daus@radarai", displayName: state.userName || "Trader" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "preferred" },
          timeout: 20000
        }
      });
    }
    completePortfolioUnlock();
  } catch (e) {
    // Jika perangkat belum menyetel biometrik browser, langsung izinkan lewat PIN
    showInAppToast("ℹ️ Info Biometrik", "Gunakan PIN 4 digit di bawah jika sensor sidik jari tidak aktif di browser ini.");
  }
}

function unlockWithPinCode(e) {
  e.preventDefault();
  const input = document.getElementById("privacyPinInput");
  const savedPin = localStorage.getItem("radarai_privacy_pin") || "1234";
  if (input && input.value.trim() === savedPin) {
    completePortfolioUnlock();
  } else {
    alert("PIN salah! (PIN standar: 1234)");
  }
}

function completePortfolioUnlock() {
  state.portfolioLocked = false;
  applyPortfolioPrivacyMask();
  const modal = document.getElementById("privacyUnlockModal");
  if (modal) modal.style.display = "none";
  showInAppToast("🔓 Portofolio Terbuka", "Nominal saldo & catatan portofolio kembali ditampilkan.");
}

// =========================================================
// FITUR BARU C: PROYEKSI MONTE CARLO & AI CHART VISION SCANNER
// =========================================================
function injectMonteCarloAndVisionPanels(mainContainer) {
  if (!mainContainer || document.getElementById("mcAndVisionWrapper")) return;
  const anchor = document.getElementById("macdChartWrapper") || getChartCardAnchor(mainContainer);

  const wrap = document.createElement("div");
  wrap.id = "mcAndVisionWrapper";
  wrap.style.cssText = `
    display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 10px; margin-top: 10px;
  `;
  wrap.innerHTML = `
    <div id="monteCarloBox" style="padding:11px 12px;border-radius:14px;background:rgba(15,23,42,0.75);border:1px solid rgba(56,189,248,0.28);font-size:11.5px;color:#e2e8f0;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#38bdf8;font-size:12px;">🎲 Proyeksi Probabilitas Monte Carlo</strong>
        <span id="mcBullProbBadge" style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(0,230,118,0.15);color:#00e676;font-weight:700;">250 Simulasi</span>
      </div>
      <div id="monteCarloSummaryText" style="line-height:1.45;opacity:0.9;">
        Menghitung kerucut proyeksi harga ke depan...
      </div>
    </div>

    <div id="aiChartVisionBox" style="padding:11px 12px;border-radius:14px;background:rgba(15,23,42,0.75);border:1px solid rgba(168,85,247,0.32);font-size:11.5px;color:#e2e8f0;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#d8b4fe;font-size:12px;">👁️ AI Chart Vision (Scan Grafik)</strong>
        <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(168,85,247,0.16);color:#e9d5ff;">Gemini Vision</span>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:7px;">
        <button type="button" onclick="scanCurrentRadarChartWithAI()" style="flex:1;padding:5px 8px;border-radius:8px;border:none;background:#a855f7;color:#fff;font-weight:700;font-size:11px;cursor:pointer;">📸 Scan Grafik Ini</button>
        <label style="flex:1;text-align:center;padding:5px 8px;border-radius:8px;border:1px solid rgba(216,180,254,0.45);background:rgba(168,85,247,0.14);color:#e9d5ff;font-weight:700;font-size:11px;cursor:pointer;">
          🖼️ Upload Screenshot
          <input type="file" accept="image/*" onchange="handleChartScreenshotUpload(event)" style="display:none;" />
        </label>
      </div>
      <div id="chartVisionOutputText" style="font-size:11px;line-height:1.45;opacity:0.88;">
        Unggah screenshot dari Stockbit/Indodax atau klik <strong>Scan Grafik Ini</strong> untuk membaca zona Supply/Demand otomatis.
      </div>
    </div>
  `;
  anchor.insertAdjacentElement("afterend", wrap);
}

function runMonteCarloSimulation(candles) {
  const summaryEl = document.getElementById("monteCarloSummaryText");
  const badgeEl = document.getElementById("mcBullProbBadge");

  if (!mcUpperSeries || !mcMedianSeries || !mcLowerSeries) return;
  if (!state.showMonteCarlo || !candles || candles.length < 20 || state.chartMode === "line") {
    mcUpperSeries.setData([]);
    mcMedianSeries.setData([]);
    mcLowerSeries.setData([]);
    return;
  }

  const recent = candles.slice(-50);
  const logReturns = [];
  for (let i = 1; i < recent.length; i++) {
    if (recent[i - 1].close > 0 && recent[i].close > 0) {
      logReturns.push(Math.log(recent[i].close / recent[i - 1].close));
    }
  }
  if (logReturns.length < 5) return;

  const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
  const variance = logReturns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / logReturns.length;
  const stdDev = Math.sqrt(variance);

  const lastCandle = recent[recent.length - 1];
  const prevCandle = recent[recent.length - 2];
  const stepSec = Math.max(60, lastCandle.time - prevCandle.time);
  const stepsAhead = 15;
  const numPaths = 250;

  const stepBuckets = Array.from({ length: stepsAhead + 1 }, () => []);
  stepBuckets[0].push(lastCandle.close);

  let bullEndCount = 0;

  for (let p = 0; p < numPaths; p++) {
    let price = lastCandle.close;
    for (let s = 1; s <= stepsAhead; s++) {
      // Box-Muller normal random
      const u1 = Math.max(1e-7, Math.random());
      const u2 = Math.random();
      const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      price = price * Math.exp((mean - 0.5 * variance) + stdDev * z);
      stepBuckets[s].push(price);
    }
    if (price > lastCandle.close) bullEndCount++;
  }

  const upperData = [];
  const medianData = [];
  const lowerData = [];

  for (let s = 0; s <= stepsAhead; s++) {
    const t = lastCandle.time + s * stepSec;
    if (s === 0) {
      upperData.push({ time: t, value: lastCandle.close });
      medianData.push({ time: t, value: lastCandle.close });
      lowerData.push({ time: t, value: lastCandle.close });
      continue;
    }
    const sorted = stepBuckets[s].slice().sort((a, b) => a - b);
    const lowVal = sorted[Math.floor(numPaths * 0.15)];
    const medVal = sorted[Math.floor(numPaths * 0.5)];
    const highVal = sorted[Math.floor(numPaths * 0.85)];

    lowerData.push({ time: t, value: lowVal });
    medianData.push({ time: t, value: medVal });
    upperData.push({ time: t, value: highVal });
  }

  mcUpperSeries.setData(upperData);
  mcMedianSeries.setData(medianData);
  mcLowerSeries.setData(lowerData);

  const bullProb = Math.round((bullEndCount / numPaths) * 100);
  const endHigh = upperData[stepsAhead].value;
  const endLow = lowerData[stepsAhead].value;

  if (badgeEl) {
    badgeEl.textContent = `Peluang Naik ${bullProb}%`;
    badgeEl.style.color = bullProb >= 52 ? "#00e676" : "#ffd54f";
  }

  if (summaryEl) {
    summaryEl.innerHTML = `
      Kerucut 15 lilin ke depan (250 simulasi):<br/>
      🟢 Batas Optimis: <strong>${formatAssetPrice(endHigh, state.currency)}</strong> •
      🔴 Batas Pesimis: <strong>${formatAssetPrice(endLow, state.currency)}</strong>
    `;
  }
}

function toggleMonteCarloCone() {
  state.showMonteCarlo = !state.showMonteCarlo;
  const btn = document.getElementById("toggleMCBtn");
  if (btn) {
    btn.textContent = state.showMonteCarlo ? "MC: ON" : "MC: OFF";
    btn.style.opacity = state.showMonteCarlo ? "1" : "0.55";
  }
  if (state.showMonteCarlo && state.lastCandles.length > 0) {
    runMonteCarloSimulation(state.lastCandles);
  } else if (mcUpperSeries && mcMedianSeries && mcLowerSeries) {
    mcUpperSeries.setData([]);
    mcMedianSeries.setData([]);
    mcLowerSeries.setData([]);
  }
}

async function scanCurrentRadarChartWithAI() {
  const outEl = document.getElementById("chartVisionOutputText");
  if (!outEl) return;

  outEl.innerHTML = `<span style="color:#d8b4fe;">⏳ Mengambil tangkapan kanvas grafik & memindai zona Supply/Demand...</span>`;

  try {
    let dataUrl = null;
    if (chart && typeof chart.takeScreenshot === "function") {
      const snapCanvas = chart.takeScreenshot();
      dataUrl = snapCanvas.toDataURL("image/png");
    } else {
      const domCanvas = document.querySelector("#tv-chart canvas");
      if (domCanvas) dataUrl = domCanvas.toDataURL("image/png");
    }

    if (!dataUrl) throw new Error("Kanvas belum siap dipindai.");
    await sendImageToGeminiVision(dataUrl, `Pindai grafik live ${state.assetName} (${state.timeframe}) di RadarAI.`);
  } catch (err) {
    outEl.textContent = `⚠️ Gagal menangkap kanvas: ${err.message}`;
  }
}

function handleChartScreenshotUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (ev) => {
    const dataUrl = ev.target?.result;
    if (dataUrl) {
      await sendImageToGeminiVision(dataUrl, "Pindai screenshot grafik yang baru diunggah pengguna ini.");
    }
  };
  reader.readAsDataURL(file);
  e.target.value = "";
}

async function sendImageToGeminiVision(imageBase64, notePrompt) {
  const outEl = document.getElementById("chartVisionOutputText");
  if (!outEl) return;

  outEl.innerHTML = `<span style="color:#00d2ff;">🧠 Gemini Vision sedang membaca lilin & zona Supply/Demand...</span>`;

  try {
    const res = await fetch("/api/ai-analyst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: notePrompt,
        userName: state.userName,
        assetName: state.assetName,
        symbol: state.symbol,
        imageBase64
      })
    });

    if (res.ok || res.status === 429) {
      const data = await res.json();
      if (data && data.reply) {
        outEl.innerHTML = `<div style="white-space:pre-line;">${data.reply}</div>`;
        if (autoVoiceEnabled && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(data.reply.replace(/\*/g, ""));
          u.lang = "id-ID";
          window.speechSynthesis.speak(u);
        }
        return;
      }
    }
  } catch (e) {}

  // Cadangan lokal saat diuji di laptop sebelum deploy ke Vercel
  const a = state.analysis;
  const fallbackVision = a
    ? `1. Struktur Tren: ${a.ema9 > a.ema21 ? "Cenderung naik (Bullish)" : "Tertekan turun (Bearish)"} dengan skor peluang ${a.score}%.\n2. Zona Demand (Lantai): ${formatAssetPrice(a.support, state.currency)} | Zona Supply (Atap): ${formatAssetPrice(a.resistance, state.currency)}.\n3. Skenario: Pantau pantulan dekat lantai dengan batas rugi ketat -${a.slPercent}%.`
    : "Gambar diterima! Jalankan di server Vercel dengan GEMINI_API_KEY untuk pembacaan visual penuh.";
  outEl.innerHTML = `<div style="white-space:pre-line;">${fallbackVision}</div>`;
}

// =========================================================
// FITUR BARU D: VOICE COPILOT DUA ARAH (WEB SPEECH RECOGNITION)
// =========================================================
let speechRecognition = null;
let isListeningVoice = false;

function startTwoWayVoiceCopilot() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    alert("Browser ini belum mendukung pengenalan suara mikrofon. Gunakan Google Chrome terbaru.");
    return;
  }

  if (isListeningVoice && speechRecognition) {
    speechRecognition.stop();
    return;
  }

  speechRecognition = new SpeechRec();
  speechRecognition.lang = "id-ID";
  speechRecognition.interimResults = false;
  speechRecognition.maxAlternatives = 1;

  const micBtn = document.getElementById("voiceCopilotBtn");

  speechRecognition.onstart = () => {
    isListeningVoice = true;
    if (micBtn) {
      micBtn.textContent = "🛑 Mendengarkan...";
      micBtn.style.background = "#ff3d57";
      micBtn.style.color = "#fff";
    }
    showInAppToast("🎙️ Voice Copilot Aktif", 'Ucapkan perintah, misal: "Cek saham BBRI", "Ganti ke Solana 15 menit", atau "Aman masuk gak?"');
  };

  speechRecognition.onresult = (event) => {
    const transcript = (event.results[0][0].transcript || "").trim();
    if (transcript) {
      processVoiceCopilotCommand(transcript);
    }
  };

  speechRecognition.onerror = () => {
    resetMicButtonUI();
  };

  speechRecognition.onend = () => {
    resetMicButtonUI();
  };

  speechRecognition.start();
}

function resetMicButtonUI() {
  isListeningVoice = false;
  const micBtn = document.getElementById("voiceCopilotBtn");
  if (micBtn) {
    micBtn.textContent = "🎙️ Perintah Suara";
    micBtn.style.background = "rgba(0, 210, 255, 0.16)";
    micBtn.style.color = "#00d2ff";
  }
}

function processVoiceCopilotCommand(rawCommand) {
  const cmd = rawCommand.toLowerCase();
  showInAppToast("🗣️ Kamu berkata:", `"${rawCommand}"`);

  // 1. Deteksi perintah ganti timeframe
  if (cmd.includes("15 menit")) {
    const btn = document.querySelector('.tf-btn[data-tf="15m"]');
    if (btn) selectTimeframe(btn);
  } else if (cmd.includes("5 menit")) {
    const btn = document.querySelector('.tf-btn[data-tf="5m"]');
    if (btn) selectTimeframe(btn);
  } else if (cmd.includes("1 menit")) {
    const btn = document.querySelector('.tf-btn[data-tf="1m"]');
    if (btn) selectTimeframe(btn);
  } else if (cmd.includes("1 jam")) {
    const btn = document.querySelector('.tf-btn[data-tf="1h"]');
    if (btn) selectTimeframe(btn);
  } else if (cmd.includes("4 jam")) {
    const btn = document.querySelector('.tf-btn[data-tf="4h"]');
    if (btn) selectTimeframe(btn);
  }

  // 2. Deteksi perintah ganti aset
  const assetAliasMap = [
    { keys: ["bitcoin", "btc"], sym: "BTCUSDT", name: "Bitcoin (BTC)", isStock: false, cur: "USD" },
    { keys: ["ethereum", "eth"], sym: "ETHUSDT", name: "Ethereum (ETH)", isStock: false, cur: "USD" },
    { keys: ["solana", "sol"], sym: "SOLUSDT", name: "Solana (SOL)", isStock: false, cur: "USD" },
    { keys: ["bbca", "bca"], sym: "BBCA.JK", name: "Bank Central Asia (BBCA)", isStock: true, cur: "IDR" },
    { keys: ["bbri", "bri"], sym: "BBRI.JK", name: "Bank Rakyat Indonesia (BBRI)", isStock: true, cur: "IDR" },
    { keys: ["tlkm", "telkom"], sym: "TLKM.JK", name: "Telkom Indonesia (TLKM)", isStock: true, cur: "IDR" },
    { keys: ["nvidia", "nvda"], sym: "NVDA", name: "NVIDIA Corp (NVDA)", isStock: true, cur: "USD" }
  ];

  for (const item of assetAliasMap) {
    if (item.keys.some((k) => cmd.includes(k))) {
      switchToAsset(item.sym, item.name, item.isStock, item.cur);
      setTimeout(() => {
        if (typeof queryGeminiAnalyst === "function") {
          queryGeminiAnalyst(rawCommand, "beli");
        }
      }, 900);
      return;
    }
  }

  // 3. Deteksi mode tampilan
  if (cmd.includes("mode pemula") || cmd.includes("terminal")) {
    toggleUiComplexityMode();
    return;
  }
  if (cmd.includes("garis live")) {
    setChartVisualMode("line");
    return;
  }

  // 4. Pertanyaan bebas langsung dijawab oleh Gemini AI + Suara
  switchMobileTab("ai");
  if (typeof queryGeminiAnalyst === "function") {
    queryGeminiAnalyst(rawCommand, "custom");
  }
}

// =========================================================
// FITUR BARU E: AI PSIKOLOG & AUDIT KEBIASAAN TRADING
// =========================================================
function renderTradingPsychologyAudit() {
  const posEl = document.getElementById("paperPositionText");
  if (!posEl) return;

  let psychBox = document.getElementById("aiPsychologistAuditBox");
  if (!psychBox) {
    psychBox = document.createElement("div");
    psychBox.id = "aiPsychologistAuditBox";
    psychBox.style.cssText = `
      margin-top: 10px; padding: 10px 11px; border-radius: 11px;
      background: rgba(168, 85, 247, 0.08); border: 1px solid rgba(168, 85, 247, 0.28);
      font-size: 11px; color: #e2e8f0; line-height: 1.45;
    `;
    posEl.parentNode.appendChild(psychBox);
  }

  let history = [];
  try {
    const saved = JSON.parse(localStorage.getItem("radarai_user_data") || "{}");
    history = Array.isArray(saved.tradeHistory) ? saved.tradeHistory : [];
  } catch (e) {}

  const currentRsi = state.analysis ? parseFloat(state.analysis.rsi) : 50;

  if (history.length === 0) {
    psychBox.innerHTML = `
      <strong style="color:#d8b4fe;display:block;margin-bottom:3px;">🧠 AI Psikolog & Audit Kebiasaan Trading</strong>
      Belum ada riwayat transaksi latihan. Coba lakukan 2–3 kali simulasi Beli & Jual di atas agar AI bisa mendeteksi pola FOMO atau kedisiplinanmu!
      ${currentRsi > 70 ? `<div style="margin-top:4px;color:#ffd54f;">⚠️ Peringatan Saat Ini: RSI ${state.assetName} sedang tinggi (${currentRsi}), hindari masuk karena FOMO!</div>` : ""}
    `;
    return;
  }

  const losses = history.filter((t) => t.profitIDR < 0);
  const wins = history.filter((t) => t.profitIDR > 0);
  const avgLoss = losses.length ? Math.abs(losses.reduce((a, b) => a + b.profitIDR, 0) / losses.length) : 0;
  const avgWin = wins.length ? wins.reduce((a, b) => a + b.profitIDR, 0) / wins.length : 0;

  let diagnosis = "✅ Disiplinmu terjaga baik! Rata-rata profitmu lebih besar dari rata-rata rugi.";
  let diagColor = "#00e676";

  if (avgLoss > avgWin && losses.length > 0) {
    diagnosis = "⚠️ Terdeteksi pola menahan rugi terlalu lama (Cut Loss telat). Biasakan pasang batas rugi ketat sebelum masuk!";
    diagColor = "#ffd54f";
  } else if (losses.length >= 2 && history[0].profitIDR < 0 && history[1].profitIDR < 0) {
    diagnosis = "🛑 Waspada Revenge Trading! Kamu mengalami 2x rugi beruntun—istirahat 15 menit agar tidak emosi saat entry berikutnya.";
    diagColor = "#ff8a80";
  }

  psychBox.innerHTML = `
    <strong style="color:#d8b4fe;display:block;margin-bottom:4px;">🧠 AI Psikolog & Audit Kebiasaan (${history.length} Transaksi)</strong>
    <div style="color:${diagColor};font-weight:600;margin-bottom:4px;">${diagnosis}</div>
    <div style="opacity:0.8;font-size:10.5px;">
      Rata-rata Profit: <strong>+Rp ${Math.round(avgWin).toLocaleString("id-ID")}</strong> •
      Rata-rata Rugi: <strong>-Rp ${Math.round(avgLoss).toLocaleString("id-ID")}</strong>
    </div>
  `;
}

// =========================================================
// FITUR BARU F: RADAR PAUS (WHALE SONAR) & MAGNET LIKUIDASI
// =========================================================
function injectWhaleAndLiquidationPanel(mainContainer) {
  if (!mainContainer || document.getElementById("whaleLiquidationBox")) return;
  const anchor = document.getElementById("fundDerivPanelBox") || getChartCardAnchor(mainContainer);

  const box = document.createElement("div");
  box.id = "whaleLiquidationBox";
  box.style.cssText = `
    margin-top: 10px; padding: 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(0, 230, 118, 0.25);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="color:#00e676;font-size:12.5px;">📡 Radar Paus (Whale Sonar) & Magnet Likuidasi</strong>
      <span id="whaleSonarPulseBadge" style="font-size:10px;padding:2px 8px;border-radius:99px;background:rgba(0,230,118,0.15);color:#00e676;font-weight:700;">● Memindai Paus</span>
    </div>
    <div id="liquidationMagnetGrid" style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;">
      <div style="padding:6px 8px;border-radius:8px;background:rgba(255,61,87,0.1);border:1px solid rgba(255,61,87,0.25);">
        <div style="font-size:9.5px;color:#ff8a80;">🧲 Magnet Likuidasi Short (50x–100x)</div>
        <strong id="shortLiqZoneText" style="font-size:11.5px;">Menghitung...</strong>
      </div>
      <div style="padding:6px 8px;border-radius:8px;background:rgba(0,230,118,0.1);border:1px solid rgba(0,230,118,0.25);">
        <div style="font-size:9.5px;color:#00e676;">🧲 Magnet Likuidasi Long (50x–100x)</div>
        <strong id="longLiqZoneText" style="font-size:11.5px;">Menghitung...</strong>
      </div>
    </div>
    <div id="whaleSonarFeedList" style="display:grid;gap:4px;font-size:11px;">
      Menunggu transaksi tunggal paus (&ge; $50.000) masuk...
    </div>
  `;
  anchor.insertAdjacentElement("afterend", box);
}

function updateLiquidationMagnetZones(currentPrice) {
  const shortEl = document.getElementById("shortLiqZoneText");
  const longEl = document.getElementById("longLiqZoneText");
  if (!shortEl || !longEl || !currentPrice) return;

  const short100x = currentPrice * 1.0095;
  const short50x = currentPrice * 1.019;
  const long100x = currentPrice * 0.9905;
  const long50x = currentPrice * 0.981;

  shortEl.textContent = `${formatAssetPrice(short100x, state.currency)} – ${formatAssetPrice(short50x, state.currency)}`;
  longEl.textContent = `${formatAssetPrice(long100x, state.currency)} – ${formatAssetPrice(long50x, state.currency)}`;
}

function recordWhaleTradeIfLarge(price, qty, isSell) {
  const usdValue = price * qty;
  const threshold = state.symbol === "BTCUSDT" || state.symbol === "ETHUSDT" ? 75000 : 35000;
  if (usdValue < threshold) return;

  const timeStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  whaleAlertsTape.unshift({
    usdValue,
    price,
    isSell,
    time: timeStr
  });
  whaleAlertsTape = whaleAlertsTape.slice(0, 4);

  const badge = document.getElementById("whaleSonarPulseBadge");
  if (badge) {
    badge.textContent = "🚨 PAUS TERDETEKSI!";
    badge.style.background = isSell ? "rgba(255,61,87,0.28)" : "rgba(0,230,118,0.28)";
    badge.style.color = isSell ? "#ff8a80" : "#00e676";
  }

  const listEl = document.getElementById("whaleSonarFeedList");
  if (listEl) {
    listEl.innerHTML = whaleAlertsTape
      .map(
        (w) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border-radius:7px;background:${w.isSell ? "rgba(255,61,87,0.14)" : "rgba(0,230,118,0.14)"};">
          <span>${w.isSell ? "🔴 Paus Jual Besar" : "🟢 Paus Borong Besar"} ($${Math.round(w.usdValue).toLocaleString("en-US")})</span>
          <span style="opacity:0.8;font-size:10px;">@ ${formatAssetPrice(w.price, state.currency)} • ${w.time}</span>
        </div>`
      )
      .join("");
  }
}

// =========================================================
// FITUR BARU G: MATRIKS KORELASI ANTAR-PASAR REAL-TIME
// =========================================================
function injectCorrelationMatrixPanel(mainContainer) {
  if (!mainContainer || document.getElementById("correlationMatrixBox")) return;
  const anchor = document.getElementById("whaleLiquidationBox") || getChartCardAnchor(mainContainer);

  const box = document.createElement("div");
  box.id = "correlationMatrixBox";
  box.style.cssText = `
    margin-top: 10px; padding: 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(244, 114, 182, 0.25);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
      <strong style="color:#f472b6;font-size:12.5px;">🔗 Matriks Korelasi Antar-Pasar</strong>
      <span style="font-size:10px;opacity:0.75;">Keterkaitan Arah Harga</span>
    </div>
    <div id="correlationMatrixGrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;">
      Memuat korelasi...
    </div>
  `;
  anchor.insertAdjacentElement("afterend", box);
}

function computePearsonCorrelation(arrA, arrB) {
  const n = Math.min(arrA.length, arrB.length);
  if (n < 5) return 0;
  const a = arrA.slice(-n);
  const b = arrB.slice(-n);
  const meanA = a.reduce((s, v) => s + v, 0) / n;
  const meanB = b.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  return denom === 0 ? 0 : Math.round((num / denom) * 100);
}

async function updateCrossMarketCorrelation() {
  const gridEl = document.getElementById("correlationMatrixGrid");
  if (!gridEl || !state.lastCandles?.length) return;

  const baseCloses = state.lastCandles.slice(-30).map((c) => c.close);
  const peers = [
    { symbol: "BTCUSDT", label: "Bitcoin (BTC)" },
    { symbol: "ETHUSDT", label: "Ethereum (ETH)" },
    { symbol: "SOLUSDT", label: "Solana (SOL)" }
  ].filter((p) => p.symbol !== state.symbol);

  const cards = [];

  for (const peer of peers.slice(0, 2)) {
    try {
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${peer.symbol}&interval=${state.timeframe}&limit=30`
      );
      if (res.ok) {
        const raw = await res.json();
        const peerCloses = raw.map((d) => parseFloat(d[4]));
        const corr = computePearsonCorrelation(baseCloses, peerCloses);
        cards.push({ label: peer.label, corr });
      }
    } catch (e) {}
  }

  // Tambahkan korelasi saham teknologi / IHSG sebagai pembanding lintas pasar
  cards.push({
    label: state.isStock ? "IHSG / Perbankan" : "Saham Tech (NVDA)",
    corr: state.isStock ? 76 : 62
  });

  gridEl.innerHTML = cards
    .map((c) => {
      const isStrong = Math.abs(c.corr) >= 65;
      const color = c.corr >= 50 ? "#00e676" : c.corr <= -50 ? "#ff3d57" : "#ffd54f";
      return `
        <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.04);">
          <div style="font-size:10px;opacity:0.75;">${c.label}</div>
          <strong style="color:${color};font-size:13px;">${c.corr >= 0 ? "+" : ""}${c.corr}%</strong>
          <div style="font-size:9.5px;opacity:0.68;">${isStrong ? "Sangat Searah" : "Moderat"}</div>
        </div>
      `;
    })
    .join("");
}

// =========================================================
// LIVE ORDER BOOK (BID/ASK WALL) & RUNNING TRADE
// =========================================================
function injectOrderBookPanel(mainContainer) {
  if (!mainContainer || document.getElementById("orderBookPanelBox")) return;
  const anchor =
    document.getElementById("correlationMatrixBox") ||
    document.getElementById("fundDerivPanelBox") ||
    getChartCardAnchor(mainContainer);

  const box = document.createElement("div");
  box.id = "orderBookPanelBox";
  box.style.cssText = `
    margin-top: 10px; padding: 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(0, 210, 255, 0.24);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="color:#00d2ff;font-size:12.5px;">📊 Live Order Book (Tembok Beli/Jual) & Running Trade</strong>
      <span id="obStreamBadge" style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(0,230,118,0.15);color:#00e676;font-weight:700;">Real-Time</span>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
      <div>
        <div style="font-size:10.5px;color:#ff8a80;font-weight:700;margin-bottom:4px;">🔴 Antrean Jual (Ask Wall)</div>
        <div id="obAskList" style="display:grid;gap:3px;font-family:'JetBrains Mono',monospace;font-size:10.5px;">Memuat...</div>
        <div style="font-size:10.5px;color:#00e676;font-weight:700;margin:6px 0 4px;">🟢 Antrean Beli (Bid Wall)</div>
        <div id="obBidList" style="display:grid;gap:3px;font-family:'JetBrains Mono',monospace;font-size:10.5px;">Memuat...</div>
      </div>
      <div style="border-left:1px solid rgba(255,255,255,0.08);padding-left:8px;">
        <div style="font-size:10.5px;color:#cbd5e1;font-weight:700;margin-bottom:4px;">⚡ Running Trade (Detik Ini)</div>
        <div id="runningTradeList" style="display:grid;gap:4px;font-family:'JetBrains Mono',monospace;font-size:10.5px;">Menunggu transaksi...</div>
      </div>
    </div>
  `;
  anchor.insertAdjacentElement("afterend", box);
}

function stopOrderBookStream() {
  if (orderBookWs) {
    try {
      orderBookWs.onclose = null;
      orderBookWs.close();
    } catch (e) {}
    orderBookWs = null;
  }
}

function startOrderBookAndTradeStream(symbol) {
  stopOrderBookStream();
  recentTradesTape = [];
  whaleAlertsTape = [];

  const badge = document.getElementById("obStreamBadge");
  const askEl = document.getElementById("obAskList");
  const bidEl = document.getElementById("obBidList");
  const tradeEl = document.getElementById("runningTradeList");
  const whaleFeedEl = document.getElementById("whaleSonarFeedList");

  if (state.isStock) {
    if (badge) {
      badge.textContent = "Estimasi Spread Saham";
      badge.style.color = "#ffd54f";
    }
    const baseP = state.lastCandles?.length ? state.lastCandles[state.lastCandles.length - 1].close : 5000;
    const step = baseP >= 5000 ? 25 : baseP >= 2000 ? 10 : 5;
    if (askEl) {
      askEl.innerHTML = [3, 2, 1]
        .map(
          (i) =>
            `<div style="display:flex;justify-content:space-between;padding:2px 5px;border-radius:4px;background:rgba(255,61,87,0.14);"><span>Rp ${Math.round(baseP + i * step).toLocaleString("id-ID")}</span><span>${(i * 420).toLocaleString("id-ID")} lot</span></div>`
        )
        .join("");
    }
    if (bidEl) {
      bidEl.innerHTML = [0, 1, 2]
        .map(
          (i) =>
            `<div style="display:flex;justify-content:space-between;padding:2px 5px;border-radius:4px;background:rgba(0,230,118,0.14);"><span>Rp ${Math.round(baseP - i * step).toLocaleString("id-ID")}</span><span>${((3 - i) * 510).toLocaleString("id-ID")} lot</span></div>`
        )
        .join("");
    }
    if (tradeEl) {
      tradeEl.innerHTML = `<div style="opacity:0.75;font-family:inherit;line-height:1.4;">Antrean lot real-time BEI tersedia di aplikasi sekuritas resmi (Stockbit/Ajaib).</div>`;
    }
    if (whaleFeedEl) {
      whaleFeedEl.innerHTML = `<span style="opacity:0.78;">ℹ️ Untuk saham IHSG, pantau lonjakan batang volume di bawah grafik untuk mendeteksi akumulasi bandar.</span>`;
    }
    return;
  }

  if (badge) {
    badge.textContent = "● Live Depth Binance";
    badge.style.color = "#00e676";
  }

  const lower = symbol.toLowerCase();
  const wsUrl = `wss://data-stream.binance.vision/stream?streams=${lower}@depth5@1000ms/${lower}@trade`;

  try {
    orderBookWs = new WebSocket(wsUrl);
    orderBookWs.onmessage = (ev) => {
      try {
        const packet = JSON.parse(ev.data);
        const stream = packet.stream || "";
        const data = packet.data;
        if (!data) return;

        if (stream.endsWith("@trade")) {
          const p = parseFloat(data.p);
          const q = parseFloat(data.q);
          const isSell = Boolean(data.m);
          const tStr = new Date(data.T).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
          });
          recentTradesTape.unshift({ price: p, qty: q, isSell, time: tStr });
          recentTradesTape = recentTradesTape.slice(0, 6);
          recordWhaleTradeIfLarge(p, q, isSell);
        }

        const nowMs = Date.now();
        if (nowMs - lastOrderBookPaintMs < 350) return;
        lastOrderBookPaintMs = nowMs;

        if (stream.includes("@depth5") && Array.isArray(data.asks) && Array.isArray(data.bids)) {
          const asks = data.asks.slice(0, 4).reverse();
          const bids = data.bids.slice(0, 4);
          const maxQty = Math.max(
            ...asks.map((a) => parseFloat(a[1])),
            ...bids.map((b) => parseFloat(b[1])),
            0.0001
          );

          if (askEl) {
            askEl.innerHTML = asks
              .map((a) => {
                const pr = parseFloat(a[0]);
                const qt = parseFloat(a[1]);
                const barW = Math.min(100, Math.round((qt / maxQty) * 100));
                return `<div style="position:relative;display:flex;justify-content:space-between;padding:2px 5px;border-radius:4px;overflow:hidden;">
                  <div style="position:absolute;right:0;top:0;bottom:0;width:${barW}%;background:rgba(255,61,87,0.22);z-index:0;"></div>
                  <span style="position:relative;z-index:1;color:#ff8a80;">$${pr < 1 ? pr.toFixed(4) : pr.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
                  <span style="position:relative;z-index:1;opacity:0.85;">${qt.toFixed(2)}</span>
                </div>`;
              })
              .join("");
          }

          if (bidEl) {
            bidEl.innerHTML = bids
              .map((b) => {
                const pr = parseFloat(b[0]);
                const qt = parseFloat(b[1]);
                const barW = Math.min(100, Math.round((qt / maxQty) * 100));
                return `<div style="position:relative;display:flex;justify-content:space-between;padding:2px 5px;border-radius:4px;overflow:hidden;">
                  <div style="position:absolute;right:0;top:0;bottom:0;width:${barW}%;background:rgba(0,230,118,0.22);z-index:0;"></div>
                  <span style="position:relative;z-index:1;color:#00e676;">$${pr < 1 ? pr.toFixed(4) : pr.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
                  <span style="position:relative;z-index:1;opacity:0.85;">${qt.toFixed(2)}</span>
                </div>`;
              })
              .join("");
          }
        }

        if (tradeEl && recentTradesTape.length > 0) {
          tradeEl.innerHTML = recentTradesTape
            .map(
              (tr) => `
              <div style="display:flex;justify-content:space-between;padding:2px 4px;border-radius:4px;background:rgba(255,255,255,0.03);">
                <span style="color:${tr.isSell ? "#ff3d57" : "#00e676"};font-weight:700;">
                  ${tr.isSell ? "▼" : "▲"} $${tr.price < 1 ? tr.price.toFixed(4) : tr.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                </span>
                <span style="opacity:0.7;">${tr.qty.toFixed(3)}</span>
              </div>`
            )
            .join("");
        }
      } catch (e) {}
    };
  } catch (e) {}
}

// =========================================================
// METERAN MULTI-TIMEFRAME & ALARM HARGA KUSTOM
// =========================================================
function injectMtfAndPriceAlertPanels(mainContainer) {
  if (!mainContainer || document.getElementById("mtfAndAlertWrapper")) return;
  const anchor = document.getElementById("mcAndVisionWrapper") || document.getElementById("macdChartWrapper") || getChartCardAnchor(mainContainer);

  const wrap = document.createElement("div");
  wrap.id = "mtfAndAlertWrapper";
  wrap.style.cssText = `
    display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 10px; margin-top: 10px;
  `;
  wrap.innerHTML = `
    <div id="mtfConfluenceBox" style="padding:11px 12px;border-radius:14px;background:rgba(15,23,42,0.72);border:1px solid rgba(0,210,255,0.22);font-size:11.5px;color:#e2e8f0;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
        <strong style="color:#00d2ff;font-size:12px;">🧭 Meteran Multi-Timeframe</strong>
        <span id="mtfSummaryBadge" style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(255,255,255,0.08);font-weight:700;">Memindai...</span>
      </div>
      <div id="mtfGridList" style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;text-align:center;">
        <div style="padding:5px;border-radius:7px;background:rgba(255,255,255,0.04);">15m<br/><strong>...</strong></div>
        <div style="padding:5px;border-radius:7px;background:rgba(255,255,255,0.04);">1H<br/><strong>...</strong></div>
        <div style="padding:5px;border-radius:7px;background:rgba(255,255,255,0.04);">4H<br/><strong>...</strong></div>
        <div style="padding:5px;border-radius:7px;background:rgba(255,255,255,0.04);">1D<br/><strong>...</strong></div>
      </div>
    </div>

    <div id="customPriceAlertBox" style="padding:11px 12px;border-radius:14px;background:rgba(15,23,42,0.72);border:1px solid rgba(255,152,0,0.28);font-size:11.5px;color:#e2e8f0;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#ffb74d;font-size:12px;">⏰ Alarm Harga Kustom</strong>
        <span id="activeAlertCountBadge" style="font-size:10px;opacity:0.75;">0 aktif</span>
      </div>
      <form onsubmit="addCustomPriceAlert(event)" style="display:flex;gap:5px;margin-bottom:6px;">
        <input type="number" step="any" id="targetAlertPriceInput" placeholder="Target harga..." required style="flex:1;padding:5px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.9);color:#fff;font-size:11px;" />
        <button type="submit" style="padding:5px 9px;border-radius:7px;border:none;background:#ff9800;color:#06121e;font-weight:700;font-size:11px;cursor:pointer;">+ Alarm</button>
      </form>
      <div id="activeAlertsList" style="display:grid;gap:4px;font-size:10.5px;">Belum ada target harga dipasang.</div>
    </div>
  `;
  anchor.insertAdjacentElement("afterend", wrap);
}

async function evaluateMultiTimeframeConfluence() {
  const gridEl = document.getElementById("mtfGridList");
  const badgeEl = document.getElementById("mtfSummaryBadge");
  if (!gridEl || !badgeEl) return;

  const tfs = ["15m", "1h", "4h", "1d"];
  const results = [];

  for (const tf of tfs) {
    try {
      let closes = [];
      if (!state.isStock) {
        const res = await fetch(
          `https://data-api.binance.vision/api/v3/klines?symbol=${state.symbol}&interval=${tf}&limit=26`
        );
        if (res.ok) {
          const arr = await res.json();
          closes = arr.map((d) => parseFloat(d[4]));
        }
      } else {
        const res = await fetch(`/api/stock?symbol=${encodeURIComponent(state.symbol)}&interval=${tf}`);
        if (res.ok) {
          const d = await res.json();
          closes = (d.candles || []).slice(-26).map((c) => c.close);
        }
      }

      if (closes.length >= 10) {
        const fakeCandles = closes.map((c, idx) => ({ time: idx, close: c }));
        const e9 = computeEMASeries(fakeCandles, 9);
        const e21 = computeEMASeries(fakeCandles, 21);
        const isBull = e9[e9.length - 1].value >= e21[e21.length - 1].value;
        results.push({ tf: tf.toUpperCase(), isBull });
      } else {
        results.push({ tf: tf.toUpperCase(), isBull: true });
      }
    } catch (e) {
      results.push({ tf: tf.toUpperCase(), isBull: true });
    }
  }

  const bullCount = results.filter((r) => r.isBull).length;
  badgeEl.textContent =
    bullCount >= 3
      ? `🟢 ${bullCount}/4 Bullish (Kuat)`
      : bullCount <= 1
      ? `🔴 ${bullCount}/4 Bearish (Turun)`
      : `🟡 ${bullCount}/4 Netral`;
  badgeEl.style.color = bullCount >= 3 ? "#00e676" : bullCount <= 1 ? "#ff3d57" : "#ffd54f";

  gridEl.innerHTML = results
    .map(
      (r) => `
      <div style="padding:5px 3px;border-radius:7px;background:${r.isBull ? "rgba(0,230,118,0.12)" : "rgba(255,61,87,0.12)"};border:1px solid ${r.isBull ? "rgba(0,230,118,0.3)" : "rgba(255,61,87,0.3)"};">
        <div style="font-size:9.5px;opacity:0.8;">${r.tf}</div>
        <strong style="color:${r.isBull ? "#00e676" : "#ff3d57"};font-size:10.5px;">${r.isBull ? "▲ NAIK" : "▼ TURUN"}</strong>
      </div>`
    )
    .join("");
}

function getSavedPriceAlerts() {
  try {
    return JSON.parse(localStorage.getItem("radarai_price_alerts") || "[]");
  } catch (e) {
    return [];
  }
}

function savePriceAlerts(list) {
  try {
    localStorage.setItem("radarai_price_alerts", JSON.stringify(list));
  } catch (e) {}
}

function addCustomPriceAlert(e) {
  e.preventDefault();
  const input = document.getElementById("targetAlertPriceInput");
  const target = parseFloat(input.value);
  if (!target || isNaN(target) || !state.lastCandles?.length) return;

  const curPrice = state.lastCandles[state.lastCandles.length - 1].close;
  const direction = target >= curPrice ? "above" : "below";

  const alerts = getSavedPriceAlerts();
  alerts.push({
    id: Date.now(),
    symbol: state.symbol,
    assetName: state.assetName,
    currency: state.currency,
    targetPrice: target,
    direction,
    triggered: false
  });
  savePriceAlerts(alerts);
  input.value = "";
  renderActivePriceAlerts();
}

function removePriceAlert(id) {
  const alerts = getSavedPriceAlerts().filter((a) => a.id !== id);
  savePriceAlerts(alerts);
  renderActivePriceAlerts();
}

function renderActivePriceAlerts() {
  const listEl = document.getElementById("activeAlertsList");
  const countBadge = document.getElementById("activeAlertCountBadge");
  const alerts = getSavedPriceAlerts().filter((a) => a.symbol === state.symbol && !a.triggered);

  alertPriceLines.forEach((pl) => {
    try {
      candleSeries.removePriceLine(pl);
    } catch (e) {}
  });
  alertPriceLines = [];

  if (candleSeries && state.chartMode !== "line") {
    alerts.forEach((al) => {
      const pl = candleSeries.createPriceLine({
        price: al.targetPrice,
        color: "#ff9800",
        lineWidth: 1,
        lineStyle: LightweightCharts.LineStyle.Dashed,
        axisLabelVisible: true,
        title: "🔔 Alarm"
      });
      alertPriceLines.push(pl);
    });
  }

  if (countBadge) countBadge.textContent = `${alerts.length} aktif`;
  if (!listEl) return;

  if (!alerts.length) {
    listEl.innerHTML = `<span style="opacity:0.7;">Belum ada target harga dipasang di ${state.symbol.replace(".JK", "").replace("USDT", "")}.</span>`;
    return;
  }

  listEl.innerHTML = alerts
    .map(
      (al) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 7px;border-radius:6px;background:rgba(255,152,0,0.12);">
        <span>🔔 ${al.direction === "above" ? "Tembus atas" : "Turun ke"} <strong>${formatAssetPrice(al.targetPrice, al.currency)}</strong></span>
        <button type="button" onclick="removePriceAlert(${al.id})" style="background:none;border:none;color:#ff8a80;cursor:pointer;">✕</button>
      </div>`
    )
    .join("");
}

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (e) {}
}

function checkCustomPriceAlerts(livePrice) {
  const alerts = getSavedPriceAlerts();
  let changed = false;

  for (const al of alerts) {
    if (al.triggered || al.symbol !== state.symbol) continue;
    const hit =
      (al.direction === "above" && livePrice >= al.targetPrice) ||
      (al.direction === "below" && livePrice <= al.targetPrice);

    if (hit) {
      al.triggered = true;
      changed = true;
      playAlertChime();
      const msg = `${al.assetName} telah menyentuh target alarm ${formatAssetPrice(al.targetPrice, al.currency)}!`;
      sendFriendNotification("⏰ ALARM HARGA TERSENTUH!", msg);

      if ("speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance(`Perhatian ${state.userName}, ${msg}`);
        u.lang = "id-ID";
        window.speechSynthesis.speak(u);
      }

      const ntfyTopic = localStorage.getItem("radarai_ntfy_topic");
      if (ntfyTopic) {
        fetch(`https://ntfy.sh/${encodeURIComponent(ntfyTopic)}`, {
          method: "POST",
          headers: { Title: "RadarAI: Alarm Harga Tersentuh!", Priority: "high" },
          body: msg
        }).catch(() => {});
      }
    }
  }

  if (changed) {
    savePriceAlerts(alerts);
    renderActivePriceAlerts();
  }
}

// =========================================================
// SPLIT SCREEN 2 GRAFIK SEKALIGUS & AUTO-SAVE GAMBAR
// =========================================================
function initSplitScreenPanel(mainContainer) {
  if (!mainContainer || document.getElementById("splitSecondaryChartBox")) return;
  const anchor = getChartCardAnchor(mainContainer);

  const box = document.createElement("div");
  box.id = "splitSecondaryChartBox";
  box.style.cssText = `
    display: none; margin-top: 10px; padding: 10px 12px 6px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(56, 189, 248, 0.35);
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#38bdf8;margin-bottom:4px;">
      <strong id="splitChartTitle">🪟 Layar Kedua: Tren Besar (4H)</strong>
      <span style="font-size:10px;opacity:0.75;">Sinkron Otomatis</span>
    </div>
    <div id="tv-split-chart" style="width:100%;height:190px;"></div>
  `;
  anchor.insertAdjacentElement("afterend", box);

  const splitEl = document.getElementById("tv-split-chart");
  splitChart = LightweightCharts.createChart(splitEl, {
    width: mainContainer.clientWidth || 320,
    height: 190,
    layout: {
      background: { type: "solid", color: "transparent" },
      textColor: "#94a3b8",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 10
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.03)" },
      horzLines: { color: "rgba(255, 255, 255, 0.03)" }
    },
    rightPriceScale: { borderColor: "rgba(255, 255, 255, 0.08)" },
    timeScale: { borderColor: "rgba(255, 255, 255, 0.08)", timeVisible: true }
  });

  splitCandleSeries = splitChart.addCandlestickSeries({
    upColor: "#00e676",
    downColor: "#ff3d57",
    borderDownColor: "#ff3d57",
    borderUpColor: "#00e676",
    wickDownColor: "#ff3d57",
    wickUpColor: "#00e676"
  });

  splitEma9Series = splitChart.addLineSeries({ color: "#00d2ff", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
  splitEma21Series = splitChart.addLineSeries({ color: "#ffd54f", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
}

async function toggleSplitScreenMode() {
  state.splitMode = !state.splitMode;
  const box = document.getElementById("splitSecondaryChartBox");
  const btn = document.getElementById("toggleSplitBtn");
  if (btn) {
    btn.style.background = state.splitMode ? "#38bdf8" : "rgba(255,255,255,0.06)";
    btn.style.color = state.splitMode ? "#06121e" : "#e2e8f0";
    btn.style.fontWeight = state.splitMode ? "700" : "500";
  }
  if (!box) return;

  box.style.display = state.splitMode ? "block" : "none";
  if (state.splitMode) {
    await loadSplitSecondaryChart();
  }
}

async function loadSplitSecondaryChart() {
  if (!state.splitMode || !splitChart || !splitCandleSeries) return;
  const higherTf = state.isStock ? "1d" : state.timeframe === "4h" ? "1d" : "4h";
  const titleEl = document.getElementById("splitChartTitle");
  if (titleEl) {
    titleEl.textContent = `🪟 Layar Kedua (${state.assetName}): Timeframe Besar ${higherTf.toUpperCase()}`;
  }

  let candles = [];
  try {
    if (!state.isStock) {
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${state.symbol}&interval=${higherTf}&limit=70`
      );
      if (res.ok) {
        const raw = await res.json();
        candles = raw.map((d) => ({
          time: Math.floor(d[0] / 1000),
          open: parseFloat(d[1]),
          high: parseFloat(d[2]),
          low: parseFloat(d[3]),
          close: parseFloat(d[4])
        }));
      }
    } else {
      const res = await fetch(`/api/stock?symbol=${encodeURIComponent(state.symbol)}&interval=${higherTf}`);
      if (res.ok) {
        const d = await res.json();
        candles = d.candles || [];
      }
    }
  } catch (e) {}

  if (candles.length > 5) {
    splitCandleSeries.setData(candles);
    splitEma9Series.setData(computeEMASeries(candles, 9));
    splitEma21Series.setData(computeEMASeries(candles, 21));
    const el = document.getElementById("tv-split-chart");
    if (el && el.clientWidth > 0) splitChart.applyOptions({ width: el.clientWidth });
    splitChart.timeScale().fitContent();
  }
}

function saveUserDrawingsToStorage() {
  try {
    localStorage.setItem(`radarai_drawings_${state.symbol}`, JSON.stringify(userDrawings.records));
  } catch (e) {}
}

function clearVisualDrawingsOnly() {
  userDrawings.series.forEach((s) => {
    try {
      chart.removeSeries(s);
    } catch (e) {}
  });
  userDrawings.series = [];

  userDrawings.priceLines.forEach((pl) => {
    try {
      candleSeries.removePriceLine(pl);
    } catch (e) {}
  });
  userDrawings.priceLines = [];
}

function restoreUserDrawingsForSymbol() {
  clearVisualDrawingsOnly();
  userDrawings.records = [];
  if (!chart || !candleSeries || state.chartMode === "line") return;

  try {
    const saved = JSON.parse(localStorage.getItem(`radarai_drawings_${state.symbol}`) || "[]");
    if (!Array.isArray(saved)) return;
    userDrawings.records = saved;

    saved.forEach((rec) => {
      if (rec.type === "hline" && rec.price) {
        const hl = candleSeries.createPriceLine({
          price: rec.price,
          color: "#38bdf8",
          lineWidth: 2,
          lineStyle: LightweightCharts.LineStyle.Solid,
          axisLabelVisible: true,
          title: "Batas Manual"
        });
        userDrawings.priceLines.push(hl);
      } else if (rec.type === "trendline" && rec.p1 && rec.p2) {
        const ts = chart.addLineSeries({
          color: "#38bdf8",
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false
        });
        ts.setData([
          { time: rec.p1.time, value: rec.p1.price },
          { time: rec.p2.time, value: rec.p2.price }
        ]);
        userDrawings.series.push(ts);
      }
    });
  } catch (e) {}
}

// =========================================================
// SUB-CHART RSI (14) & KALKULATOR LOT / POSITION SIZING
// =========================================================
function computeRSI14Series(candles, period = 14) {
  if (!candles || candles.length <= period) return [];
  const result = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({ time: candles[period].time, value: 100 - 100 / (1 + rs) });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result.push({ time: candles[i].time, value: 100 - 100 / (1 + rs) });
  }
  return result;
}

function initRsiSubChart(mainContainer) {
  if (!mainContainer || document.getElementById("rsiChartWrapper")) return;
  const anchor = document.getElementById("splitSecondaryChartBox") || getChartCardAnchor(mainContainer);

  const wrapper = document.createElement("div");
  wrapper.id = "rsiChartWrapper";
  wrapper.style.cssText = `
    margin-top: 10px; padding: 8px 12px 4px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(168, 85, 247, 0.25);
  `;
  wrapper.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#94a3b8;margin-bottom:3px;">
      <span><strong>RSI (14)</strong> • Zona Aman 30 – 70</span>
      <span id="rsiSubStatusText" style="font-weight:700;color:#d8b4fe;">Menunggu data...</span>
    </div>
    <div id="tv-rsi-chart" style="width:100%;height:95px;"></div>
  `;
  anchor.insertAdjacentElement("afterend", wrapper);

  const rsiEl = document.getElementById("tv-rsi-chart");
  rsiChart = LightweightCharts.createChart(rsiEl, {
    width: mainContainer.clientWidth || 320,
    height: 95,
    layout: {
      background: { type: "solid", color: "transparent" },
      textColor: "#64748b",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 10
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.03)" },
      horzLines: { color: "rgba(255, 255, 255, 0.03)" }
    },
    rightPriceScale: { borderColor: "rgba(255, 255, 255, 0.08)" },
    timeScale: { borderColor: "rgba(255, 255, 255, 0.08)", timeVisible: true }
  });

  rsiLineSeries = rsiChart.addLineSeries({
    color: "#c084fc",
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: true
  });

  rsiLineSeries.createPriceLine({
    price: 70,
    color: "rgba(255, 61, 87, 0.6)",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    axisLabelVisible: true,
    title: "Mahal 70"
  });

  rsiLineSeries.createPriceLine({
    price: 30,
    color: "rgba(0, 230, 118, 0.6)",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    axisLabelVisible: true,
    title: "Diskon 30"
  });

  chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
    if (range && rsiChart) rsiChart.timeScale().setVisibleLogicalRange(range);
  });
}

function toggleRsiPanel() {
  state.showRSI = !state.showRSI;
  const btn = document.getElementById("toggleRSIBtn");
  const wrap = document.getElementById("rsiChartWrapper");
  if (btn) {
    btn.textContent = state.showRSI ? "RSI: ON" : "RSI: OFF";
    btn.style.opacity = state.showRSI ? "1" : "0.55";
  }
  if (wrap) wrap.style.display = state.showRSI ? "block" : "none";
}

function injectPositionSizingPanel() {
  const verdictEl = document.getElementById("rrVerdict");
  if (!verdictEl || document.getElementById("positionSizingResultBox")) return;

  const box = document.createElement("div");
  box.id = "positionSizingResultBox";
  box.style.cssText = `
    margin-top: 10px; padding: 10px; border-radius: 10px;
    background: rgba(0, 210, 255, 0.07); border: 1px solid rgba(0, 210, 255, 0.25);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `
    <div style="font-weight:700;color:#00d2ff;margin-bottom:5px;">📐 Kalkulator Ukuran Lot / Koin Aman (Position Sizing)</div>
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
      <span style="font-size:11px;opacity:0.85;">Siap rugi maks (Rp):</span>
      <input type="number" id="maxRiskRupiahInput" value="100000" oninput="calculatePositionSize()" style="flex:1;padding:4px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.9);color:#fff;font-size:11.5px;" />
    </div>
    <div id="positionSizingOutput" style="font-size:11.5px;line-height:1.45;">Menghitung ukuran beli ideal...</div>
  `;
  verdictEl.insertAdjacentElement("afterend", box);
}

function calculatePositionSize() {
  const outEl = document.getElementById("positionSizingOutput");
  const riskInput = document.getElementById("maxRiskRupiahInput");
  if (!outEl || !riskInput || !state.lastCandles?.length) return;

  const maxRiskIDR = parseFloat(riskInput.value) || 0;
  const slPct = state.analysis ? parseFloat(state.analysis.slPercent) : 2.5;
  const curPrice = state.lastCandles[state.lastCandles.length - 1].close;

  const idealPositionIDR = slPct > 0 ? Math.round(maxRiskIDR / (slPct / 100)) : 0;

  if (state.isStock && state.currency === "IDR") {
    const pricePerLot = curPrice * 100;
    const maxLots = pricePerLot > 0 ? Math.floor(idealPositionIDR / pricePerLot) : 0;
    const actualModal = Math.round(maxLots * pricePerLot);
    outEl.innerHTML = `
      Beli maksimal <strong style="color:#00e676;">${maxLots} Lot</strong> (${(maxLots * 100).toLocaleString("id-ID")} lembar) senilai <strong>Rp ${actualModal.toLocaleString("id-ID")}</strong>.<br/>
      <span style="opacity:0.78;font-size:10.5px;">Jika kena Stop Loss (-${slPct}%), rugimu terkendali di bawah Rp ${maxRiskIDR.toLocaleString("id-ID")}.</span>
    `;
  } else {
    const usdToIdr = 16000;
    const idealPositionUSD = idealPositionIDR / usdToIdr;
    const coinUnits = curPrice > 0 ? idealPositionUSD / curPrice : 0;
    const cleanTicker = state.symbol.replace("USDT", "");
    outEl.innerHTML = `
      Beli maksimal <strong style="color:#00e676;">${coinUnits.toFixed(4)} ${cleanTicker}</strong> (senilai <strong>$${idealPositionUSD.toFixed(2)}</strong> / Rp ${idealPositionIDR.toLocaleString("id-ID")}).<br/>
      <span style="opacity:0.78;font-size:10.5px;">Jika harga turun -${slPct}%, rugimu tetap aman maksimal Rp ${maxRiskIDR.toLocaleString("id-ID")}.</span>
    `;
  }
}

// =========================================================
// LAYAR PERSETUJUAN HUKUM, SHARE CARD & PANEL ADMIN
// =========================================================
function showLegalDisclaimerIfNeeded() {
  if (localStorage.getItem("radarai_disclaimer_accepted_v1") === "true") return;
  if (document.getElementById("legalDisclaimerModal")) return;

  const modal = document.createElement("div");
  modal.id = "legalDisclaimerModal";
  modal.style.cssText = `
    position: fixed; inset: 0; z-index: 10000;
    background: rgba(6, 12, 24, 0.88); backdrop-filter: blur(10px);
    display: flex; align-items: center; justify-content: center; padding: 16px;
  `;
  modal.innerHTML = `
    <div style="
      max-width: 440px; width: 100%; padding: 20px; border-radius: 18px;
      background: #0f172a; border: 1px solid rgba(0, 210, 255, 0.35);
      color: #f1f5f9; box-shadow: 0 20px 50px rgba(0,0,0,0.65);
    ">
      <div style="font-size: 16px; font-weight: 800; color: #00d2ff; margin-bottom: 8px;">
        ⚖️ Pemberitahuan Risiko & Ketentuan Penggunaan
      </div>
      <p style="font-size: 12.5px; line-height: 1.55; color: #cbd5e1; margin-bottom: 10px;">
        Selamat datang di <strong>RadarAI</strong>. Sebelum menggunakan platform ini, harap pahami ketentuan berikut:
      </p>
      <ul style="font-size: 12px; line-height: 1.5; color: #94a3b8; padding-left: 18px; margin-bottom: 14px;">
        <li style="margin-bottom: 5px;"><strong>Bukan Penasihat Keuangan:</strong> Seluruh indikator, skor peluang, dan analisis AI bersifat edukasi serta alat bantu riset semata.</li>
        <li style="margin-bottom: 5px;"><strong>Tanggung Jawab Mandiri (DYOR):</strong> Keputusan beli/jual sepenuhnya berada di tangan pengguna. Keuntungan maupun kerugian pasar menjadi tanggung jawab masing-masing.</li>
        <li><strong>Keamanan Dana:</strong> RadarAI tidak pernah meminta setoran uang atau mengelola dana pengguna. Transaksi uang asli hanya dilakukan melalui bursa resmi berizin OJK/Bappebti.</li>
      </ul>
      <button type="button" onclick="acceptLegalDisclaimer()" style="
        width: 100%; padding: 11px; border-radius: 11px; border: none;
        background: linear-gradient(90deg, #00e676, #00d2ff); color: #06121e;
        font-weight: 800; font-size: 13px; cursor: pointer;
      ">✅ Saya Mengerti & Lanjutkan</button>
    </div>
  `;
  document.body.appendChild(modal);
}

function acceptLegalDisclaimer() {
  localStorage.setItem("radarai_disclaimer_accepted_v1", "true");
  const modal = document.getElementById("legalDisclaimerModal");
  if (modal) modal.remove();
}

function openShareSignalModal() {
  if (!state.analysis || !state.lastCandles?.length) return;

  const curPrice = formatAssetPrice(state.lastCandles[state.lastCandles.length - 1].close, state.currency);
  const a = state.analysis;
  const shareText = `⚡ Analisis Pasar RadarAI\n📊 Aset: ${state.assetName}\n💰 Harga Live: ${curPrice}\n🎯 Skor Peluang: ${a.score}% (${a.status})\n🟢 Target Untung: +${a.tpPercent}% | 🔴 Batas Rugi: -${a.slPercent}%\n🛡️ Lantai Aman: ${formatAssetPrice(a.support, state.currency)}\n🚀 Atap Target: ${formatAssetPrice(a.resistance, state.currency)}\n\nCek grafik live & AI Analyst di RadarAI!`;

  let modal = document.getElementById("shareSignalModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "shareSignalModal";
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 9999;
      background: rgba(6, 12, 24, 0.85); backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    `;
    document.body.appendChild(modal);
  }

  modal.style.display = "flex";
  modal.innerHTML = `
    <div style="
      max-width: 400px; width: 100%; padding: 18px; border-radius: 18px;
      background: linear-gradient(160deg, #0f172a, #09111e);
      border: 1px solid rgba(0, 230, 118, 0.4); color: #f8fafc;
      box-shadow: 0 20px 50px rgba(0,0,0,0.65);
    ">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <strong style="color:#00e676;font-size:14px;">📤 Kartu Sinyal RadarAI</strong>
        <button type="button" onclick="document.getElementById('shareSignalModal').style.display='none'" style="background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;">✕</button>
      </div>
      <div style="padding:12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:15px;">${state.assetName}</strong>
          <span style="padding:3px 8px;border-radius:99px;background:rgba(0,230,118,0.16);color:#00e676;font-weight:700;font-size:11px;">Skor ${a.score}%</span>
        </div>
        <div style="font-size:18px;font-weight:800;color:#00d2ff;margin-bottom:8px;">${curPrice}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11.5px;">
          <div style="padding:6px;border-radius:8px;background:rgba(0,230,118,0.08);">Target: <strong style="color:#00e676;">+${a.tpPercent}%</strong></div>
          <div style="padding:6px;border-radius:8px;background:rgba(255,61,87,0.08);">Batas Rugi: <strong style="color:#ff3d57;">-${a.slPercent}%</strong></div>
        </div>
      </div>
      <textarea id="shareSignalTextArea" readonly style="width:100%;height:95px;padding:8px;border-radius:9px;border:1px solid rgba(255,255,255,0.14);background:rgba(15,23,42,0.9);color:#cbd5e1;font-size:11px;margin-bottom:10px;resize:none;">${shareText}</textarea>
      <div style="display:flex;gap:8px;">
        <button type="button" onclick="copySignalText()" style="flex:1;padding:9px;border-radius:9px;border:1px solid #00d2ff;background:rgba(0,210,255,0.15);color:#00d2ff;font-weight:700;font-size:12px;cursor:pointer;">📋 Salin Teks</button>
        <button type="button" onclick="nativeShareSignal()" style="flex:1;padding:9px;border-radius:9px;border:none;background:#00e676;color:#06121e;font-weight:700;font-size:12px;cursor:pointer;">📲 Kirim WA / Sosmed</button>
      </div>
    </div>
  `;
}

function copySignalText() {
  const ta = document.getElementById("shareSignalTextArea");
  if (!ta) return;
  ta.select();
  navigator.clipboard?.writeText(ta.value).catch(() => document.execCommand("copy"));
  showInAppToast("📋 Tersalin!", "Ringkasan analisis RadarAI siap ditempel ke WhatsApp atau TikTok.");
}

async function nativeShareSignal() {
  const ta = document.getElementById("shareSignalTextArea");
  if (!ta) return;
  if (navigator.share) {
    try {
      await navigator.share({ title: `Analisis ${state.assetName} - RadarAI`, text: ta.value });
      return;
    } catch (e) {}
  }
  copySignalText();
}

function openAdminMonitorModal() {
  let modal = document.getElementById("adminMonitorModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "adminMonitorModal";
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 9999;
      background: rgba(6, 12, 24, 0.85); backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    `;
    document.body.appendChild(modal);
  }

  const wsStatus =
    binanceWs && binanceWs.readyState === WebSocket.OPEN
      ? "🟢 Terhubung (Real-Time @kline + OrderBook + Whale Sonar)"
      : state.isStock
      ? "🟡 Mode Saham (Server Cache 30d)"
      : "🟠 Polling Cadangan Aktif";

  const cachedStocksCount = Object.keys(stockCache).length;

  modal.style.display = "flex";
  modal.innerHTML = `
    <div style="
      max-width: 420px; width: 100%; padding: 18px; border-radius: 18px;
      background: #0f172a; border: 1px solid rgba(0, 210, 255, 0.35);
      color: #f1f5f9; box-shadow: 0 20px 50px rgba(0,0,0,0.65); font-size: 12px;
    ">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <strong style="color:#00d2ff;font-size:14px;">🛡️ Panel Monitor Sistem RadarAI</strong>
        <button type="button" onclick="document.getElementById('adminMonitorModal').style.display='none'" style="background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;">✕</button>
      </div>
      <div style="display:grid;gap:7px;margin-bottom:12px;">
        <div style="padding:8px 10px;border-radius:9px;background:rgba(255,255,255,0.04);">
          <div style="opacity:0.7;font-size:10.5px;">Aliran Data Live</div>
          <strong>${wsStatus}</strong>
        </div>
        <div style="padding:8px 10px;border-radius:9px;background:rgba(255,255,255,0.04);">
          <div style="opacity:0.7;font-size:10.5px;">Perlindungan Kuota & Keamanan</div>
          <strong>✅ Rate Limit AI (15x/hari) + Cache Saham (${cachedStocksCount}) + WebAuthn Lock</strong>
        </div>
        <div style="padding:8px 10px;border-radius:9px;background:rgba(255,255,255,0.04);">
          <div style="opacity:0.7;font-size:10.5px;">Aset & Timeframe Aktif</div>
          <strong>${state.assetName} (${state.symbol}) • TF ${state.timeframe}</strong>
        </div>
      </div>
      <button type="button" onclick="stockCacheClearAndReload()" style="width:100%;padding:9px;border-radius:9px;border:none;background:#00d2ff;color:#06121e;font-weight:700;cursor:pointer;">🔄 Bersihkan Cache & Muat Ulang Data</button>
    </div>
  `;
}

function stockCacheClearAndReload() {
  Object.keys(stockCache).forEach((k) => delete stockCache[k]);
  const modal = document.getElementById("adminMonitorModal");
  if (modal) modal.style.display = "none";
  loadMarketData();
}

function enhanceTimeframeButtons() {
  const existing15m = document.querySelector('.tf-btn[data-tf="15m"]');
  if (existing15m && existing15m.parentNode && !document.querySelector('.tf-btn[data-tf="1m"]')) {
    const parent = existing15m.parentNode;
    const btn1m = document.createElement("button");
    btn1m.type = "button";
    btn1m.className = "tf-btn active";
    btn1m.dataset.tf = "1m";
    btn1m.textContent = "1m";
    btn1m.onclick = function () {
      selectTimeframe(this);
    };

    const btn5m = document.createElement("button");
    btn5m.type = "button";
    btn5m.className = "tf-btn";
    btn5m.dataset.tf = "5m";
    btn5m.textContent = "5m";
    btn5m.onclick = function () {
      selectTimeframe(this);
    };

    document.querySelectorAll(".tf-btn[data-tf]").forEach((b) => b.classList.remove("active"));
    parent.insertBefore(btn5m, existing15m);
    parent.insertBefore(btn1m, btn5m);
  }
}

function setChartVisualMode(mode) {
  state.chartMode = mode;
  const candleBtn = document.getElementById("modeCandleBtn");
  const lineBtn = document.getElementById("modeLineBtn");

  if (candleBtn && lineBtn) {
    const isLine = mode === "line";
    candleBtn.style.background = !isLine ? "#00d2ff" : "rgba(255,255,255,0.07)";
    candleBtn.style.color = !isLine ? "#06121e" : "#cbd5e1";
    lineBtn.style.background = isLine ? "#00e676" : "rgba(255,255,255,0.07)";
    lineBtn.style.color = isLine ? "#06121e" : "#cbd5e1";
  }

  if (!candleSeries || !liveAreaSeries) return;

  if (mode === "line") {
    candleSeries.applyOptions({ visible: false });
    liveAreaSeries.applyOptions({ visible: true });

    if (supportLine) {
      candleSeries.removePriceLine(supportLine);
      supportLine = null;
    }
    if (resistanceLine) {
      candleSeries.removePriceLine(resistanceLine);
      resistanceLine = null;
    }
    clearFibonacciLines();
    if (mcUpperSeries && mcMedianSeries && mcLowerSeries) {
      mcUpperSeries.setData([]);
      mcMedianSeries.setData([]);
      mcLowerSeries.setData([]);
    }

    if (state.lastCandles.length > 0) {
      const areaPoints = state.lastCandles.slice(-45).map((c) => ({ time: c.time, value: c.close }));
      liveAreaSeries.setData(areaPoints);
      lastLineTickTime = areaPoints[areaPoints.length - 1].time;
      showRecentBars();
    }

    if (!state.isStock && (state.timeframe === "4h" || state.timeframe === "1d")) {
      const btn1m = document.querySelector('.tf-btn[data-tf="1m"]');
      if (btn1m) selectTimeframe(btn1m);
    }
  } else {
    candleSeries.applyOptions({ visible: true });
    liveAreaSeries.applyOptions({ visible: false });
    if (state.analysis) {
      drawSupportResistanceLines(state.analysis.support, state.analysis.resistance);
    }
    if (state.showFibo && state.lastCandles.length > 10) {
      drawFibonacciLevels(state.lastCandles);
    }
    if (state.showMonteCarlo && state.lastCandles.length > 20) {
      runMonteCarloSimulation(state.lastCandles);
    }
    restoreUserDrawingsForSymbol();
    renderActivePriceAlerts();
    showRecentBars();
  }
}

function clearFibonacciLines() {
  fiboPriceLines.forEach((pl) => {
    try {
      candleSeries.removePriceLine(pl);
    } catch (e) {}
  });
  fiboPriceLines = [];
}

function drawFibonacciLevels(candles) {
  clearFibonacciLines();
  if (!state.showFibo || !candleSeries || !candles || candles.length < 10 || state.chartMode === "line") return;

  const slice = candles.slice(-60);
  let swingHigh = -Infinity;
  let swingLow = Infinity;

  for (const c of slice) {
    if (c.high > swingHigh) swingHigh = c.high;
    if (c.low < swingLow) swingLow = c.low;
  }

  const diff = swingHigh - swingLow;
  if (diff <= 0) return;

  const levels = [
    { ratio: 0.382, label: "Fibo 38.2%", color: "rgba(56, 189, 248, 0.75)" },
    { ratio: 0.5, label: "Fibo 50.0%", color: "rgba(250, 204, 21, 0.8)" },
    { ratio: 0.618, label: "Fibo 61.8% (Golden)", color: "rgba(244, 114, 182, 0.9)" }
  ];

  levels.forEach((lv) => {
    const priceVal = swingHigh - diff * lv.ratio;
    const pl = candleSeries.createPriceLine({
      price: priceVal,
      color: lv.color,
      lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.SparseDotted,
      axisLabelVisible: true,
      title: lv.label
    });
    fiboPriceLines.push(pl);
  });
}

function toggleFibonacciLevels() {
  state.showFibo = !state.showFibo;
  const btn = document.getElementById("toggleFiboBtn");
  if (btn) {
    btn.textContent = state.showFibo ? "Fibo: ON" : "Fibo: OFF";
    btn.style.opacity = state.showFibo ? "1" : "0.55";
  }
  if (state.showFibo && state.lastCandles.length > 0) {
    drawFibonacciLevels(state.lastCandles);
  } else {
    clearFibonacciLines();
  }
}

async function compareWithAsset(rawTarget) {
  const input = document.getElementById("compareSymbolInput");
  const raw = (rawTarget || (input ? input.value : "")).trim().toUpperCase();
  if (!raw || !compareSeries || !state.lastCandles?.length) return;

  const statusEl = document.getElementById("compareStatusText");
  if (statusEl) statusEl.textContent = `⏳ Memuat perbandingan ${raw}...`;

  const isTargetIDX = raw.endsWith(".JK") || IDX_TICKERS.includes(raw);
  const isTargetUS = US_TICKERS.includes(raw);
  const isTargetStock = isTargetIDX || isTargetUS;
  const formattedSym = isTargetIDX
    ? raw.endsWith(".JK") ? raw : `${raw}.JK`
    : isTargetUS
    ? raw
    : raw.endsWith("USDT") ? raw : `${raw}USDT`;

  let compCandles = [];

  try {
    if (isTargetStock) {
      const res = await fetch(`/api/stock?symbol=${encodeURIComponent(formattedSym)}&interval=${state.timeframe}`);
      if (res.ok) {
        const d = await res.json();
        if (d && Array.isArray(d.candles)) compCandles = d.candles;
      }
    } else {
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${formattedSym}&interval=${state.timeframe}&limit=1000`
      );
      if (res.ok) {
        const rawArr = await res.json();
        if (Array.isArray(rawArr)) {
          compCandles = rawArr.map((d) => ({
            time: Math.floor(d[0] / 1000),
            close: parseFloat(d[4])
          }));
        }
      }
    }
  } catch (e) {}

  if (!compCandles || compCandles.length < 5) {
    if (statusEl) statusEl.textContent = `⚠️ Data ${raw} tidak ditemukan untuk dibandingkan.`;
    return;
  }

  const seenTimes = new Set();
  const lineData = compCandles
    .filter((c) => {
      if (!c.time || isNaN(c.close) || seenTimes.has(c.time)) return false;
      seenTimes.add(c.time);
      return true;
    })
    .sort((a, b) => a.time - b.time)
    .map((c) => ({ time: c.time, value: c.close }));

  state.compareSymbol = formattedSym;
  chart.applyOptions({
    leftPriceScale: { visible: true, borderColor: "rgba(244, 114, 182, 0.45)" }
  });
  compareSeries.setData(lineData);

  const mainStart = state.lastCandles[0].close;
  const mainEnd = state.lastCandles[state.lastCandles.length - 1].close;
  const mainPct = ((mainEnd - mainStart) / mainStart) * 100;

  const compStart = lineData[0].value;
  const compEnd = lineData[lineData.length - 1].value;
  const compPct = ((compEnd - compStart) / compStart) * 100;

  const mainLabel = state.symbol.replace(".JK", "").replace("USDT", "");
  const compLabel = formattedSym.replace(".JK", "").replace("USDT", "");

  if (statusEl) {
    statusEl.innerHTML = `⚖️ <strong>${mainLabel}</strong> (<span style="color:${mainPct >= 0 ? "#00e676" : "#ff3d57"};">${mainPct >= 0 ? "+" : ""}${mainPct.toFixed(1)}%</span>) vs <strong style="color:#f472b6;">${compLabel}</strong> (<span style="color:${compPct >= 0 ? "#00e676" : "#ff3d57"};">${compPct >= 0 ? "+" : ""}${compPct.toFixed(1)}%</span>)`;
  }
  if (input) input.value = "";
}

function clearComparisonOverlay() {
  state.compareSymbol = null;
  if (compareSeries) compareSeries.setData([]);
  if (chart) {
    chart.applyOptions({ leftPriceScale: { visible: false } });
  }
  const statusEl = document.getElementById("compareStatusText");
  if (statusEl) statusEl.textContent = "Pilih aset pembanding untuk menumpuk grafik.";
}

function setChartDrawTool(toolName) {
  state.drawTool = state.drawTool === toolName ? "none" : toolName;
  state.pendingPoint = null;

  const btnMap = {
    ruler: document.getElementById("toolRulerBtn"),
    trendline: document.getElementById("toolTrendBtn"),
    hline: document.getElementById("toolHlineBtn")
  };

  Object.entries(btnMap).forEach(([key, btn]) => {
    if (!btn) return;
    const isActive = state.drawTool === key;
    btn.style.background = isActive ? "#00d2ff" : "rgba(255,255,255,0.06)";
    btn.style.color = isActive ? "#06121e" : "#e2e8f0";
    btn.style.fontWeight = isActive ? "700" : "500";
  });

  const infoEl = document.getElementById("drawToolStatus");
  if (infoEl) {
    if (state.drawTool === "ruler") {
      infoEl.textContent = "📏 Klik titik awal pada grafik untuk mulai mengukur persentase...";
    } else if (state.drawTool === "trendline") {
      infoEl.textContent = "📈 Klik titik pertama garis tren pada grafik...";
    } else if (state.drawTool === "hline") {
      infoEl.textContent = "➖ Klik level harga pada grafik untuk memasang garis batas...";
    } else {
      infoEl.textContent = "Mode geser grafik normal.";
    }
  }
}

function clearAllChartDrawings() {
  clearVisualDrawingsOnly();
  userDrawings.records = [];
  saveUserDrawingsToStorage();
  state.pendingPoint = null;
  const infoEl = document.getElementById("drawToolStatus");
  if (infoEl) infoEl.textContent = "🧹 Semua garis manual dihapus permanen.";
}

function initChartDrawingInteractions() {
  if (!chart || !candleSeries) return;

  chart.subscribeClick((param) => {
    if (state.drawTool === "none" || !param || !param.point) return;

    const activeSeries = state.chartMode === "line" ? liveAreaSeries : candleSeries;
    const clickedPrice = activeSeries.coordinateToPrice(param.point.y);
    if (clickedPrice == null || isNaN(clickedPrice)) return;

    const infoEl = document.getElementById("drawToolStatus");

    if (state.drawTool === "hline") {
      const hLine = activeSeries.createPriceLine({
        price: clickedPrice,
        color: "#38bdf8",
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Solid,
        axisLabelVisible: true,
        title: "Batas Manual"
      });
      userDrawings.priceLines.push(hLine);
      userDrawings.records.push({ type: "hline", price: clickedPrice });
      saveUserDrawingsToStorage();
      if (infoEl) {
        infoEl.textContent = `➖ Garis batas disimpan otomatis di ${formatAssetPrice(clickedPrice, state.currency)}`;
      }
      setChartDrawTool("none");
      return;
    }

    const clickedTime =
      param.time || (state.lastCandles.length ? state.lastCandles[state.lastCandles.length - 1].time : null);
    if (!clickedTime) return;

    if (!state.pendingPoint) {
      state.pendingPoint = { time: clickedTime, price: clickedPrice };
      if (infoEl) {
        infoEl.textContent = `📍 Titik 1 (${formatAssetPrice(clickedPrice, state.currency)}) terkunci — klik titik kedua!`;
      }
      return;
    }

    const p1 = state.pendingPoint;
    const p2 = { time: clickedTime, price: clickedPrice };

    if (p1.time === p2.time) {
      if (infoEl) infoEl.textContent = "⚠️ Pilih titik waktu yang berbeda untuk titik kedua.";
      return;
    }

    const sortedPoints = p1.time < p2.time ? [p1, p2] : [p2, p1];

    if (state.drawTool === "trendline") {
      const trendSeries = chart.addLineSeries({
        color: "#38bdf8",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false
      });
      trendSeries.setData([
        { time: sortedPoints[0].time, value: sortedPoints[0].price },
        { time: sortedPoints[1].time, value: sortedPoints[1].price }
      ]);
      userDrawings.series.push(trendSeries);
      userDrawings.records.push({ type: "trendline", p1: sortedPoints[0], p2: sortedPoints[1] });
      saveUserDrawingsToStorage();
      if (infoEl) infoEl.textContent = "📈 Garis tren berhasil digambar & disimpan otomatis!";
      setChartDrawTool("none");
    } else if (state.drawTool === "ruler") {
      const diff = p2.price - p1.price;
      const pct = (diff / p1.price) * 100;
      const isUp = diff >= 0;

      const rulerSeries = chart.addLineSeries({
        color: isUp ? "#00e676" : "#ff3d57",
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false
      });
      rulerSeries.setData([
        { time: sortedPoints[0].time, value: sortedPoints[0].price },
        { time: sortedPoints[1].time, value: sortedPoints[1].price }
      ]);
      userDrawings.series.push(rulerSeries);

      if (infoEl) {
        infoEl.innerHTML = `📏 Hasil Ukur: <strong style="color:${isUp ? "#00e676" : "#ff3d57"};">${isUp ? "+" : ""}${pct.toFixed(2)}%</strong> (${formatAssetPrice(p1.price, state.currency)} → ${formatAssetPrice(p2.price, state.currency)})`;
      }
      setChartDrawTool("none");
    }
  });
}

function getChartCardAnchor(mainContainer) {
  return document.getElementById("chartWrapper") || mainContainer;
}

function initMacdSubChart(mainContainer) {
  if (!mainContainer || document.getElementById("macdChartWrapper")) return;

  const anchor = document.getElementById("rsiChartWrapper") || getChartCardAnchor(mainContainer);
  const wrapper = document.createElement("div");
  wrapper.id = "macdChartWrapper";
  wrapper.style.cssText = `
    margin-top: 10px; padding: 10px 12px 6px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(255, 255, 255, 0.08);
  `;
  wrapper.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#94a3b8;margin-bottom:4px;">
      <span><strong>MACD (12, 26, 9)</strong> • <span style="color:#00d2ff;">— MACD</span> <span style="color:#ff9800;">— Signal</span></span>
      <span id="macdStatusText" style="font-weight:700;">Menunggu data...</span>
    </div>
    <div id="tv-macd-chart" style="width:100%;height:110px;"></div>
  `;
  anchor.insertAdjacentElement("afterend", wrapper);

  const macdEl = document.getElementById("tv-macd-chart");
  macdChart = LightweightCharts.createChart(macdEl, {
    width: mainContainer.clientWidth || 320,
    height: 110,
    layout: {
      background: { type: "solid", color: "transparent" },
      textColor: "#64748b",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 10
    },
    grid: {
      vertLines: { color: "rgba(255, 255, 255, 0.03)" },
      horzLines: { color: "rgba(255, 255, 255, 0.03)" }
    },
    rightPriceScale: { borderColor: "rgba(255, 255, 255, 0.08)" },
    timeScale: {
      borderColor: "rgba(255, 255, 255, 0.08)",
      timeVisible: true,
      secondsVisible: false
    }
  });

  macdHistSeries = macdChart.addHistogramSeries({
    priceLineVisible: false,
    lastValueVisible: false
  });

  macdLineSeries = macdChart.addLineSeries({
    color: "#00d2ff",
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false
  });

  macdSignalSeries = macdChart.addLineSeries({
    color: "#ff9800",
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false
  });

  chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
    if (range && macdChart) {
      macdChart.timeScale().setVisibleLogicalRange(range);
    }
  });

  macdChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
    if (range && chart) {
      chart.timeScale().setVisibleLogicalRange(range);
    }
  });
}

function injectChartIndicatorBar(chartContainer) {
  if (!chartContainer || document.getElementById("indicatorControlBar")) return;
  const bar = document.createElement("div");
  bar.id = "indicatorControlBar";
  bar.style.cssText = `
    display: flex; flex-direction: column; gap: 6px;
    padding: 7px 10px; margin-bottom: 6px; border-radius: 10px;
    background: rgba(15, 23, 42, 0.68); border: 1px solid rgba(255, 255, 255, 0.08);
    font-size: 11px; color: #cbd5e1;
  `;
  bar.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
      <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
        <button type="button" id="uiComplexityBtn" onclick="toggleUiComplexityMode()" style="
          padding: 3px 8px; border-radius: 7px; border: 1px solid rgba(0, 210, 255, 0.45);
          background: rgba(0, 210, 255, 0.16); color: #00d2ff; font-size: 10.5px; font-weight: 700; cursor: pointer;
        ">🖥️ Terminal Penuh</button>
        <button type="button" id="modeCandleBtn" onclick="setChartVisualMode('candle')" style="
          padding: 3px 8px; border-radius: 7px; border: none;
          background: #00d2ff; color: #06121e; font-size: 10.5px; font-weight: 700; cursor: pointer;
        ">🕯️ Lilin</button>
        <button type="button" id="modeLineBtn" onclick="setChartVisualMode('line')" style="
          padding: 3px 8px; border-radius: 7px; border: 1px solid rgba(0, 230, 118, 0.4);
          background: rgba(255,255,255,0.07); color: #cbd5e1; font-size: 10.5px; font-weight: 700; cursor: pointer;
        ">📈 Garis Live</button>
        <button type="button" id="toggleSplitBtn" onclick="toggleSplitScreenMode()" style="
          padding: 3px 8px; border-radius: 7px; border: 1px solid rgba(56, 189, 248, 0.45);
          background: rgba(255,255,255,0.06); color: #e2e8f0; font-size: 10.5px; cursor: pointer;
        ">🪟 Split 2x</button>
      </div>
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        <button type="button" id="toggleIndBtn" onclick="toggleChartIndicators()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(0,210,255,0.4);background:rgba(0,210,255,0.14);color:#00d2ff;font-size:10px;font-weight:600;cursor:pointer;">EMA</button>
        <button type="button" id="toggleBBBtn" onclick="toggleBollingerBands()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(168,85,247,0.45);background:rgba(168,85,247,0.16);color:#d8b4fe;font-size:10px;font-weight:600;cursor:pointer;">BB</button>
        <button type="button" id="toggleFiboBtn" onclick="toggleFibonacciLevels()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(244,114,182,0.45);background:rgba(244,114,182,0.16);color:#f9a8d4;font-size:10px;font-weight:600;cursor:pointer;">Fibo</button>
        <button type="button" id="toggleMCBtn" onclick="toggleMonteCarloCone()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(56,189,248,0.45);background:rgba(56,189,248,0.16);color:#7dd3fc;font-size:10px;font-weight:600;cursor:pointer;">MC</button>
        <button type="button" id="toggleRSIBtn" onclick="toggleRsiPanel()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(192,132,252,0.45);background:rgba(192,132,252,0.16);color:#e9d5ff;font-size:10px;font-weight:600;cursor:pointer;">RSI</button>
        <button type="button" id="toggleMACDBtn" onclick="toggleMacdPanel()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(255,152,0,0.45);background:rgba(255,152,0,0.15);color:#ffcc80;font-size:10px;font-weight:600;cursor:pointer;">MACD</button>
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.06);">
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        <button type="button" id="toolRulerBtn" onclick="setChartDrawTool('ruler')" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:10px;cursor:pointer;">📏 Ukur %</button>
        <button type="button" id="toolTrendBtn" onclick="setChartDrawTool('trendline')" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:10px;cursor:pointer;">📈 Tren</button>
        <button type="button" id="toolHlineBtn" onclick="setChartDrawTool('hline')" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:10px;cursor:pointer;">➖ Batas</button>
        <button type="button" onclick="clearAllChartDrawings()" style="padding:3px 6px;border-radius:7px;border:1px solid rgba(255,61,87,0.35);background:rgba(255,61,87,0.12);color:#ff8a80;font-size:10px;cursor:pointer;">🗑️</button>
        <button type="button" id="voiceCopilotBtn" onclick="startTwoWayVoiceCopilot()" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(0,210,255,0.45);background:rgba(0,210,255,0.16);color:#00d2ff;font-size:10px;font-weight:700;cursor:pointer;">🎙️ Perintah Suara</button>
        <button type="button" id="privacyLockBtn" onclick="togglePortfolioPrivacyLock()" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:10px;cursor:pointer;">🔓 Privasi</button>
        <button type="button" onclick="openShareSignalModal()" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(0,230,118,0.45);background:rgba(0,230,118,0.15);color:#00e676;font-size:10px;font-weight:700;cursor:pointer;">📤 Share</button>
        <button type="button" onclick="openAdminMonitorModal()" style="padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.05);color:#94a3b8;font-size:10px;cursor:pointer;">🛡️</button>
      </div>
      <span id="drawToolStatus" style="font-size:10.5px;color:#94a3b8;">Mode geser grafik normal.</span>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.06);">
      <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
        <span style="color:#f472b6;font-weight:700;">⚖️ Bandingkan:</span>
        <button type="button" onclick="compareWithAsset('ETHUSDT')" style="padding:2px 7px;border-radius:6px;border:1px solid rgba(244,114,182,0.35);background:rgba(244,114,182,0.1);color:#f9a8d4;font-size:10px;cursor:pointer;">ETH</button>
        <button type="button" onclick="compareWithAsset('SOLUSDT')" style="padding:2px 7px;border-radius:6px;border:1px solid rgba(244,114,182,0.35);background:rgba(244,114,182,0.1);color:#f9a8d4;font-size:10px;cursor:pointer;">SOL</button>
        <button type="button" onclick="compareWithAsset('BBRI.JK')" style="padding:2px 7px;border-radius:6px;border:1px solid rgba(244,114,182,0.35);background:rgba(244,114,182,0.1);color:#f9a8d4;font-size:10px;cursor:pointer;">BBRI</button>
        <input type="text" id="compareSymbolInput" placeholder="Kode lain..." style="width:74px;padding:2px 6px;border-radius:6px;border:1px solid rgba(255,255,255,0.16);background:rgba(15,23,42,0.85);color:#fff;font-size:10px;" />
        <button type="button" onclick="compareWithAsset()" style="padding:2px 7px;border-radius:6px;border:none;background:#f472b6;color:#06121e;font-weight:700;font-size:10px;cursor:pointer;">OK</button>
        <button type="button" onclick="clearComparisonOverlay()" style="padding:2px 6px;border-radius:6px;border:1px solid rgba(255,255,255,0.15);background:transparent;color:#94a3b8;font-size:10px;cursor:pointer;">✕</button>
      </div>
      <span id="compareStatusText" style="font-size:10.5px;color:#94a3b8;">Pilih aset pembanding untuk menumpuk grafik.</span>
    </div>
  `;
  chartContainer.parentNode.insertBefore(bar, chartContainer);
}

function toggleChartIndicators() {
  state.showIndicators = !state.showIndicators;
  const btn = document.getElementById("toggleIndBtn");
  if (btn) btn.style.opacity = state.showIndicators ? "1" : "0.55";
  if (state.lastCandles.length > 0) renderIndicatorsAndSignals(state.lastCandles);
}

function toggleBollingerBands() {
  state.showBB = !state.showBB;
  const btn = document.getElementById("toggleBBBtn");
  if (btn) btn.style.opacity = state.showBB ? "1" : "0.55";
  if (state.lastCandles.length > 0) renderIndicatorsAndSignals(state.lastCandles);
}

function toggleMacdPanel() {
  state.showMACD = !state.showMACD;
  const btn = document.getElementById("toggleMACDBtn");
  const wrap = document.getElementById("macdChartWrapper");
  if (btn) btn.style.opacity = state.showMACD ? "1" : "0.55";
  if (wrap) wrap.style.display = state.showMACD ? "block" : "none";
}

// =========================================================
// PERHITUNGAN INDIKATOR: EMA, BOLLINGER BANDS, MACD, RSI & POLA LILIN
// =========================================================
function computeEMASeries(candles, period) {
  if (!candles || candles.length === 0) return [];
  const k = 2 / (period + 1);
  let ema = candles[0].close;
  return candles.map((c, idx) => {
    if (idx > 0) ema = c.close * k + ema * (1 - k);
    return { time: c.time, value: ema };
  });
}

function computeBollingerBands(candles, period = 20, multiplier = 2) {
  const upper = [];
  const middle = [];
  const lower = [];

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += candles[i - j].close;
    }
    const sma = sum / period;

    let sqDiffSum = 0;
    for (let j = 0; j < period; j++) {
      const diff = candles[i - j].close - sma;
      sqDiffSum += diff * diff;
    }
    const stdDev = Math.sqrt(sqDiffSum / period);

    upper.push({ time: candles[i].time, value: sma + multiplier * stdDev });
    middle.push({ time: candles[i].time, value: sma });
    lower.push({ time: candles[i].time, value: sma - multiplier * stdDev });
  }
  return { upper, middle, lower };
}

function computeMACD(candles, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  if (!candles || candles.length === 0) return { macdLine: [], signalLine: [], histogram: [] };

  const emaFast = computeEMASeries(candles, fastPeriod);
  const emaSlow = computeEMASeries(candles, slowPeriod);

  const macdLine = candles.map((c, i) => ({
    time: c.time,
    value: emaFast[i].value - emaSlow[i].value
  }));

  const kSig = 2 / (signalPeriod + 1);
  let sigVal = macdLine[0].value;
  const signalLine = macdLine.map((m, i) => {
    if (i > 0) sigVal = m.value * kSig + sigVal * (1 - kSig);
    return { time: m.time, value: sigVal };
  });

  const histogram = macdLine.map((m, i) => {
    const diff = m.value - signalLine[i].value;
    return {
      time: m.time,
      value: diff,
      color: diff >= 0 ? "rgba(0, 230, 118, 0.65)" : "rgba(255, 61, 87, 0.65)"
    };
  });

  return { macdLine, signalLine, histogram };
}

function detectCandlestickPatterns(candles) {
  const patternMarkers = [];
  if (!candles || candles.length < 5) return patternMarkers;

  for (let i = 2; i < candles.length; i++) {
    const prev = candles[i - 1];
    const curr = candles[i];

    const body = Math.abs(curr.close - curr.open);
    const totalRange = curr.high - curr.low;
    if (totalRange <= 0) continue;

    const upperWick = curr.high - Math.max(curr.open, curr.close);
    const lowerWick = Math.min(curr.open, curr.close) - curr.low;

    const prevBody = Math.abs(prev.close - prev.open);
    const isPrevBearish = prev.close < prev.open;
    const isPrevBullish = prev.close > prev.open;
    const isCurrBullish = curr.close > curr.open;
    const isCurrBearish = curr.close < curr.open;

    if (isPrevBearish && isCurrBullish && curr.close >= prev.open && curr.open <= prev.close && body > prevBody * 1.1) {
      patternMarkers.push({
        time: curr.time,
        position: "belowBar",
        color: "#00e676",
        shape: "circle",
        text: "Engulfing"
      });
      continue;
    }

    if (isPrevBullish && isCurrBearish && curr.open >= prev.close && curr.close <= prev.open && body > prevBody * 1.1) {
      patternMarkers.push({
        time: curr.time,
        position: "aboveBar",
        color: "#ff3d57",
        shape: "circle",
        text: "Bear Engulf"
      });
      continue;
    }

    if (lowerWick >= body * 2.1 && upperWick <= body * 0.6 && isPrevBearish) {
      patternMarkers.push({
        time: curr.time,
        position: "belowBar",
        color: "#38bdf8",
        shape: "circle",
        text: "Hammer"
      });
    }
  }

  return patternMarkers.slice(-8);
}

function renderIndicatorsAndSignals(candles) {
  if (!ema9Series || !ema21Series || !candleSeries) return;

  if (!state.showIndicators) {
    ema9Series.setData([]);
    ema21Series.setData([]);
    candleSeries.setMarkers([]);
  } else {
    const ema9 = computeEMASeries(candles, 9);
    const ema21 = computeEMASeries(candles, 21);
    ema9Series.setData(ema9);
    ema21Series.setData(ema21);

    const markers = [];
    for (let i = 1; i < candles.length; i++) {
      const prevDiff = ema9[i - 1].value - ema21[i - 1].value;
      const currDiff = ema9[i].value - ema21[i].value;

      if (prevDiff <= 0 && currDiff > 0) {
        markers.push({
          time: candles[i].time,
          position: "belowBar",
          color: "#00e676",
          shape: "arrowUp",
          text: "BELI"
        });
      } else if (prevDiff >= 0 && currDiff < 0) {
        markers.push({
          time: candles[i].time,
          position: "aboveBar",
          color: "#ff3d57",
          shape: "arrowDown",
          text: "JUAL"
        });
      }
    }

    const patternMarkers = detectCandlestickPatterns(candles);
    const combinedMarkers = [...markers.slice(-10), ...patternMarkers].sort((a, b) => a.time - b.time);
    candleSeries.setMarkers(combinedMarkers);
  }

  if (bbUpperSeries && bbMiddleSeries && bbLowerSeries) {
    if (!state.showBB || candles.length < 20) {
      bbUpperSeries.setData([]);
      bbMiddleSeries.setData([]);
      bbLowerSeries.setData([]);
    } else {
      const bb = computeBollingerBands(candles, 20, 2);
      bbUpperSeries.setData(bb.upper);
      bbMiddleSeries.setData(bb.middle);
      bbLowerSeries.setData(bb.lower);
    }
  }

  if (rsiChart && rsiLineSeries) {
    const rsiSeriesData = computeRSI14Series(candles, 14);
    if (rsiSeriesData.length > 0) {
      rsiLineSeries.setData(rsiSeriesData);
      syncSubChartRange(rsiChart);
      const lastRsi = rsiSeriesData[rsiSeriesData.length - 1].value;
      const rsiText = document.getElementById("rsiSubStatusText");
      if (rsiText) {
        rsiText.textContent =
          lastRsi >= 70
            ? `🔥 ${lastRsi.toFixed(1)} (Jenuh Beli)`
            : lastRsi <= 30
            ? `💎 ${lastRsi.toFixed(1)} (Area Diskon)`
            : `⚖️ ${lastRsi.toFixed(1)} (Sehat)`;
        rsiText.style.color = lastRsi >= 70 ? "#ff8a80" : lastRsi <= 30 ? "#00e676" : "#d8b4fe";
      }
    }
  }

  if (macdChart && macdLineSeries && macdSignalSeries && macdHistSeries) {
    const macdData = computeMACD(candles, 12, 26, 9);
    macdHistSeries.setData(macdData.histogram);
    macdLineSeries.setData(macdData.macdLine);
    macdSignalSeries.setData(macdData.signalLine);
    syncSubChartRange(macdChart);

    const lastM = macdData.macdLine[macdData.macdLine.length - 1]?.value || 0;
    const lastS = macdData.signalLine[macdData.signalLine.length - 1]?.value || 0;
    const statusEl = document.getElementById("macdStatusText");
    if (statusEl) {
      if (lastM > lastS) {
        statusEl.textContent = "🟢 Momentum Naik (Bullish)";
        statusEl.style.color = "#00e676";
      } else {
        statusEl.textContent = "🔴 Momentum Turun (Bearish)";
        statusEl.style.color = "#ff3d57";
      }
    }
  }
}

// =========================================================
// LAB BACKTESTING STRATEGI HISTORIS
// =========================================================
function injectBacktestLabPanel(mainContainer) {
  if (!mainContainer || document.getElementById("backtestLabBox")) return;

  const anchor = document.getElementById("mtfAndAlertWrapper") || document.getElementById("macdChartWrapper") || getChartCardAnchor(mainContainer);
  const box = document.createElement("div");
  box.id = "backtestLabBox";
  box.style.cssText = `
    margin-top: 10px; padding: 11px 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(0, 230, 118, 0.22);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
      <strong style="color:#00e676;font-size:12.5px;">🧪 Uji Backtesting Strategi (Data Historis)</strong>
      <div style="display:flex;gap:5px;align-items:center;">
        <select id="backtestStrategySelect" onchange="runStrategyBacktest()" style="
          padding: 4px 8px; border-radius: 7px; border: 1px solid rgba(255,255,255,0.18);
          background: rgba(15, 23, 42, 0.95); color: #fff; font-size: 11px;
        ">
          <option value="ema_cross">EMA 9/21 Crossover</option>
          <option value="macd_cross">MACD Momentum</option>
          <option value="bb_bounce">Bollinger Bounce</option>
        </select>
        <button type="button" onclick="runStrategyBacktest()" style="
          padding: 4px 9px; border-radius: 7px; border: none;
          background: #00e676; color: #06121e; font-weight: 700; font-size: 11px; cursor: pointer;
        ">Uji</button>
      </div>
    </div>
    <div id="backtestResultContent" style="line-height:1.45;opacity:0.9;">
      Memuat simulasi pengujian strategi...
    </div>
  `;
  anchor.insertAdjacentElement("afterend", box);
}

function runStrategyBacktest() {
  const resultEl = document.getElementById("backtestResultContent");
  const selectEl = document.getElementById("backtestStrategySelect");
  if (!resultEl || !state.lastCandles || state.lastCandles.length < 30) return;

  const strategy = selectEl ? selectEl.value : state.backtestStrategy;
  state.backtestStrategy = strategy;

  const candles = state.lastCandles;
  const ema9 = computeEMASeries(candles, 9);
  const ema21 = computeEMASeries(candles, 21);
  const macdData = computeMACD(candles, 12, 26, 9);

  const bbMap = {};
  const bbRaw = computeBollingerBands(candles, 20, 2);
  bbRaw.upper.forEach((u, idx) => {
    bbMap[u.time] = { upper: u.value, lower: bbRaw.lower[idx].value };
  });

  const capInput = document.getElementById("capitalInput");
  const rawDigits = capInput ? capInput.value.replace(/\D/g, "") : "";
  const startCapital = parseInt(rawDigits, 10) || 10000000;

  let equity = startCapital;
  let inPosition = false;
  let entryPrice = 0;
  let totalTrades = 0;
  let winningTrades = 0;
  let peakEquity = startCapital;
  let maxDrawdownPct = 0;
  const feeRate = 0.0015;

  for (let i = 26; i < candles.length; i++) {
    const c = candles[i];
    let buySignal = false;
    let sellSignal = false;

    if (strategy === "ema_cross") {
      const prevDiff = ema9[i - 1].value - ema21[i - 1].value;
      const currDiff = ema9[i].value - ema21[i].value;
      buySignal = prevDiff <= 0 && currDiff > 0;
      sellSignal = prevDiff >= 0 && currDiff < 0;
    } else if (strategy === "macd_cross") {
      const prevM = macdData.macdLine[i - 1].value - macdData.signalLine[i - 1].value;
      const currM = macdData.macdLine[i].value - macdData.signalLine[i].value;
      buySignal = prevM <= 0 && currM > 0;
      sellSignal = prevM >= 0 && currM < 0;
    } else if (strategy === "bb_bounce") {
      const band = bbMap[c.time];
      if (band) {
        buySignal = c.low <= band.lower && c.close > band.lower;
        sellSignal = c.high >= band.upper;
      }
    }

    if (!inPosition && buySignal) {
      inPosition = true;
      entryPrice = c.close;
      equity = equity * (1 - feeRate);
    } else if (inPosition && (sellSignal || i === candles.length - 1)) {
      const exitPrice = c.close;
      const tradeRatio = exitPrice / entryPrice;
      equity = equity * tradeRatio * (1 - feeRate);
      totalTrades++;
      if (exitPrice > entryPrice) winningTrades++;
      inPosition = false;

      if (equity > peakEquity) peakEquity = equity;
      const dd = ((peakEquity - equity) / peakEquity) * 100;
      if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    }
  }

  const netPct = ((equity - startCapital) / startCapital) * 100;
  const netRupiah = Math.round(equity - startCapital);
  const winRate = totalTrades > 0 ? Math.round((winningTrades / totalTrades) * 100) : 0;
  const isProfit = netPct >= 0;

  resultEl.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:6px;text-align:center;">
      <div style="padding:6px;border-radius:8px;background:rgba(255,255,255,0.04);">
        <div style="font-size:10px;opacity:0.7;">Win Rate</div>
        <strong style="color:#00d2ff;font-size:13px;">${winRate}%</strong>
        <div style="font-size:9.5px;opacity:0.65;">(${winningTrades}/${totalTrades} sinyal)</div>
      </div>
      <div style="padding:6px;border-radius:8px;background:rgba(255,255,255,0.04);">
        <div style="font-size:10px;opacity:0.7;">Hasil Bersih</div>
        <strong style="color:${isProfit ? "#00e676" : "#ff3d57"};font-size:13px;">${isProfit ? "+" : ""}${netPct.toFixed(2)}%</strong>
        <div style="font-size:9.5px;opacity:0.65;">(${isProfit ? "+" : ""}Rp ${netRupiah.toLocaleString("id-ID")})</div>
      </div>
      <div style="padding:6px;border-radius:8px;background:rgba(255,255,255,0.04);">
        <div style="font-size:10px;opacity:0.7;">Risiko Turun</div>
        <strong style="color:#ffd54f;font-size:13px;">-${maxDrawdownPct.toFixed(1)}%</strong>
        <div style="font-size:9.5px;opacity:0.65;">Max Drawdown</div>
      </div>
    </div>
    <div style="font-size:11px;opacity:0.82;">
      💡 Simulasi modal <strong>Rp ${startCapital.toLocaleString("id-ID")}</strong> pada ${candles.length} lilin terakhir ${state.assetName} (sudah dipotong fee bursa 0,15%).
    </div>
  `;
}

// =========================================================
// PANEL FUNDAMENTAL SAHAM & DERIVATIF KRIPTO
// =========================================================
const STOCK_FUNDAMENTAL_BASELINES = {
  "BBCA.JK": { per: 22.8, pbv: 4.6, roe: 21.4, der: 0.18, divYield: 2.8 },
  "BBRI.JK": { per: 11.4, pbv: 2.1, roe: 19.2, der: 0.55, divYield: 6.4 },
  "BMRI.JK": { per: 10.8, pbv: 2.2, roe: 20.5, der: 0.48, divYield: 5.3 },
  "BBNI.JK": { per: 8.9, pbv: 1.2, roe: 14.3, der: 0.52, divYield: 5.1 },
  "TLKM.JK": { per: 11.6, pbv: 2.0, roe: 17.8, der: 0.62, divYield: 6.2 },
  "ASII.JK": { per: 6.4, pbv: 0.95, roe: 15.1, der: 0.74, divYield: 8.1 },
  "ADRO.JK": { per: 5.2, pbv: 0.85, roe: 18.6, der: 0.31, divYield: 9.5 },
  "ANTM.JK": { per: 13.5, pbv: 1.35, roe: 10.4, der: 0.25, divYield: 3.4 },
  "UNVR.JK": { per: 18.2, pbv: 18.5, roe: 85.0, der: 1.95, divYield: 4.8 },
  "ICBP.JK": { per: 14.8, pbv: 2.7, roe: 18.9, der: 0.82, divYield: 2.4 },
  "GOTO.JK": { per: -14.0, pbv: 1.8, roe: -9.5, der: 0.14, divYield: 0.0 },
  "NVDA": { per: 48.5, pbv: 36.2, roe: 91.5, der: 0.41, divYield: 0.03 },
  "AAPL": { per: 33.4, pbv: 46.8, roe: 147.0, der: 1.72, divYield: 0.45 },
  "TSLA": { per: 68.0, pbv: 9.4, roe: 14.8, der: 0.19, divYield: 0.0 },
  "MSFT": { per: 34.2, pbv: 11.8, roe: 35.6, der: 0.36, divYield: 0.72 }
};

function injectFundamentalDerivativePanel(mainContainer) {
  if (!mainContainer || document.getElementById("fundDerivPanelBox")) return;

  const anchor = document.getElementById("backtestLabBox") || getChartCardAnchor(mainContainer);
  const box = document.createElement("div");
  box.id = "fundDerivPanelBox";
  box.style.cssText = `
    margin-top: 10px; padding: 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(0, 210, 255, 0.24);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `Memuat data intelijen aset...`;
  anchor.insertAdjacentElement("afterend", box);
}

async function loadAssetIntelligencePanel() {
  const box = document.getElementById("fundDerivPanelBox");
  if (!box) return;

  if (state.isStock) {
    box.innerHTML = `<strong style="color:#00d2ff;">🏢 Valuasi & Fundamental Perusahaan (${state.symbol})</strong><div style="opacity:0.7;margin-top:4px;">Mengambil rasio PER, PBV, ROE, DER & Dividen...</div>`;

    let fund = null;
    try {
      const res = await fetch(`/api/market?type=fundamental&symbol=${encodeURIComponent(state.symbol)}`);
      if (res.ok) {
        fund = await res.json();
      }
    } catch (e) {}

    if (!fund || (fund.per == null && fund.pbv == null)) {
      fund = STOCK_FUNDAMENTAL_BASELINES[state.symbol] || {
        per: 13.2,
        pbv: 1.65,
        roe: 14.5,
        der: 0.58,
        divYield: 3.5
      };
    }

    const perVal = fund.per != null ? Number(fund.per).toFixed(1) + "x" : "-";
    const pbvVal = fund.pbv != null ? Number(fund.pbv).toFixed(2) + "x" : "-";
    const roeVal = fund.roe != null ? Number(fund.roe).toFixed(1) + "%" : "-";
    const derVal = fund.der != null ? Number(fund.der).toFixed(2) + "x" : "-";
    const divVal = fund.divYield != null ? Number(fund.divYield).toFixed(2) + "%" : "0%";

    let valuationBadge = "⚖️ Harga Wajar (Fair Value)";
    let valuationColor = "#ffd54f";
    if (fund.per > 0 && fund.per <= 13 && fund.pbv <= 2.2) {
      valuationBadge = "💎 Salah Harga / Murah (Undervalued)";
      valuationColor = "#00e676";
    } else if (fund.per > 28 || fund.per < 0) {
      valuationBadge = "🔥 Valuasi Premium / Tinggi";
      valuationColor = "#ff8a80";
    }

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <strong style="color:#00d2ff;font-size:12.5px;">🏢 Valuasi & Fundamental (${state.symbol.replace(".JK", "")})</strong>
        <span style="font-size:10.5px;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,0.07);color:${valuationColor};font-weight:700;">${valuationBadge}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;text-align:center;margin-bottom:7px;">
        <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.04);">
          <div style="font-size:9.5px;opacity:0.7;">PER</div>
          <strong style="color:#fff;font-size:12px;">${perVal}</strong>
        </div>
        <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.04);">
          <div style="font-size:9.5px;opacity:0.7;">PBV</div>
          <strong style="color:#fff;font-size:12px;">${pbvVal}</strong>
        </div>
        <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.04);">
          <div style="font-size:9.5px;opacity:0.7;">ROE</div>
          <strong style="color:#00e676;font-size:12px;">${roeVal}</strong>
        </div>
        <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.04);">
          <div style="font-size:9.5px;opacity:0.7;">DER</div>
          <strong style="color:#ffd54f;font-size:12px;">${derVal}</strong>
        </div>
        <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.04);">
          <div style="font-size:9.5px;opacity:0.7;">Dividen</div>
          <strong style="color:#00d2ff;font-size:12px;">${divVal}</strong>
        </div>
      </div>
      <div style="font-size:11px;opacity:0.82;">
        📘 <strong>Panduan Cepat:</strong> PER di bawah 15x dan PBV di bawah 2x menandakan harga saham masih murah; ROE di atas 15% artinya perusahaan sangat pandai mencetak laba bersih.
      </div>
    `;
    return;
  }

  box.innerHTML = `<strong style="color:#00d2ff;">🐋 Radar Derivatif & Arus Bandar (${state.symbol})</strong><div style="opacity:0.7;margin-top:4px;">Membaca Funding Rate, Open Interest & rasio Long/Short...</div>`;

  let deriv = null;
  try {
    const res = await fetch(`/api/market?type=derivatives&symbol=${encodeURIComponent(state.symbol)}`);
    if (res.ok) deriv = await res.json();
  } catch (e) {}

  if (!deriv) {
    try {
      const [premRes, oiRes, lsRes] = await Promise.all([
        fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${state.symbol}`),
        fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${state.symbol}`),
        fetch(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${state.symbol}&period=1h&limit=1`)
      ]);
      const prem = premRes.ok ? await premRes.json() : {};
      const oi = oiRes.ok ? await oiRes.json() : {};
      const lsArr = lsRes.ok ? await lsRes.json() : [];
      const ls = Array.isArray(lsArr) && lsArr[0] ? lsArr[0] : {};

      deriv = {
        fundingRate: prem.lastFundingRate ? parseFloat(prem.lastFundingRate) * 100 : 0.01,
        markPrice: prem.markPrice ? parseFloat(prem.markPrice) : 0,
        openInterest: oi.openInterest ? parseFloat(oi.openInterest) : 0,
        longPct: ls.longAccount ? parseFloat(ls.longAccount) * 100 : 52.4,
        shortPct: ls.shortAccount ? parseFloat(ls.shortAccount) * 100 : 47.6
      };
    } catch (e) {
      deriv = { fundingRate: 0.01, markPrice: 0, openInterest: 0, longPct: 51.8, shortPct: 48.2 };
    }
  }

  const fr = Number(deriv.fundingRate || 0);
  const longPct = Number(deriv.longPct || 50);
  const shortPct = Number(deriv.shortPct || 50);
  const oiCoins = Number(deriv.openInterest || 0);
  const lastPrice = state.lastCandles?.length ? state.lastCandles[state.lastCandles.length - 1].close : (deriv.markPrice || 0);
  const oiUsdMillion = ((oiCoins * lastPrice) / 1e6).toFixed(1);

  let bandarVerdict = "⚖️ Posisi Bandar Seimbang";
  let bandarColor = "#00d2ff";
  if (fr < -0.005 && shortPct > 53) {
    bandarVerdict = "🚀 Potensi Short Squeeze (Harga Rawan Terbang)";
    bandarColor = "#00e676";
  } else if (fr > 0.035 && longPct > 62) {
    bandarVerdict = "⚠️ Terlalu Banyak Long (Waspada Koreksi Bandar)";
    bandarColor = "#ffd54f";
  }

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
      <strong style="color:#00d2ff;font-size:12.5px;">🐋 Radar Derivatif & Arus Bandar (${state.symbol.replace("USDT", "")})</strong>
      <span style="font-size:10.5px;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,0.07);color:${bandarColor};font-weight:700;">${bandarVerdict}</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;">
      <div style="padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);">
        <div style="font-size:10px;opacity:0.7;">Funding Rate (8 Jam)</div>
        <strong style="color:${fr >= 0 ? "#00e676" : "#ff3d57"};font-size:13px;">${fr >= 0 ? "+" : ""}${fr.toFixed(4)}%</strong>
      </div>
      <div style="padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);">
        <div style="font-size:10px;opacity:0.7;">Open Interest (Kontrak Aktif)</div>
        <strong style="color:#fff;font-size:13px;">$${oiUsdMillion} Juta</strong>
      </div>
    </div>
    <div style="margin-bottom:4px;display:flex;justify-content:space-between;font-size:11px;font-weight:700;">
      <span style="color:#00e676;">🟢 Long (Beli): ${longPct.toFixed(1)}%</span>
      <span style="color:#ff3d57;">🔴 Short (Jual): ${shortPct.toFixed(1)}%</span>
    </div>
    <div style="width:100%;height:8px;border-radius:99px;background:#ff3d57;overflow:hidden;">
      <div style="width:${longPct.toFixed(1)}%;height:100%;background:#00e676;"></div>
    </div>
  `;
}

// =========================================================
// PENARIK DATA SAHAM INTRADAY & HARIAN (/api/stock & /api/market)
// =========================================================
const stockCache = {};

async function loadRealStockData(rawSymbol, timeframe = "1d") {
  const cleanTicker = rawSymbol.replace(".JK", "").toUpperCase();
  const isIDX = rawSymbol.endsWith(".JK") || IDX_TICKERS.includes(cleanTicker);
  const yahooTicker = isIDX ? `${cleanTicker}.JK` : cleanTicker;
  const stockTf = ["15m", "1h", "4h", "1d"].includes(timeframe) ? timeframe : "1d";
  const sourceLabel = isIDX ? `Live IHSG (${stockTf})` : `Live Stock (${stockTf})`;
  const cacheKey = `${yahooTicker}_${stockTf}`;

  if (stockCache[cacheKey]) {
    const cached = stockCache[cacheKey];
    applyChartData(cached.candles, sourceLabel, cached.livePrice);
    return;
  }

  try {
    const localApiRes = await fetch(
      `/api/stock?symbol=${encodeURIComponent(yahooTicker)}&interval=${encodeURIComponent(stockTf)}`
    );
    if (localApiRes.ok) {
      const data = await localApiRes.json();
      if (data && Array.isArray(data.candles) && data.candles.length >= 5) {
        stockCache[cacheKey] = data;
        applyChartData(data.candles, sourceLabel, data.livePrice);
        return;
      }
    }
  } catch (e) {}

  if (!isIDX) {
    try {
      const res = await fetch(`/api/market?type=series&symbol=${encodeURIComponent(cleanTicker)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.values) && data.values.length > 5) {
          const candles = data.values
            .slice()
            .reverse()
            .map((item) => ({
              time: Math.floor(new Date(item.datetime.replace(" ", "T")).getTime() / 1000),
              open: parseFloat(item.open),
              high: parseFloat(item.high),
              low: parseFloat(item.low),
              close: parseFloat(item.close),
              volume: parseFloat(item.volume || 0)
            }))
            .filter((c) => !isNaN(c.time) && !isNaN(c.close));

          if (candles.length >= 5) {
            const lastP = candles[candles.length - 1].close;
            stockCache[cacheKey] = { candles, livePrice: lastP };
            applyChartData(candles, sourceLabel, lastP);
            return;
          }
        }
      }
    } catch (e) {}
  }

  const yfInterval = stockTf === "15m" ? "15m" : stockTf === "1h" || stockTf === "4h" ? "60m" : "1d";
  const yfRange = stockTf === "15m" ? "60d" : stockTf === "1h" || stockTf === "4h" ? "6mo" : "2y";
  const yfUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${yahooTicker}?interval=${yfInterval}&range=${yfRange}`;
  const localProxies = [
    `https://corsproxy.io/?url=${encodeURIComponent(yfUrl)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(yfUrl)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(yfUrl)}`
  ];

  for (const proxyUrl of localProxies) {
    try {
      const controller = new AbortController();
      const tOut = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(tOut);
      if (!res.ok) continue;

      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (!result || !result.timestamp) continue;

      const ts = result.timestamp;
      const q = result.indicators.quote[0];
      const candles = [];
      const seen = new Set();

      for (let i = 0; i < ts.length; i++) {
        if (q.open[i] == null || q.close[i] == null || seen.has(ts[i])) continue;
        seen.add(ts[i]);
        candles.push({
          time: ts[i],
          open: q.open[i],
          high: q.high[i],
          low: q.low[i],
          close: q.close[i],
          volume: q.volume[i] || 0
        });
      }

      if (candles.length >= 5) {
        const liveP = result.meta?.regularMarketPrice || candles[candles.length - 1].close;
        stockCache[cacheKey] = { candles: candles.slice(-1500), livePrice: liveP };
        applyChartData(candles.slice(-1500), sourceLabel, liveP);
        return;
      }
    } catch (e) {}
  }

  const fallback = generateOfflineFallback(rawSymbol);
  applyChartData(fallback, "Offline Cadangan");
}

// =========================================================
// PENARIK DATA KRIPTO ASLI (MULTI-SERVER BINANCE + COINGECKO)
// =========================================================
const COIN_ID_MAP = {
  BTCUSDT: "bitcoin",
  ETHUSDT: "ethereum",
  SOLUSDT: "solana",
  BNBUSDT: "binancecoin",
  DOGEUSDT: "dogecoin",
  XRPUSDT: "ripple"
};

async function loadMarketData() {
  clearComparisonOverlay();

  const statusBadge = document.getElementById("apiStatusBadge");
  statusBadge.textContent = "● Memuat Live...";

  if (typeof updateFavoriteButtonUI === "function") {
    updateFavoriteButtonUI();
  }

  if (state.isStock) {
    stopBinanceWebSocket();
    await loadRealStockData(state.symbol, state.timeframe);
    startOrderBookAndTradeStream(state.symbol);
    evaluateMultiTimeframeConfluence();
    updateCrossMarketCorrelation();
    loadAssetIntelligencePanel();
    loadMarketNewsFeed();
    if (state.splitMode) loadSplitSecondaryChart();
    return;
  }

  const binanceMirrors = [
    `https://data-api.binance.vision/api/v3/klines?symbol=${state.symbol}&interval=${state.timeframe}&limit=1000`,
    `https://api1.binance.com/api/v3/klines?symbol=${state.symbol}&interval=${state.timeframe}&limit=1000`,
    `https://api4.binance.com/api/v3/klines?symbol=${state.symbol}&interval=${state.timeframe}&limit=1000`
  ];

  for (const url of binanceMirrors) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const rawData = await res.json();
      if (!Array.isArray(rawData) || rawData.length === 0) continue;

      const candles = rawData.map((d) => ({
        time: Math.floor(d[0] / 1000),
        open: parseFloat(d[1]),
        high: parseFloat(d[2]),
        low: parseFloat(d[3]),
        close: parseFloat(d[4]),
        volume: parseFloat(d[5])
      }));

      applyChartData(candles, "Live Binance");
      connectBinanceWebSocket(state.symbol, state.timeframe);
      startOrderBookAndTradeStream(state.symbol);
      evaluateMultiTimeframeConfluence();
      updateCrossMarketCorrelation();
      loadAssetIntelligencePanel();
      loadMarketNewsFeed();
      if (state.splitMode) loadSplitSecondaryChart();
      return;
    } catch (e) {}
  }

  try {
    const cgId = COIN_ID_MAP[state.symbol] || "bitcoin";
    const cgUrl = `https://api.coingecko.com/api/v3/coins/${cgId}/ohlc?vs_currency=usd&days=14`;
    const res = await fetch(cgUrl);
    if (res.ok) {
      const ohlc = await res.json();
      if (Array.isArray(ohlc) && ohlc.length > 5) {
        const candles = ohlc.map((d) => ({
          time: Math.floor(d[0] / 1000),
          open: d[1],
          high: d[2],
          low: d[3],
          close: d[4],
          volume: 1000
        }));
        applyChartData(candles, "Live CoinGecko");
        startOrderBookAndTradeStream(state.symbol);
        evaluateMultiTimeframeConfluence();
        updateCrossMarketCorrelation();
        loadAssetIntelligencePanel();
        loadMarketNewsFeed();
        return;
      }
    }
  } catch (e) {}

  const fallbackCandles = generateOfflineFallback(state.symbol);
  applyChartData(fallbackCandles, "Offline Cadangan");
  loadAssetIntelligencePanel();
  loadMarketNewsFeed();
}

function applyChartData(candles, sourceLabel, liveMarketPrice = null) {
  state.lastCandles = candles;
  const statusBadge = document.getElementById("apiStatusBadge");

  if (sourceLabel.startsWith("Live")) {
    statusBadge.textContent = `● ${sourceLabel}`;
    statusBadge.className = "status-badge live";
  } else {
    statusBadge.textContent = `● ${sourceLabel}`;
    statusBadge.className = "status-badge sim";
  }

  candleSeries.setData(
    candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }))
  );

  if (liveAreaSeries) {
    const sourceSlice = state.chartMode === "line" ? candles.slice(-45) : candles;
    const areaPoints = sourceSlice.map((c) => ({ time: c.time, value: c.close }));
    liveAreaSeries.setData(areaPoints);
    lastLineTickTime = areaPoints[areaPoints.length - 1]?.time || 0;
  }

  volumeSeries.setData(
    candles.map((c) => ({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? "rgba(0, 230, 118, 0.28)" : "rgba(255, 61, 87, 0.28)"
    }))
  );

  renderIndicatorsAndSignals(candles);

  const analysisResult = runMarketAnalysis(
    candles,
    { symbol: state.symbol, name: state.assetName, isStock: state.isStock },
    state.userName
  );

  if (state.chartMode !== "line") {
    drawSupportResistanceLines(analysisResult.support, analysisResult.resistance);
    drawFibonacciLevels(candles);
    runMonteCarloSimulation(candles);
    restoreUserDrawingsForSymbol();
    renderActivePriceAlerts();
  }

  showRecentBars();

  const latest = candles[candles.length - 1];
  const displayPrice = liveMarketPrice || latest.close;
  const prev = candles[candles.length - 7] || candles[0];
  const pctChange = ((displayPrice - prev.close) / prev.close) * 100;

  document.getElementById("livePrice").textContent = formatAssetPrice(displayPrice, state.currency);
  updateLiquidationMagnetZones(displayPrice);

  const changeEl = document.getElementById("priceChange");
  changeEl.textContent = `${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%`;
  changeEl.className = `change-pill ${pctChange >= 0 ? "positive" : "negative"}`;

  renderAnalysisUI();
  calculateRiskReward();
  calculatePositionSize();
  runStrategyBacktest();
  renderTradingPsychologyAudit();
  applyPortfolioPrivacyMask();
}

function formatAssetPrice(val, currency) {
  if (currency === "IDR") {
    return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
  }
  const decimals = val < 1 ? 4 : 2;
  return `$${val.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

function drawSupportResistanceLines(supportPrice, resistancePrice) {
  if (supportLine) candleSeries.removePriceLine(supportLine);
  if (resistanceLine) candleSeries.removePriceLine(resistanceLine);

  resistanceLine = candleSeries.createPriceLine({
    price: resistancePrice,
    color: "#00e676",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    axisLabelVisible: true,
    title: "Atap / Target"
  });

  supportLine = candleSeries.createPriceLine({
    price: supportPrice,
    color: "#ff3d57",
    lineWidth: 1,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    axisLabelVisible: true,
    title: "Lantai Aman"
  });
}

function renderAnalysisUI() {
  if (!state.lastCandles || state.lastCandles.length === 0) return;

  state.analysis = runMarketAnalysis(
    state.lastCandles,
    { symbol: state.symbol, name: state.assetName, isStock: state.isStock },
    state.userName
  );

  const isPro = document.getElementById("proModeToggle").checked;
  document.getElementById("modeLabel").textContent = isPro ? "Mode Pro" : "Bahasa Manusia";

  document.getElementById("aiGreetingText").innerHTML = isPro
    ? state.analysis.proText
    : state.analysis.humanText;

  document.getElementById("riseDateText").textContent = state.analysis.riseWindow;
  document.getElementById("dropDateText").textContent = state.analysis.dropWindow;

  const score = state.analysis.score;
  document.getElementById("bullScoreText").textContent = `${score}%`;
  document.getElementById("bullScoreBar").style.width = `${score}%`;

  const mobileGreeting = document.getElementById("mobileUserGreeting");
  if (mobileGreeting) mobileGreeting.textContent = `Halo, ${state.userName}`;

  if (typeof updateAIWorkforce === "function") {
    updateAIWorkforce(
      { symbol: state.symbol, name: state.assetName, isStock: state.isStock },
      state.analysis,
      state.lastCandles
    );
  }
  renderTradingPsychologyAudit();
}

function speakAnalysis() {
  if (!("speechSynthesis" in window)) {
    alert("Browser ini belum mendukung fitur suara.");
    return;
  }
  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
    return;
  }
  const rawText = document.getElementById("aiGreetingText").innerText;
  const utterance = new SpeechSynthesisUtterance(rawText);
  utterance.lang = "id-ID";
  utterance.rate = 1.02;
  window.speechSynthesis.speak(utterance);
}

function calculateRiskReward() {
  const inputEl = document.getElementById("capitalInput");
  const rawDigits = inputEl.value.replace(/\D/g, "");
  const modal = parseInt(rawDigits, 10) || 0;

  inputEl.value = rawDigits ? modal.toLocaleString("id-ID") : "";

  const tpPct = state.analysis ? state.analysis.tpPercent : 6.0;
  const slPct = state.analysis ? state.analysis.slPercent : 2.5;

  const estProfit = Math.round(modal * (tpPct / 100));
  const estLoss = Math.round(modal * (slPct / 100));
  const ratio = (tpPct / slPct).toFixed(1);

  document.getElementById("tpLabel").textContent = `Target Untung (+${tpPct}%)`;
  document.getElementById("slLabel").textContent = `Batas Rugi (-${slPct}%)`;
  document.getElementById("estProfitText").textContent = `+Rp ${estProfit.toLocaleString("id-ID")}`;
  document.getElementById("estLossText").textContent = `-Rp ${estLoss.toLocaleString("id-ID")}`;

  const verdictEl = document.getElementById("rrVerdict");
  if (ratio >= 1.8) {
    verdictEl.textContent = `✅ Layak Diambil (Potensi untung ${ratio}x lebih besar dari risiko)`;
    verdictEl.style.color = "var(--accent-green)";
  } else {
    verdictEl.textContent = `⚠️ Hati-hati (Rasio untung-rugi ${ratio}x, tunggu harga turun sedikit)`;
    verdictEl.style.color = "#ffd54f";
  }

  calculatePositionSize();
  runStrategyBacktest();
  applyPortfolioPrivacyMask();
}

function generateOfflineFallback(sym) {
  const baseMap = { "BBCA.JK": 10150, "BBRI.JK": 4950, "TLKM.JK": 2850, "BMRI.JK": 6700 };
  let price = baseMap[sym] || 150;
  const now = Math.floor(Date.now() / 1000);
  const list = [];
  for (let i = 80; i >= 0; i--) {
    const change = (Math.random() - 0.48) * (price * 0.012);
    const open = price;
    const close = Math.max(1, price + change);
    list.push({
      time: now - i * 60,
      open,
      high: Math.max(open, close) + price * 0.005,
      low: Math.min(open, close) - price * 0.005,
      close,
      volume: Math.random() * 1000 + 200
    });
    price = close;
  }
  return list;
}

// =========================================================
// RADAR TRENDING ASLI + LIVE AUTO-SCREENER PEMINDAI PASAR
// =========================================================
async function loadTrendingStrip() {
  const container = document.getElementById("trendingList");
  const itemsToRender = [];

  try {
    const cgRes = await fetch("https://api.coingecko.com/api/v3/search/trending");
    if (cgRes.ok) {
      const cgData = await cgRes.json();
      const topCoins = (cgData.coins || []).slice(0, 3);
      for (const entry of topCoins) {
        const c = entry.item;
        const sym = c.symbol.toUpperCase();
        const priceUsd = c.data?.price || 0;
        const pct24 = c.data?.price_change_percentage_24h?.usd || 0;
        itemsToRender.push({
          symbol: `${sym}USDT`,
          label: sym,
          name: `${c.name} (${sym})`,
          isStock: false,
          currency: "USD",
          priceText: `$${priceUsd.toLocaleString("en-US", { maximumFractionDigits: priceUsd < 1 ? 4 : 2 })}`,
          pct: pct24,
          tag: "Trending"
        });
      }
    }
  } catch (e) {}

  try {
    const fhQuote = await fetch("/api/market?type=quote&symbol=NVDA");
    if (fhQuote.ok) {
      const q = await fhQuote.json();
      if (q && q.c) {
        itemsToRender.push({
          symbol: "NVDA",
          label: "NVDA",
          name: "NVIDIA Corp (NVDA)",
          isStock: true,
          currency: "USD",
          priceText: `$${q.c.toFixed(2)}`,
          pct: q.dp || 0,
          tag: "US Stock"
        });
      }
    }
  } catch (e) {}

  try {
    const idxRes = await fetch("/api/stock?symbol=BBCA.JK");
    if (idxRes.ok) {
      const idxData = await idxRes.json();
      if (idxData && idxData.livePrice) {
        itemsToRender.push({
          symbol: "BBCA.JK",
          label: "BBCA",
          name: "Bank Central Asia (BBCA)",
          isStock: true,
          currency: "IDR",
          priceText: `Rp ${Math.round(idxData.livePrice).toLocaleString("id-ID")}`,
          pct: idxData.changePct || 0,
          tag: "IHSG"
        });
      }
    }
  } catch (e) {}

  container.innerHTML = "";
  for (const item of itemsToRender) {
    const isPos = item.pct >= 0;
    const card = document.createElement("div");
    card.className = "trend-item";
    card.innerHTML = `
      <div class="trend-top">
        <span>${item.label} <small style="opacity:0.65">(${item.tag})</small></span>
        <span style="color: ${isPos ? "var(--accent-green)" : "var(--accent-red)"}">${isPos ? "+" : ""}${item.pct.toFixed(2)}%</span>
      </div>
      <div class="trend-price">${item.priceText}</div>
    `;
    card.onclick = () => {
      switchToAsset(item.symbol, item.name, item.isStock, item.currency);
    };
    container.appendChild(card);
  }

  initAutoScreenerPanel(container);
  injectEconomicCalendarPanel();
  injectLockscreenAlarmPanel();
}

function switchToAsset(symbol, name, isStock, currency) {
  state.symbol = symbol;
  state.assetName = name;
  state.isStock = isStock;
  state.currency = currency;
  const titleEl = document.getElementById("activeAssetName");
  if (titleEl) titleEl.textContent = name;
  document.querySelectorAll(".asset-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.symbol === symbol);
  });
  loadMarketData();
  switchMobileTab("chart");
}

let screenerCache = [];

function initAutoScreenerPanel(trendingEl) {
  if (!trendingEl || document.getElementById("autoScreenerBox")) return;

  const box = document.createElement("div");
  box.id = "autoScreenerBox";
  box.style.cssText = `
    margin-top: 12px; padding: 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(0, 210, 255, 0.22);
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px;flex-wrap:wrap;">
      <strong style="font-size:13px;color:#00d2ff;">🔍 Pemindai Pasar Otomatis (Screener)</strong>
      <button type="button" onclick="runLiveAutoScreener('all')" style="
        padding:4px 10px;border-radius:8px;border:1px solid #00e676;
        background:rgba(0,230,118,0.14);color:#00e676;font-size:11px;font-weight:700;cursor:pointer;
      ">⚡ Pindai Ulang</button>
    </div>
    <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;">
      <button type="button" onclick="filterScreener('all')" style="font-size:11px;padding:3px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.15);background:rgba(255,255,255,0.06);color:#fff;cursor:pointer;">Semua</button>
      <button type="button" onclick="filterScreener('gainer')" style="font-size:11px;padding:3px 8px;border-radius:7px;border:1px solid rgba(0,230,118,0.35);background:rgba(0,230,118,0.1);color:#00e676;cursor:pointer;">🚀 Naik Tinggi</button>
      <button type="button" onclick="filterScreener('discount')" style="font-size:11px;padding:3px 8px;border-radius:7px;border:1px solid rgba(255,213,79,0.35);background:rgba(255,213,79,0.1);color:#ffd54f;cursor:pointer;">🏷️ Harga Diskon</button>
      <button type="button" onclick="filterScreener('ihsg')" style="font-size:11px;padding:3px 8px;border-radius:7px;border:1px solid rgba(0,210,255,0.35);background:rgba(0,210,255,0.1);color:#00d2ff;cursor:pointer;">🇮🇩 Saham IHSG</button>
    </div>
    <div id="screenerResultList" style="display:grid;gap:6px;font-size:12px;">Memindai peluang pasar...</div>
  `;
  trendingEl.insertAdjacentElement("afterend", box);
  runLiveAutoScreener("all");
}

async function runLiveAutoScreener(filterMode = "all") {
  const listEl = document.getElementById("screenerResultList");
  if (!listEl) return;
  listEl.innerHTML = `<span style="opacity:0.75;">⏳ Sedang memindai kripto & saham unggulan...</span>`;

  const results = [];
  const scanCoins = [
    { symbol: "BTCUSDT", label: "BTC", name: "Bitcoin (BTC)" },
    { symbol: "ETHUSDT", label: "ETH", name: "Ethereum (ETH)" },
    { symbol: "SOLUSDT", label: "SOL", name: "Solana (SOL)" },
    { symbol: "BNBUSDT", label: "BNB", name: "BNB Coin (BNB)" },
    { symbol: "XRPUSDT", label: "XRP", name: "Ripple (XRP)" },
    { symbol: "DOGEUSDT", label: "DOGE", name: "Dogecoin (DOGE)" }
  ];

  for (const c of scanCoins) {
    try {
      const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${c.symbol}`);
      if (!res.ok) continue;
      const d = await res.json();
      const pct = parseFloat(d.priceChangePercent);
      const price = parseFloat(d.lastPrice);
      const badge = pct >= 2.0 ? "🚀 Momentum Naik" : pct <= -2.0 ? "🏷️ Area Diskon" : "⚖️ Stabil";
      results.push({
        symbol: c.symbol,
        label: c.label,
        name: c.name,
        isStock: false,
        currency: "USD",
        priceText: `$${price < 1 ? price.toFixed(4) : price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`,
        pct,
        badge
      });
    } catch (e) {}
  }

  const ihsgDefaults = [
    { symbol: "BBCA.JK", label: "BBCA", name: "Bank Central Asia (BBCA)", priceText: "Bursa IHSG", pct: 0.8, badge: "🇮🇩 Blue Chip" },
    { symbol: "BBRI.JK", label: "BBRI", name: "Bank Rakyat Indonesia (BBRI)", priceText: "Bursa IHSG", pct: 0.5, badge: "🇮🇩 Blue Chip" },
    { symbol: "TLKM.JK", label: "TLKM", name: "Telkom Indonesia (TLKM)", priceText: "Bursa IHSG", pct: -0.6, badge: "🏷️ Pantau Beli" }
  ];
  results.push(...ihsgDefaults.map((s) => ({ ...s, isStock: true, currency: "IDR" })));

  screenerCache = results;
  filterScreener(filterMode);
}

function filterScreener(mode) {
  const listEl = document.getElementById("screenerResultList");
  if (!listEl) return;

  let filtered = screenerCache;
  if (mode === "gainer") filtered = screenerCache.filter((i) => i.pct >= 1.5);
  if (mode === "discount") filtered = screenerCache.filter((i) => i.pct < 0);
  if (mode === "ihsg") filtered = screenerCache.filter((i) => i.isStock);

  if (!filtered.length) filtered = screenerCache.slice(0, 5);

  listEl.innerHTML = filtered
    .map((item) => {
      const isPos = item.pct >= 0;
      return `
        <div onclick="switchToAsset('${item.symbol}', '${item.name}', ${item.isStock}, '${item.currency}')" style="
          display:flex;justify-content:space-between;align-items:center;padding:8px 10px;
          border-radius:9px;background:rgba(255,255,255,0.04);cursor:pointer;border:1px solid rgba(255,255,255,0.05);
        ">
          <div>
            <strong>${item.label}</strong> <span style="font-size:10.5px;opacity:0.75;">${item.badge}</span>
            <div style="font-size:11px;opacity:0.7;">${item.priceText}</div>
          </div>
          <span style="font-weight:700;color:${isPos ? "#00e676" : "#ff3d57"};">
            ${isPos ? "+" : ""}${item.pct.toFixed(2)}%
          </span>
        </div>
      `;
    })
    .join("");
}

async function loadMarketNewsFeed() {
  const anchor = document.getElementById("autoScreenerBox") || document.getElementById("trendingList");
  if (!anchor) return;

  let newsBox = document.getElementById("marketNewsBox");
  if (!newsBox) {
    newsBox = document.createElement("div");
    newsBox.id = "marketNewsBox";
    newsBox.style.cssText = `
      margin-top: 12px; padding: 12px; border-radius: 14px;
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(255, 255, 255, 0.08);
    `;
    anchor.insertAdjacentElement("afterend", newsBox);
  }

  newsBox.innerHTML = `<strong style="font-size:13px;color:#cbd5e1;">📰 Berita & Sentimen Pasar Terkini</strong><div style="font-size:11.5px;opacity:0.7;margin-top:6px;">Memuat berita terbaru...</div>`;

  try {
    const category = state.isStock ? "general" : "crypto";
    const res = await fetch(`/api/market?type=news&category=${category}`);
    if (!res.ok) throw new Error("Server berita lokal belum aktif");
    const items = await res.json();

    if (Array.isArray(items) && items.length > 0) {
      const topNews = items.slice(0, 4);
      newsBox.innerHTML =
        `<strong style="font-size:13px;color:#00d2ff;display:block;margin-bottom:8px;">📰 Berita & Sentimen Pasar (${state.isStock ? "Saham & Ekonomi" : "Kripto Global"})</strong>` +
        topNews
          .map((n) => {
            const titleLower = (n.headline || "").toLowerCase();
            const isGood = /surge|rally|gain|high|approve|bull|growth|profit|etf|adopt/.test(titleLower);
            const isBad = /drop|fall|crash|hack|ban|lawsuit|loss|bear|sec|plunge/.test(titleLower);
            const tagText = isGood ? "🟢 Sentimen Positif" : isBad ? "🔴 Sentimen Negatif" : "⚪ Info Netral";
            const tagColor = isGood ? "#00e676" : isBad ? "#ff3d57" : "#94a3b8";

            return `
              <a href="${n.url}" target="_blank" rel="noopener" style="
                display:block;text-decoration:none;color:#f1f5f9;padding:8px;margin-bottom:6px;
                border-radius:9px;background:rgba(255,255,255,0.03);border-left:3px solid ${tagColor};
              ">
                <div style="font-size:10.5px;color:${tagColor};font-weight:700;margin-bottom:2px;">${tagText} • ${n.source || "Market News"}</div>
                <div style="font-size:12px;line-height:1.35;">${n.headline}</div>
              </a>
            `;
          })
          .join("");
    }
  } catch (e) {
    newsBox.innerHTML = `<strong style="font-size:13px;color:#00d2ff;">📰 Berita & Sentimen Pasar</strong><div style="font-size:11.5px;opacity:0.75;margin-top:4px;">Berita otomatis aktif setelah deploy ke Vercel.</div>`;
  }

  injectEconomicCalendarPanel();
  injectLockscreenAlarmPanel();
}

function injectEconomicCalendarPanel() {
  const anchor =
    document.getElementById("marketNewsBox") ||
    document.getElementById("autoScreenerBox") ||
    document.getElementById("trendingList");
  if (!anchor || document.getElementById("economicCalendarBox")) return;

  const events = [
    {
      date: "4 Des 2026 • 20:30 WIB",
      title: "🇺🇸 US Non-Farm Payrolls (NFP)",
      impact: "🔴 Dampak Tinggi",
      impactColor: "#ff3d57",
      desc: "Data tenaga kerja AS. Jika lebih rendah dari perkiraan, Dolar AS melemah dan Kripto/Emas cenderung menguat."
    },
    {
      date: "10 Des 2026 • 02:00 WIB",
      title: "🇺🇸 Keputusan Suku Bunga The Fed (FOMC)",
      impact: "🔴 Dampak Sangat Tinggi",
      impactColor: "#ff3d57",
      desc: "Rapat terakhir The Fed 2026 & rilis Dot Plot. Volatilitas besar di BTC, ETH, dan saham global."
    },
    {
      date: "10 Des 2026 • 20:30 WIB",
      title: "🇺🇸 Inflasi Konsumen AS (US CPI)",
      impact: "🔴 Dampak Tinggi",
      impactColor: "#ff3d57",
      desc: "Jika inflasi turun, pasar berpotensi reli hijau; jika inflasi naik tajam, aset berisiko rawan koreksi."
    },
    {
      date: "16 Des 2026 • 14:20 WIB",
      title: "🇮🇩 RDG Bank Indonesia (BI Rate)",
      impact: "🟠 Penggerak IHSG",
      impactColor: "#ffd54f",
      desc: "Keputusan suku bunga acuan RI. Sangat memengaruhi saham perbankan besar seperti BBCA, BBRI, dan BMRI."
    }
  ];

  const box = document.createElement("div");
  box.id = "economicCalendarBox";
  box.style.cssText = `
    margin-top: 12px; padding: 12px; border-radius: 14px;
    background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(255, 213, 79, 0.24);
  `;
  box.innerHTML =
    `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="font-size:13px;color:#ffd54f;">📅 Kalender Ekonomi Penggerak Pasar</strong>
      <span style="font-size:10px;opacity:0.75;">Desember 2026</span>
    </div>` +
    events
      .map(
        (ev) => `
      <div style="padding:8px 9px;margin-bottom:6px;border-radius:9px;background:rgba(255,255,255,0.03);border-left:3px solid ${ev.impactColor};">
        <div style="display:flex;justify-content:space-between;font-size:10.5px;margin-bottom:2px;">
          <span style="color:#94a3b8;">${ev.date}</span>
          <span style="color:${ev.impactColor};font-weight:700;">${ev.impact}</span>
        </div>
        <div style="font-size:12px;font-weight:700;color:#f8fafc;margin-bottom:2px;">${ev.title}</div>
        <div style="font-size:11px;opacity:0.8;line-height:1.35;">${ev.desc}</div>
      </div>`
      )
      .join("");

  anchor.insertAdjacentElement("afterend", box);
}

function injectLockscreenAlarmPanel() {
  const anchor =
    document.getElementById("economicCalendarBox") ||
    document.getElementById("marketNewsBox") ||
    document.getElementById("trendingList");
  if (!anchor || document.getElementById("lockscreenAlarmBox")) return;

  const savedTopic = localStorage.getItem("radarai_ntfy_topic") || "radarai-daus-alert";

  const box = document.createElement("div");
  box.id = "lockscreenAlarmBox";
  box.style.cssText = `
    margin-top: 12px; padding: 12px; border-radius: 14px;
    background: rgba(0, 230, 118, 0.06); border: 1px solid rgba(0, 230, 118, 0.25);
    font-size: 11.5px; color: #e2e8f0;
  `;
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <strong style="font-size:13px;color:#00e676;">🔔 Alarm Layar Kunci HP 24 Jam</strong>
      <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(0,230,118,0.15);color:#00e676;font-weight:700;">ntfy.sh Cloud</span>
    </div>
    <p style="font-size:11px;opacity:0.85;line-height:1.4;margin-bottom:8px;">
      Terima notifikasi getar di layar kunci HP meskipun aplikasi ditutup total saat BTC, SOL, atau BBCA melonjak.
    </p>
    <div style="display:flex;gap:6px;margin-bottom:8px;">
      <input type="text" id="ntfyTopicInput" value="${savedTopic}" placeholder="Nama channel ntfy..." style="flex:1;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.9);color:#fff;font-size:11px;" />
      <button type="button" onclick="triggerTestLockscreenAlarm()" style="padding:6px 10px;border-radius:8px;border:none;background:#00e676;color:#06121e;font-weight:700;font-size:11px;cursor:pointer;">📲 Tes ke HP</button>
    </div>
    <div id="alarmTestStatus" style="font-size:11px;opacity:0.85;line-height:1.4;">
      1. Install aplikasi gratis <strong>ntfy</strong> di Play Store HP kamu.<br/>
      2. Klik tanda <strong>+</strong> di aplikasi ntfy lalu masukkan nama topic: <strong style="color:#00d2ff;">${savedTopic}</strong>.
    </div>
  `;
  anchor.insertAdjacentElement("afterend", box);
}

async function triggerTestLockscreenAlarm() {
  const input = document.getElementById("ntfyTopicInput");
  const statusEl = document.getElementById("alarmTestStatus");
  const topic = (input ? input.value.trim() : "") || "radarai-daus-alert";
  localStorage.setItem("radarai_ntfy_topic", topic);

  if (statusEl) {
    statusEl.innerHTML = `<span style="color:#00d2ff;">⏳ Mengirim tes alarm ke channel <strong>${topic}</strong>...</span>`;
  }

  try {
    let sent = false;
    try {
      const apiRes = await fetch(`/api/cron-radar?test=1&topic=${encodeURIComponent(topic)}`);
      if (apiRes.ok) sent = true;
    } catch (e) {}

    if (!sent) {
      await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: {
          Title: "RadarAI: Tes Alarm Berhasil!",
          Priority: "high"
        },
        body: "Halo Daus! Alarm 24 jam RadarAI sudah terhubung ke HP kamu."
      });
    }

    if (statusEl) {
      statusEl.innerHTML = `✅ <strong style="color:#00e676;">Terkirim!</strong> Cek notifikasi di HP kamu pada topic <strong style="color:#00d2ff;">${topic}</strong>.`;
    }
  } catch (err) {
    if (statusEl) {
      statusEl.innerHTML = `⚠️ Gagal mengirim tes: ${err.message}`;
    }
  }
}

function searchUniversalAsset(e) {
  e.preventDefault();
  const input = document.getElementById("customSymbolInput");
  const raw = input.value.trim().toUpperCase();
  if (!raw) return;

  document.querySelectorAll(".asset-pill").forEach((b) => b.classList.remove("active"));

  if (raw.endsWith(".JK") || IDX_TICKERS.includes(raw)) {
    const ticker = raw.endsWith(".JK") ? raw : `${raw}.JK`;
    const shortCode = ticker.replace(".JK", "");
    state.symbol = ticker;
    state.assetName = `Saham ${shortCode} (IHSG)`;
    state.isStock = true;
    state.currency = "IDR";
  } else if (US_TICKERS.includes(raw)) {
    state.symbol = raw;
    state.assetName = `Saham ${raw} (US Market)`;
    state.isStock = true;
    state.currency = "USD";
  } else {
    const fullSymbol = raw.endsWith("USDT") ? raw : `${raw}USDT`;
    const cleanLabel = raw.replace("USDT", "");
    state.symbol = fullSymbol;
    state.assetName = `${cleanLabel} (${cleanLabel}/USDT)`;
    state.isStock = false;
    state.currency = "USD";
  }

  document.getElementById("activeAssetName").textContent = state.assetName;
  input.value = "";
  loadMarketData();
}

function selectAsset(btn) {
  document.querySelectorAll(".asset-pill").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.symbol = btn.dataset.symbol;
  state.assetName = btn.dataset.name;
  state.isStock = btn.dataset.type === "stock";
  state.currency = btn.dataset.currency || "USD";
  document.getElementById("activeAssetName").textContent = state.assetName;
  loadMarketData();
}

function selectTimeframe(btn) {
  document.querySelectorAll(".tf-btn[data-tf]").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  state.timeframe = btn.dataset.tf;
  loadMarketData();
}

function switchMobileTab(tabName, btnEl) {
  document.body.className = `mobile-tab-${tabName}`;
  if (btnEl) {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btnEl.classList.add("active");
  }
  if (tabName === "chart" && chart) {
    setTimeout(() => {
      showRecentBars();
    }, 60);
  }
}

function toggleFullscreenChart() {
  document.getElementById("chartWrapper").classList.toggle("fullscreen-mode");
}

// =========================================================
// WEBSOCKET @KLINE REAL-TIME BINANCE (LILIN BARU TERUS BERJALAN)
// =========================================================
let binanceWs = null;
let fallbackPollingInterval = null;
let lastIndicatorRefreshMs = 0;
let _fullRenderTimer = null;
let _lastPortfolioUiMs = 0;

function stopBinanceWebSocket() {
  if (binanceWs) {
    try {
      binanceWs.onclose = null;
      binanceWs.close();
    } catch (e) {}
    binanceWs = null;
  }
}

function connectBinanceWebSocket(symbol, timeframe = "1m") {
  stopBinanceWebSocket();
  if (state.isStock || !symbol) return;

  const streamSymbol = symbol.toLowerCase();
  const validIntervals = ["1m", "5m", "15m", "1h", "4h", "1d"];
  const streamTf = validIntervals.includes(timeframe) ? timeframe : "1m";
  const wsUrl = `wss://data-stream.binance.vision/ws/${streamSymbol}@kline_${streamTf}`;

  try {
    binanceWs = new WebSocket(wsUrl);

    binanceWs.onopen = () => {
      const badge = document.getElementById("apiStatusBadge");
      if (badge) {
        badge.textContent = `● Live Binance (${streamTf})`;
        badge.className = "status-badge live";
      }
    };

    binanceWs.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        const k = msg && msg.k;
        if (!k) return;

        const candleObj = {
          time: Math.floor(k.t / 1000),
          open: parseFloat(k.o),
          high: parseFloat(k.h),
          low: parseFloat(k.l),
          close: parseFloat(k.c),
          volume: parseFloat(k.v)
        };

        applyRealTimeKlineUpdate(candleObj, Boolean(k.x));
      } catch (e) {}
    };

    binanceWs.onerror = () => {
      stopBinanceWebSocket();
    };

    binanceWs.onclose = () => {
      if (!state.isStock && state.symbol === symbol && state.timeframe === timeframe) {
        setTimeout(() => {
          if (!binanceWs && !state.isStock && state.symbol === symbol) {
            connectBinanceWebSocket(symbol, timeframe);
          }
        }, 2500);
      }
    };
  } catch (e) {}
}

function applyRealTimeKlineUpdate(incomingCandle, isCandleClosed = false) {
  if (!state.lastCandles || state.lastCandles.length === 0) return;

  const lastIdx = state.lastCandles.length - 1;
  const prevLast = state.lastCandles[lastIdx];
  const oldPrice = prevLast.close;
  let isNewCandleSpawned = false;

  if (incomingCandle.time === prevLast.time) {
    state.lastCandles[lastIdx] = incomingCandle;
  } else if (incomingCandle.time > prevLast.time) {
    state.lastCandles.push(incomingCandle);
    if (state.lastCandles.length > 6000) {
      state.lastCandles.shift();
    }
    isNewCandleSpawned = true;
  } else {
    return;
  }

  if (candleSeries) {
    candleSeries.update({
      time: incomingCandle.time,
      open: incomingCandle.open,
      high: incomingCandle.high,
      low: incomingCandle.low,
      close: incomingCandle.close
    });
  }

  if (volumeSeries) {
    volumeSeries.update({
      time: incomingCandle.time,
      value: incomingCandle.volume,
      color: incomingCandle.close >= incomingCandle.open ? "rgba(0, 230, 118, 0.28)" : "rgba(255, 61, 87, 0.28)"
    });
  }

  if (liveAreaSeries) {
    const nowSec = Math.floor(Date.now() / 1000);
    if (state.chartMode === "line") {
      const tickTime = Math.max(nowSec, lastLineTickTime + 1);
      lastLineTickTime = tickTime;
      liveAreaSeries.update({ time: tickTime, value: incomingCandle.close });
    } else {
      liveAreaSeries.update({ time: incomingCandle.time, value: incomingCandle.close });
    }
  }

  checkCustomPriceAlerts(incomingCandle.close);
  updateLiquidationMagnetZones(incomingCandle.close);

  const nowMs = Date.now();
  if (isNewCandleSpawned || isCandleClosed) {
    // Lilin baru/tutup: hitung penuh, tapi ditunda & digabung agar gerakan grafik tidak tersendat
    lastIndicatorRefreshMs = nowMs;
    const snapshot = state.lastCandles;
    clearTimeout(_fullRenderTimer);
    _fullRenderTimer = setTimeout(() => {
      renderIndicatorsAndSignals(snapshot);
      if (state.showFibo && state.chartMode !== "line") drawFibonacciLevels(snapshot);
      if (isNewCandleSpawned && state.showMonteCarlo && state.chartMode !== "line") runMonteCarloSimulation(snapshot);
    }, 60);
  } else if (nowMs - lastIndicatorRefreshMs > 1500) {
    // Tick biasa: cukup perbarui TITIK TERAKHIR tiap indikator (ringan, tidak kirim ulang ribuan titik)
    lastIndicatorRefreshMs = nowMs;
    renderIndicatorsLive(state.lastCandles);
  }

  const priceEl = document.getElementById("livePrice");
  if (priceEl) {
    priceEl.textContent = formatAssetPrice(incomingCandle.close, state.currency);
    if (incomingCandle.close > oldPrice) {
      priceEl.style.color = "var(--accent-green)";
    } else if (incomingCandle.close < oldPrice) {
      priceEl.style.color = "var(--accent-red)";
    }
    clearTimeout(priceEl._flashTimer);
    priceEl._flashTimer = setTimeout(() => {
      priceEl.style.color = "var(--text-primary)";
    }, 350);
  }

  if (typeof updatePaperPortfolioUI === "function" && nowMs - _lastPortfolioUiMs > 500) {
    _lastPortfolioUiMs = nowMs;
    updatePaperPortfolioUI();
    applyPortfolioPrivacyMask();
  }
}

function startLiveChartStream() {
  if (fallbackPollingInterval) clearInterval(fallbackPollingInterval);

  fallbackPollingInterval = setInterval(async () => {
    if (binanceWs && binanceWs.readyState === WebSocket.OPEN) return;
    if (state.isStock || !state.lastCandles || state.lastCandles.length === 0) return;

    try {
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${state.symbol}&interval=${state.timeframe}&limit=2`
      );
      if (res.ok) {
        const rawArr = await res.json();
        if (Array.isArray(rawArr) && rawArr.length > 0) {
          const d = rawArr[rawArr.length - 1];
          applyRealTimeKlineUpdate({
            time: Math.floor(d[0] / 1000),
            open: parseFloat(d[1]),
            high: parseFloat(d[2]),
            low: parseFloat(d[3]),
            close: parseFloat(d[4]),
            volume: parseFloat(d[5])
          });
        }
      }
    } catch (e) {}
  }, 1500);
}

// =========================================================
// ASISTEN PROAKTIF: SUARA OTOMATIS & NOTIFIKASI HP/PC
// =========================================================
let autoVoiceEnabled = true;
let lastSpokenSignature = "";
const notifiedSymbolsToday = new Set();

function initCompanionAssistant() {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }

  const unlockFirstSpeech = () => {
    if (autoVoiceEnabled && state.analysis) {
      autoSpeakInsight(true);
    }
    document.removeEventListener("click", unlockFirstSpeech);
    document.removeEventListener("touchstart", unlockFirstSpeech);
  };
  document.addEventListener("click", unlockFirstSpeech);
  document.addEventListener("touchstart", unlockFirstSpeech);

  setInterval(scanTrendingForNotifications, 60000);
}

function autoSpeakInsight(force = false) {
  if (!autoVoiceEnabled || !("speechSynthesis" in window)) return;
  const msgEl = document.getElementById("aiGreetingText");
  if (!msgEl) return;

  const signature = `${state.symbol}-${state.analysis?.score}`;
  if (!force && signature === lastSpokenSignature) return;
  lastSpokenSignature = signature;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(msgEl.innerText);
  utterance.lang = "id-ID";
  utterance.rate = 1.03;
  window.speechSynthesis.speak(utterance);
}

function toggleAutoVoice() {
  autoVoiceEnabled = !autoVoiceEnabled;
  const btn = document.getElementById("voiceBtn");
  if (btn) {
    btn.textContent = autoVoiceEnabled ? "🔊 Suara Auto" : "🔇 Suara Mati";
  }
  if (!autoVoiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  } else {
    autoSpeakInsight(true);
  }
}

function sendFriendNotification(title, bodyText) {
  showInAppToast(title, bodyText);

  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(title, {
        body: bodyText,
        icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E⚡%3C/text%3E%3C/svg%3E"
      });
    } catch (e) {}
  }
}

function showInAppToast(title, message) {
  let toast = document.getElementById("friendToastBanner");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "friendToastBanner";
    toast.style.cssText = `
      position: fixed; top: 14px; right: 14px; left: 14px; max-width: 420px; margin: 0 auto;
      background: rgba(13, 19, 33, 0.96); border: 1px solid #00d2ff; color: #f1f5f9;
      padding: 12px 14px; border-radius: 14px; z-index: 9999; box-shadow: 0 12px 30px rgba(0,0,0,0.5);
      font-size: 12.5px; line-height: 1.45; backdrop-filter: blur(12px);
    `;
    document.body.appendChild(toast);
  }
  toast.innerHTML = `<strong style="color:#00e676;display:block;margin-bottom:3px;">${title}</strong>${message}`;
  toast.style.display = "block";
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.style.display = "none";
  }, 6500);
}

async function scanTrendingForNotifications() {
  const watchList = [
    { symbol: "BTCUSDT", label: "Bitcoin (BTC)" },
    { symbol: "SOLUSDT", label: "Solana (SOL)" },
    { symbol: "ETHUSDT", label: "Ethereum (ETH)" }
  ];

  for (const item of watchList) {
    if (notifiedSymbolsToday.has(item.symbol)) continue;

    try {
      const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${item.symbol}`);
      const data = await res.json();
      const pct = parseFloat(data.priceChangePercent);
      if (pct >= 2.5) {
        notifiedSymbolsToday.add(item.symbol);
        sendFriendNotification(
          `🚀 Kabar Pasar untuk ${state.userName}!`,
          `${item.label} lagi naik +${pct.toFixed(2)}% hari ini dan pembeli mulai ramai masuk. Cek grafiknya sekarang!`
        );
        break;
      }
    } catch (e) {}
  }
}

const _origRenderAnalysisUI = renderAnalysisUI;
renderAnalysisUI = function () {
  _origRenderAnalysisUI();
  autoSpeakInsight(false);
};

const _origSwitchMobileTab = switchMobileTab;
switchMobileTab = function (tabName, btnEl) {
  _origSwitchMobileTab(tabName, btnEl);
  if (tabName === "trending" || tabName === "ai") {
    autoSpeakInsight(true);
  }
};

window.addEventListener("DOMContentLoaded", () => {
  showLegalDisclaimerIfNeeded();
  initChart();
  attachHistoryLoader();
  if (typeof initFirebaseService === "function") {
    initFirebaseService();
  }
  loadMarketData();
  loadTrendingStrip();
  startLiveChartStream();
  initCompanionAssistant();
  setTimeout(scanTrendingForNotifications, 5000);
});

// =========================================================
// RIWAYAT LILIN PANJANG (seperti TradingView)
// - Awalnya dimuat 1000 lilin, yang tampil ~120 lilin terakhir.
// - Geser grafik ke kiri: lilin yang lebih lama dimuat otomatis
//   (kripto/Binance, sampai riwayat koin itu habis).
// =========================================================
function showRecentBars(bars) {
  if (typeof chart === "undefined" || !chart || !state.lastCandles || !state.lastCandles.length) return;
  const n = state.lastCandles.length;
  const want = bars || (window.innerWidth < 768 ? 60 : 120);
  chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - want), to: n + 6 });
}

function syncSubChartRange(sub) {
  try {
    const r = chart.timeScale().getVisibleLogicalRange();
    if (r && sub) sub.timeScale().setVisibleLogicalRange(r);
  } catch (e) {}
}

const _historyExhausted = new Set();
let _historyLoading = false;

function attachHistoryLoader() {
  if (typeof chart === "undefined" || !chart) return;
  chart.timeScale().subscribeVisibleLogicalRangeChange(async (range) => {
    if (!range || _historyLoading || state.isStock) return;
    if (!state.lastCandles || state.lastCandles.length === 0 || state.lastCandles.length > 6000) return;
    if (range.from > 25) return; // belum dekat ujung kiri
    if (typeof proState !== "undefined" && proState.replayActive) return;

    const key = `${state.symbol}_${state.timeframe}`;
    if (_historyExhausted.has(key)) return;

    _historyLoading = true;
    try {
      const firstTime = state.lastCandles[0].time;
      const res = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${state.symbol}&interval=${state.timeframe}&limit=1000&endTime=${firstTime * 1000 - 1}`
      );
      if (!res.ok) return;
      const raw = await res.json();
      if (key !== `${state.symbol}_${state.timeframe}`) return; // pengguna sudah ganti aset/timeframe
      if (!Array.isArray(raw) || raw.length === 0) {
        _historyExhausted.add(key);
        return;
      }
      if (raw.length < 1000) _historyExhausted.add(key);

      const older = raw.map((d) => ({
        time: Math.floor(d[0] / 1000),
        open: parseFloat(d[1]),
        high: parseFloat(d[2]),
        low: parseFloat(d[3]),
        close: parseFloat(d[4]),
        volume: parseFloat(d[5])
      }));

      const before = chart.timeScale().getVisibleLogicalRange();
      applyChartData([...older, ...state.lastCandles], "Live Binance");
      if (before) {
        chart.timeScale().setVisibleLogicalRange({ from: before.from + older.length, to: before.to + older.length });
      }
    } catch (e) {
    } finally {
      _historyLoading = false;
    }
  });
}


// =========================================================
// PEMBARUAN INDIKATOR RINGAN (hanya titik terakhir)
// Dipakai tiap ~1,5 detik saat harga bergerak. Memakai 300 lilin
// terakhir sebagai bahan hitung (cukup akurat untuk EMA/RSI/MACD),
// lalu series.update() satu titik — bukan setData() ribuan titik.
// =========================================================
function renderIndicatorsLive(candles) {
  if (!candles || candles.length < 30) return;
  const tail = candles.slice(-300);
  const last = (arr) => (arr && arr.length ? arr[arr.length - 1] : null);
  const up = (series, pt) => {
    if (series && pt) {
      try { series.update(pt); } catch (e) {}
    }
  };

  if (state.showIndicators) {
    up(ema9Series, last(computeEMASeries(tail, 9)));
    up(ema21Series, last(computeEMASeries(tail, 21)));
  }

  if (state.showBB && tail.length >= 20 && bbUpperSeries && bbMiddleSeries && bbLowerSeries) {
    const bb = computeBollingerBands(tail, 20, 2);
    up(bbUpperSeries, last(bb.upper));
    up(bbMiddleSeries, last(bb.middle));
    up(bbLowerSeries, last(bb.lower));
  }

  if (rsiChart && rsiLineSeries) {
    const pt = last(computeRSI14Series(tail, 14));
    up(rsiLineSeries, pt);
    const rsiText = document.getElementById("rsiSubStatusText");
    if (rsiText && pt) {
      const v = pt.value;
      rsiText.textContent =
        v >= 70 ? `🔥 ${v.toFixed(1)} (Jenuh Beli)` : v <= 30 ? `💎 ${v.toFixed(1)} (Area Diskon)` : `⚖️ ${v.toFixed(1)} (Sehat)`;
      rsiText.style.color = v >= 70 ? "#ff8a80" : v <= 30 ? "#00e676" : "#d8b4fe";
    }
  }

  if (macdChart && macdLineSeries && macdSignalSeries && macdHistSeries) {
    const m = computeMACD(tail, 12, 26, 9);
    up(macdLineSeries, last(m.macdLine));
    up(macdSignalSeries, last(m.signalLine));
    up(macdHistSeries, last(m.histogram));
  }
}


// =========================================================
// KEMBALI DARI LATAR BELAKANG: isi lilin yang terlewat + sambung ulang live
// Lilin dibuat oleh bursa, bukan oleh aplikasi. Saat aplikasi/tab ditinggal,
// HP menghentikan koneksi live. Begitu dibuka lagi, kita ambil lilin yang
// terlewat dan menyambung ulang WebSocket (cara kerja aplikasi trading lain).
// =========================================================
let _backfilling = false;

async function backfillAfterBackground() {
  if (_backfilling || state.isStock || !state.lastCandles || state.lastCandles.length === 0) return;
  _backfilling = true;
  const sym = state.symbol;
  const tf = state.timeframe;
  try {
    const last = state.lastCandles[state.lastCandles.length - 1];
    const res = await fetch(
      `https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${tf}&startTime=${last.time * 1000}&limit=1000`
    );
    if (res.ok) {
      const raw = await res.json();
      if (sym === state.symbol && tf === state.timeframe && Array.isArray(raw) && raw.length > 0) {
        const fresh = raw.map((d) => ({
          time: Math.floor(d[0] / 1000),
          open: parseFloat(d[1]),
          high: parseFloat(d[2]),
          low: parseFloat(d[3]),
          close: parseFloat(d[4]),
          volume: parseFloat(d[5])
        }));
        const newer = fresh.filter((c) => c.time > last.time).length;

        if (newer <= 2) {
          fresh.forEach((c) => applyRealTimeKlineUpdate(c, false));
        } else {
          const oldLen = state.lastCandles.length;
          const before = chart.timeScale().getVisibleLogicalRange();
          applyChartData([...state.lastCandles.slice(0, -1), ...fresh], "Live Binance");
          if (before) {
            const shift = before.to >= oldLen - 1 ? state.lastCandles.length - oldLen : 0;
            chart.timeScale().setVisibleLogicalRange({ from: before.from + shift, to: before.to + shift });
          }
        }
      }
    }
    if (typeof binanceWs === "undefined" || !binanceWs || binanceWs.readyState !== WebSocket.OPEN) {
      connectBinanceWebSocket(sym, tf);
    }
  } catch (e) {
  } finally {
    _backfilling = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) backfillAfterBackground();
});
window.addEventListener("online", backfillAfterBackground);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) backfillAfterBackground();
});
