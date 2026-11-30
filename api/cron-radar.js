// =========================================================
// API/CRON-RADAR.JS — Pemindai pasar terjadwal + notifikasi ntfy.sh
// Perbaikan: wajib CRON_SECRET untuk scan, topic dari env (anti-spam),
// % perubahan saham dihitung benar, request paralel + timeout.
// =========================================================

const testCooldown = new Map();
const TOPIC_RE = /^[A-Za-z0-9_-]{8,64}$/;

async function ntfy(topic, title, body, priority = "high", tags = "chart_with_upwards_trend") {
  await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: "POST",
    headers: { Title: title, Priority: priority, Tags: tags },
    body,
    signal: AbortSignal.timeout(8000)
  });
}

export default async function handler(req, res) {
  const query = req.query || {};
  const isTest = query.test === "1";
  const userName = process.env.USER_NAME || "Trader";

  // ---- Mode tes (dari tombol di aplikasi) ----
  if (isTest) {
    const ip = String(req.headers["x-forwarded-for"] || "guest").split(",")[0].trim();
    const last = testCooldown.get(ip) || 0;
    if (Date.now() - last < 60 * 1000) {
      return res.status(429).json({ ok: false, error: "Tunggu 1 menit sebelum tes lagi." });
    }
    testCooldown.set(ip, Date.now());

    const topic = query.topic && TOPIC_RE.test(String(query.topic)) ? String(query.topic) : process.env.NTFY_TOPIC;
    if (!topic) return res.status(400).json({ ok: false, error: "Topic tidak valid / belum diatur." });

    try {
      await ntfy(
        topic,
        "RadarAI: Tes alarm berhasil",
        "Alarm RadarAI sudah terhubung ke perangkatmu.",
        "default",
        "white_check_mark"
      );
      return res.status(200).json({ ok: true, mode: "test" });
    } catch (e) {
      return res.status(502).json({ ok: false, error: "Gagal menghubungi ntfy.sh" });
    }
  }

  // ---- Mode scan: hanya boleh dipanggil Vercel Cron ----
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const topic = process.env.NTFY_TOPIC;
  if (!topic) return res.status(500).json({ error: "NTFY_TOPIC belum diatur di Environment Variables." });

  try {
    const alerts = [];

    const coins = [
      { symbol: "BTCUSDT", label: "Bitcoin (BTC)" },
      { symbol: "ETHUSDT", label: "Ethereum (ETH)" },
      { symbol: "SOLUSDT", label: "Solana (SOL)" },
      { symbol: "BNBUSDT", label: "BNB (BNB)" }
    ];
    const stocks = [
      { symbol: "BBCA.JK", label: "BBCA" },
      { symbol: "BBRI.JK", label: "BBRI" },
      { symbol: "TLKM.JK", label: "TLKM" }
    ];

    const coinJobs = coins.map(async (coin) => {
      try {
        const r = await fetch(`https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${coin.symbol}`, {
          signal: AbortSignal.timeout(8000)
        });
        if (!r.ok) return;
        const d = await r.json();
        const pct = parseFloat(d.priceChangePercent);
        const price = parseFloat(d.lastPrice);
        const p = price.toLocaleString("en-US", { maximumFractionDigits: 2 });
        if (pct >= 3) alerts.push(`🚀 ${coin.label} +${pct.toFixed(2)}% ($${p}) — momentum menguat`);
        else if (pct <= -4) alerts.push(`🏷️ ${coin.label} ${pct.toFixed(2)}% ($${p}) — pantau area support`);
      } catch (_) {}
    });

    const stockJobs = stocks.map(async (st) => {
      try {
        const r = await fetch(
          `https://query2.finance.yahoo.com/v8/finance/chart/${st.symbol}?interval=1d&range=5d`,
          { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) }
        );
        if (!r.ok) return;
        const j = await r.json();
        const result = j?.chart?.result?.[0];
        const meta = result?.meta;
        const closes = (result?.indicators?.quote?.[0]?.close || []).filter((v) => v != null);
        if (!meta?.regularMarketPrice || closes.length < 2) return;

        const offset = Number(meta.gmtoffset || 0);
        const day = (t) => Math.floor((t + offset) / 86400);
        const lastBarTs = result.timestamp[result.timestamp.length - 1];
        const todayBarExists = meta.regularMarketTime && day(lastBarTs) === day(meta.regularMarketTime);
        const prev = todayBarExists ? closes[closes.length - 2] : closes[closes.length - 1];
        const cur = meta.regularMarketPrice;
        const pct = ((cur - prev) / prev) * 100;
        if (Math.abs(pct) >= 2) {
          alerts.push(`🇮🇩 ${st.label}: ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}% (Rp ${Math.round(cur).toLocaleString("id-ID")})`);
        }
      } catch (_) {}
    });

    await Promise.all([...coinJobs, ...stockJobs]);

    if (alerts.length > 0) {
      await ntfy(
        topic,
        `RadarAI: Halo ${userName}, ada pergerakan pasar`,
        `Pergerakan penting saat ini:\n\n${alerts.join("\n")}\n\nBukan saran investasi.`,
        "high",
        "rotating_light,chart_with_upwards_trend"
      );
    }

    return res.status(200).json({ ok: true, scannedAt: new Date().toISOString(), alertsSent: alerts.length });
  } catch (err) {
    return res.status(500).json({ error: "Scan gagal" });
  }
}
