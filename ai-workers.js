/* ==========================================================================
   RadarAI — ai-workers.js (Silent Background Sync — Hemat Kuota & Anti-Bentrok)
   1. Rekonsiliasi lilin >= 1m (TIDAK mencampur 1m ke grafik 1s!)
   2. Pemindai kenaikan aset latar belakang (batch kecil 3 aset / 45 detik)
   ========================================================================== */

(function () {
  if (window.__radarSilentWorkersStarted) return;
  window.__radarSilentWorkersStarted = true;

  const ANNOUNCED_KEY = "radarai_rising_announced_v2";
  let syncBusy = false;
  let scoutBusy = false;
  let scoutCursor = 0;

  function escWorkerHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (ch) => {
      const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
      return map[ch] || ch;
    });
  }

  function loadAnnouncedSet() {
    try {
      const arr = JSON.parse(sessionStorage.getItem(ANNOUNCED_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveAnnouncedSet(setObj) {
    try {
      sessionStorage.setItem(ANNOUNCED_KEY, JSON.stringify(Array.from(setObj).slice(-40)));
    } catch {}
  }

  const announcedRisingAssets = loadAnnouncedSet();

  window.__resetRisingScannerCache = function () {
    announcedRisingAssets.clear();
    saveAnnouncedSet(announcedRisingAssets);
  };

  function isIdxOpenNowWib() {
    const wib = new Date(Date.now() + 7 * 3600 * 1000);
    const day = wib.getUTCDay();
    const min = wib.getUTCHours() * 60 + wib.getUTCMinutes();
    if (day === 0 || day === 6) return false;
    if (day === 5) return (min >= 9 * 60 && min <= 11 * 60 + 30) || (min >= 14 * 60 && min <= 16 * 60 + 15);
    return (min >= 9 * 60 && min <= 12 * 60) || (min >= 13 * 60 + 30 && min <= 16 * 60 + 15);
  }

  function getThresholdForCategory(cat) {
    if (typeof window.getGainAlertThresholds === "function") {
      const cfg = window.getGainAlertThresholds();
      if (cat === "stock") return Number(cfg.stock) || 0.5;
      if (cat === "commodity") return Number(cfg.commodity) || 0.3;
      if (cat === "forex") return Number(cfg.forex) || 0.3;
      return Number(cfg.crypto) || 1.0;
    }
    return cat === "stock" ? 0.5 : cat === "crypto" ? 1.0 : 0.3;
  }

  // ========================================================================
  // TUGAS 1: REKONSILIASI LILIN SERVER (HANYA >= 1m, ANTI-TIMPA 1s)
  // ========================================================================
  async function syncOfficialCandlesWithBroker() {
    if (document.hidden || syncBusy) return;
    if (typeof state === "undefined" || !Array.isArray(state.lastCandles) || state.lastCandles.length < 5) {
      return;
    }

    const activeSym = state.symbol;
    const activeTf = String(state.timeframe || "1m").toLowerCase();

    // Jangan pernah mencampur lilin 1m ke timeframe 1s!
    if (activeTf === "1s") return;

    // Lewati polling saham IDX saat jam bursa tutup / jeda siang
    if ((activeSym.endsWith(".JK") || activeSym === "^JKSE") && !isIdxOpenNowWib()) return;

    syncBusy = true;
    try {
      const binancePair = activeSym.endsWith("USDT")
        ? activeSym
        : activeSym === "GC=F"
        ? "PAXGUSDT"
        : null;

      if (binancePair) {
        const validTf = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"].includes(activeTf) ? activeTf : "1m";
        const url = `https://data-api.binance.vision/api/v3/klines?symbol=${binancePair}&interval=${validTf}&limit=4`;
        const res = await fetch(url, { cache: "no-store" });
        if (res.ok && state.symbol === activeSym && state.timeframe === activeTf) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows.length >= 2) {
            let chartNeedsFullRefresh = false;

            for (const r of rows) {
              const tSec = Math.floor(Number(r[0]) / 1000);
              const o = parseFloat(r[1]);
              const h = parseFloat(r[2]);
              const l = parseFloat(r[3]);
              const c = parseFloat(r[4]);
              const v = parseFloat(r[5]);
              if (!Number.isFinite(tSec) || !Number.isFinite(c) || c <= 0) continue;

              const existingIdx = state.lastCandles.findIndex((item) => item.time === tSec);
              if (existingIdx >= 0) {
                const prevItem = state.lastCandles[existingIdx];
                if (prevItem.open !== o || prevItem.high !== h || prevItem.low !== l || prevItem.close !== c) {
                  state.lastCandles[existingIdx] = { time: tSec, open: o, high: h, low: l, close: c, volume: v };
                  if (existingIdx < state.lastCandles.length - 1) chartNeedsFullRefresh = true;
                }
              } else if (tSec > state.lastCandles[state.lastCandles.length - 1].time) {
                state.lastCandles.push({ time: tSec, open: o, high: h, low: l, close: c, volume: v });
                chartNeedsFullRefresh = true;
              }
            }

            if (chartNeedsFullRefresh && typeof syncAllChartSeriesData === "function") {
              syncAllChartSeriesData(state.lastCandles);
              if (typeof renderChartOverlays === "function") renderChartOverlays(state.lastCandles);
            }
          }
        }
        return;
      }

      const res = await fetch(
        `/api/stock?symbol=${encodeURIComponent(activeSym)}&interval=${encodeURIComponent(activeTf)}`
      );
      if (res.ok && state.symbol === activeSym && state.timeframe === activeTf) {
        const json = await res.json();
        const liveP = Number(json?.price || json?.regularMarketPrice);
        const serverCandles = Array.isArray(json?.candles) ? json.candles : [];

        if (serverCandles.length >= 2) {
          let updated = false;
          for (const sc of serverCandles.slice(-3)) {
            const idx = state.lastCandles.findIndex((item) => item.time === sc.time);
            if (idx >= 0) {
              const cur = state.lastCandles[idx];
              if (cur.close !== sc.close || cur.high !== sc.high || cur.low !== sc.low) {
                state.lastCandles[idx] = { ...sc };
                updated = true;
              }
            } else if (sc.time > state.lastCandles[state.lastCandles.length - 1].time) {
              state.lastCandles.push({ ...sc });
              updated = true;
            }
          }
          if (updated && typeof syncAllChartSeriesData === "function") {
            syncAllChartSeriesData(state.lastCandles);
            if (typeof renderChartOverlays === "function") renderChartOverlays(state.lastCandles);
          }
        }

        if (liveP > 0 && typeof applyIncomingLiveTick === "function") {
          applyIncomingLiveTick(liveP);
        }
      }
    } catch {} finally {
      syncBusy = false;
    }
  }

  // ========================================================================
  // TUGAS 2: PEMINDAI KENAIKAN HARIAN (HEMAT KUOTA & ANTI-KEDIP DOM)
  // ========================================================================
  async function scanRisingStocksAndTradingSilent() {
    if (document.hidden || scoutBusy) return;
    if (typeof fetchUniversalCandles !== "function") return;

    scoutBusy = true;
    const pool = [
      { symbol: "BBCA.JK", code: "BBCA", label: "Saham Bank BCA", cat: "stock", cur: "IDR" },
      { symbol: "BBRI.JK", code: "BBRI", label: "Saham Bank BRI", cat: "stock", cur: "IDR" },
      { symbol: "BMRI.JK", code: "BMRI", label: "Saham Bank Mandiri", cat: "stock", cur: "IDR" },
      { symbol: "TLKM.JK", code: "TLKM", label: "Saham Telkom", cat: "stock", cur: "IDR" },
      { symbol: "ASII.JK", code: "ASII", label: "Saham Astra", cat: "stock", cur: "IDR" },
      { symbol: "ANTM.JK", code: "ANTM", label: "Saham Aneka Tambang", cat: "stock", cur: "IDR" },
      { symbol: "ICBP.JK", code: "ICBP", label: "Saham Indofood CBP", cat: "stock", cur: "IDR" },
      { symbol: "PTBA.JK", code: "PTBA", label: "Saham Bukit Asam", cat: "stock", cur: "IDR" },
      { symbol: "NVDA", code: "NVDA", label: "Saham NVIDIA", cat: "stock", cur: "USD" },
      { symbol: "AAPL", code: "AAPL", label: "Saham Apple", cat: "stock", cur: "USD" },
      { symbol: "GC=F", code: "XAUUSD", label: "Emas (PAXG Proxy)", cat: "commodity", cur: "USD" },
      { symbol: "BTCUSDT", code: "BTCUSDT", label: "Bitcoin", cat: "crypto", cur: "USD" },
      { symbol: "ETHUSDT", code: "ETHUSDT", label: "Ethereum", cat: "crypto", cur: "USD" },
      { symbol: "SOLUSDT", code: "SOLUSDT", label: "Solana", cat: "crypto", cur: "USD" },
      { symbol: "XRPUSDT", code: "XRPUSDT", label: "Ripple (XRP)", cat: "crypto", cur: "USD" },
      { symbol: "EURUSD=X", code: "EURUSD", label: "Euro Dolar", cat: "forex", cur: "USD" },
    ];

    try {
      const idxOpen = isIdxOpenNowWib();
      const batch = [];
      let guard = 0;
      while (batch.length < 3 && guard < pool.length) {
        const candidate = pool[scoutCursor % pool.length];
        scoutCursor = (scoutCursor + 1) % pool.length;
        guard++;
        if (candidate.symbol.endsWith(".JK") && !idxOpen) continue;
        batch.push(candidate);
      }

      let bestRising = null;
      let anyBoardChanged = false;

      for (const item of batch) {
        const data = await fetchUniversalCandles(item.symbol, "1d").catch(() => null);
        if (!data || !data.price || data.price <= 0) continue;

        if (typeof allLoadedBoardRows !== "undefined" && Array.isArray(allLoadedBoardRows)) {
          const row = allLoadedBoardRows.find((r) => r.symbol === item.symbol);
          if (row && (row.price !== data.price || row.chg !== data.changePct)) {
            row.price = data.price;
            row.chg = data.changePct;
            anyBoardChanged = true;
          }
        }

        const minGain = getThresholdForCategory(item.cat);
        if (data.changePct >= minGain && !announcedRisingAssets.has(item.symbol)) {
          if (!bestRising || data.changePct > bestRising.changePct) {
            bestRising = { ...item, price: data.price, changePct: data.changePct, minGain };
          }
        }
      }

      if (anyBoardChanged && typeof renderBrokerQuotesRows === "function") {
        renderBrokerQuotesRows();
      }

      if (bestRising && typeof window.showRadarToast === "function") {
        announcedRisingAssets.add(bestRising.symbol);
        saveAnnouncedSet(announcedRisingAssets);

        const userName = escWorkerHtml((typeof state !== "undefined" && state.userName) || "Trader");
        const priceStr =
          typeof fmtPrice === "function"
            ? fmtPrice(bestRising.price, bestRising.cat === "stock", bestRising.cur, bestRising.symbol)
            : typeof formatAssetPrice === "function"
            ? formatAssetPrice(bestRising.price, bestRising.cur)
            : String(bestRising.price);
        const jenis = bestRising.cat === "stock" ? "saham" : "aset";

        window.showRadarToast(
          `📈 Kenaikan Harian (≥${bestRising.minGain}%) • ${bestRising.label}`,
          `Halo <strong>${userName}</strong>, ${jenis} <strong>${escWorkerHtml(bestRising.label)} (${escWorkerHtml(bestRising.code)})</strong> tercatat naik <strong style="color:#34d399;">+${bestRising.changePct.toFixed(2)}%</strong> ke harga <strong>${escWorkerHtml(priceStr)}</strong>.`,
          6500
        );
      }
    } catch {} finally {
      scoutBusy = false;
    }
  }

  async function refreshMarketNewsSilent() {
    if (document.hidden) return;
    if (typeof loadAllMarketIntelData === "function") {
      await loadAllMarketIntelData();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    setInterval(syncOfficialCandlesWithBroker, 25000);
    setTimeout(scanRisingStocksAndTradingSilent, 15000);
    setInterval(scanRisingStocksAndTradingSilent, 45000);
    setInterval(refreshMarketNewsSilent, 300000);
  });
})();