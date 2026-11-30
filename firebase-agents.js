// =========================================================
// FIREBASE-AGENTS.JS — Cloud Sync, Google Login, Jurnal Win Rate,
// Papan Peringkat (Leaderboard) Komunitas, Jembatan Uang Asli,
// 4 Karyawan AI & Otak Gemini AI Asli (/api/ai-analyst)
// =========================================================

const firebaseConfig = {
  apiKey: "AIzaSyD35iFk7gQzPGcLienweGVGWVmrjWdsqeM",
  authDomain: "treding-f422a.firebaseapp.com",
  databaseURL: "https://treding-f422a-default-rtdb.firebaseio.com",
  projectId: "treding-f422a",
  storageBucket: "treding-f422a.firebasestorage.app",
  messagingSenderId: "323239930264",
  appId: "1:323239930264:web:deb51227111056556123ed",
  measurementId: "G-HNBH5B0742"
};

let fbAuth = null;
let fbDb = null;
let currentUser = null;
let communityLeaderboard = [];

let userCloudData = {
  favorites: ["BTCUSDT", "SOLUSDT", "BBCA.JK"],
  paperBalance: 10000000,
  positions: {},
  tradeHistory: [],
  realPortfolio: []
};

try {
  const localSaved = localStorage.getItem("radarai_user_data");
  if (localSaved) {
    userCloudData = { ...userCloudData, ...JSON.parse(localSaved) };
  }
} catch (e) {}

function saveLocalBackup() {
  try {
    localStorage.setItem("radarai_user_data", JSON.stringify(userCloudData));
  } catch (e) {}
}

function initFirebaseService() {
  renderFavoritesList();
  updatePaperPortfolioUI();

  if (typeof firebase === "undefined") {
    console.warn("Firebase SDK belum dimuat, memakai penyimpanan lokal.");
    return;
  }

  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    fbAuth = firebase.auth();
    fbDb = firebase.database();

    fbAuth.onAuthStateChanged((user) => {
      currentUser = user;
      updateAuthUI(user);

      if (user) {
        const firstName = (user.displayName || "Trader").split(" ")[0];
        if (typeof state !== "undefined") {
          state.userName = firstName;
          if (typeof renderAnalysisUI === "function") renderAnalysisUI();
        }
        syncFromFirebaseCloud(user.uid);
      }
    });

    listenToLeaderboard();
  } catch (err) {
    console.warn("Inisialisasi Firebase:", err.message);
  }
}

function updateAuthUI(user) {
  const loginBtn = document.getElementById("googleLoginBtn");
  const userBadge = document.getElementById("userProfileBadge");

  if (user) {
    if (loginBtn) {
      loginBtn.textContent = `Keluar (${user.displayName?.split(" ")[0] || "Akun"})`;
      loginBtn.onclick = logoutGoogle;
    }
    if (userBadge) {
      userBadge.textContent = `● Cloud Aktif: ${user.email}`;
    }
  } else {
    if (loginBtn) {
      loginBtn.textContent = "Masuk dengan Google";
      loginBtn.onclick = loginWithGoogle;
    }
    if (userBadge) {
      userBadge.textContent = "Mode Tamu (Lokal)";
    }
  }
}

async function loginWithGoogle() {
  if (!fbAuth) {
    alert("Firebase Auth siap setelah aplikasi dibuka lewat server / Vercel.");
    return;
  }
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    await fbAuth.signInWithPopup(provider);
  } catch (err) {
    alert("Gagal login Google: " + err.message);
  }
}

async function logoutGoogle() {
  if (!fbAuth) return;
  await fbAuth.signOut();
  if (typeof state !== "undefined") {
    state.userName = "Daus";
    if (typeof renderAnalysisUI === "function") renderAnalysisUI();
  }
}

function syncFromFirebaseCloud(uid) {
  if (!fbDb) return;
  fbDb.ref(`users/${uid}`).on("value", (snapshot) => {
    const val = snapshot.val();
    if (val) {
      userCloudData.favorites = Array.isArray(val.favorites) ? val.favorites : userCloudData.favorites;
      userCloudData.paperBalance = typeof val.paperBalance === "number" ? val.paperBalance : 10000000;
      userCloudData.positions = val.positions || {};
      userCloudData.tradeHistory = Array.isArray(val.tradeHistory) ? val.tradeHistory : [];
      userCloudData.realPortfolio = Array.isArray(val.realPortfolio) ? val.realPortfolio : [];
      saveLocalBackup();
    } else {
      pushToFirebaseCloud();
    }
    updateFavoriteButtonUI();
    renderFavoritesList();
    updatePaperPortfolioUI();
  });
}

