import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Background,
  GoogleGenAI,
  ThinkingLevel,
  Type,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiBetaImageClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: 'v1beta',
      timeout: 300_000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeSuggestion(raw: string): string {
  let cleaned = raw.trim().replace(/\s+/g, ' ');
  cleaned = cleaned.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  if (!/^saya\b/i.test(cleaned)) {
    cleaned = `Saya ${cleaned}`;
  } else {
    cleaned = `Saya${cleaned.slice(4)}`;
  }
  cleaned = cleaned.replace(/[.!?]+$/g, '').trim();
  if (!/\bjakarta$/i.test(cleaned)) {
    cleaned = `${cleaned} Jakarta.`;
  } else {
    cleaned = `${cleaned.slice(0, -7).trim()} Jakarta.`;
  }
  return cleaned;
}

app.post('/api/suggest', async (req, res) => {
  try {
    const rawMiddle = typeof req.body?.middleText === 'string' ? req.body.middleText : '';
    const trimmedMiddle = rawMiddle.trim().slice(0, 200);

    if (!trimmedMiddle) {
      res.status(400).json({ error: 'Masukkan bagian tengah kalimat terlebih dahulu.' });
      return;
    }

    const ai = getGeminiClient();
    const userSentence = `Saya ${trimmedMiddle} Jakarta.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Kalimat awal pengguna: "${userSentence}"

Buat tepat 3 alternatif kalimat kampanye resmi "Saya … Jakarta" (5 Abad Jakarta) dalam Bahasa Indonesia yang mengikuti panduan copywriting resmi:
1. Selalu dimulai dengan kata "Saya" dan diakhiri dengan kata "Jakarta." (pastikan selalu ada spasi sebelum kata "Jakarta.").
2. Terdiri dari maksimal 10 kata secara total (termasuk kata "Saya" dan "Jakarta.").
3. Mempertahankan makna inti pengguna dalam sudut pandang orang pertama ("Saya") yang autentik—merefleksikan koneksi personal dengan kota, pengalaman atau aksi nyata sehari-hari, peran/profesi garda terdepan, atau personifikasi benda/moda layanan publik.
4. Hindari jargon kaku atau slogan klise yang seragam; gunakan bahasa yang jujur, hangat, ringkas, dan dekat dengan keseharian Jakarta.`,
      config: {
        systemInstruction:
          'Anda adalah editor copywriting resmi kampanye 5 Abad Jakarta "Saya … Jakarta". Hasilkan tepat 3 variasi kalimat Bahasa Indonesia sudut pandang orang pertama yang autentik, personal, ringkas, diawali "Saya", diakhiri "Jakarta.", maksimal 10 kata total.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
              },
              description: 'Tepat 3 alternatif kalimat dimulai Saya dan diakhiri Jakarta.',
            },
          },
          required: ['suggestions'],
        },
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    });

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText) as { suggestions?: unknown };
    const list = Array.isArray(parsed.suggestions)
      ? parsed.suggestions
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map(normalizeSuggestion)
          .filter((item) => item.split(/\s+/).length <= 10)
          .slice(0, 3)
      : [];

    if (list.length === 0) {
      res.status(502).json({ error: 'Model tidak menghasilkan saran yang valid.' });
      return;
    }

    res.json({ suggestions: list });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal meminta saran kalimat.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/cutout', async (req, res) => {
  try {
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const rawTreatment = req.body?.treatment;
    const treatment: 'A' | 'B' | 'subject' =
      rawTreatment === 'B' ? 'B' : rawTreatment === 'subject' ? 'subject' : 'A';

    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!imageBase64 || !allowedMimes.has(mimeType)) {
      res.status(400).json({ error: 'Data foto atau format berkas tidak valid.' });
      return;
    }

    const imageBetaAi = getGeminiBetaImageClient();
    const subjectInstruction =
      treatment === 'A'
        ? 'Isolate the main person (or people in the foreground) on a fully transparent background. Keep the person, face, hair, clothing, pose, lighting, and proportions completely unchanged. Remove everything behind and around the person completely.'
        : treatment === 'B'
          ? 'Isolate the main foreground object on a fully transparent background. Keep the object shape, texture, lighting, colours, and proportions completely unchanged. Remove everything behind and around the object completely.'
          : 'Isolate the main foreground subject (person, people, mascot, or foreground object) on a fully transparent background. Keep the subject appearance, face, clothing, shape, lighting, colours, and proportions completely unchanged. Remove everything behind and around the subject completely.';

    const response = await imageBetaAi.models.generateContent({
      model: 'gemini-nano-banana-3',
      contents: {
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType,
            },
          },
          {
            text: `${subjectInstruction} Output an RGBA PNG with genuine alpha transparency and zero checkerboard pattern.`,
          },
        ],
      },
      config: {
        imageConfig: {
          background: Background.TRANSPARENT,
        },
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.MEDIUM,
        },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    let outputData: string | null = null;
    let outputMime = 'image/png';

    for (const part of parts) {
      if (part.thought) continue;
      if (part.inlineData?.data) {
        outputData = part.inlineData.data;
        outputMime = part.inlineData.mimeType || 'image/png';
        break;
      }
    }

    if (!outputData) {
      res.status(502).json({ error: 'Gemini tidak mengembalikan hasil potongan gambar.' });
      return;
    }

    res.json({
      imageDataUrl: `data:${outputMime};base64,${outputData}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memproses potongan foto di server.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan pada port ${PORT}`);
  });
}

startServer();
