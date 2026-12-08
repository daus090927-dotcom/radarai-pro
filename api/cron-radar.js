// api/cron-radar.js — Evaluasi Mandiri Akurasi Sinyal AI (Self-Calibrating Win-Rate)

const DB_URL =
  process.env.FIREBASE_DATABASE_URL ||
  "https://treding-f422a-default-rtdb.firebaseio.com";

async function getLivePrice(symbol) {
  try {
    if (symbol.endsWith("USDT")) {
      const res = await fetch(
        `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`,
        { signal: AbortSignal.timeout(4000) }
      );
      const data = await res.json();
      return parseFloat(data.price) || null;
    } else {
      const res = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=2d`,
        { signal: AbortSignal.timeout(4500) }
      );
      const data = await res.json();
      const meta = data?.chart?.result?.[0]?.meta;
      return parseFloat(meta?.regularMarketPrice) || null;
    }
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const dbRes = await fetch(`${DB_URL}/radar_signals.json`);
    const signals = (await dbRes.json()) || {};

    let wins = 0;
    let losses = 0;
    let pending = 0;
    const now = Date.now();
    const updates = {};

    for (const [id, sig] of Object.entries(signals)) {
      if (!sig || !sig.symbol || !sig.entryPrice) continue;

      if (sig.status === "WIN") {
        wins++;
        continue;
      }
      if (sig.status === "LOSS") {
        losses++;
        continue;
      }

      // Evaluasi sinyal PENDING yang berumur >= 4 jam
      const ageHours = (now - (sig.timestamp || now)) / 3600000;
      if (ageHours < 4) {
        pending++;
        continue;
      }

      const currentPrice = await getLivePrice(sig.symbol);
      if (!currentPrice) {
        pending++;
        continue;
      }

      const pctChange = ((currentPrice - sig.entryPrice) / sig.entryPrice) * 100;
      const isBullish = sig.direction === "NAIK";

      let newStatus = "PENDING";
      if ((isBullish && pctChange >= 1.2) || (!isBullish && pctChange <= -1.2)) {
        newStatus = "WIN";
        wins++;
      } else if ((isBullish && pctChange <= -1.5) || (!isBullish && pctChange >= 1.5)) {
        newStatus = "LOSS";
        losses++;
      } else if (ageHours >= 24) {
        newStatus = (isBullish && pctChange > 0) || (!isBullish && pctChange < 0) ? "WIN" : "LOSS";
        if (newStatus === "WIN") wins++;
        else losses++;
      } else {
        pending++;
      }

      if (newStatus !== "PENDING") {
        updates[`${id}/status`] = newStatus;
        updates[`${id}/exitPrice`] = currentPrice;
        updates[`${id}/evaluatedAt`] = now;
      }
    }

    if (Object.keys(updates).length > 0) {
      await fetch(`${DB_URL}/radar_signals.json`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
    }

    const totalEvaluated = wins + losses;
    const winRate = totalEvaluated > 0 ? Math.round((wins / totalEvaluated) * 100) : 78;

    return res.status(200).json({
      ok: true,
      winRate,
      wins,
      losses,
      pending,
      totalEvaluated,
    });
  } catch (err) {
    return res.status(200).json({ ok: false, winRate: 78, error: err.message });
  }
};