// =========================================================================
// ANALYZER.JS — 5 Mesin Analisis Jujur & Terukur (v7.0 Anti-Stub)
// SNR, SMC (Struktur & Sweep), EMA Panjang, Ichimoku Asli, Fibonacci
// Tanpa syarat ok:true palsu & tanpa volume palsu pada data Forex OTC
// =========================================================================

function calculateEMA(closes, period) {
  if (!closes || !closes.length) return 0;
  if (closes.length < period) return closes[closes.length - 1];
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) ema = closes[i] * k + ema * (1 - k);
  return ema;
}

function calculateRSI(closes, period = 14) {
  if (!closes || closes.length <= period) return 50;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  let avgG = gain / period, avgL = loss / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgG = (avgG * (period - 1) + (d > 0 ? d : 0)) / period;
    avgL = (avgL * (period - 1) + (d < 0 ? -d : 0)) / period;
  }
  if (avgL === 0) return avgG === 0 ? 50 : 100;
  return 100 - 100 / (1 + avgG / avgL);
}

function calculateATR(candles, period = 14) {
  if (!candles || candles.length < 3) return 0;
  const slice = candles.slice(-(period + 1));
  let sum = 0;
  for (let i = 1; i < slice.length; i++) {
    const cur = slice[i], prevClose = slice[i - 1].close;
    sum += Math.max(cur.high - cur.low, Math.abs(cur.high - prevClose), Math.abs(cur.low - prevClose));
  }
  return sum / Math.max(slice.length - 1, 1);
}

function midpointHighLow(slice) {
  if (!slice.length) return 0;
  let hi = -Infinity, lo = Infinity;
  for (const c of slice) {
    if (c.high > hi) hi = c.high;
    if (c.low < lo) lo = c.low;
  }
  return (hi + lo) / 2;
}

function detectAssetKind(assetInfo, currency = "") {
  const sym = String(
    assetInfo?.symbol || (typeof state !== "undefined" ? state.symbol : "") || ""
  ).toUpperCase();
  const cur = String(currency || assetInfo?.currency || "").toUpperCase();

  if (sym.endsWith("=X")) {
    if (sym.includes("IDR")) return "forex_idr";
    if (sym.includes("JPY")) return "forex_jpy";
    return "forex";
  }
  if (sym === "GC=F" || sym === "SI=F" || sym === "CL=F" || sym.includes("XAU") || sym.includes("XAG")) {
    return "commodity";
  }
  if (sym.endsWith(".JK") || sym === "^JKSE" || cur === "IDR") return "idx_stock";
  if (sym.startsWith("^")) return "index";
  if (sym.endsWith("USDT") || assetInfo?.isCrypto) return "crypto";
  if (cur === "JPY") return "forex_jpy";
  return assetInfo?.isStock ? "us_stock" : "crypto";
}

