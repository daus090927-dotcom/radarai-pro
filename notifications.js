/* ==========================================================================
   RadarAI — notifications.js (Voice Briefing + Detailed Honest Alert + ntfy)
   ========================================================================== */

(function () {
  const ALERTS_KEY = "radarai_custom_alerts_v4";
  const NTFY_TOPIC_KEY = "radarai_ntfy_topic";
  const AUTO_VOICE_KEY = "radarai_auto_voice_brief_v1";
  const notifiedSignals = new Set();

  window.isAutoVoiceBriefEnabled = function () {
    return localStorage.getItem(AUTO_VOICE_KEY) !== "false";
  };

  window.toggleAutoVoiceBrief = function () {
    const next = !window.isAutoVoiceBriefEnabled();
    localStorage.setItem(AUTO_VOICE_KEY, String(next));
    const btn = document.getElementById("toggleAutoVoiceBtn");
    if (btn) {
      btn.textContent = next ? "🔊 Suara Auto: AKTIF" : "🔇 Suara Auto: MATI";
      btn.style.color = next ? "#facc15" : "#94a3b8";
    }
    if (!next && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    } else if (next) {
      window.speakFullVoiceBriefing();
    }
  };

  // Membacakan ringkasan lengkap ("Halo [Nama], per [Hari, Tanggal] struktur ...")
  window.speakFullVoiceBriefing = function (customSpokenText = null) {
    if (!("speechSynthesis" in window)) return;
    const userName = (typeof state !== "undefined" && state.userName) || "Trader";
    const honestText = document.getElementById("detailedHonestVerdictText")?.innerText || "";
    const dailyPulse = document.getElementById("dailyPersonalGreetingText")?.innerText || "";

    let spoken = customSpokenText || honestText || dailyPulse || `Halo ${userName}! Pemindai pasar RadarAI aktif.`;
    spoken = spoken.replace(/[*#•]/g, "").replace(/R:R/g, "Risk Reward");

    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(spoken);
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
      window.speakFullVoiceBriefing(message);
    }

    let toast = document.getElementById("radarLiveToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "radarLiveToast";
      toast.style.cssText = `
        position: fixed; top: 62px; left: 12px; right: 12px;
        max-width: 440px; margin: 0 auto; z-index: 9999;
        padding: 13px 15px; border-radius: 16px;
        background: rgba(13, 15, 22, 0.98);
        border: 1px solid rgba(250, 204, 21, 0.65);
        color: #f8fafc; font-size: 12px; line-height: 1.5;
        box-shadow: 0 16px 38px rgba(0, 0, 0, 0.85);
      `;
      document.body.appendChild(toast);
    }

    const jumpBtnHtml = targetSymbol
      ? `<button type="button" onclick="jumpToNotifiedSymbol('${targetSymbol}')" style="margin-top:8px;padding:5px 12px;border-radius:999px;border:none;background:#eab308;color:#090a0f;font-size:11px;font-weight:800;">📈 Buka Chart →</button>`
      : "";

    toast.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:8px;">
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
    }, 9000);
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
        new Notification(title, { body: bodyText.replace(/<[^>]+>/g, ""), icon: "/favicon.jpg" });
      } catch {}
    }

    const topic = localStorage.getItem(NTFY_TOPIC_KEY);
    if (topic) {
      fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: { Title: title.replace(/[^\x20-\x7E]/g, ""), Priority: "high" },
        body: bodyText.replace(/<[^>]+>/g, ""),
      }).catch(() => {});
    }
  }

  function getAlerts() {
    try { return JSON.parse(localStorage.getItem(ALERTS_KEY) || "[]"); } catch { return []; }
  }
  function saveAlerts(list) { localStorage.setItem(ALERTS_KEY, JSON.stringify(list)); }

  window.addRadarPriceAlert = function (e) {
    e.preventDefault();
    if (typeof state === "undefined" || !state.lastCandles?.length) return;
    const inp = document.getElementById("radarAlertTargetInput");
    const target = parseFloat(inp?.value || "0");
    if (!target || target <= 0) return;

    const cur = state.lastCandles[state.lastCandles.length - 1].close;
    const list = getAlerts();
    if (list.length >= 10) list.pop();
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
    showRadarToast("🔔 Pantauan Baru Aktif", `Kabar suara & notifikasi akan masuk saat ${state.assetName} menyentuh ${target}.`);
  };

  window.removeRadarAlert = function (id) {
    saveAlerts(getAlerts().filter((a) => a.id !== id));
    renderAlertsList();
  };

  function renderAlertsList() {
    const box = document.getElementById("radarActiveAlertsList");
    const countLabel = document.getElementById("homePantauanCountText");
    const active = getAlerts().filter((a) => !a.triggered);
    if (countLabel) countLabel.textContent = `${active.length} dari 10 slot`;
    if (!box) return;
    if (!active.length) {
      box.innerHTML = `<span style="color:#94a3b8;">Belum ada pantauan harga khusus (maksimal 10 pantauan).</span>`;
      return;
    }
    box.innerHTML = active
      .map(
        (a) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-radius:10px;background:#0d0f17;border:1px solid rgba(234,179,8,0.2);">
          <span><strong>${a.name}</strong> (${a.dir === "above" ? "naik ke" : "turun ke"} ${a.target})</span>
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
    const sampleMsg =
      document.getElementById("detailedHonestVerdictText")?.innerHTML ||
      `Halo <strong>${userName}</strong>, pemberitahuan suara & notifikasi HP aktif terhubung ke channel ${topic}.`;

    pushSystemNotification(`🔔 Kabar Analisis untuk ${userName}`, sampleMsg);
    if (hint) {
      hint.innerHTML = `✅ Terkirim! Cek notifikasi HP pada topic <strong>${topic}</strong>.`;
    }
  };

  function monitorLiveAlerts() {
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
  }

  async function runProactiveMarketScanner() {
    if (typeof fetchUniversalCandles !== "function" || typeof runMarketAnalysis !== "function") return;
    const userName = (typeof state !== "undefined" && state.userName) || "Trader";
    const watchlist = [
      { symbol: "BTCUSDT", name: "BTC/USD (Bitcoin)", isStock: false, currency: "USD" },
      { symbol: "GC=F", name: "XAU/USD (Emas Dunia)", isStock: true, currency: "USD" },
      { symbol: "BBCA.JK", name: "Saham BBCA (BCA)", isStock: true, currency: "IDR" },
      { symbol: "SOLUSDT", name: "SOL/USD (Solana)", isStock: false, currency: "USD" },
    ];

    for (const item of watchlist) {
      try {
        const data = await fetchUniversalCandles(item.symbol, "1h");
        if (!data || !data.candles || data.candles.length < 22) continue;

        const analysis = runMarketAnalysis(data.candles, item, userName);
        const bestEng = analysis.engines?.list?.find((e) => e.readyToEnter);
        const sigKey = `${item.symbol}_${bestEng?.id || "SURGE"}`;

        if (bestEng && !notifiedSignals.has(sigKey)) {
          notifiedSignals.add(sigKey);
          const todayStr = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
          const detailedMsg = `Halo <strong>${userName}</strong>, per ${todayStr} struktur <strong>${item.name}</strong> mendukung <strong>${bestEng.bias === "BUY" ? "BELI TERUKUR" : "JUAL TERUKUR"}</strong> di area <strong>${bestEng.entryFmt}</strong> (R:R ${bestEng.rr}:1). Target untung di <strong>${bestEng.tpFmt}</strong>, dan wajib batasi rugi di <strong>${bestEng.slFmt}</strong>. Analisis ini berbasis data real-time, bukan jaminan profit.`;
          pushSystemNotification(`🔔 Peluang ${bestEng.bias} • ${item.name}`, detailedMsg, item.symbol);
          break;
        }

        if (Math.abs(data.changePct) >= 2.0 && !notifiedSignals.has(`${item.symbol}_MOVE`)) {
          notifiedSignals.add(`${item.symbol}_MOVE`);
          const arah = data.changePct >= 0 ? `naik +${data.changePct}%` : `turun ${data.changePct}%`;
          showRadarToast(
            `🔔 Kabar Pasar untuk ${userName}`,
            `Halo <strong>${userName}</strong>, <strong>${item.name}</strong> hari ini sedang <strong>${arah}</strong>. Cek level Entry, SL, dan TP di chart.`,
            true,
            item.symbol
          );
          break;
        }
      } catch {}
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    const savedTopic = localStorage.getItem(NTFY_TOPIC_KEY) || "radarai-alert-hp";
    const topicInp = document.getElementById("radarNtfyTopicInput");
    if (topicInp) topicInp.value = savedTopic;

    renderAlertsList();
    setInterval(monitorLiveAlerts, 2500);
    setTimeout(runProactiveMarketScanner, 6000);
    setInterval(runProactiveMarketScanner, 60000);
  });
})();