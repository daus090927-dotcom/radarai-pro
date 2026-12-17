// =========================================================
// ACADEMY.JS — Kurikulum 8 Level (Selaras dengan Fitur Aktual RadarAI)
// =========================================================

const ACADEMY_MODULES = [
  {
    level: 1,
    badge: "Pelajaran 1 • Dasar",
    title: "Mengenal Saham, Emas, Forex, Kripto & Uang Dingin",
    duration: "2 Menit Baca",
    summary:
      "Saham Indonesia (BBCA, TLKM) mengikuti jam Bursa Efek Indonesia (Senin–Jumat). Emas dan Forex umumnya aktif 24 jam Senin–Jumat, sedangkan Kripto aktif 24/7. Harga cenderung naik saat minat beli melebihi tekanan jual.",
    tip: "Selalu gunakan uang dingin (bukan uang kebutuhan pokok atau utang) agar keputusan tetap tenang saat harga bergerak cepat.",
    quizQuestion:
      "Sebuah aset sedang ramai dibahas dan sudah naik +35% dalam sehari dengan RSI di atas 80. Langkah yang paling disiplin adalah?",
    svgType: "fomo",
    options: [
      { text: "Langsung masuk seluruh modal karena takut ketinggalan (FOMO)", correct: false },
      { text: "Tahan diri (WAIT), tunggu harga terkoreksi ke area penahan yang terukur", correct: true }
    ],
    explanation:
      "Tepat! Membeli saat indikator jenuh beli rawan terkena aksi ambil untung mendadak."
  },
  {
    level: 2,
    badge: "Pelajaran 2 • Lilin Harga",
    title: "Anatomi Candlestick, Support/Resistance & Garis Rencana",
    duration: "3 Menit Baca",
    summary:
      "Badan lilin menunjukkan harga buka dan tutup, sedangkan sumbu menunjukkan batas tertinggi dan terendah. Di grafik RadarAI, garis merah putus-putus menandakan Batas Rugi (Stop Loss) dan garis hijau menandakan Target Untung (Take Profit)—posisinya dapat berbalik antara skenario BUY dan SELL. Support/Resistance adalah area reaksi harga sebelumnya.",
    tip: "Untuk skenario beli (BUY), cari pantulan di dekat Support dan ukur Target sebelum area Resistance terdekat.",
    quizQuestion:
      "Harga turun menyentuh area Support sebelumnya, lalu muncul lilin hijau dengan badan tebal. Apa maknanya?",
    svgType: "bounce",
    options: [
      { text: "Pembeli mulai menahan penurunan — ada potensi pantulan naik terukur", correct: true },
      { text: "Harga dipastikan jatuh tanpa perlawanan", correct: false }
    ],
    explanation:
      "Benar! Pantulan lilin hijau di dekat Support menunjukkan tekanan beli mulai muncul kembali."
  },
  {
    level: 3,
    badge: "Pelajaran 3 • Jam Pasar",
    title: "Sesi Asia, London, New York & Jam Bursa IDX",
    duration: "3 Menit Baca",
    summary:
      "Aktivitas Emas & Forex biasanya paling ramai saat sesi London dan New York tumpang tindih (~19:00–23:00 WIB, dapat bergeser saat DST). Saham reguler IDX umumnya berjalan Senin–Jumat pukul 09:00–16:15 WIB dengan jeda siang (Sen–Kam ~12:00–13:30 WIB, Jumat ~11:30–14:00 WIB), sedangkan Kripto berjalan 24 jam nonstop.",
    tip: "Untuk saham IDX, timeframe 1h atau 1d biasanya memberi gambaran tren yang lebih rapi daripada timeframe menit.",
    quizQuestion:
      "Mengapa grafik saham BBRI atau TLKM diam pada akhir pekan atau saat jeda siang?",
    svgType: "session",
    options: [
      { text: "Karena aplikasi error", correct: false },
      { text: "Karena perdagangan reguler Bursa Efek Indonesia sedang tutup atau jeda sesi", correct: true }
    ],
    explanation:
      "Betul! Berbeda dengan kripto 24/7, saham mengikuti jam operasional bursa resmi."
  },
  {
    level: 4,
    badge: "Pelajaran 4 • Pola Lilin",
    title: "Pola Pembalikan Dasar (Hammer & Engulfing)",
    duration: "4 Menit Baca",
    summary:
      "Hammer adalah lilin berekor bawah panjang yang menggambarkan penolakan terhadap penurunan harga. Bullish Engulfing adalah lilin hijau yang badan harganya menutup penuh badan lilin merah sebelumnya.",
    tip: "Pola lilin umumnya lebih bermakna bila muncul di dekat area Support/Resistance, bukan di tengah tren datar.",
    quizQuestion:
      "Setelah tren turun, muncul lilin hijau besar yang menutup penuh badan lilin merah sebelumnya. Pola apa ini?",
    svgType: "pattern",
    options: [
      { text: "Bullish Engulfing — indikasi pembeli mulai mengambil alih", correct: true },
      { text: "Tanda pasar tidak ada transaksi sama sekali", correct: false }
    ],
    explanation:
      "Mantap! Bullish Engulfing mengindikasikan pergeseran tekanan dari penjual ke pembeli."
  },
  {
    level: 5,
    badge: "Pelajaran 5 • Volume",
    title: "Membaca Volume & Batas Data Forex OTC",
    duration: "3 Menit Baca",
    summary:
      "Batang vertikal di bawah grafik adalah Volume transaksi. Pada saham dan kripto yang memiliki bursa terpusat, penembusan Resistance dengan volume besar cenderung lebih kuat dibanding volume tipis. Namun pada Forex spot (OTC), sumber data gratis umumnya tidak menyediakan volume transaksi terpusat sehingga volume bernilai nol.",
    tip: "Saat menganalisis Forex di RadarAI, sistem otomatis melewati syarat volume agar tidak menghasilkan centang palsu.",
    quizQuestion:
      "Harga saham menembus Resistance disertai volume 2x lipat rata-rata. Apa artinya?",
    svgType: "volume",
    options: [
      { text: "Breakout mendapat dukungan partisipasi transaksi lebih besar", correct: true },
      { text: "Harus langsung panik menjual semua posisi", correct: false }
    ],
    explanation:
      "Tepat! Volume membantu membedakan breakout yang didukung transaksi besar dari pergerakan tipis."
  },
  {
    level: 6,
    badge: "Pelajaran 6 • Fundamental",
    title: "Mengenal Rasio Valuasi Saham (PER, PBV & ROE)",
    duration: "4 Menit Baca",
    summary:
      "PER membandingkan harga saham dengan laba bersih per saham, PBV membandingkan harga dengan nilai buku ekuitas, dan ROE mengukur tingkat pengembalian laba atas modal. Sebagai aturan praktis kasar (yang sangat bervariasi tiap sektor—perbankan, tambang, dan teknologi punya standar berbeda), sebagian investor mencari PER wajar, PBV tidak terlalu tinggi, dan ROE kuat dibanding emiten sejenis.",
    tip: "Bandingkan rasio perusahaan dengan sesama emiten di sektor yang sama, bukan lintas sektor secara mentah.",
    quizQuestion:
      "Dalam satu sektor yang sama, Saham A punya PER 10x dan ROE 19%, sedangkan Saham B punya PER 45x. Secara kasar mana yang valuasinya lebih rendah?",
    svgType: "fundamental",
    options: [
      { text: "Saham A karena kelipatan harganya terhadap laba lebih rendah", correct: true },
      { text: "Saham B karena PER makin tinggi berarti makin murah", correct: false }
    ],
    explanation:
      "Benar! PER lebih rendah dibanding rekan seindustri umumnya menandakan valuasi lebih terjangkau (tetap cek prospek dan utang)."
  },
  {
    level: 7,
    badge: "Pelajaran 7 • Konfluensi",
    title: "Menggabungkan EMA 9/21, RSI, Bollinger Bands & Ichimoku",
    duration: "4 Menit Baca",
    summary:
      "Di RadarAI, kamu bisa memadukan EMA 9/21 untuk arah tren, RSI(3) atau RSI(14) untuk momentum jenuh beli/jual, Bollinger Bands (20,2) di menu ƒx Indikator untuk volatilitas, serta mesin Ichimoku dan Fibonacci pada panel 5 Mesin.",
    tip: "Hindari entry hanya karena satu garis bersilangan—tunggu beberapa indikator dan rasio risiko-imbalan selaras.",
    quizQuestion:
      "Jika RSI(14) berada di angka 82 (di atas 70), kondisi momentum pasar umumnya disebut?",
    svgType: "pro",
    options: [
      { text: "Jenuh Beli (Overbought) — rawan koreksi turun", correct: true },
      { text: "Harga paling murah untuk all-in", correct: false }
    ],
    explanation:
      "Sempurna! RSI tinggi menandakan kenaikan jangka pendek sudah sangat kuat dan rawan koreksi."
  },
  {
    level: 8,
    badge: "Pelajaran 8 • Manajemen Risiko",
    title: "Stop Loss, Rasio Risk:Reward & Disiplin Modal",
    duration: "3 Menit Baca",
    summary:
      "Manajemen risiko jauh lebih penting daripada mengejar sinyal selalu benar. Rasio Risk:Reward (R:R) membandingkan potensi untung dengan batas rugi. Sebelum dikurangi biaya spread dan komisi, R:R 3:1 berarti 4 kali menang (+75.000) dan 6 kali kalah (-25.000) masih menyisakan hasil bersih positif (+150.000). Biaya transaksi nyata akan memangkas sebagian hasil tersebut.",
    tip: "Jika terkena Stop Loss 2 kali beruntun, berhenti dulu dan evaluasi—jangan memaksakan transaksi balas dendam.",
    quizQuestion:
      "Dengan modal Rp 1.000.000, pengaturan manajemen risiko mana yang lebih sehat?",
    svgType: "rr",
    options: [
      { text: "Target untung +Rp 25.000, tapi membiarkan rugi sampai -Rp 200.000", correct: false },
      { text: "Target untung +Rp 75.000, dengan batas rugi ketat maksimal -Rp 25.000", correct: true }
    ],
    explanation:
      "Tepat! R:R sehat melindungi akun jangka panjang selama batas rugi benar-benar dipatuhi (dan biaya transaksi diperhitungkan)."
  }
];