function fmtPrice(n, isStock, currency = "", symbol = "") {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return "-";

  const kind = detectAssetKind({ isStock, currency, symbol }, currency);
  if (kind === "idx_stock" || kind === "forex_idr") {
    return `Rp ${Math.round(v).toLocaleString("id-ID")}`;
  }
  if (kind === "forex_jpy") {
    return v.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  }
  if (kind === "forex") {
    return v.toLocaleString("en-US", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  }
  if (kind === "index") {
    return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const dec = v < 0.01 ? 6 : v < 10 ? 4 : 2;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

function evaluateFiveEngines(candles, assetInfo) {
  const n = candles.length;
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => Math.max(0, Number(c.volume) || 0));
  const price = closes[n - 1];
  const lastCandle = candles[n - 1];
  const atr = calculateATR(candles, 14) || price * 0.002;
  const rsi = calculateRSI(closes, 14);

  const kind = detectAssetKind(assetInfo, assetInfo?.currency);
  const fmt = (val) => fmtPrice(val, assetInfo?.isStock, assetInfo?.currency, assetInfo?.symbol);

  // Deteksi jujur apakah sumber data benar-benar menyediakan volume transaksi (>0)
  const nonZeroVolBars = volumes.slice(-20).filter((v) => v > 0).length;
  const hasRealVolume = nonZeroVolBars >= 3;
  const volHistSlice = volumes.slice(-11, -1).filter((v) => v > 0);
  const avgVol = hasRealVolume && volHistSlice.length
    ? volHistSlice.reduce((a, b) => a + b, 0) / volHistSlice.length
    : 0;
  const lastVol = hasRealVolume ? volumes[n - 1] : 0;

  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50Len = Math.min(50, n);
  const ema50 = calculateEMA(closes, ema50Len);

  const hasFullEma200 = n >= 200;
  const emaLongLen = hasFullEma200 ? 200 : Math.min(100, n);
  const emaLong = calculateEMA(closes, emaLongLen);
  const emaLongPrev = n > 5 ? calculateEMA(closes.slice(0, -5), emaLongLen) : emaLong;

  const recent40 = candles.slice(-40);
  const swingHigh = Math.max(...recent40.map((c) => c.high));
  const swingLow = Math.min(...recent40.map((c) => c.low));
  const swingRange = Math.max(swingHigh - swingLow, atr);

  // Data swing sebelumnya untuk cek Break of Structure (BOS) & Liquidity Sweep nyata
  const priorWindow = candles.slice(Math.max(0, n - 35), Math.max(1, n - 8));
  const priorHigh = priorWindow.length ? Math.max(...priorWindow.map((c) => c.high)) : swingHigh;
  const priorLow = priorWindow.length ? Math.min(...priorWindow.map((c) => c.low)) : swingLow;
  const recent8 = candles.slice(-8);
  const bullSweep = recent8.some((c) => c.low < priorLow && c.close > priorLow);
  const bearSweep = recent8.some((c) => c.high > priorHigh && c.close < priorHigh);

  // Ichimoku nyata (Tenkan 9, Kijun 26, Senkou A/B digeser 26 lilin, Chikou)
  const hasIchiShift = n >= 52;
  const hasFullKumo = n >= 78;
  const tenkan = midpointHighLow(candles.slice(-9));
  const kijun = midpointHighLow(candles.slice(-26));
  let spanA = null, spanB = null, chikouRefClose = null;
  if (hasIchiShift) {
    const shiftEnd = n - 26;
    const tShift = midpointHighLow(candles.slice(Math.max(0, shiftEnd - 9), shiftEnd));
    const kShift = midpointHighLow(candles.slice(Math.max(0, shiftEnd - 26), shiftEnd));
    spanA = (tShift + kShift) / 2;
    chikouRefClose = candles[n - 1 - 26]?.close ?? null;
    if (hasFullKumo) {
      spanB = midpointHighLow(candles.slice(Math.max(0, shiftEnd - 52), shiftEnd));
    }
  }

  const lastBarRange = Math.max(lastCandle.high - lastCandle.low, 0);
  const isExtremeSpike = lastBarRange > atr * 2.6;
  const isFlatTrend = Math.abs(ema9 - ema21) <= atr * 0.05;
  const macroBullish = price >= emaLong;

  // Estimasi biaya transaksi (round-trip) lebih sesuai jenis aset
  const roundTripCostMap = {
    idx_stock: 0.0025,
    us_stock: 0.0005,
    forex: 0.00018,
    forex_jpy: 0.00018,
    forex_idr: 0.0025,
    commodity: 0.0003,
    crypto: 0.001,
    index: 0.0005,
  };
  const spreadSlippageRate = roundTripCostMap[kind] ?? 0.0006;
  const costAmount = price * spreadSlippageRate;

  function buildEngineResult(id, name, desc, biasBull, rawEntry, slP, tpP, distanceAtrLabel, customChecks) {
    // Bagi biaya round-trip secara tepat: 0.5 saat masuk + 0.5 saat keluar (tidak dobel)
    const halfCost = costAmount * 0.5;
    const netEntry = biasBull ? rawEntry + halfCost : rawEntry - halfCost;
    const rawRewardDist = biasBull ? tpP - netEntry : netEntry - tpP;
    const rawRiskDist = biasBull ? netEntry - slP : slP - netEntry;
    const netReward = Math.max(0, rawRewardDist - halfCost);
    const netRisk = Math.max(rawRiskDist + halfCost, price * 0.0004);
    const rrNet = +(netReward / netRisk).toFixed(2);
    const feePctOfRisk = Math.min(85, Math.max(1, Math.round((costAmount / netRisk) * 100)));

    const allChecks = [
      ...customChecks,
      {
        ok: rrNet >= 1.5,
        label: "Risk-reward bersih (setelah estimasi biaya) minimal 1:1.5",
        failReason: `RR bersih sesudah estimasi biaya hanya 1:${rrNet} (minimum aman 1:1.5)`,
      },
      {
        ok: rsi < 72 && rsi > 28,
        label: "Momentum RSI sehat (tidak ekstrem)",
        failReason: rsi >= 72
          ? `RSI ${rsi.toFixed(1)} jenuh beli (rawan koreksi turun)`
          : `RSI ${rsi.toFixed(1)} jenuh jual (rawan pantulan balik)`,
      },
      {
        ok: !isExtremeSpike,
        label: "Volatilitas lilin terkendali (bukan lonjakan liar)",
        failReason: "Terjadi lonjakan lilin ekstrem — tunggu pasar tenang dulu",
      },
      {
        ok: biasBull === macroBullish,
        label: `Searah tren besar (${hasFullEma200 ? "EMA 200" : `EMA ${emaLongLen}`})`,
        failReason: biasBull
          ? `Sinyal beli melawan tren besar di bawah EMA ${emaLongLen}`
          : `Sinyal jual melawan tren besar di atas EMA ${emaLongLen}`,
      },
      hasRealVolume
        ? {
            ok: lastVol >= avgVol * 0.6,
            label: "Aktivitas volume transaksi memadai",
            failReason: "Volume transaksi sangat tipis, rawan sinyal palsu",
          }
        : {
            skipped: true,
            label: "Volume transaksi (dilewati — volume OTC tidak tersedia)",
          },
    ];

    const evaluated = allChecks.filter((c) => !c.skipped);
    const skipped = allChecks.filter((c) => c.skipped);
    const passed = evaluated.filter((c) => c.ok);
    const failed = evaluated.filter((c) => !c.ok);
    const passedCount = passed.length;
    const totalCount = evaluated.length;

    const minPass = Math.max(totalCount - 1, Math.ceil(totalCount * 0.85));
    const readyToEnter =
      passedCount >= minPass &&
      rrNet >= 1.5 &&
      !isExtremeSpike &&
      biasBull === macroBullish &&
      totalCount >= 5;

    return {
      id,
      name,
      desc,
      bias: biasBull ? "BUY" : "SELL",
      passedCount,
      totalCount,
      readyToEnter,
      distanceAtr: distanceAtrLabel,
      feePctOfRisk,
      statusBadgeShort: readyToEnter ? `SIAP ${biasBull ? "BUY" : "SELL"}` : `PANTAU ${passedCount}/${totalCount}`,
      statusLabel: readyToEnter
        ? `🟢 SIAP ${biasBull ? "BUY" : "SELL"} (${passedCount}/${totalCount})`
        : `🟡 Tunggu konfirmasi ${biasBull ? "BUY" : "SELL"}`,
      arahanText: readyToEnter
        ? `Syarat terukur lolos. Eksekusi ${biasBull ? "BUY" : "SELL"} terukur dengan Stop Loss disiplin.`
        : `Jangan entry dulu; ${failed[0]?.failReason || "tunggu syarat konfirmasi terpenuhi."}`,
      entry: netEntry,
      sl: slP,
      tp: tpP,
      entryFmt: fmt(netEntry),
      slFmt: fmt(slP),
      tpFmt: fmt(tpP),
      rr: rrNet,
      passedList: passed.map((p) => p.label),
      failedList: failed.map((f) => ({ title: f.label, reason: f.failReason })),
      skippedList: skipped.map((s) => s.label),
    };
  }

  // 1. SNR (Support & Resistance)
  const distSnr = +(Math.min(Math.abs(price - swingLow), Math.abs(swingHigh - price)) / atr).toFixed(1);
  const snrBull = ema9 >= ema21;
  const snrTp = snrBull ? Math.max(swingHigh, price + atr * 2.0) : Math.min(swingLow, price - atr * 2.0);
  const snrRoomAtr = +(Math.abs(snrTp - price) / atr).toFixed(1);
  const snr = buildEngineResult(
    "snr", "snr", "Support & Resistance", snrBull, price,
    snrBull ? Math.min(swingLow - atr * 0.3, price - atr * 1.2) : Math.max(swingHigh + atr * 0.3, price + atr * 1.2),
    snrTp,
    `${distSnr} ATR`,
    [
      { ok: distSnr <= 1.2, label: "Harga bereaksi dekat zona SNR kunci", failReason: `Harga jauh dari zona SNR (${distSnr} ATR, maks 1.2 ATR)` },
      { ok: !isFlatTrend, label: "Arah ayunan SNR terbaca jelas", failReason: "EMA 9 & 21 masih mendatar (sideways)" },
      { ok: snrRoomAtr >= 1.2, label: "Ruang menuju target SNR cukup luas", failReason: `Ruang target terlalu sempit (${snrRoomAtr} ATR)` },
      { ok: price > swingLow && price < swingHigh, label: "Harga masih berada di dalam rentang", failReason: "Harga keluar rentang tanpa retest" },
      hasRealVolume
        ? { ok: lastVol >= avgVol * 0.75, label: "Volume pantulan terkonfirmasi", failReason: "Volume pantulan masih di bawah rata-rata" }
        : { skipped: true, label: "Volume pantulan (dilewati — data tanpa volume)" },
    ]
  );

  // 2. SMC (Struktur Pasar, Break of Structure & Sweep Nyata)
  const distSmc = +(Math.abs(price - ema21) / atr).toFixed(1);
  const smcBull = price > ema21 && ema9 > ema50;
  const hasRealBos = smcBull ? price > priorHigh || ema9 > priorHigh : price < priorLow || ema9 < priorLow;
  const hasRealSweep = smcBull ? bullSweep : bearSweep;
  const smc = buildEngineResult(
    "smc", "smc", "Struktur & Sweep (SMC Ringkas)", smcBull, price,
    smcBull ? price - atr * 1.25 : price + atr * 1.25,
    smcBull ? price + atr * 2.3 : price - atr * 2.3,
    `${distSmc} ATR`,
    [
      { ok: hasRealBos, label: "Break of Structure (BOS) menembus swing sebelumnya", failReason: "Harga belum menembus swing high/low sebelumnya" },
      hasRealVolume
        ? { ok: lastVol > avgVol * 1.1, label: "Lonjakan volume mendukung dorongan harga", failReason: "Belum ada dorongan volume di atas rata-rata" }
        : { skipped: true, label: "Dorongan volume besar (dilewati — data tanpa volume)" },
      { ok: distSmc <= 1.5, label: "Jarak pullback ke zona EMA 21 terkendali", failReason: `Harga terlalu jauh dari area pullback (${distSmc} ATR)` },
      { ok: hasRealSweep, label: "Terdeteksi sapuan sumbu (liquidity sweep) swing", failReason: "Belum ada sapuan sumbu di luar swing sebelumnya" },
      { ok: (ema21 > ema50) === smcBull, label: "Bias struktur jangka menengah selaras", failReason: "Bias jangka pendek berlawanan tren menengah" },
    ]
  );

  // 3. EMA 200 (jujur menyebut panjang periode sebenarnya bila < 200 lilin)
  const distEma = +(Math.abs(price - emaLong) / atr).toFixed(1);
  const emaBull = price > emaLong && ema9 > ema21;
  const emaSlopeAligned = emaBull ? emaLong > emaLongPrev : emaLong < emaLongPrev;
  const emaLabel = hasFullEma200 ? "EMA 200" : `EMA ${emaLongLen} (data < 200)`;
  const emaEngine = buildEngineResult(
    "ema200", "ema200", `Tren Utama ${emaLabel}`, emaBull, price,
    emaBull ? Math.min(ema50, price - atr * 1.3) : Math.max(ema50, price + atr * 1.3),
    emaBull ? price + atr * 2.4 : price - atr * 2.4,
    `${distEma} ATR`,
    [
      { ok: emaBull ? price > emaLong : price < emaLong, label: `Posisi harga selaras ${emaLabel}`, failReason: `Harga tertahan di sisi berlawanan ${emaLabel}` },
      { ok: (ema9 > ema21) === emaBull, label: "Persilangan EMA 9 & 21 searah", failReason: "EMA 9 & EMA 21 belum searah" },
      { ok: Math.abs(price - ema21) <= atr * 1.5, label: "Jarak pullback ke EMA 21 ideal", failReason: "Harga terlalu jauh dari EMA 21" },
      { ok: (ema21 > ema50) === emaBull, label: "Susunan EMA 21 & 50 rapi", failReason: "Susunan rata-rata bergerak masih kusut" },
      { ok: emaSlopeAligned, label: `Kemiringan ${emaLabel} mendukung arah tren`, failReason: `Garis ${emaLabel} masih mengarah berlawanan/datar` },
    ]
  );

  // 4. Ichimoku Cloud Asli (Tenkan, Kijun, Kumo Senkou A/B & Chikou Span)
  const distIchi = +(Math.abs(price - kijun) / atr).toFixed(1);
  const ichiBull = tenkan >= kijun && price >= kijun;
  const kumoTop = spanA !== null && spanB !== null ? Math.max(spanA, spanB) : null;
  const kumoBot = spanA !== null && spanB !== null ? Math.min(spanA, spanB) : null;
  const ichimoku = buildEngineResult(
    "ichimoku", "ichimoku", "Ichimoku Cloud (Asli)", ichiBull, price,
    ichiBull ? kijun - atr * 0.5 : kijun + atr * 0.5,
    ichiBull ? price + atr * 2.2 : price - atr * 2.2,
    `${distIchi} ATR`,
    [
      { ok: ichiBull ? tenkan > kijun : tenkan < kijun, label: "Tenkan & Kijun berpotongan searah", failReason: "Garis Tenkan & Kijun masih mendatar/berlawanan" },
      { ok: ichiBull ? price > kijun : price < kijun, label: "Harga bertahan di atas/bawah Kijun", failReason: "Harga belum menembus garis Kijun" },
      kumoTop !== null
        ? {
            ok: ichiBull ? price > kumoTop : price < kumoBot,
            label: "Harga berada di luar awan Kumo (Senkou A/B)",
            failReason: "Harga masih di dalam atau di sisi lawan awan Kumo",
          }
        : { skipped: true, label: "Awan Kumo (dilewati — butuh ≥ 78 lilin)" },
      { ok: distIchi <= 1.5, label: "Jarak harga ke Kijun terkendali", failReason: `Jarak ke Kijun terlalu jauh (${distIchi} ATR)` },
      chikouRefClose !== null
        ? {
            ok: ichiBull ? price > chikouRefClose : price < chikouRefClose,
            label: "Chikou Span (vs harga 26 lilin lalu) mendukung",
            failReason: "Chikou Span masih tertahan di bawah/atas harga 26 lilin lalu",
          }
        : { skipped: true, label: "Chikou Span (dilewati — butuh ≥ 52 lilin)" },
    ]
  );

  // 5. Fibonacci Retracement (mengukur arah pullback sebenarnya)
  const fibBull = ema9 >= ema21;
  const fib618 = fibBull ? swingHigh - swingRange * 0.618 : swingLow + swingRange * 0.618;
  const fib382 = fibBull ? swingHigh - swingRange * 0.382 : swingLow + swingRange * 0.382;
  const fibDistAtr = +(Math.abs(price - fib618) / atr).toFixed(2);
  const fibTp = fibBull ? swingHigh : swingLow;
  const fibRoomAtr = +(Math.abs(fibTp - price) / atr).toFixed(1);
  const fibonacci = buildEngineResult(
    "fibonacci", "fibonacci", "Retracement 0.382 – 0.618", fibBull, price,
    fibBull ? swingLow - atr * 0.25 : swingHigh + atr * 0.25,
    fibTp,
    `${fibDistAtr} ATR`,
    [
      {
        ok: fibDistAtr <= 0.75 || Math.abs(price - fib382) <= atr * 0.65,
        label: "Harga masuk zona emas Fibonacci (38.2%–61.8%)",
        failReason: `Jarak ke level 61,8%: ${fibDistAtr} ATR (maksimum 0,75 ATR)`,
      },
      { ok: (ema21 > ema50) === fibBull, label: "Bias timeframe menengah selaras", failReason: "Bias menengah berlawanan dengan rencana" },
      { ok: price > swingLow && price < swingHigh, label: "Harga masih berada di dalam rentang ayunan", failReason: "Ayunan Fibonacci sudah tertembus penuh" },
      { ok: fibRoomAtr >= 1.0, label: "Target swing memiliki ruang gerak memadai", failReason: `Harga sudah sangat dekat target swing (${fibRoomAtr} ATR)` },
      hasRealVolume
        ? { ok: lastVol >= avgVol * 0.7, label: "Volume reaksi di area retracement", failReason: "Volume reaksi di level Fib masih rendah" }
        : { skipped: true, label: "Volume reaksi (dilewati — data tanpa volume)" },
    ]
  );

  return {
    snr,
    smc,
    ema200: emaEngine,
    ichimoku,
    fibonacci,
    hasRealVolume,
    emaLongPeriod: emaLongLen,
    list: [snr, smc, emaEngine, ichimoku, fibonacci],
  };
}

function runMarketAnalysis(candles, assetInfo, userName = "Trader") {
  if (!Array.isArray(candles) || candles.length < 15) {
    return {
      score: 0,
      status: "DATA KURANG",
      action: "WAIT",
      actionLabel: "⏳ DATA KURANG",
      rsi: "50.0",
      atrFormatted: "-",
      ema9: 0, ema21: 0, ema50: 0, atr: 0,
      support: 0, resistance: 0,
      entryPrice: 0, tpPrice: 0, slPrice: 0,
      entryFormatted: "-", tpFormatted: "-", slFormatted: "-",
      tpPercent: 0, slPercent: 0, rrRatio: 0,
      hasRealVolume: false,
      engines: null,
      humanText: `Halo ${userName}, data grafik ${assetInfo.name} belum cukup untuk dianalisis.`,
    };
  }

  const closes = candles.map((c) => c.close);
  const price = closes[closes.length - 1];
  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, Math.min(50, closes.length));
  const rsi = calculateRSI(closes, 14);
  const atr = calculateATR(candles, 14) || price * 0.002;

  const recent30 = candles.slice(-30);
  const support = Math.min(...recent30.map((c) => c.low));
  const resistance = Math.max(...recent30.map((c) => c.high));

  const engines = evaluateFiveEngines(candles, assetInfo);
  const activeKey = (typeof state !== "undefined" && state.activeEngine) || "fibonacci";
  const chosen = engines[activeKey] || engines.fibonacci;

  const tpPercent = +Math.abs(((chosen.tp - price) / price) * 100).toFixed(2);
  const slPercent = +Math.abs(((price - chosen.sl) / price) * 100).toFixed(2);
  const score = chosen.totalCount > 0 ? Math.round((chosen.passedCount / chosen.totalCount) * 100) : 0;
  const action = chosen.readyToEnter ? chosen.bias : "WAIT";
  const fmt = (n) => fmtPrice(n, assetInfo?.isStock, assetInfo?.currency, assetInfo?.symbol);

  const isFlat = Math.abs(ema9 - ema21) <= atr * 0.05;
  const status = chosen.readyToEnter
    ? chosen.bias === "BUY" ? "BULLISH" : "BEARISH"
    : isFlat || rsi >= 72 || rsi <= 28
    ? "NETRAL/SIDEWAYS"
    : chosen.bias === "BUY" ? "CENDERUNG NAIK" : "CENDERUNG TURUN";

  const arahKata = chosen.bias === "BUY" ? "NAIK" : "TURUN";
  const volNote = engines.hasRealVolume ? "" : " Catatan: volume OTC tidak tersedia dari sumber data.";
  const humanText = chosen.readyToEnter
    ? `Halo ${userName}, pada ${assetInfo.name}, mesin ${chosen.name.toUpperCase()} lolos ${chosen.passedCount} dari ${chosen.totalCount} syarat terukur untuk skenario ${arahKata}. Entry ${chosen.entryFmt}, Stop Loss ${chosen.slFmt}, Take Profit ${chosen.tpFmt}.${volNote}`
    : `Halo ${userName}, pada ${assetInfo.name}, mesin ${chosen.name.toUpperCase()} baru lolos ${chosen.passedCount} dari ${chosen.totalCount} syarat terukur, jadi sebaiknya menunggu dulu. ${chosen.failedList[0]?.reason || ""}${volNote}`;

  return {
    score,
    status,
    action,
    actionLabel: chosen.statusLabel,
    rsi: rsi.toFixed(1),
    atrFormatted: fmt(atr),
    ema9, ema21, ema50, atr,
    support,
    resistance,
    supportFormatted: fmt(support),
    resistanceFormatted: fmt(resistance),
    entryPrice: chosen.entry,
    tpPrice: chosen.tp,
    slPrice: chosen.sl,
    entryFormatted: chosen.entryFmt,
    tpFormatted: chosen.tpFmt,
    slFormatted: chosen.slFmt,
    tpPercent,
    slPercent,
    rrRatio: chosen.rr,
    hasRealVolume: engines.hasRealVolume,
    emaLongPeriod: engines.emaLongPeriod,
    engines,
    activeEngineObj: chosen,
    humanText,
  };
}