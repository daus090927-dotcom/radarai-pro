// =========================================================================
// ML-PREDICTOR.JS — Regresi Logistik Ringan & Simulasi Bootstrap Historis
// Dengan validasi out-of-sample jujur, seed stabil & throttle ringan di HP
// =========================================================================

window.mlState = {
  showProjection: true,
  lastPrediction: null,
};

let mlUpperSeries = null;
let mlMedianSeries = null;
let mlLowerSeries = null;
let mlLastCacheKey = "";
let mlLastRunMs = 0;

function detectMlHasVolume(candles) {
  return candles.slice(-20).filter((c) => Number(c.volume) > 0).length >= 3;
}

function getTimeframeStepSec(candles) {
  const tf = typeof state !== "undefined" ? String(state.timeframe || "").toLowerCase() : "";
  const map = { "1s": 1, "1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "4h": 14400, "1d": 86400 };
  if (map[tf]) return map[tf];
  if (candles.length >= 4) {
    const deltas = [];
    for (let i = Math.max(1, candles.length - 10); i < candles.length; i++) {
      const d = candles[i].time - candles[i - 1].time;
      if (d > 0) deltas.push(d);
    }
    if (deltas.length) {
      deltas.sort((a, b) => a - b);
      return deltas[Math.floor(deltas.length / 2)];
    }
  }
  return 60;
}

function hashStringSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 2147483645) + 1;
}

