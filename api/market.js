const serverCache = new Map();
const CACHE_TTL_MS = 30 * 1000; // Simpan hasil 30 detik agar anti-limit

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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const { type, symbol, category } = req.query;

  const FINNHUB_KEY = process.env.FINNHUB_API_KEY;
  const TWELVEDATA_KEY = process.env.TWELVEDATA_API_KEY;

  try {
    // 1. Jalur Berita Sentimen Pasar (Finnhub)
    if (type === "news") {
      const cat = category === "general" ? "general" : "crypto";
      const cacheKey = `news_${cat}`;
      const cached = getCached(cacheKey);
      if (cached) return res.status(200).json(cached);

      const url = `https://finnhub.io/api/v1/news?category=${cat}&token=${FINNHUB_KEY}`;
      const r = await fetch(url);
      const data = await r.json();
      setCached(cacheKey, data);
      return res.status(200).json(data);
    }

    // 2. Jalur Harga Saham US Real-Time (Finnhub Quote)
    if (type === "quote" && symbol) {
      const cleanSym = symbol.toUpperCase();
      const cacheKey = `quote_${cleanSym}`;
      const cached = getCached(cacheKey);
      if (cached) return res.status(200).json(cached);

      const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(cleanSym)}&token=${FINNHUB_KEY}`;
      const r = await fetch(url);
      const data = await r.json();
      setCached(cacheKey, data);
      return res.status(200).json(data);
    }

    // 3. Jalur Grafik Lilin Saham US (Twelve Data)
    if (type === "series" && symbol) {
      const cleanSym = symbol.toUpperCase();
      const cacheKey = `series_${cleanSym}`;
      const cached = getCached(cacheKey);
      if (cached) return res.status(200).json(cached);

      if (TWELVEDATA_KEY) {
        const tdUrl = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(cleanSym)}&interval=1day&outputsize=80&apikey=${TWELVEDATA_KEY}`;
        const r = await fetch(tdUrl);
        const data = await r.json();
        if (data && Array.isArray(data.values) && data.values.length > 5) {
          setCached(cacheKey, data);
          return res.status(200).json(data);
        }
      }

      return res.status(404).json({ error: "Data series tidak tersedia" });
    }

    // 4. Jalur Data Fundamental & Valuasi Saham (PER, PBV, ROE, DER, Dividen)
    if (type === "fundamental" && symbol) {
      const cleanSym = symbol.toUpperCase();
      const cacheKey = `fund_${cleanSym}`;
      const cached = getCached(cacheKey);
      if (cached) return res.status(200).json(cached);

      // Untuk saham US via Finnhub Metric
      if (!cleanSym.endsWith(".JK") && FINNHUB_KEY) {
        const fhMetricUrl = `https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(cleanSym)}&metric=all&token=${FINNHUB_KEY}`;
        const r = await fetch(fhMetricUrl);
        const json = await r.json();
        const m = json?.metric || {};
        if (m && (m.peNormalizedAnnual || m.pbAnnual || m.roeRfy)) {
          const result = {
            per: m.peNormalizedAnnual || m.peTTM || null,
            pbv: m.pbAnnual || m.pbQuarterly || null,
            roe: m.roeRfy || m.roeTTM || null,
            der: m["totalDebt/totalEquityAnnual"] || null,
            divYield: m.dividendYieldIndicatedAnnual || 0
          };
          setCached(cacheKey, result);
          return res.status(200).json(result);
        }
      }

      // Untuk saham IHSG (.JK) via Yahoo Finance QuoteSummary
      const yfSummaryUrl = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(cleanSym)}?modules=defaultKeyStatistics,financialData,summaryDetail`;
      const yfRes = await fetch(yfSummaryUrl, {
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      if (yfRes.ok) {
        const yfJson = await yfRes.json();
        const res0 = yfJson?.quoteSummary?.result?.[0];
        if (res0) {
          const sd = res0.summaryDetail || {};
          const ks = res0.defaultKeyStatistics || {};
          const fd = res0.financialData || {};
          const result = {
            per: sd.trailingPE?.raw || ks.forwardPE?.raw || null,
            pbv: ks.priceToBook?.raw || null,
            roe: fd.returnOnEquity?.raw ? fd.returnOnEquity.raw * 100 : null,
            der: fd.debtToEquity?.raw ? fd.debtToEquity.raw / 100 : null,
            divYield: sd.dividendYield?.raw ? sd.dividendYield.raw * 100 : 0
          };
          setCached(cacheKey, result);
          return res.status(200).json(result);
        }
      }

      return res.status(404).json({ error: "Data fundamental belum ditemukan" });
    }

    // 5. Jalur Data Derivatif & Arus Bandar Kripto (Binance Futures Public)
    if (type === "derivatives" && symbol) {
      const cleanSym = symbol.toUpperCase();
      const cacheKey = `deriv_${cleanSym}`;
      const cached = getCached(cacheKey);
      if (cached) return res.status(200).json(cached);

      const [premRes, oiRes, lsRes] = await Promise.all([
        fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${encodeURIComponent(cleanSym)}`),
        fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${encodeURIComponent(cleanSym)}`),
        fetch(`https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${encodeURIComponent(cleanSym)}&period=1h&limit=1`)
      ]);

      const prem = premRes.ok ? await premRes.json() : {};
      const oi = oiRes.ok ? await oiRes.json() : {};
      const lsArr = lsRes.ok ? await lsRes.json() : [];
      const ls = Array.isArray(lsArr) && lsArr[0] ? lsArr[0] : {};

      const result = {
        fundingRate: prem.lastFundingRate ? parseFloat(prem.lastFundingRate) * 100 : 0.01,
        markPrice: prem.markPrice ? parseFloat(prem.markPrice) : 0,
        openInterest: oi.openInterest ? parseFloat(oi.openInterest) : 0,
        longPct: ls.longAccount ? parseFloat(ls.longAccount) * 100 : 51.2,
        shortPct: ls.shortAccount ? parseFloat(ls.shortAccount) * 100 : 48.8
      };

      setCached(cacheKey, result);
      return res.status(200).json(result);
    }

    return res.status(400).json({ error: "Parameter type tidak valid" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
