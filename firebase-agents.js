// =========================================================
// FIREBASE-AGENTS.JS — Cloud Sync Hemat Kuota, Google Login,
// Sinkron Akademi, Leaderboard Jujur & AI Fallback Transparan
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
const LEADERBOARD_CACHE_KEY = "radarai_leaderboard_cache_v2";
const LEADERBOARD_SIG_KEY = "radarai_leaderboard_sig_v2";

const USER_CLOUD_TTL_MS = 5 * 60 * 1000;
const LEADERBOARD_TTL_MS = 15 * 60 * 1000;
const MAX_TRADE_HISTORY = 100;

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

  pushToFirebaseCloud({ nickname: nick });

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
          userCloudData = getDefaultUserCloudData();
          saveLocalBackup();
          safeLocalRemove(USER_NAME_STORAGE_KEY);
          if (typeof window.resetAcademyLocalState === "function") {
            window.resetAcademyLocalState();
          }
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

  if (typeof window.resetAcademyLocalState === "function") {
    window.resetAcademyLocalState();
  }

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
          safeLocalRemove(getNicknameStorageKey(uid));
        }

        if (val.academyWallet && typeof window.hydrateAcademyFromCloud === "function") {
          window.hydrateAcademyFromCloud(val.academyWallet);
        }

        saveLocalBackup();
      } else {
        if (lastOwner && lastOwner !== uid) {
          userCloudData = getDefaultUserCloudData();
        }
        saveLocalBackup();
        pushToFirebaseCloud(userCloudData);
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

function pushToFirebaseCloud(patch = null) {
  saveLocalBackup();
  if (!fbDb || !currentUser) return;

  const userRef = fbDb.ref(`users/${currentUser.uid}`);
  if (patch && typeof patch === "object") {
    userRef.update(patch).catch(() => {});
  } else {
    userRef.update(userCloudData).catch(() => {});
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
      if (!raw) {
        communityLeaderboard = [];
        updatePaperPortfolioUI();
        return;
      }
      communityLeaderboard = Object.values(raw)
        .filter((u) => u && Number(u.totalTrades) > 0)
        .sort((a, b) => Number(b.winRate) - Number(a.winRate) || Number(b.netProfitIDR) - Number(a.netProfitIDR))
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

  if (idx >= 0) userCloudData.favorites.splice(idx, 1);
  else userCloudData.favorites.push(sym);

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
      const isIdr = sym.endsWith(".JK") || sym === "^JKSE" || sym.includes("IDR");
      const isFx = sym.endsWith("=X");
      const fxQuote = isFx && cleanLabel.length === 6 ? cleanLabel.slice(3, 6) : "USD";
      const cur = isIdr ? "IDR" : isFx ? fxQuote : "USD";
      if (typeof switchToAsset === "function") {
        switchToAsset(sym, cleanLabel, !isCrypto, cur);
      }
    };
    container.appendChild(chip);
  });
}

// =========================================================
// LEADERBOARD LATIHAN (JUJUR — TANPA DATA CONTOH/KARANGAN)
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

  const header = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
      <strong style="color:#ffd54f;font-size:12px;">🏆 Papan Peringkat Latihan</strong>
      <span style="font-size:10px;opacity:0.75;">Data Paper Trade (Mandiri)</span>
    </div>
  `;

  if (!communityLeaderboard.length) {
    lbBox.innerHTML =
      header +
      `<div style="font-size:11px;color:#94a3b8;line-height:1.45;">
        Belum ada catatan latihan komunitas di database. Tidak ada profil contoh atau angka profit buatan yang ditampilkan.
      </div>`;
    return;
  }

  lbBox.innerHTML =
    header +
    communityLeaderboard
      .map((r, i) => {
        const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
        const isPos = (Number(r.netProfitIDR) || 0) >= 0;
        const safeName = safeEscapeHtml(r.name || "Trader");
        const safeTrades = Number(r.totalTrades) || 0;
        const safeWr = Number(r.winRate) || 0;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;margin-bottom:4px;border-radius:7px;background:rgba(255,255,255,0.03);">
            <span>${medal} <strong>${safeName}</strong> <small style="opacity:0.65;">(${safeTrades}x)</small></span>
            <span>
              <strong style="color:#00d2ff;">${safeWr}%</strong> •
              <span style="color:${isPos ? "#00e676" : "#ff3d57"};">${isPos ? "+" : ""}Rp ${Math.round(Number(r.netProfitIDR) || 0).toLocaleString("id-ID")}</span>
            </span>
          </div>
        `;
      })
      .join("");
}

