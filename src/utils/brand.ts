export const BRAND_ACRONYMS = new Set([
  'DKI', 'MRT', 'LRT', 'KRL', 'BRT', 'TJ', 'HI', 'UMKM', 'BUMD', 'BUMN',
  'ASN', 'PNS', 'PJLP', 'RSUD', 'TIM', 'GBK', 'PRJ', 'JIS', 'WIB', 'KTP',
  'RPTRA', 'ASEAN', 'UNESCO', 'OOH',
]);

export function normalizeBrandNumeral(text: string): string {
  return text
    .replace(/\b(?:lima|5)\s+abad\b/gi, '5 Abad')
    .replace(/\b(?:five|5)\s+centuries\b/gi, '5 Centuries');
}

// Multiword place names and the campaign name retain their official spelling.
const brandNames = [
  '5 Abad', '5 Centuries', 'Kota Tua', 'Bundaran HI', 'Kepulauan Seribu',
  'Dinas Kebudayaan DKI Jakarta', 'Jaya Raya', 'Jakarta', 'Betawi', 'Indonesia', 'Monas', 'Batavia',
  'Jayakarta', 'Sunda Kelapa', 'TransJakarta',
];
const spelling = new Map(brandNames.map((name) => [name.toLowerCase(), name]));
const copyToken = new RegExp(
  'https?://\\S+|[#@][\\p{L}\\p{N}_]+|\\b(?:' + brandNames.join('|') + ')\\b|[\\p{L}\\p{M}]+',
  'giu',
);
const titleConnector = /^(?:a|an|and|as|at|by|for|from|in|of|on|the|to|with|dan|dari|di|ke|pada|untuk|yang)$/i;

function isIdentifier(token: string): boolean {
  return /^(?:[#@]|https?:\/\/)/i.test(token);
}

function isAcronym(token: string): boolean {
  // Lowercase “tim” (team) and “hi” (a greeting) can be ordinary words.
  const upper = token.toUpperCase();
  if (upper === 'TIM' || upper === 'HI') return token === upper;
  return BRAND_ACRONYMS.has(upper);
}

function normalizeSentence(sentence: string, startsSentence: boolean): string {
  const tokens = sentence.match(copyToken) ?? [];
  const ordinary = tokens.filter((token) => !isIdentifier(token) && !spelling.has(token.toLowerCase()) && !isAcronym(token));
  const titleCase = ordinary.length > 1 && ordinary.every((token) => /^\p{Lu}/u.test(token) || titleConnector.test(token));
  let firstWord = startsSentence;

  return sentence.replace(copyToken, (token: string) => {
    if (isIdentifier(token)) return token;
    const isFirst = firstWord;
    firstWord = false;
    const official = spelling.get(token.toLowerCase());
    if (official) return official;
    if (isAcronym(token)) return token.toUpperCase();

    // Keep mixed-case names in ordinary prose. Normalize shouting and title-case headings.
    const word = token === token.toUpperCase() || titleCase ? token.toLowerCase() : token;
    return isFirst ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
}

export function brandSentenceCase(text: string, options?: { isMiddleFragment?: boolean }): string {
  const copy = normalizeBrandNumeral(text.replace(/\r\n?/g, '\n'))
    .split('\n')
    .map((line) => line.trim().replace(/[ \t]+/g, ' '))
    .join('\n')
    .trim();
  // A single line break can be a deliberate wrap in a canvas headline.
  // A blank line or sentence-ending punctuation starts a new sentence.
  return copy.split(/((?<=[.!?])\s+|\n{2,})/u).map((part, index) =>
    index % 2 ? part : normalizeSentence(part, index > 0 || !options?.isMiddleFragment),
  ).join('');
}
