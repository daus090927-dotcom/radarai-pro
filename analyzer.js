// =========================================================
// ANALYZER.JS — Mesin indikator teknikal & penjelasan bahasa manusia (v2)
// Perubahan: RSI Wilder (sama dgn TradingView), support/resistance asli
// (tidak dikarang), "jendela waktu" diganti skenario jujur, guard data.
// =========================================================

function calculateEMA(closes, period) {
  if (!closes.length) return 0;
  if (closes.length < period) return closes[closes.length - 1];
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) ema = closes[i] * k + ema * (1 - k);
  return ema;
}

// RSI dengan smoothing Wilder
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

// Support/Resistance dari harga NYATA 24 candle terakhir
function detectSupportResistance(candles) {
  const recent = candles.slice(-24);
  const cur = recent[recent.length - 1].close;
  const support = Math.min(...recent.map((c) => c.low));
  const resistance = Math.max(...recent.map((c) => c.high));

  const upside = ((resistance - cur) / cur) * 100;
  const downside = ((cur - support) / cur) * 100;

  return {
    support,
    resistance,
    // Persentase hanya dibatasi untuk kalkulator risiko, level tetap asli
    tpPercent: parseFloat(Math.min(15, Math.max(1, upside)).toFixed(1)),
    slPercent: parseFloat(Math.min(6, Math.max(1, downside)).toFixed(1))
  };
}

function formatDateIndo(date) {
  return date.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
}

// Tanggal "mulai dipantau": hari ini, atau Senin berikutnya jika saham & akhir pekan
function getProjectedDateIndo(daysToAdd, isStock) {
  const date = new Date();
  let added = 0;
  while (added < daysToAdd) {
    date.setDate(date.getDate() + 1);
    if (isStock && (date.getDay() === 0 || date.getDay() === 6)) continue;
    added++;
  }
  if (isStock) while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
  return formatDateIndo(date);
}

function fmtPrice(n, isStock) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "-";
  const maxD = isStock && v >= 100 ? 0 : v >= 100 ? 2 : v >= 1 ? 3 : 6;
  return v.toLocaleString(isStock ? "id-ID" : "en-US", { minimumFractionDigits: 0, maximumFractionDigits: maxD });
}

function runMarketAnalysis(candles, assetInfo, userName) {
  if (!Array.isArray(candles) || candles.length < 22) {
    return {
      score: 50, status: "DATA KURANG", rsi: "50.0", ema9: 0, ema21: 0, support: 0, resistance: 0,
      tpPercent: 3, slPercent: 2, riseWindow: "-", dropWindow: "-", riseLevel: "-", dropLevel: "-",
      humanText: `Halo <strong>${userName}</strong>, data grafik ${assetInfo.name} belum cukup untuk dianalisis. Coba timeframe lain.`,
      proText: "[DATA KURANG] Minimal 22 candle diperlukan."
    };
  }

  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const price = closes[closes.length - 1];

  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const rsi = calculateRSI(closes, 14);
  const sr = detectSupportResistance(candles);

  const prevVols = volumes.slice(-11, -1);
  const avgVol = prevVols.reduce((a, b) => a + b, 0) / (prevVols.length || 1);
  const volumeSurge = avgVol > 0 && volumes[volumes.length - 1] > avgVol * 1.15;

  // Skor heuristik 0–100 (alat edukasi, bukan prediksi)
  let score = 50;
  score += ema9 > ema21 ? 14 : -12;
  score += price > ema21 ? 8 : -8;
  if (rsi < 35) score += 16;
  else if (rsi >= 45 && rsi <= 65) score += 8;
  else if (rsi > 72) score -= 18;
  if (volumeSurge) score += ema9 >= ema21 ? 10 : -10;
  score = Math.min(89, Math.max(22, Math.round(score)));

  const fmt = (n) => fmtPrice(n, assetInfo.isStock);
  const today = getProjectedDateIndo(0, assetInfo.isStock);
  const sup = fmt(sr.support);
  const res = fmt(sr.resistance);

  let status, riseWindow, dropWindow, humanText, proText;
  let riseLevel = `area resistance ${res}`;
  let dropLevel = `area support ${sup}`;

  if (score >= 65) {
    status = "BULLISH";
    riseWindow = `Skenario naik: bertahan di atas ${sup} → uji ${res}`;
    dropWindow = `Waspada koreksi bila turun di bawah ${sup}`;
    humanText = `Halo <strong>${userName}</strong>, per ${today} ${assetInfo.name} sedang condong <strong>NAIK</strong>: tren jangka pendek di atas tren menengah dan tenaga pasar sehat. Selama harga bertahan di atas lantai <strong>${sup}</strong>, ada ruang menuju atap <strong>${res}</strong>. Kalau lantai itu jebol, skenario naik batal. Ini analisis edukasi, bukan jaminan.`;
    proText = `[BULLISH | Skor ${score}%] EMA9 ${fmt(ema9)} > EMA21 ${fmt(ema21)}, RSI(14) ${rsi.toFixed(1)}${volumeSurge ? ", volume di atas rata-rata" : ""}. Support ${sup}, Resistance ${res}. Invalidasi: close di bawah support.`;
  } else if (score <= 40) {
    status = "BEARISH";
    riseLevel = `area EMA21 ${fmt(ema21)}`;
    riseWindow = `Belum ada sinyal balik; tunggu harga merebut kembali ${fmt(ema21)}`;
    dropWindow = `Skenario turun: tekanan jual → uji ${sup}`;
    humanText = `Halo <strong>${userName}</strong>, per ${today} ${assetInfo.name} sedang <strong>TERTEKAN</strong>: penjual lebih dominan. Harga rawan menguji lantai <strong>${sup}</strong>. Lebih aman menunggu harga tenang atau ada tanda berbalik sebelum melirik masuk.`;
    proText = `[BEARISH | Skor ${score}%] EMA9 ${fmt(ema9)} < EMA21 ${fmt(ema21)}, RSI(14) ${rsi.toFixed(1)}. Potensi retest support ${sup}. Sinyal balik: close di atas EMA21.`;
  } else {
    status = "SIDEWAYS";
    riseWindow = `Naik bila tembus ${res}`;
    dropWindow = `Turun bila jebol ${sup}`;
    humanText = `Halo <strong>${userName}</strong>, per ${today} ${assetInfo.name} masih <strong>MENDATAR</strong>. Pembeli dan penjual seimbang di antara <strong>${sup}</strong> dan <strong>${res}</strong>. Sabar menunggu salah satu batas ditembus supaya modalmu lebih aman.`;
    proText = `[KONSOLIDASI | Skor ${score}%] RSI(14) ${rsi.toFixed(1)} netral, EMA9/21 menyempit. Rentang ${sup} – ${res}. Tunggu breakout dengan konfirmasi volume.`;
  }

  return {
    score, status,
    rsi: rsi.toFixed(1),
    ema9, ema21,
    support: sr.support,
    resistance: sr.resistance,
    tpPercent: sr.tpPercent,
    slPercent: sr.slPercent,
    riseWindow, dropWindow, riseLevel, dropLevel, humanText, proText
  };
}
