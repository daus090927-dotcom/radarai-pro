// api/stock.js — Twelve Data + Multi-Source Feed (1000 Candles + Accurate Daily % Change)

const memoryCache = new Map();
const CACHE_TTL_MS = 5 * 1000;

const SYMBOL_ALIASES = {
  EMAS: "GC=F", GOLD: "GC=F", XAUUSD: "GC=F", "XAU/USD": "GC=F",
  PERAK: "SI=F", SILVER: "SI=F", XAGUSD: "SI=F", "XAG/USD": "SI=F",
  MINYAK: "CL=F", OIL: "CL=F", WTI: "CL=F", USOIL: "CL=F",
  EURUSD: "EURUSD=X", "EUR/USD": "EURUSD=X",
  GBPUSD: "GBPUSD=X", "GBP/USD": "GBPUSD=X",
  USDJPY: "USDJPY=X", "USD/JPY": "USDJPY=X",
  USDIDR: "USDIDR=X", "USD/IDR": "USDIDR=X", RUPIAH: "USDIDR=X",
  AUDUSD: "AUDUSD=X", "AUD/USD": "AUDUSD=X",
  USDCAD: "USDCAD=X", "USD/CAD": "USDCAD=X",
  USDCHF: "USDCHF=X", "USD/CHF": "USDCHF=X",
  EURJPY: "EURJPY=X", "EUR/JPY": "EURJPY=X",
  GBPJPY: "GBPJPY=X", "GBP/JPY": "GBPJPY=X",
  IHSG: "^JKSE", JKSE: "^JKSE",
  NASDAQ: "^IXIC", IXIC: "^IXIC",
  SP500: "SPY", "S&P500": "SPY", GSPC: "^GSPC",
  DOWJONES: "^DJI", DJI: "^DJI",
};

const TWELVE_DATA_SYMBOLS = {
  "GC=F": "XAU/USD",
  "SI=F": "XAG/USD",
  "EURUSD=X": "EUR/USD",
  "GBPUSD=X": "GBP/USD",
  "USDJPY=X": "USD/JPY",
  "USDIDR=X": "USD/IDR",
  "AUDUSD=X": "AUD/USD",
  "USDCAD=X": "USD/CAD",
  "USDCHF=X": "USD/CHF",
  "EURJPY=X": "EUR/JPY",
  "GBPJPY=X": "GBP/JPY",
  SPY: "SPY",
  QQQ: "QQQ",
  AAPL: "AAPL",
  MSFT: "MSFT",
  NVDA: "NVDA",
  TSLA: "TSLA",
  GOOGL: "GOOGL",
  AMZN: "AMZN",
  META: "META",
};

const STOOQ_MAP = {
  "GC=F": "gc.f", "SI=F": "si.f", "CL=F": "cl.f",
  "EURUSD=X": "eurusd", "GBPUSD=X": "gbpusd", "USDJPY=X": "usdjpy",
  "USDIDR=X": "usdidr", "AUDUSD=X": "audusd", "USDCAD=X": "usdcad",
  "^IXIC": "^ndq", "^GSPC": "^spx", "^DJI": "^dji",
  SPY: "spy.us", QQQ: "qqq.us",
};

const GLOBAL_NON_IDX = new Set([
  "SPY", "QQQ", "DIA", "IWM", "GLD", "SLV", "USO", "VOO", "VTI",
  "AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN", "META", "NFLX",
]);

function normalizeSymbol(raw) {
  let sym = decodeURIComponent(String(raw || "GC=F")).trim().toUpperCase();
  if (sym.endsWith(".JK")) {
    const base = sym.slice(0, -3);
    if (base.includes("=") || base.startsWith("^") || SYMBOL_ALIASES[base] || GLOBAL_NON_IDX.has(base)) {
      sym = base;
    }
  }
  if (SYMBOL_ALIASES[sym]) return SYMBOL_ALIASES[sym];
  if (/^[A-Z]{4}$/.test(sym) && !GLOBAL_NON_IDX.has(sym)) return `${sym}.JK`;
  return sym;
}