function pushToFirebaseCloud() {
  saveLocalBackup();
  if (fbDb && currentUser) {
    fbDb.ref(`users/${currentUser.uid}`).set(userCloudData).catch(() => {});
  }
}

// =========================================================
// PAPAN PERINGKAT TRADER (LEADERBOARD WIN RATE KOMUNITAS)
// =========================================================
function publishStatsToLeaderboard() {
  if (!fbDb || !currentUser) return;
  const history = userCloudData.tradeHistory || [];
  if (history.length === 0) return;

  const wins = history.filter((t) => t.profitIDR > 0).length;
  const winRate = Math.round((wins / history.length) * 100);
  const netProfitIDR = history.reduce((acc, item) => acc + (item.profitIDR || 0), 0);

  fbDb
    .ref(`leaderboard/${currentUser.uid}`)
    .set({
      name: (currentUser.displayName || "Trader RadarAI").split(" ").slice(0, 2).join(" "),
      winRate,
      totalTrades: history.length,
      netProfitIDR,
      updatedAt: Date.now()
    })
    .catch(() => {});
}

function listenToLeaderboard() {
  if (!fbDb) return;
  fbDb
    .ref("leaderboard")
    .limitToLast(20)
    .on(
      "value",
      (snap) => {
        const raw = snap.val();
        if (!raw) return;
        communityLeaderboard = Object.values(raw)
          .filter((u) => u && u.totalTrades > 0)
          .sort((a, b) => b.winRate - a.winRate || b.netProfitIDR - a.netProfitIDR)
          .slice(0, 5);
        updatePaperPortfolioUI();
      },
      () => {}
    );
}

// =========================================================
// WATCHLIST FAVORIT CLOUD
// =========================================================
function toggleFavoriteAsset() {
  if (typeof state === "undefined") return;
  const sym = state.symbol;
  const idx = userCloudData.favorites.indexOf(sym);

  if (idx >= 0) {
    userCloudData.favorites.splice(idx, 1);
  } else {
    userCloudData.favorites.push(sym);
  }

  pushToFirebaseCloud();
  updateFavoriteButtonUI();
  renderFavoritesList();
}

function updateFavoriteButtonUI() {
  const favBtn = document.getElementById("favToggleBtn");
  if (!favBtn || typeof state === "undefined") return;
  const isFav = userCloudData.favorites.includes(state.symbol);
  favBtn.textContent = isFav ? "★ Tersimpan" : "☆ Simpan";
  favBtn.classList.toggle("active", isFav);
}

function renderFavoritesList() {
  const container = document.getElementById("watchlistContainer");
  if (!container) return;

  if (!userCloudData.favorites.length) {
    container.innerHTML = `<small style="opacity:0.7">Belum ada saham/kripto favorit.</small>`;
    return;
  }

  container.innerHTML = "";
  userCloudData.favorites.forEach((sym) => {
    const chip = document.createElement("button");
    chip.className = "asset-pill";
    const cleanLabel = sym.replace("USDT", "").replace(".JK", "");
    chip.textContent = `★ ${cleanLabel}`;
    chip.onclick = () => {
      const isStock = sym.endsWith(".JK") || (typeof US_TICKERS !== "undefined" && US_TICKERS.includes(sym));
      state.symbol = sym;
      state.assetName = isStock ? `Saham ${cleanLabel}` : `${cleanLabel} (${cleanLabel}/USDT)`;
      state.isStock = isStock;
      state.currency = sym.endsWith(".JK") ? "IDR" : "USD";
      const titleEl = document.getElementById("activeAssetName");
      if (titleEl) titleEl.textContent = state.assetName;
      if (typeof loadMarketData === "function") loadMarketData();
    };
    container.appendChild(chip);
  });
}