let academyState = {
  activeLevel: 1,
  completedLevels: [],
};

let lastQuizFeedback = null;

function initAcademyAndWallet() {
  try {
    const saved = JSON.parse(localStorage.getItem("radarai_academy_wallet") || "null");
    if (saved && Array.isArray(saved.completedLevels)) {
      academyState.completedLevels = saved.completedLevels.filter((n) => Number.isInteger(n) && n >= 1 && n <= ACADEMY_MODULES.length);
      if (Number.isInteger(saved.activeLevel) && saved.activeLevel >= 1 && saved.activeLevel <= ACADEMY_MODULES.length) {
        academyState.activeLevel = saved.activeLevel;
      }
    }
  } catch {}

  renderAcademyModalContent();
  updateMiniAcademyCard();
}

function saveAcademyAndWallet() {
  try {
    localStorage.setItem("radarai_academy_wallet", JSON.stringify(academyState));
  } catch {}
  if (typeof fbDb !== "undefined" && fbDb && typeof currentUser !== "undefined" && currentUser) {
    fbDb.ref(`users/${currentUser.uid}/academyWallet`).set(academyState).catch(() => {});
  }
}

window.hydrateAcademyFromCloud = function (cloudData) {
  if (!cloudData || !Array.isArray(cloudData.completedLevels)) return;
  const merged = new Set([...academyState.completedLevels, ...cloudData.completedLevels]);
  academyState.completedLevels = Array.from(merged).filter((n) => Number.isInteger(n) && n >= 1 && n <= ACADEMY_MODULES.length).sort((a, b) => a - b);
  try {
    localStorage.setItem("radarai_academy_wallet", JSON.stringify(academyState));
  } catch {}
  updateMiniAcademyCard();
  renderAcademyModalContent();
};

