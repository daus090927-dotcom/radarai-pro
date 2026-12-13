/* ==========================================================================
   RadarAI — notifications.js (v4.0 Proactive Auto-Scanner & Alert System)
   1. Pemindai Sinyal Otomatis Lintas Pasar (BUY/SELL Kuat & Lonjakan Harga)
   2. Pemberitahuan & Penutupan Otomatis TP / SL pada Order Aktif
   3. Alarm Harga Kustom + Notifikasi Layar Kunci HP (ntfy.sh) + Info Risiko
   ========================================================================== */

(function () {
  const DISCLAIMER_KEY = "radarai_disclaimer_accepted_v3";
  const ALERTS_KEY = "radarai_custom_alerts_v3";
  const NTFY_TOPIC_KEY = "radarai_ntfy_topic";
  const AUTO_SCAN_KEY = "radarai_auto_scan_enabled_v1";

  const notifiedSignals = new Set();
  const notifiedOrderHits = new Set();

  function isAutoScanEnabled() {
    return localStorage.getItem(AUTO_SCAN_KEY) !== "false";
  }

  /* ========================================================================
     1. MODAL PEMBERITAHUAN RISIKO & KETENTUAN PENGGUNAAN
     ======================================================================== */
  window.showLegalDisclaimerModal = function (forceOpen = false) {
    if (!forceOpen && localStorage.getItem(DISCLAIMER_KEY) === "true") return;
    if (document.getElementById("legalDisclaimerModal")) return;

    const modal = document.createElement("div");
    modal.id = "legalDisclaimerModal";
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 10000;
      background: rgba(5, 8, 17, 0.9); backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
    `;
    modal.innerHTML = `
      <div style="
        max-width: 440px; width: 100%; padding: 20px; border-radius: 20px;
        background: linear-gradient(170deg, #0f162e 0%, #090d1c 100%);
        border: 1px solid rgba(129, 140, 248, 0.48);
        color: #f8fafc; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.82);
      ">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
          <span style="font-size:20px;">⚖️</span>
          <strong style="font-size:15.5px;color:#60a5fa;">Pemberitahuan Risiko & Ketentuan</strong>
        </div>
        <p style="font-size:12.5px;line-height:1.55;color:#cbd5e1;margin:0 0 10px;">
          Selamat datang di <strong>RadarAI</strong>. Harap pahami aturan penggunaan sebelum memulai analisis dan transaksi:
        </p>
        <ul style="font-size:12px;line-height:1.55;color:#94a3b8;padding-left:18px;margin:0 0 16px;">
          <li style="margin-bottom:6px;"><strong>Analisis Objektif, Bukan Jaminan:</strong> Sinyal BUY, SELL, maupun WAIT dihitung dari indikator real-time dan bersifat alat bantu riset teknikal.</li>
          <li style="margin-bottom:6px;"><strong>Tanggung Jawab Mandiri (DYOR):</strong> Keputusan beli/jual sepenuhnya berada di tangan pengguna.</li>
          <li><strong>Keamanan Dana:</strong> Order langsung di dalam RadarAI berjalan memakai saldo simulasi real-time, sedangkan dana rupiah riil tetap aman di pialang resmi berizin <strong>OJK / Bappebti</strong>.</li>
        </ul>
        <button type="button" onclick="acceptRadarDisclaimer()" style="
          width: 100%; padding: 12px; border-radius: 14px; border: none;
          background: linear-gradient(135deg, #2563eb, #6d28d9); color: #ffffff;
          font-weight: 800; font-size: 13px; cursor: pointer;
        ">✅ Saya Mengerti & Aktifkan Pemberitahuan</button>
      </div>
    `;
    document.body.appendChild(modal);
  };

  window.acceptRadarDisclaimer = function () {
    localStorage.setItem(DISCLAIMER_KEY, "true");
    const modal = document.getElementById("legalDisclaimerModal");
    if (modal) modal.remove();

    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    showRadarToast(
      "🔔 Pemindai Otomatis Aktif",
      "RadarAI otomatis memantau peluang BUY/SELL, lonjakan harga, dan batas TP/SL."
    );
  };

  /* ========================================================================
     2. BANNER NOTIFIKASI OTOMATIS + TOMBOL BUKA ASET + SUARA
     ======================================================================== */
  function playPingSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.42);
    } catch {}
  }

  window.showRadarToast = function (title, message, withSound = false, targetSymbol = null) {
    if (withSound) playPingSound();

    let toast = document.getElementById("radarLiveToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "radarLiveToast";
      toast.style.cssText = `
        position: fixed; top: 60px; left: 12px; right: 12px;
        max-width: 430px; margin: 0 auto; z-index: 9999;
        padding: 12px 14px; border-radius: 16px;
        background: rgba(11, 16, 33, 0.98);
        border: 1px solid rgba(52, 211, 153, 0.6);
        color: #f8fafc; font-size: 12px; line-height: 1.45;
        box-shadow: 0 16px 38px rgba(0, 0, 0, 0.8);
      `;
      document.body.appendChild(toast);
    }

    const jumpBtnHtml = targetSymbol
      ? `<button type="button" onclick="jumpToNotifiedSymbol('${targetSymbol}')" style="margin-top:7px;padding:5px 11px;border-radius:999px;border:none;background:#10b981;color:#fff;font-size:11px;font-weight:800;cursor:pointer;">📈 Cek Grafik & Eksekusi →</button>`
      : "";

    toast.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;gap:8px;">
        <strong style="color:#34d399;font-size:12.5px;">${title}</strong>
        <button type="button" onclick="this.closest('#radarLiveToast').style.display='none'" style="background:none;border:none;color:#94a3b8;font-size:13px;cursor:pointer;">✕</button>
      </div>
      <div style="color:#e2e8f0;">${message}</div>
      ${jumpBtnHtml}
    `;
    toast.style.display = "block";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.display = "none";
    }, 7500);
  };

  window.jumpToNotifiedSymbol = function (sym) {
    const toast = document.getElementById("radarLiveToast");
    if (toast) toast.style.display = "none";
    if (typeof selectQuoteInstrument === "function") {
      selectQuoteInstrument(sym);
    }
  };

  function pushSystemNotification(title, bodyText, targetSymbol = null) {
    showRadarToast(title, bodyText, true, targetSymbol);

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, {
          body: bodyText,
          icon: "/favicon.jpg",
        });
      } catch {}
    }

    const topic = localStorage.getItem(NTFY_TOPIC_KEY);
    if (topic) {
      fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: { Title: title.replace(/[^\x20-\x7E]/g, ""), Priority: "high" },
        body: bodyText,
      }).catch(() => {});
    }
  }

  /* ========================================================================
     3. KARTU PUSAT PEMBERITAHUAN & ALARM HARGA (DI TAB NEWS)
     ======================================================================== */
  function getAlerts() {
    try {
      return JSON.parse(localStorage.getItem(ALERTS_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveAlerts(list) {
    localStorage.setItem(ALERTS_KEY, JSON.stringify(list));
  }

  function injectNotificationCenterCard() {
    const newsSection = document.querySelector(".trending-strip");
    if (!newsSection || document.getElementById("radarNotificationCard")) return;

    const savedTopic = localStorage.getItem(NTFY_TOPIC_KEY) || "radarai-alert-hp";
    const autoOn = isAutoScanEnabled();

    const card = document.createElement("section");
    card.id = "radarNotificationCard";
    card.className = "glass-panel";
    card.setAttribute("data-section", "trending");
    card.innerHTML = `
      <div class="section-head">
        <h3>🔔 Pemberitahuan Otomatis & Alarm</h3>
        <div style="display:flex;gap:6px;">
          <button type="button" id="toggleAutoScanBtn" onclick="toggleRadarAutoScan()" class="copy-sig-btn" style="color:${autoOn ? "#34d399" : "#94a3b8"};">
            ${autoOn ? "● Auto Radar ON" : "○ Auto Radar OFF"}
          </button>
          <button type="button" onclick="showLegalDisclaimerModal(true)" class="copy-sig-btn">⚖️ Info</button>
        </div>
      </div>

      <form onsubmit="addRadarPriceAlert(event)" style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="number" step="any" id="radarAlertTargetInput" placeholder="Pasang alarm target harga aset aktif..." required
          style="flex:1;min-height:38px;border-radius:999px;background:rgba(6,9,20,0.88);border:1px solid rgba(129,140,248,0.32);color:#fff;padding:0 12px;font-size:12px;" />
        <button type="submit" style="padding:0 14px;min-height:38px;border-radius:999px;border:none;background:#10b981;color:#fff;font-size:11.5px;font-weight:800;">+ Alarm</button>
      </form>

      <div id="radarActiveAlertsList" style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;font-size:11.5px;"></div>

      <div style="padding-top:10px;border-top:1px solid rgba(129,140,248,0.18);">
        <div style="font-size:11.5px;font-weight:700;color:#93c5fd;margin-bottom:5px;">📲 Alarm Layar Kunci HP 24 Jam (ntfy.sh)</div>
        <div style="display:flex;gap:6px;">
          <input type="text" id="radarNtfyTopicInput" value="${savedTopic}" placeholder="Nama topic ntfy..."
            style="flex:1;min-height:36px;border-radius:999px;background:rgba(6,9,20,0.88);border:1px solid rgba(129,140,248,0.3);color:#fff;padding:0 12px;font-size:11.5px;" />
          <button type="button" onclick="testRadarPhoneNotification()" style="padding:0 12px;min-height:36px;border-radius:999px;border:none;background:#2563eb;color:#fff;font-size:11px;font-weight:800;">Tes HP</button>
        </div>
        <div id="radarNtfyHint" style="font-size:10.5px;color:#94a3b8;margin-top:5px;">
          Pasang aplikasi gratis <strong>ntfy</strong> di HP lalu subscribe topic di atas untuk menerima sinyal otomatis meskipun aplikasi ditutup.
        </div>
      </div>
    `;
    newsSection.insertAdjacentElement("afterend", card);
    renderAlertsList();
  }

  window.toggleRadarAutoScan = function () {
    const next = !isAutoScanEnabled();
    localStorage.setItem(AUTO_SCAN_KEY, String(next));
    const btn = document.getElementById("toggleAutoScanBtn");
    if (btn) {
      btn.textContent = next ? "● Auto Radar ON" : "○ Auto Radar OFF";
      btn.style.color = next ? "#34d399" : "#94a3b8";
    }
    showRadarToast(
      next ? "🔔 Auto Radar Diaktifkan" : "🔕 Auto Radar Dijeda",
      next ? "Pemindai sinyal otomatis kembali memantau pasar." : "Notifikasi otomatis dijeda sementara."
    );
  };

  window.addRadarPriceAlert = function (e) {
    e.preventDefault();
    if (typeof state === "undefined" || !state.lastCandles?.length) return;
    const inp = document.getElementById("radarAlertTargetInput");
    const target = parseFloat(inp?.value || "0");
    if (!target || target <= 0) return;

    const cur = state.lastCandles[state.lastCandles.length - 1].close;
    const list = getAlerts();
    list.unshift({
      id: Date.now(),
      symbol: state.symbol,
      name: state.assetName,
      target,
      dir: target >= cur ? "above" : "below",
      triggered: false,
    });
    saveAlerts(list);
    if (inp) inp.value = "";
    renderAlertsList();
    showRadarToast("✅ Alarm Dipasang", `Pemberitahuan otomatis akan muncul saat ${state.assetName} menyentuh ${target}.`);
  };

  window.removeRadarAlert = function (id) {
    saveAlerts(getAlerts().filter((a) => a.id !== id));
    renderAlertsList();
  };

  function renderAlertsList() {
    const box = document.getElementById("radarActiveAlertsList");
    if (!box) return;
    const active = getAlerts().filter((a) => !a.triggered);
    if (!active.length) {
      box.innerHTML = `<span style="color:#94a3b8;">Belum ada alarm harga kustom dipasang.</span>`;
      return;
    }
    box.innerHTML = active
      .map(
        (a) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(129,140,248,0.2);">
          <span>🔔 <strong>${a.name}</strong> (${a.dir === "above" ? "naik ke" : "turun ke"} ${a.target})</span>
          <button type="button" onclick="removeRadarAlert(${a.id})" style="background:none;border:none;color:#fb7185;font-weight:800;">✕</button>
        </div>`
      )
      .join("");
  }

  window.testRadarPhoneNotification = async function () {
    const inp = document.getElementById("radarNtfyTopicInput");
    const hint = document.getElementById("radarNtfyHint");
    const topic = String(inp?.value || "radarai-alert-hp").trim();
    localStorage.setItem(NTFY_TOPIC_KEY, topic);

    if ("Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission().catch(() => {});
    }

    pushSystemNotification(
      "RadarAI: Tes Pemberitahuan Berhasil!",
      `Sinyal otomatis siap dikirim ke HP melalui channel ${topic}.`
    );
    if (hint) {
      hint.innerHTML = `✅ <strong style="color:#34d399;">Terkirim!</strong> Cek notifikasi di HP pada topic <strong>${topic}</strong>.`;
    }
  };

  /* ========================================================================
     4. PEMANTAU OTOMATIS REAL-TIME (TP/SL ORDER + ALARM + RADAR PELUANG)
     ======================================================================== */
  function monitorLiveAlertsAndOrders() {
    if (typeof state === "undefined" || !state.lastCandles?.length) return;
    const livePrice = state.lastCandles[state.lastCandles.length - 1].close;
    if (!livePrice || livePrice <= 0) return;

    // A. Cek Alarm Harga Kustom
    const alerts = getAlerts();
    let alertChanged = false;
    for (const al of alerts) {
      if (al.triggered || al.symbol !== state.symbol) continue;
      const hit =
        (al.dir === "above" && livePrice >= al.target) ||
        (al.dir === "below" && livePrice <= al.target);
      if (hit) {
        al.triggered = true;
        alertChanged = true;
        pushSystemNotification(`⏰ Alarm Harga: ${al.name}`, `Harga menyentuh target ${al.target}!`, al.symbol);
      }
    }
    if (alertChanged) {
      saveAlerts(alerts);
      renderAlertsList();
    }

    // B. Cek Order Aktif In-App yang Menyentuh TP atau SL (Auto-Close jika dicentang)
    try {
      const positions = JSON.parse(localStorage.getItem("radarai_positions_v3") || "[]");
      const autoCloseEnabled = document.getElementById("autoTpSlCheck")?.checked !== false;

      for (const pos of positions) {
        if (pos.symbol !== state.symbol || notifiedOrderHits.has(pos.id)) continue;
        const hitTp =
          (pos.side === "BUY" && livePrice >= pos.tpPrice) ||
          (pos.side === "SELL" && livePrice <= pos.tpPrice);
        const hitSl =
          (pos.side === "BUY" && livePrice <= pos.slPrice) ||
          (pos.side === "SELL" && livePrice >= pos.slPrice);

        if (hitTp) {
          notifiedOrderHits.add(pos.id);
          if (autoCloseEnabled && typeof window.closeInAppPosition === "function") {
            window.closeInAppPosition(pos.id);
          }
          pushSystemNotification(
            `🎯 Take Profit (TP) Tercapai!`,
            `Order ${pos.side} ${pos.name} mencapai target profit${autoCloseEnabled ? " dan otomatis dikunci ke saldo" : ""}.`
          );
        } else if (hitSl) {
          notifiedOrderHits.add(pos.id);
          if (autoCloseEnabled && typeof window.closeInAppPosition === "function") {
            window.closeInAppPosition(pos.id);
          }
          pushSystemNotification(
            `🛡️ Stop Loss (SL) Tersentuh`,
            `Order ${pos.side} ${pos.name} menyentuh batas aman kerugian${autoCloseEnabled ? " dan otomatis ditutup" : ""}.`
          );
        }
      }
    } catch {}
  }

  // Pemindai Otomatis Peluang BUY/SELL & Lonjakan Pasar Lintas Aset
  async function runProactiveMarketScanner() {
    if (!isAutoScanEnabled() || typeof fetchUniversalCandles !== "function" || typeof runMarketAnalysis !== "function") {
      return;
    }

    const watchlist = [
      { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", isStock: true, currency: "USD" },
      { symbol: "EURUSD=X", name: "EUR/USD", isStock: true, currency: "USD" },
      { symbol: "BTCUSDT", name: "BTC/USD (Bitcoin)", isStock: false, currency: "USD" },
      { symbol: "SOLUSDT", name: "SOL/USD (Solana)", isStock: false, currency: "USD" },
    ];

    for (const item of watchlist) {
      try {
        const data = await fetchUniversalCandles(item.symbol, "1h");
        if (!data || !data.candles || data.candles.length < 22) continue;

        const analysis = runMarketAnalysis(data.candles, item, "Trader");
        const sigKey = `${item.symbol}_${analysis.action}`;

        // Kirim pemberitahuan otomatis jika ada sinyal BUY/SELL valid (Skor >= 66% & R:R >= 1.4)
        if ((analysis.action === "BUY" || analysis.action === "SELL") && analysis.score >= 66 && analysis.rrRatio >= 1.4) {
          if (!notifiedSignals.has(sigKey)) {
            notifiedSignals.add(sigKey);
            pushSystemNotification(
              `⚡ Sinyal Otomatis: ${analysis.actionLabel}`,
              `${item.name} di ${analysis.entryFormatted} • TP ${analysis.tpFormatted} • SL ${analysis.slFormatted} (R:R ${analysis.rrRatio}:1).`,
              item.symbol
            );
            break;
          }
        }

        // Kirim pemberitahuan jika terjadi lonjakan harga harian tajam >= 2.8%
        const surgeKey = `${item.symbol}_SURGE`;
        if (Math.abs(data.changePct) >= 2.8 && !notifiedSignals.has(surgeKey)) {
          notifiedSignals.add(surgeKey);
          const dir = data.changePct >= 0 ? `naik tajam +${data.changePct}%` : `turun tajam ${data.changePct}%`;
          showRadarToast(
            `🚨 Radar Volatilitas Pasar`,
            `${item.name} ${dir}. Cek level Entry & Stop Loss sebelum transaksi.`,
            true,
            item.symbol
          );
          break;
        }
      } catch {}
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    showLegalDisclaimerModal(false);
    injectNotificationCenterCard();
    setInterval(monitorLiveAlertsAndOrders, 2500);
    setTimeout(runProactiveMarketScanner, 6000);
    setInterval(runProactiveMarketScanner, 60000);
  });
})();