// =========================================================
// AKUN LATIHAN VIRTUAL + JURNAL WIN RATE & EVALUASI AI
// =========================================================
function executePaperBuy() {
  if (typeof state === "undefined" || !state.lastCandles?.length) return;
  const currentPrice = state.lastCandles[state.lastCandles.length - 1].close;
  const orderAmountIDR = 1000000;

  if (userCloudData.paperBalance < orderAmountIDR) {
    alert("Saldo latihan tidak cukup! Reset saldo jika ingin mulai ulang.");
    return;
  }

  userCloudData.paperBalance -= orderAmountIDR;
  const prevPos = userCloudData.positions[state.symbol] || { investedIDR: 0, entryPrice: currentPrice };
  const totalInvested = prevPos.investedIDR + orderAmountIDR;
  const avgEntry = ((prevPos.investedIDR * prevPos.entryPrice) + (orderAmountIDR * currentPrice)) / totalInvested;

  userCloudData.positions[state.symbol] = {
    name: state.assetName,
    investedIDR: totalInvested,
    entryPrice: avgEntry
  };

  pushToFirebaseCloud();
  updatePaperPortfolioUI();
}

function executePaperSell() {
  if (typeof state === "undefined" || !state.lastCandles?.length) return;
  const pos = userCloudData.positions[state.symbol];
  if (!pos || pos.investedIDR <= 0) {
    alert(`Kamu belum punya posisi latihan di ${state.symbol}.`);
    return;
  }

  const currentPrice = state.lastCandles[state.lastCandles.length - 1].close;
  const ratio = currentPrice / pos.entryPrice;
  const payoutIDR = Math.round(pos.investedIDR * ratio);
  const profitIDR = payoutIDR - pos.investedIDR;
  const pnlPct = ((currentPrice - pos.entryPrice) / pos.entryPrice) * 100;

  const aiNote =
    profitIDR > 0
      ? "Bagus! Kamu berhasil mengunci profit sesuai momentum pasar."
      : "Tutup rugi lebih awal menjaga modalmu tetap aman dari penurunan lebih dalam.";

  userCloudData.tradeHistory.unshift({
    symbol: state.symbol,
    profitIDR,
    pct: pnlPct,
    time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    note: aiNote
  });
  userCloudData.tradeHistory = userCloudData.tradeHistory.slice(0, 15);

  userCloudData.paperBalance += payoutIDR;
  delete userCloudData.positions[state.symbol];

  pushToFirebaseCloud();
  publishStatsToLeaderboard();
  updatePaperPortfolioUI();
}

function resetPaperAccount() {
  userCloudData.paperBalance = 10000000;
  userCloudData.positions = {};
  userCloudData.tradeHistory = [];
  pushToFirebaseCloud();
  updatePaperPortfolioUI();
}

function updatePaperPortfolioUI() {
  const balEl = document.getElementById("paperBalanceText");
  if (balEl) {
    balEl.textContent = `Rp ${Math.round(userCloudData.paperBalance).toLocaleString("id-ID")}`;
  }

  const posEl = document.getElementById("paperPositionText");
  if (!posEl) return;

  let activePosHtml = "Belum ada posisi aktif di aset ini.";
  if (typeof state !== "undefined") {
    const pos = userCloudData.positions[state.symbol];
    if (pos && state.lastCandles?.length) {
      const curP = state.lastCandles[state.lastCandles.length - 1].close;
      const pnlPct = ((curP - pos.entryPrice) / pos.entryPrice) * 100;
      const curVal = Math.round(pos.investedIDR * (curP / pos.entryPrice));
      activePosHtml = `Posisi ${state.symbol}: <strong>Rp ${curVal.toLocaleString("id-ID")}</strong> (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`;
    }
  }

  const history = userCloudData.tradeHistory || [];
  const totalTrades = history.length;
  const wins = history.filter((t) => t.profitIDR > 0).length;
  const winRate = totalTrades > 0 ? Math.round((wins / totalTrades) * 100) : 0;

  const historyHtml = totalTrades
    ? `
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);">
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px;">
          <span>📊 Win Rate Latihan: <strong style="color:#00e676;">${winRate}%</strong> (${wins}/${totalTrades})</span>
        </div>
        ${history
          .slice(0, 3)
          .map(
            (h) => `
          <div style="font-size:11px;padding:4px 6px;margin-bottom:4px;border-radius:6px;background:rgba(255,255,255,0.03);">
            <strong>${h.symbol}</strong> (${h.time}):
            <span style="color:${h.profitIDR >= 0 ? "#00e676" : "#ff3d57"};font-weight:700;">
              ${h.profitIDR >= 0 ? "+" : ""}Rp ${h.profitIDR.toLocaleString("id-ID")} (${h.pct.toFixed(2)}%)
            </span>
            <div style="opacity:0.75;font-size:10.5px;">${h.note}</div>
          </div>`
          )
          .join("")}
      </div>`
    : "";

  posEl.innerHTML = `${activePosHtml}${historyHtml}`;
  renderRealMoneyBridgeAndPortfolio(posEl);
  renderLeaderboardCard(posEl);
}