window.resetAcademyLocalState = function () {
  academyState = { activeLevel: 1, completedLevels: [] };
  lastQuizFeedback = null;
  try {
    localStorage.removeItem("radarai_academy_wallet");
  } catch {}
  updateMiniAcademyCard();
  renderAcademyModalContent();
};

function openAcademyModal(level = 1) {
  academyState.activeLevel = level;
  lastQuizFeedback = null;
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
  lastQuizFeedback = null;
  renderAcademyModalContent();
}

function getQuizChartSVG(type) {
  const svgMap = {
    bounce: `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="10" y1="75" x2="250" y2="75" stroke="#ff4d6d" stroke-dasharray="4 4" stroke-width="1.5"/><text x="14" y="88" fill="#ff4d6d" font-size="9" font-family="monospace">Area Support</text><rect x="35" y="25" width="12" height="22" fill="#ff4d6d" rx="2"/><rect x="65" y="40" width="12" height="24" fill="#ff4d6d" rx="2"/><rect x="95" y="54" width="12" height="20" fill="#ff4d6d" rx="2"/><rect x="125" y="46" width="12" height="26" fill="#00e676" rx="2"/><rect x="155" y="30" width="12" height="22" fill="#00e676" rx="2"/><text x="180" y="42" fill="#00d2ff" font-size="10.5" font-weight="bold">Pantul Naik?</text></svg>`,
    session: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="18" y="18" width="98" height="58" rx="6" fill="rgba(0,210,255,0.12)" stroke="#00d2ff"/><text x="26" y="40" fill="#00d2ff" font-size="9.5" font-weight="bold">🇮🇩 Saham IDX</text><text x="26" y="56" fill="#cbd5e1" font-size="8.5">Sen–Jum (jeda siang)</text><rect x="135" y="18" width="108" height="58" rx="6" fill="rgba(0,230,118,0.12)" stroke="#00e676"/><text x="145" y="40" fill="#00e676" font-size="9.5" font-weight="bold">🌐 Kripto Global</text><text x="145" y="56" fill="#cbd5e1" font-size="8.5">24 Jam Nonstop</text></svg>`,
    pattern: `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="65" y1="22" x2="65" y2="75" stroke="#ff4d6d" stroke-width="2"/><rect x="58" y="34" width="14" height="24" fill="#ff4d6d" rx="2"/><line x1="95" y1="16" x2="95" y2="82" stroke="#00e676" stroke-width="2"/><rect x="87" y="25" width="16" height="44" fill="#00e676" rx="2"/><text x="118" y="45" fill="#00e676" font-size="10.5" font-weight="bold">Bullish Engulfing</text><text x="118" y="60" fill="#94a3b8" font-size="9">Lilin hijau menutup merah</text></svg>`,
    volume: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="30" y="65" width="14" height="22" fill="rgba(148,163,184,0.4)" rx="2"/><rect x="60" y="60" width="14" height="27" fill="rgba(148,163,184,0.4)" rx="2"/><rect x="90" y="68" width="14" height="19" fill="rgba(255,77,109,0.5)" rx="2"/><rect x="120" y="22" width="16" height="65" fill="#00e676" rx="2"/><text x="146" y="46" fill="#00e676" font-size="10.5" font-weight="bold">Volume 2x</text><text x="146" y="61" fill="#cbd5e1" font-size="9">Saham & Kripto</text></svg>`,
    fundamental: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="15" y="18" width="72" height="58" rx="8" fill="rgba(0,230,118,0.12)" stroke="#00e676"/><text x="34" y="42" fill="#00e676" font-size="10" font-weight="bold">PER</text><text x="23" y="58" fill="#cbd5e1" font-size="8.5">Harga vs Laba</text><rect x="95" y="18" width="72" height="58" rx="8" fill="rgba(0,210,255,0.12)" stroke="#00d2ff"/><text x="115" y="42" fill="#00d2ff" font-size="10" font-weight="bold">PBV</text><text x="103" y="58" fill="#cbd5e1" font-size="8.5">Harga vs Aset</text><rect x="175" y="18" width="72" height="58" rx="8" fill="rgba(251,191,36,0.12)" stroke="#fbbf24"/><text x="195" y="42" fill="#fbbf24" font-size="10" font-weight="bold">ROE</text><text x="183" y="58" fill="#cbd5e1" font-size="8.5">Laba vs Modal</text></svg>`,
    pro: `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="10" y1="22" x2="250" y2="22" stroke="#ff4d6d" stroke-dasharray="4 4" stroke-width="1.5"/><text x="14" y="15" fill="#ff4d6d" font-size="9" font-family="monospace">Jenuh Beli (RSI 70)</text><polyline fill="none" stroke="#c084fc" stroke-width="2.5" points="20,72 65,64 115,52 165,35 215,16"/><circle cx="215" cy="16" r="4.5" fill="#ff4d6d"/><text x="145" y="65" fill="#fbbf24" font-size="10" font-weight="bold">RSI 82 = Panas</text></svg>`,
    rr: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="35" y="18" width="45" height="62" fill="rgba(0,230,118,0.25)" stroke="#00e676" rx="4"/><text x="41" y="52" fill="#00e676" font-size="10" font-weight="bold">+7.5%</text><rect x="105" y="58" width="45" height="22" fill="rgba(255,77,109,0.25)" stroke="#ff4d6d" rx="4"/><text x="112" y="73" fill="#ff4d6d" font-size="10" font-weight="bold">-2.5%</text><text x="165" y="46" fill="#00d2ff" font-size="10.5" font-weight="bold">Rasio 3 : 1</text><text x="165" y="61" fill="#cbd5e1" font-size="8.5">Sebelum biaya</text></svg>`
  };
  return svgMap[type] || `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="10" y1="20" x2="250" y2="20" stroke="#00e676" stroke-dasharray="4 4" stroke-width="1.5"/><text x="14" y="14" fill="#00e676" font-size="9" font-family="monospace">Resistance</text><rect x="35" y="55" width="12" height="20" fill="#00e676" rx="2"/><rect x="65" y="42" width="12" height="20" fill="#00e676" rx="2"/><rect x="95" y="28" width="12" height="20" fill="#00e676" rx="2"/><text x="145" y="52" fill="#fbbf24" font-size="11" font-weight="bold">Hindari FOMO</text></svg>`;
}