// =========================================================
// RINGKASAN 4 INDIKATOR LOKAL & ENDPOINT AI (/api/ai-analyst)
// =========================================================
function updateAIWorkforce(assetInfo, analysis, candles = []) {
  const box =
    document.getElementById("aiWorkforceList") ||
    document.getElementById("aiAgentsContainer") ||
    document.getElementById("teamAgentsList");

  if (!box || !analysis) return;

  const safeAssetName = safeEscapeHtml(assetInfo?.name || "Aset");
  const isOneSec = typeof state !== "undefined" && state.timeframe === "1s";
  const resistanceTxt = safeEscapeHtml(analysis.resistanceFormatted || "-");
  const supportTxt = safeEscapeHtml(analysis.supportFormatted || "-");
  const hasRealVolume = candles.length >= 3 && candles.slice(-20).filter((c) => Number(c.volume) > 0).length >= 3;

  let volumeNote = "Volume transaksi tidak tersedia dari feed data (umum pada Forex OTC).";
  if (hasRealVolume && candles.length >= 10) {
    const vols = candles.map((c) => Math.max(0, Number(c.volume) || 0));
    const hist = vols.slice(-10, -1).filter((v) => v > 0);
    const avgVol = hist.length ? hist.reduce((a, b) => a + b, 0) / hist.length : 0;
    const lastVol = vols[vols.length - 1];
    if (avgVol > 0 && lastVol > avgVol * 1.25) {
      volumeNote = "Volume transaksi berada di atas rata-rata 9 lilin terakhir.";
    } else if (avgVol > 0 && lastVol < avgVol * 0.6) {
      volumeNote = "Volume transaksi relatif lebih sepi dibanding rata-rata 9 lilin terakhir.";
    } else {
      volumeNote = "Volume transaksi berada di kisaran normal.";
    }
  }

  const agents = [
    {
      role: "🧭 Arah Tren (EMA 9 / 21)",
      badge: analysis.ema9 > analysis.ema21 ? "NAIK" : analysis.ema9 < analysis.ema21 ? "TURUN" : "DATAR",
      color: analysis.ema9 > analysis.ema21 ? "#00e676" : analysis.ema9 < analysis.ema21 ? "#ff3d57" : "#ffd54f",
      msg:
        analysis.ema9 > analysis.ema21
          ? `EMA 9 berada di atas EMA 21. Area resistance terdekat di ${resistanceTxt}.`
          : `EMA 9 berada di bawah EMA 21. Area support terdekat di ${supportTxt}.`
    },
    {
      role: "📊 Aktivitas Volume",
      badge: hasRealVolume ? "TERSEDIA" : "OTC (N/A)",
      color: hasRealVolume ? "#00d2ff" : "#94a3b8",
      msg: volumeNote
    },
    {
      role: "🛡️ Risiko & Momentum",
      badge: `RSI ${safeEscapeHtml(analysis.rsi)}`,
      color: parseFloat(analysis.rsi) >= 70 || parseFloat(analysis.rsi) <= 30 ? "#ffd54f" : "#00e676",
      msg:
        parseFloat(analysis.rsi) >= 70
          ? `RSI di area jenuh beli (≥70), rawan koreksi. Support acuan di ${supportTxt}.`
          : parseFloat(analysis.rsi) <= 30
          ? `RSI di area jenuh jual (≤30), rawan pantulan balik jangka pendek.`
          : `RSI di area netral. Jarak SL rencana sekitar -${safeEscapeHtml(analysis.slPercent)}%.`
    },
    {
      role: "🎯 Ringkasan Syarat",
      badge: isOneSec ? "VISUAL 1s" : `${safeEscapeHtml(analysis.score)}%`,
      color: isOneSec ? "#ffd54f" : analysis.action === "BUY" ? "#00e676" : analysis.action === "SELL" ? "#ff3d57" : "#ffd54f",
      msg: isOneSec
        ? `Timeframe 1s terlalu bising untuk sinyal transaksi. Pindah ke minimal 1m/15m.`
        : analysis.action === "BUY"
        ? `Syarat terukur terpenuhi untuk skenario BUY (bukan jaminan hasil).`
        : analysis.action === "SELL"
        ? `Tekanan turun memenuhi syarat terukur (untuk saham IDX, hindari beli/evaluasi profit).`
        : `Lebih aman menunggu (WAIT) sampai syarat teknikal dan R:R bersih selaras.`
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
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
        <span style="font-size:12px;font-weight:700;color:#00d2ff;">🧠 Analis AI (${safeAssetName})</span>
        <span id="aiQuotaBadge" style="font-size:10px;padding:2px 6px;border-radius:6px;background:rgba(0,230,118,0.15);color:#00e676;">Batas 10–120/jam</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button type="button" onclick="askCompanionAI('beli')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Kapan waktu beli?</button>
        <button type="button" onclick="askCompanionAI('target')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Target & batas rugi?</button>
        <button type="button" onclick="askCompanionAI('aman')" style="font-size:11px;padding:4px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.15);background:rgba(15,23,42,0.8);color:#fff;cursor:pointer;">Aman atau risiko?</button>
      </div>
      <form onsubmit="askCustomCompanionAI(event)" style="display:flex;gap:6px;margin-bottom:8px;">
        <input type="text" id="customAiQuestionInput" placeholder="Tanya soal ${safeAssetName}..." style="flex:1;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.9);color:#fff;font-size:11.5px;" />
        <button type="submit" style="padding:6px 11px;border-radius:8px;border:none;background:#00d2ff;color:#06121e;font-weight:700;font-size:11.5px;cursor:pointer;">Tanya</button>
      </form>
      <div id="assistantReplyBox" style="font-size:12px;line-height:1.45;color:#e2e8f0;">
        Klik tombol cepat atau ketik pertanyaan. Bila API AI sedang nonaktif, label Fallback Lokal akan ditampilkan secara terbuka.
      </div>
    </div>`;
}

function askCompanionAI(topic) {
  if (typeof state === "undefined" || !state.analysis) return;

  const promptMap = {
    beli: `Apakah kondisi ${state.assetName} saat ini layak entry atau lebih aman menunggu?`,
    target: `Berapa acuan target dan batas stop loss objektif untuk ${state.assetName} saat ini?`,
    aman: `Apa risiko utama ${state.assetName} berdasarkan RSI dan struktur tren saat ini?`
  };

  queryGeminiAnalyst(promptMap[topic] || promptMap.aman, topic);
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
  const hasVol =
    typeof state !== "undefined" && typeof state.lastHasVolume === "boolean"
      ? state.lastHasVolume
      : Boolean(a.hasRealVolume);
  return {
    score: a.score,
    status: a.status,
    action: a.action,
    rsi: a.rsi,
    ema9: a.ema9,
    ema21: a.ema21,
    ema50: a.ema50,
    atr: a.atr,
    support: a.support,
    resistance: a.resistance,
    supportFormatted: a.supportFormatted,
    resistanceFormatted: a.resistanceFormatted,
    rrRatio: a.rrRatio,
    hasRealVolume: hasVol,
    hasVolume: hasVol
  };
}

async function queryGeminiAnalyst(questionText, fallbackTopic = "custom") {
  const replyBox = document.getElementById("assistantReplyBox");
  if (!replyBox || typeof state === "undefined" || !state.analysis) return;

  const rawClose = state.lastCandles?.length ? state.lastCandles[state.lastCandles.length - 1].close : 0;
  const curPrice =
    rawClose > 0
      ? typeof formatAssetPrice === "function"
        ? formatAssetPrice(rawClose, state.currency, state.symbol)
        : String(rawClose)
      : "-";

  replyBox.innerHTML = `<span style="color:#00d2ff;">⏳ Memproses analisis ${safeEscapeHtml(state.assetName)}...</span>`;

  try {
    const res = await fetch("/api/ai-analyst", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: questionText,
        userName: state.userName || "Trader",
        assetName: state.assetName,
        symbol: state.symbol,
        assetType: state.cat === "crypto" ? "crypto" : "non_crypto",
        currency: state.currency,
        isIntradayChange: Boolean(state.lastIsIntradayChange),
        livePrice: curPrice,
        analysis: buildCompactAnalysisSummary(state.analysis),
        mlPrediction: window.mlState?.lastPrediction || null
      })
    });

    if (res.ok || res.status === 429) {
      const data = await res.json();
      if (data?.quota && typeof data.quota.limit === "number") {
        const qBadge = document.getElementById("aiQuotaBadge");
        if (qBadge) {
          qBadge.textContent = `Batas ${data.quota.tier || "USER"}: ${data.quota.limit}/${data.quota.window || "jam"}`;
        }
      }
      if (data && data.reply) {
        const models = Array.isArray(data.modelsActive) ? data.modelsActive : [];
        const isLiveAi =
          res.ok &&
          !data.isFallback &&
          models.length > 0 &&
          !models.every((m) => /fallback/i.test(String(m)));
        deliverAssistantReply(data.reply, isLiveAi, models.join(" + "));
        return;
      }
    }
  } catch (e) {}

  const localReply = buildLocalFallbackReply(questionText, fallbackTopic, curPrice);
  deliverAssistantReply(localReply, false, "");
}

function buildLocalFallbackReply(questionText, topic, curPrice) {
  const a = state.analysis;
  const nama = state.userName || "Trader";
  const aset = state.assetName;
  const resTxt = a.resistanceFormatted || "-";
  const supTxt = a.supportFormatted || "-";
  const q = String(questionText || "").toLowerCase();

  if (topic === "beli") {
    return a.action === "BUY"
      ? `Berdasarkan aturan lokal (${nama}), ${aset} memenuhi syarat skenario BUY terukur (${a.score}%). Tetap cek resistance ${resTxt} dan pasang batas rugi di ${a.slFormatted || supTxt}.`
      : `Berdasarkan aturan lokal (${nama}), syarat ${aset} masih ${a.score}% (${a.action}). Lebih aman menunggu konfirmasi di sekitar support ${supTxt} atau tembus ${resTxt}.`;
  }
  if (topic === "target") {
    return `Acuan lokal ${aset}: Target ~${a.tpFormatted || resTxt} (+${a.tpPercent}%), Stop Loss ~${a.slFormatted || supTxt} (-${a.slPercent}%), RR bersih 1:${a.rrRatio}.`;
  }
  if (q.includes("modal") || q.includes("uang") || q.includes("ribu") || q.includes("juta")) {
    return `Pada ${aset} (${curPrice}), batasi risiko per transaksi (misal 1% dari modal) dengan jarak SL ${a.slPercent}% — sesuaikan ukuran lot di kalkulator risiko, bukan berdasarkan tebakan.`;
  }
  return `Ringkasan lokal ${aset} (${curPrice}): skor syarat ${a.score}% (${a.status} / ${a.action}), RSI ${a.rsi}, support ${supTxt}, resistance ${resTxt}.`;
}

function deliverAssistantReply(answer, isLiveAi = false, modelsLabel = "") {
  const replyBox = document.getElementById("assistantReplyBox");
  if (replyBox) {
    const labelText = modelsLabel ? safeEscapeHtml(modelsLabel) : "Model AI";
    const badge = isLiveAi
      ? `<strong style="color:#00e676;">🧠 ${labelText}:</strong>`
      : `<strong style="color:#facc15;">⚠️ Fallback Lokal (API AI tidak aktif):</strong>`;
    replyBox.innerHTML = `${badge} <span style="white-space:pre-line;">${safeEscapeHtml(answer)}</span>`;
  }
  if (
    isLiveAi &&
    typeof window.speakFullVoiceBriefing === "function" &&
    typeof window.isAutoVoiceBriefEnabled === "function" &&
    window.isAutoVoiceBriefEnabled()
  ) {
    window.speakFullVoiceBriefing(answer, true);
  }
}