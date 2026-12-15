// =========================================================================
// ML-PREDICTOR.JS — Machine Learning Pattern Classifier & Generative Simulator
// Melatih model probabilitas dari riwayat lilin + proyeksi 3 jalur skenario
// =========================================================================

window.mlState = {
  showProjection: true,
  lastPrediction: null,
};

let mlUpperSeries = null;
let mlMedianSeries = null;
let mlLowerSeries = null;

// Ekstraksi fitur teknikal terstandarisasi untuk input model ML
function extractMlFeatureVector(candles, idx) {
  if (idx < 21 || idx >= candles.length) return null;
  const c = candles[idx];
  const prev = candles[idx - 1];
  const prev5 = candles[idx - 5];
  const prev14 = candles[idx - 14];

  const ret1 = prev.close > 0 ? (c.close - prev.close) / prev.close : 0;
  const ret5 = prev5.close > 0 ? (c.close - prev5.close) / prev5.close : 0;
  const ret14 = prev14.close > 0 ? (c.close - prev14.close) / prev14.close : 0;

  const range = Math.max(c.high - c.low, c.close * 0.0005);
  const bodyRatio = (c.close - c.open) / range;
  const upperWickRatio = (c.high - Math.max(c.open, c.close)) / range;
  const lowerWickRatio = (Math.min(c.open, c.close) - c.low) / range;

  // Volatilitas lokal 10 lilin
  let sumSq = 0;
  let volSum = 0;
  for (let j = idx - 9; j <= idx; j++) {
    const r = candles[j - 1].close > 0 ? (candles[j].close - candles[j - 1].close) / candles[j - 1].close : 0;
    sumSq += r * r;
    volSum += candles[j].volume || 1;
  }
  const localVol = Math.sqrt(sumSq / 10) || 0.001;
  const avgVol = volSum / 10 || 1;
  const relVol = Math.min(3, (c.volume || 1) / avgVol) - 1;

  // Normalisasi z-score ringan
  return [
    Math.max(-3, Math.min(3, ret1 / localVol)),
    Math.max(-3, Math.min(3, ret5 / (localVol * 2.2))),
    Math.max(-3, Math.min(3, ret14 / (localVol * 3.7))),
    bodyRatio,
    lowerWickRatio - upperWickRatio,
    relVol,
  ];
}

function sigmoid(z) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

// 1. Latih Model ML (Gradient Descent Logistic + Non-Linear Interaction) pada riwayat lilin
function trainAndPredictMlProbability(candles) {
  const n = candles.length;
  if (n < 45) {
    return {
      bullProb: 50,
      bearProb: 50,
      confidence: 35,
      matchedSamples: 0,
      regimeLabel: "Data historis belum cukup",
      summaryText: "Menunggu minimal 45 lilin untuk melatih model ML.",
    };
  }

  const samples = [];
  const startIdx = Math.max(22, n - 320);
  for (let i = startIdx; i < n - 3; i++) {
    const x = extractMlFeatureVector(candles, i);
    if (!x) continue;
    // Target: apakah harga 3 lilin berikutnya naik lebih tinggi dari harga saat ini
    const futureClose = candles[i + 3].close;
    const y = futureClose > candles[i].close ? 1 : 0;
    samples.push({ x, y });
  }

  // Bobot awal + pelatihan iteratif (40 epoch cepat)
  const weights = [0.18, 0.22, 0.15, 0.25, 0.2, 0.12];
  let bias = 0.0;
  const lr = 0.06;

  for (let epoch = 0; epoch < 40; epoch++) {
    for (const s of samples) {
      let z = bias;
      for (let k = 0; k < weights.length; k++) z += weights[k] * s.x[k];
      const pred = sigmoid(z);
      const err = s.y - pred;
      bias += lr * err * 0.5;
      for (let k = 0; k < weights.length; k++) {
        weights[k] += lr * err * s.x[k] - 0.001 * weights[k];
      }
    }
  }

  // Prediksi pada lilin paling baru
  const latestX = extractMlFeatureVector(candles, n - 1);
  let zNow = bias;
  for (let k = 0; k < weights.length; k++) zNow += weights[k] * (latestX ? latestX[k] : 0);

  // Kalibrasi agar jujur (tidak pernah mengklaim 100% atau 0%)
  const rawProb = sigmoid(zNow);
  const calibratedBull = Math.round(Math.max(18, Math.min(82, rawProb * 100)));
  const calibratedBear = 100 - calibratedBull;
  const edge = Math.abs(calibratedBull - 50);
  const confidence = Math.min(88, 42 + edge * 2);

  const regimeLabel =
    calibratedBull >= 62
      ? "🟢 Kecenderungan Naik (Bullish ML)"
      : calibratedBear >= 62
      ? "🔴 Kecenderungan Turun (Bearish ML)"
      : "🟡 Pasar Seimbang / Acak (Sideways)";

  return {
    bullProb: calibratedBull,
    bearProb: calibratedBear,
    confidence,
    matchedSamples: samples.length,
    regimeLabel,
  };
}

