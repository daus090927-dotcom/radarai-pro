// =========================================================
// FIREBASE-AGENTS.JS — Cloud Sync Hemat Kuota, Google Login
// + Nama Panggilan Kustom per UID, Leaderboard & Gemini AI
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

const USER_DATA_LOCAL_KEY = "radarai_user_data";
const USER_NAME_STORAGE_KEY = "radarai_user_display_name_v2";
const USER_OWNER_UID_KEY = "radarai_user_data_owner_uid";
const NICKNAME_STORAGE_PREFIX = "radarai_nickname_";
const USER_CLOUD_TS_PREFIX = "radarai_user_cloud_ts_v1_";
const LEADERBOARD_CACHE_KEY = "radarai_leaderboard_cache_v1";
const LEADERBOARD_SIG_KEY = "radarai_leaderboard_sig_v1";

const USER_CLOUD_TTL_MS = 5 * 60 * 1000;   // Cache data user 5 menit per UID
const LEADERBOARD_TTL_MS = 15 * 60 * 1000; // Cache papan peringkat 15 menit
const MAX_TRADE_HISTORY = 100;             // Batasi ukuran riwayat di cloud

let fbAuth = null;
let fbDb = null;
let currentUser = null;
let activeSyncedUid = null;
let communityLeaderboard = [];
let isInteractiveGoogleLogin = false;
window.__firebaseAuthResolved = false;

let userCloudData = {
  nickname: "",
  favorites: ["GC=F", "EURUSD=X", "BTCUSDT", "BBCA.JK"],
  paperBalance: 10000000,
  positions: {},
  tradeHistory: [],
  realPortfolio: []
};

function safeLocalGet(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch (e) {
    return "";
  }
}

function safeLocalSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {}
}

function safeLocalRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (e) {}
}

