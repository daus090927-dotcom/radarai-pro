/* ==========================================================================
   RadarAI — notifications.js (Voice Briefing "Halo [Nama]" + Smart Alerts)
   Membacakan saham/koin/emas yang naik atau turun + notifikasi syarat terpenuhi
   ========================================================================== */

(function () {
  const ALERTS_KEY = "radarai_custom_alerts_v4";
  const NTFY_TOPIC_KEY = "radarai_ntfy_topic";
  const AUTO_VOICE_KEY = "radarai_auto_voice_brief_v1";

  const notifiedSignals = new Set();
  const notifiedOrderHits = new Set();

  window.isAutoVoiceBriefEnabled = function () {
    return localStorage.getItem(AUTO_VOICE_KEY) !== "false";
  };

  window.toggleAutoVoiceBrief = function () {
    const next = !window.isAutoVoiceBriefEnabled();
    localStorage.setItem(AUTO_VOICE_KEY, String(next));
    const btn = document.getElementById("toggleAutoVoiceBtn");
    if (btn) {
      btn.textContent = next ? "🔊 Suara Auto ON" : "🔇 Suara Auto OFF";
      btn.style.color = next ? "#facc15" : "#94a3b8";
    }
    if (!next && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    } else if (next && typeof window.speakFullVoiceBriefing === "function") {
      window.speakFullVoiceBriefing();
    }
  };

  // Fungsi Suara Utama: Menyapa "Halo [Nama]" + Kondisi Pasar + Hasil 5 Mesin
  window.speakFullVoiceBriefing = function (customSpokenText = null) {
    if (!("speechSynthesis" in window)) return;
    const userName = (typeof state !== "undefined" && state.userName) || "Trader";
    const dailyPulse = document.getElementById("dailyPersonalGreetingText")?.innerText || "";
    const assetName = (typeof state !== "undefined" && state.assetName) || "pasar aktif";
    const a = typeof state !== "undefined" ? state.analysis : null;

    let spoken = customSpokenText;
    if (!spoken) {
      if (a && a.activeEngineObj) {
        const eng = a.activeEngineObj;
        const advice = eng.readyToEnter
          ? `Syarat terpenuhi ${eng.passedCount} dari ${eng.totalCount}, peluang ${eng.bias === "BUY" ? "naik" : "turun"} terdeteksi.`
          : `Mesin ${eng.name} baru lolos ${eng.passedCount} dari ${eng.totalCount} syarat, disarankan tunggu konfirmasi dulu.`;
        spoken = `${dailyPulse || `Halo ${userName}!`} Untuk ${assetName} saat ini, ${advice}`;
      } else {
        spoken = dailyPulse || `Halo ${userName}! Selamat datang di RadarAI, sistem pemindai pasar otomatis sudah aktif.`;
      }
    }

    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(spoken.replace(/[*#•]/g, ""));
      u.lang = "id-ID";
      u.rate = 1.03;
      window.speechSynthesis.speak(u);
    } catch {}
  };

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

  window.showRadarToast = function (title, message, withVoice = false, targetSymbol = null) {
    playPingSound();
    if (withVoice && window.isAutoVoiceBriefEnabled()) {
      const userName = (typeof state !== "undefined" && state.userName) || "Trader";
      window.speakFullVoiceBriefing(`Halo ${userName}! ${title}. ${message}`);
    }

    let toast = document.getElementById("radarLiveToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "radarLiveToast";
      toast.style.cssText = `
        position: fixed; top: 62px; left: 12px; right: 12px;
        max-width: 430px; margin: 0 auto; z-index: 9999;
        padding: 12px 14px; border-radius: 16px;
        background: rgba(13, 15, 22, 0.98);
        border: 1px solid rgba(250, 204, 21, 0.65);
        color: #f8fafc; font-size: 12px; line-height: 1.45;
        box-shadow: 0 16px 38px rgba(0, 0, 0, 0.85);
      `;
      document.body.appendChild(toast);
    }

    const jumpBtnHtml = targetSymbol
      ? `<button type="button" onclick="jumpToNotifiedSymbol('${targetSymbol}')" style="margin-top:7px;padding:5px 12px;border-radius:999px;border:none;background:#eab308;color:#090a0f;font-size:11px;font-weight:800;">📈 Buka Chart →</button>`
      : "";

    toast.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;gap:8px;">
        <strong style="color:#facc15;font-size:12.5px;">${title}</strong>
        <button type="button" onclick="this.closest('#radarLiveToast').style.display='none'" style="background:none;border:none;color:#94a3b8;font-size:13px;">✕</button>
      </div>
      <div style="color:#e2e8f0;">${message}</div>
      ${jumpBtnHtml}
    `;
    toast.style.display = "block";
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.display = "none";
    }, 8000);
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
        new Notification(title, { body: bodyText, icon: "/favicon.jpg" });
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
     KARTU PANTAUAN & NOTIFIKASI OTOMATIS (DI TAB PASAR / NEWS)
     ======================================================================== */
  function getAlerts() {
    try { return JSON.parse(localStorage.getItem(ALERTS_KEY) || "[]"); } catch { return []; }
  }
  function saveAlerts(list) { localStorage.setItem(ALERTS_KEY, JSON.stringify(list)); }

  function injectNotificationCenterCard() {
    const newsSection = document.querySelector(".trending-strip");
    if (!newsSection || document.getElementById("radarNotificationCard")) return;

    const savedTopic = localStorage.getItem(NTFY_TOPIC_KEY) || "radarai-alert-hp";
    const voiceOn = window.isAutoVoiceBriefEnabled();

    const card = document.createElement("section");
    card.id = "radarNotificationCard";
    card.className = "glass-panel";
    card.setAttribute("data-section", "trending");
    card.innerHTML = `
      <div class="section-head">
        <h3>🔔 Pantauan Otomatis & Kabar Suara</h3>
        <button type="button" id="toggleAutoVoiceBtn" onclick="toggleAutoVoiceBrief()" class="copy-sig-btn" style="color:${voiceOn ? "#facc15" : "#94a3b8"};">
          ${voiceOn ? "🔊 Suara Auto ON" : "🔇 Suara Auto OFF"}
        </button>
      </div>

      <form onsubmit="addRadarPriceAlert(event)" style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="number" step="any" id="radarAlertTargetInput" placeholder="Pasang pantauan target harga aset aktif..." required
          style="flex:1;min-height:38px;border-radius:999px;background:#08090e;border:1px solid rgba(234,179,8,0.3);color:#fff;padding:0 12px;font-size:12px;" />
        <button type="submit" style="padding:0 14px;min-height:38px;border-radius:999px;border:none;background:#eab308;color:#090a0f;font-size:11.5px;font-weight:800;">+ Pantau</button>
      </form>

      <div id="radarActiveAlertsList" style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;font-size:11.5px;"></div>

      <div style="padding-top:10px;border-top:1px solid rgba(234,179,8,0.18);">
        <div style="font-size:11.5px;font-weight:700;color:#facc15;margin-bottom:5px;">📲 Kabar Masuk ke HP (ntfy.sh)</div>
        <div style="display:flex;gap:6px;">
          <input type="text" id="radarNtfyTopicInput" value="${savedTopic}" placeholder="Nama topic ntfy..."
            style="flex:1;min-height:36px;border-radius:999px;background:#08090e;border:1px solid rgba(234,179,8,0.3);color:#fff;padding:0 12px;font-size:11.5px;" />
          <button type="button" onclick="testRadarPhoneNotification()" style="padding:0 12px;min-height:36px;border-radius:999px;border:none;background:#eab308;color:#090a0f;font-size:11px;font-weight:800;">Tes Kabar</button>
        </div>
        <div id="radarNtfyHint" style="font-size:10.5px;color:#94a3b8;margin-top:5px;">
          Pasang aplikasi gratis <strong>ntfy</strong> di Play Store lalu subscribe topic di atas agar kabar syarat terpenuhi masuk ke HP.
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
      target,
      dir: target >= cur ? "above" : "below",
      triggered: false,
    });
    saveAlerts(list);
    if (inp) inp.value = "";
    renderAlertsList();
    showRadarToast("✅ Pantauan Dipasang", `Kabar suara & notifikasi akan muncul saat ${state.assetName} menyentuh ${target}.`);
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
      box.innerHTML = `<span style="color:#94a3b8;">Belum ada pantauan harga khusus.</span>`;
      return;
    }
    box.innerHTML = active
      .map(
        (a) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border-radius:10px;background:#0d0f17;border:1px solid rgba(234,179,8,0.2);">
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

    const userName = (typeof state !== "undefined" && state.userName) || "Trader";
    pushSystemNotification(
      `AnalisMarket • Kabar untuk ${userName}`,
      `Syarat pantauan terpenuhi! Notifikasi suara dan layar kunci HP aktif di channel ${topic}.`
    );
    if (hint) {
      hint.innerHTML = `✅ <strong style="color:#34d399;">Terkirim!</strong> Cek notifikasi di HP pada topic <strong>${topic}</strong>.`;
    }
  };

  function monitorLiveAlertsAndOrders() {
    if (typeof state === "undefined" || !state.lastCandles?.length) return;
    const livePrice = state.lastCandles[state.lastCandles.length - 1].close;
    if (!livePrice || livePrice <= 0) return;

    const alerts = getAlerts();
    let changed = false;
    for (const al of alerts) {
      if (al.triggered || al.symbol !== state.symbol) continue;
      const hit = (al.dir === "above" && livePrice >= al.target) || (al.dir === "below" && livePrice <= al.target);
      if (hit) {
        al.triggered = true;
        changed = true;
        pushSystemNotification(`⏰ Pantauan Tercapai: ${al.name}`, `Harga menyentuh target ${al.target}!`, al.symbol);
      }
    }
    if (changed) {
      saveAlerts(alerts);
      renderAlertsList();
    }

    try {
      const positions = JSON.parse(localStorage.getItem("radarai_positions_v3") || "[]");
      const autoCloseEnabled = document.getElementById("autoTpSlCheck")?.checked !== false;
      for (const pos of positions) {
        if (pos.symbol !== state.symbol || notifiedOrderHits.has(pos.id)) continue;
        const hitTp = (pos.side === "BUY" && livePrice >= pos.tpPrice) || (pos.side === "SELL" && livePrice <= pos.tpPrice);
        const hitSl = (pos.side === "BUY" && livePrice <= pos.slPrice) || (pos.side === "SELL" && livePrice >= pos.slPrice);

        if (hitTp) {
          notifiedOrderHits.add(pos.id);
          if (autoCloseEnabled && typeof window.closeInAppPosition === "function") window.closeInAppPosition(pos.id);
          pushSystemNotification(`🎯 Take Profit Tercapai`, `Order ${pos.side} ${pos.name} mencapai target profit.`);
        } else if (hitSl) {
          notifiedOrderHits.add(pos.id);
          if (autoCloseEnabled && typeof window.closeInAppPosition === "function") window.closeInAppPosition(pos.id);
          pushSystemNotification(`🛡️ Stop Loss Tersentuh`, `Order ${pos.side} ${pos.name} menyentuh batas aman.`);
        }
      }
    } catch {}
  }

  // Pemindai Lintas Pasar Otomatis (Memberi Tahu Saham/Kripto/Emas yang Naik/Turun atau Lolos 8/9 Syarat)
  async function runProactiveMarketScanner() {
    if (typeof fetchUniversalCandles !== "function" || typeof runMarketAnalysis !== "function") return;
    const watchlist = [
      { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", isStock: true, currency: "USD" },
      { symbol: "BTCUSDT", name: "Bitcoin (BTC)", isStock: false, currency: "USD" },
      { symbol: "SOLUSDT", name: "Solana (SOL)", isStock: false, currency: "USD" },
      { symbol: "BBCA.JK", name: "Saham BBCA", isStock: true, currency: "IDR" },
    ];

    for (const item of watchlist) {
      try {
        const data = await fetchUniversalCandles(item.symbol, "1h");
        if (!data || !data.candles || data.candles.length < 22) continue;

        const analysis = runMarketAnalysis(data.candles, item, "Trader");
        const bestEng = analysis.engines?.list?.find((e) => e.readyToEnter);
        const sigKey = `${item.symbol}_${bestEng?.id || "SURGE"}`;

        if (bestEng && !notifiedSignals.has(sigKey)) {
          notifiedSignals.add(sigKey);
          pushSystemNotification(
            `Syarat Terpenuhi (${bestEng.passedCount}/${bestEng.totalCount}) • ${item.name}`,
            `Mesin ${bestEng.name} mendeteksi peluang ${bestEng.bias === "BUY" ? "NAIK" : "TURUN"} di ${bestEng.entryFmt}.`,
            item.symbol
          );
          break;
        }

        if (Math.abs(data.changePct) >= 2.2 && !notifiedSignals.has(`${item.symbol}_MOVE`)) {
          notifiedSignals.add(`${item.symbol}_MOVE`);
          const arah = data.changePct >= 0 ? `naik +${data.changePct}%` : `turun ${data.changePct}%`;
          showRadarToast(`Kabar Pasar • ${item.name}`, `${item.name} hari ini sedang ${arah}. Cek kondisi syarat di chart.`, true, item.symbol);
          break;
        }
      } catch {}
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    injectNotificationCenterCard();
    setInterval(monitorLiveAlertsAndOrders, 2500);
    setTimeout(runProactiveMarketScanner, 7000);
    setInterval(runProactiveMarketScanner, 60000);
  });
})();