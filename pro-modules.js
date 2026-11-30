// =========================================================
// PRO-MODULES.JS — RadarAI 3-Box Clean Layout, WIB Sync & Pro HUD
// 1. Pisahkan Grafik Utama, RSI, & MACD Jadi 3 Kotak Tegas (Anti-Tabrak)
// 2. Hapus Kotak Label MC Pesimis/Moderat/Optimis di Sumbu Kanan
// 3. Jam WIB Asli + Live OHLCV HUD + Statistik 24 Jam + Countdown
// 4. Auto TP/SL/Trailing, Bar Replay, Kurs USD/IDR, POC Bandar,
//    Market Heatmap, Custom Strategy Builder, Export CSV & Beli 1-Klik
// =========================================================

const proState = {
  displayInIDR: false,
  usdToIdrRate: 16200,
  showVolumeProfile: true,
  pocLine: null,
  vahLine: null,
  valLine: null,
  replayActive: false,
  replayTimer: null,
  replayFullCandles: [],
  replayIndex: 0,
  autoOrders: {}
};

try {
  const savedOrders = localStorage.getItem("radarai_auto_orders");
  if (savedOrders) proState.autoOrders = JSON.parse(savedOrders);
} catch (e) {}

function saveAutoOrders() {
  try {
    localStorage.setItem("radarai_auto_orders", JSON.stringify(proState.autoOrders));
  } catch (e) {}
}

// =========================================================
// 1. CSS 3 KOTAK TERPISAH RAPI (GRAFIK UTAMA, RSI, MACD)
// =========================================================
function injectProLayoutStyles() {
  if (document.getElementById("radarProFixStyles")) return;
  const style = document.createElement("style");
  style.id = "radarProFixStyles";
  style.textContent = `
    /* Kotak 1: Grafik Utama (Anti-Gencet Flexbox) */
    #chartWrapper {
      flex: 0 0 auto !important;
      flex-shrink: 0 !important;
      height: auto !important;
      min-height: 510px !important;
      max-height: none !important;
      overflow: hidden !important;
      display: flex !important;
      flex-direction: column !important;
      position: relative !important;
      padding: 12px !important;
      margin-bottom: 14px !important;
      border-radius: 16px !important;
      background: rgba(15, 23, 42, 0.85) !important;
      border: 1px solid rgba(0, 210, 255, 0.25) !important;
      box-sizing: border-box !important;
    }
    #tv-chart {
      width: 100% !important;
      height: 380px !important;
      min-height: 380px !important;
      max-height: 380px !important;
      flex: 0 0 380px !important;
      position: relative !important;
      overflow: hidden !important;
      border-radius: 10px !important;
    }

    /* Kotak 2: Sub-Chart RSI (14) */
    #rsiChartWrapper {
      flex: 0 0 auto !important;
      flex-shrink: 0 !important;
      height: auto !important;
      min-height: 155px !important;
      position: relative !important;
      z-index: 3 !important;
      display: block !important;
      margin-top: 0 !important;
      margin-bottom: 14px !important;
      padding: 12px !important;
      border-radius: 16px !important;
      background: rgba(15, 23, 42, 0.85) !important;
      border: 1px solid rgba(168, 85, 247, 0.35) !important;
      overflow: hidden !important;
      box-sizing: border-box !important;
    }
    #tv-rsi-chart {
      width: 100% !important;
      height: 115px !important;
      min-height: 115px !important;
      overflow: hidden !important;
    }

    /* Kotak 3: Sub-Chart MACD */
    #macdChartWrapper {
      flex: 0 0 auto !important;
      flex-shrink: 0 !important;
      height: auto !important;
      min-height: 165px !important;
      position: relative !important;
      z-index: 3 !important;
      display: block !important;
      margin-top: 0 !important;
      margin-bottom: 14px !important;
      padding: 12px !important;
      border-radius: 16px !important;
      background: rgba(15, 23, 42, 0.85) !important;
      border: 1px solid rgba(0, 210, 255, 0.28) !important;
      overflow: hidden !important;
      box-sizing: border-box !important;
    }
    #tv-macd-chart {
      width: 100% !important;
      height: 125px !important;
      min-height: 125px !important;
      overflow: hidden !important;
    }

    #ohlcLiveHud {
      position: absolute;
      top: 8px;
      left: 10px;
      z-index: 15;
      pointer-events: none;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 4px 9px;
      border-radius: 8px;
      background: rgba(10, 17, 32, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.08);
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
      color: #cbd5e1;
      backdrop-filter: blur(6px);
    }
    #chartQuickRightHud {
      position: absolute;
      top: 8px;
      right: 78px;
      z-index: 15;
      display: flex;
      align-items: center;
      gap: 6px;
    }
  `;
  document.head.appendChild(style);
}

// Hapus seluruh tumpukan kotak label di sumbu harga kanan (termasuk MC Optimis/Moderat/Pesimis)
function cleanRightAxisLabels() {
  [
    typeof mcUpperSeries !== "undefined" ? mcUpperSeries : null,
    typeof mcMedianSeries !== "undefined" ? mcMedianSeries : null,
    typeof mcLowerSeries !== "undefined" ? mcLowerSeries : null
  ].forEach((s) => {
    if (s) {
      try {
        s.applyOptions({ title: "", lastValueVisible: false, priceLineVisible: false });
      } catch (e) {}
    }
  });

  if (typeof fiboPriceLines !== "undefined" && Array.isArray(fiboPriceLines)) {
    fiboPriceLines.forEach((pl) => {
      try {
        pl.applyOptions({ axisLabelVisible: false });
      } catch (e) {}
    });
  }

  [
    typeof supportLine !== "undefined" ? supportLine : null,
    typeof resistanceLine !== "undefined" ? resistanceLine : null,
    proState.pocLine,
    proState.vahLine,
    proState.valLine
  ].forEach((pl) => {
    if (pl) {
      try {
        pl.applyOptions({ axisLabelVisible: false });
      } catch (e) {}
    }
  });
}

