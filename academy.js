// =========================================================
// ACADEMY.JS — Kurikulum Pemula-Pro, Kuis Grafik & Saldo Virtual
// =========================================================

const ACADEMY_MODULES = [
  {
    level: 1,
    badge: "Pemula Nol",
    title: "Mengenal Pasar & Aturan Uang Dingin",
    duration: "2 Menit Baca",
    summary:
      "Saham adalah bukti kepemilikan perusahaan (seperti BBCA atau TLKM), sedangkan Kripto adalah aset digital global (seperti Bitcoin) yang diperdagangkan 24 jam nonstop. Harga naik saat pembeli lebih banyak daripada penjual, dan turun saat orang ramai-ramai menjual.",
    tip: "Aturan Emas: Selalu gunakan 'Uang Dingin' (uang yang tidak dipakai untuk kebutuhan makan, kuliah, atau cicilan bulan ini) agar pikiran tetap tenang.",
    quizQuestion:
      "Jika sebuah koin kripto sedang viral di media sosial dan harganya sudah naik +45% dalam sehari, langkah apa yang paling aman bagi pemula?",
    svgType: "fomo",
    options: [
      { text: "Langsung masukkan semua modal karena takut ketinggalan (FOMO)", correct: false },
      { text: "Tunggu harga koreksi turun dulu ke area lantai penahan sebelum masuk", correct: true }
    ],
    explanation:
      "Tepat! Membeli saat harga sudah melonjak terlalu tinggi sangat rawan terkena penurunan mendadak karena trader lama mulai menjual untuk ambil untung."
  },
  {
    level: 2,
    badge: "Dasar Grafik",
    title: "Membaca Lilin Harga & Lantai/Atap Penahan",
    duration: "3 Menit Baca",
    summary:
      "Setiap batang lilin (Candlestick) menunjukkan pertarungan pembeli dan penjual. Lilin Hijau artinya harga ditutup lebih tinggi (pembeli menang). Lilin Merah artinya harga ditutup lebih rendah (penjual menang). Garis merah putus-putus di aplikasi ini adalah Lantai Penahan (Support), dan garis hijau adalah Atap Penahan (Resistance).",
    tip: "Cara Baca Cepat: Cari peluang beli saat harga memantul dari Lantai Penahan, dan bersiap ambil untung saat mendekati Atap Penahan.",
    quizQuestion:
      "Perhatikan ilustrasi grafik di atas: Harga baru saja turun menyentuh garis Lantai Penahan (Support), lalu muncul lilin hijau tebal dengan volume ramai. Apa artinya?",
    svgType: "bounce",
    options: [
      { text: "Pembeli mulai masuk menahan harga — potensi memantul naik", correct: true },
      { text: "Harga pasti langsung jatuh ke nol", correct: false }
    ],
    explanation:
      "Benar! Pantulan lilin hijau di area Lantai Penahan menandakan pembeli menganggap harga sudah cukup murah dan mulai memborong kembali."
  },
  {
    level: 3,
    badge: "Anti Boncos",
    title: "Mengatur Batas Rugi (Stop Loss) & Modal",
    duration: "3 Menit Baca",
    summary:
      "Tidak ada analisis di dunia yang 100% selalu benar karena berita global bisa berubah mendadak. Trader profesional bertahan bukan karena tidak pernah salah, melainkan karena mereka selalu membatasi kerugian kecil (misal -2.5%) dan membiarkan keuntungan tumbuh lebih besar (misal +6% sampai +10%).",
    tip: "Gunakan fitur Simulasi Untung & Rugi di panel kanan: pastikan skor kelayakan menunjukkan potensi untung minimal 2x lebih besar dari batas rugi.",
    quizQuestion:
      "Kamu punya modal Rp 1.000.000. Skenario mana yang paling sehat secara manajemen risiko?",
    svgType: "rr",
    options: [
      { text: "Target untung +Rp 20.000, tapi siap menanggung rugi -Rp 150.000", correct: false },
      { text: "Target untung +Rp 75.000, dengan batas rugi maksimal -Rp 25.000", correct: true }
    ],
    explanation:
      "Sempurna! Dengan rasio untung 3x lebih besar dari risiko rugi, cukup benar 4 kali dari 10 transaksi saja saldo totalmu sudah untung."
  },
  {
    level: 4,
    badge: "Tingkat Pro",
    title: "Menggabungkan Skor AI, RSI & Tren 1–3 Hari",
    duration: "4 Menit Baca",
    summary:
      "Untuk proyeksi 1–3 hari ke depan (Swing Trading), gabungkan 3 sinyal utama: (1) Tren garis EMA-9 berada di atas EMA-21, (2) Skor RSI belum terlalu mahal (di bawah 70), dan (3) Volume transaksi meningkat saat harga naik.",
    tip: "Aktifkan sakelar 'Mode Pro' pada kartu Asisten Utama kapan saja untuk melihat angka detail RSI dan EMA di balik bahasa manusia.",
    quizQuestion:
      "Jika Asisten AI menunjukkan Skor Peluang Naik 78%, tren EMA menguat, dan RSI berada di angka 52, apa arti kondisi pasar tersebut?",
    svgType: "pro",
    options: [
      { text: "Momentum naik masih sehat dan punya ruang lanjut menguat 1–3 hari", correct: true },
      { text: "Harga sudah terlalu mahal (jenuh beli) dan harus segera dijual", correct: false }
    ],
    explanation:
      "Mantap! Angka RSI 52 menandakan tenaga kenaikan baru mulai berjalan dan belum memasuki area jenuh beli (di atas 70)."
  }
];

