// =========================================================
// API/STOCK.JS — Data saham IHSG & global (Yahoo Finance)
// Perbaikan: % perubahan harian benar, 4H = gabungan 4 jam,
// cache per-timeframe, validasi simbol, CORS bisa dikunci.
// =========================================================

const cache = new Map();
const TTL_MS = 30 * 1000;

const TF_MAP = {
  "1m": { i: "5m", r: "1mo", agg: 0 },
  "5m": { i: "5m", r: "1mo", agg: 0 },
  "15m": { i: "15m", r: "60d", agg: 0 },
  "1h": { i: "60m", r: "6mo", agg: 0 },
  "4h": { i: "60m", r: "6mo", agg: 4 * 3600 },
  "1d": { i: "1d", r: "5y", agg: 0 }
};

function setCors(req, res) {
  const allowed = (process.env.ALLOWED_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (allowed.length === 0) res.setHeader("Access-Control-Allow-Origin", "*");
  else if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

// Gabungkan candle kecil jadi candle besar (mis. 60m -> 4h), rata sesuai jam bursa lokal
function aggregate(candles, offset, secs) {
  const out = [];
  let cur = null;
  let key = null;
  for (const c of candles) {
    const k = Math.floor((c.time + offset) / secs);
    if (k !== key) {
      if (cur) out.push(cur);
      key = k;
      cur = { ...c };
    } else {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.close = c.close;
      cur.volume += c.volume;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export default async function handler(req, res) {
  setCors(req, res);
  const { symbol, interval } = req.query || {};

  if (!symbol) return res.status(400).json({ error: "Parameter symbol wajib diisi" });

  const cleanSymbol = String(symbol).trim().toUpperCase();
  if (!/^[A-Z0-9.^=-]{1,15}$/.test(cleanSymbol)) {
    return res.status(400).json({ error: "Format simbol tidak valid" });
  }

  const tf = TF_MAP[String(interval || "1d").toLowerCase()] ? String(interval || "1d").toLowerCase() : "1d";
  const cfg = TF_MAP[tf];
  const cacheKey = `${cleanSymbol}_${tf}`;

  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.time < TTL_MS) {
    return res.status(200).json({ ...hit.payload, cached: true });
  }

  try {
    const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanSymbol)}?interval=${cfg.i}&range=${cfg.r}`;
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      signal: AbortSignal.timeout(9000)
    });

    if (!response.ok) {
      return res.status(response.status === 404 ? 404 : 502).json({ error: "Gagal mengambil data bursa" });
    }

    const json = await response.json();
    const result = json?.chart?.result?.[0];
    if (!result || !Array.isArray(result.timestamp)) {
      return res.status(404).json({ error: "Data saham tidak ditemukan" });
    }

    const offset = Number(result.meta?.gmtoffset || 0);
    const ts = result.timestamp;
    const q = result.indicators?.quote?.[0] || {};
    let candles = [];
    const seen = new Set();

    for (let i = 0; i < ts.length; i++) {
      if (q.open?.[i] == null || q.high?.[i] == null || q.low?.[i] == null || q.close?.[i] == null) continue;
      if (seen.has(ts[i])) continue;
      seen.add(ts[i]);
      candles.push({
        time: ts[i],
        open: Number(q.open[i]),
        high: Number(q.high[i]),
        low: Number(q.low[i]),
        close: Number(q.close[i]),
        volume: Number(q.volume?.[i] || 0)
      });
    }

    if (candles.length === 0) return res.status(404).json({ error: "Data saham kosong" });

    // Penutupan KEMARIN = close candle terakhir dari hari bursa sebelumnya
    const lastDay = Math.floor((candles[candles.length - 1].time + offset) / 86400);
    let prevClose = null;
    for (let i = candles.length - 1; i >= 0; i--) {
      if (Math.floor((candles[i].time + offset) / 86400) < lastDay) {
        prevClose = candles[i].close;
        break;
      }
    }
    if (prevClose == null) prevClose = result.meta?.previousClose ?? result.meta?.chartPreviousClose ?? candles[0].open;

    if (cfg.agg) candles = aggregate(candles, offset, cfg.agg);

    const trimmed = candles.slice(-1500);
    const livePrice = result.meta?.regularMarketPrice || trimmed[trimmed.length - 1].close;
    const changePct = prevClose ? ((livePrice - prevClose) / prevClose) * 100 : 0;

    const payload = {
      symbol: cleanSymbol,
      interval: tf,
      livePrice,
      prevClose,
      changePct,
      delayed: cleanSymbol.endsWith(".JK"), // data IDX dari Yahoo umumnya tertunda
      candles: trimmed
    };

    cache.set(cacheKey, { time: Date.now(), payload });
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({ error: "Server gagal memproses data saham" });
  }
}