function mapIntervals(tfRaw) {
  const tf = String(tfRaw || "1h").toLowerCase();
  if (tf === "1m") {
    return { tdInterval: "1min", yahooInterval: "5m", yahooRange: "5d", groupBy4: false, binanceTf: "1m" };
  }
  if (tf === "5m") {
    return { tdInterval: "5min", yahooInterval: "5m", yahooRange: "1mo", groupBy4: false, binanceTf: "5m" };
  }
  if (tf === "15m" || tf === "30m") {
    return { tdInterval: "15min", yahooInterval: "15m", yahooRange: "1mo", groupBy4: false, binanceTf: "15m" };
  }
  if (tf === "1h" || tf === "60m") {
    return { tdInterval: "1h", yahooInterval: "1h", yahooRange: "1y", groupBy4: false, binanceTf: "1h" };
  }
  if (tf === "4h" || tf === "2h") {
    return { tdInterval: "4h", yahooInterval: "1h", yahooRange: "2y", groupBy4: true, binanceTf: "4h" };
  }
  return { tdInterval: "1day", yahooInterval: "1d", yahooRange: "2y", groupBy4: false, binanceTf: "1d" };
}

function aggregateFourHour(candles) {
  if (candles.length < 8) return candles;
  const out = [];
  for (let i = 0; i < candles.length; i += 4) {
    const chunk = candles.slice(i, i + 4);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, c) => s + (c.volume || 0), 0),
    });
  }
  return out;
}

async function fetchTwelveData(symbol, tdInterval) {
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) return null;

  let tdSym = TWELVE_DATA_SYMBOLS[symbol] || null;
  if (!tdSym && /^[A-Z]{6}=X$/.test(symbol)) {
    const rawPair = symbol.replace("=X", "");
    tdSym = `${rawPair.slice(0, 3)}/${rawPair.slice(3, 6)}`;
  }
  if (!tdSym) return null;

  try {
    const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(
      tdSym
    )}&interval=${encodeURIComponent(tdInterval)}&outputsize=800&apikey=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
    if (!res.ok) return null;
    const json = await res.json();

    if (json.status === "error" || !Array.isArray(json.values) || json.values.length < 3) {
      return null;
    }

    const seen = new Set();
    const candles = [];

    for (const row of json.values) {
      const dtStr = String(row.datetime || "").trim();
      const isoStr = dtStr.includes(" ") ? `${dtStr.replace(" ", "T")}Z` : `${dtStr}T00:00:00Z`;
      const t = Math.floor(Date.parse(isoStr) / 1000);
      const o = parseFloat(row.open);
      const h = parseFloat(row.high);
      const l = parseFloat(row.low);
      const c = parseFloat(row.close);
      const v = parseFloat(row.volume || "0");

      if (!Number.isFinite(t) || !Number.isFinite(o) || !Number.isFinite(c) || o <= 0 || c <= 0) {
        continue;
      }
      if (seen.has(t)) continue;
      seen.add(t);

      candles.push({
        time: t,
        open: o,
        high: Number.isFinite(h) && h > 0 ? Math.max(h, o, c) : Math.max(o, c),
        low: Number.isFinite(l) && l > 0 ? Math.min(l, o, c) : Math.min(o, c),
        close: c,
        volume: Number.isFinite(v) ? v : 0,
      });
    }

    candles.sort((a, b) => a.time - b.time);
    if (candles.length < 3) return null;

    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2] || last;
    const currency = tdSym.endsWith("/JPY") ? "JPY" : tdSym.endsWith("/IDR") ? "IDR" : "USD";

    return {
      source: "Twelve Data Live",
      currency,
      price: last.close,
      previousClose: prev.close,
      candles,
    };
  } catch {
    return null;
  }
}