function safeEscapeHtml(str) {
  if (typeof escapeHtml === "function") return escapeHtml(str);
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getDefaultUserCloudData() {
  return {
    nickname: "",
    favorites: ["GC=F", "EURUSD=X", "BTCUSDT", "BBCA.JK"],
    paperBalance: 10000000,
    positions: {},
    tradeHistory: [],
    realPortfolio: []
  };
}

try {
  const localSaved = safeLocalGet(USER_DATA_LOCAL_KEY);
  if (localSaved) {
    userCloudData = { ...getDefaultUserCloudData(), ...JSON.parse(localSaved) };
  }
} catch (e) {}

function saveLocalBackup() {
  try {
    if (Array.isArray(userCloudData.tradeHistory) && userCloudData.tradeHistory.length > MAX_TRADE_HISTORY) {
      userCloudData.tradeHistory = userCloudData.tradeHistory.slice(-MAX_TRADE_HISTORY);
    }
    safeLocalSet(USER_DATA_LOCAL_KEY, JSON.stringify(userCloudData));
  } catch (e) {}
}

// =========================================================
// HELPER NAMA PANGGILAN KUSTOM PER AKUN GOOGLE (UID)
// =========================================================
function getNicknameStorageKey(uid) {
  return `${NICKNAME_STORAGE_PREFIX}${uid}`;
}

function getGoogleFirstName(user) {
  if (!user) return "Trader";
  const raw = user.displayName || (user.email ? user.email.split("@")[0] : "") || "Trader";
  const first = String(raw).trim().split(/\s+/)[0] || "Trader";
  return first.slice(0, 24);
}

function getEffectiveDisplayName(user) {
  if (!user) return "Trader";
  const cloudNick = typeof userCloudData.nickname === "string" ? userCloudData.nickname.trim() : "";
  if (cloudNick) return cloudNick.slice(0, 24);

  const localNick = safeLocalGet(getNicknameStorageKey(user.uid)).trim();
  if (localNick) return localNick.slice(0, 24);

  return getGoogleFirstName(user);
}

function hasSavedNicknameForUser(user) {
  if (!user) return false;
  const cloudNick = typeof userCloudData.nickname === "string" ? userCloudData.nickname.trim() : "";
  const localNick = safeLocalGet(getNicknameStorageKey(user.uid)).trim();
  return Boolean(cloudNick || localNick);
}

function applyNicknameFallbackToUI(name) {
  const cleanName = String(name || "Trader").trim().slice(0, 24) || "Trader";
  if (typeof applyUserIdentityToUI === "function") {
    applyUserIdentityToUI(cleanName);
    return;
  }
  if (typeof state !== "undefined") {
    state.userName = cleanName;
  }
  safeLocalSet(USER_NAME_STORAGE_KEY, cleanName);
  const topName = document.getElementById("topGreetingUserName");
  const sideName = document.getElementById("sidebarUserName");
  const avatar = document.getElementById("sidebarAvatar");
  if (topName) topName.textContent = `Halo, ${cleanName}`;
  if (sideName) sideName.textContent = cleanName;
  if (avatar) avatar.textContent = cleanName.charAt(0).toUpperCase();
}

function showGoogleLoginStep(isChecking = false) {
  const gate = document.getElementById("userLoginGate");
  const stepGoogle = document.getElementById("gateStepGoogle");
  const stepNick = document.getElementById("gateStepNickname");
  const statusHint = document.getElementById("gateGoogleStatusText");
  const googleBtn = stepGoogle ? stepGoogle.querySelector("button") : null;

  if (stepGoogle) stepGoogle.style.display = "block";
  if (stepNick) stepNick.style.display = "none";

  if (googleBtn) {
    googleBtn.disabled = Boolean(isChecking);
    googleBtn.style.opacity = isChecking ? "0.7" : "1";
    if (!googleBtn.dataset.defaultLabel) {
      googleBtn.dataset.defaultLabel = googleBtn.textContent.trim();
    }
    googleBtn.textContent = isChecking ? "Memeriksa profil akun..." : googleBtn.dataset.defaultLabel;
  }
  if (statusHint) {
    statusHint.textContent = isChecking
      ? "Sedang mengambil nama panggilan tersimpan dari cloud..."
      : "Setelah masuk, kamu bisa mengatur nama panggilan pilihanmu sendiri.";
  }
  if (gate) gate.style.display = "flex";
}

function showNicknameStep(prefillName = "") {
  const gate = document.getElementById("userLoginGate");
  const stepGoogle = document.getElementById("gateStepGoogle");
  const stepNick = document.getElementById("gateStepNickname");
  const inp = document.getElementById("gateNameInput");

  if (stepGoogle) stepGoogle.style.display = "none";
  if (stepNick) stepNick.style.display = "block";
  if (inp) {
    inp.value = String(prefillName || "").trim().slice(0, 24);
    setTimeout(() => inp.focus(), 60);
  }
  if (gate) gate.style.display = "flex";
}

function submitNicknameAfterGoogle(e) {
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  if (!currentUser) {
    showGoogleLoginStep(false);
    return;
  }

  const inp = document.getElementById("gateNameInput");
  const nick = String(inp?.value || "").replace(/\s+/g, " ").trim().slice(0, 24);
  if (!nick) {
    if (inp) inp.focus();
    return;
  }

  userCloudData.nickname = nick;
  safeLocalSet(getNicknameStorageKey(currentUser.uid), nick);
  safeLocalSet(USER_NAME_STORAGE_KEY, nick);

  // Kirim hanya field nickname via .update() agar hemat kuota tulis Firebase
  pushToFirebaseCloud({ nickname: nick });

  // Jika pengguna sudah punya riwayat latihan, perbarui nama di leaderboard
  if (Array.isArray(userCloudData.tradeHistory) && userCloudData.tradeHistory.length > 0) {
    publishStatsToLeaderboard();
  }

  applyNicknameFallbackToUI(nick);
  updateAuthUI(currentUser);
  if (typeof renderAnalysisUI === "function") renderAnalysisUI();

  const gate = document.getElementById("userLoginGate");
  if (gate) gate.style.display = "none";

  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
  if (typeof loadDailyGreetingPulse === "function") {
    loadDailyGreetingPulse(true);
  }
}

window.getNicknameStorageKey = getNicknameStorageKey;
window.getGoogleFirstName = getGoogleFirstName;
window.getEffectiveDisplayName = getEffectiveDisplayName;
window.hasSavedNicknameForUser = hasSavedNicknameForUser;
window.showGoogleLoginStep = showGoogleLoginStep;
window.showNicknameStep = showNicknameStep;
window.submitNicknameAfterGoogle = submitNicknameAfterGoogle;

// =========================================================
// INISIALISASI FIREBASE & LISTENER AUTH SATU PINTU
// =========================================================
function initFirebaseService() {
  renderFavoritesList();
  updatePaperPortfolioUI();

  if (typeof firebase === "undefined") {
    window.__firebaseAuthResolved = true;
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
      window.__firebaseAuthResolved = true;
      currentUser = user;

      if (user) {
        const lastOwner = safeLocalGet(USER_OWNER_UID_KEY);
        if (lastOwner && lastOwner !== user.uid) {
          // Reset data lokal akun sebelumnya agar tidak terbawa ke akun baru
          userCloudData = getDefaultUserCloudData();
          saveLocalBackup();
          safeLocalRemove(USER_NAME_STORAGE_KEY);
          activeSyncedUid = null;
        }

        const savedLocalNick = safeLocalGet(getNicknameStorageKey(user.uid)).trim();
        const firstGoogle = getGoogleFirstName(user);

        if (savedLocalNick) {
          userCloudData.nickname = savedLocalNick;
          applyNicknameFallbackToUI(savedLocalNick);
          const gate = document.getElementById("userLoginGate");
          if (gate) gate.style.display = "none";
        } else {
          // Tahan sebentar di layar cek cloud agar pengguna lama di perangkat baru tidak langsung diminta isi ulang
          showGoogleLoginStep(true);
        }

        updateAuthUI(user);

        if (activeSyncedUid !== user.uid) {
          activeSyncedUid = user.uid;
          syncFromFirebaseCloud(user.uid, false, () => {
            if (!currentUser || currentUser.uid !== user.uid) return;

            const finalNick = (
              (typeof userCloudData.nickname === "string" ? userCloudData.nickname.trim() : "") ||
              safeLocalGet(getNicknameStorageKey(user.uid)).trim()
            ).slice(0, 24);

            const shouldSpeakGreeting = isInteractiveGoogleLogin;
            isInteractiveGoogleLogin = false;

            if (finalNick) {
              userCloudData.nickname = finalNick;
              safeLocalSet(getNicknameStorageKey(user.uid), finalNick);
              applyNicknameFallbackToUI(finalNick);
              updateAuthUI(user);
              if (typeof renderAnalysisUI === "function") renderAnalysisUI();

              const gate = document.getElementById("userLoginGate");
              if (gate) gate.style.display = "none";

              if (shouldSpeakGreeting && typeof loadDailyGreetingPulse === "function") {
                loadDailyGreetingPulse(true);
              }
            } else {
              // Akun baru / nickname belum pernah disimpan -> munculkan langkah 2 sekali
              showNicknameStep(firstGoogle);
            }
          });
        }
      } else {
        activeSyncedUid = null;
        isInteractiveGoogleLogin = false;
        updateAuthUI(null);
        showGoogleLoginStep(false);
      }
    });

    // Hanya baca leaderboard jika elemen UI leaderboard memang ada di halaman ini
    listenToLeaderboard(false);
  } catch (err) {
    window.__firebaseAuthResolved = true;
    console.warn("Inisialisasi Firebase:", err.message);
  }
}

