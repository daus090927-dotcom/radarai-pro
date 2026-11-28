// =========================================================
// ANALYZER.JS — Mesin Indikator Teknikal, Kalender & Bahasa Manusia
// =========================================================

// 1. Hitung Exponential Moving Average (EMA)
function calculateEMA(closes, period) {
  if (closes.length < period) return closes[closes.length - 1] || 0;
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
  }
  return ema;
}

// 2. Hitung Relative Strength Index (RSI 14)
function calculateRSI(closes, period = 14) {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;

  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  if (losses === 0) return 100;
  const rs = (gains / period) / (losses / period);
  return 100 - 100 / (1 + rs);
}

// 3. Deteksi Otomatis Lantai Penahan (Support) & Atap Penahan (Resistance)
function detectSupportResistance(candles) {
  const recent = candles.slice(-24);
  const currentClose = recent[recent.length - 1].close;

  const lows = recent.map((c) => c.low);
  const highs = recent.map((c) => c.high);

  let support = Math.min(...lows);
  let resistance = Math.max(...highs);

  // Pastikan jarak target realistis (minimal 2% dari harga sekarang)
  if ((resistance - currentClose) / currentClose < 0.02) {
    resistance = currentClose * 1.045;
  }
  if ((currentClose - support) / currentClose < 0.015) {
    support = currentClose * 0.975;
  }

  const tpPercent = Math.min(15, Math.max(2.5, ((resistance - currentClose) / currentClose) * 100));
  const slPercent = Math.min(6, Math.max(1.5, ((currentClose - support) / currentClose) * 100));

  return {
    support,
    resistance,
    tpPercent: parseFloat(tpPercent.toFixed(1)),
    slPercent: parseFloat(slPercent.toFixed(1))
  };
}

// 4. Kalender Hari & Tanggal Otomatis (Lewati Sabtu/Minggu untuk Saham)
function getProjectedDateIndo(daysToAdd, isStock) {
  const date = new Date();
  let added = 0;

  while (added < daysToAdd) {
    date.setDate(date.getDate() + 1);
    const dayOfWeek = date.getDay(); // 0 = Minggu, 6 = Sabtu
    if (isStock && (dayOfWeek === 0 || dayOfWeek === 6)) {
      continue; // Lewati hari libur bursa saham
    }
    added++;
  }

  // Jika daysToAdd === 0 dan hari ini libur saham, geser ke Senin
  if (daysToAdd === 0 && isStock) {
    while (date.getDay() === 0 || date.getDay() === 6) {
      date.setDate(date.getDate() + 1);
    }
  }

  return date.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

// 5. Fungsi Utama Penggabung Skor & Penerjemah Bahasa Manusia
function runMarketAnalysis(candles, assetInfo, userName) {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const currentPrice = closes[closes.length - 1];

  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const rsi = calculateRSI(closes, 14);
  const sr = detectSupportResistance(candles);

  // Rata-rata volume 10 lilin terakhir vs lilin terbaru
  const avgVol = volumes.slice(-11, -1).reduce((a, b) => a + b, 0) / 10;
  const lastVol = volumes[volumes.length - 1];
  const volumeSurge = lastVol > avgVol * 1.15;

  // Hitung Skor Probabilitas Naik (0 - 100)
  let score = 50;
  if (ema9 > ema21) score += 14;
  else score -= 12;

  if (currentPrice > ema21) score += 8;
  else score -= 8;

  if (rsi < 35) score += 16; // Jenuh jual -> peluang pantulan naik
  else if (rsi >= 45 && rsi <= 65) score += 8; // Momentum naik sehat
  else if (rsi > 72) score -= 18; // Jenuh beli -> rawan koreksi turun

  if (volumeSurge) score += (ema9 >= ema21 ? 10 : -10);

  score = Math.min(89, Math.max(22, Math.round(score)));

  // Tentukan Jadwal Hari & Tanggal Naik / Rawan Turun
  const tglMulai = getProjectedDateIndo(0, assetInfo.isStock);
  const tglPuncak = getProjectedDateIndo(1, assetInfo.isStock);
  const tglKoreksi = getProjectedDateIndo(3, assetInfo.isStock);

  let status = "SIDEWAYS";
  let riseWindow = "";
  let dropWindow = "";
  let humanText = "";
  let proText = "";

  if (score >= 65) {
    status = "BULLISH";
    riseWindow = `${tglMulai} – ${tglPuncak}`;
    dropWindow = `Mulai ${tglKoreksi}`;
    humanText = `Halo <strong>${userName}</strong>, ${assetInfo.name} berpeluang <strong>NAIK</strong> pada <strong>${riseWindow}</strong> karena pembeli mulai ramai masuk dari area lantai penahan. Namun waspada rawan koreksi turun sekitar <strong>${tglKoreksi}</strong> saat menyentuh atap penahan.`;
    proText = `[BULLISH | Skor ${score}%] EMA-9 (${ema9.toFixed(2)}) > EMA-21 (${ema21.toFixed(2)}), RSI(14): ${rsi.toFixed(1)}. Proyeksi ekspansi menuju Resistance ${sr.resistance.toFixed(2)} pada ${riseWindow}; potensi profit-taking ${tglKoreksi}.`;
  } else if (score <= 40) {
    status = "BEARISH";
    riseWindow = `Menunggu pantulan setelah ${tglKoreksi}`;
    dropWindow = `${tglMulai} – ${tglPuncak}`;
    humanText = `Halo <strong>${userName}</strong>, waspada untuk ${assetInfo.name}. Indikator menunjukkan harga <strong>RAWAN TURUN</strong> pada <strong>${dropWindow}</strong> karena banyak pemilik aset sedang menjual. Tunggu harga tenang di lantai penahan sekitar <strong>${tglKoreksi}</strong> sebelum melirik masuk.`;
    proText = `[BEARISH | Skor ${score}%] Tekanan jual dominan (EMA-9 < EMA-21, RSI: ${rsi.toFixed(1)}). Potensi retest Support ${sr.support.toFixed(2)} pada ${dropWindow}.`;
  } else {
    status = "SIDEWAYS";
    riseWindow = `Potensi uji naik ${tglPuncak}`;
    dropWindow = `Batas aman bawah hingga ${tglKoreksi}`;
    humanText = `Halo <strong>${userName}</strong>, pergerakan ${assetInfo.name} hari ini (${tglMulai}) masih <strong>MENDATAR</strong>. Pembeli dan penjual sama kuat. Sebaiknya tunggu konfirmasi arah baru sekitar <strong>${tglPuncak}</strong> supaya modalmu lebih aman.`;
    proText = `[KONSOLIDASI | Skor ${score}%] RSI(14) netral di ${rsi.toFixed(1)}, spread EMA-9 & EMA-21 menyempit. Tunggu breakout dari rentang ${sr.support.toFixed(2)} – ${sr.resistance.toFixed(2)}.`;
  }

  return {
    score,
    status,
    rsi: rsi.toFixed(1),
    ema9,
    ema21,
    support: sr.support,
    resistance: sr.resistance,
    tpPercent: sr.tpPercent,
    slPercent: sr.slPercent,
    riseWindow,
    dropWindow,
    humanText,
    proText
  };
}