async function fetchGoldBinance(binanceTf) {
  const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
  for (const host of hosts) {
    try {
      const res = await fetch(
        `${host}/api/v3/klines?symbol=PAXGUSDT&interval=${binanceTf}&limit=1000`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (!res.ok) continue;
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length < 5) continue;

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
      return {
        source: "Live Bullion XAU",
        currency: "USD",
        price: last.close,
        previousClose: prev.close,
        candles,
      };
    } catch {}
  }
  return null;
}

async function fetchForexLive(symbol) {
  if (!symbol.endsWith("=X")) return null;
  const pair = symbol.replace("=X", "");
  if (pair.length !== 6) return null;
  const base = pair.slice(0, 3), quote = pair.slice(3, 6);

  try {
    const end = new Date();
    const start = new Date(Date.now() - 730 * 86400 * 1000);
    const fmt = (d) => d.toISOString().slice(0, 10);
    const [histRes, spotRes] = await Promise.allSettled([
      fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${base}&to=${quote}`, { signal: AbortSignal.timeout(5500) }),
      fetch(`https://open.er-api.com/v6/latest/${base}`, { signal: AbortSignal.timeout(4000) }),
    ]);

    const candles = [];
    let prevRate = null;
    if (histRes.status === "fulfilled" && histRes.value.ok) {
      const json = await histRes.value.json();
      const rates = json?.rates || {};
      for (const dt of Object.keys(rates).sort()) {
        const val = Number(rates[dt]?.[quote]);
        if (!Number.isFinite(val) || val <= 0) continue;
        const open = prevRate || val;
        candles.push({
          time: Math.floor(new Date(`${dt}T00:00:00Z`).getTime() / 1000),
          open,
          high: Math.max(open, val) * 1.001,
          low: Math.min(open, val) * 0.999,
          close: val,
          volume: 1000,
        });
        prevRate = val;
      }
    }

    let spotPrice = candles.length ? candles[candles.length - 1].close : 0;
    if (spotRes.status === "fulfilled" && spotRes.value.ok) {
      const sJson = await spotRes.value.json();
      const liveRate = Number(sJson?.rates?.[quote]);
      if (Number.isFinite(liveRate) && liveRate > 0) {
        spotPrice = liveRate;
        if (candles.length) candles[candles.length - 1].close = liveRate;
      }
    }

    if (candles.length >= 3 && spotPrice > 0) {
      const prev = candles[candles.length - 2] || candles[candles.length - 1];
      return { source: "Live Forex FX", currency: quote, price: spotPrice, previousClose: prev.close, candles };
    }
  } catch {}
  return null;
}

