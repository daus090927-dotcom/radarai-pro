// api/market.js — Unified Market Intel (Beginner-Friendly News by Category, Sentiment & Klines)
const stockHandler = require("./stock");

async function fetchRssNews(category) {
  try {
    const q =
      category === "crypto"
        ? "harga bitcoin ethereum kripto hari ini"
        : category === "forex"
        ? "harga emas XAUUSD dolar rupiah hari ini"
        : "saham perusahaan IHSG BBCA BBRI BEI hari ini";

    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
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
      const pubMatch = block.match(/<pubDate>(.*?)<\/pubDate>/);

      if (titleMatch && linkMatch) {
        const cleanTitle = titleMatch[1]
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\s+-\s+[^-]+$/, "")
          .trim();

        items.push({
          headline: cleanTitle,
          url: linkMatch[1].trim(),
          source: sourceMatch ? sourceMatch[1].trim() : "Berita Pasar",
          pubDate: pubMatch ? pubMatch[1].trim() : "",
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchMarketSentiment() {
  try {
    const res = await fetch("https://api.alternative.me/fng/?limit=1", {
      signal: AbortSignal.timeout(4000),
    });
    const json = await res.json();
    const d = json?.data?.[0];
    if (d) {
      const score = Number(d.value) || 50;
      const labelIndo =
        score >= 75
          ? "Sangat Rakus (Banyak yang FOMO — hati-hati harga sudah tinggi)"
          : score >= 55
          ? "Optimis (Pembeli mulai ramai masuk)"
          : score <= 25
          ? "Sangat Takut (Banyak yang panik jual — sering muncul harga murah)"
          : score <= 45
          ? "Cemas (Pelaku pasar masih ragu-ragu)"
          : "Netral & Seimbang";
      return { ok: true, score, label: labelIndo, rawClass: d.value_classification };
    }
  } catch {}
  return { ok: true, score: 54, label: "Netral & Seimbang", rawClass: "Neutral" };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const type = String(req.query.type || "").toLowerCase();
  const rawSymbol = String(req.query.symbol || "BTCUSDT").trim().toUpperCase();
  const interval = String(req.query.interval || req.query.tf || "1h").toLowerCase();

  if (type === "news") {
    const category = String(req.query.category || "general").toLowerCase();
    const items = await fetchRssNews(category);
    return res.status(200).json(items);
  }

  if (type === "sentiment") {
    const data = await fetchMarketSentiment();
    return res.status(200).json(data);
  }

  if (rawSymbol.endsWith("USDT")) {
    const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
    for (const host of hosts) {
      try {
        const kRes = await fetch(
          `${host}/api/v3/klines?symbol=${encodeURIComponent(rawSymbol)}&interval=${interval}&limit=200`,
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

  return stockHandler(req, res);
};