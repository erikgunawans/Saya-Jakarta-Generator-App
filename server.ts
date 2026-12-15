import 'dotenv/config';
import { auth, requireSession } from './auth.ts';
import { PHOTO_NOTICE_VERSION } from './src/utils/photoPrivacy.ts';
import { campaignTextProvider, generateWithFal, refineWithFal, makeFiveFingerPose, renderDrinkwareWithFal, generateChat, ProviderError, useFalImages } from './ai-providers.ts';
import { brandSentenceCase } from './src/utils/brand.ts';
import { ensureOfficialHashtags } from './src/utils/campaignHashtags.ts';
import {
  PHOTO_ASPECT_RATIOS, PHOTO_LOGO_CORNERS, PHOTOGRAPHY_PILLARS, buildPhotoPrompt,
} from './src/utils/photography.ts';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Background,
  ApiError,
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type GenerateContentResponse,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use('/auth', auth);
app.use('/api', requireSession);
app.use(express.json({ limit: '25mb' }));

function photoPrivacyConfig() {
  const controller = process.env.PRIVACY_CONTROLLER_NAME?.trim() ?? '';
  const contact = process.env.PRIVACY_CONTACT_EMAIL?.trim() ?? '';
  const textProvider = campaignTextProvider();
  const contactConfigured = Boolean(controller) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const cloudEnabled = contactConfigured && process.env.PHOTO_CLOUD_APPROVED === 'true';
  return {
    cloudEnabled,
    handPoseAvailable: Boolean(process.env.FAL_KEY) && contactConfigured && process.env.HAND_POSE_APPROVED === 'true',
    refinementAvailable: Boolean(process.env.FAL_KEY) && contactConfigured
      && (cloudEnabled || process.env.CUTOUT_REFINEMENT_APPROVED === 'true'),
    mugMockupAvailable: Boolean(process.env.FAL_KEY) && contactConfigured
      && (cloudEnabled || process.env.MUG_MOCKUP_APPROVED === 'true'),
    tumblerMockupAvailable: Boolean(process.env.FAL_KEY) && contactConfigured
      && (cloudEnabled || process.env.TUMBLER_MOCKUP_APPROVED === 'true'),
    controller,
    contact,
    cutoutProvider: 'Google Gemini',
    analysisProvider: textProvider === 'fal' ? 'fal.ai (gateway OpenRouter)' : textProvider === 'openrouter' ? 'OpenRouter' : 'Google Gemini',
  };
}

app.get('/privacy/config', (_req, res) => {
  res.set('Cache-Control', 'no-store').json(photoPrivacyConfig());
});

function requirePhotoConsent(req: express.Request, res: express.Response, feature: 'cloudEnabled' | 'handPoseAvailable' | 'refinementAvailable' | 'mugMockupAvailable' | 'tumblerMockupAvailable' = 'cloudEnabled') {
  res.set('Cache-Control', 'no-store');
  if (!photoPrivacyConfig()[feature]) {
    res.status(403).json({ error: 'Pemrosesan foto di cloud belum diaktifkan. Gunakan pemrosesan di perangkat.' });
    return false;
  }
  if (req.body?.photoConsent !== PHOTO_NOTICE_VERSION) {
    res.status(400).json({ error: 'Konfirmasi pengiriman foto diperlukan untuk fitur ini.' });
    return false;
  }
  return true;
}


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
  return brandSentenceCase(cleaned);
}

