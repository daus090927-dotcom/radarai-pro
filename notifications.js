// =========================================================================
// NOTIFICATIONS.JS — Pemberitahuan Akurat & Jujur (Toast, Suara, Browser, ntfy)
// =========================================================================

const RADAR_ALERTS_KEY = "radarai_price_alerts_v2";
const RADAR_GAIN_CFG_KEY = "radarai_gain_threshold_v2";
const RADAR_AUTO_VOICE_KEY = "radarai_auto_voice_v2";
const RADAR_NTFY_TOPIC_KEY = "radarai_ntfy_topic_v2";
const RADAR_MOVE_COOLDOWN_KEY = "radarai_move_cooldown_v2";

function escNotifHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[ch] || ch;
  });
}

function getMoveCooldownMap() {
  try {
    const obj = JSON.parse(localStorage.getItem(RADAR_MOVE_COOLDOWN_KEY) || "{}");
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function saveMoveCooldownMap(map) {
  try {
    localStorage.setItem(RADAR_MOVE_COOLDOWN_KEY, JSON.stringify(map));
  } catch {}
}

function getAccurateStampWib() {
  if (typeof window.getAccurateWibDateParts === "function") {
    return window.getAccurateWibDateParts();
  }
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  const hari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][now.getUTCDay()];
  const bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][now.getUTCMonth()];
  const pad = (n) => String(n).padStart(2, "0");
  const fullBadge = `${hari}, ${now.getUTCDate()} ${bulan} ${now.getUTCFullYear()} • ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())} WIB`;
  return {
    dayName: hari,
    longDate: `${hari}, ${now.getUTCDate()} ${bulan} ${now.getUTCFullYear()}`,
    timeHm: `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())} WIB`,
    fullBadge,
  };
}

function formatNotifPrice(val, currency) {
  if (typeof fmtPrice === "function") return fmtPrice(val, false, currency, "");
  if (typeof formatAssetPrice === "function") return formatAssetPrice(val, currency);
  return String(val);
}

function getGainThresholdConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(RADAR_GAIN_CFG_KEY) || "null");
    if (saved && saved.stock > 0) return saved;
  } catch {}
  return { preset: "sensitif", stock: 0.5, commodity: 0.3, crypto: 1.0 };
}

window.getGainThresholdConfig = getGainThresholdConfig;
window.getGainAlertThresholds = function () {
  const c = getGainThresholdConfig();
  return { ...c, forex: c.commodity };
};

function saveGainThresholdConfig(cfg) {
  localStorage.setItem(RADAR_GAIN_CFG_KEY, JSON.stringify(cfg));
  if (typeof window.__resetRisingScannerCache === "function") {
    window.__resetRisingScannerCache();
  }
  const sumEl = document.getElementById("activeGainThresholdSummary");
  if (sumEl) {
    sumEl.innerHTML = `Aktif: Saham <strong>+${cfg.stock}%</strong> • Emas/Forex <strong>+${cfg.commodity}%</strong> • Kripto <strong>+${cfg.crypto}%</strong>`;
  }
}

