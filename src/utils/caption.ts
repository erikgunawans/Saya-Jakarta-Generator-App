import { WORD_LIMIT } from '../templates';
import { BRAND_ACRONYMS, brandSentenceCase } from './brand';

export { normalizeBrandNumeral as normalizeLimaAbadNumeral } from './brand';
export { OFFICIAL_CAMPAIGN_HASHTAGS, ensureOfficialHashtags } from './campaignHashtags';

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

  const rawLetters = whitespaceCleaned.replace(/[^\p{L}]/gu, '');
  const hadSpelledLimaAbad = /\b(?:lima\s+abad|five\s+centuries)\b/i.test(whitespaceCleaned);
  const hadAllCaps = (whitespaceCleaned.match(/\p{L}{2,}/gu) ?? []).some(
    (word) => word === word.toUpperCase() && !BRAND_ACRONYMS.has(word),
  );
  const hadAllLowercase = !isMiddleFragment && rawLetters.length > 0 &&
    rawLetters === rawLetters.toLowerCase();
  const working = brandSentenceCase(whitespaceCleaned, { isMiddleFragment });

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