function extractMlFeatureVector(candles, idx, hasRealVolume) {
  if (idx < 21 || idx >= candles.length) return null;
  const c = candles[idx];
  const prev = candles[idx - 1];
  const prev5 = candles[idx - 5];
  const prev14 = candles[idx - 14];

  const ret1 = prev.close > 0 ? (c.close - prev.close) / prev.close : 0;
  const ret5 = prev5.close > 0 ? (c.close - prev5.close) / prev5.close : 0;
  const ret14 = prev14.close > 0 ? (c.close - prev14.close) / prev14.close : 0;

  const range = Math.max(c.high - c.low, c.close * 0.0002);
  const bodyRatio = (c.close - c.open) / range;
  const upperWickRatio = (c.high - Math.max(c.open, c.close)) / range;
  const lowerWickRatio = (Math.min(c.open, c.close) - c.low) / range;

  let sumSq = 0;
  let volSum = 0;
  let volCnt = 0;
  for (let j = idx - 9; j <= idx; j++) {
    const r = candles[j - 1].close > 0 ? (candles[j].close - candles[j - 1].close) / candles[j - 1].close : 0;
    sumSq += r * r;
    const v = Number(candles[j].volume) || 0;
    if (v > 0) {
      volSum += v;
      volCnt += 1;
    }
  }
  const localVol = Math.sqrt(sumSq / 10) || 0.0005;
  const avgVol = hasRealVolume && volCnt > 0 ? volSum / volCnt : 0;
  const relVol = hasRealVolume && avgVol > 0 ? Math.min(3, (Number(c.volume) || 0) / avgVol) - 1 : 0;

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

function fitLogistic(trainSamples) {
  const weights = [0.05, 0.08, 0.05, 0.06, 0.05, 0.03];
  let bias = 0.0;
  const lr = 0.05;
  const reg = 0.005;

  for (let epoch = 0; epoch < 35; epoch++) {
    for (const s of trainSamples) {
      let z = bias;
      for (let k = 0; k < weights.length; k++) z += weights[k] * s.x[k];
      const err = s.y - sigmoid(z);
      bias += lr * err * 0.4;
      for (let k = 0; k < weights.length; k++) {
        weights[k] += lr * (err * s.x[k] - reg * weights[k]);
      }
    }
  }
  return { weights, bias };
}

function predictWithModel(model, x) {
  let z = model.bias;
  for (let k = 0; k < model.weights.length; k++) z += model.weights[k] * (x ? x[k] : 0);
  return sigmoid(z);
}

// 1. Latih Regresi Logistik dengan pembagian kronologis (75% latih, 25% uji terpisah)
function trainAndPredictMlProbability(allCandles) {
  const hasRealVolume = detectMlHasVolume(allCandles);
  // Gunakan lilin tertutup untuk pelatihan agar lilin berjalan tidak mencemari fitur
  const closedCandles = allCandles.length >= 48 ? allCandles.slice(0, -1) : allCandles;
  const n = closedCandles.length;

  if (n < 45) {
    return {
      bullProb: 50,
      bearProb: 50,
      valAccuracyPct: null,
      valSamples: 0,
      matchedSamples: 0,
      hasRealVolume,
      regimeLabel: "Data historis belum cukup",
    };
  }

  const samples = [];
  const startIdx = Math.max(22, n - 320);
  for (let i = startIdx; i < n - 3; i++) {
    const x = extractMlFeatureVector(closedCandles, i, hasRealVolume);
    if (!x) continue;
    const y = closedCandles[i + 3].close > closedCandles[i].close ? 1 : 0;
    samples.push({ x, y });
  }

  if (samples.length < 25) {
    return {
      bullProb: 50,
      bearProb: 50,
      valAccuracyPct: null,
      valSamples: 0,
      matchedSamples: samples.length,
      hasRealVolume,
      regimeLabel: "Sampel historis kurang",
    };
  }

  // Evaluasi jujur out-of-sample (berikan jeda 3 lilin agar target tidak bocor ke latih)
  const splitIdx = Math.floor(samples.length * 0.72);
  const trainSet = samples.slice(0, Math.max(10, splitIdx - 3));
  const valSet = samples.slice(splitIdx);
  let valAccuracyPct = null;

  if (valSet.length >= 12) {
    const evalModel = fitLogistic(trainSet);
    let correct = 0;
    for (const s of valSet) {
      const pred = predictWithModel(evalModel, s.x) >= 0.5 ? 1 : 0;
      if (pred === s.y) correct += 1;
    }
    valAccuracyPct = Math.round((correct / valSet.length) * 100);
  }

  const finalModel = fitLogistic(samples);
  const latestX = extractMlFeatureVector(closedCandles, n - 1, hasRealVolume);
  const rawProb = predictWithModel(finalModel, latestX);

  const calibratedBull = Math.round(Math.max(20, Math.min(80, rawProb * 100)));
  const calibratedBear = 100 - calibratedBull;

  const regimeLabel =
    calibratedBull >= 60
      ? "🟢 Cenderung Naik (Statistik)"
      : calibratedBear >= 60
      ? "🔴 Cenderung Turun (Statistik)"
      : "🟡 Netral / Seimbang";

  return {
    bullProb: calibratedBull,
    bearProb: calibratedBear,
    valAccuracyPct,
    valSamples: valSet.length,
    matchedSamples: samples.length,
    hasRealVolume,
    regimeLabel,
  };
}

// 2. Simulasi Bootstrap Historis (120 jalur, seed stabil per lilin tertutup)
function generateBootstrapPricePaths(allCandles, mlResult, steps = 12) {
  const n = allCandles.length;
  if (n < 20) return null;

  const histReturns = [];
  const lookback = Math.min(120, n - 1);
  for (let i = n - lookback; i < n; i++) {
    if (allCandles[i - 1].close > 0) {
      histReturns.push((allCandles[i].close - allCandles[i - 1].close) / allCandles[i - 1].close);
    }
  }
  if (!histReturns.length) return null;

  const meanRet = histReturns.reduce((a, b) => a + b, 0) / histReturns.length;
  const stdRet =
    Math.sqrt(histReturns.reduce((a, b) => a + Math.pow(b - meanRet, 2), 0) / histReturns.length) || 0.001;

  // Bias halus terukur dari peluang model (diredam agar tidak berlebihan)
  const mlDrift = ((mlResult.bullProb - 50) / 50) * stdRet * 0.22;

  const numSimulations = 120;
  const paths = Array.from({ length: steps }, () => []);
  const lastCandle = allCandles[n - 1];
  const refClosed = allCandles[Math.max(0, n - 2)];
  const stepSec = getTimeframeStepSec(allCandles);

  const symKey = typeof state !== "undefined" ? `${state.symbol}_${state.timeframe}` : "DEFAULT";
  let seed = hashStringSeed(`${symKey}_${refClosed.time}`);
  const nextRand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  for (let sim = 0; sim < numSimulations; sim++) {
    let curPrice = lastCandle.close;
    for (let s = 0; s < steps; s++) {
      const pickIdx = Math.floor(nextRand() * histReturns.length);
      curPrice = curPrice * (1 + histReturns[pickIdx] * 0.85 + mlDrift);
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

function ensureMlSeriesOnChart() {
  if (typeof chart === "undefined" || !chart || typeof LightweightCharts === "undefined") return false;
  if (!mlUpperSeries) {
    mlUpperSeries = chart.addLineSeries({
      color: "rgba(16, 185, 129, 0.75)",
      lineWidth: 1.5,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "P85 Atas",
    });
  }
  if (!mlMedianSeries) {
    mlMedianSeries = chart.addLineSeries({
      color: "#38bdf8",
      lineWidth: 2,
      lineStyle: LightweightCharts.LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "Median",
    });
  }
  if (!mlLowerSeries) {
    mlLowerSeries = chart.addLineSeries({
      color: "rgba(244, 63, 94, 0.75)",
      lineWidth: 1.5,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: true,
      title: "P15 Bawah",
    });
  }
  return true;
}

window.toggleMlProjectionOverlay = function (btnEl) {
  window.mlState.showProjection = !window.mlState.showProjection;
  if (btnEl) btnEl.classList.toggle("active", window.mlState.showProjection);
  mlLastCacheKey = "";
  window.runMlPredictionAndRender();
};

window.runMlPredictionAndRender = function () {
  const candles = typeof state !== "undefined" && Array.isArray(state.lastCandles) ? state.lastCandles : [];
  if (candles.length < 25) return;

  const sym = typeof state !== "undefined" ? state.symbol : "";
  const tf = typeof state !== "undefined" ? state.timeframe : "";
  const lastClosedTime = candles[candles.length - 2]?.time || candles[candles.length - 1].time;
  const cacheKey = `${sym}_${tf}_${lastClosedTime}_${window.mlState.showProjection}`;
  const nowMs = Date.now();

  // Throttle agar HP tidak berat saat tick masuk cepat
  if (cacheKey === mlLastCacheKey && window.mlState.lastPrediction) return;
  if (tf === "1s" && nowMs - mlLastRunMs < 5000 && window.mlState.lastPrediction) return;

  mlLastCacheKey = cacheKey;
  mlLastRunMs = nowMs;

  const mlResult = trainAndPredictMlProbability(candles);
  const simPaths = generateBootstrapPricePaths(candles, mlResult, 12);
  window.mlState.lastPrediction = { ...mlResult, simPaths };

  try {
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
  } catch {}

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

  const fmt = (val) =>
    typeof fmtPrice === "function"
      ? fmtPrice(val, state.isStock, state.currency, state.symbol)
      : typeof formatAssetPrice === "function"
      ? formatAssetPrice(val, state.currency)
      : String(val);

  if (simPaths) {
    if (optEl) optEl.textContent = fmt(simPaths.targetOptimistic);
    if (medEl) medEl.textContent = fmt(simPaths.targetMedian);
    if (lowEl) lowEl.textContent = fmt(simPaths.targetWorst);
  }

  if (explainEl) {
    const safeUser =
      typeof escapeHtml === "function" ? escapeHtml(state.userName || "Trader") : String(state.userName || "Trader").replace(/[&<>"']/g, "");
    const arahDominan =
      mlResult.bullProb >= 60
        ? `kecenderungan <strong>NAIK (${mlResult.bullProb}%)</strong>`
        : mlResult.bearProb >= 60
        ? `kecenderungan <strong>TURUN (${mlResult.bearProb}%)</strong>`
        : `kondisi <strong>SEIMBANG (${mlResult.bullProb}% naik vs ${mlResult.bearProb}% turun)</strong>`;
    const accText =
      mlResult.valAccuracyPct !== null
        ? `Akurasi uji historis terpisah (out-of-sample): <strong>${mlResult.valAccuracyPct}%</strong> dari ${mlResult.valSamples} lilin uji.`
        : `Belum cukup lilin tertutup untuk menghitung akurasi uji terpisah.`;
    const volText = mlResult.hasRealVolume ? "" : " (Fitur volume dinonaktifkan karena data tidak menyertakan volume.)";

    explainEl.innerHTML = `
      Halo <strong>${safeUser}</strong>, model <strong>regresi logistik ringan</strong> (6 fitur) dilatih dari <strong>${mlResult.matchedSamples} lilin tertutup</strong> dan dipadukan dengan <strong>120 simulasi bootstrap historis</strong>. Hasilnya ${arahDominan}.${volText}<br/>
      <span style="font-size:10.5px;color:#cbd5e1;display:block;margin-top:3px;">${accText}</span>
      <span style="font-size:10.5px;color:#94a3b8;display:block;margin-top:2px;">Batas jujur: proyeksi putus-putus adalah rentang statistik masa lalu (persentil 15% / 50% / 85%), bukan jaminan arah harga atau AI deep learning.</span>
    `;
  }
};