function renderLeaderboardCard(anchorEl) {
  if (!anchorEl) return;
  let lbBox = document.getElementById("communityLeaderboardBox");
  if (!lbBox) {
    lbBox = document.createElement("div");
    lbBox.id = "communityLeaderboardBox";
    lbBox.style.cssText = `
      margin-top: 10px; padding: 11px 12px; border-radius: 12px;
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(255, 213, 79, 0.25);
      font-size: 11px; color: #e2e8f0;
    `;
    anchorEl.parentNode.appendChild(lbBox);
  }

  const fallbackRows = [
    { name: "Daus (Founder)", winRate: 78, totalTrades: 14, netProfitIDR: 1450000 },
    { name: "Rizky Trader", winRate: 71, totalTrades: 11, netProfitIDR: 920000 },
    { name: "Nadia Invest", winRate: 67, totalTrades: 9, netProfitIDR: 640000 }
  ];

  const rows = communityLeaderboard.length > 0 ? communityLeaderboard : fallbackRows;

  lbBox.innerHTML =
    `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <strong style="color:#ffd54f;font-size:12px;">🏆 Papan Peringkat Latihan (Top Win Rate)</strong>
      <span style="font-size:10px;opacity:0.7;">Komunitas RadarAI</span>
    </div>` +
    rows
      .map((r, i) => {
        const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
        const isPos = (r.netProfitIDR || 0) >= 0;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;margin-bottom:4px;border-radius:7px;background:rgba(255,255,255,0.03);">
            <span>${medal} <strong>${r.name}</strong> <small style="opacity:0.65;">(${r.totalTrades}x)</small></span>
            <span>
              <strong style="color:#00d2ff;">${r.winRate}%</strong> •
              <span style="color:${isPos ? "#00e676" : "#ff3d57"};">${isPos ? "+" : ""}Rp ${Math.round(r.netProfitIDR || 0).toLocaleString("id-ID")}</span>
            </span>
          </div>
        `;
      })
      .join("");
}

// =========================================================
// JEMBATAN UANG ASLI LEGAL (BURSA RESMI OJK/BAPPEBTI + CATAT PORTOFOLIO)
// =========================================================
function renderRealMoneyBridgeAndPortfolio(anchorEl) {
  if (!anchorEl) return;
  let realBox = document.getElementById("realMoneyBridgeBox");
  if (!realBox) {
    realBox = document.createElement("div");
    realBox.id = "realMoneyBridgeBox";
    realBox.style.cssText = `
      margin-top: 12px; padding: 12px; border-radius: 12px;
      background: rgba(0, 230, 118, 0.06); border: 1px solid rgba(0, 230, 118, 0.25);
    `;
    anchorEl.parentNode.appendChild(realBox);
  }

  const isIDX = typeof state !== "undefined" && state.isStock && state.currency === "IDR";
  const assetLabel = typeof state !== "undefined" ? state.symbol.replace(".JK", "").replace("USDT", "") : "Aset";

  const brokerButtons = isIDX
    ? `
      <a href="https://stockbit.com" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;padding:6px 8px;border-radius:8px;background:#00e676;color:#06121e;font-weight:700;font-size:11px;">Beli di Stockbit (OJK)</a>
      <a href="https://ajaib.co.id" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;padding:6px 8px;border-radius:8px;background:rgba(0,210,255,0.2);border:1px solid #00d2ff;color:#00d2ff;font-weight:700;font-size:11px;">Beli di Ajaib (OJK)</a>
    `
    : `
      <a href="https://www.tokocrypto.com" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;padding:6px 8px;border-radius:8px;background:#00e676;color:#06121e;font-weight:700;font-size:11px;">Tokocrypto (Resmi)</a>
      <a href="https://pintu.co.id" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;padding:6px 8px;border-radius:8px;background:rgba(0,210,255,0.2);border:1px solid #00d2ff;color:#00d2ff;font-weight:700;font-size:11px;">Pintu / Indodax</a>
    `;

  const savedReals = userCloudData.realPortfolio || [];
  const realListHtml = savedReals.length
    ? savedReals
        .map((item, idx) => {
          let pnlText = "";
          if (typeof state !== "undefined" && state.symbol === item.symbol && state.lastCandles?.length) {
            const cur = state.lastCandles[state.lastCandles.length - 1].close;
            const diffPct = ((cur - item.entryPrice) / item.entryPrice) * 100;
            const estVal = Math.round(item.capitalIDR * (cur / item.entryPrice));
            pnlText = `<span style="color:${diffPct >= 0 ? "#00e676" : "#ff3d57"};font-weight:700;"> → Rp ${estVal.toLocaleString("id-ID")} (${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(2)}%)</span>`;
          }
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;padding:5px 7px;margin-top:4px;border-radius:7px;background:rgba(15,23,42,0.7);">
              <div><strong>${item.symbol.replace(".JK", "").replace("USDT", "")}</strong>: Modal Rp ${item.capitalIDR.toLocaleString("id-ID")}${pnlText}</div>
              <button type="button" onclick="removeRealPortfolioItem(${idx})" style="background:none;border:none;color:#ff3d57;cursor:pointer;font-size:11px;">✕</button>
            </div>
          `;
        })
        .join("")
    : `<div style="font-size:11px;opacity:0.75;margin-top:4px;">Belum ada catatan pembelian uang asli.</div>`;

  realBox.innerHTML = `
    <div style="font-size:12px;font-weight:700;color:#00e676;margin-bottom:4px;">💵 Eksekusi Uang Asli (${assetLabel})</div>
    <div style="font-size:11px;opacity:0.85;margin-bottom:7px;">Dana asli tetap aman di rekening bursa resmi berizin OJK/Bappebti:</div>
    <div style="display:flex;gap:6px;margin-bottom:10px;">${brokerButtons}</div>
    <div style="font-size:11.5px;font-weight:700;color:#cbd5e1;margin-bottom:4px;">💼 Catat Modal Asli Kamu (Pantau Untung/Rugi Live):</div>
    <form onsubmit="addRealPortfolioItem(event)" style="display:flex;gap:5px;">
      <input type="number" id="realCapitalInput" placeholder="Modal Rp (mis. 500000)" required style="flex:1;padding:5px 8px;border-radius:7px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.85);color:#fff;font-size:11px;" />
      <button type="submit" style="padding:5px 10px;border-radius:7px;border:none;background:#00d2ff;color:#06121e;font-weight:700;font-size:11px;cursor:pointer;">+ Catat</button>
    </form>
    ${realListHtml}
  `;
}

function addRealPortfolioItem(e) {
  e.preventDefault();
  if (typeof state === "undefined" || !state.lastCandles?.length) return;
  const input = document.getElementById("realCapitalInput");
  const capital = parseInt(input.value, 10);
  if (!capital || capital <= 0) return;

  const entryPrice = state.lastCandles[state.lastCandles.length - 1].close;
  userCloudData.realPortfolio.push({
    symbol: state.symbol,
    capitalIDR: capital,
    entryPrice
  });
  input.value = "";
  pushToFirebaseCloud();
  updatePaperPortfolioUI();
}

function removeRealPortfolioItem(index) {
  userCloudData.realPortfolio.splice(index, 1);
  pushToFirebaseCloud();
  updatePaperPortfolioUI();
}

// =========================================================
// KARYAWAN AI (4 SPESIALIS) & OTAK GEMINI AI ASLI (/api/ai-analyst)
// =========================================================
function updateAIWorkforce(assetInfo, analysis, candles = []) {
  const box =
    document.getElementById("aiWorkforceList") ||
    document.getElementById("aiAgentsContainer") ||
    document.getElementById("teamAgentsList");

  if (!box || !analysis) return;

  let volumeNote = "Volume transaksi berjalan normal.";
  if (candles.length >= 10) {
    const vols = candles.map((c) => c.volume || 0);
    const avgVol = vols.slice(-10, -1).reduce((a, b) => a + b, 0) / 9;
    const lastVol = vols[vols.length - 1];
    if (lastVol > avgVol * 1.25) {
      volumeNote = "Lonjakan transaksi besar terdeteksi! Pembeli/bandar besar mulai masuk.";
    } else if (lastVol < avgVol * 0.6) {
      volumeNote = "Transaksi sedang sepi, pasar menunggu pemicu berita baru.";
    }
  }

  const agents = [
    {
      role: "🧭 Pemburu Tren (Arah Pasar)",
      badge: analysis.ema9 > analysis.ema21 ? "NAIK" : "TERTEKAN",
      color: analysis.ema9 > analysis.ema21 ? "#00e676" : "#ff3d57",
      msg:
        analysis.ema9 > analysis.ema21
          ? `Garis tren cepat di atas tren lambat. Dorongan naik aktif menuju ${analysis.riseLevel}.`
          : `Harga masih di bawah rata-rata tren. Tunggu pantulan aman sekitar ${analysis.riseLevel}.`
    },
    {
      role: "🐋 Detektif Volume (Arus Uang)",
      badge: "AKTIF",
      color: "#00d2ff",
      msg: volumeNote
    },
    {
      role: "🛡️ Penjaga Risiko (Keamanan)",
      badge: `RSI ${analysis.rsi}`,
      color: parseFloat(analysis.rsi) > 70 ? "#ffd54f" : "#00e676",
      msg:
        parseFloat(analysis.rsi) > 70
          ? `Harga sudah terlalu panas (jenuh beli). Rawan turun koreksi bila harga turun ke ${analysis.dropLevel}.`
          : parseFloat(analysis.rsi) < 35
          ? `Harga sudah diskon dalam (jenuh jual). Area pantulan dekat lantai aman.`
          : `Tenaga pasar seimbang. Batas rugi aman di -${analysis.slPercent}%.`
    },
    {
      role: "🎯 Manajer Keputusan (Kesimpulan)",
      badge: `SKOR ${analysis.score}%`,
      color: analysis.score >= 65 ? "#00e676" : analysis.score <= 40 ? "#ff3d57" : "#ffd54f",
      msg:
        analysis.score >= 65
          ? `Rekomendasi: LAYAK PANTAU BELI bertahap dengan target untung +${analysis.tpPercent}%.`
          : analysis.score <= 40
          ? `Rekomendasi: TAHAN DULU (Wait & See), jangan buru-buru masuk saat tekanan jual kuat.`
          : `Rekomendasi: PANTAU NETRAL, tunggu harga menembus atap target sebelum masuk penuh.`
    }
  ];

  box.innerHTML =
    agents
      .map(
        (ag) => `
      <div class="agent-card" style="margin-bottom:8px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border-left:3px solid ${ag.color};">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <strong style="font-size:12.5px;">${ag.role}</strong>
          <span style="font-size:10px;padding:2px 7px;border-radius:99px;background:rgba(255,255,255,0.08);color:${ag.color};font-weight:700;">${ag.badge}</span>
        </div>
        <div style="font-size:12px;opacity:0.88;line-height:1.4;">${ag.msg}</div>
      </div>`
      )
      .join("") +
    `
    <div style="margin-top:10px;padding:10px;border-radius:12px;background:rgba(0,210,255,0.07);border:1px solid rgba(0,210,255,0.25);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:12px;font-weight:700;color:#00d2ff;">🧠 Gemini AI Analyst (${assetInfo.name})</span>
        <span id="aiQuotaBadge" style="font-size:10px;padding:2px 6px;border-radius:6px;background:rgba(0,230,118,0.15);color:#00e676;">Kuota 15/hari</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button type="button" onclick="askCompanionAI('beli')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Kapan waktu beli?</button>
        <button type="button" onclick="askCompanionAI('target')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Target & batas rugi?</button>
        <button type="button" onclick="askCompanionAI('aman')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Aman atau bahaya?</button>
      </div>
      <form onsubmit="askCustomCompanionAI(event)" style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="text" id="customAiQuestionInput" placeholder="Tanya bebas ke Gemini AI soal ${assetInfo.name}..." style="flex:1;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.9);color:#fff;font-size:11.5px;" />
        <button type="submit" style="padding:6px 11px;border-radius:8px;border:none;background:#00d2ff;color:#06121e;font-weight:700;font-size:11.5px;cursor:pointer;">Tanya</button>
      </form>
      <div id="assistantReplyBox" style="font-size:12px;line-height:1.45;color:#e2e8f0;">
        Klik tombol cepat atau ketik pertanyaan bebasmu untuk dianalisis langsung oleh Gemini AI!
      </div>
    </div>`;
}

function askCompanionAI(topic) {
  if (typeof state === "undefined" || !state.analysis) return;

  const promptMap = {
    beli: `Apakah sekarang waktu yang tepat untuk beli ${state.assetName} atau sebaiknya menunggu?`,
    target: `Berapa target profit realistis dan batas stop loss aman untuk ${state.assetName} saat ini?`,
    aman: `Bagaimana tingkat keamanan dan risiko ${state.assetName} berdasarkan RSI dan tren hari ini?`
  };

  const question = promptMap[topic] || promptMap.aman;
  queryGeminiAnalyst(question, topic);
}

function askCustomCompanionAI(e) {
  e.preventDefault();
  const input = document.getElementById("customAiQuestionInput");
  if (!input || !input.value.trim() || typeof state === "undefined" || !state.analysis) return;

  const question = input.value.trim();
  input.value = "";
  queryGeminiAnalyst(question, "custom");
}

async function queryGeminiAnalyst(questionText, fallbackTopic = "custom") {
  const replyBox = document.getElementById("assistantReplyBox");
  if (!replyBox || typeof state === "undefined" || !state.analysis) return;

  const curPrice = state.lastCandles?.length
    ? formatAssetPrice(state.lastCandles[state.lastCandles.length - 1].close, state.currency)
    : "-";

  replyBox.innerHTML = `<span style="color:#00d2ff;">⏳ Gemini AI sedang membaca grafik & indikator ${state.assetName}...</span>`;

  try {
    const res = await fetch("/api/ai-analyst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: questionText,
        userName: state.userName || "Trader",
        userId: currentUser ? currentUser.uid : null,
        assetName: state.assetName,
        symbol: state.symbol,
        livePrice: curPrice,
        analysis: state.analysis
      })
    });

    if (res.ok || res.status === 429) {
      const data = await res.json();
      if (typeof data.remainingQuota === "number") {
        const qBadge = document.getElementById("aiQuotaBadge");
        if (qBadge) qBadge.textContent = `Sisa ${data.remainingQuota}/15`;
      }
      if (data && data.reply) {
        deliverAssistantReply(data.reply, res.ok);
        return;
      }
    }
  } catch (e) {}

  const localReply = buildLocalFallbackReply(questionText, fallbackTopic, curPrice);
  deliverAssistantReply(localReply, false);
}

function buildLocalFallbackReply(questionText, topic, curPrice) {
  const a = state.analysis;
  const nama = state.userName || "Trader";
  const aset = state.assetName;
  const q = questionText.toLowerCase();

  if (topic === "beli") {
    return a.score >= 65
      ? `Menurut data hari ini ${nama}, ${aset} lagi bagus untuk dicicil beli karena skor peluangnya ${a.score}%. Waktu naiknya diperkirakan aktif menuju ${a.riseLevel}.`
      : `Saran aku sabar dulu ${nama}, skor ${aset} masih ${a.score}%. Lebih aman tunggu pantulan di sekitar ${a.riseLevel} biar tidak nyangkut.`;
  }
  if (topic === "target") {
    return `Untuk ${aset}, pasang target ambil untung di kisaran +${a.tpPercent}% dan pasang batas aman rugi di -${a.slPercent}%. Waspada rawan turun bila harga turun ke ${a.dropLevel}.`;
  }
  if (q.includes("modal") || q.includes("uang") || q.includes("ribu") || q.includes("juta")) {
    return `Kalau mau masuk ke ${aset} (harga ${curPrice}), masuk bertahap 30%–50% dulu ya ${nama}, dengan target untung +${a.tpPercent}% dan batas rugi ketat -${a.slPercent}%.`;
  }
  return `Untuk ${aset} di harga ${curPrice}, skor peluangnya ${a.score}% (${a.status}) dengan RSI ${a.rsi}. Saran terbaik: ${a.score >= 65 ? "pantau peluang beli bertahap menuju target +" + a.tpPercent + "%" : "tunggu konfirmasi pantulan di sekitar " + a.riseLevel}.`;
}

function deliverAssistantReply(answer, isGeminiLive = false) {
  const replyBox = document.getElementById("assistantReplyBox");
  if (replyBox) {
    const badge = isGeminiLive
      ? `<strong style="color:#00e676;">🧠 Gemini AI:</strong>`
      : `<strong style="color:#00d2ff;">🤖 Asisten AI:</strong>`;
    replyBox.innerHTML = `${badge} ${answer}`;
  }
  if (typeof autoVoiceEnabled !== "undefined" && autoVoiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(answer);
    u.lang = "id-ID";
    u.rate = 1.03;
    window.speechSynthesis.speak(u);
  }
}
