// =========================================================
// API/CRON-RADAR.JS — Pemindai Pasar Otomatis 24 Jam
// Mengirim notifikasi push ke HP/PC via ntfy.sh saat ada
// lonjakan momentum harga meskipun aplikasi ditutup total.
// =========================================================

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  const topic =
    (req.query && req.query.topic) ||
    process.env.NTFY_TOPIC ||
    "radarai-daus-alert";

  const isTestMode = req.query && req.query.test === "1";

  try {
    // Jika pengguna menekan tombol "Tes Alarm ke HP"
    if (isTestMode) {
      await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: {
          Title: "RadarAI: Tes Alarm Layar Kunci Berhasil!",
          Priority: "high",
          Tags: "chart_with_upwards_trend,zap"
        },
        body: "Halo Daus! Alarm 24 jam RadarAI sudah terhubung ke HP kamu. Sinyal breakout akan langsung masuk ke layar kunci."
      });

      return res.status(200).json({
        ok: true,
        mode: "test",
        topic,
        message: "Notifikasi tes berhasil dikirim ke ntfy.sh"
      });
    }

    // 1. Pindai Kripto Utama via Binance Public API
    const watchCoins = [
      { symbol: "BTCUSDT", label: "Bitcoin (BTC)" },
      { symbol: "ETHUSDT", label: "Ethereum (ETH)" },
      { symbol: "SOLUSDT", label: "Solana (SOL)" },
      { symbol: "BNBUSDT", label: "BNB Coin (BNB)" }
    ];

    const alerts = [];

    for (const coin of watchCoins) {
      try {
        const r = await fetch(
          `https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${coin.symbol}`
        );
        if (!r.ok) continue;
        const d = await r.json();
        const pct = parseFloat(d.priceChangePercent);
        const price = parseFloat(d.lastPrice);

        if (pct >= 3.0) {
          alerts.push(
            `🚀 ${coin.label} naik +${pct.toFixed(2)}% ($${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}) — Momentum beli menguat!`
          );
        } else if (pct <= -4.0) {
          alerts.push(
            `🏷️ ${coin.label} diskon ${pct.toFixed(2)}% ($${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}) — Pantau area lantai beli!`
          );
        }
      } catch (e) {}
    }

    // 2. Pindai Saham Blue Chip IHSG via Yahoo Finance
    const watchStocks = [
      { symbol: "BBCA.JK", label: "Saham BBCA" },
      { symbol: "BBRI.JK", label: "Saham BBRI" },
      { symbol: "TLKM.JK", label: "Saham TLKM" }
    ];

    for (const st of watchStocks) {
      try {
        const yfUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${st.symbol}?interval=1d&range=5d`;
        const r = await fetch(yfUrl, {
          headers: { "User-Agent": "Mozilla/5.0" }
        });
        if (!r.ok) continue;
        const json = await r.json();
        const meta = json?.chart?.result?.[0]?.meta;
        if (meta && meta.regularMarketPrice && meta.chartPreviousClose) {
          const cur = meta.regularMarketPrice;
          const prev = meta.chartPreviousClose;
          const pct = ((cur - prev) / prev) * 100;
          if (Math.abs(pct) >= 2.0) {
            alerts.push(
              `🇮🇩 ${st.label}: ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}% (Rp ${Math.round(cur).toLocaleString("id-ID")})`
            );
          }
        }
      } catch (e) {}
    }

   // 3. Kirim Notifikasi Layar Kunci jika ada sinyal aktif
    if (alerts.length > 0) {
      const userName = (req.query && req.query.name) || process.env.USER_NAME || "Daus";
      const messageBody = `Halo ${userName}! Ada pergerakan penting di pasar sekarang:\n\n` + alerts.join("\n");
      await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
        method: "POST",
        headers: {
          Title: `RadarAI: Halo ${userName}, Cek Pasar Sekarang!`,
          Priority: "high",
          Tags: "rotating_light,chart_with_upwards_trend"
        },
        body: messageBody
      });
    }

    return res.status(200).json({
      ok: true,
      scannedAt: new Date().toISOString(),
      topic,
      alertsSent: alerts.length,
      alerts
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
