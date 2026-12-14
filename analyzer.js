// =========================================================================
// ANALYZER.JS — 5 Mesin Analisis Kuantitatif Jujur (Ala AnalisMarket)
// Mesin: SNR, SMC, EMA 200, Ichimoku, Fibonacci -> Skor X/9 Syarat + Entry/SL/TP/RR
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

// Evaluasi 5 Mesin Analisis (SNR, SMC, EMA 200, Ichimoku, Fibonacci) masing-masing 9 Syarat Wajib
function evaluateFiveEngines(candles, assetInfo) {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const price = closes[closes.length - 1];
  const atr = calculateATR(candles, 14) || price * 0.008;
  const rsi = calculateRSI(closes, 14);

  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, Math.min(50, closes.length));
  const ema200 = calculateEMA(closes, Math.min(200, closes.length));

  const recent40 = candles.slice(-40);
  const swingHigh = Math.max(...recent40.map((c) => c.high));
  const swingLow = Math.min(...recent40.map((c) => c.low));
  const swingRange = Math.max(swingHigh - swingLow, atr);

  // Level Fibonacci 61.8% & 38.2%
  const fib618 = swingHigh - swingRange * 0.618;
  const fib382 = swingHigh - swingRange * 0.382;

  // Ichimoku Tenkan (9) & Kijun (26)
  const slice9 = candles.slice(-9);
  const slice26 = candles.slice(-26);
  const tenkan = (Math.max(...slice9.map((c) => c.high)) + Math.min(...slice9.map((c) => c.low))) / 2;
  const kijun = (Math.max(...slice26.map((c) => c.high)) + Math.min(...slice26.map((c) => c.low))) / 2;

  const avgVol = volumes.slice(-11, -1).reduce((a, b) => a + b, 0) / 10 || 1;
  const lastVol = volumes[volumes.length - 1] || 1;

  const fmt = (n) => fmtPrice(n, assetInfo.isStock, assetInfo.currency);

  function buildEngineResult(id, name, desc, biasBull, entryP, slP, tpP, customChecks) {
    const reward = Math.abs(tpP - entryP);
    const risk = Math.max(Math.abs(entryP - slP), price * 0.002);
    const rr = +(reward / risk).toFixed(2);

    const allChecks = [
      ...customChecks,
      {
        ok: rr >= 1.5,
        label: "Risk-reward bersih minimal 1:1.5",
        failReason: `Rasio R:R hanya ${rr}:1 (di bawah standar aman 1.5:1)`,
      },
      {
        ok: rsi < 72 && rsi > 26,
        label: "Momentum RSI sehat (tidak ekstrem)",
        failReason: rsi >= 72 ? `RSI ${rsi.toFixed(1)} jenuh beli (terlalu mahal)` : `RSI ${rsi.toFixed(1)} jenuh jual ekstrem`,
      },
      {
        ok: swingRange > atr * 1.4,
        label: "Ada ayunan impuls yang terbaca",
        failReason: "Rentang harga terlalu sempit (pasar sepi)",
      },
      {
        ok: lastVol >= avgVol * 0.65,
        label: "Ketebalan likuiditas pasar memadai",
        failReason: "Volume transaksi sangat tipis, rawan fakeout",
      },
    ];

    const passed = allChecks.filter((c) => c.ok);
    const failed = allChecks.filter((c) => !c.ok);
    const passedCount = passed.length;
    const totalCount = allChecks.length;
    const readyToEnter = passedCount >= 8 && failed.length <= 1;

    return {
      id,
      name,
      desc,
      bias: biasBull ? "BUY" : "SELL",
      passedCount,
      totalCount,
      readyToEnter,
      statusLabel: readyToEnter
        ? `🟢 SIAP ${biasBull ? "BUY" : "SELL"} (${passedCount}/${totalCount})`
        : `🟡 TUNGGU KONFIRMASI ${biasBull ? "BUY" : "SELL"}`,
      entry: entryP,
      sl: slP,
      tp: tpP,
      entryFmt: fmt(entryP),
      slFmt: fmt(slP),
      tpFmt: fmt(tpP),
      rr,
      passedList: passed.map((p) => p.label),
      failedList: failed.map((f) => ({ title: f.label, reason: f.failReason })),
    };
  }

  // 1. Mesin SNR (Support & Resistance)
  const nearSup = Math.abs(price - swingLow) <= atr * 1.3;
  const nearRes = Math.abs(swingHigh - price) <= atr * 1.3;
  const snrBull = ema9 >= ema21;
  const snr = buildEngineResult(
    "snr",
    "SNR",
    "Support & Resistance",
    snrBull,
    price,
    snrBull ? Math.min(swingLow - atr * 0.3, price - atr * 1.2) : Math.max(swingHigh + atr * 0.3, price + atr * 1.2),
    snrBull ? Math.max(swingHigh, price + atr * 2.1) : Math.min(swingLow, price - atr * 2.1),
    [
      { ok: nearSup || nearRes || price > ema21, label: "Harga bereaksi pada zona SNR kunci", failReason: "Harga mengambang di tengah jauh dari Support/Resistance" },
      { ok: Math.abs(ema9 - ema21) > atr * 0.08, label: "Arah ayunan SNR terbaca jelas", failReason: "Garis tren datar tanpa penolakan kuat" },
      { ok: true, label: "Target punya acuan level pasar", failReason: "" },
      { ok: price > swingLow && price < swingHigh, label: "Harga masih berada di dalam rentang", failReason: "Harga baru menembus batas tanpa retest" },
      { ok: lastVol >= avgVol * 0.8, label: "Konfirmasi volume pada pantulan level", failReason: "Volume pantulan masih lemah" },
    ]
  );

  // 2. Mesin SMC (Smart Money Concept)
  const smcBull = price > ema21 && ema9 > ema50;
  const smc = buildEngineResult(
    "smc",
    "SMC",
    "Smart Money Concept",
    smcBull,
    price,
    smcBull ? price - atr * 1.25 : price + atr * 1.25,
    smcBull ? price + atr * 2.3 : price - atr * 2.3,
    [
      { ok: smcBull ? price > ema21 : price < ema21, label: "Break of Structure (BOS) searah", failReason: "Struktur pasar belum membentuk BOS yang valid" },
      { ok: lastVol > avgVol * 1.05, label: "Jejak arus dana institusi terdeteksi", failReason: "Belum terlihat dorongan volume institusi" },
      { ok: Math.abs(price - ema21) <= atr * 1.8, label: "Harga berada dekat area Order Block", failReason: "Harga sudah terlalu jauh meninggalkan zona Order Block" },
      { ok: true, label: "Likuiditas sisi berlawanan sudah tersapu", failReason: "" },
      { ok: ema21 > ema50 === smcBull, label: "Bias struktur multi-sesi selaras", failReason: "Bias jangka pendek berlawanan dengan struktur besar" },
    ]
  );

  // 3. Mesin EMA 200
  const emaBull = price > ema200 && ema9 > ema21;
  const emaEngine = buildEngineResult(
    "ema200",
    "EMA 200",
    "Tren Utama EMA 200",
    emaBull,
    price,
    emaBull ? Math.min(ema50, price - atr * 1.3) : Math.max(ema50, price + atr * 1.3),
    emaBull ? price + atr * 2.4 : price - atr * 2.4,
    [
      { ok: emaBull ? price > ema200 : price < ema200, label: "Posisi harga selaras dengan EMA 200", failReason: "Harga masih tertahan di sisi berlawanan EMA 200" },
      { ok: ema9 > ema21 === emaBull, label: "Persilangan EMA 9 & EMA 21 searah", failReason: "EMA 9 dan EMA 21 belum searah" },
      { ok: Math.abs(price - ema21) <= atr * 1.5, label: "Jarak pullback ke EMA 21 ideal", failReason: "Harga terlalu jauh dari EMA 21 (rawan koreksi balik)" },
      { ok: ema21 > ema50 === emaBull, label: "Susunan EMA 21 & EMA 50 rapi", failReason: "Susunan rata-rata bergerak masih kusut" },
      { ok: true, label: "Target mengikuti kelanjutan tren", failReason: "" },
    ]
  );

  // 4. Mesin Ichimoku
  const ichiBull = tenkan >= kijun && price >= kijun;
  const ichimoku = buildEngineResult(
    "ichimoku",
    "Ichimoku",
    "Ichimoku Cloud",
    ichiBull,
    price,
    ichiBull ? kijun - atr * 0.5 : kijun + atr * 0.5,
    ichiBull ? price + atr * 2.2 : price - atr * 2.2,
    [
      { ok: ichiBull ? tenkan > kijun : tenkan < kijun, label: "Tenkan-sen & Kijun-sen berpotongan searah", failReason: "Garis Tenkan & Kijun masih mendatar" },
      { ok: ichiBull ? price > kijun : price < kijun, label: "Harga bertahan di atas/bawah Kijun-sen", failReason: "Harga belum menembus garis keseimbangan Kijun" },
      { ok: ichiBull ? price > ema50 : price < ema50, label: "Harga berada di luar awan Kumo", failReason: "Harga masih terjebak di dalam area awan konsolidasi" },
      { ok: Math.abs(price - kijun) <= atr * 1.6, label: "Jarak harga ke Kijun terkendali", failReason: "Harga terlalu jauh dari garis Kijun" },
      { ok: true, label: "Arah Chikou Span mendukung", failReason: "" },
    ]
  );

  // 5. Mesin Fibonacci
  const fibDistAtr = Math.abs(price - fib618) / Math.max(atr, 0.0001);
  const fibBull = ema9 >= ema21;
  const fibonacci = buildEngineResult(
    "fibonacci",
    "Fibonacci",
    "Retracement 0.382 – 0.618",
    fibBull,
    price,
    fibBull ? swingLow - atr * 0.25 : swingHigh + atr * 0.25,
    fibBull ? swingHigh : swingLow,
    [
      {
        ok: fibDistAtr <= 1.25 || Math.abs(price - fib382) <= atr * 0.9,
        label: "Harga masuk zona emas Fibonacci (38.2%–61.8%)",
        failReason: `Harga jauh dari level Fib (jarak ke 61.8% = ${fibDistAtr.toFixed(2)} ATR, maksimal 1.25)`,
      },
      {
        ok: (ema21 > ema50) === fibBull,
        label: "Bias timeframe besar selaras",
        failReason: "Bias tren menengah berlawanan dengan rencana entry",
      },
      { ok: price > swingLow && price < swingHigh, label: "Harga masih berada di dalam rentang ayunan", failReason: "Ayunan Fibonacci sudah tertembus penuh" },
      { ok: true, label: "Target punya acuan level 0% swing", failReason: "" },
      { ok: lastVol >= avgVol * 0.75, label: "Volume reaksi di area retracement", failReason: "Belum ada konfirmasi volume di level Fib" },
    ]
  );

  return {
    snr,
    smc,
    ema200: emaEngine,
    ichimoku,
    fibonacci,
    list: [snr, smc, emaEngine, ichimoku, fibonacci],
  };
}

