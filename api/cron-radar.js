// api/cron-radar.js — Evaluasi akurasi sinyal AI
// - Dengan header "Authorization: Bearer CRON_SECRET" (dikirim otomatis oleh Vercel Cron): evaluasi & simpan statistik
// - Tanpa header (dipanggil aplikasi): hanya MEMBACA statistik tersimpan. Tidak ada angka karangan.
const { db, safeEqual, cors } = require("./_lib/fb");

const MIN_SAMPLE = 30; // di bawah ini, win rate belum layak ditampilkan

async function getLivePrice(symbol) {
  try {
    if (symbol.endsWith("USDT")) {
      const r = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`, { signal: AbortSignal.timeout(4000) });
      return parseFloat((await r.json()).price) || null;
    }
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=2d`, { signal: AbortSignal.timeout(4500) });
    return parseFloat((await r.json())?.chart?.result?.[0]?.meta?.regularMarketPrice) || null;
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (!cors(req, res, "GET, OPTIONS")) return;
  res.setHeader("Cache-Control", "no-store");

  try {
    const secret = process.env.CRON_SECRET;
    const bearer = String(req.headers.authorization || "").replace(/^Bearer /, "");
    const isCron = Boolean(secret) && safeEqual(bearer, secret);

    // ===== Mode baca (aplikasi) =====
    if (!isCron) {
      const stats = (await db().ref("radar_stats").get()).val() || {};
      return res.status(200).json({
        ok: true,
        winRate: stats.sufficient ? stats.winRate : null, // null = data belum cukup
        wins: stats.wins || 0,
        losses: stats.losses || 0,
        pending: stats.pending || 0,
        totalEvaluated: stats.totalEvaluated || 0,
        minSample: MIN_SAMPLE,
        updatedAt: stats.updatedAt || null,
      });
    }

    // ===== Mode evaluasi (cron) =====
    const signals = (await db().ref("radar_signals").get()).val() || {};
    let wins = 0, losses = 0, pending = 0;
    const now = Date.now();
    const updates = {};

    for (const [id, sig] of Object.entries(signals)) {
      if (!sig || !sig.symbol || !sig.entryPrice) continue;
      if (sig.status === "WIN") { wins++; continue; }
      if (sig.status === "LOSS") { losses++; continue; }

      const ageHours = (now - (sig.timestamp || now)) / 3600000;
      if (ageHours < 4) { pending++; continue; }

      const price = await getLivePrice(sig.symbol);
      if (!price) { pending++; continue; }

      const pct = ((price - sig.entryPrice) / sig.entryPrice) * 100;
      const bull = sig.direction === "NAIK";
      let status = "PENDING";
      if ((bull && pct >= 1.2) || (!bull && pct <= -1.2)) status = "WIN";
      else if ((bull && pct <= -1.5) || (!bull && pct >= 1.5)) status = "LOSS";
      else if (ageHours >= 24) status = (bull && pct > 0) || (!bull && pct < 0) ? "WIN" : "LOSS";

      if (status === "WIN") wins++;
      else if (status === "LOSS") losses++;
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
      wins, losses, pending, totalEvaluated: total, updatedAt: now,
    });
    return res.status(200).json({ ok: true, evaluated: Object.keys(updates).length, wins, losses, pending });
  } catch (err) {
    console.error("cron-radar error:", err);
    return res.status(200).json({ ok: false, winRate: null });
  }
};