/* ==========================================================================
   RadarAI — ai-workers.js (Silent Autonomous Background Engine)
   1. Menyamakan Pembuatan Lilin & Jam Candle dengan Server Resmi (UTC+0)
   2. Memindai Saham Perusahaan & Aset Trading yang Naik Melewati Batas Persen
   (Berjalan 100% di latar belakang tanpa menampilkan UI pekerja AI ke pengguna)
   ========================================================================== */

(function () {
  if (window.__radarSilentWorkersStarted) return;
  window.__radarSilentWorkersStarted = true;

  const announcedRisingAssets = new Set();
  let syncBusy = false;
  let scoutBusy = false;
  let scoutCursor = 0;

  window.__resetRisingScannerCache = function () {
    announcedRisingAssets.clear();
  };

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
  // TUGAS 1: MENYAMAKAN GRAFIK & PEMBUATAN LILIN DENGAN SERVER RESMI
  // ========================================================================
  async function syncOfficialCandlesWithBroker() {
    if (document.hidden || syncBusy) return;
    if (typeof state === "undefined" || !Array.isArray(state.lastCandles) || state.lastCandles.length < 5) {
      return;
    }

    syncBusy = true;
    const activeSym = state.symbol;
    const activeTf = state.timeframe;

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

            const latestBar = state.lastCandles[state.lastCandles.length - 1];
            if (chartNeedsFullRefresh && typeof syncAllChartSeriesData === "function") {
              syncAllChartSeriesData(state.lastCandles);
              if (typeof renderChartOverlays === "function") renderChartOverlays(state.lastCandles);
            }

            if (typeof applyIncomingLiveTick === "function" && latestBar) {
              applyIncomingLiveTick(
                latestBar.close,
                latestBar.time,
                latestBar.open,
                latestBar.high,
                latestBar.low,
                latestBar.volume
              );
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
        const liveP = Number(json?.price || json?.livePrice);
        const serverCandles = Array.isArray(json?.candles) ? json.candles : [];

        if (serverCandles.length >= 2) {
          const serverLast = serverCandles[serverCandles.length - 1];
          const localLast = state.lastCandles[state.lastCandles.length - 1];

          if (serverLast.time >= localLast.time) {
            if (serverLast.time === localLast.time) {
              state.lastCandles[state.lastCandles.length - 1] = {
                ...serverLast,
                close: liveP > 0 ? liveP : serverLast.close,
              };
            } else {
              state.lastCandles.push({
                ...serverLast,
                close: liveP > 0 ? liveP : serverLast.close,
              });
              if (typeof syncAllChartSeriesData === "function") {
                syncAllChartSeriesData(state.lastCandles);
              }
            }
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
  // TUGAS 2: PEMINDAI SAHAM PERUSAHAAN & TRADING YANG NAIK DI LATAR BELAKANG
  // ========================================================================
  async function scanRisingStocksAndTradingSilent() {
    if (document.hidden || scoutBusy) return;
    if (typeof fetchUniversalCandles !== "function") return;

    scoutBusy = true;
    const pool = [
      { symbol: "BBCA.JK", code: "BBCA", label: "Saham Bank BCA", cat: "stock", cur: "IDR" },
      { symbol: "BBRI.JK", code: "BBRI", label: "Saham Bank BRI", cat: "stock", cur: "IDR" },
      { symbol: "BMRI.JK", code: "BMRI", label: "Saham Bank Mandiri", cat: "stock", cur: "IDR" },
      { symbol: "BBNI.JK", code: "BBNI", label: "Saham Bank BNI", cat: "stock", cur: "IDR" },
      { symbol: "TLKM.JK", code: "TLKM", label: "Saham Telkom", cat: "stock", cur: "IDR" },
      { symbol: "ASII.JK", code: "ASII", label: "Saham Astra", cat: "stock", cur: "IDR" },
      { symbol: "ANTM.JK", code: "ANTM", label: "Saham Aneka Tambang", cat: "stock", cur: "IDR" },
      { symbol: "ADRO.JK", code: "ADRO", label: "Saham Alamtri", cat: "stock", cur: "IDR" },
      { symbol: "ICBP.JK", code: "ICBP", label: "Saham Indofood CBP", cat: "stock", cur: "IDR" },
      { symbol: "INDF.JK", code: "INDF", label: "Saham Indofood", cat: "stock", cur: "IDR" },
      { symbol: "PTBA.JK", code: "PTBA", label: "Saham Bukit Asam", cat: "stock", cur: "IDR" },
      { symbol: "MDKA.JK", code: "MDKA", label: "Saham Merdeka Copper", cat: "stock", cur: "IDR" },
      { symbol: "NVDA", code: "NVDA", label: "Saham NVIDIA", cat: "stock", cur: "USD" },
      { symbol: "AAPL", code: "AAPL", label: "Saham Apple", cat: "stock", cur: "USD" },
      { symbol: "GC=F", code: "XAUUSD", label: "Emas Dunia", cat: "commodity", cur: "USD" },
      { symbol: "BTCUSDT", code: "BTCUSDT", label: "Bitcoin", cat: "crypto", cur: "USD" },
      { symbol: "ETHUSDT", code: "ETHUSDT", label: "Ethereum", cat: "crypto", cur: "USD" },
      { symbol: "SOLUSDT", code: "SOLUSDT", label: "Solana", cat: "crypto", cur: "USD" },
      { symbol: "XRPUSDT", code: "XRPUSDT", label: "Ripple (XRP)", cat: "crypto", cur: "USD" },
      { symbol: "DOGEUSDT", code: "DOGEUSDT", label: "Dogecoin", cat: "crypto", cur: "USD" },
      { symbol: "EURUSD=X", code: "EURUSD", label: "Euro Dolar", cat: "forex", cur: "USD" },
    ];

    try {
      const batch = [];
      for (let i = 0; i < 4; i++) {
        batch.push(pool[(scoutCursor + i) % pool.length]);
      }
      scoutCursor = (scoutCursor + 4) % pool.length;

      let bestRising = null;

      for (const item of batch) {
        const data = await fetchUniversalCandles(item.symbol, "1d").catch(() => null);
        if (!data || !data.price || data.price <= 0) continue;

        if (typeof allLoadedBoardRows !== "undefined" && Array.isArray(allLoadedBoardRows)) {
          const row = allLoadedBoardRows.find((r) => r.symbol === item.symbol);
          if (row) {
            row.price = data.price;
            row.chg = data.changePct;
          }
        }

        const minGain = getThresholdForCategory(item.cat);
        if (data.changePct >= minGain && !announcedRisingAssets.has(item.symbol)) {
          if (!bestRising || data.changePct > bestRising.changePct) {
            bestRising = { ...item, price: data.price, changePct: data.changePct, minGain };
          }
        }
      }

      if (typeof renderBrokerQuotesRows === "function") renderBrokerQuotesRows();
      if (typeof renderMarketIntelContent === "function") renderMarketIntelContent();

      if (bestRising && typeof window.showRadarToast === "function") {
        announcedRisingAssets.add(bestRising.symbol);
        const userName = (typeof state !== "undefined" && state.userName) || "Trader";
        const priceStr =
          typeof formatAssetPrice === "function"
            ? formatAssetPrice(bestRising.price, bestRising.cur)
            : bestRising.price;
        const jenis = bestRising.cat === "stock" ? "saham perusahaan" : "aset trading";

        window.showRadarToast(
          `📈 Info Kenaikan (≥${bestRising.minGain}%) • ${bestRising.label}`,
          `Halo <strong>${userName}</strong>, ${jenis} <strong>${bestRising.label} (${bestRising.code})</strong> terpantau naik <strong style="color:#34d399;">+${bestRising.changePct.toFixed(2)}%</strong> ke harga <strong>${priceStr}</strong>.`,
          true,
          bestRising.symbol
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
    setInterval(syncOfficialCandlesWithBroker, 2000);
    setTimeout(scanRisingStocksAndTradingSilent, 7000);
    setInterval(scanRisingStocksAndTradingSilent, 18000);
    setInterval(refreshMarketNewsSilent, 90000);
  });
})();