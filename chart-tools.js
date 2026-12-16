// =========================================================================
// CHART-TOOLS.JS — Bilah Alat Gambar Kiri (Drag & Tap) + fx Indikator
// =========================================================================

(function injectChartToolsStyles() {
  if (document.getElementById("radarChartToolsStyle")) return;
  const style = document.createElement("style");
  style.id = "radarChartToolsStyle";
  style.textContent = `
    .chart-workspace-grid {
      display: flex;
      align-items: stretch;
      gap: 6px;
      width: 100%;
      position: relative;
    }
    .left-draw-toolbar {
      width: 40px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 6px 3px;
      border-radius: 12px;
      background: #0a0b10;
      border: 1px solid rgba(234, 179, 8, 0.22);
      max-height: 410px;
      overflow-y: auto;
      scrollbar-width: none;
      z-index: 20;
    }
    .left-draw-toolbar::-webkit-scrollbar { display: none; }
    body.chart-is-fullscreen .left-draw-toolbar {
      max-height: calc(100vh - 125px);
    }
    .draw-tool-btn {
      width: 32px;
      height: 32px;
      flex-shrink: 0;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.15s ease;
      padding: 0;
    }
    .draw-tool-btn:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #ffffff;
    }
    .draw-tool-btn.active {
      background: rgba(56, 189, 248, 0.18);
      border-color: rgba(56, 189, 248, 0.65);
      color: #38bdf8;
    }
    .draw-tool-btn.magnet-on {
      background: rgba(250, 204, 21, 0.18);
      border-color: rgba(250, 204, 21, 0.65);
      color: #facc15;
    }
    .draw-tool-btn.lock-on {
      background: rgba(244, 63, 94, 0.18);
      border-color: rgba(244, 63, 94, 0.65);
      color: #fb7185;
    }
    .draw-tool-divider {
      width: 22px;
      height: 1px;
      background: rgba(148, 163, 184, 0.2);
      margin: 2px 0;
      flex-shrink: 0;
    }
    .chart-canvas-stage {
      flex: 1;
      min-width: 0;
      position: relative;
      border-radius: 10px;
      overflow: hidden;
    }
    #chartDrawingSvgOverlay {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 15;
      pointer-events: none;
    }
    #chartDrawingSvgOverlay.drawing-active {
      pointer-events: auto;
      cursor: crosshair;
      touch-action: none;
    }
    .draw-anchor-handle {
      pointer-events: all;
      cursor: grab;
      touch-action: none;
    }
    .draw-anchor-handle:active {
      cursor: grabbing;
    }
    .draw-anchor-banner {
      position: absolute;
      left: 10px;
      right: 54px;
      bottom: 30px;
      z-index: 25;
      background: #2563eb;
      color: #ffffff;
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 11.5px;
      font-weight: 600;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.55);
    }
    .fx-ind-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 12px;
      background: #0a0b10;
      border: 1px solid rgba(234, 179, 8, 0.2);
      cursor: pointer;
    }
    .fx-ind-row.active {
      border-color: rgba(56, 189, 248, 0.65);
      background: rgba(56, 189, 248, 0.1);
    }
  `;
  document.head.appendChild(style);
})();

const DRAWINGS_STORAGE_KEY = "radarai_chart_drawings_v1";

window.chartToolsState = {
  activeTool: "cursor",
  magnet: false,
  locked: false,
  hidden: false,
  showBollinger: false,
  pendingPoints: [],
  hoverPoint: null,
  isPointerDown: false,
  downClientX: 0,
  downClientY: 0,
  draggingHandle: null,
  activeBrushPoints: null,
  drawings: [],
  undoStack: [],
  redoStack: [],
};

let bbUpperSeries = null;
let bbMidSeries = null;
let bbLowerSeries = null;

function getDrawingStorageKeyForSymbol() {
  const sym = typeof state !== "undefined" && state.symbol ? state.symbol : "BTCUSDT";
  return `${DRAWINGS_STORAGE_KEY}_${sym}`;
}

function loadDrawingsForCurrentSymbol() {
  try {
    const raw = localStorage.getItem(getDrawingStorageKeyForSymbol());
    const parsed = JSON.parse(raw || "[]");
    window.chartToolsState.drawings = Array.isArray(parsed) ? parsed : [];
  } catch {
    window.chartToolsState.drawings = [];
  }
  window.chartToolsState.undoStack = [];
  window.chartToolsState.redoStack = [];
  renderAllChartDrawingsSvg();
}