function updateAuthUI(user) {
  const loginBtn = document.getElementById("googleLoginBtn");
  const logoutBtn = document.getElementById("googleLogoutBtn");
  const nameEl = document.getElementById("sidebarUserName");
  const statusEl = document.getElementById("sidebarUserStatus");
  const avatarEl = document.getElementById("sidebarAvatar");

  if (user) {
    const displayNick = getEffectiveDisplayName(user);
    if (nameEl) nameEl.textContent = displayNick;
    if (statusEl) {
      statusEl.textContent = "Cloud Tersinkron • Ubah Nama";
      statusEl.style.color = "#34d399";
    }
    if (avatarEl) avatarEl.textContent = displayNick.charAt(0).toUpperCase();
    if (loginBtn) loginBtn.style.display = "none";
    if (logoutBtn) {
      logoutBtn.style.display = "block";
      logoutBtn.onclick = logoutUser;
    }
  } else {
    if (nameEl) nameEl.textContent = "Belum Login";
    if (statusEl) {
      statusEl.textContent = "Masuk dengan Google";
      statusEl.style.color = "#facc15";
    }
    if (avatarEl) avatarEl.textContent = "G";
    if (loginBtn) {
      loginBtn.style.display = "block";
      loginBtn.textContent = "Login Google";
      loginBtn.onclick = loginWithGoogle;
    }
    if (logoutBtn) logoutBtn.style.display = "none";
  }
}

