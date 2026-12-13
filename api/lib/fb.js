// api/_lib/fb.js — helper bersama: Firebase Admin, verifikasi login, rate limit, CORS
// Folder berawalan "_" tidak dijadikan endpoint oleh Vercel.
const admin = require("firebase-admin");
const crypto = require("crypto");

function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || "";
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT belum diisi di Vercel");
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(Buffer.from(raw, "base64").toString("utf8")); // dukung versi base64
  }
}

function getApp() {
  if (admin.apps.length) return admin.app();
  const dbUrl = process.env.FIREBASE_DATABASE_URL;
  if (!dbUrl) throw new Error("FIREBASE_DATABASE_URL belum diisi di Vercel");
  return admin.initializeApp({
    credential: admin.credential.cert(loadServiceAccount()),
    databaseURL: dbUrl,
  });
}

const db = () => getApp() && admin.database();

// Kembalikan uid jika header Authorization: Bearer <Firebase ID token> valid
async function verifyUser(req) {
  try {
    const h = String(req.headers.authorization || "");
    if (!h.startsWith("Bearer ")) return null;
    getApp();
    const decoded = await admin.auth().verifyIdToken(h.slice(7));
    return decoded.uid || null;
  } catch {
    return null;
  }
}

// Status VIP dibaca dari database (sumber kebenaran), bukan dari klien
async function getVip(uid) {
  if (!uid) return null;
  const snap = await db().ref(`vip_users/${uid}`).get();
  const v = snap.val();
  if (!v || !v.expiresAt || Date.now() > Number(v.expiresAt)) return null;
  return v;
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 32);

function clientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
}

// Rate limit sederhana per kunci (jumlah request per jendela waktu)
async function rateLimit(key, limit, windowMs) {
  try {
    const ref = db().ref(`rate_limits/${sha(key)}`);
    const now = Date.now();
    const result = await ref.transaction((cur) => {
      if (!cur || now > cur.resetAt) return { count: 1, resetAt: now + windowMs };
      return { count: cur.count + 1, resetAt: cur.resetAt };
    });
    return (result.snapshot.val()?.count || 1) <= limit;
  } catch {
    return true; // jangan matikan layanan bila limiter error
  }
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// CORS dibatasi ke domain aplikasi. Isi ALLOWED_ORIGIN di Vercel (pisahkan koma bila lebih dari satu).
function cors(req, res, methods = "GET, POST, OPTIONS") {
  const allowed = (process.env.ALLOWED_ORIGIN || "https://radarai-pro.vercel.app")
    .split(",")
    .map((s) => s.trim());
  const origin = req.headers.origin;
  if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Secret");
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return false;
  }
  return true;
}

module.exports = { admin, db, verifyUser, getVip, rateLimit, clientIp, sha, safeEqual, cors };