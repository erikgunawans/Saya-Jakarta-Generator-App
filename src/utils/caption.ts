import { WORD_LIMIT } from '../templates';

export interface CaptionToken {
  text: string;
  weight: 500 | 800;
}

export interface ParsedCaption {
  cleanedMiddle: string;
  middleWords: string[];
  tokens: CaptionToken[];
  fullText: string;
  wordCount: number;
  isOverLimit: boolean;
  isEmpty: boolean;
}

export interface BrandTextGuardrailAudit {
  sanitized: string;
  hadSpelledLimaAbad: boolean;
  hadAllCaps: boolean;
  hadAllLowercase: boolean;
  wasModified: boolean;
}

const ALLOWED_UPPERCASE_ACRONYMS = new Set([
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

export const OFFICIAL_CAMPAIGN_HASHTAGS = [
  '#5AbadJakarta',
  '#KotaGlobalDanBerbudaya',
  '#SayaJakarta',
] as const;

/**
 * Ensures any generated or localized social media caption ends with the 3 official
 * 5 Abad Jakarta campaign hashtags without duplicating existing tags.
 */
export function ensureOfficialHashtags(rawCaption: string): string {
  const trimmed = rawCaption.replace(/\r\n/g, '\n').trim();
  if (!trimmed) {
    return OFFICIAL_CAMPAIGN_HASHTAGS.join(' ');
  }

  const missing = OFFICIAL_CAMPAIGN_HASHTAGS.filter(
    (tag) => !new RegExp(`${tag}\\b`, 'i').test(trimmed),
  );

  if (missing.length === 0) {
    return trimmed;
  }

  return `${trimmed}\n\n${missing.join(' ')}`;
}

/**
 * Converts spelled-out "Lima Abad" (any casing) back to the official numeral "5 Abad"
 * and "Five Centuries" back to "5 Centuries" (Pedoman Identitas Visual Sections 2.11–2.15).
 */
export function normalizeLimaAbadNumeral(text: string): string {
  return text
    .replace(/\blima\s+abad\b/gi, '5 Abad')
    .replace(/\b5\s+abad\b/gi, '5 Abad')
    .replace(/\bfive\s+centuries\b/gi, '5 Centuries')
    .replace(/\b5\s+centuries\b/gi, '5 Centuries');
}

function normalizeProperNounsAndAcronyms(text: string): string {
  return text
    .replace(/\b5\s+abad\b/gi, '5 Abad')
    .replace(/\b5\s+centuries\b/gi, '5 Centuries')
    .replace(/\bjakarta\b/gi, 'Jakarta')
    .replace(/\bindonesia\b/gi, 'Indonesia')
    .replace(/\bbetawi\b/gi, 'Betawi')
    .replace(/\b([A-Za-z]{2,6})\b/g, (word) => {
      const upper = word.toUpperCase();
      if (ALLOWED_UPPERCASE_ACRONYMS.has(upper) && word === upper) {
        return upper;
      }
      return word;
    });
}

function demoteDisallowedAllCapsWords(text: string): string {
  return text.replace(/[A-Za-zÀ-ÖØ-öø-ÿ]+/g, (word) => {
    if (word.length < 2) return word;
    const isUpper = word === word.toUpperCase() && word !== word.toLowerCase();
    if (!isUpper) return word;
    if (ALLOWED_UPPERCASE_ACRONYMS.has(word.toUpperCase())) {
      return word.toUpperCase();
    }
    // Block shouting ALL-CAPS words (>= 4 chars) inside mixed headlines
    if (word.length >= 4) {
      return word.toLowerCase();
    }
    return word;
  });
}

/**
 * Audits and sanitizes brand copy according to Pedoman Identitas Visual Sections 2.11–2.15:
 * - Enforces Sentence Case
 * - Converts spelled-out "Lima Abad" / "Five Centuries" back to numeral "5 Abad" / "5 Centuries"
 * - Blocks ALL CAPS and all-lowercase headlines
 */
export function inspectBrandTextGuardrails(
  raw: string,
  options?: { preserveLineBreaks?: boolean; isMiddleFragment?: boolean },
): BrandTextGuardrailAudit {
  const preserveLineBreaks = options?.preserveLineBreaks ?? false;
  const isMiddleFragment = options?.isMiddleFragment ?? false;

  const whitespaceCleaned = preserveLineBreaks
    ? raw
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
        .join('\n')
        .trim()
    : raw.replace(/\s+/g, ' ').trim();

  if (!whitespaceCleaned) {
    return {
      sanitized: '',
      hadSpelledLimaAbad: false,
      hadAllCaps: false,
      hadAllLowercase: false,
      wasModified: false,
    };
  }

  const hadSpelledLimaAbad = /\b(?:lima\s+abad|five\s+centuries)\b/i.test(whitespaceCleaned);
  const rawLetters = whitespaceCleaned.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');

  const isEntirelyUpper =
    rawLetters.length >= 2 &&
    rawLetters === rawLetters.toUpperCase() &&
    !ALLOWED_UPPERCASE_ACRONYMS.has(whitespaceCleaned.trim());

  const hasShoutingWord = /[A-Za-zÀ-ÖØ-öø-ÿ]{4,}/.test(whitespaceCleaned)
    ? (whitespaceCleaned.match(/[A-Za-zÀ-ÖØ-öø-ÿ]{4,}/g) ?? []).some(
        (w) =>
          w === w.toUpperCase() &&
          w !== w.toLowerCase() &&
          !ALLOWED_UPPERCASE_ACRONYMS.has(w.toUpperCase()),
      )
    : false;

  const hadAllCaps = isEntirelyUpper || hasShoutingWord;
  const hadAllLowercase =
    !isMiddleFragment &&
    rawLetters.length > 0 &&
    rawLetters === rawLetters.toLowerCase();

  let working = whitespaceCleaned;
  if (isEntirelyUpper) {
    working = working.toLowerCase();
  } else if (hasShoutingWord) {
    working = demoteDisallowedAllCapsWords(working);
  }

  working = normalizeLimaAbadNumeral(working);
  working = normalizeProperNounsAndAcronyms(working);

  if (!isMiddleFragment) {
    // Enforce Sentence Case: capitalize first letter of text (when sentence starts with a word)
    // and first letter following sentence-ending punctuation (. ! ?).
    working = working.replace(
      /(^\s*[^A-Za-z0-9À-ÖØ-öø-ÿ]*|[.!?]\s+[^A-Za-z0-9À-ÖØ-öø-ÿ]*)([a-zà-öø-ÿ])/g,
      (_match, prefix: string, ch: string) => `${prefix}${ch.toUpperCase()}`,
    );

    // Final block on all-lowercase (e.g., if headline started with a numeral like "2027 merayakan kota")
    const postLetters = working.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
    if (postLetters.length > 0 && postLetters === postLetters.toLowerCase()) {
      working = working.replace(/[a-zà-öø-ÿ]/, (ch) => ch.toUpperCase());
    }
  } else {
    // In "Saya ... Jakarta.", capitalize start of any second sentence after . ! ? if present
    working = working.replace(
      /([.!?]\s+[^A-Za-z0-9À-ÖØ-öø-ÿ]*)([a-zà-öø-ÿ])/g,
      (_match, prefix: string, ch: string) => `${prefix}${ch.toUpperCase()}`,
    );
  }

  return {
    sanitized: working,
    hadSpelledLimaAbad,
    hadAllCaps,
    hadAllLowercase,
    wasModified: working !== whitespaceCleaned,
  };
}

export function sanitizeBrandSentenceCase(
  raw: string,
  options?: { preserveLineBreaks?: boolean; isMiddleFragment?: boolean },
): string {
  return inspectBrandTextGuardrails(raw, options).sanitized;
}

export function stripCaptionMiddle(raw: string): string {
  let cleaned = raw.replace(/\s+/g, ' ').trim();
  // Strip leading "Saya " if user pasted a full sentence
  if (/^saya\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^saya\s+/i, '').trim();
  }
  // Strip trailing full stops and/or "Jakarta"
  cleaned = cleaned.replace(/[.!?]+$/g, '').trim();
  if (/(?:^|\s)jakarta$/i.test(cleaned)) {
    cleaned = cleaned.replace(/(?:^|\s)jakarta$/i, '').trim();
  }
  cleaned = cleaned.replace(/[.!?]+$/g, '').trim();

  return sanitizeBrandSentenceCase(cleaned, {
    preserveLineBreaks: false,
    isMiddleFragment: true,
  });
}

export function extractMiddleFromFullCaption(fullSentence: string): string {
  return stripCaptionMiddle(fullSentence);
}

export function parseCaption(rawMiddle: string): ParsedCaption {
  const cleanedMiddle = stripCaptionMiddle(rawMiddle);
  const middleWords = cleanedMiddle ? cleanedMiddle.split(/\s+/).filter(Boolean) : [];
  const isEmpty = middleWords.length === 0;

  const displayMiddleWords = isEmpty ? ['…'] : middleWords;
  const tokens: CaptionToken[] = [
    { text: 'Saya', weight: 800 },
    ...displayMiddleWords.map((word) => ({ text: word, weight: 500 as const })),
    { text: 'Jakarta.', weight: 800 },
  ];

  const fullText = tokens.map((t) => t.text).join(' ');
  const wordCount = 2 + middleWords.length;

  return {
    cleanedMiddle,
    middleWords,
    tokens,
    fullText,
    wordCount,
    isOverLimit: wordCount > WORD_LIMIT,
    isEmpty,
  };
}