// 2. Generator Skenario Sintetis (GAN-Style Bootstrap + Drift Terkalibrasi)
function generateGenerativePricePaths(candles, mlResult, steps = 12) {
  const n = candles.length;
  if (n < 20) return null;

  // Kumpulkan distribusi return historis nyata (bootstrap non-parametrik)
  const histReturns = [];
  const lookback = Math.min(120, n - 1);
  for (let i = n - lookback; i < n; i++) {
    if (candles[i - 1].close > 0) {
      histReturns.push((candles[i].close - candles[i - 1].close) / candles[i - 1].close);
    }
  }
  if (!histReturns.length) return null;

  const meanRet = histReturns.reduce((a, b) => a + b, 0) / histReturns.length;
  const stdRet =
    Math.sqrt(histReturns.reduce((a, b) => a + Math.pow(b - meanRet, 2), 0) / histReturns.length) || 0.002;

  // Bias halus dari prediksi ML
  const mlDrift = ((mlResult.bullProb - 50) / 50) * stdRet * 0.28;

  const numSimulations = 120;
  const paths = Array.from({ length: steps }, () => []);
  const lastCandle = candles[n - 1];
  const prevCandle = candles[n - 2];
  const stepSec = Math.max(1, lastCandle.time - prevCandle.time);

  // Gunakan PRNG deterministik ringan berbasis harga terakhir agar garis tidak berkedip liar setiap milidetik
  let seed = Math.floor((lastCandle.close * 10000) % 2147483647) || 123456;
  const nextRand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let sim = 0; sim < numSimulations; sim++) {
    let curPrice = lastCandle.close;
    for (let s = 0; s < steps; s++) {
      const pickIdx = Math.floor(nextRand() * histReturns.length);
      const sampledShock = histReturns[pickIdx];
      curPrice = curPrice * (1 + sampledShock * 0.85 + mlDrift);
      paths[s].push(curPrice);
    }
  }

  const upperPath = [{ time: lastCandle.time, value: lastCandle.close }];
  const medianPath = [{ time: lastCandle.time, value: lastCandle.close }];
  const lowerPath = [{ time: lastCandle.time, value: lastCandle.close }];

  for (let s = 0; s < steps; s++) {
    const sorted = paths[s].sort((a, b) => a - b);
    const tFuture = lastCandle.time + (s + 1) * stepSec;
    lowerPath.push({ time: tFuture, value: sorted[Math.floor(numSimulations * 0.15)] });
    medianPath.push({ time: tFuture, value: sorted[Math.floor(numSimulations * 0.5)] });
    upperPath.push({ time: tFuture, value: sorted[Math.floor(numSimulations * 0.85)] });
  }

  return {
    upperPath,
    medianPath,
    lowerPath,
    targetOptimistic: upperPath[upperPath.length - 1].value,
    targetMedian: medianPath[medianPath.length - 1].value,
    targetWorst: lowerPath[lowerPath.length - 1].value,
  };
}

