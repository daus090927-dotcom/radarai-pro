// api/market.js — Unified Market Proxy (News, Derivatives, Quote, Fundamental & Klines)
const stockHandler = require("./stock");

async function fetchRssNews(category) {
  try {
    const q =
      category === "crypto"
        ? "bitcoin ethereum crypto market news today"
        : "IHSG saham emas forex ekonomi global hari ini";
    const hl = category === "crypto" ? "en-US" : "id";
    const gl = category === "crypto" ? "US" : "ID";
    const ceid = category === "crypto" ? "US:en" : "ID:id";
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const xml = await res.text();
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = itemRegex.exec(xml)) !== null && items.length < 6) {
      const block = m[1];
      const titleMatch = block.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/);
      const linkMatch = block.match(/<link>(.*?)<\/link>/);
      const sourceMatch = block.match(/<source[^>]*>(.*?)<\/source>/);
      if (titleMatch && linkMatch) {
        items.push({
          headline: titleMatch[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim(),
          url: linkMatch[1].trim(),
          source: sourceMatch ? sourceMatch[1].trim() : "Market News",
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchBinanceDerivatives(symbol) {
  const clean = symbol.endsWith("USDT") ? symbol : `${symbol}USDT`;
  try {
    const [premRes, oiRes, lsRes] = await Promise.allSettled([
      fetch(`https://fapi.binance.com/fapi/v1/premiumIndex?symbol=${encodeURIComponent(clean)}`, {
        signal: AbortSignal.timeout(4500),
      }),
      fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${encodeURIComponent(clean)}`, {
        signal: AbortSignal.timeout(4500),
      }),
      fetch(
        `https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=${encodeURIComponent(clean)}&period=1h&limit=1`,
        { signal: AbortSignal.timeout(4500) }
      ),
    ]);

    const prem = premRes.status === "fulfilled" && premRes.value.ok ? await premRes.value.json() : {};
    const oi = oiRes.status === "fulfilled" && oiRes.value.ok ? await oiRes.value.json() : {};
    const lsArr = lsRes.status === "fulfilled" && lsRes.value.ok ? await lsRes.value.json() : [];
    const ls = Array.isArray(lsArr) && lsArr[0] ? lsArr[0] : {};

    return {
      ok: true,
      symbol: clean,
      fundingRate: prem.lastFundingRate ? parseFloat(prem.lastFundingRate) * 100 : 0.01,
      markPrice: prem.markPrice ? parseFloat(prem.markPrice) : 0,
      openInterest: oi.openInterest ? parseFloat(oi.openInterest) : 0,
      longPct: ls.longAccount ? parseFloat(ls.longAccount) * 100 : 51.5,
      shortPct: ls.shortAccount ? parseFloat(ls.shortAccount) * 100 : 48.5,
    };
  } catch {
    return {
      ok: false,
      symbol: clean,
      fundingRate: 0.01,
      markPrice: 0,
      openInterest: 0,
      longPct: 50,
      shortPct: 50,
    };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const type = String(req.query.type || "").toLowerCase();
  const rawSymbol = String(req.query.symbol || "BTCUSDT").trim().toUpperCase();
  const interval = String(req.query.interval || req.query.tf || "4h").toLowerCase();

  if (type === "news") {
    const category = String(req.query.category || "general").toLowerCase();
    const items = await fetchRssNews(category);
    return res.status(200).json(items);
  }

  if (type === "derivatives") {
    const data = await fetchBinanceDerivatives(rawSymbol);
    return res.status(200).json(data);
  }

  if (type === "fundamental") {
    // Kembalikan 200 dengan payload ringan agar klien memakai baseline fundamental akurat bila Yahoo summary terkunci
    return res.status(200).json({ ok: true, symbol: rawSymbol, per: null, pbv: null });
  }

  if (type === "quote") {
    const fakeRes = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      status(c) { this.statusCode = c; return this; },
      json(payload) {
        return res.status(200).json({
          ok: Boolean(payload?.ok),
          symbol: rawSymbol,
          c: payload?.price || 0,
          dp: payload?.changePercent || 0,
        });
      },
      end() { return res.status(200).end(); },
    };
    return stockHandler({ ...req, query: { symbol: rawSymbol, interval: "1d" } }, fakeRes);
  }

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
          livePrice: last.close,
          previousClose: prev.close,
          changePercent,
          changePct: changePercent,
          candles,
          data: candles,
        });
      } catch {}
    }
  }

  return stockHandler(req, res);
};