function saveDrawingsForCurrentSymbol() {
  try {
    localStorage.setItem(getDrawingStorageKeyForSymbol(), JSON.stringify(window.chartToolsState.drawings));
  } catch {}
}

function pushUndoSnapshot() {
  window.chartToolsState.undoStack.push(JSON.stringify(window.chartToolsState.drawings));
  if (window.chartToolsState.undoStack.length > 30) window.chartToolsState.undoStack.shift();
  window.chartToolsState.redoStack = [];
}

window.undoChartDrawing = function () {
  if (!window.chartToolsState.undoStack.length) return;
  window.chartToolsState.redoStack.push(JSON.stringify(window.chartToolsState.drawings));
  const prevJson = window.chartToolsState.undoStack.pop();
  window.chartToolsState.drawings = JSON.parse(prevJson || "[]");
  saveDrawingsForCurrentSymbol();
  renderAllChartDrawingsSvg();
};

window.redoChartDrawing = function () {
  if (!window.chartToolsState.redoStack.length) return;
  window.chartToolsState.undoStack.push(JSON.stringify(window.chartToolsState.drawings));
  const nextJson = window.chartToolsState.redoStack.pop();
  window.chartToolsState.drawings = JSON.parse(nextJson || "[]");
  saveDrawingsForCurrentSymbol();
  renderAllChartDrawingsSvg();
};

// =========================================================================
// 1. KONTROL PILIH ALAT GAMBAR KIRI
// =========================================================================
function setChartPanScrollEnabled(enabled) {
  if (typeof chart === "undefined" || !chart) return;
  chart.applyOptions({
    handleScroll: {
      mouseWheel: true,
      pressedMouseMove: enabled,
      horzTouchDrag: enabled,
      vertTouchDrag: false,
    },
  });
}

window.setActiveDrawTool = function (toolId) {
  if (window.chartToolsState.locked && toolId !== "cursor") {
    if (typeof showRadarToast === "function") {
      showRadarToast("🔒 Gambar Terkunci", "Ketuk ikon gembok di bilah kiri untuk membuka kunci sebelum menggambar.");
    }
    return;
  }

  window.chartToolsState.activeTool = toolId;
  window.chartToolsState.pendingPoints = [];
  window.chartToolsState.hoverPoint = null;
  window.chartToolsState.isPointerDown = false;
  window.chartToolsState.draggingHandle = null;
  window.chartToolsState.activeBrushPoints = null;

  document.querySelectorAll(".draw-tool-btn[data-draw-tool]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.drawTool === toolId);
  });

  const svgOverlay = document.getElementById("chartDrawingSvgOverlay");
  const hintBanner = document.getElementById("drawAnchorHintBanner");
  const hintText = document.getElementById("drawAnchorHintText");

  const isDrawing = toolId !== "cursor";
  if (svgOverlay) svgOverlay.classList.toggle("drawing-active", isDrawing);
  setChartPanScrollEnabled(!isDrawing);

  const hints = {
    trendline: "Sentuh & tarik langsung garis tren di grafik (atau ketuk 2 titik)",
    hline: "Ketuk level harga di grafik untuk meletakkan Garis Horizontal",
    fib: "Sentuh & tarik dari titik bawah ke atas (atau sebaliknya) untuk Fibonacci",
    brush: "Sentuh & geser jari/mouse untuk mencoret bebas di grafik",
    text: "Ketuk posisi di grafik untuk menempelkan Teks Catatan",
    longshort: "Ketuk titik Harga Masuk (Entry) untuk membuat Zona Untung/Rugi",
    measure: "Sentuh & tarik dari titik awal ke tujuan untuk mengukur % dan jumlah lilin",
  };

  if (hintBanner && hintText) {
    if (isDrawing && hints[toolId]) {
      hintText.textContent = hints[toolId];
      hintBanner.style.display = "flex";
    } else {
      hintBanner.style.display = "none";
    }
  }
  renderAllChartDrawingsSvg();
};

window.zoomInChartCanvas = function () {
  if (typeof chart === "undefined" || !chart || !state?.lastCandles?.length) return;
  const range = chart.timeScale().getVisibleLogicalRange();
  if (!range) return;
  const span = range.to - range.from;
  if (span <= 8) return;
  const shrink = span * 0.16;
  const nextRange = { from: range.from + shrink, to: range.to - shrink * 0.4 };
  chart.timeScale().setVisibleLogicalRange(nextRange);
  if (typeof syncRsiVisibleRangeToMainChart === "function") syncRsiVisibleRangeToMainChart(nextRange);
};

