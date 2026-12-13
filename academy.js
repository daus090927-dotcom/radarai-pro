// =========================================================
// ACADEMY.JS — Kurikulum 8 Level (Emas, Forex, Saham & Kripto) + Tools Simulator
// =========================================================

const ACADEMY_MODULES = [
  {
    level: 1,
    badge: "Pelajaran 1 • Dasar",
    title: "Mengenal Saham, Emas, Forex, Kripto & Uang Dingin",
    duration: "2 Menit Baca",
    summary:
      "Saham (BBCA, TLKM) mengikuti jam Bursa Efek Indonesia (Senin–Jumat). Emas (XAU/USD) dan Forex aktif 24 jam Senin–Jumat, sedangkan Kripto aktif 24/7. Harga naik ketika tekanan pembeli lebih kuat daripada penjual.",
    tip: "Aturan Emas: Selalu gunakan 'Uang Dingin' (bukan uang makan, kuliah, atau utang) agar pikiran tetap jernih saat pasar bergerak cepat.",
    quizQuestion:
      "Sebuah aset sedang viral dan sudah naik +35% dalam sehari dengan RSI di atas 80. Langkah paling profesional adalah?",
    svgType: "fomo",
    options: [
      { text: "Langsung masuk seluruh modal karena takut ketinggalan (FOMO)", correct: false },
      { text: "Tahan diri (WAIT), tunggu harga koreksi sehat ke area lantai penahan", correct: true }
    ],
    explanation:
      "Tepat! Membeli saat indikator jenuh beli sangat rawan terkena aksi ambil untung mendadak."
  },
  {
    level: 2,
    badge: "Pelajaran 2 • Lilin Harga",
    title: "Anatomi Candlestick & Support / Resistance",
    duration: "3 Menit Baca",
    summary:
      "Badan lilin menunjukkan harga buka & tutup, sedangkan sumbu atas/bawah menunjukkan batas tertinggi & terendah. Garis merah putus-putus di RadarAI adalah Lantai Penahan (Support) dan garis hijau adalah Atap Penahan (Resistance).",
    tip: "Cari peluang beli di dekat Support saat muncul lilin pantulan hijau, dan pasang target profit sebelum menabrak Resistance.",
    quizQuestion:
      "Harga XAU/USD turun menyentuh Support, lalu muncul lilin hijau tebal. Apa artinya?",
    svgType: "bounce",
    options: [
      { text: "Pembeli mulai menahan harga — ada potensi pantulan naik terukur", correct: true },
      { text: "Harga pasti jatuh tanpa perlawanan", correct: false }
    ],
    explanation:
      "Benar! Pantulan lilin hijau di area Support menandakan minat beli kembali muncul."
  },
  {
    level: 3,
    badge: "Pelajaran 3 • Jam Pasar",
    title: "Sesi Asia, London, New York & Jam Bursa IDX",
    duration: "3 Menit Baca",
    summary:
      "Pergerakan Emas & Forex paling kencang pada Overlap Sesi London × New York (19.00–23.00 WIB). Saham IDX bergerak Senin–Jumat pukul 09.00–16.00 WIB, sedangkan Kripto bergerak 24 jam penuh.",
    tip: "Untuk saham IHSG, gunakan timeframe 1H atau 1D agar tren terlihat bersih tanpa terpotong jam tutup bursa.",
    quizQuestion:
      "Mengapa grafik saham BBRI atau TLKM diam pada hari Sabtu dan Minggu?",
    svgType: "session",
    options: [
      { text: "Karena aplikasi error", correct: false },
      { text: "Karena Bursa Efek Indonesia libur akhir pekan dan buka lagi Senin 09.00 WIB", correct: true }
    ],
    explanation:
      "Betul! Berbeda dengan kripto 24/7, saham mengikuti jadwal operasional bursa resmi."
  },
  {
    level: 4,
    badge: "Pelajaran 4 • Pola Lilin",
    title: "Pola Pembalikan Akurat (Hammer & Engulfing)",
    duration: "4 Menit Baca",
    summary:
      "Hammer adalah lilin berekor bawah panjang yang menandakan penolakan penurunan harga. Bullish Engulfing adalah lilin hijau besar yang menelan penuh badan lilin merah sebelumnya.",
    tip: "Pola lilin jauh lebih akurat bila muncul tepat di area Support, bukan di tengah-tengah tren acak.",
    quizQuestion:
      "Setelah tren turun, muncul lilin hijau besar yang menutup penuh badan lilin merah sebelumnya. Pola apa ini?",
    svgType: "pattern",
    options: [
      { text: "Bullish Engulfing — sinyal kuat pembeli mengambil alih kendali", correct: true },
      { text: "Tanda pasar tidak ada peminat", correct: false }
    ],
    explanation:
      "Mantap! Bullish Engulfing menandakan pergeseran tenaga dari penjual ke pembeli."
  },
  {
    level: 5,
    badge: "Pelajaran 5 • Volume",
    title: "Membaca Volume & Jebakan Breakout Palsu",
    duration: "3 Menit Baca",
    summary:
      "Batang vertikal di bawah grafik adalah Volume transaksi. Penembusan Resistance (Breakout) yang disertai lonjakan volume besar menandakan pergerakan didukung arus dana institusi.",
    tip: "Waspadai breakout dengan volume sangat tipis karena sering berakhir menjadi Fakeout (harga balik turun).",
    quizQuestion:
      "Harga menembus Resistance disertai volume 2x lipat dari rata-rata. Apa artinya?",
    svgType: "volume",
    options: [
      { text: "Breakout lebih valid karena didukung aliran modal besar", correct: true },
      { text: "Harus langsung panik jual semua aset", correct: false }
    ],
    explanation:
      "Tepat! Volume adalah bahan bakar utama keberlanjutan tren."
  },
  {
    level: 6,
    badge: "Pelajaran 6 • Fundamental",
    title: "Menilai Valuasi Saham (PER, PBV & ROE)",
    duration: "4 Menit Baca",
    summary:
      "PER di bawah 15x menandakan harga saham terjangkau dibanding labanya, PBV di bawah 2x berarti dekat nilai buku aset bersih, dan ROE di atas 15% menandakan perusahaan sangat produktif mencetak laba.",
    tip: "Gabungkan fundamental sehat untuk memilih saham, lalu pakai grafik teknikal untuk menentukan titik masuk terbaik.",
    quizQuestion:
      "Saham A punya PER 10x dan ROE 19%, sedangkan Saham B punya PER 45x. Mana yang valuasinya lebih sehat?",
    svgType: "fundamental",
    options: [
      { text: "Saham A karena harganya lebih wajar dibanding kemampuannya mencetak laba", correct: true },
      { text: "Saham B karena PER makin tinggi makin murah", correct: false }
    ],
    explanation:
      "Benar! PER rendah disertai ROE kuat adalah ciri perusahaan bagus di harga wajar."
  },
  {
    level: 7,
    badge: "Pelajaran 7 • Konfluensi",
    title: "Menggabungkan EMA 9/21, RSI Wilder & MACD",
    duration: "4 Menit Baca",
    summary:
      "EMA-9 di atas EMA-21 menunjukkan tren naik; RSI 45–65 menunjukkan momentum sehat (di atas 70 jenuh beli); MACD di atas garis sinyal mengonfirmasi dorongan positif.",
    tip: "Jangan pernah mengambil keputusan hanya dari 1 indikator—tunggu minimal 2–3 sinyal selaras.",
    quizQuestion:
      "Jika RSI berada di angka 82 (di atas 70), pasar sedang dalam fase apa?",
    svgType: "pro",
    options: [
      { text: "Jenuh Beli (Overbought) — rawan koreksi turun", correct: true },
      { text: "Area diskon paling murah untuk all-in", correct: false }
    ],
    explanation:
      "Sempurna! RSI ekstrem menandakan harga sudah terlalu tinggi dalam jangka pendek."
  },
  {
    level: 8,
    badge: "Pelajaran 8 • Manajemen Risiko",
    title: "Stop Loss, Rasio Risk:Reward & Anti Revenge Trading",
    duration: "3 Menit Baca",
    summary:
      "Trader profesional bertahan bukan karena selalu benar, melainkan karena membatasi rugi kecil (Stop Loss disiplin) dan hanya mengambil peluang dengan target untung minimal 1.5x–3x lipat dari risikonya.",
    tip: "Jika terkena Stop Loss 2 kali beruntun, tutup grafik dan istirahat—jangan pernah balas dendam pada pasar.",
    quizQuestion:
      "Dengan modal Rp 1.000.000, pengaturan manajemen risiko mana yang paling sehat?",
    svgType: "rr",
    options: [
      { text: "Target untung +Rp 25.000, tapi membiarkan rugi sampai -Rp 200.000", correct: false },
      { text: "Target untung +Rp 75.000, dengan batas rugi ketat maksimal -Rp 25.000", correct: true }
    ],
    explanation:
      "Luar biasa! Dengan R:R 3:1, menang 4 kali dari 10 transaksi saja portofolio tetap tumbuh."
  }
];

