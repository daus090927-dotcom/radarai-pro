// =========================================================
// ACADEMY.JS — Kurikulum Lengkap 8 Level (Saham & Kripto) + Saldo Virtual
// =========================================================

const ACADEMY_MODULES = [
  {
    level: 1,
    badge: "Pelajaran 1 • Dasar",
    title: "Mengenal Saham, Kripto & Aturan Uang Dingin",
    duration: "2 Menit Baca",
    summary:
      "Saham adalah bukti kepemilikan perusahaan nyata (seperti BBCA atau TLKM) yang diperdagangkan di jam bursa Senin–Jumat. Kripto adalah aset digital global (seperti Bitcoin) yang aktif 24 jam nonstop. Harga naik saat pembeli lebih agresif dari penjual.",
    tip: "Aturan Emas: Gunakan 'Uang Dingin' (uang di luar kebutuhan makan, kuliah, atau cicilan) agar keputusanmu tetap logis dan tidak panik saat harga berfluktuasi.",
    quizQuestion:
      "Sebuah koin/saham sedang viral di media sosial dan sudah naik +40% dalam sehari. Langkah paling aman bagi pemula adalah?",
    svgType: "fomo",
    options: [
      { text: "Langsung masuk seluruh modal karena takut ketinggalan (FOMO)", correct: false },
      { text: "Tunggu harga koreksi sehat ke area lantai penahan sebelum masuk bertahap", correct: true }
    ],
    explanation:
      "Tepat! Membeli di pucuk lonjakan sangat rawan terkena aksi ambil untung (profit taking) dari trader yang sudah beli di harga bawah."
  },
  {
    level: 2,
    badge: "Pelajaran 2 • Lilin Harga",
    title: "Anatomi Lilin (Candlestick) & Lantai/Atap Penahan",
    duration: "3 Menit Baca",
    summary:
      "Baik analisis saham maupun kripto sama-sama memakai grafik lilin (Candlestick). Badan lilin menunjukkan harga buka & tutup, sedangkan garis tipis di atas/bawah adalah ekor harga tertinggi & terendah. Garis merah putus-putus di RadarAI adalah Lantai Penahan (Support) dan garis hijau adalah Atap Penahan (Resistance).",
    tip: "Cara Baca Cepat: Cari peluang beli saat lilin hijau muncul memantul dari Lantai Penahan, dan siapkan target jual saat mendekati Atap Penahan.",
    quizQuestion:
      "Harga saham BBCA turun menyentuh garis Lantai Penahan (Support), lalu muncul lilin hijau tebal. Apa artinya?",
    svgType: "bounce",
    options: [
      { text: "Pembeli mulai menahan harga karena dianggap sudah murah — potensi memantul", correct: true },
      { text: "Harga pasti langsung jatuh tanpa perlawanan", correct: false }
    ],
    explanation:
      "Benar! Pantulan lilin hijau di area Lantai Penahan menandakan permintaan beli kembali menguat."
  },
  {
    level: 3,
    badge: "Pelajaran 3 • Saham vs Kripto",
    title: "Cara Membaca Lilin Saham IHSG vs Kripto 24 Jam",
    duration: "3 Menit Baca",
    summary:
      "Di pasar Kripto, lilin baru terbentuk setiap menit/jam selama 24 jam penuh. Di pasar Saham Indonesia (IHSG), lilin hanya bergerak pada hari bursa (Senin–Jumat, 09.00–16.00 WIB) dan sering memunculkan celah harga (Gap) saat pembukaan pagi akibat berita semalam.",
    tip: "Untuk saham IHSG, gunakan timeframe 1H atau 1D (Harian) agar arah tren terlihat bersih tanpa terganggu jeda istirahat siang bursa.",
    quizQuestion:
      "Mengapa grafik lilin saham BBRI atau TLKM tidak bergerak pada hari Sabtu dan Minggu?",
    svgType: "session",
    options: [
      { text: "Karena aplikasi sedang error", correct: false },
      { text: "Karena bursa saham libur akhir pekan dan baru buka kembali Senin pukul 09.00 WIB", correct: true }
    ],
    explanation:
      "Betul! Berbeda dengan kripto yang 24/7, perdagangan saham mengikuti jam operasional resmi Bursa Efek Indonesia."
  },
  {
    level: 4,
    badge: "Pelajaran 4 • Pola Lilin",
    title: "Mengenali Pola Lilin Pembalikan (Hammer & Engulfing)",
    duration: "4 Menit Baca",
    summary:
      "Dua pola lilin paling akurat untuk mencari titik balik naik adalah: (1) Hammer: lilin berekor bawah panjang seperti palu yang menandakan penjual gagal menekan harga lebih dalam, dan (2) Bullish Engulfing: lilin hijau besar yang menelan penuh badan lilin merah sebelumnya.",
    tip: "Perhatikan label 'Hammer' dan 'Engulfing' yang otomatis muncul di grafik RadarAI saat kedua pola ini terbentuk.",
    quizQuestion:
      "Setelah tren turun beberapa hari, muncul lilin hijau besar yang badannya menutup seluruh badan lilin merah sebelumnya. Pola apa ini?",
    svgType: "pattern",
    options: [
      { text: "Bullish Engulfing — sinyal kuat pembeli mengambil alih kendali", correct: true },
      { text: "Tanda pasar mendatar tanpa arah", correct: false }
    ],
    explanation:
      "Mantap! Bullish Engulfing menunjukkan perubahan tenaga dari tekanan jual menjadi dorongan beli yang dominan."
  },
  {
    level: 5,
    badge: "Pelajaran 5 • Volume & Bandar",
    title: "Membaca Volume Transaksi & Jejak Arus Besar",
    duration: "3 Menit Baca",
    summary:
      "Batang vertikal di bagian bawah grafik adalah Volume (jumlah transaksi). Kenaikan harga lilin hijau yang disertai batang volume tinggi menandakan kenaikan didukung uang besar (valid), bukan sekadar pantulan palsu.",
    tip: "Waspadai kenaikan harga jika batang volumenya sangat kecil—kenaikan seperti itu rawan turun kembali (Fakeout).",
    quizQuestion:
      "Harga menembus Atap Penahan (Resistance) disertai batang volume yang melonjak 2x lipat dari rata-rata. Apa maknanya?",
    svgType: "volume",
    options: [
      { text: "Penembusan (Breakout) valid karena didukung aliran modal besar", correct: true },
      { text: "Sinyal harus segera panik menjual semua aset", correct: false }
    ],
    explanation:
      "Tepat! Volume adalah bahan bakar harga. Breakout dengan volume besar punya peluang lanjut naik jauh lebih tinggi."
  },
  {
    level: 6,
    badge: "Pelajaran 6 • Fundamental Saham",
    title: "Menilai Murah/Mahal Saham (PER, PBV & Dividen)",
    duration: "4 Menit Baca",
    summary:
      "Khusus saham, gabungkan grafik lilin dengan kesehatan perusahaan: PER (Price to Earnings) di bawah 15x menandakan harga saham masih terjangkau dibanding labanya, PBV di bawah 2x berarti harga dekat nilai aset bersih, dan ROE di atas 15% menunjukkan perusahaan pandai mencetak untung.",
    tip: "Pilih saham di RadarAI (seperti BBCA atau BBRI), lalu gulir ke bawah grafik untuk melihat kartu Valuasi & Fundamental otomatis.",
    quizQuestion:
      "Dua perusahaan bank sama-sama untung besar. Saham A punya PER 10x dan ROE 19%, sedangkan Saham B punya PER 45x. Mana yang valuasinya lebih sehat?",
    svgType: "fundamental",
    options: [
      { text: "Saham A karena harganya lebih murah dibanding kemampuan mencetak labanya", correct: true },
      { text: "Saham B karena angka PER semakin besar semakin murah", correct: false }
    ],
    explanation:
      "Benar! PER rendah disertai ROE tinggi adalah ciri saham berkualitas dengan harga masuk akal (undervalued)."
  },
  {
    level: 7,
    badge: "Pelajaran 7 • Indikator Pro",
    title: "Menggabungkan Garis EMA, RSI & MACD",
    duration: "4 Menit Baca",
    summary:
      "Gunakan kombinasi 3 indikator di RadarAI: (1) Garis EMA-9 memotong ke atas EMA-21 menandakan tren naik mulai berjalan, (2) RSI di rentang 40–65 berarti tenaga masih sehat (di atas 70 sudah terlalu mahal/jenuh beli), dan (3) Garis biru MACD di atas garis oranye mengonfirmasi momentum positif.",
    tip: "Aktifkan sakelar 'Mode Pro' pada kartu Asisten Utama kapan saja untuk melihat angka detail indikator di balik bahasa manusia.",
    quizQuestion:
      "Jika skor RSI berada di angka 82 (di atas garis merah 70), kondisi pasar sedang berada di fase apa?",
    svgType: "pro",
    options: [
      { text: "Jenuh Beli (Overbought) — harga sudah terlalu tinggi dan rawan koreksi turun", correct: true },
      { text: "Area diskon paling murah untuk langsung borong", correct: false }
    ],
    explanation:
      "Sempurna! Saat RSI di atas 70–80, sebaiknya tahan diri dari membeli di pucuk dan tunggu koreksi normal."
  },
  {
    level: 8,
    badge: "Pelajaran 8 • Anti Boncos",
    title: "Manajemen Modal, Stop Loss & Psikologi Trading",
    duration: "3 Menit Baca",
    summary:
      "Tidak ada analisis yang 100% selalu benar. Trader bertahan lama karena membatasi rugi kecil (misal -2.5%) dan menargetkan untung minimal 2x lipat lebih besar (+6% sampai +10%), serta tidak pernah 'balas dendam' (Revenge Trading) saat baru saja rugi.",
    tip: "Gunakan fitur Kalkulator Ukuran Lot/Koin Aman dan Akun Latihan Virtual Rp 10 Juta sebelum memakai uang asli.",
    quizQuestion:
      "Dengan modal Rp 1.000.000, pengaturan manajemen risiko mana yang paling profesional?",
    svgType: "rr",
    options: [
      { text: "Target untung +Rp 25.000, tapi membiarkan rugi sampai -Rp 200.000", correct: false },
      { text: "Target untung +Rp 75.000, dengan batas rugi ketat maksimal -Rp 25.000", correct: true }
    ],
    explanation:
      "Luar biasa! Dengan rasio untung 3x lipat dari risiko rugi, menang 4 kali dari 10 transaksi saja saldomu tetap tumbuh positif."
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
  if (pos.symbol === state.symbol && state.lastCandles.length > 0) {
    return state.lastCandles[state.lastCandles.length - 1].close;
  }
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
              <strong>${pos.symbol.replace("USDT", "").replace(".JK", "")}</strong>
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
// MODAL AKADEMI INTERAKTIF & KUIS GRAFIK (8 PELAJARAN)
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
  const svgMap = {
    bounce: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <line x1="10" y1="75" x2="250" y2="75" stroke="#ff4d6d" stroke-dasharray="4 4" stroke-width="1.5"/>
        <text x="14" y="88" fill="#ff4d6d" font-size="9" font-family="monospace">Lantai Penahan (Support)</text>
        <rect x="35" y="25" width="12" height="22" fill="#ff4d6d" rx="2"/>
        <rect x="65" y="40" width="12" height="24" fill="#ff4d6d" rx="2"/>
        <rect x="95" y="54" width="12" height="20" fill="#ff4d6d" rx="2"/>
        <rect x="125" y="46" width="12" height="26" fill="#00e676" rx="2"/>
        <rect x="155" y="30" width="12" height="22" fill="#00e676" rx="2"/>
        <text x="180" y="42" fill="#00d2ff" font-size="10.5" font-weight="bold">Pantul Naik?</text>
      </svg>`,
    session: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <rect x="18" y="18" width="95" height="58" rx="6" fill="rgba(0,210,255,0.12)" stroke="#00d2ff"/>
        <text x="28" y="42" fill="#00d2ff" font-size="10" font-weight="bold">🇮🇩 Saham IHSG</text>
        <text x="28" y="58" fill="#cbd5e1" font-size="9">Sen–Jum 09:00–16:00</text>
        <rect x="135" y="18" width="108" height="58" rx="6" fill="rgba(0,230,118,0.12)" stroke="#00e676"/>
        <text x="145" y="42" fill="#00e676" font-size="10" font-weight="bold">🌐 Kripto Global</text>
        <text x="145" y="58" fill="#cbd5e1" font-size="9">24 Jam Nonstop (7 Hari)</text>
      </svg>`,
    pattern: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <line x1="65" y1="22" x2="65" y2="75" stroke="#ff4d6d" stroke-width="2"/>
        <rect x="58" y="34" width="14" height="24" fill="#ff4d6d" rx="2"/>
        <line x1="95" y1="16" x2="95" y2="82" stroke="#00e676" stroke-width="2"/>
        <rect x="87" y="25" width="16" height="44" fill="#00e676" rx="2"/>
        <text x="118" y="45" fill="#00e676" font-size="10.5" font-weight="bold">Bullish Engulfing</text>
        <text x="118" y="60" fill="#94a3b8" font-size="9">Lilin hijau menelan lilin merah</text>
      </svg>`,
    volume: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <rect x="30" y="65" width="14" height="22" fill="rgba(148,163,184,0.4)" rx="2"/>
        <rect x="60" y="60" width="14" height="27" fill="rgba(148,163,184,0.4)" rx="2"/>
        <rect x="90" y="68" width="14" height="19" fill="rgba(255,77,109,0.5)" rx="2"/>
        <rect x="120" y="22" width="16" height="65" fill="#00e676" rx="2"/>
        <text x="146" y="46" fill="#00e676" font-size="10.5" font-weight="bold">Lonjakan Volume 2x!</text>
        <text x="146" y="61" fill="#cbd5e1" font-size="9">Arus beli besar terkonfirmasi</text>
      </svg>`,
    fundamental: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <rect x="15" y="18" width="72" height="58" rx="8" fill="rgba(0,230,118,0.12)" stroke="#00e676"/>
        <text x="27" y="42" fill="#00e676" font-size="10" font-weight="bold">PER &lt; 15x</text>
        <text x="27" y="58" fill="#cbd5e1" font-size="9">Harga Murah</text>
        <rect x="95" y="18" width="72" height="58" rx="8" fill="rgba(0,210,255,0.12)" stroke="#00d2ff"/>
        <text x="106" y="42" fill="#00d2ff" font-size="10" font-weight="bold">PBV &lt; 2x</text>
        <text x="106" y="58" fill="#cbd5e1" font-size="9">Nilai Wajar</text>
        <rect x="175" y="18" width="72" height="58" rx="8" fill="rgba(251,191,36,0.12)" stroke="#fbbf24"/>
        <text x="184" y="42" fill="#fbbf24" font-size="10" font-weight="bold">ROE &gt; 15%</text>
        <text x="184" y="58" fill="#cbd5e1" font-size="9">Laba Kuat</text>
      </svg>`,
    pro: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <line x1="10" y1="22" x2="250" y2="22" stroke="#ff4d6d" stroke-dasharray="4 4" stroke-width="1.5"/>
        <text x="14" y="15" fill="#ff4d6d" font-size="9" font-family="monospace">Batas Jenuh Beli (RSI 70)</text>
        <polyline fill="none" stroke="#c084fc" stroke-width="2.5" points="20,72 65,64 115,52 165,35 215,16"/>
        <circle cx="215" cy="16" r="4.5" fill="#ff4d6d"/>
        <text x="145" y="65" fill="#fbbf24" font-size="10" font-weight="bold">RSI 82 = Terlalu Panas</text>
      </svg>`,
    rr: `
      <svg viewBox="0 0 260 95" class="quiz-svg">
        <rect x="35" y="18" width="45" height="62" fill="rgba(0,230,118,0.25)" stroke="#00e676" rx="4"/>
        <text x="41" y="52" fill="#00e676" font-size="10" font-weight="bold">+7.5%</text>
        <rect x="105" y="58" width="45" height="22" fill="rgba(255,77,109,0.25)" stroke="#ff4d6d" rx="4"/>
        <text x="112" y="73" fill="#ff4d6d" font-size="10" font-weight="bold">-2.5%</text>
        <text x="165" y="46" fill="#00d2ff" font-size="10.5" font-weight="bold">Rasio 3 : 1</text>
        <text x="165" y="61" fill="#cbd5e1" font-size="9">Untung 3x lipat risiko</text>
      </svg>`
  };

  return (
    svgMap[type] ||
    `
    <svg viewBox="0 0 260 95" class="quiz-svg">
      <line x1="10" y1="20" x2="250" y2="20" stroke="#00e676" stroke-dasharray="4 4" stroke-width="1.5"/>
      <text x="14" y="14" fill="#00e676" font-size="9" font-family="monospace">Atap Penahan (Resistance)</text>
      <rect x="35" y="55" width="12" height="20" fill="#00e676" rx="2"/>
      <rect x="65" y="42" width="12" height="20" fill="#00e676" rx="2"/>
      <rect x="95" y="28" width="12" height="20" fill="#00e676" rx="2"/>
      <rect x="125" y="22" width="12" height="16" fill="#00e676" rx="2"/>
      <text x="155" y="52" fill="#fbbf24" font-size="11" font-weight="bold">Hindari FOMO Pucuk</text>
    </svg>`
  );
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
        ${done ? "✅" : "📘"} Lv.${m.level}
      </button>
    `;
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

    <div class="lesson-footer" style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="primary-btn" style="flex:1;" onclick="practiceOnLiveChart(${mod.level})">
        📈 Praktik di Grafik
      </button>
      ${
        mod.level < ACADEMY_MODULES.length
          ? `<button class="google-btn" style="flex:1;" onclick="selectAcademyLevel(${nextLevel})">Lanjut Level ${nextLevel} →</button>`
          : ""
      }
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
    fbBox.innerHTML = `⚠️ <strong>Kurang Tepat:</strong> Coba baca kembali tips di atas dan pilih jawaban yang lebih aman!`;
  }
}

function practiceOnLiveChart(level) {
  closeAcademyModal();
  switchMobileTab("chart");
  if (level === 3 || level === 6) {
    const bbcaBtn = document.querySelector('.asset-pill[data-symbol="BBCA.JK"]');
    if (bbcaBtn) selectAsset(bbcaBtn);
  }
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