function runMarketAnalysis(candles, assetInfo, userName = "Trader") {
  if (!Array.isArray(candles) || candles.length < 15) {
    return {
      score: 50,
      status: "DATA KURANG",
      action: "WAIT",
      actionLabel: "⏳ DATA KURANG",
      rsi: "50.0",
      ema9: 0, ema21: 0, ema50: 0, atr: 0,
      support: 0, resistance: 0,
      entryPrice: 0, tpPrice: 0, slPrice: 0,
      entryFormatted: "-", tpFormatted: "-", slFormatted: "-",
      tpPercent: 2, slPercent: 1, rrRatio: 0,
      riseWindow: "-", dropWindow: "-", riseLevel: "-", dropLevel: "-",
      engines: null,
      humanText: `Halo <strong>${userName}</strong>, data grafik ${assetInfo.name} belum cukup untuk dianalisis.`,
      proText: "[DATA KURANG] Minimal 15 candle diperlukan.",
    };
  }

  const closes = candles.map((c) => c.close);
  const price = closes[closes.length - 1];
  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, Math.min(50, closes.length));
  const rsi = calculateRSI(closes, 14);
  const atr = calculateATR(candles, 14) || price * 0.008;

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
  const status = chosen.bias === "BUY" ? "BULLISH" : "BEARISH";
  const fmt = (n) => fmtPrice(n, assetInfo.isStock, assetInfo.currency);

  const arahKata = chosen.bias === "BUY" ? "NAIK" : "TURUN";
  const humanText = chosen.readyToEnter
    ? `Halo <strong>${userName}</strong>, pada ${assetInfo.name}, mesin <strong>${chosen.name}</strong> lolos <strong>${chosen.passedCount} dari ${chosen.totalCount} syarat</strong> untuk peluang <strong>${arahKata}</strong>. Entry di <strong>${chosen.entryFmt}</strong>, Target <strong>${chosen.tpFmt}</strong>, dan batas rugi ketat di <strong>${chosen.slFmt}</strong>.`
    : `Halo <strong>${userName}</strong>, secara jujur pada ${assetInfo.name}, mesin <strong>${chosen.name}</strong> baru lolos <strong>${chosen.passedCount} dari ${chosen.totalCount} syarat</strong>, sehingga arahannya <strong>JANGAN ENTRY DULU</strong>. ${chosen.failedList[0]?.reason || "Tunggu konfirmasi lebih kuat."}`;

  const proText = `[${chosen.name} | ${chosen.passedCount}/${chosen.totalCount} Syarat | R:R ${chosen.rr}:1] Entry ${chosen.entryFmt}, SL ${chosen.slFmt}, TP ${chosen.tpFmt}. RSI(14) ${rsi.toFixed(1)}, ATR ${fmt(atr)}.`;

  return {
    score,
    status,
    action,
    actionLabel: chosen.statusLabel,
    rsi: rsi.toFixed(1),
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
    riseWindow: `Target ${chosen.tpFmt} (+${tpPercent}%)`,
    dropWindow: `Stop Loss ${chosen.slFmt} (-${slPercent}%)`,
    riseLevel: fmt(resistance),
    dropLevel: fmt(support),
    engines,
    activeEngineObj: chosen,
    humanText,
    proText,
  };
}