app.post('/api/suggest', async (req, res) => {
  try {
    const rawMiddle = typeof req.body?.middleText === 'string' ? req.body.middleText : '';
    const trimmedMiddle = rawMiddle.trim().slice(0, 200);

    if (!trimmedMiddle) {
      res.status(400).json({ error: 'Masukkan bagian tengah kalimat terlebih dahulu.' });
      return;
    }

    const userSentence = `Saya ${trimmedMiddle} Jakarta.`;

    const response = await generateCampaignContent({
      model: 'gemini-4-hydrogen',
      contents: `Kalimat awal pengguna: "${userSentence}"

Buat tepat 3 alternatif kalimat kampanye resmi "Saya … Jakarta" (5 Abad Jakarta) dalam Bahasa Indonesia yang mengikuti panduan copywriting resmi:
1. Selalu dimulai dengan kata "Saya" dan diakhiri dengan kata "Jakarta." (pastikan selalu ada spasi sebelum kata "Jakarta.").
2. Terdiri dari maksimal 10 kata secara total (termasuk kata "Saya" dan "Jakarta.").
3. Mempertahankan makna inti pengguna dalam sudut pandang orang pertama ("Saya") yang autentik—merefleksikan koneksi personal dengan kota, pengalaman atau aksi nyata sehari-hari, peran/profesi garda terdepan, atau personifikasi benda/moda layanan publik.
4. Hindari jargon kaku atau slogan klise yang seragam; gunakan bahasa yang jujur, hangat, ringkas, dan dekat dengan keseharian Jakarta.
5. Gunakan huruf besar pada awal kalimat dan nama diri, pertahankan ejaan singkatan resmi, dan tulis angka 5 pada nama kampanye.`,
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

const IMAGEN_MODEL = 'imagen-3.0-generate-002';
const FLASH_IMAGE_MODEL = 'gemini-2.5-flash-image';

function responseWasBlocked(result: GenerateContentResponse): boolean {
  const blockReason = result.promptFeedback?.blockReason;
  if (blockReason && blockReason !== 'BLOCKED_REASON_UNSPECIFIED') return true;
  return (result.candidates ?? []).some((candidate) =>
    /SAFETY|BLOCKLIST|PROHIBITED|RECITATION|SPII|MODEL_ARMOR|ESCALATION|PUP_LIMITED/.test(candidate.finishReason ?? '') ||
    candidate.safetyRatings?.some((rating) => rating.blocked),
  );
}

const imageFilterReason = /safety|responsible ai|prohibited content|content (?:filter|policy)|prompt (?:was )?blocked/i;

function imagenUnavailable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (imageFilterReason.test(err.message)) return false;
  if (err instanceof ApiError && [404, 405, 410, 429, 501, 502, 503, 504].includes(err.status)) return true;
  return /only supported by the Gemini Enterprise Agent Platform|model.{0,120}(not found|not supported|unavailable|deprecated)|only accessible to billed users/i.test(err.message);
}

// Use the supplied SDK image bytes only when they have a supported raster signature.
function asPhotoDataUrl(bytes?: string): string | null {
  if (!bytes) return null;
  const header = Buffer.from(bytes.slice(0, 16), 'base64');
  let mime: string;
  if (header.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') mime = 'image/png';
  else if (header.subarray(0, 3).toString('hex') === 'ffd8ff') mime = 'image/jpeg';
  else if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') mime = 'image/webp';
  else return null;
  return `data:${mime};base64,${bytes}`;
}

app.post(['/api/mug-mockup', '/api/tumbler-mockup'], async (req, res) => {
  const tumbler = req.path === '/api/tumbler-mockup';
  if (!requirePhotoConsent(req, res, tumbler ? 'tumblerMockupAvailable' : 'mugMockupAvailable')) return;
  const { blank, artwork, side } = req.body;
  if (tumbler && side !== 'graphic' && side !== 'logo') {
    res.status(400).json({ error: 'Pilih sisi grafis atau sisi logo tumbler.' });
    return;
  }
  const validReference = (value: unknown) => typeof value === 'string' && value.length <= 1_800_000
    && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value);
  const lightingOnly = (side === 'logo' || side === 'graphic') && req.body.renderMode === 'lighting';
  if (!validReference(blank) || (!lightingOnly && !validReference(artwork))) {
    res.status(400).json({ error: 'Dua referensi gambar produk tidak valid.' });
    return;
  }
  try {
    res.json(await renderDrinkwareWithFal(blank, lightingOnly ? undefined : artwork, tumbler ? 'tumbler' : 'mug', side === 'logo'));
  } catch (error) {
    const providerError = error instanceof ProviderError;
    res.status(providerError ? error.status : 502).json({
      error: providerError ? error.message : 'Mockup AI belum berhasil dibuat. Pratinjau langsung tetap tersedia.',
    });
  }
});

app.post('/api/generate-image', async (req, res) => {
  const pillar = PHOTOGRAPHY_PILLARS.find((item) => item.id === req.body?.pillar);
  const corner = PHOTO_LOGO_CORNERS.find((item) => item === req.body?.logoCorner);
  const aspectRatio = PHOTO_ASPECT_RATIOS.find((item) => item === req.body?.aspectRatio);
  const direction = req.body?.prompt === undefined ? '' : req.body.prompt;
  if (!pillar || !corner || !aspectRatio || typeof direction !== 'string' || direction.length > 600) {
    res.status(400).json({ error: 'Pilih pilar, posisi logo, dan rasio foto yang tersedia. Batasi deskripsi hingga 600 karakter.' });
    return;
  }

  const editImage = req.body?.editImage;
  if (editImage !== undefined && !requirePhotoConsent(req, res)) return;
  if (editImage !== undefined && (
    typeof editImage !== 'string' || editImage.length > 2_000_000 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(editImage) || !direction.trim()
  )) {
    res.status(400).json({ error: 'Pilih foto dan tulis perubahan yang ingin diterapkan.' });
    return;
  }

  const prompt = editImage
    ? `Edit this photo as requested. Preserve the main subject and unmentioned details. Do not add typography, watermarks, or campaign logos. Edit direction: ${direction.trim()}`
    : buildPhotoPrompt(pillar, direction.trim(), corner, aspectRatio);
  const filtered = 'Model menolak permintaan foto ini. Coba deskripsi lain.';
  try {
    if (editImage || useFalImages()) {
      res.json(await generateWithFal(prompt, aspectRatio, editImage));
      return;
    }
    const enterprise = process.env.GOOGLE_GENAI_USE_ENTERPRISE ?? process.env.GOOGLE_GENAI_USE_VERTEXAI;
    const ai = enterprise?.toLowerCase() === 'true' ? new GoogleGenAI({ enterprise: true }) : getGeminiClient();
    let model = IMAGEN_MODEL;
    let imageDataUrl: string | null;
    try {
      const result = await ai.models.generateImages({
        model, prompt,
        config: { numberOfImages: 1, aspectRatio, outputMimeType: 'image/png', includeRaiReason: true },
      });
      const image = result.generatedImages?.[0];
      if (image?.raiFilteredReason) {
        res.status(422).json({ error: filtered });
        return;
      }
      imageDataUrl = asPhotoDataUrl(image?.image?.imageBytes);
    } catch (err) {
      if (!imagenUnavailable(err)) throw err;
      model = FLASH_IMAGE_MODEL;
      const result = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseModalities: [Modality.TEXT, Modality.IMAGE], imageConfig: { aspectRatio } },
      });
      if (responseWasBlocked(result)) {
        res.status(422).json({ error: filtered });
        return;
      }
      const image = result.candidates?.[0]?.content?.parts?.find((part) => !part.thought && part.inlineData?.mimeType?.startsWith('image/'));
      imageDataUrl = asPhotoDataUrl(image?.inlineData?.data);
    }
    if (!imageDataUrl) {
      res.status(502).json({ error: 'Model belum menghasilkan foto yang dapat dibuka. Silakan coba lagi.' });
      return;
    }
    res.json({ imageDataUrl, model });
  } catch (err) {
    if ((err instanceof ProviderError && err.status === 422) || (err instanceof ApiError && imageFilterReason.test(err.message))) {
      res.status(422).json({ error: filtered });
    } else if ((err instanceof ApiError || err instanceof ProviderError) && err.status === 429) {
      res.status(429).json({ error: 'Kuota pembuatan foto sedang penuh. Coba lagi nanti.' });
    } else {
      res.status(502).json({ error: 'Layanan pembuatan foto belum tersedia. Periksa konfigurasi model dan coba lagi.' });
    }
  }
});

app.post('/api/hand-pose', async (req, res) => {
  if (!requirePhotoConsent(req, res, 'handPoseAvailable')) return;
  const { imageBase64, mimeType } = req.body;
  if (mimeType !== 'image/jpeg' || typeof imageBase64 !== 'string' || imageBase64.length > 3_900_000
      || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) {
    res.status(400).json({ error: 'Pilih foto potret yang valid.' });
    return;
  }
  try {
    res.json(await makeFiveFingerPose(`data:image/jpeg;base64,${imageBase64}`));
  } catch (error) {
    const limited = error instanceof ProviderError && error.status === 429;
    res.status(limited ? 429 : 502).json({ error: limited ? 'Layanan sedang sibuk. Coba lagi nanti.' : 'Pose belum berhasil dibuat. Foto asli tetap tersedia.' });
  }
});

app.post('/api/refine-cutout', async (req, res) => {
  if (!requirePhotoConsent(req, res, 'refinementAvailable')) return;
  const { imageBase64, treatment, mimeType } = req.body;
  if (!['A', 'B', 'subject'].includes(treatment) || mimeType !== 'image/jpeg'
    || typeof imageBase64 !== 'string' || imageBase64.length > 3_900_000
    || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(imageBase64)) {
    res.status(400).json({ error: 'Foto atau pilihan potongan tidak valid.' });
    return;
  }
  try {
    res.json(await refineWithFal(`data:image/jpeg;base64,${imageBase64}`, treatment === 'A'));
  } catch (error) {
    res.status(error instanceof ProviderError && error.status === 429 ? 429 : 502)
      .json({ error: 'Perbaikan tepi belum berhasil. Silakan coba lagi.' });
  }
});

app.post('/api/cutout', async (req, res) => {
  if (!requirePhotoConsent(req, res)) return;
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

const VISUAL_CHARACTER_GUIDES: Record<'Festive' | 'Adaptif' | 'Kontemporer', string> = {
  Festive:
    'Festive — Celebratory, joyful, vibrant, full of hope, honouring 500 years of shared civic pride and warmth.',
  Adaptif:
    'Adaptif — Inclusive, collaborative, welcoming diverse citizen stories, grass-roots communities, and everyday heroes across Jakarta.',
  Kontemporer:
    'Kontemporer — Modern, progressive, confident, forward-looking global city tone blending heritage with innovation.',
};

const CENTURY_ERA_GUIDES: Record<string, string> = {
  'Abad 1 (The Spark)':
    'Abad 1 (The Spark): Courage to stand sovereign (Keberanian untuk berdaulat) — Jakarta’s founding port spirit and self-determination.',
  'Abad 2 (The Convergence)':
    'Abad 2 (The Convergence): Cultural acculturation and melting pot (Akulturasi budaya) — maritime crossroads uniting Betawi, archipelago, and world cultures.',
  'Abad 3 (The Expansion)':
    'Abad 3 (The Expansion): Growing regional influence (Perluasan pengaruh) — thriving trade networks, neighbourhoods, and civic resilience.',
  'Abad 4 (The Transformation)':
    'Abad 4 (The Transformation): Modern infrastructure and urban development (Pembangunan) — nation-building, public spaces, and metropolitan growth.',
  'Abad 5 (The Acceleration)':
    'Abad 5 (The Acceleration): Global economy, connectivity, and cultural leadership (Ekonomi & konektivitas menuju Kota Global) — sustainable transit, creative economy, and global cultural capital.',
};

function sanitizeServerSentenceCase(raw: string): string {
  const cleaned = raw.trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  return brandSentenceCase(cleaned);
}

type CampaignRequest = {
  model?: string;
  contents: string | { parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> };
  config: NonNullable<Parameters<GoogleGenAI['models']['generateContent']>[0]['config']>;
};

async function generateCampaignContent({ model, contents, config }: CampaignRequest) {
  const provider = campaignTextProvider();
  if (provider === 'fal' || provider === 'openrouter') {
    const content = typeof contents === 'string' ? contents : contents.parts.flatMap(
      (part): Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> => {
        if (part.text) return [{ type: 'text', text: part.text }];
        if (!part.inlineData) return [];
        const { mimeType, data } = part.inlineData;
        return [{ type: 'image_url', image_url: { url: `data:${mimeType};base64,${data}` } }];
      },
    );
    return generateChat(provider,
      `${config.systemInstruction ?? ''}
Return one JSON object matching this schema: ${JSON.stringify(config.responseSchema)}`,
      content,
    );
  }

  const ai = getGeminiClient();
  let response: GenerateContentResponse;
  try {
    response = await ai.models.generateContent({ model: model ?? 'gemini-2.5-flash', contents, config });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (model || !/404|NOT_FOUND|not found|unsupported model/i.test(msg)) throw err;
    response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: { ...config, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
    });
  }
  return { text: response.text, blocked: responseWasBlocked(response) };
}

app.post('/api/citizen-caption', async (req, res) => {
  const topic = req.body?.topic === undefined ? '' : req.body.topic;
  if (typeof topic !== 'string' || topic.length > 280) {
    res.status(400).json({ error: 'Tulis topik harapan dalam maksimal 280 karakter.' });
    return;
  }
  const opening = 'Harapan saya untuk Jakarta';
  try {
    const response = await generateCampaignContent({
      contents: `Lengkapi kalimat "${opening} …" dengan satu harapan warga yang konkret, hangat, dan singkat untuk masa depan Jakarta. Gunakan bahasa Indonesia sehari-hari dan sudut pandang orang pertama. Kembalikan hanya kelanjutan kalimat, tanpa mengulang pembukanya dan tanpa tagar.\nTopik warga: ${JSON.stringify(topic.trim() || 'Kehidupan sehari-hari warga Jakarta')}`,
      config: {
        systemInstruction: 'Anda menyunting cerita warga untuk kampanye 5 Abad Jakarta. Gunakan kapitalisasi kalimat, ejaan nama diri yang tepat, dan angka 5 dalam nama kampanye.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: { continuation: { type: Type.STRING } },
          required: ['continuation'],
        },
      },
    });
    if (response.blocked) {
      res.status(422).json({ error: 'Model belum dapat menulis harapan untuk topik ini. Coba topik lain.' });
      return;
    }
    const parsed = JSON.parse(response.text ?? '{}');
    const continuation = typeof parsed?.continuation === 'string'
      ? parsed.continuation.trim().replace(/^harapan saya untuk jakarta\b[\s,.:–—-]*/i, '').replace(/#[\p{L}\p{M}\p{N}_]+/gu, '').trim()
      : '';
    if (!continuation) {
      res.status(502).json({ error: 'Model belum menghasilkan teks harapan. Silakan coba lagi.' });
      return;
    }
    const text = `${opening} ${continuation}`;
    res.json({ caption: ensureOfficialHashtags(/[.!?]$/.test(text) ? text : `${text}.`) });
  } catch (err) {
    const status = err instanceof ApiError && err.status === 429 ? 429 : 502;
    res.status(status).json({ error: 'Layanan penulis harapan belum tersedia. Coba lagi nanti.' });
  }
});

app.post('/api/generate-copy', async (req, res) => {
  try {
    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 280) : '';
    const rawChar = typeof req.body?.visualCharacter === 'string' ? req.body.visualCharacter.trim() : '';
    const visualCharacter: 'Festive' | 'Adaptif' | 'Kontemporer' =
      rawChar === 'Adaptif'
        ? 'Adaptif'
        : rawChar === 'Kontemporer'
          ? 'Kontemporer'
          : 'Festive';

    const rawEra = typeof req.body?.centuryEra === 'string' ? req.body.centuryEra.trim() : '';
    const centuryEraGuide = rawEra && CENTURY_ERA_GUIDES[rawEra] ? CENTURY_ERA_GUIDES[rawEra] : '';

    const rawLang = typeof req.body?.language === 'string' ? req.body.language.trim().toLowerCase() : 'id';
    const isEnglish = rawLang === 'en' || rawLang === 'english';

    const rawCategory =
      typeof req.body?.templateCategory === 'string'
        ? req.body.templateCategory.trim().slice(0, 80)
        : 'social';

    const targetLanguageLabel = isEnglish ? 'English' : 'Bahasa Indonesia';
    const numeralRule = isEnglish
      ? 'Always use the numeral "5 Centuries" (NEVER spell out "Five Centuries" and NEVER write "Lima Abad").'
      : 'Always use the numeral "5 Abad" (NEVER spell out "Lima Abad").';

    const headlineExamples = isEnglish
      ? '"5 Centuries igniting hope", "5 Centuries shaping our future", "5 Centuries celebrating culture"'
      : '"5 Abad menyalakan harapan", "5 Abad menyalakan masa depan", "5 Abad menyalakan cita rasa"';

    const prompt = `Create official "5 Abad Jakarta" campaign copy in ${targetLanguageLabel}.

Topic / Story Focus: ${rawTopic || (isEnglish ? 'Celebrating 500 years of Jakarta as a Global & Cultural City' : 'Perayaan 500 tahun Jakarta sebagai Kota Global & Berbudaya')}
Visual Character: ${VISUAL_CHARACTER_GUIDES[visualCharacter]}
Historical Timeline Anchor: ${centuryEraGuide || 'General 5-Century Jakarta celebration across past, present, and global future (optional era not locked to a single century).'}
Deliverable / Template Category: ${rawCategory}

Strict Brand Copywriting Guardrails:
1. headline: 3 to 6 words in strict Sentence Case (e.g., ${headlineExamples}). NEVER use ALL CAPS, NEVER use all-lowercase, and ${numeralRule} Do not add trailing periods to the headline.
2. subheadline: 1 concise supporting sentence in strict Sentence Case (8 to 14 words). NEVER use ALL CAPS or all-lowercase. ${numeralRule}
3. caption: Write 2 to 3 short paragraphs in sentence case for a social media post tailored to the visual character, era, and topic in ${targetLanguageLabel}. End the caption with these exact official hashtags: #5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta`;

    const response = await generateCampaignContent({
      contents: prompt,
      config: {
        systemInstruction: `You are the official Brand Storyteller & Copy Director for "5 Abad Jakarta: Kota Global & Berbudaya" ("5 Centuries of Jakarta: A Global & Cultural City"). Return valid JSON strictly obeying Sentence Case, numeral "5" rules, word-count limits, and official hashtags.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: {
              type: Type.STRING,
              description: '3 to 6 words in strict Sentence Case using numeral 5.',
            },
            subheadline: {
              type: Type.STRING,
              description: '1 concise supporting sentence of 8 to 14 words in strict Sentence Case.',
            },
            caption: {
              type: Type.STRING,
              description:
                'Multi-paragraph social media post caption ending with #5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta.',
            },
          },
          required: ['headline', 'subheadline', 'caption'],
        },
      },
    });

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText) as {
      headline?: unknown;
      subheadline?: unknown;
      caption?: unknown;
    };

    const rawHeadline = typeof parsed.headline === 'string' ? parsed.headline : '';
    const rawSubheadline = typeof parsed.subheadline === 'string' ? parsed.subheadline : '';
    const rawCaption = typeof parsed.caption === 'string' ? parsed.caption : '';

    const headline = sanitizeServerSentenceCase(rawHeadline.replace(/[.]+$/g, ''));
    const subheadline = sanitizeServerSentenceCase(rawSubheadline);
    const caption = ensureOfficialHashtags(rawCaption);

    if (!headline || !subheadline) {
      res.status(502).json({ error: 'Model belum menghasilkan headline dan subheadline yang lengkap.' });
      return;
    }

    res.json({
      headline,
      subheadline,
      caption,
      language: isEnglish ? 'en' : 'id',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal membuat narasi kampanye.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/localize-copy', async (req, res) => {
  try {
    const rawTarget =
      typeof req.body?.targetLanguage === 'string'
        ? req.body.targetLanguage.trim().toLowerCase()
        : 'id';
    const targetLang: 'id' | 'en' = rawTarget === 'en' || rawTarget === 'english' ? 'en' : 'id';

    const headlineIn = typeof req.body?.headline === 'string' ? req.body.headline.trim().slice(0, 300) : '';
    const subheadlineIn =
      typeof req.body?.subheadline === 'string' ? req.body.subheadline.trim().slice(0, 400) : '';
    const bodyCopyIn =
      typeof req.body?.bodyCopy === 'string' ? req.body.bodyCopy.trim().slice(0, 600) : '';
    const captionIn =
      typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 2400) : '';

    // If all fields are empty, return empty immediately without unnecessary round-trip
    if (!headlineIn && !subheadlineIn && !bodyCopyIn && !captionIn) {
      res.json({
        headline: '',
        subheadline: '',
        bodyCopy: '',
        caption: '',
        language: targetLang,
      });
      return;
    }

    const targetName = targetLang === 'en' ? 'English' : 'Bahasa Indonesia';
    const numeralRule =
      targetLang === 'en'
        ? 'Translate "5 Abad" / "Lima Abad" into "5 Centuries" (always use numeral 5, NEVER "Five Centuries").'
        : 'Translate "5 Centuries" / "Five Centuries" into "5 Abad" (always use numeral 5, NEVER "Lima Abad").';

    const prompt = `Translate and culturally adapt the following "5 Abad Jakarta" campaign copy into ${targetName}.

Input JSON:
${JSON.stringify({
  headline: headlineIn,
  subheadline: subheadlineIn,
  bodyCopy: bodyCopyIn,
  caption: captionIn,
})}

Rules:
1. If an input field is an empty string "", keep that output field as an empty string "". Do NOT invent text for empty fields.
2. headline: Keep concise (3–6 words) in strict Sentence Case. NEVER use ALL CAPS or all-lowercase. ${numeralRule}
3. subheadline: Keep as 1 concise Sentence-Case sentence (8–14 words) if non-empty. ${numeralRule}
4. bodyCopy: Translate naturally in Sentence Case if non-empty. ${numeralRule}
5. caption: If non-empty, translate paragraphs naturally in sentence case into ${targetName} while preserving paragraph breaks and ending with exact official hashtags: #5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta`;

    const response = await generateCampaignContent({
      contents: prompt,
      config: {
        systemInstruction: `You are the bilingual Indonesian/English Localization Director for "5 Abad Jakarta: Kota Global & Berbudaya" / "5 Centuries of Jakarta: A Global & Cultural City". Return accurate JSON preserving empty fields and strict Sentence Case.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            subheadline: { type: Type.STRING },
            bodyCopy: { type: Type.STRING },
            caption: { type: Type.STRING },
          },
          required: ['headline', 'subheadline', 'bodyCopy', 'caption'],
        },
      },
    });

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText) as {
      headline?: unknown;
      subheadline?: unknown;
      bodyCopy?: unknown;
      caption?: unknown;
    };

    const headline = headlineIn
      ? sanitizeServerSentenceCase(
          (typeof parsed.headline === 'string' ? parsed.headline : headlineIn).replace(/[.]+$/g, ''),
        )
      : '';
    const subheadline = subheadlineIn
      ? sanitizeServerSentenceCase(
          typeof parsed.subheadline === 'string' ? parsed.subheadline : subheadlineIn,
        )
      : '';
    const bodyCopy = bodyCopyIn
      ? sanitizeServerSentenceCase(typeof parsed.bodyCopy === 'string' ? parsed.bodyCopy : bodyCopyIn)
      : '';
    const caption = captionIn
      ? ensureOfficialHashtags(typeof parsed.caption === 'string' ? parsed.caption : captionIn)
      : '';

    res.json({
      headline,
      subheadline,
      bodyCopy,
      caption,
      language: targetLang,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menerjemahkan teks kampanye.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/analyze-photo', async (req, res) => {
  if (!requirePhotoConsent(req, res)) return;
  try {
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const rawCorner =
      typeof req.body?.logoCorner === 'string' ? req.body.logoCorner.trim() : 'top-left';
    const logoCorner =
      rawCorner === 'top-center'
        ? 'top-center'
        : rawCorner === 'top-right'
          ? 'top-right'
          : 'top-left';
    const rawLang =
      typeof req.body?.language === 'string' ? req.body.language.trim().toLowerCase() : 'id';
    const isEnglish = rawLang === 'en' || rawLang === 'english';

    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!imageBase64 || !allowedMimes.has(mimeType)) {
      res.status(400).json({ error: 'Data pratinjau foto tidak valid untuk analisis kontras.' });
      return;
    }

    const suggestionLang = isEnglish ? 'English' : 'Bahasa Indonesia';

    const visionPrompt = `Analyze this photograph for official "5 Abad Jakarta" brand logo legibility and background visual clutter.

Focus specifically on the ${logoCorner} logo placement zone (roughly the upper 25% of the frame in the ${logoCorner} area where the "5 Abad Jakarta" logo lockup sits), as well as overall background busyness if used full-bleed:
1. recommendedLogoVariant:
   - Choose "color" if the ${logoCorner} logo zone is bright, light, daylight sky, white/pastel wall, or high-luminance where dark ink (#0C121D) typography + full-colour 5-finger emblem reads crisply.
   - Choose "white" if the ${logoCorner} logo zone is dark, night sky, deep shadow, dark architecture, or low-luminance where the pure white logo is required for clear contrast.
2. isTooBusy:
   - Set true if the ${logoCorner} logo placement area (or background behind text) has high visual clutter, complex edges, fireworks, dense foliage, signage/text, faces, or harsh mixed light/dark patches that compromise logo legibility on a full-bleed photo.
   - Set false if the ${logoCorner} zone is relatively clean, smooth, or uncluttered.
3. suggestion:
   - Write 1 concise, helpful sentence in ${suggestionLang} explaining the luminance/clutter in the logo corner. If isTooBusy is true, explicitly recommend switching to the Hand Silhouette Mask (H2) layout so the photo sits cleanly inside the 5-finger silhouette.`;

    const response = await generateCampaignContent({
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: visionPrompt,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a Senior Brand Art Director evaluating photo luminance and clutter for logo legibility. Output strict JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedLogoVariant: {
              type: Type.STRING,
              description: 'Must be either "color" or "white".',
            },
            isTooBusy: {
              type: Type.BOOLEAN,
              description: 'True if the logo placement corner has heavy visual clutter or mixed contrast.',
            },
            suggestion: {
              type: Type.STRING,
              description: 'Concise actionable layout and contrast guidance.',
            },
          },
          required: ['recommendedLogoVariant', 'isTooBusy', 'suggestion'],
        },
      },
    });

    const jsonText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonText) as {
      recommendedLogoVariant?: unknown;
      isTooBusy?: unknown;
      suggestion?: unknown;
    };

    const recommendedLogoVariant: 'color' | 'white' =
      parsed.recommendedLogoVariant === 'white' ? 'white' : 'color';
    const isTooBusy = Boolean(parsed.isTooBusy);
    const defaultSuggestion = isTooBusy
      ? isEnglish
        ? 'The logo corner has busy visual detail—consider using the hand silhouette mask (H2) layout for cleaner legibility.'
        : 'Sudut penempatan logo cukup ramai—disarankan memakai tata letak foto di dalam tangan (H2) agar logo tetap terbaca bersih.'
      : isEnglish
        ? `The logo area is clear. The ${recommendedLogoVariant === 'white' ? 'white' : 'full-color'} logo gives the clearest contrast.`
        : `Area logo cukup bersih. Logo ${recommendedLogoVariant === 'white' ? 'putih' : 'berwarna'} memberikan kontras terbaik.`;

    const suggestion =
      typeof parsed.suggestion === 'string' && parsed.suggestion.trim().length > 0
        ? brandSentenceCase(parsed.suggestion.trim())
        : defaultSuggestion;

    res.json({
      recommendedLogoVariant,
      isTooBusy,
      suggestion,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal menganalisis kontras foto.';
    res.status(500).json({ error: message });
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
    app.get(/^\/assets\/(vision_wasm_[\w-]+\.wasm)$/, (req, res, next) => {
      res.vary('Accept-Encoding');
      const compressed = path.join(distDir, 'assets', req.params[0] + '.gz');
      if (req.acceptsEncodings('gzip', 'identity') !== 'gzip' || !fs.existsSync(compressed)) {
        next();
        return;
      }
      res.type('application/wasm');
      res.set('Content-Encoding', 'gzip');
      res.sendFile(compressed, { acceptRanges: false });
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan pada port ${PORT}`);
  });
}

export default app;

if (!process.env.VERCEL) void startServer();
