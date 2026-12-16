// =========================================================================
// CHART-TOOLS.JS — Kanvas Gambar 60fps (Drag & Tap) + fx Indikator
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
      width: 42px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 6px 3px;
      border-radius: 12px;
      background: #0a0b10;
      border: 1px solid rgba(234, 179, 8, 0.25);
      max-height: 410px;
      overflow-y: auto;
      scrollbar-width: none;
      z-index: 30;
    }
    .left-draw-toolbar::-webkit-scrollbar { display: none; }
    body.chart-is-fullscreen .left-draw-toolbar {
      max-height: calc(100vh - 125px);
    }
    .draw-tool-btn {
      width: 34px;
      height: 34px;
      flex-shrink: 0;
      border-radius: 9px;
      border: 1px solid transparent;
      background: transparent;
      color: #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
      padding: 0;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    .draw-tool-btn:hover {
      background: rgba(255, 255, 255, 0.09);
      color: #ffffff;
    }
    .draw-tool-btn.active {
      background: rgba(56, 189, 248, 0.22);
      border-color: #38bdf8;
      color: #38bdf8;
    }
    .draw-tool-btn.magnet-on {
      background: rgba(250, 204, 21, 0.22);
      border-color: #facc15;
      color: #facc15;
    }
    .draw-tool-btn.lock-on {
      background: rgba(244, 63, 94, 0.22);
      border-color: #fb7185;
      color: #fb7185;
    }
    .draw-tool-divider {
      width: 24px;
      height: 1px;
      background: rgba(148, 163, 184, 0.22);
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
    .chart-canvas-stage.is-drawing-mode,
    .chart-canvas-stage.is-drawing-mode * {
      touch-action: none !important;
      user-select: none !important;
    }
    #chartDrawingCanvasOverlay {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 25;
      pointer-events: none;
      display: block;
    }
    #chartDrawingCanvasOverlay.drawing-active {
      pointer-events: auto;
      cursor: crosshair;
      touch-action: none;
    }
    .draw-anchor-banner {
      position: absolute;
      left: 10px;
      right: 56px;
      bottom: 30px;
      z-index: 35;
      background: rgba(37, 99, 235, 0.95);
      color: #ffffff;
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 11.5px;
      font-weight: 600;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.6);
    }
    .inline-text-note-bar {
      position: absolute;
      top: 10px;
      left: 10px;
      right: 56px;
      z-index: 40;
      background: rgba(10, 11, 16, 0.96);
      border: 1px solid #facc15;
      border-radius: 11px;
      padding: 8px;
      display: none;
      align-items: center;
      gap: 6px;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.75);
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

const DRAWINGS_STORAGE_KEY = "radarai_chart_drawings_v2";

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
  pendingTextPoint: null,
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
  scheduleDrawingsRender();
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
  scheduleDrawingsRender();
};

window.redoChartDrawing = function () {
  if (!window.chartToolsState.redoStack.length) return;
  window.chartToolsState.undoStack.push(JSON.stringify(window.chartToolsState.drawings));
  const nextJson = window.chartToolsState.redoStack.pop();
  window.chartToolsState.drawings = JSON.parse(nextJson || "[]");
  saveDrawingsForCurrentSymbol();
  scheduleDrawingsRender();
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

  const canvasOverlay = document.getElementById("chartDrawingCanvasOverlay");
  const stage = document.getElementById("tvChartCanvasStage");
  const hintBanner = document.getElementById("drawAnchorHintBanner");
  const hintText = document.getElementById("drawAnchorHintText");

  const isDrawing = toolId !== "cursor";
  if (canvasOverlay) canvasOverlay.classList.toggle("drawing-active", isDrawing);
  if (stage) stage.classList.toggle("is-drawing-mode", isDrawing);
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
  scheduleDrawingsRender();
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
  scheduleDrawingsRender();
};

