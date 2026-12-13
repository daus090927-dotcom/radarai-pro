// =========================================================================
// ANALYZER.JS — Mesin Kuantitatif Profesional, Tajam & Jujur (v3.0)
// EMA 9/21/50 + Wilder RSI(14) + MACD + ATR(14) + Real Swing S/R + Audit R:R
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
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgG = gain / period;
  let avgL = loss / period;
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
    const cur = slice[i];
    const prevClose = slice[i - 1].close;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose)
    );
    sum += tr;
  }
  return sum / Math.max(slice.length - 1, 1);
}

function calculateQuickMacd(closes) {
  if (closes.length < 26) return { macd: 0, signal: 0, hist: 0 };
  const k12 = 2 / 13, k26 = 2 / 27, k9 = 2 / 10;
  let e12 = closes[0], e26 = closes[0];
  const macdArr = [];
  for (let i = 0; i < closes.length; i++) {
    e12 = i === 0 ? closes[0] : closes[i] * k12 + e12 * (1 - k12);
    e26 = i === 0 ? closes[0] : closes[i] * k26 + e26 * (1 - k26);
    macdArr.push(e12 - e26);
  }
  let sig = macdArr[0];
  for (let i = 1; i < macdArr.length; i++) sig = macdArr[i] * k9 + sig * (1 - k9);
  const lastM = macdArr[macdArr.length - 1];
  return { macd: lastM, signal: sig, hist: lastM - sig };
}