// 3. Gambar 3 Jalur Proyeksi Generatif di atas LightweightCharts
function ensureMlSeriesOnChart() {
  if (!chart) return false;
  if (!mlUpperSeries) {
    mlUpperSeries = chart.addLineSeries({
      color: "rgba(16, 185, 129, 0.78)",
      lineWidth: 1.5,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "Skenario Naik",
    });
  }
  if (!mlMedianSeries) {
    mlMedianSeries = chart.addLineSeries({
      color: "#38bdf8",
      lineWidth: 2,
      lineStyle: LightweightCharts.LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "Proyeksi ML",
    });
  }
  if (!mlLowerSeries) {
    mlLowerSeries = chart.addLineSeries({
      color: "rgba(244, 63, 94, 0.78)",
      lineWidth: 1.5,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "Batas Risiko",
    });
  }
  return true;
}

window.toggleMlProjectionOverlay = function (btnEl) {
  window.mlState.showProjection = !window.mlState.showProjection;
  if (btnEl) btnEl.classList.toggle("active", window.mlState.showProjection);
  runMlPredictionAndRender();
};

window.runMlPredictionAndRender = function () {
  const candles = state.lastCandles || [];
  if (candles.length < 25) return;

  const mlResult = trainAndPredictMlProbability(candles);
  const simPaths = generateGenerativePricePaths(candles, mlResult, 12);
  window.mlState.lastPrediction = { ...mlResult, simPaths };

  if (ensureMlSeriesOnChart()) {
    if (window.mlState.showProjection && simPaths) {
      mlUpperSeries.setData(simPaths.upperPath);
      mlMedianSeries.setData(simPaths.medianPath);
      mlLowerSeries.setData(simPaths.lowerPath);
    } else {
      mlUpperSeries.setData([]);
      mlMedianSeries.setData([]);
      mlLowerSeries.setData([]);
    }
  }

  // Perbarui Kartu ML di Tab Chart
  const regimeEl = document.getElementById("mlRegimeBadge");
  const bullBarEl = document.getElementById("mlBullProbBar");
  const bullTxtEl = document.getElementById("mlBullProbText");
  const bearTxtEl = document.getElementById("mlBearProbText");
  const explainEl = document.getElementById("mlHonestExplanationText");
  const optEl = document.getElementById("mlScenarioOptPrice");
  const medEl = document.getElementById("mlScenarioMedPrice");
  const lowEl = document.getElementById("mlScenarioLowPrice");

  if (regimeEl) regimeEl.textContent = mlResult.regimeLabel;
  if (bullBarEl) bullBarEl.style.width = `${mlResult.bullProb}%`;
  if (bullTxtEl) bullTxtEl.textContent = `Peluang Naik: ${mlResult.bullProb}%`;
  if (bearTxtEl) bearTxtEl.textContent = `Peluang Turun: ${mlResult.bearProb}%`;

  if (simPaths) {
    if (optEl) optEl.textContent = formatAssetPrice(simPaths.targetOptimistic, state.currency);
    if (medEl) medEl.textContent = formatAssetPrice(simPaths.targetMedian, state.currency);
    if (lowEl) lowEl.textContent = formatAssetPrice(simPaths.targetWorst, state.currency);
  }

  if (explainEl) {
    const user = escapeHtml(state.userName || "Trader");
    const arahDominan =
      mlResult.bullProb >= 60
        ? `kecenderungan <strong>NAIK (${mlResult.bullProb}%)</strong>`
        : mlResult.bearProb >= 60
        ? `kecenderungan <strong>TURUN (${mlResult.bearProb}%)</strong>`
        : `kondisi <strong>SEIMBANG (${mlResult.bullProb}% naik vs ${mlResult.bearProb}% turun)</strong>`;

    explainEl.innerHTML = `
      Halo <strong>${user}</strong>, model ML telah melatih pola dari <strong>${mlResult.matchedSamples} lilin historis</strong> dan menjalankan <strong>120 simulasi skenario generatif</strong>. Hasilnya menunjukkan ${arahDominan}.<br/>
      <span style="font-size:10.5px;color:#94a3b8;">Kejujuran ML: Proyeksi garis putus-putus di grafik adalah simulasi statistik peluang, bukan kepastian mutlak jika ada berita besar mendadak.</span>
    `;
  }
};