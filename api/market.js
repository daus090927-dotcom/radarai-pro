// =========================================================
// API/MARKET.JS — Berita, quote, series, fundamental, derivatif
// Perbaikan: tidak ada angka palsu, error tidak di-cache,
// cek API key, validasi simbol, CORS bisa dikunci.
// =========================================================

const serverCache = new Map();
const CACHE_TTL_MS = 30 * 1000;

function getCached(key) {
  const item = serverCache.get(key);
  if (!item) return null;
  if (Date.now() - item.time > CACHE_TTL_MS) {
    serverCache.delete(key);
    return null;
  }
  return item.data;
}
function setCached(key, data) {
  serverCache.set(key, { time: Date.now(), data });
}

function setCors(req, res) {
  const allowed = (process.env.ALLOWED_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (allowed.length === 0) res.setHeader("Access-Control-Allow-Origin", "*");
  else if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

const T = { signal: undefined };
const get = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout(9000) });
const SYMBOL_RE = /^[A-Z0-9.^=-]{1,15}$/;

export default async function handler(req, res) {
  setCors(req, res);
  const { type, symbol, category } = req.query || {};

  const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
  const TWELVEDATA_KEY = process.env.TWELVEDATA_API_KEY;

  const cleanSym = symbol ? String(symbol).trim().toUpperCase() : "";
  if (symbol && !SYMBOL_RE.test(cleanSym)) {
    return res.status(400).json({ error: "Format simbol tidak valid" });
  }

  try {
    // 1. Berita (Finnhub)
    if (type === "news") {
      if (!FINNHUB_KEY) return res.status(503).json({ error: "FINNHUB_API_KEY belum dipasang" });
      const cat = category === "general" ? "general" : "crypto";
      const key = `news_${cat}`;
      const cached = getCached(key);
      if (cached) return res.status(200).json(cached);

      const r = await get(`https://finnhub.io/api/v1/news?category=${cat}&token=${FINNHUB_KEY}`);
      if (!r.ok) return res.status(502).json({ error: "Layanan berita sedang tidak tersedia" });
      const data = await r.json();
      if (!Array.isArray(data)) return res.status(502).json({ error: "Respons berita tidak valid" });
      setCached(key, data);
      return res.status(200).json(data);
    }

    // 2. Quote saham US (Finnhub)
    if (type === "quote" && cleanSym) {
      if (!FINNHUB_KEY) return res.status(503).json({ error: "FINNHUB_API_KEY belum dipasang" });
      const key = `quote_${cleanSym}`;
      const cached = getCached(key);
      if (cached) return res.status(200).json(cached);

      const r = await get(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(cleanSym)}&token=${FINNHUB_KEY}`);
      if (!r.ok) return res.status(502).json({ error: "Quote tidak tersedia" });
      const data = await r.json();
      if (!data || !data.c) return res.status(404).json({ error: "Simbol tidak ditemukan" });
      setCached(key, data);
      return res.status(200).json(data);
    }

    // 3. Candle saham US (Twelve Data)
    if (type === "series" && cleanSym) {
      const key = `series_${cleanSym}`;
      const cached = getCached(key);
      if (cached) return res.status(200).json(cached);

      if (TWELVEDATA_KEY) {
        const r = await get(
          `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(cleanSym)}&interval=1day&outputsize=80&apikey=${TWELVEDATA_KEY}`
        );
        const data = await r.json();
        if (data && Array.isArray(data.values) && data.values.length > 5) {
          setCached(key, data);
          return res.status(200).json(data);
        }
      }
      return res.status(404).json({ error: "Data series tidak tersedia" });
    }

    // 4. Fundamental
    if (type === "fundamental" && cleanSym) {
      const key = `fund_${cleanSym}`;
      const cached = getCached(key);
      if (cached) return res.status(200).json(cached);

      if (!cleanSym.endsWith(".JK") && FINNHUB_KEY) {
        const r = await get(
          `https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(cleanSym)}&metric=all&token=${FINNHUB_KEY}`
        );
        if (r.ok) {
          const m = (await r.json())?.metric || {};
          if (m.peNormalizedAnnual || m.pbAnnual || m.roeRfy) {
            const result = {
              per: m.peNormalizedAnnual || m.peTTM || null,
              pbv: m.pbAnnual || m.pbQuarterly || null,
              roe: m.roeRfy || m.roeTTM || null,
              der: m["totalDebt/totalEquityAnnual"] || null,
              divYield: m.dividendYieldIndicatedAnnual || 0
            };
            setCached(key, result);
            return res.status(200).json(result);
          }
        }
      }

      // IDX via Yahoo (tidak resmi; bisa 401 tanpa crumb)
      try {
        const yf = await get(
          `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(cleanSym)}?modules=defaultKeyStatistics,financialData,summaryDetail`,
          { headers: { "User-Agent": "Mozilla/5.0" } }
        );
        if (yf.ok) {
          const r0 = (await yf.json())?.quoteSummary?.result?.[0];
          if (r0) {
            const sd = r0.summaryDetail || {};
            const ks = r0.defaultKeyStatistics || {};
            const fd = r0.financialData || {};
            const result = {
              per: sd.trailingPE?.raw || ks.forwardPE?.raw || null,
              pbv: ks.priceToBook?.raw || null,
              roe: fd.returnOnEquity?.raw ? fd.returnOnEquity.raw * 100 : null,
              der: fd.debtToEquity?.raw ? fd.debtToEquity.raw / 100 : null,
              divYield: sd.dividendYield?.raw ? sd.dividendYield.raw * 100 : 0
            };
            setCached(key, result);
            return res.status(200).json(result);
          }
        }
      } catch (_) {}

      return res.status(404).json({ error: "Data fundamental belum tersedia" });
    }

    // 5. Derivatif kripto (Binance Futures) — null jika gagal, TIDAK memalsukan angka
    if (type === "derivatives" && cleanSym) {
      const key = `deriv_${cleanSym}`;
      const cached = getCached(key);
      if (cached) return res.status(200).json(cached);

      const q = encodeURIComponent(cleanSym);
      const [premRes, oiRes, lsRes] = await Promise.all([
        get(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${q}`).catch(() => null),
        get(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${q}`).catch(() => null),
        get(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${q}&period=1h&limit=1`).catch(() => null)
      ]);

      const prem = premRes?.ok ? await premRes.json() : null;
      const oi = oiRes?.ok ? await oiRes.json() : null;
      const lsArr = lsRes?.ok ? await lsRes.json() : null;
      const ls = Array.isArray(lsArr) && lsArr[0] ? lsArr[0] : null;

      if (!prem && !oi && !ls) {
        return res.status(502).json({ error: "Data derivatif tidak tersedia saat ini" });
      }

      const result = {
        fundingRate: prem?.lastFundingRate != null ? parseFloat(prem.lastFundingRate) * 100 : null,
        markPrice: prem?.markPrice != null ? parseFloat(prem.markPrice) : null,
        openInterest: oi?.openInterest != null ? parseFloat(oi.openInterest) : null,
        longPct: ls?.longAccount != null ? parseFloat(ls.longAccount) * 100 : null,
        shortPct: ls?.shortAccount != null ? parseFloat(ls.shortAccount) * 100 : null
      };
      setCached(key, result);
      return res.status(200).json(result);
    }

    return res.status(400).json({ error: "Parameter type tidak valid" });
  } catch (err) {
    return res.status(500).json({ error: "Server gagal memproses permintaan" });
  }
}