window.applyGainThresholdPreset = function (presetKey, btnEl) {
  document.querySelectorAll("#gainPresetButtonsRow button").forEach((b) => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");

  const map = {
    scalping: { preset: "scalping", stock: 0.25, commodity: 0.15, crypto: 0.5 },
    sensitif: { preset: "sensitif", stock: 0.5, commodity: 0.3, crypto: 1.0 },
    standar: { preset: "standar", stock: 1.5, commodity: 0.8, crypto: 2.5 },
  };
  const cfg = map[presetKey] || map.sensitif;
  saveGainThresholdConfig(cfg);

  const wib = getAccurateStampWib();
  window.showRadarToast(
    "🎯 Batas Notifikasi Diperbarui",
    `<span style="display:block;font-size:10px;color:#facc15;margin-bottom:2px;">📅 ${escNotifHtml(wib.fullBadge)}</span>
     Notifikasi otomatis akan aktif jika Saham bergerak <strong>±${cfg.stock}%</strong>, Emas/Forex <strong>±${cfg.commodity}%</strong>, atau Kripto <strong>±${cfg.crypto}%</strong>.`
  );
};

window.saveCustomGainThreshold = function (e) {
  if (e) e.preventDefault();
  const inp = document.getElementById("customGainPercentInput");
  const val = parseFloat(inp?.value || "0");
  if (!Number.isFinite(val) || val <= 0 || val > 50) return;

  const cfg = { preset: "custom", stock: val, commodity: +(val * 0.6).toFixed(2), crypto: +(val * 1.5).toFixed(2) };
  saveGainThresholdConfig(cfg);
  inp.value = "";

  const wib = getAccurateStampWib();
  window.showRadarToast(
    "✅ Persen Kustom Tersimpan",
    `<span style="display:block;font-size:10px;color:#facc15;margin-bottom:2px;">📅 ${escNotifHtml(wib.fullBadge)}</span>
     Batas minimal pergerakan notifikasi diatur ke <strong>±${val}%</strong>.`
  );
};

// =========================================================================
// 1. TOAST NOTIFIKASI LAYAR (ANTI-HILANG 1ms & AMAN XSS)
// =========================================================================
window.showRadarToast = function (title, htmlBody, durationMs = 5500) {
  const safeDuration = typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 1500 ? durationMs : 5500;

  let host = document.getElementById("radarToastContainer");
  if (!host) {
    host = document.createElement("div");
    host.id = "radarToastContainer";
    host.style.cssText =
      "position:fixed;top:64px;right:14px;z-index:99999;display:flex;flex-direction:column;gap:8px;max-width:340px;width:calc(100vw - 28px);pointer-events:none;";
    document.body.appendChild(host);
  }

  // Batasi maksimal 3 toast sekaligus agar layar HP tidak tertutup penuh
  while (host.children.length >= 3) {
    host.removeChild(host.firstChild);
  }

  const wib = getAccurateStampWib();
  const card = document.createElement("div");
  card.style.cssText =
    "pointer-events:auto;padding:12px 14px;border-radius:14px;background:rgba(11,13,20,0.96);border:1px solid rgba(250,204,21,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.65);color:#f8fafc;font-size:12px;line-height:1.45;backdrop-filter:blur(12px);";

  const hasDateAlready = String(htmlBody).includes("📅");
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px;">
      <strong style="color:#facc15;font-size:12.5px;">${escNotifHtml(title)}</strong>
      <button type="button" onclick="this.parentElement.parentElement.remove()" style="background:none;border:none;color:#94a3b8;font-size:13px;cursor:pointer;padding:0;">✕</button>
    </div>
    ${hasDateAlready ? "" : `<div style="font-size:10px;color:#38bdf8;font-weight:700;margin-bottom:4px;">📅 ${escNotifHtml(wib.fullBadge)}</div>`}
    <div style="color:#e2e8f0;">${htmlBody}</div>
  `;

  host.appendChild(card);
  setTimeout(() => {
    if (card.parentElement) card.remove();
  }, safeDuration);
};

// =========================================================================
// 2. ASISTEN SUARA BAHASA INDONESIA
// =========================================================================
window.isAutoVoiceBriefEnabled = function () {
  const val = localStorage.getItem(RADAR_AUTO_VOICE_KEY);
  return val === null ? true : val === "true";
};

window.toggleAutoVoiceBrief = function () {
  const next = !window.isAutoVoiceBriefEnabled();
  localStorage.setItem(RADAR_AUTO_VOICE_KEY, String(next));
  const btn = document.getElementById("toggleAutoVoiceBtn");
  if (btn) {
    btn.textContent = next ? "🔊 Suara Auto: AKTIF" : "🔇 Suara Auto: MATI";
    btn.style.color = next ? "#facc15" : "#94a3b8";
  }
  const wib = getAccurateStampWib();
  window.showRadarToast(
    next ? "🔊 Kabar Suara Diaktifkan" : "🔇 Kabar Suara Dimatikan",
    `<span style="display:block;font-size:10px;color:#38bdf8;margin-bottom:2px;">📅 ${escNotifHtml(wib.fullBadge)}</span>
     Pembacaan kabar pasar otomatis ${next ? "aktif menyapa kamu" : "dinonaktifkan sementara"}.`
  );
};

window.speakFullVoiceBriefing = function (customText = null, forceSpeak = false) {
  if (!("speechSynthesis" in window)) return;
  if (!forceSpeak && !window.isAutoVoiceBriefEnabled()) return;

  window.speechSynthesis.cancel();

  const wib = getAccurateStampWib();
  const user = typeof state !== "undefined" && state.userName ? state.userName : "Trader";
  let textToSpeak = customText;

  if (!textToSpeak) {
    const asset = typeof state !== "undefined" ? state.assetName : "aset aktif";
    const tf = typeof state !== "undefined" ? state.timeframe : "";
    const priceEl = document.getElementById("livePrice");
    const chgEl = document.getElementById("priceChange");
    const priceStr = priceEl ? priceEl.textContent : "";
    const chgStr = chgEl ? chgEl.textContent : "0 persen";
    const chgLabel = tf === "1d" ? "perubahan harian" : `perubahan timeframe ${tf || "aktif"}`;
    const a = typeof state !== "undefined" ? state.analysis : null;
    const ml = window.mlState?.lastPrediction;

    const mlNote = ml
      ? `Simulasi statistik menunjukkan peluang naik ${ml.bullProb} persen dan peluang turun ${ml.bearProb} persen.`
      : "";
    const syaratNote = a?.activeEngineObj
      ? `Status rencana saat ini ${a.activeEngineObj.passedCount} dari ${a.activeEngineObj.totalCount} syarat terukur terpenuhi.`
      : "";

    textToSpeak = `Halo ${user}. Laporan pasar hari ${wib.longDate} pukul ${wib.timeHm}. Untuk ${asset}, harga saat ini ${priceStr} dengan ${chgLabel} ${chgStr}. ${syaratNote} ${mlNote}`;
  }

  const cleanSpeech = String(textToSpeak)
    .replace(/<[^>]*>/g, " ")
    .replace(/[•|↗|⚡|🤖|👁️|🛡️|📅|🟢|🔴|🟡]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const utter = new SpeechSynthesisUtterance(cleanSpeech);
  utter.lang = "id-ID";
  utter.rate = 1.02;
  utter.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const idVoice = voices.find((v) => v.lang && v.lang.toLowerCase().includes("id"));
  if (idVoice) utter.voice = idVoice;

  window.speechSynthesis.speak(utter);
};

// =========================================================================
// 3. NOTIFIKASI KE HP (NTFY.SH) & BROWSER NOTIFICATION API (JUJUR STATUS)
// =========================================================================
function getConfiguredNtfyTopic() {
  const topicInp = document.getElementById("radarNtfyTopicInput");
  const raw = String(topicInp?.value || localStorage.getItem(RADAR_NTFY_TOPIC_KEY) || "").trim();
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
  if (clean && clean !== "radarai-alert-hp") return clean;
  return "";
}

async function pushExternalPhoneAndBrowserNotif(title, plainBody) {
  const wib = getAccurateStampWib();
  const fullMessage = `📅 ${wib.fullBadge}\n${plainBody}`;
  const result = { browserSent: false, ntfyStatus: "skipped" };

  if ("Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(title, { body: fullMessage, icon: "/favicon.jpg" });
      result.browserSent = true;
    } catch {}
  }

  const topic = getConfiguredNtfyTopic();
  if (topic) {
    localStorage.setItem(RADAR_NTFY_TOPIC_KEY, topic);
    try {
      const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: {
          Title: title.replace(/[^\x20-\x7E]/g, "").trim() || "RadarAI Alert",
          Priority: "high",
        },
        body: fullMessage,
      });
      result.ntfyStatus = res.ok ? "ok" : `http_${res.status}`;
    } catch {
      result.ntfyStatus = "error";
    }
  }
  return result;
}

window.testRadarPhoneNotification = async function () {
  if ("Notification" in window && Notification.permission === "default") {
    await Notification.requestPermission().catch(() => {});
  }

  const wib = getAccurateStampWib();
  const asset = typeof state !== "undefined" ? state.assetName : "aset aktif";
  const priceTxt = document.getElementById("livePrice")?.textContent || "-";
  const chgTxt = document.getElementById("priceChange")?.textContent || "0.00%";
  const ml = window.mlState?.lastPrediction;
  const mlStr = ml ? ` | Statistik: Naik ${ml.bullProb}% vs Turun ${ml.bearProb}%` : "";

  const bodyMsg = `Pantauan ${asset}: Harga ${priceTxt} (${chgTxt})${mlStr}.`;
  const sendRes = await pushExternalPhoneAndBrowserNotif(`RadarAI: ${asset}`, bodyMsg);

  const browserText = sendRes.browserSent ? "Browser: terkirim" : "Browser: belum diizinkan";
  const ntfyText =
    sendRes.ntfyStatus === "ok"
      ? "ntfy.sh: terkirim"
      : sendRes.ntfyStatus === "skipped"
      ? "ntfy.sh: isi nama topic unik milikmu dulu (jangan pakai nama umum publik)"
      : `ntfy.sh: gagal (${sendRes.ntfyStatus})`;

  window.showRadarToast(
    `🔔 Hasil Tes Notifikasi • ${asset}`,
    `<span style="display:block;font-size:10.5px;color:#facc15;font-weight:700;margin-bottom:3px;">📅 ${escNotifHtml(wib.fullBadge)}</span>
     ${escNotifHtml(bodyMsg)}<br/>
     <span style="display:block;font-size:10.5px;color:#38bdf8;margin-top:4px;">${escNotifHtml(browserText)} • ${escNotifHtml(ntfyText)}</span>`,
    7000
  );
  window.speakFullVoiceBriefing(
    `Tes notifikasi layar selesai pada ${wib.longDate} pukul ${wib.timeHm}. Harga ${asset} saat ini ${priceTxt}.`,
    true
  );
};

// =========================================================================
// 4. TARGET HARGA MANUAL & PEMANTAU PERGERAKAN OTOMATIS (ANTI-SPAM)
// =========================================================================
function getSavedPriceAlerts() {
  try {
    const arr = JSON.parse(localStorage.getItem(RADAR_ALERTS_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function savePriceAlerts(list) {
  localStorage.setItem(RADAR_ALERTS_KEY, JSON.stringify(list.slice(0, 10)));
  renderRadarPriceAlertsList();
}

window.addRadarPriceAlert = function (e) {
  if (e) e.preventDefault();
  const inp = document.getElementById("radarAlertTargetInput");
  const targetVal = parseFloat(inp?.value || "0");
  if (!Number.isFinite(targetVal) || targetVal <= 0) return;

  const currentLast =
    typeof state !== "undefined" && state.lastCandles?.length
      ? state.lastCandles[state.lastCandles.length - 1].close
      : targetVal;

  const direction = targetVal >= currentLast ? "above" : "below";
  const wib = getAccurateStampWib();
  const list = getSavedPriceAlerts();

  list.push({
    symbol: typeof state !== "undefined" ? state.symbol : "BTCUSDT",
    assetName: typeof state !== "undefined" ? state.assetName : "BTC/USD",
    currency: typeof state !== "undefined" ? state.currency : "USD",
    targetPrice: targetVal,
    direction,
    createdAtWib: wib.fullBadge,
    triggered: false,
  });

  savePriceAlerts(list);
  inp.value = "";

  window.showRadarToast(
    "🎯 Target Pantauan Dipasang",
    `<span style="display:block;font-size:10px;color:#38bdf8;margin-bottom:2px;">📅 ${escNotifHtml(wib.fullBadge)}</span>
     Akan memberi tahu saat halaman terbuka jika <strong>${escNotifHtml(state.assetName)}</strong> menyentuh ${direction === "above" ? "atas" : "bawah"} <strong>${escNotifHtml(formatNotifPrice(targetVal, state.currency))}</strong>.`
  );
};

window.removeRadarPriceAlert = function (idx) {
  const list = getSavedPriceAlerts();
  list.splice(idx, 1);
  savePriceAlerts(list);
};

function renderRadarPriceAlertsList() {
  const box = document.getElementById("radarActiveAlertsList");
  const countBadge = document.getElementById("homePantauanCountText");
  const list = getSavedPriceAlerts();

  if (countBadge) countBadge.textContent = `${list.length} dari 10 slot`;
  if (!box) return;

  if (!list.length) {
    box.innerHTML = `<div style="font-size:11px;color:#94a3b8;">Belum ada target harga terpasang. Masukkan angka target di atas (berjalan saat web terbuka).</div>`;
    return;
  }

  box.innerHTML = list
    .map(
      (item, idx) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#0a0b10;border:1px solid rgba(234,179,8,0.2);">
        <div>
          <strong style="color:#fff;font-size:11.5px;">${escNotifHtml(item.assetName)} • ${item.direction === "above" ? "Naik ≥" : "Turun ≤"} ${escNotifHtml(formatNotifPrice(item.targetPrice, item.currency))} ${item.triggered ? "(Tercapai)" : ""}</strong>
          <span style="display:block;font-size:9.5px;color:#94a3b8;">Dipasang: ${escNotifHtml(item.createdAtWib || "-")}</span>
        </div>
        <button type="button" onclick="removeRadarPriceAlert(${idx})" style="background:none;border:none;color:#fb7185;font-size:12px;font-weight:800;cursor:pointer;">Hapus</button>
      </div>`
    )
    .join("");
}

