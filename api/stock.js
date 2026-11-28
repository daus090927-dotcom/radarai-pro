// =========================================================
// API/STOCK.JS — Server Penarik Data Saham IHSG & Global
// Dilengkapi Cache 30 Detik (Anti-Limit Saat Ramai Pengunjung)
// & Dukungan Timeframe Intraday (15m, 1h, 4h, 1d)
// =========================================================

const stockServerCache = new Map();
const CACHE_TTL_MS = 30 * 1000; // Cache 30 detik

function mapTimeframeToYahoo(tf) {
  const clean = (tf || "1d").toLowerCase();
  if (clean === "1m" || clean === "5m") return { yfInterval: "5m", yfRange: "5d" };
  if (clean === "15m") return { yfInterval: "15m", yfRange: "5d" };
  if (clean === "1h" || clean === "4h") return { yfInterval: "60m", yfRange: "1mo" };
  return { yfInterval: "1d", yfRange: "3mo" };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const { symbol, interval } = req.query;

  if (!symbol) {
    return res.status(400).json({ error: "Parameter symbol wajib diisi" });
  }

  const cleanSymbol = symbol.trim().toUpperCase();
  const { yfInterval, yfRange } = mapTimeframeToYahoo(interval);
  const cacheKey = `${cleanSymbol}_${yfInterval}`;

  // Cek cache server terlebih dahulu
  const cached = stockServerCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CACHE_TTL_MS) {
    return res.status(200).json({ ...cached.payload, cached: true });
  }

  try {
    const yfUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanSymbol)}?interval=${yfInterval}&range=${yfRange}`;
    const response = await fetch(yfUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
      }
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: "Gagal mengambil data bursa" });
    }

    const json = await response.json();
    const result = json?.chart?.result?.[0];
    if (!result || !result.timestamp) {
      return res.status(404).json({ error: "Data saham tidak ditemukan" });
    }

    const ts = result.timestamp;
    const quote = result.indicators?.quote?.[0] || {};
    const candles = [];
    const seen = new Set();

    for (let i = 0; i < ts.length; i++) {
      if (quote.open?.[i] == null || quote.close?.[i] == null || seen.has(ts[i])) continue;
      seen.add(ts[i]);
      candles.push({
        time: ts[i],
        open: Number(quote.open[i]),
        high: Number(quote.high[i]),
        low: Number(quote.low[i]),
        close: Number(quote.close[i]),
        volume: Number(quote.volume?.[i] || 0)
      });
    }

    const trimmedCandles = candles.slice(-90);
    const lastClose = trimmedCandles[trimmedCandles.length - 1]?.close || 0;
    const livePrice = result.meta?.regularMarketPrice || lastClose;
    const prevClose = result.meta?.chartPreviousClose || trimmedCandles[0]?.open || livePrice;
    const changePct = prevClose ? ((livePrice - prevClose) / prevClose) * 100 : 0;

    const payload = {
      symbol: cleanSymbol,
      interval: yfInterval,
      livePrice,
      changePct,
      candles: trimmedCandles
    };

    stockServerCache.set(cacheKey, { time: Date.now(), payload });
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
