// api/stock.js — Multi-Source Live Feed (Binance Bullion + Yahoo Spark/Chart + Stooq + ExchangeRate)

const SYMBOL_ALIASES = {
  EMAS: "GC=F", GOLD: "GC=F", XAUUSD: "GC=F", "XAU/USD": "GC=F",
  PERAK: "SI=F", SILVER: "SI=F", XAGUSD: "SI=F", "XAG/USD": "SI=F",
  MINYAK: "CL=F", OIL: "CL=F", WTI: "CL=F",
  EURUSD: "EURUSD=X", "EUR/USD": "EURUSD=X",
  GBPUSD: "GBPUSD=X", "GBP/USD": "GBPUSD=X",
  USDJPY: "USDJPY=X", "USD/JPY": "USDJPY=X",
  USDIDR: "USDIDR=X", "USD/IDR": "USDIDR=X", RUPIAH: "USDIDR=X",
  AUDUSD: "AUDUSD=X", "AUD/USD": "AUDUSD=X",
  IHSG: "^JKSE", JKSE: "^JKSE",
  NASDAQ: "^IXIC", IXIC: "^IXIC",
  SP500: "^GSPC", "S&P500": "^GSPC", GSPC: "^GSPC",
  DOWJONES: "^DJI", DJI: "^DJI",
};

const STOOQ_MAP = {
  "GC=F": "gc.f", "SI=F": "si.f", "CL=F": "cl.f",
  "EURUSD=X": "eurusd", "GBPUSD=X": "gbpusd", "USDJPY=X": "usdjpy",
  "USDIDR=X": "usdidr", "AUDUSD=X": "audusd",
  "^IXIC": "^ndq", "^GSPC": "^spx", "^DJI": "^dji",
  SPY: "spy.us", QQQ: "qqq.us",
};

const GLOBAL_NON_IDX = new Set([
  "SPY", "QQQ", "DIA", "IWM", "GLD", "SLV", "USO", "VOO", "VTI",
  "AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN", "META", "NFLX",
]);

