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

const OFFICIAL_HASHTAGS = [
  '#5AbadJakarta',
  '#KotaGlobalDanBerbudaya',
  '#SayaJakarta',
] as const;

const SERVER_ACRONYMS = new Set([
  'DKI',
  'MRT',
  'LRT',
  'KRL',
  'BRT',
  'TJ',
  'HI',
  'UMKM',
  'BUMD',
  'BUMN',
  'ASN',
  'PNS',
  'PJLP',
  'RSUD',
  'TIM',
  'GBK',
  'PRJ',
  'JIS',
  'WIB',
  'KTP',
  'RPTRA',
  'ASEAN',
  'UNESCO',
  'OOH',
]);

function sanitizeServerSentenceCase(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  if (!cleaned) return '';

  const lettersOnly = cleaned.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  let working = cleaned;
  if (
    lettersOnly.length >= 2 &&
    lettersOnly === lettersOnly.toUpperCase() &&
    !SERVER_ACRONYMS.has(cleaned)
  ) {
    working = working.toLowerCase();
  } else {
    working = working.replace(/[A-Za-zÀ-ÖØ-öø-ÿ]{4,}/g, (word) => {
      if (
        word === word.toUpperCase() &&
        word !== word.toLowerCase() &&
        !SERVER_ACRONYMS.has(word.toUpperCase())
      ) {
        return word.toLowerCase();
      }
      return word;
    });
  }

  working = working
    .replace(/\blima\s+abad\b/gi, '5 Abad')
    .replace(/\b5\s+abad\b/gi, '5 Abad')
    .replace(/\bfive\s+centuries\b/gi, '5 Centuries')
    .replace(/\b5\s+centuries\b/gi, '5 Centuries')
    .replace(/\bjakarta\b/gi, 'Jakarta')
    .replace(/\bindonesia\b/gi, 'Indonesia')
    .replace(/\bbetawi\b/gi, 'Betawi');

  working = working.replace(
    /(^\s*[^A-Za-z0-9À-ÖØ-öø-ÿ]*|[.!?]\s+[^A-Za-z0-9À-ÖØ-öø-ÿ]*)([a-zà-öø-ÿ])/g,
    (_m, prefix: string, ch: string) => `${prefix}${ch.toUpperCase()}`,
  );

  const postLetters = working.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (postLetters.length > 0 && postLetters === postLetters.toLowerCase()) {
    working = working.replace(/[a-zà-öø-ÿ]/, (ch) => ch.toUpperCase());
  }

  return working;
}

function ensureServerHashtags(rawCaption: string): string {
  const normalized = rawCaption
    .replace(/\r\n/g, '\n')
    .replace(/\blima\s+abad\b/gi, '5 Abad')
    .replace(/\bfive\s+centuries\b/gi, '5 Centuries')
    .trim();

  if (!normalized) {
    return OFFICIAL_HASHTAGS.join(' ');
  }

  const missing = OFFICIAL_HASHTAGS.filter(
    (tag) => !new RegExp(`${tag}\\b`, 'i').test(normalized),
  );
  if (missing.length === 0) {
    return normalized;
  }
  return `${normalized}\n\n${missing.join(' ')}`;
}

async function generateFlashContentWithFallback(
  ai: GoogleGenAI,
  request: {
    contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
    config: Parameters<GoogleGenAI['models']['generateContent']>[0]['config'];
  },
) {
  try {
    return await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: request.contents,
      config: request.config,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/404|NOT_FOUND|not found|unsupported model/i.test(msg)) {
      return await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: request.contents,
        config: {
          ...request.config,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
    }
    throw err;
  }
}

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

    const ai = getGeminiClient();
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
3. caption: Engaging 2 to 3 short paragraphs for a social media post tailored to the visual character, era, and topic in ${targetLanguageLabel}. End the caption with these exact official hashtags: #5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta`;

    const response = await generateFlashContentWithFallback(ai, {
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
    const caption = ensureServerHashtags(rawCaption);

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

    const ai = getGeminiClient();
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
5. caption: If non-empty, translate paragraphs naturally into ${targetName} while preserving paragraph breaks and ending with exact official hashtags: #5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta`;

    const response = await generateFlashContentWithFallback(ai, {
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
      ? ensureServerHashtags(typeof parsed.caption === 'string' ? parsed.caption : captionIn)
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

    const ai = getGeminiClient();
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

    const response = await generateFlashContentWithFallback(ai, {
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
        ? 'The logo corner has busy visual detail—consider using the Hand Silhouette Mask (H2) layout for cleaner legibility.'
        : 'Sudut penempatan logo cukup ramai—disarankan memakai tata letak Foto di dalam tangan (H2) agar logo tetap terbaca bersih.'
      : isEnglish
        ? `Clean logo area detected; ${recommendedLogoVariant === 'white' ? 'white' : 'full-color'} logo variant selected for optimal contrast.`
        : `Area logo terdeteksi bersih; varian logo ${recommendedLogoVariant === 'white' ? 'putih' : 'berwarna'} dipilih otomatis agar kontras optimal.`;

    const suggestion =
      typeof parsed.suggestion === 'string' && parsed.suggestion.trim().length > 0
        ? parsed.suggestion.trim()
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