async function loginWithGoogle() {
  window.__allowUserGoogleLogin = true;
  if (!fbAuth) {
    window.__allowUserGoogleLogin = false;
    alert("Firebase Auth siap setelah aplikasi dibuka lewat server / Vercel.");
    return;
  }
  try {
    isInteractiveGoogleLogin = true;
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await fbAuth.signInWithPopup(provider);
  } catch (err) {
    isInteractiveGoogleLogin = false;
    if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") {
      alert("Gagal login Google: " + err.message);
    }
  } finally {
    window.__allowUserGoogleLogin = false;
  }
}

async function logoutUser() {
  if (fbDb && activeSyncedUid) {
    try { fbDb.ref(`users/${activeSyncedUid}`).off(); } catch (e) {}
  }
  activeSyncedUid = null;
  isInteractiveGoogleLogin = false;
  userCloudData = getDefaultUserCloudData();
  safeLocalRemove(USER_NAME_STORAGE_KEY);
  safeLocalRemove(USER_OWNER_UID_KEY);
  saveLocalBackup();

  if (typeof state !== "undefined") {
    state.userName = "";
    if (typeof renderAnalysisUI === "function") renderAnalysisUI();
  }
  const topName = document.getElementById("topGreetingUserName");
  if (topName) topName.textContent = "Halo, Trader";

  if (!fbAuth) {
    updateAuthUI(null);
    showGoogleLoginStep(false);
    return;
  }
  await fbAuth.signOut();
  updateAuthUI(null);
  showGoogleLoginStep(false);
}
const logoutGoogle = logoutUser;

// Hemat koneksi & unduhan: pakai .once("value") + cache TTL 5 menit per UID
function syncFromFirebaseCloud(uid, force = false, onDone = null) {
  if (!fbDb || !uid) {
    if (typeof onDone === "function") onDone(false);
    return;
  }

  const tsKey = `${USER_CLOUD_TS_PREFIX}${uid}`;
  const lastSync = Number(safeLocalGet(tsKey) || "0");
  const lastOwner = safeLocalGet(USER_OWNER_UID_KEY);

  if (!force && lastOwner === uid && Date.now() - lastSync < USER_CLOUD_TTL_MS) {
    const cachedNick = safeLocalGet(getNicknameStorageKey(uid)).trim();
    if (cachedNick && !userCloudData.nickname) {
      userCloudData.nickname = cachedNick;
    }
    updateFavoriteButtonUI();
    renderFavoritesList();
    updatePaperPortfolioUI();
    if (typeof onDone === "function") onDone(true);
    return;
  }

  fbDb
    .ref(`users/${uid}`)
    .once("value")
    .then((snapshot) => {
      if (currentUser && currentUser.uid !== uid) return;

      const val = snapshot.val();
      if (val && typeof val === "object") {
        userCloudData.nickname = typeof val.nickname === "string" ? val.nickname.trim().slice(0, 24) : "";
        userCloudData.favorites = Array.isArray(val.favorites)
          ? val.favorites
          : getDefaultUserCloudData().favorites;
        userCloudData.paperBalance = typeof val.paperBalance === "number" ? val.paperBalance : 10000000;
        userCloudData.positions = val.positions || {};
        userCloudData.tradeHistory = Array.isArray(val.tradeHistory)
          ? val.tradeHistory.slice(-MAX_TRADE_HISTORY)
          : [];
        userCloudData.realPortfolio = Array.isArray(val.realPortfolio) ? val.realPortfolio : [];

        if (userCloudData.nickname) {
          safeLocalSet(getNicknameStorageKey(uid), userCloudData.nickname);
          safeLocalSet(USER_NAME_STORAGE_KEY, userCloudData.nickname);
        } else {
          // Kosongkan cache lokal bila akun di cloud memang belum punya nickname
          safeLocalRemove(getNicknameStorageKey(uid));
        }
        saveLocalBackup();
      } else {
        if (lastOwner && lastOwner !== uid) {
          userCloudData = getDefaultUserCloudData();
        }
        saveLocalBackup();
        pushToFirebaseCloud();
      }

      safeLocalSet(USER_OWNER_UID_KEY, uid);
      safeLocalSet(tsKey, String(Date.now()));
      updateFavoriteButtonUI();
      renderFavoritesList();
      updatePaperPortfolioUI();
      if (typeof onDone === "function") onDone(true);
    })
    .catch(() => {
      if (currentUser && currentUser.uid !== uid) return;
      if (typeof onDone === "function") onDone(false);
    });
}