function renderAcademyModalContent() {
  const mod = ACADEMY_MODULES.find((m) => m.level === academyState.activeLevel) || ACADEMY_MODULES[0];
  const tabsEl = document.getElementById("academyLevelTabs");
  const bodyEl = document.getElementById("academyModalBody");
  if (!tabsEl || !bodyEl) return;

  tabsEl.innerHTML = ACADEMY_MODULES.map((m) => {
    const done = academyState.completedLevels.includes(m.level);
    const active = m.level === mod.level;
    return `<button class="lvl-tab ${active ? "active" : ""}" onclick="selectAcademyLevel(${m.level})">${done ? "✅" : "📘"} Lv.${m.level}</button>`;
  }).join("");

  const isCompleted = academyState.completedLevels.includes(mod.level);
  const nextLevel = mod.level < ACADEMY_MODULES.length ? mod.level + 1 : 1;

  let fbHtml = "";
  let fbClass = "quiz-feedback";
  let fbDisplay = "none";
  if (lastQuizFeedback && lastQuizFeedback.level === mod.level) {
    fbDisplay = "block";
    fbClass = lastQuizFeedback.correct ? "quiz-feedback correct" : "quiz-feedback wrong";
    fbHtml = lastQuizFeedback.html;
  } else if (isCompleted) {
    fbDisplay = "block";
    fbClass = "quiz-feedback correct";
    fbHtml = `✅ <strong>Lulus Level ${mod.level}.</strong> ${mod.explanation}`;
  }

  bodyEl.innerHTML = `
    <div class="lesson-meta">
      <span class="ai-badge">${mod.badge}</span>
      <span class="hint-text">⏱️ ${mod.duration}</span>
    </div>
    <h2 class="lesson-title">Level ${mod.level}: ${mod.title}</h2>
    <p class="lesson-text">${mod.summary}</p>
    <div class="lesson-tip">💡 ${mod.tip}</div>
    <div class="quiz-box">
      <h4>🎯 Kuis Uji Pemahaman</h4>
      ${getQuizChartSVG(mod.svgType)}
      <p class="quiz-q">${mod.quizQuestion}</p>
      <div class="quiz-options">
        ${mod.options.map((opt, idx) => `<button class="quiz-opt-btn" onclick="answerAcademyQuiz(${mod.level}, ${idx})">${opt.text}</button>`).join("")}
      </div>
      <div id="quizFeedbackBox" class="${fbClass}" style="display:${fbDisplay};">
        ${fbHtml}
      </div>
    </div>
    <div class="lesson-footer" style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="primary-btn" style="flex:1;" onclick="practiceOnLiveChart(${mod.level})">📈 Praktik di Grafik</button>
      ${mod.level < ACADEMY_MODULES.length ? `<button class="google-btn" style="flex:1;" onclick="selectAcademyLevel(${nextLevel})">Lanjut Level ${nextLevel} →</button>` : ""}
    </div>
  `;
}

