// api/stock.js — Multi-Source Market Feed (Yahoo + Binance Gold + Stooq + Frankfurter Forex)

const SYMBOL_ALIASES = {
  EMAS: "GC=F",
  GOLD: "GC=F",
  XAUUSD: "GC=F",
  "XAU/USD": "GC=F",
  PERAK: "SI=F",
  SILVER: "SI=F",
  XAGUSD: "SI=F",
  "XAG/USD": "SI=F",
  MINYAK: "CL=F",
  OIL: "CL=F",
  WTI: "CL=F",
  EURUSD: "EURUSD=X",
  "EUR/USD": "EURUSD=X",
  GBPUSD: "GBPUSD=X",
  "GBP/USD": "GBPUSD=X",
  USDJPY: "USDJPY=X",
  "USD/JPY": "USDJPY=X",
  USDIDR: "USDIDR=X",
  "USD/IDR": "USDIDR=X",
  RUPIAH: "USDIDR=X",
  AUDUSD: "AUDUSD=X",
  "AUD/USD": "AUDUSD=X",
  IHSG: "^JKSE",
  JKSE: "^JKSE",
  NASDAQ: "^IXIC",
  IXIC: "^IXIC",
  SP500: "^GSPC",
  "S&P500": "^GSPC",
  GSPC: "^GSPC",
  DOWJONES: "^DJI",
  DJI: "^DJI",
};

const STOOQ_MAP = {
  "GC=F": "gc.f",
  "SI=F": "si.f",
  "CL=F": "cl.f",
  "EURUSD=X": "eurusd",
  "GBPUSD=X": "gbpusd",
  "USDJPY=X": "usdjpy",
  "USDIDR=X": "usdidr",
  "AUDUSD=X": "audusd",
  "^IXIC": "^ndq",
  "^GSPC": "^spx",
  "^DJI": "^dji",
  SPY: "spy.us",
  QQQ: "qqq.us",
};

const GLOBAL_NON_IDX = new Set([
  "SPY", "QQQ", "DIA", "IWM", "GLD", "SLV", "USO", "VOO", "VTI",
  "AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN", "META", "NFLX",
]);

function normalizeSymbol(raw) {
  let sym = decodeURIComponent(String(raw || "BBCA.JK")).trim().toUpperCase();

  if (sym.endsWith(".JK")) {
    const base = sym.slice(0, -3);
    if (
      base.includes("=") ||
      base.startsWith("^") ||
      SYMBOL_ALIASES[base] ||
      GLOBAL_NON_IDX.has(base)
    ) {
      sym = base;
    }
  }

  if (SYMBOL_ALIASES[sym]) return SYMBOL_ALIASES[sym];
  if (/^[A-Z]{4}$/.test(sym) && !GLOBAL_NON_IDX.has(sym)) return `${sym}.JK`;
  return sym;
}

function mapIntervalAndRange(tfRaw) {
  const tf = String(tfRaw || "4h").toLowerCase();
  if (tf === "15m" || tf === "5m" || tf === "30m") {
    return { yahooInterval: "15m", yahooRange: "5d", groupBy4: false, binanceTf: "15m" };
  }
  if (tf === "1h" || tf === "60m") {
    return { yahooInterval: "1h", yahooRange: "1mo", groupBy4: false, binanceTf: "1h" };
  }
  if (tf === "4h" || tf === "2h") {
    return { yahooInterval: "1h", yahooRange: "3mo", groupBy4: true, binanceTf: "4h" };
  }
  return { yahooInterval: "1d", yahooRange: "1y", groupBy4: false, binanceTf: "1d" };
}

function aggregateFourHourCandles(candles) {
  if (candles.length < 8) return candles;
  const grouped = [];
  for (let i = 0; i < candles.length; i += 4) {
    const chunk = candles.slice(i, i + 4);
    if (!chunk.length) continue;
    grouped.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((sum, c) => sum + (c.volume || 0), 0),
    });
  }
  return grouped;
}

