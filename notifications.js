/* ==========================================================================
   RadarAI — notifications.js
   Suara Bahasa Indonesia Natural (Anti-Gagap) + Pemberitahuan Ramah Pemula
   ========================================================================== */

(function () {
  const ALERTS_KEY = "radarai_custom_alerts_v4";
  const NTFY_TOPIC_KEY = "radarai_ntfy_topic";
  const AUTO_VOICE_KEY = "radarai_auto_voice_brief_v1";

  const notifiedSignals = new Set();
  let lastAutoVoiceTimestamp = 0;
  let preferredIndoVoice = null;

  function loadIndonesianVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    preferredIndoVoice =
      voices.find((v) => v.lang && v.lang.toLowerCase().includes("id-id") && v.name.toLowerCase().includes("google")) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("id")) ||
      null;
    return preferredIndoVoice;
  }

  if ("speechSynthesis" in window) {
    loadIndonesianVoice();
    window.speechSynthesis.onvoiceschanged = loadIndonesianVoice;
  }

  // Ubah simbol harga, persen, dan singkatan pasar menjadi pelafalan Indonesia yang halus
  window.cleanTextForIndonesianSpeech = function (rawText) {
    let text = String(rawText || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, " dan ");

    // Ganti kode instrumen dengan nama yang enak didengar
    text = text
      .replace(/BTC\/USD\s*\(Bitcoin\)|BTCUSDT|BTC\/USD/gi, "Bitcoin")
      .replace(/ETH\/USD\s*\(Ethereum\)|ETHUSDT|ETH\/USD/gi, "Ethereum")
      .replace(/SOL\/USD\s*\(Solana\)|SOLUSDT|SOL\/USD/gi, "Solana")
      .replace(/XAU\/USD\s*\(Emas Dunia\)|XAUUSD|XAU\/USD|GC=F/gi, "Emas dunia")
      .replace(/XAG\/USD\s*\(Perak Dunia\)|XAGUSD|SI=F/gi, "Perak dunia")
      .replace(/EUR\/USD|EURUSD/gi, "Euro Dolar")
      .replace(/GBP\/USD|GBPUSD/gi, "Poundsterling Dolar")
      .replace(/USD\/JPY|USDJPY/gi, "Dolar Yen")
      .replace(/USD\/IDR|USDIDR/gi, "Dolar Rupiah")
      .replace(/Saham BBCA\s*\(BCA\)|Saham BBCA|BBCA\.JK/gi, "saham Bank BCA")
      .replace(/Saham BBRI|BBRI\.JK/gi, "saham Bank BRI")
      .replace(/Saham TLKM|TLKM\.JK/gi, "saham Telkom")
      .replace(/\bIHSG\b|\^JKSE/gi, "indeks I H S G")
      .replace(/\bNASDAQ\b|\^IXIC/gi, "indeks Nasdaq");

    // Format harga Dolar ($47,840.31 -> 47840 dolar)
    text = text.replace(/\$([0-9,]+)(?:\.([0-9]+))?/g, (_, intPart, decPart) => {
      const cleanInt = intPart.replace(/,/g, "");
      const numVal = parseInt(cleanInt, 10);
      if (numVal >= 100 || !decPart) {
        return `${cleanInt} dolar`;
      }
      const shortDec = decPart.slice(0, 2);
      return `${cleanInt} koma ${shortDec} dolar`;
    });

    // Format harga Rupiah (Rp 9.850 -> 9850 rupiah)
    text = text.replace(/Rp\s*([0-9.]+)/gi, (_, numPart) => {
      const cleanNum = numPart.replace(/\./g, "");
      return `${cleanNum} rupiah`;
    });

    // Format persentase (+6.8% -> naik 6 koma 8 persen)
    text = text.replace(/\(?([+-]?)(\d+)[.,](\d+)%\)?/g, (_, sign, d1, d2) => {
      const prefix = sign === "+" ? "naik " : sign === "-" ? "turun " : "";
      return `${prefix}${d1} koma ${d2} persen`;
    });
    text = text.replace(/\(?([+-]?)(\d+)%\)?/g, (_, sign, d1) => {
      const prefix = sign === "+" ? "naik " : sign === "-" ? "turun " : "";
      return `${prefix}${d1} persen`;
    });

    // Ganti singkatan teknikal dengan bahasa manusia
    text = text
      .replace(/\bR:R\b|\bRR\b/gi, "rasio untung banding rugi")
      .replace(/\bSL\b/g, "batas aman rugi")
      .replace(/\bTP\b/g, "target untung")
      .replace(/\bSNR\b/gi, "batas atas dan bawah")
      .replace(/\bSMC\b/gi, "arus dana besar")
      .replace(/\bEMA\s*200\b/gi, "tren jangka panjang");

    // Bersihkan tanda baca dan emoji yang bikin suara tersendat
    text = text
      .replace(/[()•→↗↘|*_#[\]🔔📊📈📉⚠️✅❌🎯🛡️💡👋]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return text;
  };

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
      window.speakFullVoiceBriefing(null, true);
    }
  };

  // Fungsi Suara Utama: Jelas, Tenang & Tidak Bertabrakan
  window.speakFullVoiceBriefing = function (customSpokenText = null, userInitiated = true) {
    if (!("speechSynthesis" in window)) return;

    const now = Date.now();
    // Jika dipicu otomatis di latar belakang, beri jeda minimal 18 detik & jangan potong suara yang sedang bicara
    if (!userInitiated) {
      if (!window.isAutoVoiceBriefEnabled()) return;
      if (window.speechSynthesis.speaking) return;
      if (now - lastAutoVoiceTimestamp < 18000) return;
    }
    lastAutoVoiceTimestamp = now;

    const userName = (typeof state !== "undefined" && state.userName) || "Trader";
    const honestCardText = document.getElementById("detailedHonestVerdictText")?.innerText || "";
    const dailyPulseText = document.getElementById("dailyPersonalGreetingText")?.innerText || "";

    const raw =
      customSpokenText ||
      honestCardText ||
      dailyPulseText ||
      `Halo ${userName}! Selamat datang di RadarAI. Aplikasi siap membantu memantau harga pasar untuk kamu.`;

    const cleanSpeech = window.cleanTextForIndonesianSpeech(raw);
    if (!cleanSpeech) return;

    try {
      window.speechSynthesis.cancel();
      const voice = preferredIndoVoice || loadIndonesianVoice();
      const utterance = new SpeechSynthesisUtterance(cleanSpeech);
      utterance.lang = "id-ID";
      if (voice) utterance.voice = voice;
      utterance.rate = 0.96; // Tempo tenang & jelas didengar pemula
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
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
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.38);
    } catch {}
  }

  window.showRadarToast = function (title, message, withVoice = false, targetSymbol = null) {
    playPingSound();
    if (withVoice && window.isAutoVoiceBriefEnabled()) {
      window.speakFullVoiceBriefing(message, false);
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
      ? `<button type="button" onclick="jumpToNotifiedSymbol('${targetSymbol}')" style="margin-top:8px;padding:6px 13px;border-radius:999px;border:none;background:#eab308;color:#090a0f;font-size:11px;font-weight:800;">📈 Lihat Grafik & Rencana →</button>`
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
    }, 9500);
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
        new Notification(title, { body: bodyText.replace(/<[^>]+>/g, " "), icon: "/favicon.jpg" });
      } catch {}
    }

    const topic = localStorage.getItem(NTFY_TOPIC_KEY);
    if (topic) {
      fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: { Title: title.replace(/[^\x20-\x7E]/g, ""), Priority: "high" },
        body: bodyText.replace(/<[^>]+>/g, " "),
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
    const userName = state.userName || "Trader";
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
    showRadarToast(
      "🔔 Pantauan Harga Dipasang",
      `Halo <strong>${userName}</strong>, aplikasi akan memberi tahu kamu lewat suara dan notifikasi saat harga <strong>${state.assetName}</strong> menyentuh angka <strong>${target}</strong>.`
    );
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
          <span><strong>${a.name}</strong> (${a.dir === "above" ? "jika naik ke" : "jika turun ke"} ${a.target})</span>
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
    const clearMsg = `Halo <strong>${userName}</strong>! Tes pemberitahuan berhasil. Aplikasi akan memberi kabar jelas dan membacakan kondisi pasar saat ada peluang aman untuk masuk.`;

    pushSystemNotification(`🔔 Kabar Pasar untuk ${userName}`, clearMsg);
    if (hint) {
      hint.innerHTML = `✅ Terkirim! Cek notifikasi HP pada topic <strong>${topic}</strong>.`;
    }
  };

  function monitorLiveAlerts() {
    if (typeof state === "undefined" || !state.lastCandles?.length) return;
    const livePrice = state.lastCandles[state.lastCandles.length - 1].close;
    if (!livePrice || livePrice <= 0) return;
    const userName = state.userName || "Trader";

    const alerts = getAlerts();
    let changed = false;
    for (const al of alerts) {
      if (al.triggered || al.symbol !== state.symbol) continue;
      const hit = (al.dir === "above" && livePrice >= al.target) || (al.dir === "below" && livePrice <= al.target);
      if (hit) {
        al.triggered = true;
        changed = true;
        pushSystemNotification(
          `⏰ Target Harga Tercapai`,
          `Halo <strong>${userName}</strong>, harga <strong>${al.name}</strong> sudah menyentuh target pantauan kamu di angka <strong>${al.target}</strong>. Silakan cek grafiknya sekarang.`,
          al.symbol
        );
      }
    }
    if (changed) {
      saveAlerts(alerts);
      renderAlertsList();
    }
  }

  // Pemindai Otomatis dengan Bahasa Pemula yang Sangat Jelas
  async function runProactiveMarketScanner() {
    if (typeof fetchUniversalCandles !== "function" || typeof runMarketAnalysis !== "function") return;
    const userName = (typeof state !== "undefined" && state.userName) || "Trader";
    const watchlist = [
      { symbol: "BTCUSDT", name: "Bitcoin", isStock: false, currency: "USD" },
      { symbol: "GC=F", name: "Emas Dunia", isStock: true, currency: "USD" },
      { symbol: "BBCA.JK", name: "Saham Bank BCA", isStock: true, currency: "IDR" },
      { symbol: "SOLUSDT", name: "Solana", isStock: false, currency: "USD" },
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
          const aksiPemula =
            bestEng.bias === "BUY"
              ? `mulai ada dorongan <strong>NAIK</strong> dan syarat aman sudah terpenuhi (${bestEng.passedCount} dari ${bestEng.totalCount} syarat lolos).`
              : `tekanan jual sedang kuat dan harga cenderung <strong>TURUN</strong>.`;
          const beginnerAlertMsg = `Halo <strong>${userName}</strong>! Kabar dari <strong>${item.name}</strong>: saat ini ${aksiPemula} Area beli di <strong>${bestEng.entryFmt}</strong>, target untung <strong>${bestEng.tpFmt}</strong>, dan batas aman rugi di <strong>${bestEng.slFmt}</strong>.`;
          pushSystemNotification(`🔔 Peluang Terbaca • ${item.name}`, beginnerAlertMsg, item.symbol);
          break;
        }

        if (Math.abs(data.changePct) >= 2.0 && !notifiedSignals.has(`${item.symbol}_MOVE`)) {
          notifiedSignals.add(`${item.symbol}_MOVE`);
          const arah =
            data.changePct >= 0
              ? `sedang naik cukup tinggi (+${data.changePct.toFixed(1)}%)`
              : `sedang turun cukup dalam (${data.changePct.toFixed(1)}%)`;
          showRadarToast(
            `🔔 Kabar Pasar untuk ${userName}`,
            `Halo <strong>${userName}</strong>, harga <strong>${item.name}</strong> hari ini ${arah}. Buka grafiknya dulu untuk melihat apakah masih aman untuk masuk atau sebaiknya menunggu.`,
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
    setTimeout(runProactiveMarketScanner, 12000);
    setInterval(runProactiveMarketScanner, 75000);
  });
})();