// Kirim hanya field yang berubah (patch) via .update() agar hemat kuota tulis
function pushToFirebaseCloud(patch = null) {
  saveLocalBackup();
  if (!fbDb || !currentUser) return;

  const userRef = fbDb.ref(`users/${currentUser.uid}`);
  if (patch && typeof patch === "object") {
    userRef.update(patch).catch(() => {});
  } else {
    userRef.set(userCloudData).catch(() => {});
  }
  safeLocalSet(USER_OWNER_UID_KEY, currentUser.uid);
  safeLocalSet(`${USER_CLOUD_TS_PREFIX}${currentUser.uid}`, String(Date.now()));
}

function publishStatsToLeaderboard() {
  if (!fbDb || !currentUser) return;
  const history = userCloudData.tradeHistory || [];
  if (history.length === 0) return;

  const wins = history.filter((t) => t.profitIDR > 0).length;
  const winRate = Math.round((wins / history.length) * 100);
  const netProfitIDR = history.reduce((acc, item) => acc + (item.profitIDR || 0), 0);
  const displayName = (getEffectiveDisplayName(currentUser) || "Trader RadarAI").slice(0, 28);
  const signature = `${currentUser.uid}|${displayName}|${winRate}|${history.length}|${Math.round(netProfitIDR)}`;

  // Hindari penulisan ulang identik ke Firebase
  if (safeLocalGet(LEADERBOARD_SIG_KEY) === signature) return;

  fbDb
    .ref(`leaderboard/${currentUser.uid}`)
    .set({
      name: displayName,
      winRate,
      totalTrades: history.length,
      netProfitIDR: Math.round(netProfitIDR),
      updatedAt: Date.now()
    })
    .then(() => {
      safeLocalSet(LEADERBOARD_SIG_KEY, signature);
    })
    .catch(() => {});
}

// Ganti .on("value") menjadi .once("value") + cache 15 menit + orderByChild("winRate") sesuai .indexOn Rules
function listenToLeaderboard(force = false) {
  if (!fbDb) return;

  const hasAnchor =
    document.getElementById("paperPositionText") ||
    document.getElementById("virtualPositionsList");
  if (!hasAnchor) return;

  if (!force) {
    try {
      const cached = JSON.parse(safeLocalGet(LEADERBOARD_CACHE_KEY) || "null");
      if (cached && Array.isArray(cached.rows) && Date.now() - Number(cached.ts || 0) < LEADERBOARD_TTL_MS) {
        communityLeaderboard = cached.rows;
        updatePaperPortfolioUI();
        return;
      }
    } catch (e) {}
  }

  fbDb
    .ref("leaderboard")
    .orderByChild("winRate")
    .limitToLast(20)
    .once("value")
    .then((snap) => {
      const raw = snap.val();
      if (!raw) return;
      communityLeaderboard = Object.values(raw)
        .filter((u) => u && u.totalTrades > 0)
        .sort((a, b) => b.winRate - a.winRate || b.netProfitIDR - a.netProfitIDR)
        .slice(0, 5);
      try {
        safeLocalSet(
          LEADERBOARD_CACHE_KEY,
          JSON.stringify({ ts: Date.now(), rows: communityLeaderboard })
        );
      } catch (e) {}
      updatePaperPortfolioUI();
    })
    .catch(() => {});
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

  pushToFirebaseCloud({ favorites: userCloudData.favorites });
  updateFavoriteButtonUI();
  renderFavoritesList();
}

