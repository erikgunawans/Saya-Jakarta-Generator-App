import { brandSentenceCase } from './brand.ts';

export const OFFICIAL_CAMPAIGN_HASHTAGS = [
  '#5AbadJakarta',
  '#KotaGlobalDanBerbudaya',
  '#SayaJakarta',
] as const;

const officialTags = new Set(OFFICIAL_CAMPAIGN_HASHTAGS.map((tag) => tag.toLowerCase()));

export function ensureOfficialHashtags(rawCaption: string): string {
  const prose = rawCaption
    .replace(/#[\p{L}\p{M}\p{N}_]+/gu, (tag) => officialTags.has(tag.toLowerCase()) ? '' : tag)
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
  const tags = OFFICIAL_CAMPAIGN_HASHTAGS.join(' ');
  return prose ? `${brandSentenceCase(prose)}\n\n${tags}` : tags;
}
