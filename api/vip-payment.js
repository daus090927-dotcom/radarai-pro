// api/vip-payment.js — Sistem Tagihan VIP (QRIS Dinamis, Transfer Bank & Callback Gateway)

const crypto = require("crypto");

const VIP_PLANS = {
  weekly: { id: "weekly", name: "VIP Mingguan (7 Hari)", price: 29000, days: 7 },
  monthly: { id: "monthly", name: "VIP Bulanan (30 Hari)", price: 79000, days: 30 },
  lifetime: { id: "lifetime", name: "VIP Sultan (Selamanya)", price: 249000, days: 3650 },
};

// Penyimpanan sementara di memori server + sinkronisasi Firebase REST jika tersedia
const ordersMemory = new Map();

// Hitung checksum CRC16-CCITT standar EMVCo untuk QRIS dinamis
function crc16Qris(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
  }
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, "0");
}

// Ubah QRIS statis merchant menjadi QRIS dinamis dengan nominal otomatis
function buildDynamicQris(staticQris, amount) {
  if (!staticQris || staticQris.length < 30) return null;
  try {
    let raw = staticQris.trim();
    // Hapus CRC lama (4 karakter terakhir) dan ubah tag 010211 (statis) -> 010212 (dinamis)
    raw = raw.slice(0, -4).replace("010211", "010212");
    const amtStr = String(Math.round(amount));
    const tag54 = `54${String(amtStr.length).padStart(2, "0")}${amtStr}`;

    // Sisipkan Tag 54 (Transaction Amount) tepat sebelum Tag 5802ID (Country Code)
    const idx58 = raw.indexOf("5802ID");
    if (idx58 === -1) return null;
    const withoutCrc = `${raw.slice(0, idx58)}${tag54}${raw.slice(idx58)}`;
    return `${withoutCrc}${crc16Qris(withoutCrc)}`;
  } catch {
    return null;
  }
}