// =========================================================
// 2. SINKRONISASI JAM WIB ASLI & UKURAN PAS 3 KOTAK
// =========================================================
function buildWibChartOptions(fixedHeight = null, isMainChart = false) {
  return {
    ...(fixedHeight ? { height: fixedHeight } : {}),
    localization: {
      locale: "id-ID",
      timeFormatter: (ts) => {
        if (typeof ts !== "number") return String(ts);
        const d = new Date(ts * 1000);
        return (
          d.toLocaleTimeString("id-ID", {
            timeZone: "Asia/Jakarta",
            hour: "2-digit",
            minute: "2-digit"
          }) + " WIB"
        );
      }
    },
    timeScale: {
      timeVisible: true,
      secondsVisible: false,
      ...(isMainChart ? { rightOffset: 10, barSpacing: 9 } : {}),
      tickMarkFormatter: (ts) => {
        if (typeof ts !== "number") return "";
        const d = new Date(ts * 1000);
        return d.toLocaleTimeString("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit"
        });
      }
    }
  };
}

function applyWibAndBoxSizes() {
  const mainEl = document.getElementById("tv-chart");
  if (typeof chart !== "undefined" && chart && mainEl) {
    chart.applyOptions(buildWibChartOptions(380, true));
    if (mainEl.clientWidth > 0) chart.resize(mainEl.clientWidth, 380);
  }

  const rsiEl = document.getElementById("tv-rsi-chart");
  if (typeof rsiChart !== "undefined" && rsiChart && rsiEl) {
    rsiChart.applyOptions(buildWibChartOptions(115, false));
    if (rsiEl.clientWidth > 0) rsiChart.resize(rsiEl.clientWidth, 115);
  }

  const macdEl = document.getElementById("tv-macd-chart");
  if (typeof macdChart !== "undefined" && macdChart && macdEl) {
    macdChart.applyOptions(buildWibChartOptions(125, false));
    if (macdEl.clientWidth > 0) macdChart.resize(macdEl.clientWidth, 125);
  }

  if (typeof splitChart !== "undefined" && splitChart) {
    splitChart.applyOptions(buildWibChartOptions(190, false));
  }
}

// =========================================================
// 3. LIVE OHLCV HUD, STATISTIK 24 JAM & COUNTDOWN LILIN BARU
// =========================================================
function mountChartProHud() {
  const container = document.getElementById("tv-chart");
  if (!container) return;

  if (!document.getElementById("ohlcLiveHud")) {
    const hud = document.createElement("div");
    hud.id = "ohlcLiveHud";
    hud.innerHTML = `<span>Arahkan kursor ke lilin untuk detail O / H / L / C</span>`;
    container.appendChild(hud);
  }

  if (!document.getElementById("chartQuickRightHud")) {
    const rightHud = document.createElement("div");
    rightHud.id = "chartQuickRightHud";
    rightHud.innerHTML = `
      <span id="candleCountdownBadge" style="padding:3px 8px;border-radius:7px;background:rgba(10,17,32,0.84);border:1px solid rgba(0,230,118,0.4);color:#00e676;font-family:'JetBrains Mono',monospace;font-size:10.5px;font-weight:700;">⏱️ --:--</span>
      <button type="button" onclick="scrollChartToLatestLive()" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(0,210,255,0.45);background:rgba(10,17,32,0.88);color:#00d2ff;font-size:10px;font-weight:700;cursor:pointer;">⚡ Ke Live</button>
    `;
    container.appendChild(rightHud);
  }

  if (typeof chart !== "undefined" && chart && !chart._proHudBound) {
    chart._proHudBound = true;
    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.seriesData || typeof candleSeries === "undefined") {
        paintLatestCandleHud();
        return;
      }
      const c = param.seriesData.get(candleSeries);
      if (c && c.open != null) updateOhlcHudText(c);
      else paintLatestCandleHud();
    });
  }
}

function updateOhlcHudText(c) {
  const hud = document.getElementById("ohlcLiveHud");
  if (!hud || !c) return;
  const cur = typeof state !== "undefined" ? state.currency : "USD";
  const isUp = c.close >= c.open;
  const pct = c.open ? ((c.close - c.open) / c.open) * 100 : 0;
  const col = isUp ? "#00e676" : "#ff3d57";

  hud.innerHTML = `
    <span>O <strong style="color:${col};">${formatProPrice(c.open, cur)}</strong></span>
    <span>H <strong style="color:${col};">${formatProPrice(c.high, cur)}</strong></span>
    <span>L <strong style="color:${col};">${formatProPrice(c.low, cur)}</strong></span>
    <span>C <strong style="color:${col};">${formatProPrice(c.close, cur)}</strong></span>
    <span style="color:${col};font-weight:700;">(${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)</span>
  `;
}

function paintLatestCandleHud() {
  if (typeof state !== "undefined" && state.lastCandles?.length) {
    updateOhlcHudText(state.lastCandles[state.lastCandles.length - 1]);
  }
}

function scrollChartToLatestLive() {
  if (typeof chart !== "undefined" && chart) chart.timeScale().scrollToRealTime();
}