// Sumber 1: Yahoo Finance
async function fetchFromYahoo(symbol, yahooInterval, yahooRange, groupBy4) {
  const hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json,text/plain,*/*",
    "Accept-Language": "en-US,en;q=0.9",
  };

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?interval=${yahooInterval}&range=${yahooRange}&includePrePost=false`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(5500) });
      if (!res.ok) continue;
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (!result?.timestamp?.length) continue;

      const meta = result.meta || {};
      const timestamps = result.timestamp;
      const quote = result.indicators?.quote?.[0] || {};
      const seen = new Set();
      let candles = [];

      for (let i = 0; i < timestamps.length; i++) {
        const t = Number(timestamps[i]);
        const o = Number(quote.open?.[i]);
        const h = Number(quote.high?.[i]);
        const l = Number(quote.low?.[i]);
        const c = Number(quote.close?.[i]);
        const v = Number(quote.volume?.[i] || 0);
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
      if (groupBy4 && candles.length >= 12) {
        candles = aggregateFourHourCandles(candles);
      }
      if (candles.length >= 3) {
        const last = candles[candles.length - 1];
        const prev = candles[candles.length - 2] || last;
        const price = Number(meta.regularMarketPrice) || last.close;
        const prevClose = Number(meta.chartPreviousClose || meta.previousClose) || prev.close;
        return {
          source: "Yahoo Finance",
          currency: meta.currency || (symbol.endsWith(".JK") || symbol === "^JKSE" ? "IDR" : "USD"),
          price,
          previousClose: prevClose,
          candles,
        };
      }
    } catch {}
  }
  return null;
}

// Sumber 2: Binance PAXGUSDT (1 PAXG = 1 Troy Ounce Emas XAU/USD)
async function fetchGoldFromBinance(binanceTf) {
  const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
  for (const host of hosts) {
    try {
      const res = await fetch(
        `${host}/api/v3/klines?symbol=PAXGUSDT&interval=${binanceTf}&limit=120`,
        { signal: AbortSignal.timeout(5000) }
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
        source: "Binance Bullion Feed",
        currency: "USD",
        price: last.close,
        previousClose: prev.close,
        candles,
      };
    } catch {}
  }
  return null;
}

// Sumber 3: Stooq CSV Feed (Komoditas, Forex, Indeks AS & ETF)
async function fetchFromStooq(symbol) {
  const stooqCode = STOOQ_MAP[symbol];
  if (!stooqCode) return null;
  try {
    const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqCode)}&i=d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const csv = await res.text();
    const lines = csv.trim().split(/\r?\n/).slice(1);
    const candles = [];

    for (const line of lines.slice(-140)) {
      const [dateStr, oStr, hStr, lStr, cStr, vStr] = line.split(",");
      if (!dateStr || !cStr || cStr === "N/D") continue;
      const ts = Math.floor(new Date(`${dateStr}T00:00:00Z`).getTime() / 1000);
      const o = parseFloat(oStr);
      const h = parseFloat(hStr);
      const l = parseFloat(lStr);
      const c = parseFloat(cStr);
      const v = parseFloat(vStr || "0");
      if (!Number.isFinite(ts) || !Number.isFinite(c) || c <= 0) continue;
      candles.push({
        time: ts,
        open: Number.isFinite(o) ? o : c,
        high: Number.isFinite(h) ? h : c,
        low: Number.isFinite(l) ? l : c,
        close: c,
        volume: Number.isFinite(v) ? v : 0,
      });
    }

    candles.sort((a, b) => a.time - b.time);
    if (candles.length >= 5) {
      const last = candles[candles.length - 1];
      const prev = candles[candles.length - 2] || last;
      const currency = symbol.endsWith("JPY=X")
        ? "JPY"
        : symbol.endsWith("IDR=X")
        ? "IDR"
        : "USD";
      return {
        source: "Stooq Market Feed",
        currency,
        price: last.close,
        previousClose: prev.close,
        candles,
      };
    }
  } catch {}
  return null;
}

// Sumber 4: Frankfurter Bank Sentral Eropa (Khusus Forex EUR/USD, GBP/USD, USD/JPY, USD/IDR)
async function fetchForexFromFrankfurter(symbol) {
  if (!symbol.endsWith("=X")) return null;
  const pair = symbol.replace("=X", "");
  if (pair.length !== 6) return null;
  const base = pair.slice(0, 3);
  const quote = pair.slice(3, 6);

  try {
    const end = new Date();
    const start = new Date(Date.now() - 150 * 86400 * 1000);
    const fmt = (d) => d.toISOString().slice(0, 10);
    const url = `https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${base}&to=${quote}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (!res.ok) return null;
    const json = await res.json();
    const rates = json?.rates || {};
    const dates = Object.keys(rates).sort();
    const candles = [];
    let prevRate = null;

    for (const dt of dates) {
      const val = Number(rates[dt]?.[quote]);
      if (!Number.isFinite(val) || val <= 0) continue;
      const open = prevRate || val;
      const high = Math.max(open, val) * 1.0012;
      const low = Math.min(open, val) * 0.9988;
      candles.push({
        time: Math.floor(new Date(`${dt}T00:00:00Z`).getTime() / 1000),
        open,
        high,
        low,
        close: val,
        volume: 1000,
      });
      prevRate = val;
    }

    if (candles.length >= 5) {
      const last = candles[candles.length - 1];
      const prev = candles[candles.length - 2] || last;
      return {
        source: "ECB Forex Feed",
        currency: quote,
        price: last.close,
        previousClose: prev.close,
        candles,
      };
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
    const rawSymbol = req.query.symbol || req.query.ticker || "BBCA.JK";
    const rawTf = req.query.interval || req.query.tf || "4h";
    const symbol = normalizeSymbol(rawSymbol);
    const { yahooInterval, yahooRange, groupBy4, binanceTf } = mapIntervalAndRange(rawTf);

    let feed = await fetchFromYahoo(symbol, yahooInterval, yahooRange, groupBy4);

    if (!feed && yahooInterval !== "1d") {
      feed = await fetchFromYahoo(symbol, "1d", "1y", false);
    }

    if (!feed && symbol === "GC=F") {
      feed = await fetchGoldFromBinance(binanceTf);
    }

    if (!feed) {
      feed = await fetchFromStooq(symbol);
    }

    if (!feed && symbol.endsWith("=X")) {
      feed = await fetchForexFromFrankfurter(symbol);
    }

    if (!feed || !feed.candles?.length) {
      return res.status(200).json({
        ok: false,
        symbol,
        error: `Data pasar ${symbol} belum tersedia`,
        candles: [],
        data: [],
      });
    }

    const changePercent =
      feed.previousClose > 0
        ? +(((feed.price - feed.previousClose) / feed.previousClose) * 100).toFixed(2)
        : 0;

    return res.status(200).json({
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
    });
  } catch (err) {
    return res.status(200).json({
      ok: false,
      error: err.message,
      candles: [],
      data: [],
    });
  }
};