window.toggleMagnetSnap = function (btnEl) {
  window.chartToolsState.magnet = !window.chartToolsState.magnet;
  if (btnEl) btnEl.classList.toggle("magnet-on", window.chartToolsState.magnet);
  if (typeof showRadarToast === "function") {
    showRadarToast(
      window.chartToolsState.magnet ? "🧲 Magnet Aktif" : "🧲 Magnet Nonaktif",
      window.chartToolsState.magnet
        ? "Titik garis otomatis menempel ke ujung tertinggi/terendah lilin terdekat."
        : "Penempatan titik garis bebas sesuai sentuhan."
    );
  }
};

window.toggleLockDrawings = function (btnEl) {
  window.chartToolsState.locked = !window.chartToolsState.locked;
  if (btnEl) btnEl.classList.toggle("lock-on", window.chartToolsState.locked);
  if (window.chartToolsState.locked) window.setActiveDrawTool("cursor");
  renderAllChartDrawingsSvg();
};

window.toggleHideDrawings = function (btnEl) {
  window.chartToolsState.hidden = !window.chartToolsState.hidden;
  if (btnEl) btnEl.classList.toggle("active", window.chartToolsState.hidden);
  renderAllChartDrawingsSvg();
};

window.clearAllChartDrawings = function () {
  if (!window.chartToolsState.drawings.length) return;
  pushUndoSnapshot();
  window.chartToolsState.drawings = [];
  window.chartToolsState.pendingPoints = [];
  window.chartToolsState.hoverPoint = null;
  saveDrawingsForCurrentSymbol();
  renderAllChartDrawingsSvg();
};

// =========================================================================
// 2. KONVERSI KOORDINAT LAYAR <-> HARGA & INDEKS LILIN
// =========================================================================
function pixelToChartPoint(clientX, clientY) {
  const svg = document.getElementById("chartDrawingSvgOverlay");
  if (!svg || typeof chart === "undefined" || !chart || typeof candleSeries === "undefined" || !candleSeries) return null;

  const rect = svg.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

  const logical = chart.timeScale().coordinateToLogical(x);
  let price = candleSeries.coordinateToPrice(y);
  if (logical === null || price === null || !Number.isFinite(price)) return null;

  const candles = state?.lastCandles || [];
  const lastIdx = candles.length - 1;
  const roundedIdx = Math.round(logical);
  let refTime = Math.floor(Date.now() / 1000);
  let rightOffsetBars = 0;

  if (candles.length > 0) {
    if (roundedIdx <= lastIdx) {
      const clamped = Math.max(0, roundedIdx);
      refTime = candles[clamped].time;
    } else {
      refTime = candles[lastIdx].time;
      rightOffsetBars = roundedIdx - lastIdx;
    }
  }

  const snapIdx = Math.max(0, Math.min(lastIdx, roundedIdx));
  if (window.chartToolsState.magnet && candles[snapIdx]) {
    const c = candles[snapIdx];
    const candidates = [c.high, c.low, c.open, c.close];
    let best = price;
    let minDist = Infinity;
    for (const p of candidates) {
      const py = candleSeries.priceToCoordinate(p);
      if (py !== null) {
        const d = Math.abs(py - y);
        if (d < minDist) {
          minDist = d;
          best = p;
        }
      }
    }
    price = best;
  }

  return { logical, time: refTime, rightOffsetBars, price };
}

function chartPointToPixel(pt) {
  if (!pt || typeof chart === "undefined" || !chart || typeof candleSeries === "undefined" || !candleSeries) return null;
  let x = null;
  const candles = state?.lastCandles || [];
  if (pt.time && candles.length) {
    const idx = candles.findIndex((c) => c.time === pt.time);
    if (idx >= 0) {
      x = chart.timeScale().logicalToCoordinate(idx + (pt.rightOffsetBars || 0));
    }
  }
  if (x === null && Number.isFinite(pt.logical)) {
    x = chart.timeScale().logicalToCoordinate(pt.logical);
  }
  const y = candleSeries.priceToCoordinate(pt.price);
  if (x === null || y === null) return null;
  return { x, y };
}