let academyState = {
  activeLevel: 1,
  completedLevels: [],
  virtualBalance: 10000000, // Rp 10.000.000 modal latihan gratis
  positions: []
};

// Muat progres belajar & saldo virtual dari penyimpanan lokal / cloud
function initAcademyAndWallet() {
  const saved = localStorage.getItem("radarai_academy_wallet");
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      academyState = { ...academyState, ...parsed };
    } catch (e) {}
  }

  renderWalletUI();
  renderAcademyModalContent();
  updateMiniAcademyCard();

  // Perbarui keuntungan/kerugian posisi latihan setiap 3 detik sesuai harga grafik terbaru
  setInterval(renderWalletUI, 3000);
}

function saveAcademyAndWallet() {
  localStorage.setItem("radarai_academy_wallet", JSON.stringify(academyState));
  if (typeof isFirebaseReady !== "undefined" && isFirebaseReady && db && currentUserUid) {
    db.ref(`users/${currentUserUid}/academyWallet`).set(academyState);
  }
}

// =========================================================
// AKUN LATIHAN VIRTUAL (PAPER TRADING)
// =========================================================
function executeVirtualBuy() {
  const inputEl = document.getElementById("capitalInput");
  const rawDigits = inputEl ? inputEl.value.replace(/\D/g, "") : "0";
  const amount = parseInt(rawDigits, 10) || 0;

  if (amount < 10000) {
    alert("Masukkan nominal modal latihan minimal Rp 10.000 terlebih dahulu.");
    return;
  }

  if (amount > academyState.virtualBalance) {
    alert("Saldo virtual tidak mencukupi! Kurangi nominal modal atau klik Reset Saldo.");
    return;
  }

  const latestCandle = state.lastCandles[state.lastCandles.length - 1];
  if (!latestCandle) {
    alert("Menunggu data harga grafik dimuat...");
    return;
  }

  const tpPct = state.analysis ? state.analysis.tpPercent : 6.0;
  const slPct = state.analysis ? state.analysis.slPercent : 2.5;

  academyState.virtualBalance -= amount;
  academyState.positions.unshift({
    id: Date.now(),
    symbol: state.symbol,
    name: state.assetName,
    isStock: state.isStock,
    entryPrice: latestCandle.close,
    modal: amount,
    tpPct,
    slPct,
    openedAt: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  });

  saveAcademyAndWallet();
  renderWalletUI();
}

function closeVirtualPosition(posId) {
  const idx = academyState.positions.findIndex((p) => p.id === posId);
  if (idx === -1) return;

  const pos = academyState.positions[idx];
  const currentPrice = getSimulatedCurrentPrice(pos);
  const pnlPct = ((currentPrice - pos.entryPrice) / pos.entryPrice) * 100;
  const pnlRp = Math.round(pos.modal * (pnlPct / 100));
  const returnedTotal = Math.max(0, pos.modal + pnlRp);

  academyState.virtualBalance += returnedTotal;
  academyState.positions.splice(idx, 1);

  saveAcademyAndWallet();
  renderWalletUI();
}

function resetVirtualWallet() {
  if (!confirm("Reset saldo latihan virtual kembali menjadi Rp 10.000.000?")) return;
  academyState.virtualBalance = 10000000;
  academyState.positions = [];
  saveAcademyAndWallet();
  renderWalletUI();
}