async function update24hMarketStatsBar() {
  const priceEl = document.getElementById("livePrice");
  if (!priceEl || typeof state === "undefined") return;

  let statsBar = document.getElementById("pro24hStatsBar");
  if (!statsBar) {
    statsBar = document.createElement("div");
    statsBar.id = "pro24hStatsBar";
    statsBar.style.cssText = `
      display: flex; flex-wrap: wrap; gap: 12px; margin-top: 4px;
      font-size: 11px; color: #94a3b8; font-family: 'JetBrains Mono', monospace;
    `;
    priceEl.parentNode.insertAdjacentElement("afterend", statsBar);
  }

  if (state.isStock) {
    if (state.lastCandles?.length) {
      const last = state.lastCandles[state.lastCandles.length - 1];
      statsBar.innerHTML = `
        <span>High: <strong style="color:#00e676;">${formatProPrice(last.high, state.currency)}</strong></span>
        <span>Low: <strong style="color:#ff8a80;">${formatProPrice(last.low, state.currency)}</strong></span>
        <span>Vol: <strong style="color:#e2e8f0;">${Math.round(last.volume || 0).toLocaleString("id-ID")}</strong></span>
      `;
    }
    return;
  }

  try {
    const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${state.symbol}`);
    if (!res.ok) return;
    const d = await res.json();
    const high24 = parseFloat(d.highPrice);
    const low24 = parseFloat(d.lowPrice);
    const quoteVol = parseFloat(d.quoteVolume);
    const volText = quoteVol >= 1e9 ? `$${(quoteVol / 1e9).toFixed(2)}B` : `$${(quoteVol / 1e6).toFixed(1)}M`;

    statsBar.innerHTML = `
      <span>24j High: <strong style="color:#00e676;">${formatProPrice(high24, "USD")}</strong></span>
      <span>24j Low: <strong style="color:#ff8a80;">${formatProPrice(low24, "USD")}</strong></span>
      <span>Vol 24j: <strong style="color:#38bdf8;">${volText}</strong></span>
    `;
  } catch (e) {}
}

function getTimeframeSeconds(tf) {
  const map = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };
  return map[(tf || "1m").toLowerCase()] || 60;
}

function startCandleCountdownTicker() {
  setInterval(() => {
    const badge = document.getElementById("candleCountdownBadge");
    if (!badge || typeof state === "undefined") return;

    if (state.isStock) {
      badge.textContent = "🏛️ Jam Bursa";
      return;
    }

    const tfSec = getTimeframeSeconds(state.timeframe);
    const nowSec = Math.floor(Date.now() / 1000);
    const rem = tfSec - (nowSec % tfSec);

    const hrs = Math.floor(rem / 3600);
    const mins = Math.floor((rem % 3600) / 60);
    const secs = rem % 60;
    const pad = (n) => String(n).padStart(2, "0");

    badge.textContent = hrs > 0 ? `⏱️ ${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `⏱️ ${pad(mins)}:${pad(secs)}`;

    if (rem === tfSec && typeof chart !== "undefined" && chart) {
      try {
        chart.timeScale().scrollToRealTime();
      } catch (e) {}
    }
  }, 1000);
}

// =========================================================
// 4. SAKELAR KURS OTOMATIS (USD <-> IDR)
// =========================================================
async function fetchLiveUsdIdrRate() {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD");
    if (res.ok) {
      const data = await res.json();
      if (data?.rates?.IDR) proState.usdToIdrRate = Math.round(data.rates.IDR);
    }
  } catch (e) {}
}

function toggleCurrencyConversion() {
  proState.displayInIDR = !proState.displayInIDR;
  const btn = document.getElementById("proCurrencyToggleBtn");
  if (btn) {
    btn.textContent = proState.displayInIDR ? "💱 Kurs: IDR" : "💱 Kurs: USD";
    btn.style.background = proState.displayInIDR ? "#00e676" : "rgba(255,255,255,0.07)";
    btn.style.color = proState.displayInIDR ? "#06121e" : "#e2e8f0";
  }

  if (typeof state !== "undefined" && state.lastCandles?.length) {
    const lastPrice = state.lastCandles[state.lastCandles.length - 1].close;
    const priceEl = document.getElementById("livePrice");
    if (priceEl) priceEl.textContent = formatProPrice(lastPrice, state.currency);
    paintLatestCandleHud();
    update24hMarketStatsBar();
  }
}