function updateFavoriteButtonUI() {
  const favBtn = document.getElementById("favAssetBtn") || document.getElementById("favToggleBtn");
  if (!favBtn || typeof state === "undefined") return;
  const isFav = userCloudData.favorites.includes(state.symbol);
  favBtn.textContent = isFav ? "★ Tersimpan" : "☆ Simpan";
  favBtn.classList.toggle("active", isFav);
}

function renderFavoritesList() {
  const container = document.getElementById("watchlistContainer");
  if (!container) return;

  if (!userCloudData.favorites.length) {
    container.innerHTML = `<small style="opacity:0.7">Belum ada aset favorit tersimpan.</small>`;
    return;
  }

  container.innerHTML = "";
  userCloudData.favorites.forEach((sym) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "asset-pill";
    chip.style.fontSize = "11px";
    chip.style.padding = "4px 10px";
    const cleanLabel = String(sym).replace("USDT", "").replace(".JK", "").replace("=F", "").replace("=X", "");
    chip.textContent = `★ ${cleanLabel}`;
    chip.onclick = () => {
      const existingPill = document.querySelector(`.asset-pill[data-symbol="${sym}"]`);
      if (existingPill && typeof selectAsset === "function") {
        selectAsset(existingPill);
        return;
      }
      const isCrypto = sym.endsWith("USDT");
      const isIdr = sym.endsWith(".JK") || sym === "^JKSE" || sym === "USDIDR=X";
      const isJpy = sym === "USDJPY=X";
      if (typeof switchToAsset === "function") {
        switchToAsset(sym, cleanLabel, !isCrypto, isIdr ? "IDR" : isJpy ? "JPY" : "USD");
      }
    };
    container.appendChild(chip);
  });
}

