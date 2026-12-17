// =========================================================================
// api/cron-radar.js — Evaluasi Akurasi Sinyal Jujur + Tes Alarm Aman
// =========================================================================
const { db, verifyUser, rateLimit, safeEqual, cors } = require("./_lib/fb");

const MIN_SAMPLE = 30;
const BLOCKED_PUBLIC_TOPICS = new Set(["radarai-alert", "radarai-alert-hp", "test", "alerts"]);

const TD_MAP = {
  "GC=F": "XAU/USD",
  "SI=F": "XAG/USD",
  "EURUSD=X": "EUR/USD",
  "GBPUSD=X": "GBP/USD",
  "USDJPY=X": "USD/JPY",
  "USDIDR=X": "USD/IDR",
  "AUDUSD=X": "AUD/USD",
  "USDCAD=X": "USD/CAD",
  "USDCHF=X": "USD/CHF",
  "EURJPY=X": "EUR/JPY",
  "GBPJPY=X": "GBP/JPY",
};

function getSymmetricThresholds(symbol) {
  const s = String(symbol || "").toUpperCase();
  if (s.endsWith("=X")) return { tpPct: 0.25, slPct: 0.25, costPct: 0.02 };
  if (s === "GC=F" || s === "SI=F" || s === "CL=F") return { tpPct: 0.6, slPct: 0.6, costPct: 0.03 };
  if (s.endsWith("USDT")) return { tpPct: 1.5, slPct: 1.5, costPct: 0.1 };
  if (s.endsWith(".JK")) return { tpPct: 1.5, slPct: 1.5, costPct: 0.25 };
  return { tpPct: 1.2, slPct: 1.2, costPct: 0.05 };
}

function parseDirection(dirRaw) {
  const d = String(dirRaw || "").trim().toUpperCase();
  if (d === "NAIK" || d === "BUY" || d === "LONG") return "BULL";
  if (d === "TURUN" || d === "SELL" || d === "SHORT") return "BEAR";
  return null;
}