let academyState = {
  activeLevel: 1,
  completedLevels: [],
  virtualBalance: 10000000,
  positions: []
};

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
  setInterval(renderWalletUI, 3000);
}

function saveAcademyAndWallet() {
  localStorage.setItem("radarai_academy_wallet", JSON.stringify(academyState));
  if (typeof fbDb !== "undefined" && fbDb && typeof currentUser !== "undefined" && currentUser) {
    fbDb.ref(`users/${currentUser.uid}/academyWallet`).set(academyState).catch(() => {});
  }
}

function executeVirtualBuy() {
  const inputEl = document.getElementById("capitalInput");
  const rawDigits = inputEl ? inputEl.value.replace(/\D/g, "") : "0";
  const amount = parseInt(rawDigits, 10) || 0;

  if (amount < 10000) {
    alert("Masukkan nominal modal latihan minimal Rp 10.000 terlebih dahulu.");
    return;
  }
  if (amount > academyState.virtualBalance) {
    alert("Saldo virtual tidak mencukupi! Kurangi nominal modal atau klik Reset.");
    return;
  }
  if (typeof state === "undefined" || !Array.isArray(state.lastCandles) || state.lastCandles.length === 0) {
    alert("Menunggu data harga grafik dimuat...");
    return;
  }

  const latestCandle = state.lastCandles[state.lastCandles.length - 1];
  const tpPct = state.analysis ? state.analysis.tpPercent : 4.0;
  const slPct = state.analysis ? state.analysis.slPercent : 2.0;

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
  const pnlPct = ((currentPrice - pos.entryPrice) / Math.max(pos.entryPrice, 0.0001)) * 100;
  const pnlRp = Math.round(pos.modal * (pnlPct / 100));
  const returnedTotal = Math.max(0, pos.modal + pnlRp);

  academyState.virtualBalance += returnedTotal;
  academyState.positions.splice(idx, 1);

  saveAcademyAndWallet();
  renderWalletUI();
}