window.toggleMagnetSnap = function (btnEl) {
  window.chartToolsState.magnet = !window.chartToolsState.magnet;
  const targetBtn = btnEl || document.querySelector('[data-draw-action="magnet"]');
  if (targetBtn) targetBtn.classList.toggle("magnet-on", window.chartToolsState.magnet);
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
  const targetBtn = btnEl || document.querySelector('[data-draw-action="lock"]');
  if (targetBtn) targetBtn.classList.toggle("lock-on", window.chartToolsState.locked);
  if (window.chartToolsState.locked) window.setActiveDrawTool("cursor");
  scheduleDrawingsRender();
};

window.toggleHideDrawings = function (btnEl) {
  window.chartToolsState.hidden = !window.chartToolsState.hidden;
  const targetBtn = btnEl || document.querySelector('[data-draw-action="hide"]');
  if (targetBtn) targetBtn.classList.toggle("active", window.chartToolsState.hidden);
  scheduleDrawingsRender();
};

window.clearAllChartDrawings = function () {
  if (!window.chartToolsState.drawings.length) return;
  pushUndoSnapshot();
  window.chartToolsState.drawings = [];
  window.chartToolsState.pendingPoints = [];
  window.chartToolsState.hoverPoint = null;
  saveDrawingsForCurrentSymbol();
  scheduleDrawingsRender();
};

window.confirmInlineChartTextNote = function (e) {
  if (e) e.preventDefault();
  const bar = document.getElementById("inlineChartTextModal");
  const inp = document.getElementById("inlineChartTextInput");
  const textVal = String(inp?.value || "").trim();
  const pt = window.chartToolsState.pendingTextPoint;

  if (textVal && pt) {
    pushUndoSnapshot();
    window.chartToolsState.drawings.push({
      type: "text",
      p1: pt,
      text: textVal.slice(0, 42),
      color: "#facc15",
    });
    saveDrawingsForCurrentSymbol();
  }
  if (inp) inp.value = "";
  if (bar) bar.style.display = "none";
  window.chartToolsState.pendingTextPoint = null;
  window.setActiveDrawTool("cursor");
};

window.cancelInlineChartTextNote = function () {
  const bar = document.getElementById("inlineChartTextModal");
  if (bar) bar.style.display = "none";
  window.chartToolsState.pendingTextPoint = null;
  window.setActiveDrawTool("cursor");
};

// =========================================================================
// 2. KONVERSI KOORDINAT LAYAR <-> HARGA & INDEKS LILIN
// =========================================================================
function getActivePriceSeries() {
  if (typeof candleSeries !== "undefined" && candleSeries) return candleSeries;
  if (typeof barSeries !== "undefined" && barSeries) return barSeries;
  if (typeof lineSeries !== "undefined" && lineSeries) return lineSeries;
  if (typeof areaSeries !== "undefined" && areaSeries) return areaSeries;
  return null;
}

function pixelToChartPoint(clientX, clientY) {
  const stage = document.getElementById("tvChartCanvasStage");
  const series = getActivePriceSeries();
  if (!stage || typeof chart === "undefined" || !chart || !series) return null;

  const rect = stage.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

  const logical = chart.timeScale().coordinateToLogical(x);
  let price = series.coordinateToPrice(y);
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
      const py = series.priceToCoordinate(p);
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
  const series = getActivePriceSeries();
  if (!pt || typeof chart === "undefined" || !chart || !series) return null;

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
  const y = series.priceToCoordinate(pt.price);
  if (x === null || y === null) return null;
  return { x, y };
}

function findAnchorHandleNearPixel(clientX, clientY) {
  const stage = document.getElementById("tvChartCanvasStage");
  if (!stage || window.chartToolsState.locked || window.chartToolsState.hidden) return null;
  const rect = stage.getBoundingClientRect();
  const px = clientX - rect.left;
  const py = clientY - rect.top;
  const hitRadius = 22;

  const list = window.chartToolsState.drawings || [];
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (!item) continue;
    for (const key of ["p1", "p2"]) {
      if (!item[key]) continue;
      const scr = chartPointToPixel(item[key]);
      if (scr && Math.hypot(scr.x - px, scr.y - py) <= hitRadius) {
        return { drawIdx: i, pointKey: key };
      }
    }
  }
  return null;
}

