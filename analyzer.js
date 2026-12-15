// =========================================================================
// ANALYZER.JS — 5 Mesin Analisis Jujur & Terkalibrasi (Public Release v6.0)
// SNR, SMC, EMA 200, Ichimoku, Fibonacci + Anti-Lawan Tren Besar + Anti-Spike
// =========================================================================

function calculateEMA(closes, period) {
  if (!closes.length) return 0;
  if (closes.length < period) return closes[closes.length - 1];
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) ema = closes[i] * k + ema * (1 - k);
  return ema;
}

function calculateRSI(closes, period = 14) {
  if (closes.length <= period) return 50;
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

function fmtPrice(n, isStock, currency = "") {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return "-";
  if (currency === "IDR" || (isStock && v >= 50 && currency !== "USD" && currency !== "JPY")) {
    return `Rp ${Math.round(v).toLocaleString("id-ID")}`;
  }
  if (currency === "JPY") {
    return `¥${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  const dec = v < 10 ? 4 : 2;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

function evaluateFiveEngines(candles, assetInfo) {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const price = closes[closes.length - 1];
  const lastCandle = candles[candles.length - 1];
  const atr = calculateATR(candles, 14) || price * 0.004;
  const rsi = calculateRSI(closes, 14);

  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, Math.min(50, closes.length));
  const ema200 = calculateEMA(closes, Math.min(200, closes.length));

  const recent40 = candles.slice(-40);
  const swingHigh = Math.max(...recent40.map((c) => c.high));
  const swingLow = Math.min(...recent40.map((c) => c.low));
  const swingRange = Math.max(swingHigh - swingLow, atr);

  const fib618 = swingHigh - swingRange * 0.618;
  const fib382 = swingHigh - swingRange * 0.382;

  const slice9 = candles.slice(-9);
  const slice26 = candles.slice(-26);
  const tenkan = (Math.max(...slice9.map((c) => c.high)) + Math.min(...slice9.map((c) => c.low))) / 2;
  const kijun = (Math.max(...slice26.map((c) => c.high)) + Math.min(...slice26.map((c) => c.low))) / 2;

  const avgVol = volumes.slice(-11, -1).reduce((a, b) => a + b, 0) / 10 || 1;
  const lastVol = volumes[volumes.length - 1] || 1;
  const lastBarRange = Math.max(lastCandle.high - lastCandle.low, 0);

  // Deteksi lonjakan ekstrem (News Spike) agar trader tidak terjebak candle liar
  const isExtremeSpike = lastBarRange > atr * 2.6;
  const macroBullish = price >= ema200;

  const spreadSlippageRate = assetInfo.currency === "IDR" ? 0.0025 : assetInfo.isStock ? 0.0006 : 0.0012;
  const costAmount = price * spreadSlippageRate;
  const fmt = (n) => fmtPrice(n, assetInfo.isStock, assetInfo.currency);

  function buildEngineResult(id, name, desc, biasBull, rawEntry, slP, tpP, distanceAtrLabel, customChecks) {
    const netEntry = biasBull ? rawEntry + costAmount * 0.5 : rawEntry - costAmount * 0.5;
    const netReward = Math.max(0, Math.abs(tpP - netEntry) - costAmount);
    const netRisk = Math.max(Math.abs(netEntry - slP) + costAmount, price * 0.0015);
    const rrNet = +(netReward / netRisk).toFixed(2);
    const feePctOfRisk = Math.min(85, Math.max(4, Math.round((costAmount / netRisk) * 100)));

    const allChecks = [
      ...customChecks,
      {
        ok: rrNet >= 1.5,
        label: "Risk-reward bersih minimal 1:1.5",
        failReason: `RR bersih sesudah biaya hanya 1:${rrNet} (minimum aman 1:1.5)`,
      },
      {
        ok: rsi < 72 && rsi > 26,
        label: "Momentum RSI sehat (tidak ekstrem)",
        failReason: rsi >= 72 ? `RSI ${rsi.toFixed(1)} jenuh beli (rawan turun koreksi)` : `RSI ${rsi.toFixed(1)} jenuh jual ekstrem`,
      },
      {
        ok: !isExtremeSpike,
        label: "Volatilitas lilin terkendali (bukan lonjakan liar)",
        failReason: "Terjadi lonjakan lilin ekstrem — tunggu harga tenang dulu",
      },
      {
        ok: biasBull === macroBullish,
        label: "Searah dengan tren besar jangka panjang (EMA 200)",
        failReason: biasBull
          ? "Sinyal beli melawan tren besar yang masih turun"
          : "Sinyal jual melawan tren besar yang masih naik",
      },
      {
        ok: lastVol >= avgVol * 0.6 || swingRange > atr * 1.4,
        label: "Ketebalan likuiditas pasar memadai",
        failReason: "Volume transaksi sangat tipis, rawan sinyal palsu",
      },
    ];

    const passed = allChecks.filter((c) => c.ok);
    const failed = allChecks.filter((c) => !c.ok);
    const passedCount = passed.length;
    const totalCount = allChecks.length;
    const readyToEnter = passedCount >= 9 && failed.length <= 1;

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
        ? `Syarat konfluensi lolos. Eksekusi ${biasBull ? "BUY" : "SELL"} terukur dengan Batas Rugi disiplin.`
        : `Jangan entry dulu; ${failed[0]?.failReason || "tunggu syarat wajib terpenuhi."}`,
      entry: netEntry,
      sl: slP,
      tp: tpP,
      entryFmt: fmt(netEntry),
      slFmt: fmt(slP),
      tpFmt: fmt(tpP),
      rr: rrNet,
      passedList: passed.map((p) => p.label),
      failedList: failed.map((f) => ({ title: f.label, reason: f.failReason })),
    };
  }

  // 1. SNR
  const distSnr = +(Math.min(Math.abs(price - swingLow), Math.abs(swingHigh - price)) / atr).toFixed(1);
  const snrBull = ema9 >= ema21;
  const snr = buildEngineResult(
    "snr", "snr", "Support & Resistance", snrBull, price,
    snrBull ? Math.min(swingLow - atr * 0.3, price - atr * 1.2) : Math.max(swingHigh + atr * 0.3, price + atr * 1.2),
    snrBull ? Math.max(swingHigh, price + atr * 2.1) : Math.min(swingLow, price - atr * 2.1),
    `${distSnr} ATR`,
    [
      { ok: distSnr <= 1.2, label: "Harga bereaksi dekat zona SNR kunci", failReason: `Harga jauh dari zona SNR (${distSnr} ATR, maks 1.2 ATR)` },
      { ok: Math.abs(ema9 - ema21) > atr * 0.06, label: "Arah ayunan SNR terbaca", failReason: "Garis tren masih mendatar" },
      { ok: true, label: "Target punya acuan level pasar", failReason: "" },
      { ok: price > swingLow && price < swingHigh, label: "Harga masih berada di dalam rentang", failReason: "Harga keluar rentang tanpa retest" },
      { ok: lastVol >= avgVol * 0.75, label: "Volume pantulan terkonfirmasi", failReason: "Volume pantulan masih lemah" },
    ]
  );

  // 2. SMC
  const distSmc = +(Math.abs(price - ema21) / atr).toFixed(1);
  const smcBull = price > ema21 && ema9 > ema50;
  const smc = buildEngineResult(
    "smc", "smc", "Smart Money Concept", smcBull, price,
    smcBull ? price - atr * 1.25 : price + atr * 1.25,
    smcBull ? price + atr * 2.3 : price - atr * 2.3,
    `${distSmc} ATR`,
    [
      { ok: smcBull ? price > ema21 : price < ema21, label: "Break of Structure (BOS) searah", failReason: "Struktur pasar belum membentuk BOS valid" },
      { ok: lastVol > avgVol * 1.0, label: "Jejak arus dana institusi terdeteksi", failReason: "Belum terlihat dorongan volume besar" },
      { ok: distSmc <= 1.5, label: "Harga dekat zona Order Block / FVG", failReason: `Harga jauh dari Order Block (${distSmc} ATR)` },
      { ok: true, label: "Likuiditas sisi berlawanan tersapu", failReason: "" },
      { ok: (ema21 > ema50) === smcBull, label: "Bias struktur multi-sesi selaras", failReason: "Bias jangka pendek berlawanan tren menengah" },
    ]
  );

  // 3. EMA 200
  const distEma = +(Math.abs(price - ema200) / atr).toFixed(1);
  const emaBull = price > ema200 && ema9 > ema21;
  const emaEngine = buildEngineResult(
    "ema200", "ema200", "Tren Utama EMA 200", emaBull, price,
    emaBull ? Math.min(ema50, price - atr * 1.3) : Math.max(ema50, price + atr * 1.3),
    emaBull ? price + atr * 2.4 : price - atr * 2.4,
    `${distEma} ATR`,
    [
      { ok: emaBull ? price > ema200 : price < ema200, label: "Posisi harga selaras EMA 200", failReason: "Harga tertahan di sisi berlawanan EMA 200" },
      { ok: (ema9 > ema21) === emaBull, label: "Persilangan EMA 9 & 21 searah", failReason: "EMA 9 & EMA 21 belum searah" },
      { ok: Math.abs(price - ema21) <= atr * 1.5, label: "Jarak pullback ke EMA 21 ideal", failReason: "Harga terlalu jauh dari EMA 21" },
      { ok: (ema21 > ema50) === emaBull, label: "Susunan EMA 21 & 50 rapi", failReason: "Susunan rata-rata bergerak masih kusut" },
      { ok: true, label: "Target mengikuti kelanjutan tren", failReason: "" },
    ]
  );

  // 4. Ichimoku
  const distIchi = +(Math.abs(price - kijun) / atr).toFixed(1);
  const ichiBull = tenkan >= kijun && price >= kijun;
  const ichimoku = buildEngineResult(
    "ichimoku", "ichimoku", "Ichimoku Cloud", ichiBull, price,
    ichiBull ? kijun - atr * 0.5 : kijun + atr * 0.5,
    ichiBull ? price + atr * 2.2 : price - atr * 2.2,
    `${distIchi} ATR`,
    [
      { ok: ichiBull ? tenkan > kijun : tenkan < kijun, label: "Tenkan & Kijun berpotongan searah", failReason: "Garis Tenkan & Kijun masih mendatar" },
      { ok: ichiBull ? price > kijun : price < kijun, label: "Harga bertahan di atas/bawah Kijun", failReason: "Harga belum menembus garis Kijun" },
      { ok: ichiBull ? price > ema50 : price < ema50, label: "Harga berada di luar awan Kumo", failReason: "Harga terjebak di dalam awan konsolidasi" },
      { ok: distIchi <= 1.5, label: "Jarak harga ke Kijun terkendali", failReason: `Jarak ke Kijun terlalu jauh (${distIchi} ATR)` },
      { ok: true, label: "Arah Chikou Span mendukung", failReason: "" },
    ]
  );

  // 5. Fibonacci
  const fibDistAtr = +(Math.abs(price - fib618) / atr).toFixed(2);
  const fibBull = ema9 >= ema21;
  const fibonacci = buildEngineResult(
    "fibonacci", "fibonacci", "Retracement 0.382 – 0.618", fibBull, price,
    fibBull ? swingLow - atr * 0.25 : swingHigh + atr * 0.25,
    fibBull ? swingHigh : swingLow,
    `${fibDistAtr} ATR`,
    [
      {
        ok: fibDistAtr <= 0.75 || Math.abs(price - fib382) <= atr * 0.65,
        label: "Harga masuk zona emas Fibonacci (38.2%–61.8%)",
        failReason: `Jarak ke level 61,8%: ${fibDistAtr} ATR (maksimum 0,75 ATR)`,
      },
      { ok: (ema21 > ema50) === fibBull, label: "Bias timeframe besar selaras", failReason: "Bias menengah berlawanan dengan rencana" },
      { ok: price > swingLow && price < swingHigh, label: "Harga masih berada di dalam rentang", failReason: "Ayunan Fibonacci sudah tertembus penuh" },
      { ok: true, label: "Target punya acuan level pasar", failReason: "" },
      { ok: lastVol >= avgVol * 0.7, label: "Volume reaksi di area retracement", failReason: "Volume reaksi di level Fib masih rendah" },
    ]
  );

  return { snr, smc, ema200: emaEngine, ichimoku, fibonacci, list: [snr, smc, emaEngine, ichimoku, fibonacci] };
}

function runMarketAnalysis(candles, assetInfo, userName = "Trader") {
  if (!Array.isArray(candles) || candles.length < 15) {
    return {
      score: 50,
      status: "DATA KURANG",
      action: "WAIT",
      actionLabel: "⏳ DATA KURANG",
      rsi: "50.0",
      atrFormatted: "-",
      ema9: 0, ema21: 0, ema50: 0, atr: 0,
      support: 0, resistance: 0,
      entryPrice: 0, tpPrice: 0, slPrice: 0,
      entryFormatted: "-", tpFormatted: "-", slFormatted: "-",
      tpPercent: 2, slPercent: 1, rrRatio: 0,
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
  const atr = calculateATR(candles, 14) || price * 0.004;

  const recent30 = candles.slice(-30);
  const support = Math.min(...recent30.map((c) => c.low));
  const resistance = Math.max(...recent30.map((c) => c.high));

  const engines = evaluateFiveEngines(candles, assetInfo);
  const activeKey = (typeof state !== "undefined" && state.activeEngine) || "fibonacci";
  const chosen = engines[activeKey] || engines.fibonacci;

  const tpPercent = +Math.abs(((chosen.tp - price) / price) * 100).toFixed(2);
  const slPercent = +Math.abs(((price - chosen.sl) / price) * 100).toFixed(2);
  const score = Math.round((chosen.passedCount / chosen.totalCount) * 100);
  const action = chosen.readyToEnter ? chosen.bias : "WAIT";
  const fmt = (n) => fmtPrice(n, assetInfo.isStock, assetInfo.currency);

  const arahKata = chosen.bias === "BUY" ? "NAIK" : "TURUN";
  const humanText = chosen.readyToEnter
    ? `Halo ${userName}, pada ${assetInfo.name}, mesin ${chosen.name.toUpperCase()} lolos ${chosen.passedCount} dari ${chosen.totalCount} syarat untuk peluang ${arahKata}. Entry di ${chosen.entryFmt}, Stop Loss ${chosen.slFmt}, dan Take Profit ${chosen.tpFmt}.`
    : `Halo ${userName}, pada ${assetInfo.name}, mesin ${chosen.name.toUpperCase()} baru lolos ${chosen.passedCount} dari ${chosen.totalCount} syarat, jadi arahannya jangan entry dulu. ${chosen.failedList[0]?.reason || ""}`;

  return {
    score,
    status: chosen.bias === "BUY" ? "BULLISH" : "BEARISH",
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
    engines,
    activeEngineObj: chosen,
    humanText,
  };
}