function detectSupportResistance(candles) {
  const recent = candles.slice(-30);
  const support = Math.min(...recent.map((c) => c.low));
  const resistance = Math.max(...recent.map((c) => c.high));
  return { support, resistance };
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

function formatDateIndo(date) {
  return date.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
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
      entryPrice: 0, tpPrice: 0, slPrice: 0, invalidationPrice: 0,
      tpPercent: 2, slPercent: 1, rrRatio: 0,
      riseWindow: "-", dropWindow: "-", riseLevel: "-", dropLevel: "-",
      reasons: ["Jumlah candle terlalu sedikit untuk analisis objektif."],
      humanText: `Halo <strong>${userName}</strong>, data grafik ${assetInfo.name} belum cukup untuk dianalisis secara akurat. Coba pilih timeframe lain.`,
      proText: "[DATA KURANG] Minimal 15 candle diperlukan.",
    };
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const price = closes[closes.length - 1];

  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, Math.min(50, closes.length));
  const rsi = calculateRSI(closes, 14);
  const atr = calculateATR(candles, 14) || price * 0.008;
  const macd = calculateQuickMacd(closes);
  const sr = detectSupportResistance(candles);

  const prevVols = volumes.slice(-11, -1);
  const avgVol = prevVols.reduce((a, b) => a + b, 0) / (prevVols.length || 1);
  const lastVol = volumes[volumes.length - 1];
  const volumeRatio = avgVol > 0 ? lastVol / avgVol : 1;

  // Skor Objektif Berbasis Konfluensi Nyata
  let score = 50;
  const reasons = [];

  // 1. Struktur Tren (EMA 9 / 21 / 50)
  const bullTrend = ema9 > ema21 && price > ema21;
  const bearTrend = ema9 < ema21 && price < ema21;
  if (bullTrend) {
    score += price > ema50 ? 18 : 12;
    reasons.push(`Tren Naik: EMA9 di atas EMA21 dan harga bertahan di atas rata-rata menengah.`);
  } else if (bearTrend) {
    score -= price < ema50 ? 18 : 12;
    reasons.push(`Tren Turun: Penjual mendominasi, harga tertekan di bawah EMA21.`);
  } else {
    reasons.push(`Tren Mendatar (Sideways): EMA9 dan EMA21 saling berimpitan tanpa arah tegas.`);
  }

  // 2. Momentum (RSI Wilder & MACD)
  if (macd.hist > 0) score += 8;
  else if (macd.hist < 0) score -= 8;

  let overheatedWarning = false;
  if (rsi >= 72) {
    score -= 16;
    overheatedWarning = true;
    reasons.push(`⚠️ Peringatan Jujur: RSI ${rsi.toFixed(1)} sudah jenuh beli (mahal) — rawan koreksi, jangan FOMO.`);
  } else if (rsi <= 28) {
    score += 14;
    reasons.push(`Area Diskon: RSI ${rsi.toFixed(1)} jenuh jual — pantau konfirmasi lilin hijau pantulan.`);
  } else if (rsi >= 48 && rsi <= 66) {
    score += 6;
    reasons.push(`Momentum Sehat: RSI ${rsi.toFixed(1)} masih punya ruang bergerak normal.`);
  } else {
    reasons.push(`Momentum Lemah: RSI ${rsi.toFixed(1)} cenderung pasif.`);
  }

  // 3. Volume
  if (volumeRatio >= 1.25) {
    score += bullTrend ? 8 : bearTrend ? -8 : 0;
    reasons.push(`Arus Transaksi Ramai: Volume ${volumeRatio.toFixed(1)}x di atas rata-rata.`);
  }

  score = Math.min(88, Math.max(18, Math.round(score)));

  // Hitung Level Entry, TP, SL berbasis ATR & S/R Nyata
  const isBullBias = score >= 62 && !overheatedWarning;
  const isBearBias = score <= 38;

  let tpPrice, slPrice, invalidationPrice;
  if (isBearBias) {
    tpPrice = Math.max(price * 0.85, Math.min(sr.support, price - atr * 2.0));
    slPrice = Math.max(price + atr * 1.15, Math.min(sr.resistance, price + atr * 1.8));
    invalidationPrice = sr.resistance;
  } else {
    tpPrice = Math.max(sr.resistance, price + atr * 2.0);
    slPrice = Math.max(price * 0.85, Math.min(price - atr * 1.15, Math.max(sr.support, price - atr * 1.8)));
    invalidationPrice = sr.support;
  }

  const rewardDist = Math.abs(tpPrice - price);
  const riskDist = Math.max(Math.abs(price - slPrice), price * 0.002);
  const rrRatio = +(rewardDist / riskDist).toFixed(2);
  const tpPercent = +Math.min(18, Math.max(0.5, (rewardDist / price) * 100)).toFixed(2);
  const slPercent = +Math.min(8, Math.max(0.3, (riskDist / price) * 100)).toFixed(2);

  // Keputusan Akhir yang JUJUR: Jika R:R < 1.3 atau pasar datar, tolak entry (WAIT)
  let action = "WAIT";
  let status = "SIDEWAYS";
  let actionLabel = "🟡 WAIT & SEE (TUNGGU)";

  if (isBullBias && rrRatio >= 1.3) {
    action = "BUY";
    status = "BULLISH";
    actionLabel = "🟢 LAYAK BELI (BUY)";
  } else if (isBearBias && rrRatio >= 1.3) {
    action = "SELL";
    status = "BEARISH";
    actionLabel = "🔴 PELUANG JUAL (SELL)";
  } else if (overheatedWarning) {
    action = "WAIT";
    status = "OVERBOUGHT";
    actionLabel = "⚠️ RAWAN KOREKSI (JANGAN KEJAR)";
  } else if (rrRatio < 1.3) {
    reasons.push(`⚠️ Rasio Untung:Rugi (${rrRatio}:1) terlalu sempit — tunggu harga mundur ke area lebih murah.`);
  }

  const fmt = (n) => fmtPrice(n, assetInfo.isStock, assetInfo.currency);
  const today = formatDateIndo(new Date());
  const supFmt = fmt(sr.support);
  const resFmt = fmt(sr.resistance);
  const entryFmt = fmt(price);
  const tpFmt = fmt(tpPrice);
  const slFmt = fmt(slPrice);
  const invFmt = fmt(invalidationPrice);

  let humanText, proText, riseWindow, dropWindow;
  const riseLevel = resFmt;
  const dropLevel = supFmt;

  if (action === "BUY") {
    riseWindow = `Bertahan di atas ${supFmt} → target ${tpFmt}`;
    dropWindow = `Skenario batal jika jebol ${slFmt}`;
    humanText = `Halo <strong>${userName}</strong>, per ${today} struktur <strong>${assetInfo.name}</strong> mendukung <strong>BELI TERUKUR</strong> di area <strong>${entryFmt}</strong> (R:R ${rrRatio}:1). Target untung di <strong>${tpFmt}</strong> (+${tpPercent}%), dan wajib batasi rugi di <strong>${slFmt}</strong> (-${slPercent}%). Analisis ini berbasis data real-time, bukan jaminan profit.`;
    proText = `[BUY | Skor ${score}% | R:R ${rrRatio}:1] EMA9 ${fmt(ema9)} > EMA21 ${fmt(ema21)}, RSI(14) ${rsi.toFixed(1)}, ATR ${fmt(atr)}. Entry ${entryFmt}, TP ${tpFmt}, SL ${slFmt}. Invalidasi < ${invFmt}.`;
  } else if (action === "SELL") {
    riseWindow = `Sinyal balik baru valid jika tembus ${fmt(ema21)}`;
    dropWindow = `Tekanan jual aktif menuju ${tpFmt}`;
    humanText = `Halo <strong>${userName}</strong>, per ${today} <strong>${assetInfo.name}</strong> sedang <strong>TERTEKAN TURUN</strong> (skor ${score}%). Hindari menangkap pisau jatuh; untuk posisi SELL/Short, target di <strong>${tpFmt}</strong> dengan batas rugi <strong>${slFmt}</strong>. Jika hanya main spot, tunggu pantulan aman.`;
    proText = `[SELL | Skor ${score}% | R:R ${rrRatio}:1] EMA9 ${fmt(ema9)} < EMA21 ${fmt(ema21)}, RSI(14) ${rsi.toFixed(1)}, MACD ${macd.hist < 0 ? "Negatif" : "Netral"}. Target ${tpFmt}, SL ${slFmt}.`;
  } else {
    riseWindow = `Tunggu tembus atap ${resFmt}`;
    dropWindow = `Waspada jika jebol lantai ${supFmt}`;
    humanText = `Halo <strong>${userName}</strong>, secara jujur saat ini <strong>${assetInfo.name}</strong> <strong>BELUM IDEAL UNTUK MASUK PENUH</strong> (${overheatedWarning ? "harga sudah terlalu panas / RSI tinggi" : "arah pasar masih mendatar"}). Lebih aman menunggu harga menyentuh lantai <strong>${supFmt}</strong> atau menembus atap <strong>${resFmt}</strong> dengan volume kuat.`;
    proText = `[WAIT | Skor ${score}% | R:R ${rrRatio}:1] RSI(14) ${rsi.toFixed(1)}, rentang konsolidasi ${supFmt} – ${resFmt}. Disiplin menunggu breakout/retest terkonfirmasi.`;
  }

  return {
    score,
    status,
    action,
    actionLabel,
    rsi: rsi.toFixed(1),
    ema9, ema21, ema50, atr,
    support: sr.support,
    resistance: sr.resistance,
    supportFormatted: supFmt,
    resistanceFormatted: resFmt,
    entryPrice: price,
    tpPrice,
    slPrice,
    invalidationPrice,
    entryFormatted: entryFmt,
    tpFormatted: tpFmt,
    slFormatted: slFmt,
    invalidationFormatted: invFmt,
    tpPercent,
    slPercent,
    rrRatio,
    riseWindow,
    dropWindow,
    riseLevel,
    dropLevel,
    reasons,
    humanText,
    proText,
  };
}