// =========================================================
// JURNAL WIN RATE & LEADERBOARD KOMUNITAS
// =========================================================
function updatePaperPortfolioUI() {
  const posEl = document.getElementById("paperPositionText") || document.getElementById("virtualPositionsList");
  if (!posEl) return;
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
        const safeName = safeEscapeHtml(r.name || "Trader");
        const safeTrades = Number(r.totalTrades) || 0;
        const safeWr = Number(r.winRate) || 0;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;margin-bottom:4px;border-radius:7px;background:rgba(255,255,255,0.03);">
            <span>${medal} <strong>${safeName}</strong> <small style="opacity:0.65;">(${safeTrades}x)</small></span>
            <span>
              <strong style="color:#00d2ff;">${safeWr}%</strong> •
              <span style="color:${isPos ? "#00e676" : "#ff3d57"};">${isPos ? "+" : ""}Rp ${Math.round(r.netProfitIDR || 0).toLocaleString("id-ID")}</span>
            </span>
          </div>
        `;
      })
      .join("");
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

  const safeAssetName = safeEscapeHtml(assetInfo?.name || "Aset");

  let volumeNote = "Volume transaksi berjalan normal.";
  if (candles.length >= 10) {
    const vols = candles.map((c) => c.volume || 0);
    const avgVol = vols.slice(-10, -1).reduce((a, b) => a + b, 0) / 9;
    const lastVol = vols[vols.length - 1];
    if (avgVol > 0 && lastVol > avgVol * 1.25) {
      volumeNote = "Lonjakan transaksi besar terdeteksi! Pembeli/bandar besar mulai masuk.";
    } else if (avgVol > 0 && lastVol < avgVol * 0.6) {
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
          ? `Garis tren cepat di atas tren lambat. Dorongan naik aktif menuju ${safeEscapeHtml(analysis.riseLevel)}.`
          : `Harga masih di bawah rata-rata tren. Tunggu pantulan aman sekitar ${safeEscapeHtml(analysis.riseLevel)}.`
    },
    {
      role: "🐋 Detektif Volume (Arus Uang)",
      badge: "AKTIF",
      color: "#00d2ff",
      msg: volumeNote
    },
    {
      role: "🛡️ Penjaga Risiko (Keamanan)",
      badge: `RSI ${safeEscapeHtml(analysis.rsi)}`,
      color: parseFloat(analysis.rsi) > 70 ? "#ffd54f" : "#00e676",
      msg:
        parseFloat(analysis.rsi) > 70
          ? `Harga sudah terlalu panas (jenuh beli). Rawan turun koreksi bila harga turun ke ${safeEscapeHtml(analysis.dropLevel)}.`
          : parseFloat(analysis.rsi) < 35
          ? `Harga sudah diskon dalam (jenuh jual). Area pantulan dekat lantai aman.`
          : `Tenaga pasar seimbang. Batas rugi aman di -${safeEscapeHtml(analysis.slPercent)}%.`
    },
    {
      role: "🎯 Manajer Keputusan (Kesimpulan)",
      badge: `SKOR ${safeEscapeHtml(analysis.score)}%`,
      color: analysis.score >= 65 ? "#00e676" : analysis.score <= 40 ? "#ff3d57" : "#ffd54f",
      msg:
        analysis.score >= 65
          ? `Rekomendasi: LAYAK PANTAU BELI bertahap dengan target untung +${safeEscapeHtml(analysis.tpPercent)}%.`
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
        <span style="font-size:12px;font-weight:700;color:#00d2ff;">🧠 Gemini AI Analyst (${safeAssetName})</span>
        <span id="aiQuotaBadge" style="font-size:10px;padding:2px 6px;border-radius:6px;background:rgba(0,230,118,0.15);color:#00e676;">Kuota 15/hari</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button type="button" onclick="askCompanionAI('beli')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Kapan waktu beli?</button>
        <button type="button" onclick="askCompanionAI('target')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Target & batas rugi?</button>
        <button type="button" onclick="askCompanionAI('aman')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Aman atau bahaya?</button>
      </div>
      <form onsubmit="askCustomCompanionAI(event)" style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="text" id="customAiQuestionInput" placeholder="Tanya bebas ke Gemini AI soal ${safeAssetName}..." style="flex:1;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.9);color:#fff;font-size:11.5px;" />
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

function buildCompactAnalysisSummary(a) {
  if (!a || typeof a !== "object") return null;
  const compact = {};
  for (const [k, v] of Object.entries(a)) {
    if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      compact[k] = v;
    }
  }
  return compact;
}

async function queryGeminiAnalyst(questionText, fallbackTopic = "custom") {
  const replyBox = document.getElementById("assistantReplyBox");
  if (!replyBox || typeof state === "undefined" || !state.analysis) return;

  const rawClose = state.lastCandles?.length ? state.lastCandles[state.lastCandles.length - 1].close : 0;
  const curPrice =
    rawClose > 0
      ? typeof formatAssetPrice === "function"
        ? formatAssetPrice(rawClose, state.currency)
        : String(rawClose)
      : "-";

  replyBox.innerHTML = `<span style="color:#00d2ff;">⏳ Gemini AI sedang membaca grafik & indikator ${safeEscapeHtml(state.assetName)}...</span>`;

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
        analysis: buildCompactAnalysisSummary(state.analysis)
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
    replyBox.innerHTML = `${badge} <span style="white-space:pre-line;">${safeEscapeHtml(answer)}</span>`;
  }
  if (typeof window.speakFullVoiceBriefing === "function" && typeof window.isAutoVoiceBriefEnabled === "function") {
    if (window.isAutoVoiceBriefEnabled()) window.speakFullVoiceBriefing(answer, true);
  } else if (typeof autoVoiceEnabled !== "undefined" && autoVoiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(answer);
    u.lang = "id-ID";
    u.rate = 1.03;
    window.speechSynthesis.speak(u);
  }
}