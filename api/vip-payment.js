// api/vip-payment.js — Pembayaran VIP (versi aman)
// - Webhook Tripay WAJIB lolos verifikasi tanda tangan HMAC-SHA256
// - Status VIP hanya ditulis server (Firebase Admin), klien tidak bisa menulis
// - Admin & voucher diproses di server (ADMIN_SECRET), bukan PIN di kode klien
const crypto = require("crypto");
const { db, verifyUser, getVip, rateLimit, clientIp, safeEqual, cors } = require("./_lib/fb");

const VIP_PLANS = {
  weekly: { id: "weekly", name: "VIP Mingguan (7 Hari)", price: 29000, days: 7 },
  monthly: { id: "monthly", name: "VIP Bulanan (30 Hari)", price: 79000, days: 30 },
  lifetime: { id: "lifetime", name: "VIP Sultan (Selamanya)", price: 249000, days: 3650 },
};

/* ---------- util ---------- */
async function readRaw(req) {
  if (req.body !== undefined && req.body !== null && !(typeof req.on === "function" && req.readable)) {
    if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
    if (typeof req.body === "string") return req.body;
    return JSON.stringify(req.body); // parser sudah jalan (cadangan; webhook akan gagal verifikasi bila beda)
  }
  const chunks = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks).toString("utf8");
}

function parseJson(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function crc16Qris(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = (crc & 0x8000) !== 0 ? (crc << 1) ^ 0x1021 : crc << 1;
  }
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, "0");
}

// QRIS statis merchant -> QRIS dinamis bernominal. Mengembalikan null bila payload tidak valid.
function buildDynamicQris(staticQris, amount) {
  if (!staticQris || staticQris.length < 30) return null;
  try {
    const raw = staticQris.trim().slice(0, -4).replace("010211", "010212");
    const amtStr = String(Math.round(amount));
    const tag54 = `54${String(amtStr.length).padStart(2, "0")}${amtStr}`;
    const idx58 = raw.indexOf("5802ID");
    if (idx58 === -1) return null;
    const body = `${raw.slice(0, idx58)}${tag54}${raw.slice(idx58)}`;
    return `${body}${crc16Qris(body)}`;
  } catch {
    return null;
  }
}

const newOrderId = () => `VIP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
const newVoucher = (plan) => {
  const prefix = plan.id === "weekly" ? "VIP-7D" : plan.id === "lifetime" ? "VIP-SULTAN" : "VIP-30D";
  return `${prefix}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
};

// Beri/perpanjang VIP untuk uid (menumpuk jika masih aktif)
async function grantVip(uid, plan, orderId) {
  const ref = db().ref(`vip_users/${uid}`);
  const out = await ref.transaction((cur) => {
    const base = cur && cur.expiresAt > Date.now() ? cur.expiresAt : Date.now();
    return {
      planId: plan.id,
      planName: plan.name,
      orderId,
      activatedAt: (cur && cur.activatedAt) || Date.now(),
      expiresAt: base + plan.days * 86400 * 1000,
    };
  });
  return out.snapshot.val();
}

// Tandai order lunas SEKALI SAJA (idempoten), lalu beri VIP.
// Catatan Firebase: callback transaksi bisa menerima null dulu; kembalikan null (bukan undefined)
// agar server mencoba ulang dengan data asli.
async function markPaid(orderId, extra = {}) {
  const ref = db().ref(`vip_orders/${orderId}`);
  let alreadyPaid = false;
  const res = await ref.transaction((cur) => {
    alreadyPaid = false;
    if (cur === null) return cur;
    if (cur.status === "PAID") {
      alreadyPaid = true;
      return; // batalkan: sudah lunas
    }
    return { ...cur, ...extra, status: "PAID", paidAt: Date.now() };
  });
  const order = res.snapshot.val();
  if (!order) return { ok: false, order: null, alreadyPaid: false };
  if (alreadyPaid) return { ok: true, order, alreadyPaid: true };
  const plan = VIP_PLANS[order.planId] || VIP_PLANS.monthly;
  const vip = await grantVip(order.uid, plan, orderId);
  return { ok: true, order, vip, alreadyPaid: false };
}

function isAdmin(req) {
  const secret = process.env.ADMIN_SECRET;
  return Boolean(secret) && safeEqual(req.headers["x-admin-secret"], secret);
}