// =========================================================================
// 3. EVENT POINTER: TARIK LANGSUNG (DRAG), KETUK 2X & GESER JANGKAR
// =========================================================================
function attachSvgDrawingPointerEvents() {
  const svg = document.getElementById("chartDrawingSvgOverlay");
  if (!svg || svg.dataset.bound === "1") return;
  svg.dataset.bound = "1";

  svg.addEventListener("pointerdown", (e) => {
    const handleEl = e.target.closest ? e.target.closest(".draw-anchor-handle") : null;
    if (handleEl && !window.chartToolsState.locked) {
      const dIdx = Number(handleEl.dataset.drawIdx);
      const pKey = handleEl.dataset.pointKey;
      if (Number.isFinite(dIdx) && window.chartToolsState.drawings[dIdx] && pKey) {
        e.preventDefault();
        e.stopPropagation();
        try { svg.setPointerCapture(e.pointerId); } catch {}
        pushUndoSnapshot();
        window.chartToolsState.draggingHandle = { drawIdx: dIdx, pointKey: pKey };
        setChartPanScrollEnabled(false);
        return;
      }
    }

    const tool = window.chartToolsState.activeTool;
    if (tool === "cursor" || window.chartToolsState.locked) return;

    e.preventDefault();
    e.stopPropagation();
    try { svg.setPointerCapture(e.pointerId); } catch {}

    const pt = pixelToChartPoint(e.clientX, e.clientY);
    if (!pt) return;

    window.chartToolsState.isPointerDown = true;
    window.chartToolsState.downClientX = e.clientX;
    window.chartToolsState.downClientY = e.clientY;
    window.chartToolsState.hoverPoint = pt;

    if (tool === "brush") {
      window.chartToolsState.activeBrushPoints = [pt];
      renderAllChartDrawingsSvg();
      return;
    }

    if (tool === "hline") {
      pushUndoSnapshot();
      window.chartToolsState.drawings.push({ type: "hline", p1: pt, color: "#38bdf8" });
      saveDrawingsForCurrentSymbol();
      window.setActiveDrawTool("cursor");
      return;
    }

    if (tool === "text") {
      const label = prompt("Ketik teks catatan untuk ditempel di grafik:", "Area Pantau");
      if (label && label.trim()) {
        pushUndoSnapshot();
        window.chartToolsState.drawings.push({ type: "text", p1: pt, text: label.trim().slice(0, 40), color: "#facc15" });
        saveDrawingsForCurrentSymbol();
      }
      window.setActiveDrawTool("cursor");
      return;
    }

    if (tool === "longshort") {
      const entry = pt.price;
      const riskStep = entry * 0.0035;
      pushUndoSnapshot();
      window.chartToolsState.drawings.push({
        type: "longshort",
        p1: pt,
        p2: { logical: pt.logical + 14, time: pt.time, rightOffsetBars: (pt.rightOffsetBars || 0) + 14, price: entry + riskStep * 2 },
        slPrice: entry - riskStep,
      });
      saveDrawingsForCurrentSymbol();
      window.setActiveDrawTool("cursor");
      return;
    }

    const pending = window.chartToolsState.pendingPoints;
    if (pending.length === 0) {
      pending.push(pt);
      const hintText = document.getElementById("drawAnchorHintText");
      if (hintText) {
        hintText.textContent = "Tarik ke titik tujuan lalu lepas (atau ketuk titik kedua)";
      }
      renderAllChartDrawingsSvg();
    } else if (pending.length === 1) {
      pushUndoSnapshot();
      window.chartToolsState.drawings.push({
        type: tool,
        p1: pending[0],
        p2: pt,
        color: tool === "trendline" ? "#3b82f6" : "#facc15",
      });
      saveDrawingsForCurrentSymbol();
      window.setActiveDrawTool("cursor");
    }
  });

  svg.addEventListener("pointermove", (e) => {
    const drag = window.chartToolsState.draggingHandle;
    if (drag) {
      e.preventDefault();
      e.stopPropagation();
      const pt = pixelToChartPoint(e.clientX, e.clientY);
      const item = window.chartToolsState.drawings[drag.drawIdx];
      if (pt && item) {
        item[drag.pointKey] = pt;
        renderAllChartDrawingsSvg();
      }
      return;
    }

    const tool = window.chartToolsState.activeTool;
    if (tool === "cursor" || window.chartToolsState.locked) return;

    const pt = pixelToChartPoint(e.clientX, e.clientY);
    if (!pt) return;
    window.chartToolsState.hoverPoint = pt;

    if (tool === "brush" && window.chartToolsState.isPointerDown && window.chartToolsState.activeBrushPoints) {
      window.chartToolsState.activeBrushPoints.push(pt);
    }

    if (window.chartToolsState.pendingPoints.length === 1 || window.chartToolsState.isPointerDown) {
      renderAllChartDrawingsSvg();
    }
  });

  const handlePointerRelease = (e) => {
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (window.chartToolsState.draggingHandle) {
      window.chartToolsState.draggingHandle = null;
      saveDrawingsForCurrentSymbol();
      if (window.chartToolsState.activeTool === "cursor") {
        setChartPanScrollEnabled(true);
      }
      renderAllChartDrawingsSvg();
      return;
    }

    const tool = window.chartToolsState.activeTool;
    if (!window.chartToolsState.isPointerDown) return;
    window.chartToolsState.isPointerDown = false;

    if (tool === "brush" && window.chartToolsState.activeBrushPoints?.length > 1) {
      pushUndoSnapshot();
      window.chartToolsState.drawings.push({
        type: "brush",
        points: window.chartToolsState.activeBrushPoints,
        color: "#facc15",
      });
      saveDrawingsForCurrentSymbol();
      window.chartToolsState.activeBrushPoints = null;
      window.setActiveDrawTool("cursor");
      return;
    }

    const pending = window.chartToolsState.pendingPoints;
    if ((tool === "trendline" || tool === "fib" || tool === "measure") && pending.length === 1) {
      const dist = Math.hypot(
        (e.clientX || window.chartToolsState.downClientX) - window.chartToolsState.downClientX,
        (e.clientY || window.chartToolsState.downClientY) - window.chartToolsState.downClientY
      );
      const endPt = pixelToChartPoint(e.clientX, e.clientY) || window.chartToolsState.hoverPoint;
      if (dist >= 10 && endPt) {
        pushUndoSnapshot();
        window.chartToolsState.drawings.push({
          type: tool,
          p1: pending[0],
          p2: endPt,
          color: tool === "trendline" ? "#3b82f6" : "#facc15",
        });
        saveDrawingsForCurrentSymbol();
        window.setActiveDrawTool("cursor");
      }
    }
  };

  svg.addEventListener("pointerup", handlePointerRelease);
  svg.addEventListener("pointercancel", handlePointerRelease);
}

