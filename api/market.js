// api/market.js — Unified Market Proxy (Crypto + Stocks + Commodities + Forex + Indices)
const stockHandler = require("./stock");

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const rawSymbol = String(req.query.symbol || "BTCUSDT").trim().toUpperCase();
  const interval = String(req.query.interval || req.query.tf || "4h").toLowerCase();

  if (rawSymbol.endsWith("USDT")) {
    const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
    for (const host of hosts) {
      try {
        const kRes = await fetch(
          `${host}/api/v3/klines?symbol=${encodeURIComponent(rawSymbol)}&interval=${interval}&limit=150`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!kRes.ok) continue;
        const rows = await kRes.json();
        if (!Array.isArray(rows) || !rows.length) continue;

        const candles = rows.map((r) => ({
          time: Math.floor(Number(r[0]) / 1000),
          open: parseFloat(r[1]),
          high: parseFloat(r[2]),
          low: parseFloat(r[3]),
          close: parseFloat(r[4]),
          volume: parseFloat(r[5]),
        }));
        const last = candles[candles.length - 1];
        const prev = candles[candles.length - 2] || last;
        const changePercent =
          prev.close > 0 ? +(((last.close - prev.close) / prev.close) * 100).toFixed(2) : 0;

        return res.status(200).json({
          ok: true,
          symbol: rawSymbol,
          currency: "USD",
          price: last.close,
          previousClose: prev.close,
          changePercent,
          candles,
          data: candles,
        });
      } catch {}
    }
  }

  // Semua saham, komoditas, forex, dan indeks otomatis diteruskan ke multi-source stockHandler
  return stockHandler(req, res);
};