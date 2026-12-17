// =========================================================================
// API/MARKET.JS — Berita Pasar (ID) & Sentimen Fear & Greed (Hemat Kuota)
// Endpoint:
//   GET /api/market?type=news&category=general|forex|crypto
//   GET /api/market?type=sentiment
// =========================================================================

const CACHE_STORE = globalThis.__radarMarketCache || (globalThis.__radarMarketCache = new Map());
const FETCH_TIMEOUT_MS = 6500;
const NEWS_TTL_SEC = 300;      // Berita di-cache 5 menit
const SENTIMENT_TTL_SEC = 600; // Sentimen di-cache 10 menit

// Menggunakan RSS Google News Bahasa Indonesia agar selaras dengan pendeteksi dampak positif/waspada di app.js
const NEWS_FEEDS = {
  general:
    "https://news.google.com/rss/search?q=IHSG+OR+saham+BBCA+OR+BBRI+OR+BMRI+OR+bursa+efek&hl=id&gl=ID&ceid=ID:id",
  forex:
    "https://news.google.com/rss/search?q=harga+emas+XAUUSD+OR+kurs+rupiah+dolar+OR+suku+bunga+The+Fed&hl=id&gl=ID&ceid=ID:id",
  crypto:
    "https://news.google.com/rss/search?q=Bitcoin+OR+Ethereum+OR+kripto+pasar&hl=id&gl=ID&ceid=ID:id",
};

function setCacheEntry(key, data, ttlSec) {
  if (CACHE_STORE.size >= 40) {
    const oldestKey = CACHE_STORE.keys().next().value;
    if (oldestKey) CACHE_STORE.delete(oldestKey);
  }
  CACHE_STORE.set(key, {
    expiresAt: Date.now() + ttlSec * 1000,
    data,
  });
}

async function fetchTextWithTimeout(url, acceptHeader = "*/*") {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: acceptHeader,
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(amp|lt|gt|quot|apos|#39|#x27);/g, (m, ent) => {
      const map = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", "#x27": "'" };
      return map[ent] || m;
    })
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 1114112 ? String.fromCodePoint(n) : "";
    })
    .trim();
}

function stripHtmlTags(str) {
  return String(str || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

function parseGoogleNewsRss(xml, maxItems = 8) {
  const items = [];
  const blocks = String(xml || "").match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const block of blocks) {
    const rawTitle = (block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
    const rawLink = (block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || "";
    const rawSource = (block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || "";
    const rawDate = (block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || "";

    let headline = stripHtmlTags(decodeXmlEntities(rawTitle));
    const sourceText = stripHtmlTags(decodeXmlEntities(rawSource));
    const url = decodeXmlEntities(rawLink);

    if (sourceText && headline.endsWith(` - ${sourceText}`)) {
      headline = headline.slice(0, -(sourceText.length + 3)).trim();
    }

    if (!headline || !/^https?:\/\//i.test(url)) continue;

    items.push({
      headline,
      source: sourceText || "Berita Pasar",
      url,
      publishedAt: rawDate ? decodeXmlEntities(rawDate) : "",
    });

    if (items.length >= maxItems) break;
  }

  return items;
}

function mapSentimentLabel(score) {
  if (score <= 25) return "Sangat Takut (Banyak Panik Jual)";
  if (score <= 44) return "Cenderung Takut";
  if (score <= 55) return "Netral & Seimbang";
  if (score <= 74) return "Cenderung Optimis / Rakus";
  return "Sangat Rakus (Waspada FOMO)";
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const type = String(req.query?.type || "").trim().toLowerCase();

  // ---- 1. BERITA PASAR (?type=news&category=general|forex|crypto) ----
  if (type === "news") {
    const rawCat = String(req.query?.category || "general").trim().toLowerCase();
    const category = NEWS_FEEDS[rawCat] ? rawCat : "general";
    const cacheKey = `news_${category}`;

    const cached = CACHE_STORE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Cache-Control", `public, s-maxage=${NEWS_TTL_SEC}, stale-while-revalidate=${NEWS_TTL_SEC * 2}`);
      res.setHeader("X-Radar-Cache", "HIT");
      return res.status(200).json(cached.data);
    }

    const xml = await fetchTextWithTimeout(NEWS_FEEDS[category], "application/rss+xml, application/xml, text/xml");
    const items = xml ? parseGoogleNewsRss(xml, 8) : [];

    if (items.length > 0) {
      setCacheEntry(cacheKey, items, NEWS_TTL_SEC);
      res.setHeader("Cache-Control", `public, s-maxage=${NEWS_TTL_SEC}, stale-while-revalidate=${NEWS_TTL_SEC * 2}`);
      res.setHeader("X-Radar-Cache", "MISS");
      return res.status(200).json(items);
    }

    res.setHeader("Cache-Control", "public, s-maxage=30");
    return res.status(200).json([]);
  }

  // ---- 2. SENTIMEN PASAR (?type=sentiment) ----
  if (type === "sentiment") {
    const cacheKey = "sentiment_fng";
    const cached = CACHE_STORE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Cache-Control", `public, s-maxage=${SENTIMENT_TTL_SEC}, stale-while-revalidate=${SENTIMENT_TTL_SEC * 2}`);
      res.setHeader("X-Radar-Cache", "HIT");
      return res.status(200).json(cached.data);
    }

    const rawText = await fetchTextWithTimeout("https://api.alternative.me/fng/?limit=1", "application/json");
    let result = null;
    if (rawText) {
      try {
        const json = JSON.parse(rawText);
        const entry = json?.data?.[0];
        const rawScore = Number(entry?.value);
        if (Number.isFinite(rawScore) && rawScore >= 0 && rawScore <= 100) {
          const score = Math.round(rawScore);
          result = {
            score,
            label: mapSentimentLabel(score),
            updatedAt: entry?.timestamp ? Number(entry.timestamp) * 1000 : Date.now(),
          };
        }
      } catch {}
    }

    if (result) {
      setCacheEntry(cacheKey, result, SENTIMENT_TTL_SEC);
      res.setHeader("Cache-Control", `public, s-maxage=${SENTIMENT_TTL_SEC}, stale-while-revalidate=${SENTIMENT_TTL_SEC * 2}`);
      res.setHeader("X-Radar-Cache", "MISS");
      return res.status(200).json(result);
    }

    res.setHeader("Cache-Control", "public, s-maxage=60");
    return res.status(200).json({
      score: 50,
      label: "Netral (Data Sentimen Cadangan)",
      fallback: true,
    });
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(400).json({
    ok: false,
    error: "Parameter tidak valid. Gunakan ?type=news atau ?type=sentiment",
  });
};