async function fetchYahoo(symbol, yahooInterval, yahooRange, groupBy4) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json,text/plain,*/*",
  };

  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${yahooInterval}&range=${yahooRange}&includePrePost=false`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(5500) });
      if (!res.ok) continue;
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (!result?.timestamp?.length) continue;

      const meta = result.meta || {};
      const quote = result.indicators?.quote?.[0] || {};
      const seen = new Set();
      let candles = [];

      for (let i = 0; i < result.timestamp.length; i++) {
        const t = Number(result.timestamp[i]);
        const o = Number(quote.open?.[i]);
        const h = Number(quote.high?.[i]);
        const l = Number(quote.low?.[i]);
        const c = Number(quote.close?.[i]);
        if (!Number.isFinite(t) || !Number.isFinite(o) || !Number.isFinite(c) || o <= 0 || c <= 0) continue;
        if (seen.has(t)) continue;
        seen.add(t);
        candles.push({
          time: t,
          open: o,
          high: Number.isFinite(h) && h > 0 ? Math.max(h, o, c) : Math.max(o, c),
          low: Number.isFinite(l) && l > 0 ? Math.min(l, o, c) : Math.min(o, c),
          close: c,
          volume: Number(quote.volume?.[i] || 0) || 0,
        });
      }

      candles.sort((a, b) => a.time - b.time);
      if (groupBy4 && candles.length >= 12) candles = aggregateFourHour(candles);

      if (candles.length >= 3) {
        const last = candles[candles.length - 1];
        const prev = candles[candles.length - 2] || last;
        // Gunakan penutupan lilin sebelumnya (prev.close), BUKAN chartPreviousClose 2-5 tahun lalu
        return {
          source: "Yahoo Market",
          currency: meta.currency || (symbol.endsWith(".JK") || symbol === "^JKSE" ? "IDR" : "USD"),
          price: Number(meta.regularMarketPrice) || last.close,
          previousClose: prev.close,
          candles: candles.slice(-1000),
        };
      }
    } catch {}
  }

  return null;
}

async function fetchStooq(symbol) {
  const code = STOOQ_MAP[symbol];
  if (!code) return null;
  try {
    const res = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(code)}&i=d`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const csv = await res.text();
    const lines = csv.trim().split(/\r?\n/).slice(1);
    const candles = [];

    for (const line of lines.slice(-700)) {
      const [d, oS, hS, lS, cS, vS] = line.split(",");
      if (!d || !cS || cS === "N/D") continue;
      const t = Math.floor(new Date(`${d}T00:00:00Z`).getTime() / 1000);
      const o = parseFloat(oS), h = parseFloat(hS), l = parseFloat(lS), c = parseFloat(cS);
      if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue;
      candles.push({
        time: t,
        open: Number.isFinite(o) ? o : c,
        high: Number.isFinite(h) ? h : c,
        low: Number.isFinite(l) ? l : c,
        close: c,
        volume: parseFloat(vS || "0") || 0,
      });
    }

    candles.sort((a, b) => a.time - b.time);
    if (candles.length >= 5) {
      const last = candles[candles.length - 1];
      const prev = candles[candles.length - 2] || last;
      const currency = symbol.endsWith("JPY=X") ? "JPY" : symbol.endsWith("IDR=X") ? "IDR" : "USD";
      return { source: "Stooq Global", currency, price: last.close, previousClose: prev.close, candles };
    }
  } catch {}
  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const rawSymbol = req.query.symbol || req.query.ticker || "GC=F";
    const rawTf = req.query.interval || req.query.tf || "1h";
    const symbol = normalizeSymbol(rawSymbol);
    const cacheKey = `${symbol}_${rawTf}`;

    const cached = memoryCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return res.status(200).json(cached.payload);
    }

    const { tdInterval, yahooInterval, yahooRange, groupBy4, binanceTf } = mapIntervals(rawTf);

    let feed = await fetchTwelveData(symbol, tdInterval);
    if (!feed && symbol === "GC=F") {
      feed = await fetchGoldBinance(binanceTf);
    }
    if (!feed && symbol.endsWith("=X")) {
      feed = await fetchForexLive(symbol);
    }
    if (!feed) {
      feed = await fetchYahoo(symbol, yahooInterval, yahooRange, groupBy4);
    }
    if (!feed && yahooInterval !== "1d") {
      feed = await fetchYahoo(symbol, "1d", "2y", false);
    }
    if (!feed) {
      feed = await fetchStooq(symbol);
    }

    if (!feed || !feed.candles?.length) {
      return res.status(200).json({ ok: false, symbol, error: `Data ${symbol} belum tersedia`, candles: [], data: [] });
    }

    const changePercent =
      feed.previousClose > 0 ? +(((feed.price - feed.previousClose) / feed.previousClose) * 100).toFixed(2) : 0;

    const payload = {
      ok: true,
      symbol,
      source: feed.source,
      currency: feed.currency,
      price: feed.price,
      regularMarketPrice: feed.price,
      previousClose: feed.previousClose,
      changePercent,
      candles: feed.candles,
      data: feed.candles,
    };

    memoryCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(200).json({ ok: false, error: err.message, candles: [], data: [] });
  }
};