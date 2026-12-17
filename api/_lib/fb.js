// =========================================================================
// api/_lib/fb.js — Helper Shared (CORS, Firebase Admin, Auth, VIP, RateLimit)
// Folder diawali "_" agar tidak diekspos Vercel sebagai route HTTP publik
// =========================================================================

const admin = require("firebase-admin");
const crypto = require("crypto");

const memRateStore =
  globalThis.__radarRateLimitMem || (globalThis.__radarRateLimitMem = new Map());

function parseServiceAccount() {
  const raw =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    process.env.FIREBASE_SERVICE_ACCOUNT ||
    "";
  if (raw) {
    try {
      const trimmed = raw.trim();
      const decoded = trimmed.startsWith("{")
        ? trimmed
        : Buffer.from(trimmed, "base64").toString("utf8");
      const obj = JSON.parse(decoded);
      if (obj.private_key) {
        obj.private_key = String(obj.private_key).replace(/\\n/g, "\n");
      }
      return obj;
    } catch (err) {
      console.error("Gagal parse FIREBASE_SERVICE_ACCOUNT:", err.message);
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: String(privateKey).replace(/\\n/g, "\n"),
    };
  }
  return null;
}

function initAdmin() {
  if (admin.apps.length) return admin.app();

  const serviceAccount = parseServiceAccount();
  if (!serviceAccount) return null;

  const databaseURL = process.env.FIREBASE_DATABASE_URL || undefined;
  try {
    return admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      ...(databaseURL ? { databaseURL } : {}),
    });
  } catch (err) {
    console.error("firebase-admin init gagal:", err.message);
    return null;
  }
}

function db() {
  const app = initAdmin();
  if (!app || !process.env.FIREBASE_DATABASE_URL) {
    throw new Error(
      "Firebase Admin / FIREBASE_DATABASE_URL belum dikonfigurasi di Vercel."
    );
  }
  return admin.database(app);
}

function cors(req, res, methods = "GET, POST, OPTIONS") {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  const method = String(req.method || "").toUpperCase();
  if (method === "OPTIONS") {
    res.status(204).end();
    return false;
  }

  const allowed = methods
    .split(",")
    .map((m) => m.trim().toUpperCase())
    .filter(Boolean);
  if (!allowed.includes(method)) {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return false;
  }
  return true;
}

function clientIp(req) {
  const fwd = String(req.headers?.["x-forwarded-for"] || "");
  if (fwd) return fwd.split(",")[0].trim();
  return (
    String(req.headers?.["x-real-ip"] || "").trim() ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

function safeEqual(a, b) {
  const sA = String(a || "");
  const sB = String(b || "");
  if (!sA || !sB) return false;
  const bufA = Buffer.from(sA, "utf8");
  const bufB = Buffer.from(sB, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function verifyUser(req) {
  const authHeader = String(req.headers?.authorization || "");
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const app = initAdmin();
  if (!app) return null;

  try {
    const decoded = await admin.auth(app).verifyIdToken(match[1].trim());
    return decoded?.uid || null;
  } catch {
    return null;
  }
}

async function getVip(uid) {
  if (!uid) return null;
  const app = initAdmin();
  if (!app || !process.env.FIREBASE_DATABASE_URL) return null;

  try {
    // Catatan: sesuaikan path bila api/vip-payment.js menyimpan status VIP di lokasi lain
    const snap = await admin.database(app).ref(`users/${uid}/vip`).get();
    const val = snap.val();
    if (!val) return null;
    if (val === true) return { active: true };
    if (typeof val === "object") {
      if (val.active === false) return null;
      const exp = Number(val.expiresAt || val.until || 0);
      if (exp > 0 && exp <= Date.now()) return null;
      if (val.active === true || exp > Date.now()) return val;
    }
    return null;
  } catch {
    return null;
  }
}

function checkMemoryRateLimit(safeKey, limit, windowMs) {
  const now = Date.now();
  if (memRateStore.size > 500) {
    for (const [k, v] of memRateStore.entries()) {
      if (!v || now >= v.resetAt) memRateStore.delete(k);
    }
    if (memRateStore.size > 500) {
      const firstKey = memRateStore.keys().next().value;
      if (firstKey) memRateStore.delete(firstKey);
    }
  }

  const cur = memRateStore.get(safeKey);
  if (!cur || now >= cur.resetAt) {
    memRateStore.set(safeKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

async function rateLimit(key, limit = 10, windowMs = 3600000) {
  const safeKey = String(key || "anon")
    .replace(/[.#$[\]/]/g, "_")
    .slice(0, 120);

  const app = initAdmin();
  if (!app || !process.env.FIREBASE_DATABASE_URL) {
    return checkMemoryRateLimit(safeKey, limit, windowMs);
  }

  const now = Date.now();
  try {
    const ref = admin.database(app).ref(`rate_limits/${safeKey}`);
    const tx = await ref.transaction((cur) => {
      if (!cur || !Number.isFinite(cur.resetAt) || now >= cur.resetAt) {
        return { count: 1, resetAt: now + windowMs };
      }
      if ((Number(cur.count) || 0) >= limit) {
        return undefined; // batalkan penulisan saat kuota habis
      }
      return {
        count: (Number(cur.count) || 0) + 1,
        resetAt: cur.resetAt,
      };
    });
    if (!tx.committed) return false;
    const saved = tx.snapshot.val();
    return Number(saved?.count || 0) <= limit;
  } catch {
    return checkMemoryRateLimit(safeKey, limit, windowMs);
  }
}

module.exports = {
  db,
  cors,
  clientIp,
  safeEqual,
  verifyUser,
  getVip,
  rateLimit,
};