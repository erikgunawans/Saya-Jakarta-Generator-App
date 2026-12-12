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
  return cleaned;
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