// =========================================================================
// 4. RENDER ULANG SEMUA CORETAN SVG (MENGGUNAKAN LOOP FOR STANDAR)
// =========================================================================
function renderAllChartDrawingsSvg() {
  const svg = document.getElementById("chartDrawingSvgOverlay");
  if (!svg) return;

  if (window.chartToolsState.hidden) {
    svg.innerHTML = "";
    return;
  }

  const width = svg.clientWidth || 320;
  const cur = typeof state !== "undefined" ? state.currency : "USD";
  const canDragHandles = !window.chartToolsState.locked && window.chartToolsState.activeTool === "cursor";
  const handleClass = canDragHandles ? 'class="draw-anchor-handle"' : "";
  const drawingsList = window.chartToolsState.drawings || [];
  let html = "";

  for (let idx = 0; idx < drawingsList.length; idx++) {
    const item = drawingsList[idx];
    if (!item) continue;

    if (item.type === "trendline") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      if (!a || !b) continue;
      html += `
        <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${item.color || "#3b82f6"}" stroke-width="2.5" />
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p1" cx="${a.x}" cy="${a.y}" r="5.5" fill="#3b82f6" stroke="#ffffff" stroke-width="1.6" />
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p2" cx="${b.x}" cy="${b.y}" r="5.5" fill="#3b82f6" stroke="#ffffff" stroke-width="1.6" />
      `;
    } else if (item.type === "hline") {
      const a = chartPointToPixel(item.p1);
      if (!a) continue;
      const pLabel = typeof formatAssetPrice === "function" ? formatAssetPrice(item.p1.price, cur) : item.p1.price.toFixed(2);
      html += `
        <line x1="0" y1="${a.y}" x2="${width}" y2="${a.y}" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="5,4" />
        <rect x="8" y="${a.y - 18}" width="96" height="16" rx="4" fill="rgba(14,165,233,0.92)" />
        <text x="13" y="${a.y - 7}" fill="#ffffff" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700">${pLabel}</text>
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p1" cx="${Math.min(width - 65, Math.max(115, a.x))}" cy="${a.y}" r="5.5" fill="#38bdf8" stroke="#ffffff" stroke-width="1.6" />
      `;
    } else if (item.type === "fib") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      if (!a || !b) continue;
      const xStart = Math.min(a.x, b.x);
      const xEnd = Math.max(a.x, b.x, xStart + 120);
      const levels = [
        { r: 0, col: "#94a3b8" },
        { r: 0.382, col: "#38bdf8" },
        { r: 0.5, col: "#10b981" },
        { r: 0.618, col: "#facc15" },
        { r: 1, col: "#f43f5e" },
      ];
      for (const lv of levels) {
        const yLv = a.y + (b.y - a.y) * lv.r;
        const priceLv = item.p1.price + (item.p2.price - item.p1.price) * lv.r;
        const pTxt = typeof formatAssetPrice === "function" ? formatAssetPrice(priceLv, cur) : priceLv.toFixed(2);
        html += `
          <line x1="${xStart}" y1="${yLv}" x2="${xEnd}" y2="${yLv}" stroke="${lv.col}" stroke-width="1.3" stroke-dasharray="4,3" />
          <text x="${xStart + 4}" y="${yLv - 3}" fill="${lv.col}" font-size="9.5" font-family="JetBrains Mono, monospace" font-weight="700">${(lv.r * 100).toFixed(1)}% (${pTxt})</text>
        `;
      }
      html += `
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p1" cx="${a.x}" cy="${a.y}" r="5.5" fill="#facc15" stroke="#ffffff" stroke-width="1.6" />
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p2" cx="${b.x}" cy="${b.y}" r="5.5" fill="#facc15" stroke="#ffffff" stroke-width="1.6" />
      `;
    } else if (item.type === "brush" && Array.isArray(item.points)) {
      const pts = item.points.map(chartPointToPixel).filter(Boolean);
      if (pts.length > 1) {
        const dStr = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
        html += `<path d="${dStr}" fill="none" stroke="${item.color || "#facc15"}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />`;
      }
    } else if (item.type === "text") {
      const a = chartPointToPixel(item.p1);
      if (!a) continue;
      const boxW = Math.max(70, String(item.text || "").length * 7 + 16);
      html += `
        <rect x="${a.x}" y="${a.y - 12}" width="${boxW}" height="22" rx="6" fill="rgba(234,179,8,0.92)" />
        <text x="${a.x + 8}" y="${a.y + 3}" fill="#090a0f" font-size="11" font-family="Plus Jakarta Sans, sans-serif" font-weight="800">${item.text}</text>
      `;
    } else if (item.type === "longshort") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      const slPx = chartPointToPixel({ logical: item.p2.logical, time: item.p2.time, rightOffsetBars: item.p2.rightOffsetBars, price: item.slPrice });
      if (!a || !b || !slPx) continue;
      const boxW = Math.max(85, Math.abs(b.x - a.x));
      const tpTop = Math.min(a.y, b.y);
      const tpH = Math.max(16, Math.abs(a.y - b.y));
      const slTop = Math.min(a.y, slPx.y);
      const slH = Math.max(14, Math.abs(slPx.y - a.y));
      html += `
        <rect x="${a.x}" y="${tpTop}" width="${boxW}" height="${tpH}" fill="rgba(16,185,129,0.22)" stroke="#10b981" stroke-width="1.2" />
        <rect x="${a.x}" y="${slTop}" width="${boxW}" height="${slH}" fill="rgba(244,63,94,0.22)" stroke="#f43f5e" stroke-width="1.2" />
        <text x="${a.x + 6}" y="${tpTop + 13}" fill="#34d399" font-size="10" font-weight="800">Target Untung (RR 1:2)</text>
        <text x="${a.x + 6}" y="${slTop + 12}" fill="#fb7185" font-size="10" font-weight="800">Batas Rugi</text>
      `;
    } else if (item.type === "measure") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      if (!a || !b) continue;
      const pct = item.p1.price > 0 ? ((item.p2.price - item.p1.price) / item.p1.price) * 100 : 0;
      const bars = Math.abs(Math.round((item.p2.logical || 0) - (item.p1.logical || 0)));
      const isUp = pct >= 0;
      const xMin = Math.min(a.x, b.x);
      const yMin = Math.min(a.y, b.y);
      const wBox = Math.max(10, Math.abs(b.x - a.x));
      const hBox = Math.max(10, Math.abs(b.y - a.y));
      html += `
        <rect x="${xMin}" y="${yMin}" width="${wBox}" height="${hBox}" fill="${isUp ? "rgba(16,185,129,0.16)" : "rgba(244,63,94,0.16)"}" stroke="${isUp ? "#10b981" : "#f43f5e"}" stroke-width="1.4" />
        <rect x="${xMin}" y="${Math.max(4, yMin - 22)}" width="136" height="19" rx="5" fill="${isUp ? "#059669" : "#e11d48"}" />
        <text x="${xMin + 6}" y="${Math.max(17, yMin - 9)}" fill="#ffffff" font-size="10" font-family="JetBrains Mono, monospace" font-weight="700">${isUp ? "+" : ""}${pct.toFixed(2)}% • ${bars} lilin</text>
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p1" cx="${a.x}" cy="${a.y}" r="5.5" fill="#ffffff" stroke="#090a0f" stroke-width="1.5" />
        <circle ${handleClass} data-draw-idx="${idx}" data-point-key="p2" cx="${b.x}" cy="${b.y}" r="5.5" fill="#ffffff" stroke="#090a0f" stroke-width="1.5" />
      `;
    }
  }

  // Pratinjau garis langsung saat user menarik garis tren / fib / penggaris
  const pending = window.chartToolsState.pendingPoints;
  const hover = window.chartToolsState.hoverPoint;
  const activeTool = window.chartToolsState.activeTool;

  if (pending.length === 1) {
    const a = chartPointToPixel(pending[0]);
    const b = hover ? chartPointToPixel(hover) : null;
    if (a && b) {
      if (activeTool === "trendline") {
        html += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="5,3" />`;
      } else if (activeTool === "fib") {
        const xStart = Math.min(a.x, b.x);
        const xEnd = Math.max(a.x, b.x, xStart + 100);
        for (const r of [0, 0.382, 0.5, 0.618, 1]) {
          const yLv = a.y + (b.y - a.y) * r;
          html += `<line x1="${xStart}" y1="${yLv}" x2="${xEnd}" y2="${yLv}" stroke="#facc15" stroke-width="1.2" stroke-dasharray="4,3" />`;
        }
      } else if (activeTool === "measure") {
        const xMin = Math.min(a.x, b.x);
        const yMin = Math.min(a.y, b.y);
        html += `<rect x="${xMin}" y="${yMin}" width="${Math.max(4, Math.abs(b.x - a.x))}" height="${Math.max(4, Math.abs(b.y - a.y))}" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="1.4" stroke-dasharray="4,3" />`;
      }
      html += `<circle cx="${b.x}" cy="${b.y}" r="6" fill="#3b82f6" stroke="#ffffff" stroke-width="2" />`;
    }
    if (a) {
      html += `<circle cx="${a.x}" cy="${a.y}" r="6" fill="#3b82f6" stroke="#ffffff" stroke-width="2" />`;
    }
  }

  // Pratinjau kuas saat sedang digores
  if (window.chartToolsState.activeBrushPoints?.length > 1) {
    const pts = window.chartToolsState.activeBrushPoints.map(chartPointToPixel).filter(Boolean);
    if (pts.length > 1) {
      const dStr = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      html += `<path d="${dStr}" fill="none" stroke="#facc15" stroke-width="2.2" stroke-linecap="round" />`;
    }
  }

  svg.innerHTML = html;
}

// =========================================================================
// 5. MODAL fx INDIKATOR & BOLLINGER BANDS (20, 2)
// =========================================================================
function computeBollingerBands(candles, period = 20, mult = 2) {
  const upper = [], mid = [], lower = [];
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
    const sma = sum / period;
    let sqSum = 0;
    for (let j = i - period + 1; j <= i; j++) sqSum += Math.pow(candles[j].close - sma, 2);
    const std = Math.sqrt(sqSum / period);
    const t = candles[i].time;
    upper.push({ time: t, value: sma + mult * std });
    mid.push({ time: t, value: sma });
    lower.push({ time: t, value: sma - mult * std });
  }
  return { upper, mid, lower };
}

window.updateBollingerBandsOnChart = function (candles) {
  if (typeof chart === "undefined" || !chart) return;
  if (!bbUpperSeries) {
    bbUpperSeries = chart.addLineSeries({ color: "rgba(168, 85, 247, 0.8)", lineWidth: 1.3, priceLineVisible: false, lastValueVisible: false });
    bbMidSeries = chart.addLineSeries({ color: "rgba(168, 85, 247, 0.5)", lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
    bbLowerSeries = chart.addLineSeries({ color: "rgba(168, 85, 247, 0.8)", lineWidth: 1.3, priceLineVisible: false, lastValueVisible: false });
  }
  if (window.chartToolsState.showBollinger && candles?.length >= 20) {
    const bb = computeBollingerBands(candles, 20, 2);
    bbUpperSeries.setData(bb.upper);
    bbMidSeries.setData(bb.mid);
    bbLowerSeries.setData(bb.lower);
  } else {
    bbUpperSeries.setData([]);
    bbMidSeries.setData([]);
    bbLowerSeries.setData([]);
  }
};

window.openFxIndicatorsModal = function () {
  const modal = document.getElementById("fxIndicatorModal");
  if (!modal) return;
  modal.style.display = "flex";
  renderFxIndicatorsList();
};

window.toggleFxIndicatorItem = function (key) {
  if (key === "bollinger") {
    window.chartToolsState.showBollinger = !window.chartToolsState.showBollinger;
    window.updateBollingerBandsOnChart(state?.lastCandles || []);
  } else if (key === "ml") {
    if (typeof toggleMlProjectionOverlay === "function") toggleMlProjectionOverlay(null);
  } else if (typeof toggleChartOverlay === "function") {
    toggleChartOverlay(key, null);
  }
  renderFxIndicatorsList();
};

function renderFxIndicatorsList() {
  const body = document.getElementById("fxIndicatorModalBody");
  if (!body) return;

  const items = [
    {
      key: "showStructure",
      active: Boolean(state?.showStructure),
      title: "EMA 9 & EMA 21 (Garis Tren Cepat & Lambat)",
      desc: "Garis biru & kuning untuk melihat arah tren naik atau turun secara langsung.",
    },
    {
      key: "bollinger",
      active: Boolean(window.chartToolsState.showBollinger),
      title: "Bollinger Bands (BB 20, 2)",
      desc: "Pita volatilitas ungu atas & bawah untuk mendeteksi batas pantulan harga.",
    },
    {
      key: "showLevels",
      active: Boolean(state?.showLevels),
      title: "Fibonacci Retracement Otomatis (61.8%)",
      desc: "Garis rasio emas untuk mencari area pantulan harga.",
    },
    {
      key: "showZones",
      active: Boolean(state?.showZones),
      title: "Garis Rencana Beli, Batas Rugi & Target",
      desc: "Menampilkan garis harga masuk, Stop Loss merah, dan Target hijau.",
    },
    {
      key: "showPatterns",
      active: Boolean(state?.showPatterns),
      title: "Detektor Pola Lilin (Hammer & Engulfing)",
      desc: "Penanda panah/titik otomatis saat muncul pola pembalikan arah lilin.",
    },
    {
      key: "showVolume",
      active: Boolean(state?.showVolume),
      title: "Histogram Volume Transaksi",
      desc: "Batang volume di bawah grafik untuk melihat seberapa ramai pembeli/penjual.",
    },
    {
      key: "ml",
      active: Boolean(window.mlState?.showProjection),
      title: "Proyeksi Machine Learning (3 Jalur Skenario)",
      desc: "Simulasi 120 jalur harga AI ke depan (Skenario Naik, Normal, & Batas Risiko).",
    },
  ];

  body.innerHTML = items
    .map(
      (it) => `
      <div class="fx-ind-row ${it.active ? "active" : ""}" onclick="toggleFxIndicatorItem('${it.key}')">
        <div>
          <strong style="display:block;font-size:12.5px;color:#ffffff;">${it.title}</strong>
          <span style="display:block;font-size:11px;color:#94a3b8;margin-top:2px;">${it.desc}</span>
        </div>
        <span style="padding:4px 10px;border-radius:999px;font-size:10.5px;font-weight:800;background:${
          it.active ? "rgba(16,185,129,0.2)" : "rgba(148,163,184,0.15)"
        };color:${it.active ? "#34d399" : "#94a3b8"};white-space:nowrap;">
          ${it.active ? "✓ AKTIF" : "MATI"}
        </span>
      </div>`
    )
    .join("");
}

window.initChartDrawingAndIndicators = function () {
  attachSvgDrawingPointerEvents();
  loadDrawingsForCurrentSymbol();

  if (typeof chart !== "undefined" && chart) {
    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      requestAnimationFrame(renderAllChartDrawingsSvg);
    });
  }
  setInterval(renderAllChartDrawingsSvg, 350);
};