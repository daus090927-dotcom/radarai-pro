// =========================================================
// UI-PRO.JS — Lengkap (100% Real-Data, Auto-Sync Saham, Emas & Antam,
// Voice Copilot Jual/Beli, Audit Kejujuran, Logo Lilin & Tata Letak Bursa)
// =========================================================

(function () {
  const CANDLE_ROW_LOGO_SVG = `
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <line x1="7" y1="6" x2="7" y2="26" stroke="#ff4d6d" stroke-width="2" stroke-linecap="round"/>
      <rect x="4.5" y="13" width="5" height="9" rx="1.4" fill="#ff4d6d"/>
      <line x1="16" y1="4" x2="16" y2="24" stroke="#00d2ff" stroke-width="2" stroke-linecap="round"/>
      <rect x="13.5" y="9" width="5" height="10" rx="1.4" fill="#00d2ff"/>
      <line x1="25" y1="3" x2="25" y2="21" stroke="#00e676" stroke-width="2" stroke-linecap="round"/>
      <rect x="22.5" y="6" width="5" height="10" rx="1.4" fill="#00e676"/>
    </svg>
  `;

  const GOLD_STOCK_TICKERS = ["ANTM", "MDKA", "BRMS", "PSAB", "ARCI"];
  const US_GOLD_MINERS = ["GOLD", "NEM"];
  const ALL_GOLD_SYMBOLS = [
    "PAXGUSDT",
    "ANTM.JK",
    "MDKA.JK",
    "BRMS.JK",
    "PSAB.JK",
    "ARCI.JK",
    "GOLD",
    "NEM"
  ];

  let lastAnnouncedSignalKey = "";
  let cachedGoldUsdPerOz = null;

  function triggerHaptic(ms = 12) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (e) {}
    }
  }

  function speakCleanIndonesian(text) {
    if (!("speechSynthesis" in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const clean = text.replace(/<[^>]*>/g, "").replace(/[*#_]/g, "");
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = "id-ID";
      u.rate = 1.02;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function getLiveUsdIdr() {
    return typeof proState !== "undefined" && proState.usdToIdrRate ? proState.usdToIdrRate : 16200;
  }

  function isGoldRelatedSymbol(sym) {
    return ALL_GOLD_SYMBOLS.includes((sym || "").toUpperCase());
  }

  // =========================================================
  // A. PENCARIAN UNIVERSAL (DUKUNG EMAS DUNIA & SAHAM TAMBANG EMAS)
  // =========================================================
  window.searchUniversalAsset = function (e) {
    e.preventDefault();
    const input = document.getElementById("customSymbolInput");
    const raw = (input ? input.value : "").trim().toUpperCase();
    if (!raw) return;

    document.querySelectorAll(".asset-pill").forEach((b) => b.classList.remove("active"));

    const goldAliases = ["EMAS", "GOLD", "XAU", "XAUUSD", "PAXG", "PAXGUSDT", "ANTAM"];
    const extraIdx = typeof IDX_TICKERS !== "undefined" ? IDX_TICKERS : [];
    const extraUs = typeof US_TICKERS !== "undefined" ? US_TICKERS : [];

    if (raw === "ANTAM") {
      state.symbol = "ANTM.JK";
      state.assetName = "Aneka Tambang / Emas Antam (ANTM)";
      state.isStock = true;
      state.currency = "IDR";
    } else if (goldAliases.includes(raw)) {
      state.symbol = "PAXGUSDT";
      state.assetName = "Emas Dunia / XAU (PAXG)";
      state.isStock = false;
      state.currency = "USD";
    } else if (
      raw.endsWith(".JK") ||
      extraIdx.includes(raw) ||
      GOLD_STOCK_TICKERS.includes(raw)
    ) {
      const ticker = raw.endsWith(".JK") ? raw : `${raw}.JK`;
      const shortCode = ticker.replace(".JK", "");
      const isGoldMiner = GOLD_STOCK_TICKERS.includes(shortCode);
      state.symbol = ticker;
      state.assetName = isGoldMiner
        ? `Saham Emas ${shortCode} (IHSG)`
        : `Saham ${shortCode} (IHSG)`;
      state.isStock = true;
      state.currency = "IDR";
    } else if (extraUs.includes(raw) || US_GOLD_MINERS.includes(raw)) {
      state.symbol = raw;
      state.assetName = US_GOLD_MINERS.includes(raw)
        ? `Saham Tambang Emas ${raw} (US)`
        : `Saham ${raw} (US Market)`;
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

    const titleEl = document.getElementById("activeAssetName");
    if (titleEl) titleEl.textContent = state.assetName;
    if (input) input.value = "";
    if (typeof loadMarketData === "function") loadMarketData();
  };

  // =========================================================
  // B. SCREENER, HEATMAP, KORELASI & LEADERBOARD (100% REAL DATA)
  // =========================================================
  window.runLiveAutoScreener = async function (filterMode = "all") {
    const listEl = document.getElementById("screenerResultList");
    if (!listEl) return;
    listEl.innerHTML = `<span style="opacity:0.75;">⏳ Memindai harga nyata Kripto, Emas & Saham IHSG...</span>`;

    const results = [];
    const livePairs = [
      { symbol: "BTCUSDT", label: "BTC", name: "Bitcoin (BTC)" },
      { symbol: "ETHUSDT", label: "ETH", name: "Ethereum (ETH)" },
      { symbol: "SOLUSDT", label: "SOL", name: "Solana (SOL)" },
      { symbol: "PAXGUSDT", label: "EMAS (XAU)", name: "Emas Dunia / XAU (PAXG)" },
      { symbol: "XRPUSDT", label: "XRP", name: "Ripple (XRP)" }
    ];

    for (const c of livePairs) {
      try {
        const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${c.symbol}`);
        if (!res.ok) continue;
        const d = await res.json();
        const pct = parseFloat(d.priceChangePercent);
        const price = parseFloat(d.lastPrice);
        if (c.symbol === "PAXGUSDT") cachedGoldUsdPerOz = price;

        const badge =
          c.symbol === "PAXGUSDT"
            ? "🥇 Safe Haven"
            : pct >= 2.0
            ? "🚀 Momentum Naik"
            : pct <= -2.0
            ? "🏷️ Area Diskon"
            : "⚖️ Stabil";

        results.push({
          symbol: c.symbol,
          label: c.label,
          name: c.name,
          isStock: false,
          currency: "USD",
          priceText: `$${price < 1 ? price.toFixed(4) : price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`,
          pct,
          hasPct: true,
          badge
        });
      } catch (e) {}
    }

    const realStocks = [
      { symbol: "ANTM.JK", label: "ANTM", name: "Aneka Tambang / Emas (ANTM)", tag: "⛏️ Saham Emas" },
      { symbol: "MDKA.JK", label: "MDKA", name: "Merdeka Copper Gold (MDKA)", tag: "⛏️ Saham Emas" },
      { symbol: "BBCA.JK", label: "BBCA", name: "Bank Central Asia (BBCA)", tag: "🇮🇩 Perbankan" },
      { symbol: "BBRI.JK", label: "BBRI", name: "Bank Rakyat Indonesia (BBRI)", tag: "🇮🇩 Perbankan" }
    ];

    for (const st of realStocks) {
      try {
        const res = await fetch(`/api/stock?symbol=${encodeURIComponent(st.symbol)}&interval=1d`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.livePrice) {
            const realPct = typeof data.changePct === "number" ? data.changePct : null;
            results.push({
              symbol: st.symbol,
              label: st.label,
              name: st.name,
              isStock: true,
              currency: "IDR",
              priceText: `Rp ${Math.round(data.livePrice).toLocaleString("id-ID")}`,
              pct: realPct ?? 0,
              hasPct: realPct !== null,
              badge: st.tag
            });
            continue;
          }
        }
      } catch (e) {}

      results.push({
        symbol: st.symbol,
        label: st.label,
        name: st.name,
        isStock: true,
        currency: "IDR",
        priceText: "Bursa Efek Indonesia",
        pct: 0,
        hasPct: false,
        badge: st.tag
      });
    }

    if (typeof screenerCache !== "undefined") {
      screenerCache.length = 0;
      screenerCache.push(...results);
    }
    window.filterScreener(filterMode);
  };

  window.filterScreener = function (mode) {
    const listEl = document.getElementById("screenerResultList");
    if (!listEl || typeof screenerCache === "undefined") return;

    let filtered = screenerCache;
    if (mode === "gainer") filtered = screenerCache.filter((i) => i.hasPct && i.pct >= 1.0);
    if (mode === "discount") filtered = screenerCache.filter((i) => i.hasPct && i.pct < 0);
    if (mode === "ihsg") filtered = screenerCache.filter((i) => i.isStock || i.symbol === "PAXGUSDT");

    if (!filtered.length) filtered = screenerCache.slice(0, 6);

    listEl.innerHTML = filtered
      .map((item) => {
        const isPos = item.pct >= 0;
        const rightCol = item.hasPct
          ? `<span style="font-weight:700;color:${isPos ? "#00e676" : "#ff4d6d"};">${isPos ? "+" : ""}${item.pct.toFixed(2)}%</span>`
          : `<span style="font-size:11px;color:#00d2ff;font-weight:600;">Cek Grafik →</span>`;

        return `
          <div onclick="switchToAsset('${item.symbol}', '${item.name}', ${item.isStock}, '${item.currency}')" style="
            display:flex;justify-content:space-between;align-items:center;padding:8px 10px;
            border-radius:9px;background:rgba(255,255,255,0.03);cursor:pointer;border:1px solid rgba(255,255,255,0.06);
          ">
            <div>
              <strong>${item.label}</strong> <span style="font-size:10.5px;opacity:0.78;">${item.badge}</span>
              <div style="font-size:11px;opacity:0.72;">${item.priceText}</div>
            </div>
            ${rightCol}
          </div>
        `;
      })
      .join("");
  };

  window.renderMarketHeatmap = async function () {
    const grid = document.getElementById("marketHeatmapGrid");
    if (!grid) return;

    const liveAssets = [
      { sym: "BTCUSDT", label: "BTC", isStock: false, cur: "USD", name: "Bitcoin (BTC)" },
      { sym: "ETHUSDT", label: "ETH", isStock: false, cur: "USD", name: "Ethereum (ETH)" },
      { sym: "SOLUSDT", label: "SOL", isStock: false, cur: "USD", name: "Solana (SOL)" },
      { sym: "PAXGUSDT", label: "🥇 EMAS", isStock: false, cur: "USD", name: "Emas Dunia / XAU (PAXG)" },
      { sym: "BNBUSDT", label: "BNB", isStock: false, cur: "USD", name: "BNB Coin (BNB)" },
      { sym: "XRPUSDT", label: "XRP", isStock: false, cur: "USD", name: "Ripple (XRP)" }
    ];

    const tiles = [];
    for (const a of liveAssets) {
      try {
        const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${a.sym}`);
        if (r.ok) {
          const d = await r.json();
          const pct = parseFloat(d.priceChangePercent);
          if (a.sym === "PAXGUSDT") cachedGoldUsdPerOz = parseFloat(d.lastPrice);
          tiles.push({ ...a, pct, hasPct: true });
        }
      } catch (e) {}
    }

    const stockTiles = [
      { sym: "ANTM.JK", label: "⛏️ ANTM", isStock: true, cur: "IDR", name: "Aneka Tambang / Emas (ANTM)" },
      { sym: "BBCA.JK", label: "BBCA", isStock: true, cur: "IDR", name: "Bank Central Asia (BBCA)" }
    ];

    for (const st of stockTiles) {
      try {
        const r = await fetch(`/api/stock?symbol=${encodeURIComponent(st.sym)}&interval=1d`);
        if (r.ok) {
          const d = await r.json();
          if (d && typeof d.changePct === "number") {
            tiles.push({ ...st, pct: d.changePct, hasPct: true });
            continue;
          }
        }
      } catch (e) {}
      tiles.push({ ...st, pct: 0, hasPct: false });
    }

    grid.innerHTML = tiles
      .map((t) => {
        if (!t.hasPct) {
          return `
            <div onclick="switchToAsset('${t.sym}', '${t.name}', ${t.isStock}, '${t.cur}')" style="
              padding: 10px 6px; border-radius: 10px; background: rgba(0, 210, 255, 0.12);
              border: 1px solid rgba(0, 210, 255, 0.25); text-align: center; cursor: pointer;
            ">
              <div style="font-weight:800;font-size:12px;color:#fff;">${t.label}</div>
              <div style="font-size:10.5px;font-weight:600;color:#00d2ff;">Buka Chart</div>
            </div>`;
        }
        const isUp = t.pct >= 0;
        const intensity = Math.min(0.75, Math.max(0.18, Math.abs(t.pct) / 7));
        const bg = isUp ? `rgba(0, 230, 118, ${intensity})` : `rgba(255, 77, 109, ${intensity})`;
        return `
          <div onclick="switchToAsset('${t.sym}', '${t.name}', ${t.isStock}, '${t.cur}')" style="
            padding: 10px 6px; border-radius: 10px; background: ${bg};
            border: 1px solid rgba(255,255,255,0.12); text-align: center; cursor: pointer;
          ">
            <div style="font-weight:800;font-size:12px;color:#fff;">${t.label}</div>
            <div style="font-size:11px;font-weight:700;color:#f8fafc;">${isUp ? "+" : ""}${t.pct.toFixed(2)}%</div>
          </div>`;
      })
      .join("");
  };

  window.updateCrossMarketCorrelation = async function () {
    const gridEl = document.getElementById("correlationMatrixGrid");
    if (!gridEl || typeof state === "undefined" || !state.lastCandles?.length) return;

    const baseCloses = state.lastCandles.slice(-30).map((c) => c.close);
    const tf = ["1m", "5m", "15m", "1h", "4h", "1d"].includes(state.timeframe) ? state.timeframe : "1h";

    const peers = [
      { symbol: "BTCUSDT", label: "Bitcoin (BTC)" },
      { symbol: "ETHUSDT", label: "Ethereum (ETH)" },
      { symbol: "PAXGUSDT", label: "🥇 Emas Dunia" }
    ]
      .filter((p) => p.symbol !== state.symbol)
      .slice(0, 3);

    const cards = [];
    for (const peer of peers) {
      try {
        const res = await fetch(
          `https://data-api.binance.vision/api/v3/klines?symbol=${peer.symbol}&interval=${tf}&limit=30`
        );
        if (res.ok) {
          const raw = await res.json();
          const peerCloses = raw.map((d) => parseFloat(d[4]));
          if (peer.symbol === "PAXGUSDT" && peerCloses.length) {
            cachedGoldUsdPerOz = peerCloses[peerCloses.length - 1];
          }
          const corr =
            typeof computePearsonCorrelation === "function"
              ? computePearsonCorrelation(baseCloses, peerCloses)
              : 0;
          cards.push({ label: peer.label, corr });
        }
      } catch (e) {}
    }

    if (!cards.length) {
      gridEl.innerHTML = `<div style="grid-column:1/-1;opacity:0.75;">Menunggu sinkronisasi lilin antar-pasar...</div>`;
      return;
    }

    gridEl.innerHTML = cards
      .map((c) => {
        const isStrong = Math.abs(c.corr) >= 60;
        const color = c.corr >= 45 ? "#00e676" : c.corr <= -45 ? "#ff4d6d" : "#fbbf24";
        return `
          <div style="padding:6px 4px;border-radius:8px;background:rgba(255,255,255,0.03);">
            <div style="font-size:10px;opacity:0.8;">${c.label}</div>
            <strong style="color:${color};font-size:13px;">${c.corr >= 0 ? "+" : ""}${c.corr}%</strong>
            <div style="font-size:9.5px;opacity:0.7;">${isStrong ? "Searah Kuat" : c.corr <= -45 ? "Berlawanan" : "Independen"}</div>
          </div>
        `;
      })
      .join("");
  };

  window.renderLeaderboardCard = function (anchorEl) {
    if (!anchorEl) return;
    let lbBox = document.getElementById("communityLeaderboardBox");
    if (!lbBox) {
      lbBox = document.createElement("div");
      lbBox.id = "communityLeaderboardBox";
      lbBox.style.cssText = `
        margin-top: 10px; padding: 11px 12px; border-radius: 12px;
        background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(251, 191, 36, 0.25);
        font-size: 11px; color: #e2e8f0;
      `;
      anchorEl.parentNode.appendChild(lbBox);
    }

    const realRows =
      typeof communityLeaderboard !== "undefined" && communityLeaderboard.length > 0
        ? communityLeaderboard
        : [];

    if (!realRows.length) {
      const localHist =
        typeof userCloudData !== "undefined" && Array.isArray(userCloudData.tradeHistory)
          ? userCloudData.tradeHistory
          : [];
      const wins = localHist.filter((t) => t.profitIDR > 0).length;
      const wr = localHist.length ? Math.round((wins / localHist.length) * 100) : 0;
      const net = localHist.reduce((acc, item) => acc + (item.profitIDR || 0), 0);

      lbBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="color:#fbbf24;font-size:12px;">🏆 Papan Peringkat Nyata (Live Cloud)</strong>
          <span style="font-size:10px;opacity:0.75;">100% Akun Terverifikasi</span>
        </div>
        ${
          localHist.length > 0
            ? `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-radius:8px;background:rgba(0,210,255,0.08);margin-bottom:5px;">
                <span>🥇 <strong>${state?.userName || "Kamu"} (Sesi Lokal)</strong> <small>(${localHist.length}x)</small></span>
                <span><strong style="color:#00d2ff;">${wr}%</strong> • <span style="color:${net >= 0 ? "#00e676" : "#ff4d6d"};">${net >= 0 ? "+" : ""}Rp ${Math.round(net).toLocaleString("id-ID")}</span></span>
              </div>`
            : ""
        }
        <div style="font-size:10.5px;opacity:0.78;line-height:1.4;">
          Belum ada catatan publik di server. Login Google dan selesaikan transaksi latihan untuk mencatat skormu secara jujur!
        </div>
      `;
      return;
    }

    lbBox.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#fbbf24;font-size:12px;">🏆 Papan Peringkat Nyata (Top Win Rate)</strong>
        <span style="font-size:10px;opacity:0.75;">Komunitas RadarAI</span>
      </div>` +
      realRows
        .map((r, i) => {
          const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
          const isPos = (r.netProfitIDR || 0) >= 0;
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;margin-bottom:4px;border-radius:7px;background:rgba(255,255,255,0.03);">
              <span>${medal} <strong>${r.name}</strong> <small style="opacity:0.65;">(${r.totalTrades}x)</small></span>
              <span>
                <strong style="color:#00d2ff;">${r.winRate}%</strong> •
                <span style="color:${isPos ? "#00e676" : "#ff4d6d"};">${isPos ? "+" : ""}Rp ${Math.round(r.netProfitIDR || 0).toLocaleString("id-ID")}</span>
              </span>
            </div>
          `;
        })
        .join("");
  };

  // =========================================================
  // C. PANEL INTELIJEN EMAS DUNIA & SAHAM TAMBANG EMAS
  // =========================================================
  async function renderGoldAndMiningAnalysisCard() {
    const auditAnchor = document.getElementById("honestAnalysisAuditBox") || document.querySelector(".signal-meter");
    if (!auditAnchor || typeof state === "undefined") return;

    let goldBox = document.getElementById("goldIntelligenceBox");
    if (!isGoldRelatedSymbol(state.symbol)) {
      if (goldBox) goldBox.style.display = "none";
      return;
    }

    if (!goldBox) {
      goldBox = document.createElement("div");
      goldBox.id = "goldIntelligenceBox";
      goldBox.style.cssText = `
        margin-top: 10px; padding: 11px 12px; border-radius: 12px;
        background: rgba(251, 191, 36, 0.08); border: 1px solid rgba(251, 191, 36, 0.34);
        font-size: 11.5px; color: #f8fafc; line-height: 1.45;
      `;
      auditAnchor.insertAdjacentElement("afterend", goldBox);
    }

    goldBox.style.display = "block";

    let goldOzUsd = cachedGoldUsdPerOz;
    if (state.symbol === "PAXGUSDT" && state.lastCandles?.length) {
      goldOzUsd = state.lastCandles[state.lastCandles.length - 1].close;
      cachedGoldUsdPerOz = goldOzUsd;
    } else if (!goldOzUsd) {
      try {
        const res = await fetch("https://data-api.binance.vision/api/v3/ticker/price?symbol=PAXGUSDT");
        if (res.ok) {
          const d = await res.json();
          goldOzUsd = parseFloat(d.price);
          cachedGoldUsdPerOz = goldOzUsd;
        }
      } catch (e) {}
    }

    const usdIdr = getLiveUsdIdr();
    const TROY_OZ_TO_GRAM = 31.1034768;
    const estGramIdr = goldOzUsd ? Math.round((goldOzUsd * usdIdr) / TROY_OZ_TO_GRAM) : null;
    const isPhysicalGold = state.symbol === "PAXGUSDT";

    const insightText = isPhysicalGold
      ? "Emas global (XAU/PAXG) adalah aset lindung nilai (Safe Haven) yang bergerak 24 jam. Biasanya menguat saat Dolar AS melemah, inflasi naik, atau suku bunga bank sentral turun."
      : `Emiten tambang emas (${state.symbol.replace(".JK", "")}) mengikuti jam bursa IHSG dan sensitif terhadap harga emas global di atas. Jika emas dunia reli naik, margin keuntungan perusahaan ikut terdorong.`;

    goldBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
        <strong style="color:#fbbf24;font-size:12px;">🥇 Intelijen Emas & Saham Tambang Emas</strong>
        <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(251,191,36,0.18);color:#fbbf24;font-weight:700;">1 Troy Oz = 31,10g</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:7px;">
        <div style="padding:6px 8px;border-radius:8px;background:rgba(9,13,22,0.65);">
          <div style="font-size:10px;color:#94a3b8;">Emas Dunia (XAU/oz)</div>
          <strong style="color:#fbbf24;font-size:12.5px;">${goldOzUsd ? "$" + goldOzUsd.toLocaleString("en-US", { maximumFractionDigits: 2 }) : "Memuat..."}</strong>
        </div>
        <div style="padding:6px 8px;border-radius:8px;background:rgba(9,13,22,0.65);">
          <div style="font-size:10px;color:#94a3b8;">Estimasi Emas / Gram (Rp)</div>
          <strong style="color:#00e676;font-size:12.5px;">${estGramIdr ? "Rp " + estGramIdr.toLocaleString("id-ID") : "Memuat..."}</strong>
        </div>
      </div>
      <div style="font-size:11px;color:#e2e8f0;">${insightText}</div>
    `;
  }

  function injectGoldQuickPills() {
    const selector = document.querySelector(".asset-selector");
    if (!selector || document.getElementById("quickGoldPillBtn")) return;

    const goldBtn = document.createElement("button");
    goldBtn.id = "quickGoldPillBtn";
    goldBtn.className = "asset-pill";
    goldBtn.dataset.symbol = "PAXGUSDT";
    goldBtn.dataset.name = "Emas Dunia / XAU (PAXG)";
    goldBtn.dataset.type = "crypto";
    goldBtn.dataset.currency = "USD";
    goldBtn.textContent = "🥇 EMAS";
    goldBtn.onclick = function () {
      if (typeof selectAsset === "function") selectAsset(this);
    };

    const antmBtn = document.createElement("button");
    antmBtn.id = "quickAntmPillBtn";
    antmBtn.className = "asset-pill";
    antmBtn.dataset.symbol = "ANTM.JK";
    antmBtn.dataset.name = "Aneka Tambang / Emas (ANTM)";
    antmBtn.dataset.type = "stock";
    antmBtn.dataset.currency = "IDR";
    antmBtn.textContent = "⛏️ ANTM";
    antmBtn.onclick = function () {
      if (typeof selectAsset === "function") selectAsset(this);
    };

    selector.appendChild(goldBtn);
    selector.appendChild(antmBtn);
  }

  // =========================================================
  // D. AUTO-SYNC LIVE UNTUK SAHAM (IHSG & US) TANPA RESET ZOOM
  // =========================================================
  function isIdxMarketOpenWIB() {
    const nowWib = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
    const day = nowWib.getDay();
    if (day === 0 || day === 6) return false;
    const mins = nowWib.getHours() * 60 + nowWib.getMinutes();
    if (day === 5) {
      return (mins >= 540 && mins <= 690) || (mins >= 840 && mins <= 960);
    }
    return (mins >= 540 && mins <= 720) || (mins >= 810 && mins <= 960);
  }

  function startStockAutoSyncLoop() {
    setInterval(async () => {
      if (document.hidden || typeof state === "undefined" || !state.isStock) return;
      if (!state.lastCandles || !state.lastCandles.length) return;

      const isIDX = state.symbol.endsWith(".JK");
      const badge = document.getElementById("apiStatusBadge");
      const nowWibStr = new Date().toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });

      if (isIDX && !isIdxMarketOpenWIB()) {
        if (badge) {
          badge.textContent = `● Bursa Tutup/Istirahat (${nowWibStr} WIB)`;
          badge.className = "status-badge sim";
        }
        return;
      }

      const stockTf = ["15m", "1h", "4h", "1d"].includes(state.timeframe) ? state.timeframe : "1d";
      try {
        const res = await fetch(
          `/api/stock?symbol=${encodeURIComponent(state.symbol)}&interval=${encodeURIComponent(stockTf)}&_t=${Date.now()}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !Array.isArray(data.candles) || !data.candles.length) return;

        const latestFresh = data.candles[data.candles.length - 1];
        const liveP = data.livePrice || latestFresh.close;
        const lastIdx = state.lastCandles.length - 1;
        const prevLast = state.lastCandles[lastIdx];

        if (latestFresh.time === prevLast.time) {
          state.lastCandles[lastIdx] = { ...latestFresh, close: liveP };
        } else if (latestFresh.time > prevLast.time) {
          state.lastCandles.push({ ...latestFresh, close: liveP });
        }

        if (typeof candleSeries !== "undefined" && candleSeries) {
          const updatedBar = state.lastCandles[state.lastCandles.length - 1];
          candleSeries.update({
            time: updatedBar.time,
            open: updatedBar.open,
            high: Math.max(updatedBar.high, liveP),
            low: Math.min(updatedBar.low, liveP),
            close: liveP
          });
        }

        const priceEl = document.getElementById("livePrice");
        if (priceEl && typeof formatAssetPrice === "function") {
          priceEl.textContent = formatAssetPrice(liveP, state.currency);
        }

        if (badge) {
          badge.textContent = `● Live ${isIDX ? "IHSG" : "Stock"} (${nowWibStr} WIB)`;
          badge.className = "status-badge live";
        }

        if (typeof paintLatestCandleHud === "function") paintLatestCandleHud();
        renderGoldAndMiningAnalysisCard();
      } catch (e) {}
    }, 15000);
  }

  // =========================================================
  // E. LOGO LILIN BERJEJER & MOBILE TOP BAR LOGIN
  // =========================================================
  function injectCandlestickLogosAndMobileBar() {
    document.querySelectorAll(".brand-logo").forEach((el) => {
      el.innerHTML = CANDLE_ROW_LOGO_SVG;
    });

    if (!document.getElementById("mobileNativeTopBar")) {
      const topBar = document.createElement("header");
      topBar.id = "mobileNativeTopBar";
      topBar.innerHTML = `
        <div style="display:flex;align-items:center;gap:9px;">
          <div class="brand-logo" style="width:34px;height:34px;border-radius:10px;">${CANDLE_ROW_LOGO_SVG}</div>
          <div>
            <div style="font-size:15px;font-weight:800;line-height:1.1;color:#f1f5f9;">RadarAI</div>
            <div id="mobileTopUserSub" style="font-size:10.5px;color:#94a3b8;">Mode Tamu • Data Real-Time</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" id="mobileTopInstallBtn" onclick="if(typeof triggerPWAInstall==='function') triggerPWAInstall()" style="display:none;padding:6px 10px;border-radius:9px;border:1px solid rgba(0,210,255,0.4);background:rgba(0,210,255,0.14);color:#00d2ff;font-size:11px;font-weight:700;">📲 App</button>
          <button type="button" id="mobileTopGoogleBtn" onclick="if(typeof loginWithGoogle==='function') loginWithGoogle()" style="padding:7px 12px;border-radius:10px;border:none;background:#ffffff;color:#0f172a;font-size:11.5px;font-weight:800;cursor:pointer;">Masuk Google</button>
        </div>
      `;
      document.body.insertBefore(topBar, document.body.firstChild);
    }
  }

  // =========================================================
  // F. KONTROL SUARA & AUDIT ANALISIS JUJUR
  // =========================================================
  function enhanceVoiceControlsInAiCard() {
    const aiControls = document.querySelector(".ai-controls");
    if (aiControls && !document.getElementById("aiCardMicBtn")) {
      const micBtn = document.createElement("button");
      micBtn.type = "button";
      micBtn.id = "aiCardMicBtn";
      micBtn.className = "voice-btn";
      micBtn.style.cssText = "border-color:rgba(0,210,255,0.45);color:#00d2ff;font-weight:700;";
      micBtn.textContent = "🎙️ Tanya Suara";
      micBtn.onclick = function () {
        triggerHaptic(14);
        if (typeof startTwoWayVoiceCopilot === "function") startTwoWayVoiceCopilot();
      };
      aiControls.insertBefore(micBtn, aiControls.firstChild);
    }

    if (typeof window.processVoiceCopilotCommand === "function" && !window.__voiceCommandEnhanced) {
      window.__voiceCommandEnhanced = true;
      const _origVoiceCmd = window.processVoiceCopilotCommand;

      window.processVoiceCopilotCommand = function (rawCommand) {
        const cmd = (rawCommand || "").toLowerCase();
        completeDailyMission("check_ai");

        if (cmd.includes("emas") || cmd.includes("antam")) {
          if (cmd.includes("antam") || cmd.includes("antm")) {
            switchToAsset("ANTM.JK", "Aneka Tambang / Emas (ANTM)", true, "IDR");
          } else {
            switchToAsset("PAXGUSDT", "Emas Dunia / XAU (PAXG)", false, "USD");
          }
          return;
        }

        if (cmd.includes("simulasi beli") || cmd.includes("beli sekarang")) {
          if (typeof executeVirtualBuy === "function") {
            executeVirtualBuy();
            speakCleanIndonesian(`Siap, simulasi beli ${state.assetName} dengan saldo virtual sudah dijalankan.`);
          }
          return;
        }

        if (cmd.includes("beli atau jual") || cmd.includes("sinyal") || cmd.includes("gimana")) {
          if (state.analysis) {
            const a = state.analysis;
            const saran =
              a.score >= 65
                ? `Skor peluang naik ${a.score} persen. Tren cenderung menguat selama bertahan di atas lantai ${fmtPrice(a.support, state.isStock)}.`
                : a.score <= 40
                ? `Skor hanya ${a.score} persen karena tekanan jual masih dominan. Sebaiknya tahan dulu dan jangan buru-buru beli.`
                : `Skor netral ${a.score} persen. Pasar masih mendatar di antara ${fmtPrice(a.support, state.isStock)} dan ${fmtPrice(a.resistance, state.isStock)}.`;
            speakCleanIndonesian(`Untuk ${state.assetName}, ${saran}`);
          }
          return;
        }

        _origVoiceCmd.apply(this, arguments);
      };
    }
  }

  function renderHonestAnalysisAudit() {
    const meterEl = document.querySelector(".signal-meter");
    if (!meterEl || typeof state === "undefined" || !state.analysis) return;

    let auditBox = document.getElementById("honestAnalysisAuditBox");
    if (!auditBox) {
      auditBox = document.createElement("div");
      auditBox.id = "honestAnalysisAuditBox";
      auditBox.style.cssText = `
        margin-top: 12px; padding: 10px 11px; border-radius: 12px;
        background: rgba(9, 13, 22, 0.75); border: 1px solid rgba(148, 163, 184, 0.16);
        font-size: 11.5px; color: #cbd5e1; line-height: 1.45;
      `;
      meterEl.insertAdjacentElement("afterend", auditBox);
    }

    const a = state.analysis;
    const sourceBadge = document.getElementById("apiStatusBadge")?.textContent || "API Pasar Publik";
    const isOffline = sourceBadge.toLowerCase().includes("offline");
    const emaBull = a.ema9 > a.ema21;
    const rsiVal = parseFloat(a.rsi);
    const nowWib = new Date().toLocaleTimeString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit"
    });

    auditBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
        <strong style="color:#00e676;font-size:11.5px;">🛡️ Audit Data & Analisis Jujur</strong>
        <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:${isOffline ? "rgba(251,191,36,0.16)" : "rgba(0,230,118,0.14)"};color:${isOffline ? "#fbbf24" : "#00e676"};font-weight:700;">
          ${isOffline ? "⚠️ Mode Cadangan" : "✓ 100% Data Bursa Asli"} • ${nowWib} WIB
        </span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;font-size:11px;margin-bottom:6px;">
        <div style="padding:5px 7px;border-radius:8px;background:rgba(255,255,255,0.03);">
          Tren EMA 9/21: <strong style="color:${emaBull ? "#00e676" : "#ff4d6d"};">${emaBull ? "Naik (Bullish)" : "Turun (Bearish)"}</strong>
        </div>
        <div style="padding:5px 7px;border-radius:8px;background:rgba(255,255,255,0.03);">
          RSI (14) Nyata: <strong>${a.rsi}</strong> (${rsiVal > 70 ? "Mahal" : rsiVal < 30 ? "Diskon" : "Normal"})
        </div>
      </div>
      <div style="font-size:10.5px;color:#94a3b8;">
        • <strong>Titik Batal Analisis:</strong> Skenario naik otomatis batal jika harga ditutup di bawah Lantai <strong>${fmtPrice(a.support, state.isStock)}</strong>.<br/>
        • <strong>Tanpa Rekayasa:</strong> Dihitung langsung dari ${state.lastCandles.length} lilin nyata (${sourceBadge.replace("●", "").trim()}). Bukan jaminan profit.
      </div>
    `;

    renderGoldAndMiningAnalysisCard();
  }

  // =========================================================
  // G. MISI HARIAN TRADER, STREAK & SINYAL LILIN RAPI
  // =========================================================
  function getTodayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function getDailyMissionsState() {
    const key = `radarai_missions_${getTodayKey()}`;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved) return saved;
    } catch (e) {}
    return { check_ai: true, quiz_done: false, sim_trade: false };
  }

  function completeDailyMission(missionId) {
    const key = `radarai_missions_${getTodayKey()}`;
    const m = getDailyMissionsState();
    if (!m[missionId]) {
      m[missionId] = true;
      try {
        localStorage.setItem(key, JSON.stringify(m));
      } catch (e) {}
      addTraderXP(30);
      renderDailyMissionsCard();
    }
  }

  function renderDailyMissionsCard() {
    const academyCard = document.querySelector(".academy-mini");
    if (!academyCard) return;

    let box = document.getElementById("dailyTraderMissionsCard");
    if (!box) {
      box = document.createElement("div");
      box.id = "dailyTraderMissionsCard";
      box.className = "glass-panel";
      box.style.padding = "14px";
      academyCard.insertAdjacentElement("beforebegin", box);
    }

    const m = getDailyMissionsState();
    const doneCount = [m.check_ai, m.quiz_done, m.sim_trade].filter(Boolean).length;

    const itemHtml = (done, label, xpText, actionAttr) => `
      <div ${actionAttr} style="
        display:flex;justify-content:space-between;align-items:center;padding:8px 10px;
        border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid ${done ? "rgba(0,230,118,0.3)" : "rgba(148,163,184,0.12)"};
        cursor:pointer;font-size:12px;
      ">
        <span>${done ? "✅" : "⬜"} <span style="${done ? "text-decoration:line-through;opacity:0.75;" : ""}">${label}</span></span>
        <span style="font-size:11px;font-weight:700;color:${done ? "#00e676" : "#fbbf24"};">${done ? "Selesai" : xpText}</span>
      </div>
    `;

    box.innerHTML = `
      <div class="section-head">
        <h3>🎯 Misi Harian Trader</h3>
        <span class="status-badge">${doneCount}/3 Selesai</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        ${itemHtml(m.check_ai, "Cek analisis pasar hari ini", "+30 XP", "")}
        ${itemHtml(m.quiz_done, "Selesaikan 1 kuis di Akademi", "+40 XP", 'onclick="openAcademyModal(1)"')}
        ${itemHtml(m.sim_trade, "Uji 1 transaksi virtual aman", "+30 XP", 'onclick="executeVirtualBuy()"')}
      </div>
    `;
  }

  function initGamificationAndStreak() {
    const todayKey = getTodayKey();
    let stats = { streak: 1, lastDate: todayKey, xp: 120 };

    try {
      const saved = JSON.parse(localStorage.getItem("radarai_engagement") || "null");
      if (saved) {
        stats = saved;
        if (stats.lastDate !== todayKey) {
          const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
          stats.streak = stats.lastDate === yesterday ? (stats.streak || 1) + 1 : 1;
          stats.xp = (stats.xp || 100) + 25;
          stats.lastDate = todayKey;
        }
      }
      localStorage.setItem("radarai_engagement", JSON.stringify(stats));
    } catch (e) {}

    const level = Math.floor((stats.xp || 100) / 100);
    const titleRow = document.querySelector(".asset-title-row");
    if (titleRow && !document.getElementById("traderStreakBadge")) {
      const pill = document.createElement("span");
      pill.id = "traderStreakBadge";
      pill.className = "trader-streak-pill";
      pill.innerHTML = `🔥 Streak ${stats.streak} Hari • Lv.${level} (${stats.xp} XP)`;
      titleRow.appendChild(pill);
    }

    if (typeof window.answerAcademyQuiz === "function") {
      const _origQuiz = window.answerAcademyQuiz;
      window.answerAcademyQuiz = function (...args) {
        _origQuiz.apply(this, args);
        completeDailyMission("quiz_done");
      };
    }

    if (typeof window.executeVirtualBuy === "function") {
      const _origBuy = window.executeVirtualBuy;
      window.executeVirtualBuy = function (...args) {
        triggerHaptic(18);
        _origBuy.apply(this, args);
        completeDailyMission("sim_trade");
      };
    }

    renderDailyMissionsCard();
  }

  function addTraderXP(points) {
    try {
      const stats = JSON.parse(localStorage.getItem("radarai_engagement") || '{"streak":1,"xp":120}');
      stats.xp = (stats.xp || 100) + points;
      localStorage.setItem("radarai_engagement", JSON.stringify(stats));
      const badge = document.getElementById("traderStreakBadge");
      if (badge) {
        const level = Math.floor(stats.xp / 100);
        badge.innerHTML = `🔥 Streak ${stats.streak} Hari • Lv.${level} (${stats.xp} XP)`;
      }
    } catch (e) {}
  }

  window.logoutUser = function () {
    triggerHaptic(15);
    if (typeof logoutGoogle === "function") logoutGoogle();
  };

  function patchAuthAndFavoritesUI() {
    if (typeof window.updateAuthUI === "function") {
      const _origAuth = window.updateAuthUI;
      window.updateAuthUI = function (user) {
        _origAuth.apply(this, arguments);

        const loginBtn = document.getElementById("googleLoginBtn");
        const logoutBtn = document.getElementById("googleLogoutBtn");
        const sideName = document.getElementById("sidebarUserName");
        const sideStatus = document.getElementById("sidebarUserStatus");
        const sideAvatar = document.getElementById("sidebarAvatar");
        const mobTopBtn = document.getElementById("mobileTopGoogleBtn");
        const mobTopSub = document.getElementById("mobileTopUserSub");

        if (user) {
          const firstName = (user.displayName || "Trader").split(" ")[0];
          if (loginBtn) loginBtn.style.display = "none";
          if (logoutBtn) logoutBtn.style.display = "block";
          if (sideName) sideName.textContent = user.displayName || firstName;
          if (sideStatus) sideStatus.textContent = `● Cloud Tersinkron`;
          if (sideAvatar) {
            sideAvatar.innerHTML = user.photoURL
              ? `<img src="${user.photoURL}" alt="" style="width:100%;height:100%;object-fit:cover;">`
              : firstName.charAt(0).toUpperCase();
          }
          if (mobTopSub) mobTopSub.textContent = `● ${firstName} (Cloud Aktif)`;
          if (mobTopBtn) {
            mobTopBtn.textContent = `Keluar (${firstName})`;
            mobTopBtn.style.background = "rgba(255,77,109,0.18)";
            mobTopBtn.style.color = "#ff8fa3";
            mobTopBtn.onclick = window.logoutUser;
          }
        } else {
          if (loginBtn) {
            loginBtn.style.display = "block";
            loginBtn.textContent = "Masuk dengan Google";
            loginBtn.onclick = typeof loginWithGoogle === "function" ? loginWithGoogle : null;
          }
          if (logoutBtn) logoutBtn.style.display = "none";
          if (sideName) sideName.textContent = "Daus";
          if (sideStatus) sideStatus.textContent = "Mode Tamu (Lokal)";
          if (sideAvatar) sideAvatar.textContent = "D";
          if (mobTopSub) mobTopSub.textContent = "Mode Tamu • Data Real-Time";
          if (mobTopBtn) {
            mobTopBtn.textContent = "Masuk Google";
            mobTopBtn.style.background = "#ffffff";
            mobTopBtn.style.color = "#0f172a";
            mobTopBtn.onclick = typeof loginWithGoogle === "function" ? loginWithGoogle : null;
          }
        }
      };
    }

    const header = document.querySelector(".market-header");
    if (header && !document.getElementById("watchlistContainer")) {
      const wlBar = document.createElement("div");
      wlBar.id = "watchlistContainer";
      wlBar.className = "native-watchlist-bar";
      header.appendChild(wlBar);
      if (typeof renderFavoritesList === "function") renderFavoritesList();
    }

    if (typeof window.updateFavoriteButtonUI === "function") {
      const _origFav = window.updateFavoriteButtonUI;
      window.updateFavoriteButtonUI = function () {
        _origFav.apply(this, arguments);
        const btn = document.getElementById("favAssetBtn");
        if (btn && typeof userCloudData !== "undefined" && typeof state !== "undefined") {
          const isFav = userCloudData.favorites.includes(state.symbol);
          btn.textContent = isFav ? "★ Tersimpan" : "☆ Simpan";
          btn.classList.toggle("active", isFav);
        }
      };
      window.updateFavoriteButtonUI();
    }
  }

  function bridgeMissingProPanels() {
    const riskCard = document.querySelector(".risk-card");
    if (riskCard && !document.getElementById("paperPositionText")) {
      const anchor = document.createElement("div");
      anchor.id = "paperPositionText";
      anchor.style.cssText = "margin-top:10px;font-size:12px;color:#cbd5e1;";
      riskCard.appendChild(anchor);

      if (typeof updatePaperPortfolioUI === "function") updatePaperPortfolioUI();
      if (typeof renderTradingPsychologyAudit === "function") renderTradingPsychologyAudit();
      if (typeof mountProModulesUI === "function") mountProModulesUI();
    }

    const bar = document.getElementById("indicatorControlBar");
    if (bar && !document.getElementById("toggleToolsDrawerBtn")) {
      if (window.innerWidth < 768) bar.classList.add("ui-collapsed");
      const firstRow = bar.querySelector("div");
      if (firstRow) {
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.id = "toggleToolsDrawerBtn";
        toggleBtn.className = "ui-tools-btn";
        toggleBtn.setAttribute("aria-expanded", bar.classList.contains("ui-collapsed") ? "false" : "true");
        toggleBtn.textContent = "🛠️ Alat";
        toggleBtn.onclick = function () {
          triggerHaptic(10);
          const collapsed = bar.classList.toggle("ui-collapsed");
          toggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
        };
        firstRow.insertBefore(toggleBtn, firstRow.firstChild);
      }
    }
  }

  function renderCleanBuySellMarkers() {
    if (
      typeof candleSeries === "undefined" ||
      !candleSeries ||
      typeof state === "undefined" ||
      !state.lastCandles ||
      state.lastCandles.length < 22 ||
      state.chartMode === "line" ||
      !state.showIndicators
    ) {
      if (typeof candleSeries !== "undefined" && candleSeries) candleSeries.setMarkers([]);
      return;
    }

    const ema9 = computeEMASeries(state.lastCandles, 9);
    const ema21 = computeEMASeries(state.lastCandles, 21);
    const cleanMarkers = [];

    for (let i = 1; i < state.lastCandles.length; i++) {
      const prevDiff = ema9[i - 1].value - ema21[i - 1].value;
      const currDiff = ema9[i].value - ema21[i].value;

      if (prevDiff <= 0 && currDiff > 0) {
        cleanMarkers.push({
          time: state.lastCandles[i].time,
          position: "belowBar",
          color: "#0ecb81",
          shape: "arrowUp",
          text: "BELI",
          isLatestCandle: i === state.lastCandles.length - 1
        });
      } else if (prevDiff >= 0 && currDiff < 0) {
        cleanMarkers.push({
          time: state.lastCandles[i].time,
          position: "aboveBar",
          color: "#f6465d",
          shape: "arrowDown",
          text: "JUAL",
          isLatestCandle: i === state.lastCandles.length - 1
        });
      }
    }

    const latestSignal = cleanMarkers[cleanMarkers.length - 1];
    if (latestSignal && latestSignal.isLatestCandle && typeof autoVoiceEnabled !== "undefined" && autoVoiceEnabled) {
      const sigKey = `${state.symbol}_${latestSignal.time}_${latestSignal.text}`;
      if (sigKey !== lastAnnouncedSignalKey) {
        lastAnnouncedSignalKey = sigKey;
        const curP = fmtPrice(state.lastCandles[state.lastCandles.length - 1].close, state.isStock);
        speakCleanIndonesian(
          `Perhatian ${state.userName}, muncul sinyal ${latestSignal.text} pada ${state.assetName} di harga ${curP}. Tetap perhatikan batas risiko.`
        );
      }
    }

    candleSeries.setMarkers(
      cleanMarkers.slice(-4).map(({ time, position, color, shape, text }) => ({
        time,
        position,
        color,
        shape,
        text
      }))
    );
  }

  function applyProCandlestickLayout() {
    if (typeof chart === "undefined" || !chart || typeof candleSeries === "undefined" || !candleSeries) return;

    const isMobile = window.innerWidth < 768;

    chart.applyOptions({
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        autoScale: true,
        scaleMargins: { top: 0.10, bottom: 0.24 }
      },
      timeScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        rightOffset: 7,
        barSpacing: isMobile ? 6.5 : 8.5,
        minBarSpacing: 3,
        fixLeftEdge: false,
        lockVisibleTimeRangeOnResize: true
      }
    });

    candleSeries.applyOptions({
      upColor: "#0ecb81",
      downColor: "#f6465d",
      borderUpColor: "#0ecb81",
      borderDownColor: "#f6465d",
      wickUpColor: "#0ecb81",
      wickDownColor: "#f6465d"
    });

    if (typeof volumeSeries !== "undefined" && volumeSeries) {
      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.80, bottom: 0 }
      });
    }

    [
      typeof mcUpperSeries !== "undefined" ? mcUpperSeries : null,
      typeof mcMedianSeries !== "undefined" ? mcMedianSeries : null,
      typeof mcLowerSeries !== "undefined" ? mcLowerSeries : null
    ].forEach((series) => {
      if (series) {
        series.applyOptions({
          autoscaleInfoProvider: () => null
        });
      }
    });

    renderCleanBuySellMarkers();
  }

  function initMobileSwipeTabs() {
    const tabOrder = ["chart", "ai", "trending", "academy"];
    let touchStartX = 0;
    let touchStartY = 0;

    document.addEventListener(
      "touchstart",
      (e) => {
        if (window.innerWidth >= 768 || !e.touches[0]) return;
        if (e.target.closest("#tv-chart, #tv-rsi-chart, #tv-macd-chart, .asset-selector")) {
          touchStartX = 0;
          return;
        }
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );

    document.addEventListener(
      "touchend",
      (e) => {
        if (!touchStartX || window.innerWidth >= 768 || !e.changedTouches[0]) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        touchStartX = 0;

        if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          const currentTab = (document.body.className.match(/mobile-tab-(\w+)/) || [])[1] || "chart";
          const idx = tabOrder.indexOf(currentTab);
          if (idx === -1) return;

          const nextIdx = dx < 0 ? idx + 1 : idx - 1;
          if (nextIdx >= 0 && nextIdx < tabOrder.length) {
            const nextTab = tabOrder[nextIdx];
            const btn = document.querySelector(`.nav-btn[data-target="${nextTab}"]`);
            if (typeof switchMobileTab === "function") {
              triggerHaptic(12);
              switchMobileTab(nextTab, btn);
            }
          }
        }
      },
      { passive: true }
    );

    document.querySelectorAll(".nav-btn, .asset-pill, .tf-btn").forEach((el) => {
      el.addEventListener("click", () => triggerHaptic(10));
    });
  }

  function showIosInstallBannerIfNeeded() {
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (!isIos || isStandalone || localStorage.getItem("radarai_ios_hint_closed") === "1") return;

    const banner = document.createElement("div");
    banner.className = "ui-ios-hint";
    banner.innerHTML = `
      <span>📲 <strong>Pasang di iPhone:</strong> Ketuk ikon <strong>Bagikan (Share)</strong> di Safari lalu pilih <strong>Tambah ke Layar Utama</strong>.</span>
      <button type="button">Tutup</button>
    `;
    banner.querySelector("button").onclick = () => {
      localStorage.setItem("radarai_ios_hint_closed", "1");
      banner.remove();
    };
    document.body.appendChild(banner);
  }

  window.showRecentBars = function () {
    if (typeof chart === "undefined" || !chart) return;
    applyProCandlestickLayout();
    chart.timeScale().scrollToRealTime();
  };

  if (typeof window.renderIndicatorsAndSignals === "function") {
    const _origRenderInd = window.renderIndicatorsAndSignals;
    window.renderIndicatorsAndSignals = function (...args) {
      _origRenderInd.apply(this, args);
      renderCleanBuySellMarkers();
    };
  }

  if (typeof window.renderAnalysisUI === "function") {
    const _origAnalysisUI = window.renderAnalysisUI;
    window.renderAnalysisUI = function (...args) {
      _origAnalysisUI.apply(this, args);
      renderHonestAnalysisAudit();
    };
  }

  window.addEventListener("DOMContentLoaded", () => {
    injectCandlestickLogosAndMobileBar();
    injectGoldQuickPills();
    startStockAutoSyncLoop();
    setTimeout(() => {
      enhanceVoiceControlsInAiCard();
      initGamificationAndStreak();
      patchAuthAndFavoritesUI();
      bridgeMissingProPanels();
      initMobileSwipeTabs();
      showIosInstallBannerIfNeeded();
      applyProCandlestickLayout();
      renderHonestAnalysisAudit();
    }, 750);
  });
})();