/* ---------- handler ---------- */
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (!cors(req, res)) return;

  const raw = req.method === "POST" ? await readRaw(req) : "";
  const body = parseJson(raw);
  const action = String(req.query.action || body.action || "create").toLowerCase();

  try {
    /* ===== 1. WEBHOOK TRIPAY (tanpa login, tapi wajib bertanda tangan) ===== */
    if (action === "webhook") {
      if (req.method !== "POST") return res.status(405).json({ success: false });
      const key = process.env.TRIPAY_PRIVATE_KEY;
      if (!key) return res.status(503).json({ success: false, error: "gateway belum dikonfigurasi" });

      const given = String(req.headers["x-callback-signature"] || "");
      const expected = crypto.createHmac("sha256", key).update(raw).digest("hex");
      if (!safeEqual(given, expected)) return res.status(401).json({ success: false, error: "signature tidak valid" });

      const orderId = String(body.merchant_ref || "").trim();
      const status = String(body.status || "").toUpperCase();
      if (!orderId) return res.status(200).json({ success: true });

      const snap = await db().ref(`vip_orders/${orderId}`).get();
      const order = snap.val();
      if (!order) return res.status(200).json({ success: true });

      if (status === "PAID") {
        // pastikan nominal yang masuk tidak lebih kecil dari harga paket
        if (Number(body.total_amount || body.amount_received || 0) < Number(order.basePrice)) {
          return res.status(200).json({ success: true, note: "nominal kurang" });
        }
        await markPaid(orderId, { gatewayRef: String(body.reference || "") });
      } else if (status === "EXPIRED" || status === "FAILED") {
        await db().ref(`vip_orders/${orderId}/status`).transaction((s) => (s === null || s === "PENDING" ? (s === null ? s : status) : undefined));
      }
      return res.status(200).json({ success: true });
    }

    /* ===== 2. ADMIN (header X-Admin-Secret) ===== */
    if (action === "admin_approve" || action === "admin_voucher") {
      if (!(await rateLimit(`admin_${clientIp(req)}`, 15, 3600000))) return res.status(429).json({ ok: false, error: "terlalu banyak percobaan" });
      if (!isAdmin(req)) return res.status(401).json({ ok: false, error: "tidak diizinkan" });

      if (action === "admin_approve") {
        const orderId = String(body.orderId || "").trim();
        const r = await markPaid(orderId, { approvedBy: "admin" });
        return res.status(200).json({ ok: r.ok, alreadyPaid: r.alreadyPaid, error: r.order ? undefined : "order tidak ditemukan" });
      }
      const plan = VIP_PLANS[body.planId] || VIP_PLANS.monthly;
      const code = newVoucher(plan);
      await db().ref(`vip_vouchers/${code}`).set({ planId: plan.id, used: false, createdAt: Date.now() });
      return res.status(200).json({ ok: true, code, plan: plan.name });
    }

    /* ===== Selebihnya wajib login ===== */
    const uid = await verifyUser(req);
    if (!uid) return res.status(401).json({ ok: false, error: "LOGIN_REQUIRED", message: "Masuk dengan Google dulu untuk berlangganan VIP." });

    /* ===== 3. VERIFIKASI STATUS VIP (dipanggil saat aplikasi dibuka) ===== */
    if (action === "verify") {
      const vip = await getVip(uid);
      return res.status(200).json({ ok: true, active: Boolean(vip), vip: vip || null });
    }

    /* ===== 4. CEK STATUS ORDER ===== */
    if (action === "status") {
      const orderId = String(req.query.orderId || "").trim();
      const order = (await db().ref(`vip_orders/${orderId}`).get()).val();
      if (!order || order.uid !== uid) return res.status(200).json({ ok: false, status: "NOT_FOUND" });
      const vip = order.status === "PAID" ? await getVip(uid) : null;
      return res.status(200).json({ ok: true, order: { ...order, uid: undefined }, vip });
    }

    /* ===== 5. TUKAR VOUCHER ===== */
    if (action === "redeem") {
      if (!(await rateLimit(`redeem_${uid}`, 10, 3600000))) return res.status(429).json({ ok: false, error: "terlalu banyak percobaan" });
      const code = String(body.code || "").trim().toUpperCase();
      if (!/^VIP-[A-Z0-9]{2,6}-[A-F0-9]{10}$/.test(code)) return res.status(200).json({ ok: false, error: "Kode tidak valid." });
      const ref = db().ref(`vip_vouchers/${code}`);
      const t = await ref.transaction((cur) => {
        if (cur === null) return cur;
        if (cur.used) return; // sudah dipakai
        return { ...cur, used: true, usedBy: uid, usedAt: Date.now() };
      });
      if (!t.committed || t.snapshot.val()?.usedBy !== uid) return res.status(200).json({ ok: false, error: "Kode tidak valid atau sudah dipakai." });
      const plan = VIP_PLANS[t.snapshot.val().planId] || VIP_PLANS.monthly;
      const vip = await grantVip(uid, plan, `VOUCHER-${code}`);
      return res.status(200).json({ ok: true, vip });
    }

    /* ===== 6. BUAT INVOICE ===== */
    if (!(await rateLimit(`create_${uid}`, 12, 3600000))) return res.status(429).json({ ok: false, error: "terlalu banyak tagihan, coba lagi nanti" });

    const planId = VIP_PLANS[body.planId] ? body.planId : "monthly";
    const method = ["QRIS", "BCA", "BRI", "MANDIRI"].includes(String(body.method).toUpperCase()) ? String(body.method).toUpperCase() : "QRIS";
    const plan = VIP_PLANS[planId];
    const orderId = newOrderId();
    const now = Date.now();
    const base = { orderId, uid, planId: plan.id, planName: plan.name, days: plan.days, method, basePrice: plan.price, status: "PENDING", createdAt: now, expiresAt: now + 15 * 60 * 1000 };

    const { TRIPAY_API_KEY: tKey, TRIPAY_PRIVATE_KEY: tPriv, TRIPAY_MERCHANT_CODE: tMerchant } = process.env;
    if (tKey && tPriv && tMerchant) {
      try {
        const signature = crypto.createHmac("sha256", tPriv).update(`${tMerchant}${orderId}${plan.price}`).digest("hex");
        const channelMap = { QRIS: "QRIS", BCA: "BCAVA", BRI: "BRIVA", MANDIRI: "MANDIRIVA" };
        const r = await fetch("https://tripay.co.id/api/transaction/create", {
          method: "POST",
          headers: { Authorization: `Bearer ${tKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            method: channelMap[method],
            merchant_ref: orderId,
            amount: plan.price,
            customer_name: "Trader RadarAI",
            customer_email: "trader@radarai.app",
            order_items: [{ sku: plan.id, name: `RadarAI ${plan.name}`, price: plan.price, quantity: 1 }],
            expired_time: Math.floor(now / 1000) + 15 * 60,
            signature,
          }),
          signal: AbortSignal.timeout(6500),
        });
        const j = await r.json();
        if (j?.success && j.data) {
          const order = { ...base, gateway: "TRIPAY", uniqueCode: 0, totalAmount: j.data.amount || plan.price, payCode: j.data.pay_code || "", qrUrl: j.data.qr_url || "" };
          await db().ref(`vip_orders/${orderId}`).set(order);
          return res.status(200).json({ ok: true, order: { ...order, uid: undefined } });
        }
      } catch {}
    }

    // Mode langsung (tanpa gateway): konfirmasi MANUAL oleh admin setelah cek mutasi
    const uniqueCode = 101 + crypto.randomInt(0, 798);
    const totalAmount = plan.price + uniqueCode;
    let qrUrl = "";
    if (method === "QRIS") {
      const qris = buildDynamicQris(process.env.QRIS_STATIC_PAYLOAD || "", totalAmount);
      if (!qris) return res.status(503).json({ ok: false, error: "QRIS belum tersedia. Pilih transfer bank atau hubungi admin." });
      qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(qris)}`;
    }
    const order = { ...base, gateway: "DIRECT", uniqueCode, totalAmount, qrUrl };
    await db().ref(`vip_orders/${orderId}`).set(order);
    return res.status(200).json({ ok: true, order: { ...order, uid: undefined } });
  } catch (err) {
    console.error("vip-payment error:", err);
    return res.status(500).json({ ok: false, error: "Terjadi kesalahan server." });
  }
};

// HARUS setelah module.exports di atas (kalau sebelum, akan tertimpa).
// Matikan body parser bawaan agar body mentah tersedia untuk cek tanda tangan webhook.
module.exports.config = { api: { bodyParser: false } };