function normalizeSymbol(raw) {
  let sym = decodeURIComponent(String(raw || "BBCA.JK")).trim().toUpperCase();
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
  const tf = String(tfRaw || "4h").toLowerCase();
  if (tf === "1m") return { yahooInterval: "5m", yahooRange: "1d", groupBy4: false, binanceTf: "1m" };
  if (tf === "5m") return { yahooInterval: "5m", yahooRange: "5d", groupBy4: false, binanceTf: "5m" };
  if (tf === "15m" || tf === "30m") return { yahooInterval: "15m", yahooRange: "5d", groupBy4: false, binanceTf: "15m" };
  if (tf === "1h" || tf === "60m") return { yahooInterval: "1h", yahooRange: "1mo", groupBy4: false, binanceTf: "1h" };
  if (tf === "4h" || tf === "2h") return { yahooInterval: "1h", yahooRange: "3mo", groupBy4: true, binanceTf: "4h" };
  return { yahooInterval: "1d", yahooRange: "1y", groupBy4: false, binanceTf: "1d" };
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

// 1. Binance Bullion PAXGUSDT (Emas Dunia XAU/USD Real-Time 24/7)
async function fetchGoldBinance(binanceTf) {
  const hosts = ["https://data-api.binance.vision", "https://api.binance.com"];
  for (const host of hosts) {
    try {
      const res = await fetch(
        `${host}/api/v3/klines?symbol=PAXGUSDT&interval=${binanceTf}&limit=140`,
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

// 2. Yahoo Spark + Chart (Saham IDX, Indeks & Komoditas)
async function fetchYahoo(symbol, yahooInterval, yahooRange, groupBy4) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json,text/plain,*/*",
  };

  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${yahooInterval}&range=${yahooRange}&includePrePost=false`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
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
        return {
          source: "Yahoo Market",
          currency: meta.currency || (symbol.endsWith(".JK") || symbol === "^JKSE" ? "IDR" : "USD"),
          price: Number(meta.regularMarketPrice) || last.close,
          previousClose: Number(meta.chartPreviousClose || meta.previousClose) || prev.close,
          candles,
        };
      }
    } catch {}
  }

  // Fallback Yahoo Spark (tidak terkena blokir crumb cookie)
  try {
    const sparkUrl = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(symbol)}&range=1mo&interval=1d`;
    const sRes = await fetch(sparkUrl, { headers, signal: AbortSignal.timeout(5000) });
    if (sRes.ok) {
      const sJson = await sRes.json();
      const item = sJson?.spark?.result?.[0]?.response?.[0];
      const ts = item?.timestamp || [];
      const closes = item?.indicators?.quote?.[0]?.close || [];
      const candles = [];
      let prevC = null;
      for (let i = 0; i < ts.length; i++) {
        const c = Number(closes[i]);
        if (!Number.isFinite(c) || c <= 0) continue;
        const o = prevC || c;
        candles.push({
          time: Number(ts[i]),
          open: o,
          high: Math.max(o, c) * 1.004,
          low: Math.min(o, c) * 0.996,
          close: c,
          volume: 1000,
        });
        prevC = c;
      }
      if (candles.length >= 3) {
        const last = candles[candles.length - 1];
        const prev = candles[candles.length - 2] || last;
        return {
          source: "Yahoo Spark",
          currency: symbol.endsWith(".JK") || symbol === "^JKSE" ? "IDR" : "USD",
          price: Number(item?.meta?.regularMarketPrice) || last.close,
          previousClose: prev.close,
          candles,
        };
      }
    }
  } catch {}

  return null;
}

// 3. Stooq Market (Perak, Minyak, Indeks AS & ETF)
async function fetchStooq(symbol) {
  const code = STOOQ_MAP[symbol];
  if (!code) return null;
  try {
    const res = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(code)}&i=d`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const csv = await res.text();
    const lines = csv.trim().split(/\r?\n/).slice(1);
    const candles = [];

    for (const line of lines.slice(-140)) {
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

// 4. Forex Live (Frankfurter ECB + Open ExchangeRate API)
async function fetchForexLive(symbol) {
  if (!symbol.endsWith("=X")) return null;
  const pair = symbol.replace("=X", "");
  if (pair.length !== 6) return null;
  const base = pair.slice(0, 3), quote = pair.slice(3, 6);

  try {
    const end = new Date();
    const start = new Date(Date.now() - 120 * 86400 * 1000);
    const fmt = (d) => d.toISOString().slice(0, 10);
    const [histRes, spotRes] = await Promise.allSettled([
      fetch(`https://api.frankfurter.app/${fmt(start)}..${fmt(end)}?from=${base}&to=${quote}`, { signal: AbortSignal.timeout(5000) }),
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
        if (candles.length) {
          candles[candles.length - 1].close = liveRate;
        }
      }
    }

    if (candles.length >= 3 && spotPrice > 0) {
      const prev = candles[candles.length - 2] || candles[candles.length - 1];
      return { source: "Live Forex FX", currency: quote, price: spotPrice, previousClose: prev.close, candles };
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
    const { yahooInterval, yahooRange, groupBy4, binanceTf } = mapIntervals(rawTf);

    let feed = null;

    // Prioritaskan sumber paling cepat & tidak pernah diblokir sesuai jenis aset
    if (symbol === "GC=F") {
      feed = await fetchGoldBinance(binanceTf);
    } else if (symbol.endsWith("=X")) {
      feed = await fetchForexLive(symbol);
    }

    if (!feed) feed = await fetchYahoo(symbol, yahooInterval, yahooRange, groupBy4);
    if (!feed && yahooInterval !== "1d") feed = await fetchYahoo(symbol, "1d", "1y", false);
    if (!feed) feed = await fetchStooq(symbol);
    if (!feed && symbol.endsWith("=X")) feed = await fetchForexLive(symbol);

    if (!feed || !feed.candles?.length) {
      return res.status(200).json({ ok: false, symbol, error: `Data ${symbol} belum tersedia`, candles: [], data: [] });
    }

    const changePercent =
      feed.previousClose > 0 ? +(((feed.price - feed.previousClose) / feed.previousClose) * 100).toFixed(2) : 0;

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
      chart: {
        result: [
          {
            meta: { symbol, currency: feed.currency, regularMarketPrice: feed.price, chartPreviousClose: feed.previousClose },
            timestamp: feed.candles.map((c) => c.time),
            indicators: {
              quote: [
                {
                  open: feed.candles.map((c) => c.open),
                  high: feed.candles.map((c) => c.high),
                  low: feed.candles.map((c) => c.low),
                  close: feed.candles.map((c) => c.close),
                  volume: feed.candles.map((c) => c.volume),
                },
              ],
            },
          },
        ],
      },
    });
  } catch (err) {
    return res.status(200).json({ ok: false, error: err.message, candles: [], data: [] });
  }
};