// =========================================================================
// 3. EVENT POINTER & TOUCH: TARIK LANGSUNG, KETUK 2 TITIK & GESER JANGKAR
// =========================================================================
function attachCanvasDrawingEvents() {
  const stage = document.getElementById("tvChartCanvasStage");
  const canvas = document.getElementById("chartDrawingCanvasOverlay");
  if (!stage || !canvas || stage.dataset.drawBound === "1") return;
  stage.dataset.drawBound = "1";

  const onPointerDown = (e) => {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

    // 1. Mode kursor: cek apakah menyentuh titik jangkar gambar yang sudah ada
    if (window.chartToolsState.activeTool === "cursor") {
      const hit = findAnchorHandleNearPixel(clientX, clientY);
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        if (e.pointerId != null && canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch {}
        }
        pushUndoSnapshot();
        window.chartToolsState.draggingHandle = hit;
        setChartPanScrollEnabled(false);
        scheduleDrawingsRender();
      }
      return;
    }

    // 2. Mode menggambar aktif
    const tool = window.chartToolsState.activeTool;
    if (window.chartToolsState.locked) return;

    e.preventDefault();
    e.stopPropagation();
    if (e.pointerId != null && canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    }

    const pt = pixelToChartPoint(clientX, clientY);
    if (!pt) return;

    window.chartToolsState.isPointerDown = true;
    window.chartToolsState.downClientX = clientX;
    window.chartToolsState.downClientY = clientY;
    window.chartToolsState.hoverPoint = pt;

    if (tool === "brush") {
      window.chartToolsState.activeBrushPoints = [pt];
      scheduleDrawingsRender();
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
      window.chartToolsState.pendingTextPoint = pt;
      const bar = document.getElementById("inlineChartTextModal");
      const inp = document.getElementById("inlineChartTextInput");
      if (bar) {
        bar.style.display = "flex";
        if (inp) {
          inp.value = "";
          setTimeout(() => inp.focus(), 40);
        }
      }
      return;
    }

    if (tool === "longshort") {
      const entry = pt.price;
      const riskStep = entry * 0.0035;
      pushUndoSnapshot();
      window.chartToolsState.drawings.push({
        type: "longshort",
        p1: pt,
        p2: {
          logical: pt.logical + 14,
          time: pt.time,
          rightOffsetBars: (pt.rightOffsetBars || 0) + 14,
          price: entry + riskStep * 2,
        },
        slPrice: entry - riskStep,
      });
      saveDrawingsForCurrentSymbol();
      window.setActiveDrawTool("cursor");
      return;
    }

    // Alat 2 titik: trendline, fib, measure
    const pending = window.chartToolsState.pendingPoints;
    if (pending.length === 0) {
      pending.push(pt);
      const hintText = document.getElementById("drawAnchorHintText");
      if (hintText) {
        hintText.textContent = "Tarik ke titik tujuan lalu lepas (atau ketuk titik kedua)";
      }
      scheduleDrawingsRender();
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
  };

  const onPointerMove = (e) => {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

    const drag = window.chartToolsState.draggingHandle;
    if (drag) {
      e.preventDefault();
      e.stopPropagation();
      const pt = pixelToChartPoint(clientX, clientY);
      const item = window.chartToolsState.drawings[drag.drawIdx];
      if (pt && item) {
        item[drag.pointKey] = pt;
        scheduleDrawingsRender();
      }
      return;
    }

    const tool = window.chartToolsState.activeTool;
    if (tool === "cursor" || window.chartToolsState.locked) return;

    if (window.chartToolsState.isPointerDown || window.chartToolsState.pendingPoints.length === 1) {
      e.preventDefault();
      e.stopPropagation();
    }

    const pt = pixelToChartPoint(clientX, clientY);
    if (!pt) return;
    window.chartToolsState.hoverPoint = pt;

    if (tool === "brush" && window.chartToolsState.isPointerDown && window.chartToolsState.activeBrushPoints) {
      window.chartToolsState.activeBrushPoints.push(pt);
    }

    if (window.chartToolsState.pendingPoints.length === 1 || window.chartToolsState.isPointerDown) {
      scheduleDrawingsRender();
    }
  };

  const onPointerUp = (e) => {
    if (e.pointerId != null && canvas.releasePointerCapture) {
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
    }

    if (window.chartToolsState.draggingHandle) {
      window.chartToolsState.draggingHandle = null;
      saveDrawingsForCurrentSymbol();
      if (window.chartToolsState.activeTool === "cursor") {
        setChartPanScrollEnabled(true);
      }
      scheduleDrawingsRender();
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
      const upX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
      const upY = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
      const dist = Math.hypot(
        (Number.isFinite(upX) ? upX : window.chartToolsState.downClientX) - window.chartToolsState.downClientX,
        (Number.isFinite(upY) ? upY : window.chartToolsState.downClientY) - window.chartToolsState.downClientY
      );
      const endPt =
        (Number.isFinite(upX) && Number.isFinite(upY) ? pixelToChartPoint(upX, upY) : null) ||
        window.chartToolsState.hoverPoint;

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

  stage.addEventListener("pointerdown", onPointerDown, { capture: true, passive: false });
  window.addEventListener("pointermove", onPointerMove, { passive: false });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
}

// =========================================================================
// 4. RENDER KANVAS HTML5 60FPS UNTUK SELURUH CORETAN & PRATINJAU TARIKAN
// =========================================================================
let drawRafPending = false;
function scheduleDrawingsRender() {
  if (drawRafPending) return;
  drawRafPending = true;
  requestAnimationFrame(() => {
    drawRafPending = false;
    renderAllChartDrawingsCanvas();
  });
}

function drawAnchorCircle(ctx, x, y, fillCol = "#3b82f6") {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.restore();
}

function renderAllChartDrawingsCanvas() {
  const canvas = document.getElementById("chartDrawingCanvasOverlay");
  const stage = document.getElementById("tvChartCanvasStage");
  if (!canvas || !stage) return;

  const w = stage.clientWidth || 320;
  const h = stage.clientHeight || 315;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  if (window.chartToolsState.hidden) return;

  const cur = typeof state !== "undefined" ? state.currency : "USD";
  const showHandles = !window.chartToolsState.locked;
  const list = window.chartToolsState.drawings || [];

  for (let idx = 0; idx < list.length; idx++) {
    const item = list[idx];
    if (!item) continue;

    if (item.type === "trendline") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      if (!a || !b) continue;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = item.color || "#3b82f6";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      if (showHandles) {
        drawAnchorCircle(ctx, a.x, a.y, "#3b82f6");
        drawAnchorCircle(ctx, b.x, b.y, "#3b82f6");
      }
    } else if (item.type === "hline") {
      const a = chartPointToPixel(item.p1);
      if (!a) continue;
      const pLabel = typeof formatAssetPrice === "function" ? formatAssetPrice(item.p1.price, cur) : item.p1.price.toFixed(2);

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([5, 4]);
      ctx.moveTo(0, a.y);
      ctx.lineTo(w, a.y);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(14, 165, 233, 0.92)";
      ctx.fillRect(8, a.y - 18, 98, 16);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(pLabel, 13, a.y - 6);
      ctx.restore();

      if (showHandles) {
        drawAnchorCircle(ctx, Math.min(w - 65, Math.max(120, a.x)), a.y, "#38bdf8");
      }
    } else if (item.type === "fib") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      if (!a || !b) continue;
      const xStart = Math.min(a.x, b.x);
      const xEnd = Math.max(a.x, b.x, xStart + 130);
      const levels = [
        { r: 0, col: "#94a3b8" },
        { r: 0.236, col: "#60a5fa" },
        { r: 0.382, col: "#38bdf8" },
        { r: 0.5, col: "#10b981" },
        { r: 0.618, col: "#facc15" },
        { r: 0.786, col: "#fb923c" },
        { r: 1, col: "#f43f5e" },
      ];

      ctx.save();
      ctx.font = "700 9.5px 'JetBrains Mono', monospace";
      for (const lv of levels) {
        const yLv = a.y + (b.y - a.y) * lv.r;
        const priceLv = item.p1.price + (item.p2.price - item.p1.price) * lv.r;
        const pTxt = typeof formatAssetPrice === "function" ? formatAssetPrice(priceLv, cur) : priceLv.toFixed(2);

        ctx.beginPath();
        ctx.setLineDash([4, 3]);
        ctx.moveTo(xStart, yLv);
        ctx.lineTo(xEnd, yLv);
        ctx.strokeStyle = lv.col;
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.fillStyle = lv.col;
        ctx.fillText(`${(lv.r * 100).toFixed(1)}% (${pTxt})`, xStart + 4, yLv - 3);
      }
      ctx.restore();

      if (showHandles) {
        drawAnchorCircle(ctx, a.x, a.y, "#facc15");
        drawAnchorCircle(ctx, b.x, b.y, "#facc15");
      }
    } else if (item.type === "brush" && Array.isArray(item.points)) {
      const pts = item.points.map(chartPointToPixel).filter(Boolean);
      if (pts.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = item.color || "#facc15";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.restore();
      }
    } else if (item.type === "text") {
      const a = chartPointToPixel(item.p1);
      if (!a) continue;
      const txt = String(item.text || "Catatan");
      ctx.save();
      ctx.font = "800 11px 'Plus Jakarta Sans', sans-serif";
      const boxW = Math.max(70, ctx.measureText(txt).width + 16);
      ctx.fillStyle = "rgba(234, 179, 8, 0.94)";
      ctx.fillRect(a.x, a.y - 12, boxW, 22);
      ctx.fillStyle = "#090a0f";
      ctx.fillText(txt, a.x + 8, a.y + 3);
      ctx.restore();

      if (showHandles) drawAnchorCircle(ctx, a.x, a.y, "#facc15");
    } else if (item.type === "longshort") {
      const a = chartPointToPixel(item.p1);
      const b = chartPointToPixel(item.p2);
      const slPx = chartPointToPixel({
        logical: item.p2.logical,
        time: item.p2.time,
        rightOffsetBars: item.p2.rightOffsetBars,
        price: item.slPrice,
      });
      if (!a || !b || !slPx) continue;
      const boxW = Math.max(95, Math.abs(b.x - a.x));
      const tpTop = Math.min(a.y, b.y);
      const tpH = Math.max(18, Math.abs(a.y - b.y));
      const slTop = Math.min(a.y, slPx.y);
      const slH = Math.max(16, Math.abs(slPx.y - a.y));

      ctx.save();
      ctx.fillStyle = "rgba(16, 185, 129, 0.22)";
      ctx.fillRect(a.x, tpTop, boxW, tpH);
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(a.x, tpTop, boxW, tpH);

      ctx.fillStyle = "rgba(244, 63, 94, 0.22)";
      ctx.fillRect(a.x, slTop, boxW, slH);
      ctx.strokeStyle = "#f43f5e";
      ctx.strokeRect(a.x, slTop, boxW, slH);

      ctx.font = "800 10px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = "#34d399";
      ctx.fillText("Target Untung (RR 1:2)", a.x + 6, tpTop + 13);
      ctx.fillStyle = "#fb7185";
      ctx.fillText("Batas Rugi", a.x + 6, slTop + 12);
      ctx.restore();

      if (showHandles) {
        drawAnchorCircle(ctx, a.x, a.y, "#10b981");
        drawAnchorCircle(ctx, b.x, b.y, "#10b981");
      }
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

      ctx.save();
      ctx.fillStyle = isUp ? "rgba(16, 185, 129, 0.16)" : "rgba(244, 63, 94, 0.16)";
      ctx.fillRect(xMin, yMin, wBox, hBox);
      ctx.strokeStyle = isUp ? "#10b981" : "#f43f5e";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(xMin, yMin, wBox, hBox);

      const pillY = Math.max(4, yMin - 22);
      ctx.fillStyle = isUp ? "#059669" : "#e11d48";
      ctx.fillRect(xMin, pillY, 142, 19);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 10px 'JetBrains Mono', monospace";
      ctx.fillText(`${isUp ? "+" : ""}${pct.toFixed(2)}% • ${bars} lilin`, xMin + 6, pillY + 13);
      ctx.restore();

      if (showHandles) {
        drawAnchorCircle(ctx, a.x, a.y, "#ffffff");
        drawAnchorCircle(ctx, b.x, b.y, "#ffffff");
      }
    }
  }

  // Pratinjau tarikan langsung saat menggambar garis tren / fib / penggaris
  const pending = window.chartToolsState.pendingPoints;
  const hover = window.chartToolsState.hoverPoint;
  const activeTool = window.chartToolsState.activeTool;

  if (pending.length === 1) {
    const a = chartPointToPixel(pending[0]);
    const b = hover ? chartPointToPixel(hover) : null;
    if (a && b) {
      ctx.save();
      ctx.setLineDash([5, 3]);
      if (activeTool === "trendline") {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = "#3b82f6";
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (activeTool === "fib") {
        const xStart = Math.min(a.x, b.x);
        const xEnd = Math.max(a.x, b.x, xStart + 110);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 1.3;
        for (const r of [0, 0.382, 0.5, 0.618, 1]) {
          const yLv = a.y + (b.y - a.y) * r;
          ctx.beginPath();
          ctx.moveTo(xStart, yLv);
          ctx.lineTo(xEnd, yLv);
          ctx.stroke();
        }
      } else if (activeTool === "measure") {
        const xMin = Math.min(a.x, b.x);
        const yMin = Math.min(a.y, b.y);
        const wBox = Math.max(4, Math.abs(b.x - a.x));
        const hBox = Math.max(4, Math.abs(b.y - a.y));
        ctx.fillStyle = "rgba(56, 189, 248, 0.16)";
        ctx.fillRect(xMin, yMin, wBox, hBox);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(xMin, yMin, wBox, hBox);
      }
      ctx.restore();
      drawAnchorCircle(ctx, b.x, b.y, "#3b82f6");
    }
    if (a) drawAnchorCircle(ctx, a.x, a.y, "#3b82f6");
  }

  // Pratinjau kuas bebas saat sedang digores
  if (window.chartToolsState.activeBrushPoints?.length > 1) {
    const pts = window.chartToolsState.activeBrushPoints.map(chartPointToPixel).filter(Boolean);
    if (pts.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    }
  }
}

window.renderAllChartDrawingsSvg = scheduleDrawingsRender;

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

// Delegasi klik global agar tombol bilah kiri selalu merespons meskipun DOM di-render ulang
document.addEventListener("click", (e) => {
  const toolBtn = e.target.closest ? e.target.closest(".draw-tool-btn[data-draw-tool]") : null;
  if (toolBtn) {
    e.preventDefault();
    window.setActiveDrawTool(toolBtn.dataset.drawTool);
    return;
  }
  const actBtn = e.target.closest ? e.target.closest(".draw-tool-btn[data-draw-action]") : null;
  if (actBtn) {
    e.preventDefault();
    const act = actBtn.dataset.drawAction;
    if (act === "zoom") window.zoomInChartCanvas();
    else if (act === "magnet") window.toggleMagnetSnap(actBtn);
    else if (act === "lock") window.toggleLockDrawings(actBtn);
    else if (act === "hide") window.toggleHideDrawings(actBtn);
    else if (act === "clear") window.clearAllChartDrawings();
  }
});

window.initChartDrawingAndIndicators = function () {
  attachCanvasDrawingEvents();
  loadDrawingsForCurrentSymbol();

  if (typeof chart !== "undefined" && chart && !chart._drawRangeSubscribed) {
    chart._drawRangeSubscribed = true;
    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      scheduleDrawingsRender();
    });
  }
  if (!window._drawRenderTimer) {
    window._drawRenderTimer = setInterval(scheduleDrawingsRender, 300);
  }
};

window.addEventListener("DOMContentLoaded", () => {
  attachCanvasDrawingEvents();
  scheduleDrawingsRender();
});