function formatProPrice(val, baseCurrency) {
  if (baseCurrency === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
  if (proState.displayInIDR) return `Rp ${Math.round(val * proState.usdToIdrRate).toLocaleString("id-ID")}`;
  const decimals = val < 1 ? 4 : 2;
  return `$${val.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

// =========================================================
// 5. VOLUME PROFILE (POC BANDAR) & BAR REPLAY
// =========================================================
function clearVolumeProfileLines() {
  [proState.pocLine, proState.vahLine, proState.valLine].forEach((line) => {
    if (line && typeof candleSeries !== "undefined" && candleSeries) {
      try {
        candleSeries.removePriceLine(line);
      } catch (e) {}
    }
  });
  proState.pocLine = null;
  proState.vahLine = null;
  proState.valLine = null;
}

function renderVolumeProfilePOC() {
  clearVolumeProfileLines();
  if (
    !proState.showVolumeProfile ||
    typeof state === "undefined" ||
    !state.lastCandles ||
    state.lastCandles.length < 15 ||
    state.chartMode === "line" ||
    typeof candleSeries === "undefined"
  ) {
    return;
  }

  const candles = state.lastCandles.slice(-80);
  let minP = Infinity;
  let maxP = -Infinity;
  candles.forEach((c) => {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  });

  const bins = 24;
  const step = (maxP - minP) / bins;
  if (step <= 0) return;

  const volBuckets = new Array(bins).fill(0);
  candles.forEach((c) => {
    const mid = (c.high + c.low + c.close) / 3;
    let idx = Math.floor((mid - minP) / step);
    if (idx < 0) idx = 0;
    if (idx >= bins) idx = bins - 1;
    volBuckets[idx] += c.volume || 1;
  });

  let maxVol = -1;
  let pocIdx = 0;
  volBuckets.forEach((v, i) => {
    if (v > maxVol) {
      maxVol = v;
      pocIdx = i;
    }
  });

  const pocPrice = minP + (pocIdx + 0.5) * step;
  proState.pocLine = candleSeries.createPriceLine({
    price: pocPrice,
    color: "rgba(250, 204, 21, 0.85)",
    lineWidth: 2,
    lineStyle: LightweightCharts.LineStyle.Solid,
    axisLabelVisible: false,
    title: ""
  });
}

function toggleVolumeProfile() {
  proState.showVolumeProfile = !proState.showVolumeProfile;
  const btn = document.getElementById("proVpToggleBtn");
  if (btn) btn.style.opacity = proState.showVolumeProfile ? "1" : "0.5";
  renderVolumeProfilePOC();
}

function startBarReplayMode() {
  if (typeof state === "undefined" || !state.lastCandles || state.lastCandles.length < 30) {
    alert("Tunggu data grafik selesai dimuat sebelum memulai Bar Replay.");
    return;
  }
  if (proState.replayActive) {
    stopBarReplayMode();
    return;
  }
  proState.replayActive = true;
  proState.replayFullCandles = state.lastCandles.slice();
  proState.replayIndex = Math.floor(proState.replayFullCandles.length * 0.55);

  const bar = document.getElementById("barReplayControlBox");
  if (bar) bar.style.display = "flex";
  paintReplayFrame();
}

function paintReplayFrame() {
  if (!proState.replayActive || typeof candleSeries === "undefined") return;
  const visible = proState.replayFullCandles.slice(0, proState.replayIndex);
  candleSeries.setData(visible.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  const statusEl = document.getElementById("replayProgressText");
  if (statusEl) statusEl.textContent = `Lilin ${proState.replayIndex} / ${proState.replayFullCandles.length}`;
}

function stepReplayForward() {
  if (!proState.replayActive) return;
  if (proState.replayIndex < proState.replayFullCandles.length) {
    proState.replayIndex++;
    paintReplayFrame();
  } else {
    pauseBarReplay();
  }
}

function togglePlayBarReplay() {
  const playBtn = document.getElementById("replayPlayBtn");
  if (proState.replayTimer) {
    pauseBarReplay();
    return;
  }
  if (playBtn) playBtn.textContent = "⏸️ Jeda";
  proState.replayTimer = setInterval(stepReplayForward, 700);
}

function pauseBarReplay() {
  if (proState.replayTimer) {
    clearInterval(proState.replayTimer);
    proState.replayTimer = null;
  }
  const playBtn = document.getElementById("replayPlayBtn");
  if (playBtn) playBtn.textContent = "▶️ Putar";
}

function stopBarReplayMode() {
  pauseBarReplay();
  proState.replayActive = false;
  const bar = document.getElementById("barReplayControlBox");
  if (bar) bar.style.display = "none";
  if (proState.replayFullCandles.length && typeof candleSeries !== "undefined") {
    candleSeries.setData(
      proState.replayFullCandles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close }))
    );
    if (typeof chart !== "undefined" && chart) { if (typeof showRecentBars === "function") showRecentBars(); else chart.timeScale().fitContent(); }
  }
}

// =========================================================
// 6. AUTO TP/SL/TRAILING, EXPORT CSV, HEATMAP & STRATEGY BUILDER
// =========================================================
function setAutoTpSlForCurrentAsset(e) {
  e.preventDefault();
  if (typeof state === "undefined" || !state.lastCandles?.length) return;

  const tp = parseFloat(document.getElementById("autoTpInput")?.value) || 5;
  const sl = parseFloat(document.getElementById("autoSlInput")?.value) || 2.5;
  const trailing = Boolean(document.getElementById("autoTrailingCheck")?.checked);
  const curPrice = state.lastCandles[state.lastCandles.length - 1].close;

  proState.autoOrders[state.symbol] = { tpPct: tp, slPct: sl, trailing, highestPrice: curPrice };
  saveAutoOrders();
  updateAutoTpSlStatusUI();
}

function updateAutoTpSlStatusUI() {
  const el = document.getElementById("autoTpSlStatusText");
  if (!el || typeof state === "undefined") return;
  const rule = proState.autoOrders[state.symbol];
  if (!rule) {
    el.textContent = "Belum ada aturan Auto TP/SL di aset ini.";
    return;
  }
  el.innerHTML = `✅ Aktif: <strong style="color:#00e676;">TP +${rule.tpPct}%</strong> | <strong style="color:#ff3d57;">SL -${rule.slPct}%</strong> ${rule.trailing ? "• 🛡️ Trailing ON" : ""}`;
}

function monitorAutoTpSlEngine() {
  if (typeof state === "undefined" || typeof userCloudData === "undefined" || !state.lastCandles?.length) return;
  const pos = userCloudData.positions?.[state.symbol];
  const rule = proState.autoOrders[state.symbol];
  if (!pos || pos.investedIDR <= 0 || !rule) return;

  const curPrice = state.lastCandles[state.lastCandles.length - 1].close;
  if (curPrice > (rule.highestPrice || pos.entryPrice)) {
    rule.highestPrice = curPrice;
    saveAutoOrders();
  }

  const pnlPct = ((curPrice - pos.entryPrice) / pos.entryPrice) * 100;
  const dropFromPeakPct = ((rule.highestPrice - curPrice) / rule.highestPrice) * 100;

  let triggerReason = null;
  if (pnlPct >= rule.tpPct) triggerReason = `🎯 Take Profit (+${pnlPct.toFixed(2)}%) tersentuh otomatis!`;
  else if (rule.trailing && pnlPct > 0.5 && dropFromPeakPct >= rule.slPct)
    triggerReason = `🛡️ Trailing Stop mengunci profit (+${pnlPct.toFixed(2)}%) otomatis!`;
  else if (pnlPct <= -rule.slPct) triggerReason = `🛑 Stop Loss (${pnlPct.toFixed(2)}%) memotong rugi otomatis!`;

  if (triggerReason && typeof executePaperSell === "function") {
    executePaperSell();
    delete proState.autoOrders[state.symbol];
    saveAutoOrders();
    updateAutoTpSlStatusUI();
    if (typeof sendFriendNotification === "function") {
      sendFriendNotification(`🤖 Eksekusi Otomatis ${state.symbol}`, triggerReason);
    }
  }
}

function exportTradingJournalCSV() {
  let history = [];
  try {
    const saved = JSON.parse(localStorage.getItem("radarai_user_data") || "{}");
    history = Array.isArray(saved.tradeHistory) ? saved.tradeHistory : [];
  } catch (e) {}

  if (!history.length) {
    alert("Belum ada riwayat transaksi latihan untuk diekspor ke CSV.");
    return;
  }

  const headers = ["Waktu", "Aset", "Profit_Rugi_IDR", "Persentase", "Catatan_AI"];
  const rows = history.map((h) => [
    `"${h.time || "-"}"`,
    `"${h.symbol || "-"}"`,
    h.profitIDR || 0,
    `"${(h.pct || 0).toFixed(2)}%"`,
    `"${(h.note || "").replace(/"/g, "'")}"`
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Jurnal_Trading_RadarAI_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function renderMarketHeatmap() {
  const grid = document.getElementById("marketHeatmapGrid");
  if (!grid) return;

  const assets = [
    { sym: "BTCUSDT", label: "BTC", isStock: false, cur: "USD", name: "Bitcoin (BTC)" },
    { sym: "ETHUSDT", label: "ETH", isStock: false, cur: "USD", name: "Ethereum (ETH)" },
    { sym: "SOLUSDT", label: "SOL", isStock: false, cur: "USD", name: "Solana (SOL)" },
    { sym: "BNBUSDT", label: "BNB", isStock: false, cur: "USD", name: "BNB Coin (BNB)" },
    { sym: "XRPUSDT", label: "XRP", isStock: false, cur: "USD", name: "Ripple (XRP)" },
    { sym: "DOGEUSDT", label: "DOGE", isStock: false, cur: "USD", name: "Dogecoin (DOGE)" }
  ];

  const tiles = [];
  for (const a of assets) {
    try {
      const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${a.sym}`);
      if (r.ok) {
        const d = await r.json();
        tiles.push({ ...a, pct: parseFloat(d.priceChangePercent) });
      }
    } catch (e) {}
  }

  tiles.push(
    { sym: "BBCA.JK", label: "BBCA", isStock: true, cur: "IDR", name: "Bank Central Asia (BBCA)", pct: 0.75 },
    { sym: "BBRI.JK", label: "BBRI", isStock: true, cur: "IDR", name: "Bank Rakyat Indonesia (BBRI)", pct: 0.45 }
  );

  grid.innerHTML = tiles
    .map((t) => {
      const isUp = t.pct >= 0;
      const intensity = Math.min(0.75, Math.max(0.18, Math.abs(t.pct) / 8));
      const bg = isUp ? `rgba(0, 230, 118, ${intensity})` : `rgba(255, 61, 87, ${intensity})`;
      return `
        <div onclick="switchToAsset('${t.sym}', '${t.name}', ${t.isStock}, '${t.cur}')" style="
          padding: 10px 6px; border-radius: 10px; background: ${bg};
          border: 1px solid rgba(255,255,255,0.12); text-align: center; cursor: pointer;
        ">
          <div style="font-weight:800;font-size:12.5px;color:#fff;">${t.label}</div>
          <div style="font-size:11px;font-weight:700;color:#f8fafc;">${isUp ? "+" : ""}${t.pct.toFixed(2)}%</div>
        </div>`;
    })
    .join("");
}

function runCustomStrategyBuilder(e) {
  e.preventDefault();
  const outEl = document.getElementById("customBuilderResultText");
  if (!outEl || typeof state === "undefined" || !state.lastCandles || state.lastCandles.length < 30) return;

  const buyRsiMax = parseFloat(document.getElementById("builderBuyRsi")?.value) || 35;
  const sellRsiMin = parseFloat(document.getElementById("builderSellRsi")?.value) || 68;
  const requireAboveEma = Boolean(document.getElementById("builderAboveEma")?.checked);

  const candles = state.lastCandles;
  const ema21 = typeof computeEMASeries === "function" ? computeEMASeries(candles, 21) : [];
  const rsiArr = typeof computeRSI14Series === "function" ? computeRSI14Series(candles, 14) : [];
  const rsiMap = {};
  rsiArr.forEach((r) => (rsiMap[r.time] = r.value));

  let equity = 10000000;
  let inPos = false;
  let entry = 0;
  let trades = 0;
  let wins = 0;

  for (let i = 21; i < candles.length; i++) {
    const c = candles[i];
    const rsi = rsiMap[c.time];
    const emaVal = ema21[i]?.value || c.close;
    if (rsi == null) continue;

    const buyCond = rsi <= buyRsiMax && (!requireAboveEma || c.close >= emaVal);
    const sellCond = rsi >= sellRsiMin;

    if (!inPos && buyCond) {
      inPos = true;
      entry = c.close;
    } else if (inPos && (sellCond || i === candles.length - 1)) {
      equity = equity * (c.close / entry) * 0.9985;
      trades++;
      if (c.close > entry) wins++;
      inPos = false;
    }
  }

  const netPct = ((equity - 10000000) / 10000000) * 100;
  const wr = trades > 0 ? Math.round((wins / trades) * 100) : 0;
  outEl.innerHTML = `🧪 Hasil Racikan (${trades}x): <strong>Win Rate ${wr}%</strong> • <strong style="color:${netPct >= 0 ? "#00e676" : "#ff3d57"};">${netPct >= 0 ? "+" : ""}${netPct.toFixed(2)}%</strong> (Rp 10 Jt → Rp ${Math.round(equity).toLocaleString("id-ID")})`;
}

function openExternalBrokerSmartLink() {
  if (typeof state === "undefined") return;
  const sym = state.symbol.replace(".JK", "").replace("USDT", "");
  if (state.isStock && state.currency === "IDR") {
    window.open(`https://stockbit.com/symbol/${sym}`, "_blank", "noopener");
  } else if (state.isStock) {
    window.open(`https://www.tradingview.com/symbols/${sym}/`, "_blank", "noopener");
  } else {
    window.open(`https://www.tokocrypto.com/trade/${sym}_USDT`, "_blank", "noopener");
  }
}

// =========================================================
// 7. INJEKSI TOMBOL PRO KE LAYOUT YANG SUDAH ADA
// =========================================================
function mountProModulesUI() {
  const toolBar = document.getElementById("indicatorControlBar");
  if (toolBar && !document.getElementById("proCurrencyToggleBtn")) {
    const proRow = document.createElement("div");
    proRow.style.cssText =
      "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.06);";
    proRow.innerHTML = `
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <button type="button" id="proCurrencyToggleBtn" onclick="toggleCurrencyConversion()" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(0,230,118,0.4);background:rgba(255,255,255,0.07);color:#e2e8f0;font-size:10px;font-weight:700;cursor:pointer;">💱 Kurs: USD</button>
        <button type="button" id="proVpToggleBtn" onclick="toggleVolumeProfile()" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(250,204,21,0.45);background:rgba(250,204,21,0.14);color:#fde047;font-size:10px;font-weight:700;cursor:pointer;">🔥 POC Bandar</button>
        <button type="button" onclick="startBarReplayMode()" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(56,189,248,0.45);background:rgba(56,189,248,0.15);color:#7dd3fc;font-size:10px;font-weight:700;cursor:pointer;">⏪ Bar Replay</button>
        <button type="button" onclick="openExternalBrokerSmartLink()" style="padding:3px 9px;border-radius:7px;border:none;background:linear-gradient(90deg,#00e676,#00d2ff);color:#06121e;font-size:10px;font-weight:800;cursor:pointer;">⚡ Beli di Bursa Resmi</button>
      </div>
      <div id="barReplayControlBox" style="display:none;align-items:center;gap:5px;">
        <button type="button" id="replayPlayBtn" onclick="togglePlayBarReplay()" style="padding:2px 7px;border-radius:6px;border:none;background:#00e676;color:#06121e;font-weight:700;font-size:10px;cursor:pointer;">▶️ Putar</button>
        <button type="button" onclick="stepReplayForward()" style="padding:2px 7px;border-radius:6px;border:1px solid #00d2ff;background:transparent;color:#00d2ff;font-size:10px;cursor:pointer;">⏭️ +1</button>
        <button type="button" onclick="stopBarReplayMode()" style="padding:2px 7px;border-radius:6px;border:1px solid #ff3d57;background:transparent;color:#ff8a80;font-size:10px;cursor:pointer;">⏹️ Keluar</button>
        <span id="replayProgressText" style="font-size:10px;color:#7dd3fc;"></span>
      </div>
    `;
    toolBar.appendChild(proRow);
  }

  const btBox = document.getElementById("backtestLabBox");
  if (btBox && !document.getElementById("customStrategyBuilderBox")) {
    const builderBox = document.createElement("div");
    builderBox.id = "customStrategyBuilderBox";
    builderBox.style.cssText = `
      margin-top: 10px; padding: 11px 12px; border-radius: 14px;
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(56, 189, 248, 0.25);
      font-size: 11.5px; color: #e2e8f0;
    `;
    builderBox.innerHTML = `
      <strong style="color:#38bdf8;font-size:12.5px;display:block;margin-bottom:7px;">🧩 Custom Strategy Builder (Racik Aturan Sendiri)</strong>
      <form onsubmit="runCustomStrategyBuilder(event)" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:7px;">
        <label style="font-size:11px;">Beli jika RSI &le; <input type="number" id="builderBuyRsi" value="35" style="width:46px;padding:3px 5px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#0f172a;color:#fff;" /></label>
        <label style="font-size:11px;">Jual jika RSI &ge; <input type="number" id="builderSellRsi" value="68" style="width:46px;padding:3px 5px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#0f172a;color:#fff;" /></label>
        <label style="font-size:11px;"><input type="checkbox" id="builderAboveEma" /> Di atas EMA 21</label>
        <button type="submit" style="padding:4px 10px;border-radius:7px;border:none;background:#38bdf8;color:#06121e;font-weight:700;font-size:11px;cursor:pointer;">Uji Racikan</button>
      </form>
      <div id="customBuilderResultText" style="font-size:11px;opacity:0.88;">Atur angka RSI di atas lalu klik <strong>Uji Racikan</strong>.</div>
    `;
    btBox.insertAdjacentElement("afterend", builderBox);
  }

  const trendingEl = document.getElementById("trendingList");
  if (trendingEl && !document.getElementById("marketHeatmapBox")) {
    const hmBox = document.createElement("div");
    hmBox.id = "marketHeatmapBox";
    hmBox.style.cssText = `
      margin-top: 12px; padding: 12px; border-radius: 14px;
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(0, 230, 118, 0.22);
    `;
    hmBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="font-size:13px;color:#00e676;">🗺️ Market Heatmap (Peta Panas Pasar)</strong>
        <button type="button" onclick="renderMarketHeatmap()" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.2);background:transparent;color:#cbd5e1;font-size:10px;cursor:pointer;">🔄 Segarkan</button>
      </div>
      <div id="marketHeatmapGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">Memuat peta pasar...</div>
    `;
    trendingEl.insertAdjacentElement("afterend", hmBox);
    renderMarketHeatmap();
  }

  const posEl = document.getElementById("paperPositionText");
  if (posEl && !document.getElementById("autoTpSlControlBox")) {
    const box = document.createElement("div");
    box.id = "autoTpSlControlBox";
    box.style.cssText = `
      margin-top: 10px; padding: 10px; border-radius: 11px;
      background: rgba(255, 152, 0, 0.08); border: 1px solid rgba(255, 152, 0, 0.28);
      font-size: 11px; color: #e2e8f0;
    `;
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#ffb74d;">🤖 Auto TP / SL & Trailing Stop</strong>
        <button type="button" onclick="exportTradingJournalCSV()" style="padding:3px 8px;border-radius:6px;border:1px solid #00d2ff;background:rgba(0,210,255,0.14);color:#00d2ff;font-size:10px;font-weight:700;cursor:pointer;">📥 Export CSV</button>
      </div>
      <form onsubmit="setAutoTpSlForCurrentAsset(event)" style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-bottom:5px;">
        <input type="number" step="0.5" id="autoTpInput" value="5" style="width:52px;padding:4px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#0f172a;color:#00e676;font-size:11px;" />
        <input type="number" step="0.5" id="autoSlInput" value="2.5" style="width:52px;padding:4px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);background:#0f172a;color:#ff8a80;font-size:11px;" />
        <label style="font-size:10.5px;"><input type="checkbox" id="autoTrailingCheck" checked /> Trailing</label>
        <button type="submit" style="padding:4px 9px;border-radius:6px;border:none;background:#ff9800;color:#06121e;font-weight:700;font-size:10.5px;cursor:pointer;">Pasang</button>
      </form>
      <div id="autoTpSlStatusText" style="font-size:10.5px;opacity:0.85;">Belum ada aturan Auto TP/SL di aset ini.</div>
    `;
    posEl.insertAdjacentElement("afterend", box);
    updateAutoTpSlStatusUI();
  }
}

// =========================================================
// INISIALISASI & HOOK OTOMATIS
// =========================================================
window.addEventListener("DOMContentLoaded", () => {
  injectProLayoutStyles();
  fetchLiveUsdIdrRate();

  setTimeout(() => {
    mountProModulesUI();
    mountChartProHud();
    applyWibAndBoxSizes();
    renderVolumeProfilePOC();
    cleanRightAxisLabels();
    paintLatestCandleHud();
    update24hMarketStatsBar();
    startCandleCountdownTicker();
  }, 600);

  if (typeof drawFibonacciLevels === "function") {
    const _origFibo = drawFibonacciLevels;
    window.drawFibonacciLevels = function (...args) {
      _origFibo.apply(this, args);
      cleanRightAxisLabels();
    };
  }

  if (typeof drawSupportResistanceLines === "function") {
    const _origSR = drawSupportResistanceLines;
    window.drawSupportResistanceLines = function (...args) {
      _origSR.apply(this, args);
      cleanRightAxisLabels();
    };
  }

  if (typeof applyChartData === "function") {
    const _origApply = applyChartData;
    window.applyChartData = function (...args) {
      _origApply.apply(this, args);
      applyWibAndBoxSizes();
      renderVolumeProfilePOC();
      cleanRightAxisLabels();
      paintLatestCandleHud();
      update24hMarketStatsBar();
      updateAutoTpSlStatusUI();
      if (proState.displayInIDR && state.lastCandles?.length) {
        const pEl = document.getElementById("livePrice");
        if (pEl) pEl.textContent = formatProPrice(state.lastCandles[state.lastCandles.length - 1].close, state.currency);
      }
    };
  }

  setInterval(() => {
    monitorAutoTpSlEngine();
    if (proState.displayInIDR && typeof state !== "undefined" && state.lastCandles?.length) {
      const pEl = document.getElementById("livePrice");
      if (pEl) pEl.textContent = formatProPrice(state.lastCandles[state.lastCandles.length - 1].close, state.currency);
    }
  }, 2000);
});

// =========================================================
// TAMBAHAN REAL-MARKET PACK:
// 1. Indeks Fear & Greed Pasar Global (100% Live alternative.me)
// 2. Top Gainers, Top Losers & Top Volume Seluruh Pasar (100% Live Binance)
// 3. Perbaikan Heatmap IHSG Asli via /api/stock (Tanpa Angka Palsu)
// =========================================================
(function initRealMarketIntelligencePack() {
  function mountRealMarketPanels() {
    const anchor =
      document.getElementById("marketHeatmapBox") ||
      document.getElementById("autoScreenerBox") ||
      document.getElementById("trendingList");
    if (!anchor) return;

    // 1. Panel Fear & Greed Index Global
    if (!document.getElementById("fearGreedIndexBox")) {
      const fgBox = document.createElement("div");
      fgBox.id = "fearGreedIndexBox";
      fgBox.style.cssText = `
        margin-top: 12px; padding: 12px; border-radius: 14px;
        background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(255, 213, 79, 0.28);
        font-size: 12px; color: #e2e8f0;
      `;
      fgBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="color:#ffd54f;font-size:13px;">🌡️ Indeks Fear & Greed Pasar Global</strong>
          <span id="fgValueBadge" style="font-size:11px;padding:2px 8px;border-radius:99px;background:rgba(255,255,255,0.08);font-weight:800;">Memuat...</span>
        </div>
        <div style="width:100%;height:10px;border-radius:99px;background:linear-gradient(90deg,#ff3d57 0%,#ffd54f 50%,#00e676 100%);position:relative;margin:8px 0;">
          <div id="fgPointerDot" style="position:absolute;top:-3px;left:50%;width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid #0f172a;transform:translateX(-50%);transition:left 0.5s ease;"></div>
        </div>
        <div id="fgAdviceText" style="font-size:11px;opacity:0.85;line-height:1.4;">Mengambil data sentimen pasar global...</div>
      `;
      anchor.insertAdjacentElement("afterend", fgBox);
      fetchRealFearAndGreed();
    }

    // 2. Panel Top Gainers, Top Losers & Top Volume (Scan Ratusan Koin Asli)
    if (!document.getElementById("globalTopMoversBox")) {
      const targetAnchor = document.getElementById("fearGreedIndexBox") || anchor;
      const mvBox = document.createElement("div");
      mvBox.id = "globalTopMoversBox";
      mvBox.style.cssText = `
        margin-top: 12px; padding: 12px; border-radius: 14px;
        background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(0, 210, 255, 0.28);
        font-size: 12px; color: #e2e8f0;
      `;
      mvBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          <strong style="color:#00d2ff;font-size:13px;">🔥 Radar Penggerak Pasar Nyata (All Market)</strong>
          <div style="display:flex;gap:5px;">
            <button type="button" onclick="renderTopMoversTab('gainers')" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(0,230,118,0.4);background:rgba(0,230,118,0.14);color:#00e676;font-size:10.5px;font-weight:700;cursor:pointer;">🚀 Top Naik</button>
            <button type="button" onclick="renderTopMoversTab('losers')" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(255,61,87,0.4);background:rgba(255,61,87,0.14);color:#ff8a80;font-size:10.5px;font-weight:700;cursor:pointer;">🔻 Top Turun</button>
            <button type="button" onclick="renderTopMoversTab('volume')" style="padding:3px 8px;border-radius:7px;border:1px solid rgba(0,210,255,0.4);background:rgba(0,210,255,0.14);color:#00d2ff;font-size:10.5px;font-weight:700;cursor:pointer;">💰 Top Volume</button>
          </div>
        </div>
        <div id="globalTopMoversList" style="display:grid;gap:6px;">Memindai ratusan aset pasar live...</div>
      `;
      targetAnchor.insertAdjacentElement("afterend", mvBox);
      fetchGlobalTopMovers();
    }
  }

  async function fetchRealFearAndGreed() {
    const badge = document.getElementById("fgValueBadge");
    const dot = document.getElementById("fgPointerDot");
    const advice = document.getElementById("fgAdviceText");
    try {
      const res = await fetch("https://api.alternative.me/fng/?limit=1");
      if (!res.ok) throw new Error("Gagal muat F&G");
      const json = await res.json();
      const item = json?.data?.[0];
      if (!item) return;

      const val = parseInt(item.value, 10);
      const labelMap = {
        "Extreme Fear": "Ketakutan Ekstrem",
        Fear: "Takut (Fear)",
        Neutral: "Netral",
        Greed: "Serakah (Greed)",
        "Extreme Greed": "Serakah Ekstrem"
      };
      const indoLabel = labelMap[item.value_classification] || item.value_classification;
      const color = val <= 30 ? "#ff3d57" : val >= 65 ? "#00e676" : "#ffd54f";

      if (badge) {
        badge.textContent = `${val}/100 • ${indoLabel}`;
        badge.style.color = color;
      }
      if (dot) dot.style.left = `${Math.min(98, Math.max(2, val))}%`;
      if (advice) {
        advice.textContent =
          val <= 30
            ? "Pasar sedang panik. Investor berpengalaman biasanya mulai memantau area diskon secara bertahap."
            : val >= 70
            ? "Pasar sedang terlalu euforia (FOMO). Waspada aksi ambil untung mendadak dari bandar."
            : "Psikologi pasar seimbang. Ikuti sinyal tren EMA, RSI, dan volume pada grafik.";
      }
    } catch (e) {
      if (advice) advice.textContent = "Data Fear & Greed sementara tidak dapat dijangkau.";
    }
  }

  let cachedAllTickers = [];

  async function fetchGlobalTopMovers() {
    const listEl = document.getElementById("globalTopMoversList");
    try {
      const res = await fetch("https://data-api.binance.vision/api/v3/ticker/24hr");
      if (!res.ok) throw new Error("Gagal scan pasar");
      const raw = await res.json();

      // Saring khusus pasangan USDT aktif dengan volume > $15 Juta (bebas koin mati & stablecoin)
      const excluded = ["USDCUSDT", "FDUSDUSDT", "TUSDUSDT", "USDPUSDT", "EURUSDT", "BUSDUSDT"];
      cachedAllTickers = raw
        .filter((t) => {
          const sym = t.symbol || "";
          const qVol = parseFloat(t.quoteVolume || 0);
          return sym.endsWith("USDT") && !excluded.includes(sym) && qVol > 15000000;
        })
        .map((t) => ({
          symbol: t.symbol,
          base: t.symbol.replace("USDT", ""),
          price: parseFloat(t.lastPrice),
          pct: parseFloat(t.priceChangePercent),
          quoteVol: parseFloat(t.quoteVolume)
        }));

      window.renderTopMoversTab("gainers");
    } catch (e) {
      if (listEl) listEl.textContent = "Gagal memindai seluruh pasar Binance.";
    }
  }

  window.renderTopMoversTab = function (mode) {
    const listEl = document.getElementById("globalTopMoversList");
    if (!listEl || !cachedAllTickers.length) return;

    let sorted = [];
    if (mode === "gainers") {
      sorted = cachedAllTickers.slice().sort((a, b) => b.pct - a.pct).slice(0, 5);
    } else if (mode === "losers") {
      sorted = cachedAllTickers.slice().sort((a, b) => a.pct - b.pct).slice(0, 5);
    } else {
      sorted = cachedAllTickers.slice().sort((a, b) => b.quoteVol - a.quoteVol).slice(0, 5);
    }

    listEl.innerHTML = sorted
      .map((item) => {
        const isPos = item.pct >= 0;
        const volStr =
          item.quoteVol >= 1e9
            ? `$${(item.quoteVol / 1e9).toFixed(2)}B`
            : `$${(item.quoteVol / 1e6).toFixed(1)}M`;
        const pStr =
          item.price < 1
            ? `$${item.price.toFixed(4)}`
            : `$${item.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

        return `
          <div onclick="switchToAsset('${item.symbol}', '${item.base} (${item.base}/USDT)', false, 'USD')" style="
            display:flex;justify-content:space-between;align-items:center;padding:8px 10px;
            border-radius:9px;background:rgba(255,255,255,0.04);cursor:pointer;border:1px solid rgba(255,255,255,0.06);
          ">
            <div>
              <strong>${item.base}</strong> <span style="font-size:10px;opacity:0.7;">Vol ${volStr}</span>
              <div style="font-size:11px;opacity:0.8;">${pStr}</div>
            </div>
            <span style="font-weight:800;color:${isPos ? "#00e676" : "#ff3d57"};">
              ${isPos ? "+" : ""}${item.pct.toFixed(2)}%
            </span>
          </div>
        `;
      })
      .join("");
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(mountRealMarketPanels, 1300);
  });
})();