async function getLivePrice(symbol) {
  const sym = String(symbol || "").trim().toUpperCase();
  try {
    if (sym.endsWith("USDT") || sym === "GC=F") {
      const pair = sym === "GC=F" ? "PAXGUSDT" : sym;
      for (const host of ["https://data-api.binance.vision", "https://api.binance.com"]) {
        try {
          const r = await fetch(`${host}/api/v3/ticker/price?symbol=${encodeURIComponent(pair)}`, {
            signal: AbortSignal.timeout(4000),
          });
          if (!r.ok) continue;
          const p = parseFloat((await r.json()).price);
          if (Number.isFinite(p) && p > 0) return p;
        } catch {}
      }
      if (sym !== "GC=F") return null;
    }

    if (process.env.TWELVE_DATA_API_KEY) {
      let tdSym = TD_MAP[sym] || null;
      if (!tdSym && /^[A-Z]{6}=X$/.test(sym)) {
        const pair = sym.replace("=X", "");
        tdSym = `${pair.slice(0, 3)}/${pair.slice(3, 6)}`;
      }
      if (tdSym) {
        const r = await fetch(
          `https://api.twelvedata.com/price?symbol=${encodeURIComponent(tdSym)}&apikey=${encodeURIComponent(process.env.TWELVE_DATA_API_KEY)}`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (r.ok) {
          const p = parseFloat((await r.json()).price);
          if (Number.isFinite(p) && p > 0) return p;
        }
      }
    }

    const r = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=2d`,
      {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!r.ok) return null;
    const p = parseFloat((await r.json())?.chart?.result?.[0]?.meta?.regularMarketPrice);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (!cors(req, res, "GET, OPTIONS")) return;
  res.setHeader("Cache-Control", "no-store");

  try {
    const secret = process.env.CRON_SECRET;
    const bearer = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    const isCron = Boolean(secret) && safeEqual(bearer, secret);

    // Mode tes notifikasi ntfy.sh diamankan (wajib cron secret atau user login + rate limit)
    if (String(req.query?.test || "") === "1") {
      const uid = isCron ? "cron" : await verifyUser(req);
      if (!uid) {
        return res.status(401).json({ ok: false, error: "Harus login atau menyertakan otorisasi cron." });
      }
      const allowed = await rateLimit(`ntfy_test_${uid}`, 5, 3600000);
      if (!allowed) {
        return res.status(429).json({ ok: false, error: "Terlalu banyak tes notifikasi. Coba lagi nanti." });
      }

      const topic = String(req.query?.topic || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
      if (!topic || BLOCKED_PUBLIC_TOPICS.has(topic.toLowerCase())) {
        return res.status(400).json({ ok: false, error: "Gunakan nama topic unik pribadi, bukan topic publik umum." });
      }

      const pushRes = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: { Title: "RadarAI: Tes Alarm", Priority: "default" },
        body: "Tes koneksi notifikasi RadarAI berhasil dikirim.",
        signal: AbortSignal.timeout(4500),
      });
      return res.status(pushRes.ok ? 200 : 502).json({
        ok: pushRes.ok,
        sent: pushRes.ok,
        status: pushRes.status,
      });
    }

    if (!isCron) {
      const stats = (await db().ref("radar_stats").get()).val() || {};
      return res.status(200).json({
        ok: true,
        winRate: stats.sufficient ? stats.winRate : null,
        wins: stats.wins || 0,
        losses: stats.losses || 0,
        expired: stats.expired || 0,
        pending: stats.pending || 0,
        totalEvaluated: stats.totalEvaluated || 0,
        minSample: MIN_SAMPLE,
        updatedAt: stats.updatedAt || null,
      });
    }

    const signals = (await db().ref("radar_signals").get()).val() || {};
    let wins = 0, losses = 0, expired = 0, pending = 0;
    const now = Date.now();
    const updates = {};

    for (const [id, sig] of Object.entries(signals)) {
      if (!sig || !sig.symbol || !Number.isFinite(Number(sig.entryPrice)) || Number(sig.entryPrice) <= 0) continue;
      if (sig.status === "WIN") { wins++; continue; }
      if (sig.status === "LOSS") { losses++; continue; }
      if (sig.status === "EXPIRED") { expired++; continue; }

      const dir = parseDirection(sig.direction);
      if (!dir) continue;

      const ageHours = (now - (Number(sig.timestamp) || now)) / 3600000;
      if (ageHours < 4) { pending++; continue; }

      const price = await getLivePrice(sig.symbol);
      if (!price) { pending++; continue; }

      const entryPrice = Number(sig.entryPrice);
      const isBull = dir === "BULL";
      const tp = Number(sig.tpPrice);
      const sl = Number(sig.slPrice);
      const hasCustomLevels =
        Number.isFinite(tp) && tp > 0 && Number.isFinite(sl) && sl > 0 &&
        ((isBull && tp > entryPrice && sl < entryPrice) || (!isBull && tp < entryPrice && sl > entryPrice));

      let status = "PENDING";
      if (hasCustomLevels) {
        if ((isBull && price >= tp) || (!isBull && price <= tp)) status = "WIN";
        else if ((isBull && price <= sl) || (!isBull && price >= sl)) status = "LOSS";
        else if (ageHours >= 24) status = "EXPIRED";
      } else {
        const cfg = getSymmetricThresholds(sig.symbol);
        const rawPct = ((price - entryPrice) / entryPrice) * 100;
        const netPct = (isBull ? rawPct : -rawPct) - cfg.costPct;
        if (netPct >= cfg.tpPct) status = "WIN";
        else if (netPct <= -cfg.slPct) status = "LOSS";
        else if (ageHours >= 24) status = "EXPIRED";
      }

      if (status === "WIN") wins++;
      else if (status === "LOSS") losses++;
      else if (status === "EXPIRED") expired++;
      else pending++;

      if (status !== "PENDING") {
        updates[`${id}/status`] = status;
        updates[`${id}/exitPrice`] = price;
        updates[`${id}/evaluatedAt`] = now;
      }
    }

    if (Object.keys(updates).length) await db().ref("radar_signals").update(updates);

    const total = wins + losses;
    await db().ref("radar_stats").set({
      winRate: total ? Math.round((wins / total) * 100) : null,
      sufficient: total >= MIN_SAMPLE,
      wins,
      losses,
      expired,
      pending,
      totalEvaluated: total,
      updatedAt: now,
    });
    return res.status(200).json({ ok: true, evaluated: Object.keys(updates).length, wins, losses, expired, pending });
  } catch (err) {
    console.error("cron-radar error:", err?.message || err);
    const isNotConfigured = String(err?.message || "").includes("belum dikonfigurasi");
    return res.status(200).json({
      ok: false,
      winRate: null,
      reason: isNotConfigured ? "FIREBASE_NOT_CONFIGURED" : "CRON_ERROR",
    });
  }
};