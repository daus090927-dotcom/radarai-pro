// api/stock.js — Universal Market Feed (Saham IDX/US, Komoditas Emas/Minyak, Forex, Indeks & ETF)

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

const GLOBAL_NON_IDX = new Set([
  "SPY", "QQQ", "DIA", "IWM", "GLD", "SLV", "USO", "VOO", "VTI",
  "AAPL", "MSFT", "NVDA", "TSLA", "GOOGL", "AMZN", "META", "NFLX",
]);

function normalizeSymbol(raw) {
  let sym = decodeURIComponent(String(raw || "BBCA.JK")).trim().toUpperCase();

  // Jika frontend sempat menempelkan .JK pada simbol global/forex/komoditas/indeks, bersihkan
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

  if (SYMBOL_ALIASES[sym]) {
    return SYMBOL_ALIASES[sym];
  }

  // Jika 4 huruf murni tanpa akhiran dan bukan saham/ETF global, anggap saham IDX (.JK)
  if (/^[A-Z]{4}$/.test(sym) && !GLOBAL_NON_IDX.has(sym)) {
    return `${sym}.JK`;
  }

  return sym;
}

function mapIntervalAndRange(tfRaw) {
  const tf = String(tfRaw || "4h").toLowerCase();
  if (tf === "15m" || tf === "5m" || tf === "30m") {
    return { yahooInterval: "15m", yahooRange: "5d", groupBy4: false };
  }
  if (tf === "1h" || tf === "60m") {
    return { yahooInterval: "1h", yahooRange: "1mo", groupBy4: false };
  }
  if (tf === "4h" || tf === "2h") {
    // Yahoo Finance tidak punya 4h native -> tarik 1h lalu gabung 4 lilin menjadi 4H asli
    return { yahooInterval: "1h", yahooRange: "3mo", groupBy4: true };
  }
  if (tf === "1wk" || tf === "1w") {
    return { yahooInterval: "1wk", yahooRange: "2y", groupBy4: false };
  }
  return { yahooInterval: "1d", yahooRange: "1y", groupBy4: false };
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

async function fetchYahooChart(symbol, yahooInterval, yahooRange) {
  const hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/json",
  };

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?interval=${yahooInterval}&range=${yahooRange}&includePrePost=false`;
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(7500),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const result = json?.chart?.result?.[0];
      if (result && Array.isArray(result.timestamp) && result.timestamp.length > 0) {
        return result;
      }
    } catch {
      // Coba host cadangan berikutnya
    }
  }
  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const rawSymbol = req.query.symbol || req.query.ticker || "BBCA.JK";
    const rawTf = req.query.interval || req.query.tf || "4h";
    const symbol = normalizeSymbol(rawSymbol);
    const { yahooInterval, yahooRange, groupBy4 } = mapIntervalAndRange(rawTf);

    let result = await fetchYahooChart(symbol, yahooInterval, yahooRange);

    // Fallback otomatis ke grafik harian (1d) jika aset tertentu tidak punya data intraday
    if (!result && yahooInterval !== "1d") {
      result = await fetchYahooChart(symbol, "1d", "1y");
    }

    if (!result) {
      return res.status(200).json({
        ok: false,
        symbol,
        error: `Data pasar untuk ${symbol} sedang tidak tersedia.`,
        candles: [],
        data: [],
      });
    }

    const meta = result.meta || {};
    const timestamps = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const opens = quote.open || [];
    const highs = quote.high || [];
    const lows = quote.low || [];
    const closes = quote.close || [];
    const volumes = quote.volume || [];

    // Bersihkan lilin null/NaN dan pastikan waktu selalu urut naik (wajib untuk LightweightCharts)
    const seenTimes = new Set();
    let candles = [];

    for (let i = 0; i < timestamps.length; i++) {
      const t = Number(timestamps[i]);
      const o = Number(opens[i]);
      const h = Number(highs[i]);
      const l = Number(lows[i]);
      const c = Number(closes[i]);
      const v = Number(volumes[i] || 0);

      if (
        !Number.isFinite(t) ||
        !Number.isFinite(o) ||
        !Number.isFinite(h) ||
        !Number.isFinite(l) ||
        !Number.isFinite(c) ||
        o <= 0 ||
        h <= 0 ||
        l <= 0 ||
        c <= 0
      ) {
        continue;
      }

      if (seenTimes.has(t)) continue;
      seenTimes.add(t);

      candles.push({
        time: t,
        open: o,
        high: Math.max(h, o, c),
        low: Math.min(l, o, c),
        close: c,
        volume: Number.isFinite(v) ? v : 0,
      });
    }

    candles.sort((a, b) => a.time - b.time);

    if (groupBy4 && candles.length >= 12) {
      candles = aggregateFourHourCandles(candles);
    }

    const lastCandle = candles[candles.length - 1] || {};
    const prevCandle = candles[candles.length - 2] || lastCandle;
    const price = Number(meta.regularMarketPrice) || lastCandle.close || 0;
    const prevClose =
      Number(meta.chartPreviousClose || meta.previousClose) || prevCandle.close || price;
    const changePercent =
      prevClose > 0 ? +(((price - prevClose) / prevClose) * 100).toFixed(2) : 0;

    return res.status(200).json({
      ok: true,
      symbol,
      name: meta.shortName || meta.symbol || symbol,
      currency: meta.currency || (symbol.endsWith(".JK") || symbol === "^JKSE" ? "IDR" : "USD"),
      price,
      regularMarketPrice: price,
      previousClose: prevClose,
      changePercent,
      candles,
      data: candles,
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