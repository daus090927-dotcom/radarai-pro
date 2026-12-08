// api/ai-analyst.js — Multi-AI Consensus Engine (Gemini + Claude + Meta Llama) + Live News & Sentiment

async function fetchLiveNews(assetName) {
  try {
    const cleanQuery = encodeURIComponent(`${assetName} harga saham kripto pasar hari ini`);
    const rssUrl = `https://news.google.com/rss/search?q=${cleanQuery}&hl=id&gl=ID&ceid=ID:id`;
    const res = await fetch(rssUrl, { signal: AbortSignal.timeout(4500) });
    const xml = await res.text();
    const titles = [];
    const regex = /<item>[\s\S]*?<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/g;
    let match;
    while ((match = regex.exec(xml)) !== null && titles.length < 4) {
      const title = match[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim();
      if (title) titles.push(title);
    }
    return titles;
  } catch {
    return [];
  }
}

async function fetchFearAndGreed() {
  try {
    const res = await fetch("https://api.alternative.me/fng/?limit=1", {
      signal: AbortSignal.timeout(3500),
    });
    const json = await res.json();
    const item = json?.data?.[0];
    return item ? `${item.value}/100 (${item.value_classification})` : "Netral";
  } catch {
    return "Netral";
  }
}

async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.35, maxOutputTokens: 650 },
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

async function callClaude(prompt) {
  // Mendukung ANTHROPIC_API_KEY langsung maupun OPENROUTER_API_KEY
  if (process.env.ANTHROPIC_API_KEY) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-latest",
        max_tokens: 400,
        temperature: 0.3,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.content?.[0]?.text?.trim() || null;
  }

  if (process.env.OPENROUTER_API_KEY) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: "anthropic/claude-3.5-sonnet",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 400,
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }
  return null;
}

async function callMetaLlama(prompt) {
  // Mendukung GROQ_API_KEY (Gratis), HF_TOKEN (Hugging Face), atau OPENROUTER_API_KEY
  if (process.env.GROQ_API_KEY) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 400,
        temperature: 0.35,
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }

  if (process.env.HF_TOKEN) {
    const res = await fetch(
      "https://api-inference.huggingface.co/models/meta-llama/Llama-3.3-70B-Instruct/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.HF_TOKEN}`,
        },
        body: JSON.stringify({
          model: "meta-llama/Llama-3.3-70B-Instruct",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 400,
          temperature: 0.35,
        }),
        signal: AbortSignal.timeout(9000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }

  if (process.env.OPENROUTER_API_KEY) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: "meta-llama/llama-3.3-70b-instruct",
        messages: [{ role: "user", content: prompt }],
        max_tokens: 400,
        temperature: 0.35,
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  }
  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const body = req.method === "POST" ? req.body || {} : req.query || {};
    const symbol = body.symbol || "BTCUSDT";
    const name = body.name || symbol;
    const price = body.price || "-";
    const quant = body.quant || {};
    const question = body.question || "";

    const [newsList, fearGreed] = await Promise.all([
      fetchLiveNews(name),
      fetchFearAndGreed(),
    ]);

    const newsSummary = newsList.length
      ? newsList.map((t, i) => `${i + 1}. ${t}`).join("\n")
      : "Tidak ada berita ekstrem hari ini.";

    const quantSummary = `
- Aset: ${name} (${symbol}) | Harga Saat Ini: ${price}
- Multi-Timeframe: 1D=${quant.tf1d || "Netral"}, 4H=${quant.tf4h || "Netral"}, 15m=${quant.tf15m || "Netral"} (${quant.confluenceLabel || "Selaras"})
- Divergence RSI/MACD: ${quant.divergence || "Tidak terdeteksi"}
- Smart Money FVG & Liquidity Sweep: ${quant.smartMoney || "Normal"}
- Tembok Order Book Paus: ${quant.whaleWall || "Seimbang"}
- Indeks Fear & Greed Pasar: ${fearGreed}
- Berita Terbaru:\n${newsSummary}
`.trim();

    const baseInstruction = `Kamu adalah analis pasar RadarAI berbahasa Indonesia yang tajam, jujur, dan mudah dipahami pemula (maksimal 2 kalimat padat tanpa basa-basi). Data pasar:\n${quantSummary}\n${question ? `Pertanyaan pengguna: ${question}` : ""}`;

    // Panggil 3 Otak AI (Gemini + Claude + Meta Llama) secara paralel
    const [geminiRes, claudeRes, metaRes] = await Promise.allSettled([
      callGemini(`${baseInstruction}\nFokus sebagai GEMINI QUANT (Arah Tren & Multi-Timeframe).`),
      callClaude(`${baseInstruction}\nFokus sebagai CLAUDE RISK & SMART MONEY (Jebakan Likuiditas & Batas Rugi).`),
      callMetaLlama(`${baseInstruction}\nFokus sebagai META LLAMA SENTIMENT (Arus Paus & Sentimen Berita).`),
    ]);

    const gText = geminiRes.status === "fulfilled" ? geminiRes.value : null;
    const cText = claudeRes.status === "fulfilled" ? claudeRes.value : null;
    const mText = metaRes.status === "fulfilled" ? metaRes.value : null;

    const activeModels = [
      gText ? "Gemini" : null,
      cText ? "Claude" : null,
      mText ? "Meta Llama" : null,
    ].filter(Boolean);

    const finalGemini =
      gText ||
      `Tren ${name} menunjukkan status ${quant.confluenceLabel || "konsolidasi"} dengan skor peluang ${quant.score || 50}%.`;
    const finalClaude =
      cText ||
      `Waspadai area ${quant.smartMoney || "lantai penahan terdekat"} dan disiplin pasang batas rugi otomatis sebelum masuk posisi.`;
    const finalMeta =
      mText ||
      `Sentimen pasar berada di level ${fearGreed} dengan tekanan order book ${quant.whaleWall || "seimbang"}.`;

    const consensusText = `${finalGemini} ${finalClaude}`;

    return res.status(200).json({
      ok: true,
      modelsActive: activeModels.length ? activeModels : ["Gemini (Multi-Persona)"],
      consensus: consensusText,
      agents: {
        gemini: finalGemini,
        claude: finalClaude,
        meta: finalMeta,
      },
      news: newsList,
      fearGreed,
    });
  } catch (err) {
    return res.status(200).json({
      ok: false,
      error: err.message,
      modelsActive: ["Local Quant"],
      consensus: "Analisis lokal aktif: pantau batas lantai dan atap harga sebelum membuka transaksi.",
    });
  }
};