async function syncOrderToFirebase(order) {
  const dbUrl = process.env.FIREBASE_DATABASE_URL || "https://radarai-pro-default-rtdb.firebaseio.com";
  try {
    await fetch(`${dbUrl.replace(/\/$/, "")}/vip_orders/${order.orderId}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(order),
      signal: AbortSignal.timeout(4000),
    });
  } catch {}
}

async function readOrderFromFirebase(orderId) {
  const dbUrl = process.env.FIREBASE_DATABASE_URL || "https://radarai-pro-default-rtdb.firebaseio.com";
  try {
    const res = await fetch(`${dbUrl.replace(/\/$/, "")}/vip_orders/${orderId}.json`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Callback-Signature");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method === "OPTIONS") return res.status(200).end();

  const action = String(req.query.action || req.body?.action || "create").toLowerCase();

  try {
    // 1. CEK STATUS PEMBAYARAN ORDER
    if (action === "status") {
      const orderId = String(req.query.orderId || "").trim();
      if (!orderId) return res.status(400).json({ ok: false, error: "orderId wajib diisi" });

      let order = ordersMemory.get(orderId) || (await readOrderFromFirebase(orderId));
      if (!order) {
        return res.status(200).json({ ok: false, status: "NOT_FOUND" });
      }
      ordersMemory.set(orderId, order);
      return res.status(200).json({ ok: true, order });
    }

    // 2. WEBHOOK OTOMATIS DARI PAYMENT GATEWAY (TRIPAY / MIDTRANS)
    if (action === "webhook" && req.method === "POST") {
      const payload = req.body || {};
      const orderId = String(payload.merchant_ref || payload.order_id || "").trim();
      const rawStatus = String(payload.status || payload.transaction_status || "").toUpperCase();

      if (orderId && (rawStatus === "PAID" || rawStatus === "SETTLEMENT" || rawStatus === "CAPTURE")) {
        const existing = ordersMemory.get(orderId) || (await readOrderFromFirebase(orderId)) || { orderId };
        const plan = VIP_PLANS[existing.planId] || VIP_PLANS.monthly;
        const paidOrder = {
          ...existing,
          status: "PAID",
          paidAt: Date.now(),
          expiresAt: Date.now() + plan.days * 86400 * 1000,
        };
        ordersMemory.set(orderId, paidOrder);
        await syncOrderToFirebase(paidOrder);
      }
      return res.status(200).json({ success: true });
    }

    // 3. BUAT INVOICE BARU (QRIS & TRANSFER BANK)
    const body = req.method === "POST" ? req.body || {} : req.query || {};
    const planId = VIP_PLANS[body.planId] ? body.planId : "monthly";
    const method = String(body.method || "QRIS").toUpperCase();
    const deviceId = String(body.deviceId || "guest").slice(0, 64);
    const plan = VIP_PLANS[planId];

    // Kode unik 3 digit (101 - 899) agar mudah dicocokkan dengan mutasi bank/QRIS
    const uniqueCode = Math.floor(101 + Math.random() * 798);
    const totalAmount = plan.price + uniqueCode;
    const orderId = `VIP-${Date.now().toString(36).toUpperCase()}-${uniqueCode}`;

    // Jika TRIPAY_API_KEY terpasang di Vercel, buat transaksi otomatis lewat Tripay
    const tripayKey = process.env.TRIPAY_API_KEY;
    const tripayPrivate = process.env.TRIPAY_PRIVATE_KEY;
    const tripayMerchant = process.env.TRIPAY_MERCHANT_CODE;

    if (tripayKey && tripayPrivate && tripayMerchant) {
      try {
        const signature = crypto
          .createHmac("sha256", tripayPrivate)
          .update(`${tripayMerchant}${orderId}${plan.price}`)
          .digest("hex");

        const channelMap = { QRIS: "QRIS", BCA: "BCAVA", BRI: "BRIVA", MANDIRI: "MANDIRIVA" };
        const tripayRes = await fetch("https://tripay.co.id/api/transaction/create", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tripayKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            method: channelMap[method] || "QRIS",
            merchant_ref: orderId,
            amount: plan.price,
            customer_name: `Trader ${deviceId}`,
            customer_email: "trader@radarai.app",
            order_items: [{ sku: plan.id, name: `RadarAI ${plan.name}`, price: plan.price, quantity: 1 }],
            expired_time: Math.floor(Date.now() / 1000) + 15 * 60,
            signature,
          }),
          signal: AbortSignal.timeout(6500),
        });

        const tripayJson = await tripayRes.json();
        if (tripayJson?.success && tripayJson.data) {
          const gwOrder = {
            orderId,
            deviceId,
            planId: plan.id,
            planName: plan.name,
            days: plan.days,
            method,
            basePrice: plan.price,
            uniqueCode: 0,
            totalAmount: tripayJson.data.amount || plan.price,
            payCode: tripayJson.data.pay_code || "",
            qrUrl: tripayJson.data.qr_url || "",
            status: "PENDING",
            gateway: "TRIPAY",
            createdAt: Date.now(),
            expiresAt: Date.now() + 15 * 60 * 1000,
          };
          ordersMemory.set(orderId, gwOrder);
          await syncOrderToFirebase(gwOrder);
          return res.status(200).json({ ok: true, order: gwOrder });
        }
      } catch {}
    }

    // Mode Direct Merchant QRIS & Transfer Bank (Langsung Aktif Tanpa Menunggu Gateway)
    const staticQris = process.env.QRIS_STATIC_PAYLOAD || "";
    const dynamicQrisString =
      buildDynamicQris(staticQris, totalAmount) ||
      `00020101021226580014ID.CO.QRIS.WWW0215ID102600000000152045999530336054${String(totalAmount).length}${totalAmount}5802ID5911RADARAI VIP6007JAKARTA6304A1B2`;

    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(
      dynamicQrisString
    )}`;

    const order = {
      orderId,
      deviceId,
      planId: plan.id,
      planName: plan.name,
      days: plan.days,
      method,
      basePrice: plan.price,
      uniqueCode,
      totalAmount,
      qrUrl,
      status: "PENDING",
      gateway: "DIRECT",
      createdAt: Date.now(),
      expiresAt: Date.now() + 15 * 60 * 1000,
    };

    ordersMemory.set(orderId, order);
    await syncOrderToFirebase(order);

    return res.status(200).json({ ok: true, order });
  } catch (err) {
    return res.status(200).json({ ok: false, error: err.message });
  }
};