function resetVirtualWallet() {
  if (!confirm("Reset saldo latihan Tools kembali menjadi Rp 10.000.000?")) return;
  academyState.virtualBalance = 10000000;
  academyState.positions = [];
  saveAcademyAndWallet();
  renderWalletUI();
}

function getSimulatedCurrentPrice(pos) {
  if (typeof state !== "undefined" && pos.symbol === state.symbol && state.lastCandles.length > 0) {
    return state.lastCandles[state.lastCandles.length - 1].close;
  }
  return pos.entryPrice;
}

function renderWalletUI() {
  const balEl = document.getElementById("virtualBalanceText");
  const listEl = document.getElementById("virtualPositionsList");
  if (!balEl || !listEl) return;

  balEl.textContent = `Rp ${academyState.virtualBalance.toLocaleString("id-ID")}`;

  if (academyState.positions.length === 0) {
    listEl.innerHTML = `<div class="empty-pos-hint">Belum ada posisi uji di Tools. Masukkan modal lalu klik <strong>Uji Entry</strong>.</div>`;
    return;
  }

  listEl.innerHTML = academyState.positions
    .map((pos) => {
      const curPrice = getSimulatedCurrentPrice(pos);
      const pnlPct = ((curPrice - pos.entryPrice) / Math.max(pos.entryPrice, 0.0001)) * 100;
      const pnlRp = Math.round(pos.modal * (pnlPct / 100));
      const isProfit = pnlRp >= 0;

      return `
        <div class="vpos-item">
          <div class="vpos-top">
            <div>
              <strong>${pos.symbol.replace("USDT", "").replace(".JK", "").replace("=F", "").replace("=X", "")}</strong>
              <span class="vpos-modal">Modal Rp ${pos.modal.toLocaleString("id-ID")}</span>
            </div>
            <span class="vpos-pnl ${isProfit ? "pos" : "neg"}">
              ${isProfit ? "+" : "-"}Rp ${Math.abs(pnlRp).toLocaleString("id-ID")} (${isProfit ? "+" : ""}${pnlPct.toFixed(2)}%)
            </span>
          </div>
          <div class="vpos-bottom">
            <span>TP +${pos.tpPct}% | SL -${pos.slPct}%</span>
            <button class="close-pos-btn" onclick="closeVirtualPosition(${pos.id})">Tutup</button>
          </div>
        </div>
      `;
    })
    .join("");
}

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
  const svgMap = {
    bounce: `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="10" y1="75" x2="250" y2="75" stroke="#ff4d6d" stroke-dasharray="4 4" stroke-width="1.5"/><text x="14" y="88" fill="#ff4d6d" font-size="9" font-family="monospace">Lantai Penahan (Support)</text><rect x="35" y="25" width="12" height="22" fill="#ff4d6d" rx="2"/><rect x="65" y="40" width="12" height="24" fill="#ff4d6d" rx="2"/><rect x="95" y="54" width="12" height="20" fill="#ff4d6d" rx="2"/><rect x="125" y="46" width="12" height="26" fill="#00e676" rx="2"/><rect x="155" y="30" width="12" height="22" fill="#00e676" rx="2"/><text x="180" y="42" fill="#00d2ff" font-size="10.5" font-weight="bold">Pantul Naik?</text></svg>`,
    session: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="18" y="18" width="95" height="58" rx="6" fill="rgba(0,210,255,0.12)" stroke="#00d2ff"/><text x="28" y="42" fill="#00d2ff" font-size="10" font-weight="bold">🇮🇩 Saham IHSG</text><text x="28" y="58" fill="#cbd5e1" font-size="9">Sen–Jum 09:00–16:00</text><rect x="135" y="18" width="108" height="58" rx="6" fill="rgba(0,230,118,0.12)" stroke="#00e676"/><text x="145" y="42" fill="#00e676" font-size="10" font-weight="bold">🌐 Kripto Global</text><text x="145" y="58" fill="#cbd5e1" font-size="9">24 Jam Nonstop</text></svg>`,
    pattern: `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="65" y1="22" x2="65" y2="75" stroke="#ff4d6d" stroke-width="2"/><rect x="58" y="34" width="14" height="24" fill="#ff4d6d" rx="2"/><line x1="95" y1="16" x2="95" y2="82" stroke="#00e676" stroke-width="2"/><rect x="87" y="25" width="16" height="44" fill="#00e676" rx="2"/><text x="118" y="45" fill="#00e676" font-size="10.5" font-weight="bold">Bullish Engulfing</text><text x="118" y="60" fill="#94a3b8" font-size="9">Lilin hijau menelan merah</text></svg>`,
    volume: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="30" y="65" width="14" height="22" fill="rgba(148,163,184,0.4)" rx="2"/><rect x="60" y="60" width="14" height="27" fill="rgba(148,163,184,0.4)" rx="2"/><rect x="90" y="68" width="14" height="19" fill="rgba(255,77,109,0.5)" rx="2"/><rect x="120" y="22" width="16" height="65" fill="#00e676" rx="2"/><text x="146" y="46" fill="#00e676" font-size="10.5" font-weight="bold">Volume 2x!</text><text x="146" y="61" fill="#cbd5e1" font-size="9">Breakout terkonfirmasi</text></svg>`,
    fundamental: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="15" y="18" width="72" height="58" rx="8" fill="rgba(0,230,118,0.12)" stroke="#00e676"/><text x="27" y="42" fill="#00e676" font-size="10" font-weight="bold">PER &lt; 15x</text><text x="27" y="58" fill="#cbd5e1" font-size="9">Harga Wajar</text><rect x="95" y="18" width="72" height="58" rx="8" fill="rgba(0,210,255,0.12)" stroke="#00d2ff"/><text x="106" y="42" fill="#00d2ff" font-size="10" font-weight="bold">PBV &lt; 2x</text><text x="106" y="58" fill="#cbd5e1" font-size="9">Dekat Aset</text><rect x="175" y="18" width="72" height="58" rx="8" fill="rgba(251,191,36,0.12)" stroke="#fbbf24"/><text x="184" y="42" fill="#fbbf24" font-size="10" font-weight="bold">ROE &gt; 15%</text><text x="184" y="58" fill="#cbd5e1" font-size="9">Laba Kuat</text></svg>`,
    pro: `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="10" y1="22" x2="250" y2="22" stroke="#ff4d6d" stroke-dasharray="4 4" stroke-width="1.5"/><text x="14" y="15" fill="#ff4d6d" font-size="9" font-family="monospace">Jenuh Beli (RSI 70)</text><polyline fill="none" stroke="#c084fc" stroke-width="2.5" points="20,72 65,64 115,52 165,35 215,16"/><circle cx="215" cy="16" r="4.5" fill="#ff4d6d"/><text x="145" y="65" fill="#fbbf24" font-size="10" font-weight="bold">RSI 82 = Terlalu Panas</text></svg>`,
    rr: `<svg viewBox="0 0 260 95" class="quiz-svg"><rect x="35" y="18" width="45" height="62" fill="rgba(0,230,118,0.25)" stroke="#00e676" rx="4"/><text x="41" y="52" fill="#00e676" font-size="10" font-weight="bold">+7.5%</text><rect x="105" y="58" width="45" height="22" fill="rgba(255,77,109,0.25)" stroke="#ff4d6d" rx="4"/><text x="112" y="73" fill="#ff4d6d" font-size="10" font-weight="bold">-2.5%</text><text x="165" y="46" fill="#00d2ff" font-size="10.5" font-weight="bold">Rasio 3 : 1</text><text x="165" y="61" fill="#cbd5e1" font-size="9">Untung 3x lipat risiko</text></svg>`
  };
  return svgMap[type] || `<svg viewBox="0 0 260 95" class="quiz-svg"><line x1="10" y1="20" x2="250" y2="20" stroke="#00e676" stroke-dasharray="4 4" stroke-width="1.5"/><text x="14" y="14" fill="#00e676" font-size="9" font-family="monospace">Resistance</text><rect x="35" y="55" width="12" height="20" fill="#00e676" rx="2"/><rect x="65" y="42" width="12" height="20" fill="#00e676" rx="2"/><rect x="95" y="28" width="12" height="20" fill="#00e676" rx="2"/><text x="145" y="52" fill="#fbbf24" font-size="11" font-weight="bold">Hindari FOMO Pucuk</text></svg>`;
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
      <div id="quizFeedbackBox" class="quiz-feedback" style="${isCompleted ? "display:block;" : "display:none;"}">
        ${isCompleted ? `✅ <strong>Lulus Level ${mod.level}!</strong> ${mod.explanation}` : ""}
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
    fbBox.innerHTML = `⚠️ <strong>Kurang Tepat:</strong> Coba baca kembali materi di atas dan pilih langkah paling aman.`;
  }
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

window.addEventListener("DOMContentLoaded", () => {
  initAcademyAndWallet();
});