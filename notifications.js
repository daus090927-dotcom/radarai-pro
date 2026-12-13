/* ==========================================================================
   RadarAI — notifications.js
   1. Modal Pemberitahuan Risiko & Ketentuan Penggunaan
   2. Notifikasi Real-Time Lonjakan Pasar, TP/SL Order & Alarm Harga Kustom
   3. Notifikasi Layar Kunci HP 24 Jam via ntfy.sh
   ========================================================================== */

(function () {
  const DISCLAIMER_KEY = "radarai_disclaimer_accepted_v2";
  const ALERTS_KEY = "radarai_custom_alerts_v2";
  const NTFY_TOPIC_KEY = "radarai_ntfy_topic";
  const notifiedSurges = new Set();
  const notifiedOrderHits = new Set();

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
        background: linear-gradient(170deg, #0e1428 0%, #080c19 100%);
        border: 1px solid rgba(129, 140, 248, 0.45);
        color: #f8fafc; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8);
      ">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
          <span style="font-size:20px;">⚖️</span>
          <strong style="font-size:15.5px;color:#60a5fa;">Pemberitahuan Risiko & Ketentuan</strong>
        </div>
        <p style="font-size:12.5px;line-height:1.55;color:#cbd5e1;margin:0 0 10px;">
          Selamat datang di <strong>RadarAI</strong>. Harap pahami aturan berikut sebelum menggunakan sinyal dan terminal trading:
        </p>
        <ul style="font-size:12px;line-height:1.55;color:#94a3b8;padding-left:18px;margin:0 0 16px;">
          <li style="margin-bottom:6px;"><strong>Bukan Penasihat Keuangan:</strong> Seluruh analisis AI, skor peluang, dan area Entry/TP/SL bersifat edukasi serta alat bantu riset teknikal.</li>
          <li style="margin-bottom:6px;"><strong>Keputusan Mandiri (DYOR):</strong> Keuntungan maupun kerugian transaksi sepenuhnya menjadi tanggung jawab masing-masing pengguna.</li>
          <li><strong>Keamanan Dana:</strong> RadarAI tidak menghimpun dana investasi nasabah. Transaksi uang asli hanya dilakukan melalui pialang/bursa resmi berizin <strong>OJK / Bappebti</strong>.</li>
        </ul>
        <button type="button" onclick="acceptRadarDisclaimer()" style="
          width: 100%; padding: 12px; border-radius: 14px; border: none;
          background: linear-gradient(135deg, #2563eb, #6d28d9); color: #ffffff;
          font-weight: 800; font-size: 13px; cursor: pointer;
          box-shadow: 0 8px 20px rgba(37, 99, 235, 0.4);
        ">✅ Saya Mengerti & Lanjutkan</button>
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
      "🔔 Pemberitahuan Aktif",
      "RadarAI akan memberi tahu saat ada lonjakan harga pasar atau target alarm tersentuh."
    );
  };

  /* ========================================================================
     2. BANNER NOTIFIKASI MENGAMBANG, SUARA TING & PUSH BROWSER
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
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch {}
  }

  window.showRadarToast = function (title, message, withSound = false) {
    if (withSound) playPingSound();

    let toast = document.getElementById("radarLiveToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "radarLiveToast";
      toast.style.cssText = `
        position: fixed; top: 62px; left: 12px; right: 12px;
        max-width: 420px; margin: 0 auto; z-index: 9999;
        padding: 12px 14px; border-radius: 16px;
        background: rgba(11, 16, 33, 0.97);
        border: 1px solid rgba(52, 211, 153, 0.55);
        color: #f8fafc; font-size: 12px; line-height: 1.45;
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.75);
      `;
      document.body.appendChild(toast);
    }

    toast.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">
        <strong style="color:#34d399;font-size:12.5px;">${title}</strong>
        <button type="button" onclick="this.closest('#radarLiveToast').style.display='none'" style="background:none;border:none;color:#94a3b8;font-size:13px;cursor:pointer;">✕</button>
      </div>
      <div style="color:#e2e8f0;">${message}</div>
    `;
    toast.style.display = "block";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.display = "none";
    }, 6500);
  };

  function pushSystemNotification(title, bodyText) {
    showRadarToast(title, bodyText, true);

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
     3. KARTU ALARM HARGA & NOTIFIKASI LAYAR KUNCI HP (TAB NEWS)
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
    const card = document.createElement("section");
    card.id = "radarNotificationCard";
    card.className = "glass-panel";
    card.setAttribute("data-section", "trending");
    card.style.marginTop = "12px";
    card.innerHTML = `
      <div class="section-head">
        <h3>🔔 Pemberitahuan & Alarm Harga</h3>
        <button type="button" onclick="showLegalDisclaimerModal(true)" class="copy-sig-btn">⚖️ Info Risiko</button>
      </div>

      <form onsubmit="addRadarPriceAlert(event)" style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="number" step="any" id="radarAlertTargetInput" placeholder="Target harga aset aktif..." required
          style="flex:1;min-height:38px;border-radius:999px;background:rgba(6,9,20,0.88);border:1px solid rgba(129,140,248,0.32);color:#fff;padding:0 12px;font-size:12px;" />
        <button type="submit" style="padding:0 14px;min-height:38px;border-radius:999px;border:none;background:#10b981;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">+ Pasang</button>
      </form>

      <div id="radarActiveAlertsList" style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;font-size:11.5px;"></div>

      <div style="padding-top:10px;border-top:1px solid rgba(129,140,248,0.18);">
        <div style="font-size:11.5px;font-weight:700;color:#93c5fd;margin-bottom:5px;">📲 Alarm Layar Kunci HP (ntfy.sh)</div>
        <div style="display:flex;gap:6px;">
          <input type="text" id="radarNtfyTopicInput" value="${savedTopic}" placeholder="Nama topic ntfy..."
            style="flex:1;min-height:36px;border-radius:999px;background:rgba(6,9,20,0.88);border:1px solid rgba(129,140,248,0.3);color:#fff;padding:0 12px;font-size:11.5px;" />
          <button type="button" onclick="testRadarPhoneNotification()" style="padding:0 12px;min-height:36px;border-radius:999px;border:none;background:#2563eb;color:#fff;font-size:11px;font-weight:800;cursor:pointer;">Tes HP</button>
        </div>
        <div id="radarNtfyHint" style="font-size:10.5px;color:#94a3b8;margin-top:5px;">
          Pasang aplikasi gratis <strong>ntfy</strong> di HP lalu subscribe topic di atas untuk menerima notifikasi saat aplikasi ditutup.
        </div>
      </div>
    `;
    newsSection.insertAdjacentElement("afterend", card);
    renderAlertsList();
  }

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
      cur: state.currency,
      target,
      dir: target >= cur ? "above" : "below",
      triggered: false,
    });
    saveAlerts(list);
    if (inp) inp.value = "";
    renderAlertsList();
    showRadarToast("✅ Alarm Dipasang", `Pemberitahuan akan muncul saat ${state.assetName} menyentuh ${target}.`);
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
      box.innerHTML = `<span style="color:#94a3b8;">Belum ada alarm harga aktif.</span>`;
      return;
    }
    box.innerHTML = active
      .map(
        (a) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(129,140,248,0.2);">
          <span>🔔 <strong>${a.name}</strong> (${a.dir === "above" ? "naik ke" : "turun ke"} ${a.target})</span>
          <button type="button" onclick="removeRadarAlert(${a.id})" style="background:none;border:none;color:#fb7185;font-weight:800;cursor:pointer;">✕</button>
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
      `Notifikasi aktif terhubung ke channel ${topic}.`
    );
    if (hint) {
      hint.innerHTML = `✅ <strong style="color:#34d399;">Terkirim!</strong> Cek notifikasi di HP pada topic <strong>${topic}</strong>.`;
    }
  };

  /* ========================================================================
     4. PEMANTAU OTOMATIS (ALARM HARGA + TP/SL ORDER + LONJAKAN PASAR)
     ======================================================================== */
  function monitorLiveAlertsAndOrders() {
    if (typeof state === "undefined" || !state.lastCandles?.length) return;
    const livePrice = state.lastCandles[state.lastCandles.length - 1].close;
    if (!livePrice || livePrice <= 0) return;

    // A. Cek Alarm Harga Kustom
    const alerts = getAlerts();
    let changed = false;
    for (const al of alerts) {
      if (al.triggered || al.symbol !== state.symbol) continue;
      const hit =
        (al.dir === "above" && livePrice >= al.target) ||
        (al.dir === "below" && livePrice <= al.target);
      if (hit) {
        al.triggered = true;
        changed = true;
        pushSystemNotification(
          `⏰ Alarm Harga: ${al.name}`,
          `Harga telah menyentuh target ${al.target}!`
        );
      }
    }
    if (changed) {
      saveAlerts(alerts);
      renderAlertsList();
    }

    // B. Cek Posisi Order Aktif yang Menyentuh TP atau SL
    try {
      const positions = JSON.parse(localStorage.getItem("radarai_positions_v3") || "[]");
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
          pushSystemNotification(
            `🎯 Target Profit (TP) Tercapai!`,
            `Order ${pos.side} ${pos.name} telah mencapai area Take Profit.`
          );
        } else if (hitSl) {
          notifiedOrderHits.add(pos.id);
          pushSystemNotification(
            `🛡️ Batas Stop Loss (SL) Tersentuh`,
            `Order ${pos.side} ${pos.name} menyentuh area batas risiko.`
          );
        }
      }
    } catch {}
  }

  async function scanMarketSurgeNotifications() {
    const coins = [
      { symbol: "BTCUSDT", label: "Bitcoin (BTC)" },
      { symbol: "SOLUSDT", label: "Solana (SOL)" },
      { symbol: "PAXGUSDT", label: "Emas (XAU/USD)" },
    ];
    for (const c of coins) {
      if (notifiedSurges.has(c.symbol)) continue;
      try {
        const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${c.symbol}`);
        if (!res.ok) continue;
        const d = await res.json();
        const pct = parseFloat(d.priceChangePercent);
        if (Math.abs(pct) >= 3.0) {
          notifiedSurges.add(c.symbol);
          const arah = pct >= 0 ? `melonjak +${pct.toFixed(2)}%` : `turun tajam ${pct.toFixed(2)}%`;
          showRadarToast(
            `🚨 Radar Pergerakan Pasar`,
            `${c.label} ${arah} dalam 24 jam terakhir. Cek analisis & batas aman sebelum entry.`,
            true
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
    setTimeout(scanMarketSurgeNotifications, 4000);
    setInterval(scanMarketSurgeNotifications, 90000);
  });
})();