function getSimulatedCurrentPrice(pos) {
  // Jika aset yang sedang dibuka di grafik sama dengan posisi latihan, gunakan harga live terbaru
  if (pos.symbol === state.symbol && state.lastCandles.length > 0) {
    return state.lastCandles[state.lastCandles.length - 1].close;
  }
  // Jika aset lain, beri fluktuasi kecil realistis berdasarkan waktu berjalan
  const elapsedSec = (Date.now() - pos.id) / 1000;
  const wave = Math.sin(elapsedSec / 8) * 0.012 + 0.004;
  return pos.entryPrice * (1 + wave);
}

function renderWalletUI() {
  const balEl = document.getElementById("virtualBalanceText");
  const listEl = document.getElementById("virtualPositionsList");
  if (!balEl || !listEl) return;

  balEl.textContent = `Rp ${academyState.virtualBalance.toLocaleString("id-ID")}`;

  if (academyState.positions.length === 0) {
    listEl.innerHTML = `<div class="empty-pos-hint">Belum ada posisi latihan aktif. Ketik modal di atas lalu klik <strong>Simulasi Beli</strong> untuk uji analisis!</div>`;
    return;
  }

  listEl.innerHTML = academyState.positions
    .map((pos) => {
      const curPrice = getSimulatedCurrentPrice(pos);
      const pnlPct = ((curPrice - pos.entryPrice) / pos.entryPrice) * 100;
      const pnlRp = Math.round(pos.modal * (pnlPct / 100));
      const isProfit = pnlRp >= 0;

      return `
        <div class="vpos-item">
          <div class="vpos-top">
            <div>
              <strong>${pos.symbol.replace("USDT", "")}</strong>
              <span class="vpos-modal">Modal Rp ${pos.modal.toLocaleString("id-ID")}</span>
            </div>
            <span class="vpos-pnl ${isProfit ? "pos" : "neg"}">
              ${isProfit ? "+" : "-"}Rp ${Math.abs(pnlRp).toLocaleString("id-ID")} (${isProfit ? "+" : ""}${pnlPct.toFixed(2)}%)
            </span>
          </div>
          <div class="vpos-bottom">
            <span>Target +${pos.tpPct}% | Aman -${pos.slPct}%</span>
            <button class="close-pos-btn" onclick="closeVirtualPosition(${pos.id})">Tutup & Cairkan</button>
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================================
// MODAL AKADEMI INTERAKTIF & KUIS TEBAK ARAH GRAFIK
// =========================================================
function openAcademyModal(level = 1) {
  academyState.activeLevel = level;
  const modal = document.getElementById("academyModal");
  if (modal) {
    modal.style.display = "flex";
    renderAcademyModalContent();
  }
}

function closeAcademyModal() {
  const modal = document.getElementById("academyModal");
  if (modal) modal.style.display = "none";
}

function selectAcademyLevel(lvl) {
  academyState.activeLevel = lvl;
  renderAcademyModalContent();
}

function getQuizChartSVG(type) {
  if (type === "bounce") {
    return `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <line x1="10" y1="75" x2="250" y2="75" stroke="#ff3d57" stroke-dasharray="4 4" stroke-width="1.5"/>
        <text x="14" y="88" fill="#ff3d57" font-size="9" font-family="monospace">Lantai Penahan (Support)</text>
        <rect x="35" y="25" width="12" height="22" fill="#ff3d57" rx="2"/>
        <rect x="65" y="40" width="12" height="24" fill="#ff3d57" rx="2"/>
        <rect x="95" y="54" width="12" height="20" fill="#ff3d57" rx="2"/>
        <rect x="125" y="46" width="12" height="26" fill="#00e676" rx="2"/>
        <rect x="155" y="30" width="12" height="22" fill="#00e676" rx="2"/>
        <text x="182" y="42" fill="#00d2ff" font-size="11" font-weight="bold">Arah Berikutnya?</text>
      </svg>`;
  }
  return `
    <svg viewBox="0 0 260 95" class="quiz-svg">
      <line x1="10" y1="20" x2="250" y2="20" stroke="#00e676" stroke-dasharray="4 4" stroke-width="1.5"/>
      <text x="14" y="14" fill="#00e676" font-size="9" font-family="monospace">Atap Penahan (Resistance)</text>
      <rect x="35" y="55" width="12" height="20" fill="#00e676" rx="2"/>
      <rect x="65" y="42" width="12" height="20" fill="#00e676" rx="2"/>
      <rect x="95" y="28" width="12" height="20" fill="#00e676" rx="2"/>
      <rect x="125" y="22" width="12" height="16" fill="#00e676" rx="2"/>
      <text x="155" y="52" fill="#ffd54f" font-size="11" font-weight="bold">Langkah Terbaik?</text>
    </svg>`;
}

function renderAcademyModalContent() {
  const mod = ACADEMY_MODULES.find((m) => m.level === academyState.activeLevel) || ACADEMY_MODULES[0];
  const tabsEl = document.getElementById("academyLevelTabs");
  const bodyEl = document.getElementById("academyModalBody");
  if (!tabsEl || !bodyEl) return;

  tabsEl.innerHTML = ACADEMY_MODULES.map((m) => {
    const done = academyState.completedLevels.includes(m.level);
    const active = m.level === mod.level;
    return `
      <button class="lvl-tab ${active ? "active" : ""}" onclick="selectAcademyLevel(${m.level})">
        ${done ? "✅" : "📘"} Level ${m.level}
      </button>
    `;
  }).join("");

  const isCompleted = academyState.completedLevels.includes(mod.level);

  bodyEl.innerHTML = `
    <div class="lesson-meta">
      <span class="ai-badge">${mod.badge}</span>
      <span class="hint-text">⏱️ ${mod.duration}</span>
    </div>
    <h2 class="lesson-title">Level ${mod.level}: ${mod.title}</h2>
    <p class="lesson-text">${mod.summary}</p>
    <div class="lesson-tip">💡 ${mod.tip}</div>

    <div class="quiz-box">
      <h4>🎯 Kuis Tebak Arah & Keputusan</h4>
      ${getQuizChartSVG(mod.svgType)}
      <p class="quiz-q">${mod.quizQuestion}</p>
      <div class="quiz-options">
        ${mod.options
          .map(
            (opt, idx) => `
          <button class="quiz-opt-btn" onclick="answerAcademyQuiz(${mod.level}, ${idx})">
            ${opt.text}
          </button>
        `
          )
          .join("")}
      </div>
      <div id="quizFeedbackBox" class="quiz-feedback" style="${isCompleted ? "display:block;" : "display:none;"}">
        ${isCompleted ? `✅ <strong>Lulus Level ${mod.level}!</strong> ${mod.explanation}` : ""}
      </div>
    </div>

    <div class="lesson-footer">
      <button class="primary-btn" onclick="practiceOnLiveChart(${mod.level})">
        📈 Praktikkan Langsung di Grafik Asli →
      </button>
    </div>
  `;
}

function answerAcademyQuiz(level, optionIndex) {
  const mod = ACADEMY_MODULES.find((m) => m.level === level);
  const chosen = mod.options[optionIndex];
  const fbBox = document.getElementById("quizFeedbackBox");

  fbBox.style.display = "block";
  if (chosen.correct) {
    fbBox.className = "quiz-feedback correct";
    fbBox.innerHTML = `🎉 <strong>Jawaban Tepat!</strong> ${mod.explanation}`;
    if (!academyState.completedLevels.includes(level)) {
      academyState.completedLevels.push(level);
      saveAcademyAndWallet();
      updateMiniAcademyCard();
    }
    renderAcademyModalContent();
  } else {
    fbBox.className = "quiz-feedback wrong";
    fbBox.innerHTML = `⚠️ <strong>Kurang Tepat:</strong> Coba baca kembali tips di atas dan pilih opsi yang lebih melindungi modal!`;
  }
}

function practiceOnLiveChart(level) {
  closeAcademyModal();
  switchMobileTab("chart");
  // Buka timeframe 4H agar garis Lantai & Atap Penahan terlihat jelas
  const tf4hBtn = document.querySelector('.tf-btn[data-tf="4h"]');
  if (tf4hBtn) selectTimeframe(tf4hBtn);
}

function updateMiniAcademyCard() {
  const progressText = document.getElementById("academyProgressText");
  const progressBar = document.getElementById("academyProgressBar");
  const doneCount = academyState.completedLevels.length;
  const pct = Math.round((doneCount / ACADEMY_MODULES.length) * 100);

  if (progressText) {
    progressText.textContent = `${doneCount}/${ACADEMY_MODULES.length} Level (${pct}%)`;
  }
  if (progressBar) {
    progressBar.style.width = `${pct}%`;
  }
}

window.addEventListener("DOMContentLoaded", () => {
  initAcademyAndWallet();
});