function answerAcademyQuiz(level, optionIndex) {
  const mod = ACADEMY_MODULES.find((m) => m.level === level);
  if (!mod || !mod.options[optionIndex]) return;
  const chosen = mod.options[optionIndex];

  if (chosen.correct) {
    lastQuizFeedback = {
      level,
      correct: true,
      html: `🎉 <strong>Jawaban Tepat!</strong> ${mod.explanation}`,
    };
    if (!academyState.completedLevels.includes(level)) {
      academyState.completedLevels.push(level);
      saveAcademyAndWallet();
      updateMiniAcademyCard();
    }
  } else {
    lastQuizFeedback = {
      level,
      correct: false,
      html: `⚠️ <strong>Kurang Tepat:</strong> Baca kembali penjelasan di atas lalu pilih langkah yang paling disiplin.`,
    };
  }
  renderAcademyModalContent();
}

function practiceOnLiveChart(level) {
  closeAcademyModal();
  if (typeof handleSidebarNav === "function") {
    handleSidebarNav("chart", document.querySelector('.nav-btn[data-target="chart"]'));
  } else if (typeof switchMobileTab === "function") {
    switchMobileTab("chart");
  }
  if (level === 3 || level === 6) {
    const bbcaBtn = document.querySelector('.asset-pill[data-symbol="BBCA.JK"]');
    if (bbcaBtn && typeof selectAsset === "function") selectAsset(bbcaBtn);
  }
}

function updateMiniAcademyCard() {
  const progressText = document.getElementById("academyProgressText");
  const progressBar = document.getElementById("academyProgressBar");
  const doneCount = academyState.completedLevels.length;
  const pct = Math.round((doneCount / ACADEMY_MODULES.length) * 100);

  if (progressText) progressText.textContent = `${doneCount}/${ACADEMY_MODULES.length} Level (${pct}%)`;
  if (progressBar) progressBar.style.width = `${pct}%`;
}

// Placeholder aman bila modul lama memanggil nama fungsi simulator
function executeVirtualBuy() {}
function closeVirtualPosition() {}
function resetVirtualWallet() {}

window.addEventListener("DOMContentLoaded", () => {
  initAcademyAndWallet();
});