// =========================================================
// API/AI-ANALYST.JS — Otak Gemini AI + Gemini Chart Vision
// Mendukung tanya-jawab konteks grafik & pemindaian gambar
// screenshot grafik (Stockbit, Indodax, TradingView, dll.)
// =========================================================

const userQuotaMap = new Map();
const DAILY_LIMIT = 15;
const WINDOW_MS = 24 * 60 * 60 * 1000;

function checkRateLimit(identifier) {
  const now = Date.now();
  const record = userQuotaMap.get(identifier);

  if (!record || now - record.startTime > WINDOW_MS) {
    userQuotaMap.set(identifier, { count: 1, startTime: now });
    return { allowed: true, remaining: DAILY_LIMIT - 1 };
  }

  if (record.count >= DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }

  record.count += 1;
  return { allowed: true, remaining: DAILY_LIMIT - record.count };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
  if (!GEMINI_API_KEY) {
    return res.status(500).json({
      error: "GEMINI_API_KEY belum dipasang di Environment Variables Vercel."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { question, userName, userId, assetName, symbol, livePrice, analysis, imageBase64 } = body;

    if (!question && !imageBase64) {
      return res.status(400).json({ error: "Pertanyaan atau gambar grafik wajib diisi." });
    }

    const forwarded = req.headers["x-forwarded-for"];
    const clientIp = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "guest";
    const quotaKey = userId ? `uid_${userId}` : `ip_${clientIp}`;

    const limitStatus = checkRateLimit(quotaKey);
    if (!limitStatus.allowed) {
      return res.status(429).json({
        reply: `Kuota harian Gemini AI (${DAILY_LIMIT}x/hari) sudah terpakai penuh agar server tetap stabil untuk semua pengguna. Silakan lanjutkan besok!`
      });
    }

    const parts = [];

    if (imageBase64 && typeof imageBase64 === "string") {
      let mimeType = "image/png";
      let cleanBase64 = imageBase64;
      const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        cleanBase64 = match[2];
      }

      const visionPrompt = `Kamu adalah AI Chart Vision Analyst di aplikasi RadarAI yang berbicara kepada ${userName || "Trader"} dalam bahasa Indonesia yang jelas, terstruktur, dan mudah dipahami pemula.
Tugasmu memindai gambar grafik trading yang diunggah pengguna dan memberikan hasil analisis singkat dalam 3 poin padat:
1. **Struktur Tren & Pola Lilin:** Jelaskan arah tren utama dan pola lilin yang terlihat di gambar.
2. **Zona Supply & Demand:** Sebutkan area lantai beli (Demand/Support) dan atap jual (Supply/Resistance) yang tampak pada skala harga gambar.
3. **Skenario & Manajemen Risiko:** Berikan skenario pantau beli/tunggu yang bijak tanpa menjanjikan profit pasti.
Catatan tambahan pengguna: "${question || "Tolong pindai struktur grafik ini."}"`;

      parts.push({ text: visionPrompt });
      parts.push({
        inlineData: {
          mimeType,
          data: cleanBase64
        }
      });
    } else {
      const systemPrompt = `Kamu adalah Asisten Analis Pasar Senior di aplikasi RadarAI yang berbicara kepada ${userName || "Trader"} dengan bahasa Indonesia yang ramah, santai, cerdas, dan mudah dipahami pemula (maksimal 3-4 kalimat singkat agar enak dibacakan oleh fitur suara).
Jangan pernah menjanjikan keuntungan pasti, selalu ingatkan manajemen risiko secara halus.

Data Pasar Real-Time Saat Ini:
- Aset: ${assetName} (${symbol})
- Harga Sekarang: ${livePrice}
- Skor Peluang RadarAI: ${analysis?.score || 50}% (${analysis?.status || "NETRAL"})
- RSI (Tenaga Pasar): ${analysis?.rsi || 50}
- EMA 9 vs EMA 21: ${analysis?.ema9 > analysis?.ema21 ? "Tren Naik (EMA9 di atas EMA21)" : "Tren Tertekan (EMA9 di bawah EMA21)"}
- Lantai Aman (Support): ${analysis?.support || "-"}
- Atap Target (Resistance): ${analysis?.resistance || "-"}
- Estimasi Target Untung: +${analysis?.tpPercent || 5}% | Batas Rugi Aman: -${analysis?.slPercent || 2.5}%
- Jendela Waktu Naik: ${analysis?.riseWindow || "-"} | Rawan Turun: ${analysis?.dropWindow || "-"}

Pertanyaan Pengguna: "${question}"`;

      parts.push({ text: systemPrompt });
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.55,
          maxOutputTokens: 380
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: "Gagal memanggil Gemini API", detail: errText });
    }

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Maaf, sistem Vision sedang memproses ulang gambar grafik. Silakan coba sekali lagi.";

    return res.status(200).json({
      reply: reply.trim(),
      remainingQuota: limitStatus.remaining
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
