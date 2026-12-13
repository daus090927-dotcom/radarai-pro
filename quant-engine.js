/* ==========================================================================
   RadarAI — quant-engine.js (Institutional Grade Quant & Multi-AI Engine)
   1. Multi-Timeframe Confluence (1D + 4H + 15m)
   2. Cumulative Volume Delta (CVD) & Whale Absorption
   3. Binance Futures Derivatives (Funding Rate & Open Interest)
   4. Dynamic ATR (14) Risk-Reward & Volume Profile (VPVR Point of Control)
   5. Macro Correlation Filter (IHSG, USDIDR, ETH/BTC)
   6. Smart Money (FVG + Liquidity Sweep), RSI Divergence & Regime Self-Calibration
   ========================================================================== */

(function () {
  let lastScannedSymbol = "";
  let scanTimer = null;
  window.__radarAtrRisk = null;

  function calcEMA(closes, period) {
    if (!closes.length) return 0;
    const k = 2 / (period + 1);
    let ema = closes[0];
    for (let i = 1; i < closes.length; i++) {
      ema = closes[i] * k + ema * (1 - k);
    }
    return ema;
  }

  function calcRSIArray(closes, period = 14) {
    const rsis = [];
    if (closes.length <= period) return [50];
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    rsis.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));

    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      rsis.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss));
    }
    return rsis;
  }

  // 1. Dynamic ATR (14) untuk Stop-Loss & Take-Profit Adaptif
  function calcDynamicATR(candles, period = 14) {
    if (candles.length < period + 2) {
      return { atr: 0, slPct: 2.5, tpPct: 6.0 };
    }
    const trs = [];
    for (let i = 1; i < candles.length; i++) {
      const h = candles[i].high;
      const l = candles[i].low;
      const pc = candles[i - 1].close;
      const tr = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
      trs.push(tr);
    }
    const recentTR = trs.slice(-period);
    const atr = recentTR.reduce((a, b) => a + b, 0) / recentTR.length;
    const lastClose = candles[candles.length - 1].close || 1;
    const atrPct = (atr / lastClose) * 100;

    // Jarak SL = 1.5x ATR (dibatasi 1.2% - 8.5%), TP = 2.2x SL
    const slPct = Math.max(1.2, Math.min(8.5, +(atrPct * 1.5).toFixed(2)));
    const tpPct = +(slPct * 2.2).toFixed(2);
    return { atr, atrPct: +atrPct.toFixed(2), slPct, tpPct };
  }

  // 2. Volume Profile (VPVR) — Mencari Point of Control (POC)
  function calcVolumeProfilePOC(candles) {
    if (candles.length < 10) return { pocPrice: 0, position: "NETRAL", label: "Data volume terbatas" };
    const lows = candles.map((c) => c.low);
    const highs = candles.map((c) => c.high);
    const minP = Math.min(...lows);
    const maxP = Math.max(...highs);
    const range = maxP - minP;
    if (range <= 0) return { pocPrice: minP, position: "NETRAL", label: "Harga datar" };

    const bins = 24;
    const step = range / bins;
    const volBins = new Array(bins).fill(0);

    candles.forEach((c) => {
      const typical = (c.high + c.low + c.close) / 3;
      const idx = Math.min(bins - 1, Math.max(0, Math.floor((typical - minP) / step)));
      volBins[idx] += c.vol || 1;
    });

    let maxVol = -1;
    let maxIdx = 0;
    volBins.forEach((v, i) => {
      if (v > maxVol) {
        maxVol = v;
        maxIdx = i;
      }
    });

    const pocPrice = minP + (maxIdx + 0.5) * step;
    const lastClose = candles[candles.length - 1].close;
    const diffPct = ((lastClose - pocPrice) / pocPrice) * 100;
    const formattedPoc =
      pocPrice >= 100 ? Math.round(pocPrice).toLocaleString("id-ID") : pocPrice.toFixed(4);

    if (diffPct > 0.6) {
      return {
        pocPrice,
        position: "ABOVE_POC",
        label: `Harga di atas POC Volume ${formattedPoc} (Lantai institusi kuat)`,
      };
    }
    if (diffPct < -0.6) {
      return {
        pocPrice,
        position: "BELOW_POC",
        label: `Harga tertahan di bawah POC Volume ${formattedPoc} (Atap suplai berat)`,
      };
    }
    return {
      pocPrice,
      position: "AT_POC",
      label: `Harga tepat di pusat likuiditas POC ${formattedPoc} (Area penentuan arah)`,
    };
  }

  // 3. Cumulative Volume Delta (CVD) — Deteksi Akumulasi vs Distribusi Paus
  function analyzeCVD(candles) {
    if (candles.length < 16) return { bias: "NEUTRAL", label: "Aliran volume seimbang" };
    const recent = candles.slice(-18);
    let cumulative = 0;
    const cvdSeries = recent.map((c) => {
      let delta = 0;
      if (typeof c.takerBuyVol === "number" && c.vol > 0) {
        const takerSellVol = Math.max(0, c.vol - c.takerBuyVol);
        delta = c.takerBuyVol - takerSellVol;
      } else {
        const spread = Math.max(c.high - c.low, 0.000001);
        const buyRatio = (c.close - c.low) / spread;
        delta = (buyRatio * 2 - 1) * (c.vol || 1);
      }
      cumulative += delta;
      return cumulative;
    });

    const priceStart = recent[0].close;
    const priceEnd = recent[recent.length - 1].close;
    const priceChangePct = ((priceEnd - priceStart) / Math.max(priceStart, 0.0001)) * 100;

    const cvdStart = cvdSeries[0];
    const cvdEnd = cvdSeries[cvdSeries.length - 1];
    const cvdRising = cvdEnd > cvdStart;

    if (priceChangePct <= 0.35 && cvdRising) {
      return {
        bias: "BULL_ABSORPTION",
        label: "Bullish Absorption (Paus diam-diam menampung order jual di bawah)",
      };
    }
    if (priceChangePct >= 0.45 && !cvdRising) {
      return {
        bias: "BEAR_EXHAUSTION",
        label: "Bearish Exhaustion (Harga naik tapi volume beli asli melemah)",
      };
    }
    if (priceChangePct > 0.35 && cvdRising) {
      return {
        bias: "BULL_FLOW",
        label: "Arus HAKA Pembeli Agresif mendominasi transaksi",
      };
    }
    return {
      bias: "BEAR_FLOW",
      label: "Tekanan HAKI Penjual Agresif mendominasi order pasar",
    };
  }

  // 4. Deteksi RSI Divergence
  function detectDivergence(candles) {
    if (candles.length < 30) return { type: "NONE", label: "Belum ada divergence" };
    const recent = candles.slice(-30);
    const closes = recent.map((c) => c.close);
    const rsis = calcRSIArray(closes, 14);
    if (rsis.length < 12) return { type: "NONE", label: "Momentum selaras harga" };

    const half = Math.floor(rsis.length / 2);
    const pricePart1 = closes.slice(-rsis.length, -half);
    const pricePart2 = closes.slice(-half);
    const rsiPart1 = rsis.slice(0, half);
    const rsiPart2 = rsis.slice(half);

    if (Math.min(...pricePart2) < Math.min(...pricePart1) && Math.min(...rsiPart2) > Math.min(...rsiPart1) + 2.5) {
      return { type: "BULLISH", label: "Bullish Divergence (Sinyal balik naik kuat)" };
    }
    if (Math.max(...pricePart2) > Math.max(...pricePart1) && Math.max(...rsiPart2) < Math.max(...rsiPart1) - 2.5) {
      return { type: "BEARISH", label: "Bearish Divergence (Rawan koreksi turun)" };
    }
    return { type: "NONE", label: "Momentum selaras harga" };
  }

  // 5. Smart Money: Fair Value Gap (FVG) & Liquidity Sweep
  function detectSmartMoney(candles) {
    if (candles.length < 15) return { signal: "NEUTRAL", label: "Struktur normal" };
    const len = candles.length;
    const c1 = candles[len - 4];
    const c3 = candles[len - 2];
    const last = candles[len - 1];

    const prevLow = Math.min(...candles.slice(-12, -2).map((c) => c.low));
    const prevHigh = Math.max(...candles.slice(-12, -2).map((c) => c.high));

    if (last.low < prevLow && last.close > prevLow) {
      return {
        signal: "SWEEP_BULL",
        label: `Liquidity Sweep Bawah ${prevLow.toLocaleString()} (Sapu SL berhasil ditolak)`,
      };
    }
    if (last.high > prevHigh && last.close < prevHigh) {
      return {
        signal: "SWEEP_BEAR",
        label: `Liquidity Sweep Atas ${prevHigh.toLocaleString()} (Waspada False Breakout)`,
      };
    }
    if (c3.low > c1.high) {
      return {
        signal: "FVG_BULL",
        label: `Bullish FVG (Zona magnet beli ${c1.high.toLocaleString()}–${c3.low.toLocaleString()})`,
      };
    }
    if (c3.high < c1.low) {
      return {
        signal: "FVG_BEAR",
        label: `Bearish FVG (Zona suplai jual ${c3.high.toLocaleString()}–${c1.low.toLocaleString()})`,
      };
    }
    return { signal: "NEUTRAL", label: "Struktur Smart Money seimbang" };
  }

  // Tarik Data Lilin (Termasuk Taker Buy Volume dari Binance)
  async function fetchCandles(symbol, interval) {
    try {
      if (symbol.endsWith("USDT")) {
        const res = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=65`
        );
        const rows = await res.json();
        return rows.map((r) => ({
          open: parseFloat(r[1]),
          high: parseFloat(r[2]),
          low: parseFloat(r[3]),
          close: parseFloat(r[4]),
          vol: parseFloat(r[5]),
          takerBuyVol: parseFloat(r[9]),
        }));
      } else {
        const res = await fetch(
          `/api/stock?symbol=${encodeURIComponent(symbol)}&interval=${interval}`
        );
        const data = await res.json();
        const list = data?.candles || data?.data || [];
        return list.slice(-65).map((r) => ({
          open: parseFloat(r.open),
          high: parseFloat(r.high),
          low: parseFloat(r.low),
          close: parseFloat(r.close),
          vol: parseFloat(r.volume || 1),
        }));
      }
    } catch {
      return [];
    }
  }

  // 6. Data Derivatif Binance Futures (Funding Rate & Open Interest)
  async function fetchFuturesDerivatives(symbol) {
    if (!symbol.endsWith("USDT")) {
      return { bias: "NEUTRAL", label: "Pasar spot/reguler tanpa leverage futures" };
    }
    try {
      const [premRes, oiRes] = await Promise.all([
        fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${encodeURIComponent(symbol)}`),
        fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${encodeURIComponent(symbol)}`),
      ]);
      if (!premRes.ok) {
        return { bias: "NEUTRAL", label: "Spot murni (tidak ada kontrak futures)" };
      }
      const prem = await premRes.json();
      const oiData = oiRes.ok ? await oiRes.json() : {};
      const fundingPct = parseFloat(prem.lastFundingRate || 0) * 100;
      const oiVal = parseFloat(oiData.openInterest || 0);
      const oiText = oiVal > 0 ? ` | OI: ${Math.round(oiVal).toLocaleString()}` : "";

      if (fundingPct >= 0.04) {
        return {
          bias: "BEAR_CROWDED",
          label: `Waspada Long Squeeze (Funding +${fundingPct.toFixed(3)}%, ritel terlalu padat${oiText})`,
        };
      }
      if (fundingPct <= -0.03) {
        return {
          bias: "BULL_SQUEEZE",
          label: `Potensi Short Squeeze (Funding ${fundingPct.toFixed(3)}%, posisi Short terjebak${oiText})`,
        };
      }
      return {
        bias: "HEALTHY",
        label: `Derivatif Sehat (Funding ${fundingPct >= 0 ? "+" : ""}${fundingPct.toFixed(3)}%${oiText})`,
      };
    } catch {
      return { bias: "NEUTRAL", label: "Data derivatif netral" };
    }
  }

  // 7. Order Book Whale Wall
  async function fetchWhaleWall(symbol) {
    if (!symbol.endsWith("USDT")) {
      return { bias: "NEUTRAL", label: "Likuiditas bursa reguler dipantau via VPVR" };
    }
    try {
      const res = await fetch(
        `https://api.binance.com/api/v3/depth?symbol=${encodeURIComponent(symbol)}&limit=50`
      );
      const book = await res.json();
      let bidVol = 0;
      let askVol = 0;
      let biggestBid = { price: 0, qty: 0 };
      let biggestAsk = { price: 0, qty: 0 };

      (book.bids || []).forEach(([p, q]) => {
        const price = parseFloat(p);
        const qty = parseFloat(q);
        bidVol += qty;
        if (qty > biggestBid.qty) biggestBid = { price, qty };
      });
      (book.asks || []).forEach(([p, q]) => {
        const price = parseFloat(p);
        const qty = parseFloat(q);
        askVol += qty;
        if (qty > biggestAsk.qty) biggestAsk = { price, qty };
      });

      const ratio = bidVol / Math.max(askVol, 0.0001);
      if (ratio >= 1.25) {
        return {
          bias: "BULL",
          label: `Tembok Beli Paus $${biggestBid.price.toLocaleString()} (Bid +${Math.round(ratio * 100 - 100)}%)`,
        };
      }
      if (ratio <= 0.8) {
        return {
          bias: "BEAR",
          label: `Tembok Jual Paus $${biggestAsk.price.toLocaleString()} (Tekanan jual tebal)`,
        };
      }
      return {
        bias: "NEUTRAL",
        label: `Bid $${biggestBid.price.toLocaleString()} vs Ask $${biggestAsk.price.toLocaleString()} (Seimbang)`,
      };
    } catch {
      return { bias: "NEUTRAL", label: "Order book seimbang" };
    }
  }

  // 8. Filter Korelasi Makro (IHSG & Rupiah untuk Saham, ETH/BTC untuk Kripto)
  async function fetchMacroFilter(symbol) {
    try {
      if (symbol.endsWith(".JK")) {
        const [ihsgC, idrC] = await Promise.all([
          fetchCandles("^JKSE", "1d"),
          fetchCandles("USDIDR=X", "1d"),
        ]);
        const ihsgTrend = evaluateTrend(ihsgC);
        const idrTrend = evaluateTrend(idrC);
        if (ihsgTrend === "TURUN" || idrTrend === "NAIK") {
          return {
            bias: "HEADWIND",
            label: `Makro Waspada (IHSG: ${ihsgTrend}, Kurs USD/IDR: ${idrTrend === "NAIK" ? "Melemah" : "Stabil"})`,
          };
        }
        return {
          bias: "TAILWIND",
          label: `Makro Mendukung (IHSG: ${ihsgTrend}, Rupiah Stabil)`,
        };
      } else if (symbol.endsWith("USDT")) {
        const ethBtcC = await fetchCandles("ETHBTC", "4h");
        const altFlow = evaluateTrend(ethBtcC);
        if (symbol !== "BTCUSDT" && altFlow === "TURUN") {
          return {
            bias: "HEADWIND",
            label: "Dominasi BTC menguat (Likuiditas altcoin tersedot ke Bitcoin)",
          };
        }
        return {
          bias: "TAILWIND",
          label: `Arus Likuiditas Kripto Kondusif (ETH/BTC: ${altFlow})`,
        };
      }
      return { bias: "NEUTRAL", label: "Sentimen makro global netral" };
    } catch {
      return { bias: "NEUTRAL", label: "Filter makro netral" };
    }
  }

  function evaluateTrend(candles) {
    if (candles.length < 22) return "NETRAL";
    const closes = candles.map((c) => c.close);
    const last = closes[closes.length - 1];
    const ema21 = calcEMA(closes.slice(-30), 21);
    const ema50 = calcEMA(closes, 50);
    if (last > ema21 && ema21 >= ema50) return "NAIK";
    if (last < ema21 && ema21 <= ema50) return "TURUN";
    return "NETRAL";
  }

  function detectMarketRegime(candles) {
    if (candles.length < 30) return "SIDEWAYS";
    const closes = candles.map((c) => c.close);
    const last = closes[closes.length - 1] || 1;
    const ema21 = calcEMA(closes.slice(-30), 21);
    const ema50 = calcEMA(closes, 50);
    const spreadPct = (Math.abs(ema21 - ema50) / last) * 100;
    return spreadPct >= 1.1 ? "TRENDING" : "SIDEWAYS";
  }

  // Terapkan Dynamic ATR ke Kalkulator Simulasi Untung & Rugi
  function applyDynamicATRToCalculator() {
    const risk = window.__radarAtrRisk;
    if (!risk) return;
    const capInput = document.getElementById("capitalInput");
    const rawCap = parseFloat((capInput?.value || "1000000").replace(/[^0-9]/g, "")) || 1000000;

    const estProfit = Math.round(rawCap * (risk.tpPct / 100));
    const estLoss = Math.round(rawCap * (risk.slPct / 100));

    const tpLabel = document.getElementById("tpLabel");
    const slLabel = document.getElementById("slLabel");
    const profitEl = document.getElementById("estProfitText");
    const lossEl = document.getElementById("estLossText");
    const verdictEl = document.getElementById("rrVerdict");

    if (tpLabel) tpLabel.textContent = `Target Untung ATR (+${risk.tpPct}%)`;
    if (slLabel) slLabel.textContent = `Batas Rugi ATR (-${risk.slPct}%)`;
    if (profitEl) profitEl.textContent = `+Rp ${estProfit.toLocaleString("id-ID")}`;
    if (lossEl) lossEl.textContent = `-Rp ${estLoss.toLocaleString("id-ID")}`;
    if (verdictEl) {
      verdictEl.textContent = `✅ ATR Dinamis Aktif (Rasio 1 : 2.2) — Jarak aman volatilitas ${risk.atrPct}%`;
    }
  }

  // Simpan Sinyal + Rezim Pasar ke Firebase untuk Kalibrasi Win-Rate
  async function recordSignalToFirebase(symbol, price, direction, score, regime) {
    try {
      if (!window.firebase || !firebase.apps?.length || !price || price <= 0) return;
      const key = `radar_last_sig_${symbol}`;
      const lastTime = parseInt(localStorage.getItem(key) || "0", 10);
      if (Date.now() - lastTime < 4 * 3600 * 1000) return;

      localStorage.setItem(key, String(Date.now()));
      await firebase.database().ref("radar_signals").push({
        symbol,
        entryPrice: price,
        direction,
        score,
        regime,
        status: "PENDING",
        timestamp: Date.now(),
      });
    } catch {}
  }

  // Render Panel Tim Karyawan AI Kelas Institusi
  function renderMultiAIWorkforce(quant, aiAgents, activeModels, winRateStats) {
    const listEl = document.getElementById("aiWorkforceList");
    if (!listEl) return;

    const winRateText = Number.isFinite(winRateStats?.winRate) ? `${winRateStats.winRate}% Akurat (${winRateStats.totalEvaluated} sinyal)` : "Akurasi: data belum cukup";
    const modelTags = (activeModels || ["Gemini", "Meta Llama"]).join(" × ");
    const regimeBadge =
      quant.regime === "TRENDING"
        ? "📈 Pasar Trending"
        : "⚖️ Pasar Sideways (Filter Ketat)";

    listEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;padding:9px 12px;margin-bottom:10px;border-radius:14px;background:rgba(124,58,237,0.18);border:1px solid rgba(167,139,250,0.38);font-size:11px;">
        <span style="color:#ede9fe;font-weight:700;">🧠 ${modelTags}</span>
        <span style="color:#c7d2fe;font-weight:600;">${regimeBadge}</span>
        <span style="color:#34d399;font-weight:800;">🎯 ${winRateText}</span>
      </div>

      <div class="wf-item" style="padding:10px 12px;margin-bottom:8px;border-radius:14px;background:rgba(18,16,36,0.92);border:1px solid rgba(139,92,246,0.22);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;">
          <strong style="font-size:12px;color:#f8fafc;">📐 Gemini Quant (Multi-TF & Makro)</strong>
          <span style="font-size:10px;padding:2px 8px;border-radius:99px;background:rgba(99,102,241,0.26);color:#c7d2fe;font-weight:700;">1D:${quant.tf1d} • 4H:${quant.tf4h} • 15m:${quant.tf15m}</span>
        </div>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;">${aiAgents.gemini} <span style="color:#a5b4fc;">(${quant.macro})</span></div>
      </div>

      <div class="wf-item" style="padding:10px 12px;margin-bottom:8px;border-radius:14px;background:rgba(18,16,36,0.92);border:1px solid rgba(139,92,246,0.22);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;">
          <strong style="font-size:12px;color:#f8fafc;">🐋 Meta Llama Whale, CVD & Derivatif</strong>
          <span style="font-size:10px;padding:2px 8px;border-radius:99px;background:rgba(16,185,129,0.2);color:#6ee7b7;font-weight:700;">Order Flow</span>
        </div>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;">${aiAgents.meta} <br/><span style="color:#6ee7b7;">• ${quant.cvd}</span><br/><span style="color:#93c5fd;">• ${quant.derivatives}</span></div>
      </div>

      <div class="wf-item" style="padding:10px 12px;margin-bottom:8px;border-radius:14px;background:rgba(18,16,36,0.92);border:1px solid rgba(139,92,246,0.22);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;">
          <strong style="font-size:12px;color:#f8fafc;">🛡️ Smart Money, VPVR & ATR Risiko</strong>
          <span style="font-size:10px;padding:2px 8px;border-radius:99px;background:rgba(245,158,11,0.22);color:#fcd34d;font-weight:700;">SL -${quant.atrSlPct}%</span>
        </div>
        <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;">${aiAgents.claude}<br/><span style="color:#fcd34d;">• ${quant.vpvrPoc}</span><br/><span style="color:#ddd6fe;">• ${quant.smartMoney}</span></div>
      </div>

      <div class="wf-item" style="padding:10px 12px;border-radius:14px;background:linear-gradient(135deg,rgba(79,70,229,0.28),rgba(124,58,237,0.2));border:1px solid rgba(167,139,250,0.45);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <strong style="font-size:12px;color:#ffffff;">⚖️ Arbiter Divergence & Kalibrasi</strong>
          <span style="font-size:10px;padding:2px 9px;border-radius:99px;background:#ffffff;color:#0f0d1f;font-weight:800;">SKOR ${quant.score}%</span>
        </div>
        <div style="font-size:11.5px;color:#ede9fe;line-height:1.45;">${quant.divergence} — <strong>${quant.confluenceLabel}</strong>.</div>
      </div>
    `;
  }

  async function runDeepQuantScan() {
    const activePill = document.querySelector(".asset-pill.active");
    const symbol = activePill?.dataset?.symbol || "BTCUSDT";
    const name = document.getElementById("activeAssetName")?.textContent || symbol;
    const rawPriceText = document.getElementById("livePrice")?.textContent || "";
    const numericPrice = parseFloat(rawPriceText.replace(/[^0-9.]/g, "")) || 0;

    // Tarik seluruh data pasar & makro secara paralel
    const [c1d, c4h, c15m, whale, deriv, macro, cronRes] = await Promise.all([
      fetchCandles(symbol, "1d"),
      fetchCandles(symbol, "4h"),
      fetchCandles(symbol, "15m"),
      fetchWhaleWall(symbol),
      fetchFuturesDerivatives(symbol),
      fetchMacroFilter(symbol),
      fetch("/api/cron-radar").then((r) => r.json()).catch(() => ({ winRate: null })),
    ]);

    const mainCandles = c4h.length ? c4h : c15m;
    const tf1d = evaluateTrend(c1d);
    const tf4h = evaluateTrend(c4h);
    const tf15m = evaluateTrend(c15m);
    const regime = detectMarketRegime(c4h.length ? c4h : c1d);

    const div = detectDivergence(mainCandles);
    const smc = detectSmartMoney(mainCandles);
    const cvd = analyzeCVD(mainCandles);
    const vpvr = calcVolumeProfilePOC(mainCandles);
    const atrRisk = calcDynamicATR(mainCandles, 14);

    window.__radarAtrRisk = atrRisk;
    applyDynamicATRToCalculator();

    // Kalkulasi Skor Kuantitatif Multi-Faktor
    let rawDelta = 0;
    if (tf1d === "NAIK") rawDelta += 12;
    else if (tf1d === "TURUN") rawDelta -= 12;

    if (tf4h === "NAIK") rawDelta += 9;
    else if (tf4h === "TURUN") rawDelta -= 9;

    if (tf15m === "NAIK") rawDelta += 5;
    else if (tf15m === "TURUN") rawDelta -= 5;

    if (cvd.bias === "BULL_ABSORPTION" || cvd.bias === "BULL_FLOW") rawDelta += 10;
    else if (cvd.bias === "BEAR_EXHAUSTION" || cvd.bias === "BEAR_FLOW") rawDelta -= 10;

    if (deriv.bias === "BULL_SQUEEZE") rawDelta += 7;
    else if (deriv.bias === "BEAR_CROWDED") rawDelta -= 8;

    if (vpvr.position === "ABOVE_POC") rawDelta += 5;
    else if (vpvr.position === "BELOW_POC") rawDelta -= 5;

    if (div.type === "BULLISH") rawDelta += 10;
    else if (div.type === "BEARISH") rawDelta -= 10;

    if (smc.signal === "SWEEP_BULL" || smc.signal === "FVG_BULL") rawDelta += 8;
    else if (smc.signal === "SWEEP_BEAR" || smc.signal === "FVG_BEAR") rawDelta -= 8;

    if (whale.bias === "BULL") rawDelta += 6;
    else if (whale.bias === "BEAR") rawDelta -= 6;

    if (macro.bias === "TAILWIND") rawDelta += 5;
    else if (macro.bias === "HEADWIND") rawDelta -= 7;

    // Kalibrasi otomatis berdasarkan Win-Rate Rezim Pasar dari cron-radar.js
    const regimeMult = cronRes?.regimeMultipliers?.[regime] || (regime === "SIDEWAYS" ? 0.85 : 1.05);
    const score = Math.max(8, Math.min(95, Math.round(50 + rawDelta * regimeMult)));

    let confluenceLabel = "Konsolidasi (Tunggu Konfirmasi)";
    if (tf1d === "NAIK" && tf4h === "NAIK" && tf15m === "NAIK") {
      confluenceLabel = "Selaras Naik Penuh (1D + 4H + 15m)";
    } else if (tf1d === "TURUN" && tf15m === "NAIK") {
      confluenceLabel = "Pantulan Sesaat (Rawan Jebakan Tren Besar)";
    } else if (tf1d === "TURUN" && tf4h === "TURUN") {
      confluenceLabel = "Tren Utama Tertekan Turun";
    }

    const quantPayload = {
      tf1d,
      tf4h,
      tf15m,
      regime,
      confluenceLabel,
      cvd: cvd.label,
      derivatives: deriv.label,
      whaleWall: whale.label,
      vpvrPoc: vpvr.label,
      atrSlPct: atrRisk.slPct,
      atrTpPct: atrRisk.tpPct,
      macro: macro.label,
      divergence: div.label,
      smartMoney: smc.label,
      score,
    };

    const scoreTextEl = document.getElementById("bullScoreText");
    const scoreBarEl = document.getElementById("bullScoreBar");
    if (scoreTextEl) scoreTextEl.textContent = `${score}%`;
    if (scoreBarEl) scoreBarEl.style.width = `${score}%`;

    const direction = score >= 55 ? "NAIK" : "TURUN";
    recordSignalToFirebase(symbol, numericPrice, direction, score, regime);

    let aiData = {};
    try {
      const aiRes = await fetch("/api/ai-analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol,
          name,
          price: rawPriceText,
          quant: quantPayload,
        }),
      });
      aiData = await aiRes.json();
    } catch {}

    const agents = aiData.agents || {
      gemini: `Tren ${name} berada pada kondisi ${confluenceLabel}.`,
      claude: `${smc.label}. Pasang batas rugi otomatis -${atrRisk.slPct}%.`,
      meta: `${whale.label}.`,
    };

    const greetingEl = document.getElementById("aiGreetingText");
    if (greetingEl && aiData.consensus) {
      greetingEl.textContent = aiData.consensus;
    }

    renderMultiAIWorkforce(quantPayload, agents, aiData.modelsActive, cronRes);
  }

  function scheduleQuantScan(force = false) {
    const activePill = document.querySelector(".asset-pill.active");
    const currentSymbol = activePill?.dataset?.symbol || "BTCUSDT";
    if (!force && currentSymbol === lastScannedSymbol) return;
    lastScannedSymbol = currentSymbol;

    clearTimeout(scanTimer);
    scanTimer = setTimeout(runDeepQuantScan, 650);
  }

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => scheduleQuantScan(true), 1200);

    const capInput = document.getElementById("capitalInput");
    if (capInput) {
      capInput.addEventListener("input", () => setTimeout(applyDynamicATRToCalculator, 10));
    }

    document.addEventListener("click", (e) => {
      if (e.target.closest(".asset-pill, .tf-btn, .trend-item, .search-asset-form button")) {
        setTimeout(() => scheduleQuantScan(true), 700);
      }
    });
  });
})();