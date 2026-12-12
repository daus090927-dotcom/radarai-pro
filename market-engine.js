/* ==========================================================================
   RadarAI — market-engine.js
   Mesin Grafik Candlestick Universal (Emas, Forex, Indeks, Saham) & Live P&L
   ========================================================================== */

(function () {
  let uniChart = null;
  let uniCandleSeries = null;
  let uniEmaSeries = null;
  let uniResizeObserver = null;
  let currentAssetState = {
    symbol: "GC=F",
    name: "XAU/USD (Emas Dunia)",
    cat: "commodity",
    currency: "USD",
    tf: "4h",
  };

  const SYMBOL_LOOKUP = {
    XAUUSD: { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", currency: "USD" },
    "XAU/USD": { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", currency: "USD" },
    EMAS: { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", currency: "USD" },
    GOLD: { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", cat: "commodity", currency: "USD" },
    XAGUSD: { symbol: "SI=F", name: "XAG/USD (Perak Dunia)", cat: "commodity", currency: "USD" },
    PERAK: { symbol: "SI=F", name: "XAG/USD (Perak Dunia)", cat: "commodity", currency: "USD" },
    USOIL: { symbol: "CL=F", name: "USOIL (Minyak WTI)", cat: "commodity", currency: "USD" },
    MINYAK: { symbol: "CL=F", name: "USOIL (Minyak WTI)", cat: "commodity", currency: "USD" },
    EURUSD: { symbol: "EURUSD=X", name: "EUR/USD (Euro / US Dollar)", cat: "forex", currency: "USD" },
    "EUR/USD": { symbol: "EURUSD=X", name: "EUR/USD (Euro / US Dollar)", cat: "forex", currency: "USD" },
    GBPUSD: { symbol: "GBPUSD=X", name: "GBP/USD (Pound / US Dollar)", cat: "forex", currency: "USD" },
    "GBP/USD": { symbol: "GBPUSD=X", name: "GBP/USD (Pound / US Dollar)", cat: "forex", currency: "USD" },
    USDJPY: { symbol: "USDJPY=X", name: "USD/JPY (US Dollar / Yen)", cat: "forex", currency: "JPY" },
    "USD/JPY": { symbol: "USDJPY=X", name: "USD/JPY (US Dollar / Yen)", cat: "forex", currency: "JPY" },
    USDIDR: { symbol: "USDIDR=X", name: "USD/IDR (Dolar / Rupiah)", cat: "forex", currency: "IDR" },
    "USD/IDR": { symbol: "USDIDR=X", name: "USD/IDR (Dolar / Rupiah)", cat: "forex", currency: "IDR" },
    AUDUSD: { symbol: "AUDUSD=X", name: "AUD/USD (Aussie / US Dollar)", cat: "forex", currency: "USD" },
    IHSG: { symbol: "^JKSE", name: "IHSG (Indeks Harga Saham Gabungan)", cat: "index", currency: "IDR" },
    NASDAQ: { symbol: "^IXIC", name: "NASDAQ 100 / Tech Index", cat: "index", currency: "USD" },
    SP500: { symbol: "SPY", name: "S&P 500 Index (SPY)", cat: "index", currency: "USD" },
    "S&P 500": { symbol: "SPY", name: "S&P 500 Index (SPY)", cat: "index", currency: "USD" },
  };

  function resolveUserSearch(rawInput) {
    const clean = String(rawInput || "").trim().toUpperCase();
    if (!clean) return null;
    if (SYMBOL_LOOKUP[clean]) return SYMBOL_LOOKUP[clean];

    // Kripto (BTC, ETH, SOL, XRP, DOGE, ADA, BNB, dll.)
    const cryptoList = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "BNB", "AVAX", "LINK", "DOT", "SUI", "PEPE"]);
    if (clean.endsWith("USDT")) {
      const base = clean.replace("USDT", "");
      return { symbol: clean, name: `${base}/USD (${base})`, cat: "crypto", currency: "USD" };
    }
    if (cryptoList.has(clean)) {
      return { symbol: `${clean}USDT`, name: `${clean}/USD (${clean})`, cat: "crypto", currency: "USD" };
    }

    // Pasangan Forex 6 huruf (misal EURJPY, NZDUSD, USDCAD)
    if (/^[A-Z]{6}$/.test(clean)) {
      const base = clean.slice(0, 3);
      const quote = clean.slice(3, 6);
      return {
        symbol: `${clean}=X`,
        name: `${base}/${quote} (Forex)`,
        cat: "forex",
        currency: quote === "JPY" ? "JPY" : quote === "IDR" ? "IDR" : "USD",
      };
    }

    // Saham Indonesia 4 huruf (ASII, GOTO, BMRI, BBNI, ADRO, UNVR, dll.)
    if (/^[A-Z]{4}$/.test(clean)) {
      return { symbol: `${clean}.JK`, name: `Saham ${clean} (IDX)`, cat: "stock", currency: "IDR" };
    }

    return { symbol: clean, name: clean, cat: "stock", currency: clean.endsWith(".JK") ? "IDR" : "USD" };
  }

  function formatPriceByCurrency(val, cur) {
    if (!Number.isFinite(val) || val <= 0) return "-";
    if (cur === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
    if (cur === "JPY") return `¥${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const dec = val < 10 ? 4 : 2;
    return `$${val.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
  }

  function calcEmaSeries(candles, period = 20) {
    if (!candles.length) return [];
    const k = 2 / (period + 1);
    let ema = candles[0].close;
    return candles.map((c, idx) => {
      if (idx > 0) ema = c.close * k + ema * (1 - k);
      return { time: c.time, value: +ema.toFixed(6) };
    });
  }

  function normalizeCandles(rawList) {
    const seen = new Set();
    const clean = [];
    for (const item of rawList || []) {
      const t = Math.floor(Number(item.time));
      const o = Number(item.open);
      const h = Number(item.high);
      const l = Number(item.low);
      const c = Number(item.close);
      if (!Number.isFinite(t) || !Number.isFinite(o) || !Number.isFinite(c) || o <= 0 || c <= 0) continue;
      if (seen.has(t)) continue;
      seen.add(t);
      clean.push({
        time: t,
        open: o,
        high: Number.isFinite(h) && h > 0 ? Math.max(h, o, c) : Math.max(o, c),
        low: Number.isFinite(l) && l > 0 ? Math.min(l, o, c) : Math.min(o, c),
        close: c,
      });
    }
    clean.sort((a, b) => a.time - b.time);
    return clean;
  }

  /* ========================================================================
     1. PENGAMBIL DATA MULTI-SUMBER (SERVER TWELVE DATA + DIRECT BROWSER)
     ======================================================================== */
  async function loadUniversalMarketData(symbol, tf) {
    // A. Kripto (*USDT) -> Binance Vision Mirror
    if (symbol.endsWith("USDT")) {
      try {
        const res = await fetch(
          `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${tf}&limit=120`
        );
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length >= 5) {
          const candles = normalizeCandles(
            rows.map((r) => ({
              time: Math.floor(Number(r[0]) / 1000),
              open: parseFloat(r[1]),
              high: parseFloat(r[2]),
              low: parseFloat(r[3]),
              close: parseFloat(r[4]),
            }))
          );
          const last = candles[candles.length - 1].close;
          const prev = candles[candles.length - 2].close;
          return {
            price: last,
            changePct: +(((last - prev) / prev) * 100).toFixed(2),
            source: "Live Crypto",
            candles,
          };
        }
      } catch {}
    }

    // B. Server Backend (/api/stock -> Twelve Data + Yahoo + Stooq + ECB)
    try {
      const res = await fetch(`/api/stock?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(tf)}`);
      const json = await res.json();
      if (json?.ok && Array.isArray(json.candles) && json.candles.length >= 4) {
        const candles = normalizeCandles(json.candles);
        if (candles.length >= 4) {
          const last = Number(json.price) || candles[candles.length - 1].close;
          return {
            price: last,
            changePct: Number(json.changePercent) || 0,
            source: json.source || "Twelve Data Live",
            candles,
          };
        }
      }
    } catch {}

    // C. Fallback Direct Browser untuk Emas (XAU/USD via PAXGUSDT 24/7)
    if (symbol === "GC=F") {
      try {
        const res = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=${tf}&limit=120`);
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length >= 5) {
          const candles = normalizeCandles(
            rows.map((r) => ({
              time: Math.floor(Number(r[0]) / 1000),
              open: parseFloat(r[1]),
              high: parseFloat(r[2]),
              low: parseFloat(r[3]),
              close: parseFloat(r[4]),
            }))
          );
          const last = candles[candles.length - 1].close;
          const prev = candles[candles.length - 2].close;
          return {
            price: last,
            changePct: +(((last - prev) / prev) * 100).toFixed(2),
            source: "Live Bullion XAU",
            candles,
          };
        }
      } catch {}
    }

    // D. Fallback Direct Browser untuk Semua Forex (Frankfurter ECB + Open ExchangeRate)
    if (symbol.endsWith("=X")) {
      try {
        const pair = symbol.replace("=X", "");
        const base = pair.slice(0, 3);
        const quote = pair.slice(3, 6);
        const end = new Date();
        const start = new Date(Date.now() - 120 * 86400 * 1000);
        const fmt = (d) => d.toISOString().slice(0, 10);

        const [histRes, spotRes] = await Promise.allSettled([
          fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${base}&to=${quote}`),
          fetch(`https://open.er-api.com/v6/latest/${base}`),
        ]);

        const rawCandles = [];
        let prevVal = null;
        if (histRes.status === "fulfilled" && histRes.value.ok) {
          const hJson = await histRes.value.json();
          const rates = hJson?.rates || {};
          for (const dt of Object.keys(rates).sort()) {
            const val = Number(rates[dt]?.[quote]);
            if (!Number.isFinite(val) || val <= 0) continue;
            const o = prevVal || val;
            rawCandles.push({
              time: Math.floor(new Date(`${dt}T00:00:00Z`).getTime() / 1000),
              open: o,
              high: Math.max(o, val) * 1.0012,
              low: Math.min(o, val) * 0.9988,
              close: val,
            });
            prevVal = val;
          }
        }

        let liveSpot = rawCandles.length ? rawCandles[rawCandles.length - 1].close : 0;
        if (spotRes.status === "fulfilled" && spotRes.value.ok) {
          const sJson = await spotRes.value.json();
          const r = Number(sJson?.rates?.[quote]);
          if (Number.isFinite(r) && r > 0) {
            liveSpot = r;
            if (rawCandles.length) rawCandles[rawCandles.length - 1].close = r;
          }
        }

        const candles = normalizeCandles(rawCandles);
        if (candles.length >= 4 && liveSpot > 0) {
          const prev = candles[candles.length - 2].close;
          return {
            price: liveSpot,
            changePct: +(((liveSpot - prev) / prev) * 100).toFixed(2),
            source: "Live Forex FX",
            candles,
          };
        }
      } catch {}
    }

    return null;
  }

  /* ========================================================================
     2. RENDER KANVAS GRAFIK CANDLESTICK UNIVERSAL (ANTI-KOSONG)
     ======================================================================== */
  function renderUniversalChartCanvas(symbol, candles) {
    const legacyChartEl = document.getElementById("tv-chart");
    const uniChartEl = document.getElementById("universal-live-chart");
    if (!legacyChartEl || !uniChartEl) return;

    // Kripto tetap memakai grafik real-time bawaan #tv-chart
    if (symbol.endsWith("USDT")) {
      uniChartEl.style.display = "none";
      legacyChartEl.style.display = "block";
      return;
    }

    // Semua aset lain (Emas, Perak, Minyak, Forex, Indeks, Saham IDX) memakai #universal-live-chart
    legacyChartEl.style.display = "none";
    uniChartEl.style.display = "block";

    if (!window.LightweightCharts) return;

    if (!uniChart) {
      const width = uniChartEl.clientWidth || 340;
      const height = window.innerWidth < 768 ? 270 : 360;
      uniChart = window.LightweightCharts.createChart(uniChartEl, {
        width,
        height,
        layout: {
          background: { type: "solid", color: "#080c19" },
          textColor: "#94a3b8",
          fontFamily: "'Plus Jakarta Sans', sans-serif",
        },
        grid: {
          vertLines: { color: "rgba(129, 140, 248, 0.08)" },
          horzLines: { color: "rgba(129, 140, 248, 0.08)" },
        },
        crosshair: { mode: 1 },
        rightPriceScale: { borderColor: "rgba(129, 140, 248, 0.22)" },
        timeScale: { borderColor: "rgba(129, 140, 248, 0.22)", timeVisible: true },
      });

      uniCandleSeries = uniChart.addCandlestickSeries({
        upColor: "#10b981",
        downColor: "#f43f5e",
        borderVisible: false,
        wickUpColor: "#10b981",
        wickDownColor: "#f43f5e",
      });

      uniEmaSeries = uniChart.addLineSeries({
        color: "#60a5fa",
        lineWidth: 2,
        priceLineVisible: false,
      });

      if ("ResizeObserver" in window) {
        uniResizeObserver = new ResizeObserver(() => {
          if (uniChart && uniChartEl.clientWidth > 0) {
            uniChart.applyOptions({
              width: uniChartEl.clientWidth,
              height: window.innerWidth < 768 ? 270 : 360,
            });
          }
        });
        uniResizeObserver.observe(uniChartEl);
      }
    }

    uniCandleSeries.setData(candles);
    uniEmaSeries.setData(calcEmaSeries(candles, 20));
    uniChart.timeScale().fitContent();
  }

  /* ========================================================================
     3. SINKRONISASI LENGKAP: GRAFIK + HARGA + SINYAL + POSISI BELI/JUAL
     ======================================================================== */
  async function refreshUniversalEngine() {
    const activePill = document.querySelector(".asset-pill.active");
    if (activePill) {
      currentAssetState.symbol = activePill.dataset.symbol || currentAssetState.symbol;
      currentAssetState.name = activePill.dataset.name || currentAssetState.name;
      currentAssetState.cat = activePill.dataset.cat || currentAssetState.cat;
      currentAssetState.currency = activePill.dataset.currency || currentAssetState.currency;
    }
    const activeTfBtn = document.querySelector(".tf-btn.active");
    if (activeTfBtn) {
      currentAssetState.tf = activeTfBtn.dataset.tf || "4h";
    }

    const { symbol, name, currency, tf } = currentAssetState;
    const titleEl = document.getElementById("activeAssetName");
    if (titleEl) titleEl.textContent = name;

    const data = await loadUniversalMarketData(symbol, tf);
    if (!data || !data.candles?.length) return;

    // 1. Gambar grafik candlestick
    renderUniversalChartCanvas(symbol, data.candles);

    // 2. Perbarui harga & status live
    window.latestLiveNumericPrice = data.price;
    const priceFmt = formatPriceByCurrency(data.price, currency);
    const sign = data.changePct >= 0 ? "+" : "";
    const chgFmt = `${sign}${data.changePct}%`;

    if (typeof window.lockedLiveDisplay === "object") {
      window.lockedLiveDisplay = {
        active: true,
        price: priceFmt,
        change: chgFmt,
        positive: data.changePct >= 0,
        badge: `● ${data.source}`,
      };
    }

    const badge = document.getElementById("apiStatusBadge");
    const priceEl = document.getElementById("livePrice");
    const changeEl = document.getElementById("priceChange");
    if (badge) {
      badge.textContent = `● ${data.source}`;
      badge.className = "status-badge live";
    }
    if (priceEl) priceEl.textContent = priceFmt;
    if (changeEl) {
      changeEl.textContent = chgFmt;
      changeEl.className = `change-pill ${data.changePct >= 0 ? "positive" : "negative"}`;
    }

    // 3. Hitung Entry, Take Profit, Stop Loss & Kesimpulan
    const recent = data.candles.slice(-15);
    let trSum = 0;
    for (let i = 1; i < recent.length; i++) {
      trSum += Math.max(
        recent[i].high - recent[i].low,
        Math.abs(recent[i].high - recent[i - 1].close),
        Math.abs(recent[i].low - recent[i - 1].close)
      );
    }
    const atr = trSum / Math.max(recent.length - 1, 1);
    const sup = Math.min(...recent.map((c) => c.low));
    const resLevel = Math.max(...recent.map((c) => c.high));
    const isBull = data.price >= (sup + resLevel) / 2;

    const entryFmt = formatPriceByCurrency(data.price, currency);
    const tpFmt = formatPriceByCurrency(isBull ? data.price + atr * 2.1 : data.price - atr * 2.1, currency);
    const slFmt = formatPriceByCurrency(isBull ? data.price - atr * 1.1 : data.price + atr * 1.1, currency);

    const qaEntry = document.getElementById("qaEntryText");
    const qaTgt = document.getElementById("qaTargetText");
    const qaSup = document.getElementById("qaSupportText");
    const qaTrend = document.getElementById("qaTrendText");
    const dirBadge = document.getElementById("signalDirectionBadge");
    const plainBox = document.getElementById("easyPlainVerdict");

    if (qaEntry) qaEntry.textContent = entryFmt;
    if (qaTgt) qaTgt.textContent = tpFmt;
    if (qaSup) qaSup.textContent = slFmt;
    if (qaTrend) {
      qaTrend.textContent = isBull ? "Uptrend (Naik) ↗" : "Downtrend (Turun) ↘";
      qaTrend.style.color = isBull ? "#34d399" : "#fb7185";
    }
    if (dirBadge) {
      dirBadge.textContent = isBull ? "🟢 LAYAK BELI (BUY)" : "🔴 RAWAN TURUN (SELL)";
      dirBadge.className = `sig-pill ${isBull ? "buy" : "sell"}`;
    }
    if (plainBox) {
      plainBox.innerHTML = isBull
        ? `<strong>Kesimpulan Mudah:</strong> Harga <strong>${name}</strong> berada di atas lantai penahan (${formatPriceByCurrency(sup, currency)}). Area beli ideal di <strong>${entryFmt}</strong>, target untung <strong>${tpFmt}</strong>, batas rugi <strong>${slFmt}</strong>.`
        : `<strong>Kesimpulan Mudah:</strong> Harga <strong>${name}</strong> tertahan di bawah atap jual (${formatPriceByCurrency(resLevel, currency)}). Arah cenderung turun menuju <strong>${tpFmt}</strong> dengan batas aman <strong>${slFmt}</strong>.`;
    }

    // 4. Perbarui P&L posisi beli/jual yang sedang terbuka di dalam aplikasi
    if (typeof window.renderInAppPositions === "function") {
      window.renderInAppPositions();
    }
  }

  /* ========================================================================
     4. TANGKAP KLIK PILIHAN ASET, TIMEFRAME & PENCARIAN BEBAS
     ======================================================================== */
  window.addEventListener("DOMContentLoaded", () => {
    // Pastikan container #universal-live-chart tersedia di dalam #chartWrapper
    const chartWrapper = document.getElementById("chartWrapper");
    const legacyTvChart = document.getElementById("tv-chart");
    if (chartWrapper && legacyTvChart && !document.getElementById("universal-live-chart")) {
      const div = document.createElement("div");
      div.id = "universal-live-chart";
      div.style.width = "100%";
      div.style.height = window.innerWidth < 768 ? "270px" : "360px";
      div.style.display = "none";
      legacyTvChart.parentNode.insertBefore(div, legacyTvChart.nextSibling);
    }

    // Intercept form pencarian agar semua kode (XAUUSD, EURUSD, ASII, dll.) langsung jalan
    const searchForm = document.querySelector(".search-asset-form");
    if (searchForm) {
      searchForm.addEventListener(
        "submit",
        (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          const inp = document.getElementById("customSymbolInput");
          const resolved = resolveUserSearch(inp?.value || "");
          if (!resolved) return;

          currentAssetState = { ...currentAssetState, ...resolved };

          // Cek apakah sudah ada tombol pill dengan simbol tersebut
          const existingPill = document.querySelector(`.asset-pill[data-symbol="${resolved.symbol}"]`);
          if (existingPill) {
            existingPill.click();
          } else {
            document.querySelectorAll(".asset-pill").forEach((p) => p.classList.remove("active"));
            const selectorList = document.getElementById("assetSelectorList");
            if (selectorList) {
              const newPill = document.createElement("button");
              newPill.className = "asset-pill active";
              newPill.dataset.cat = resolved.cat;
              newPill.dataset.symbol = resolved.symbol;
              newPill.dataset.name = resolved.name;
              newPill.dataset.type = resolved.cat === "crypto" ? "crypto" : "stock";
              newPill.dataset.currency = resolved.currency;
              newPill.textContent = resolved.symbol.replace("=F", "").replace("=X", "").replace(".JK", "").replace("USDT", "");
              newPill.onclick = function () {
                if (typeof window.selectAsset === "function") window.selectAsset(this);
                setTimeout(refreshUniversalEngine, 120);
              };
              selectorList.prepend(newPill);
            }
            refreshUniversalEngine();
          }
          if (inp) inp.value = "";
        },
        true
      );
    }

    // Dengarkan perubahan pil aset dan timeframe
    document.addEventListener("click", (e) => {
      if (e.target.closest(".asset-pill, .tf-btn")) {
        setTimeout(refreshUniversalEngine, 120);
      }
    });

    // Jalankan pertama kali & perbarui otomatis tiap 15 detik
    setTimeout(refreshUniversalEngine, 500);
    setInterval(refreshUniversalEngine, 15000);
  });
})();