function getCurrentPriceForAlert(symbol, boardRows) {
  const match = boardRows.find((r) => r.symbol === symbol);
  if (match && match.price > 0) return match.price;
  if (typeof state !== "undefined" && state.symbol === symbol && state.lastCandles?.length) {
    return state.lastCandles[state.lastCandles.length - 1].close;
  }
  return 0;
}

function monitorLiveAlertsAndAccurateMoves() {
  if (document.hidden) return;
  const rows = typeof window.getLatestBoardQuotes === "function" ? window.getLatestBoardQuotes() : [];

  const wib = getAccurateStampWib();
  const cfg = getGainThresholdConfig();
  const alerts = getSavedPriceAlerts();
  let alertsUpdated = false;

  // 1. Cek target harga manual (board + aset hasil pencarian yang sedang dibuka)
  for (const al of alerts) {
    if (al.triggered) continue;
    const livePrice = getCurrentPriceForAlert(al.symbol, rows);
    if (!livePrice || livePrice <= 0) continue;

    const hit =
      (al.direction === "above" && livePrice >= al.targetPrice) ||
      (al.direction === "below" && livePrice <= al.targetPrice);

    if (hit) {
      al.triggered = true;
      alertsUpdated = true;
      const msg = `${al.assetName} mencapai target ${formatNotifPrice(al.targetPrice, al.currency)} (harga terakhir: ${formatNotifPrice(livePrice, al.currency)}).`;
      window.showRadarToast(`🚨 Target Tercapai: ${al.assetName}`, escNotifHtml(msg), 8000);
      window.speakFullVoiceBriefing(`Perhatian, pada ${wib.longDate} pukul ${wib.timeHm}, ${msg}`, false);
      pushExternalPhoneAndBrowserNotif(`Target Tercapai: ${al.assetName}`, msg);
    }
  }
  if (alertsUpdated) savePriceAlerts(alerts);

  if (!rows.length) return;

  // 2. Cek pergerakan signifikan dengan cooldown 30 menit tersimpan di localStorage (maks 1 toast per siklus)
  const cooldownMap = getMoveCooldownMap();
  const nowMs = Date.now();
  let cooldownChanged = false;

  for (const r of rows) {
    if (r.price <= 0 || !Number.isFinite(r.chg)) continue;
    const threshold =
      r.cat === "stock" || r.cat === "index"
        ? cfg.stock
        : r.cat === "crypto"
        ? cfg.crypto
        : cfg.commodity;

    if (Math.abs(r.chg) >= threshold) {
      const lastSent = Number(cooldownMap[r.symbol] || 0);
      if (nowMs - lastSent > 30 * 60 * 1000) {
        cooldownMap[r.symbol] = nowMs;
        cooldownChanged = true;
        const arah = r.chg >= 0 ? `menguat +${r.chg.toFixed(2)}%` : `melemah ${r.chg.toFixed(2)}%`;
        const priceFmt = formatNotifPrice(r.price, r.cur);
        const msg = `${r.label} (${r.code}) ${arah} ke harga ${priceFmt}.`;

        window.showRadarToast(
          `${r.chg >= 0 ? "📈 Kenaikan Harian" : "📉 Penurunan Harian"} • ${r.code}`,
          `<span style="display:block;font-size:10px;color:#facc15;font-weight:700;margin-bottom:2px;">📅 ${escNotifHtml(wib.fullBadge)}</span>${escNotifHtml(msg)}`,
          6500
        );
        break; // Maksimal 1 toast per siklus agar tidak banjir layar
      }
    }
  }
  if (cooldownChanged) saveMoveCooldownMap(cooldownMap);
}

window.addEventListener("DOMContentLoaded", () => {
  saveGainThresholdConfig(getGainThresholdConfig());
  renderRadarPriceAlertsList();

  const savedTopic = localStorage.getItem(RADAR_NTFY_TOPIC_KEY);
  const topicInp = document.getElementById("radarNtfyTopicInput");
  if (topicInp) {
    topicInp.value = savedTopic && savedTopic !== "radarai-alert-hp" ? savedTopic : "";
    topicInp.placeholder = "Topic unik pribadi (misal: radar-daus-9821)";
  }

  const btnVoice = document.getElementById("toggleAutoVoiceBtn");
  if (btnVoice) {
    const active = window.isAutoVoiceBriefEnabled();
    btnVoice.textContent = active ? "🔊 Suara Auto: AKTIF" : "🔇 Suara Auto: MATI";
    btnVoice.style.color = active ? "#facc15" : "#94a3b8";
  }

  setTimeout(() => {
    setInterval(monitorLiveAlertsAndAccurateMoves, 15000);
  }, 15000);
});