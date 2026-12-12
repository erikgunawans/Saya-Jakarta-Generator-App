import { PhotoFilterId } from '../templates';

interface CachedGradedEntry {
  width: number;
  height: number;
  origData: Uint8ClampedArray;
  gradedByFilter: Partial<Record<PhotoFilterId, Uint8ClampedArray>>;
  canvasByKey: Map<string, HTMLCanvasElement>;
}

const imageFilterCache = new WeakMap<HTMLImageElement, CachedGradedEntry>();

function clampByte(value: number): number {
  return value <= 0 ? 0 : value >= 255 ? 255 : (value + 0.5) | 0;
}

/**
 * Smooth S-curve contrast LUT centered around midtone pivot.
 * strength > 1 increases midtone contrast while rolling off shadows/highlights smoothly.
 */
function buildSCurveLut(
  strength: number,
  blackLift = 0,
  whitePoint = 255,
  gamma = 1,
): Uint8Array {
  const lut = new Uint8Array(256);
  const range = Math.max(1, whitePoint - blackLift);

  for (let i = 0; i < 256; i++) {
    let x = i / 255;
    if (gamma !== 1) {
      x = Math.pow(x, gamma);
    }

    // Smooth logistic/cosine-like S-curve via normalized rational sigmoid
    let curved: number;
    if (strength === 1) {
      curved = x;
    } else if (x <= 0) {
      curved = 0;
    } else if (x >= 1) {
      curved = 1;
    } else {
      const a = Math.pow(x, strength);
      const b = Math.pow(1 - x, strength);
      curved = a / (a + b);
    }

    lut[i] = clampByte(blackLift + curved * range);
  }

  return lut;
}

const MONO_LUT = buildSCurveLut(1.24, 4, 253, 0.98);
const VINTAGE_LUMA_LUT = buildSCurveLut(1.08, 14, 247, 0.96);
const HIGH_CONTRAST_LUT = buildSCurveLut(1.34, 0, 255, 1.02);
const CINEMA_LUT = buildSCurveLut(1.18, 6, 250, 1.0);
const VIBRANT_LUT = buildSCurveLut(1.1, 0, 255, 0.94);

function gradeBuffer100(
  src: Uint8ClampedArray,
  filterId: Exclude<PhotoFilterId, 'normal'>,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);

  if (filterId === 'monochrome') {
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a === 0) continue;
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];
      // Silver-gelatin perceptual mix flattering skin tones and deepening skies
      const lum = clampByte(0.26 * r + 0.66 * g + 0.08 * b);
      const v = MONO_LUT[lum];
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = a;
    }
    return out;
  }

  if (filterId === 'warm-vintage') {
    const sat = 0.83;
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a === 0) continue;
      const r0 = VINTAGE_LUMA_LUT[src[i]];
      const g0 = VINTAGE_LUMA_LUT[src[i + 1]];
      const b0 = VINTAGE_LUMA_LUT[src[i + 2]];

      const lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      let r = lum + (r0 - lum) * sat;
      let g = lum + (g0 - lum) * sat;
      let b = lum + (b0 - lum) * sat;

      // Golden-amber highlights + warm matte cocoa shadows
      const normL = lum / 255;
      const highW = normL * normL;
      const midW = 4 * normL * (1 - normL);
      const shadW = (1 - normL) * (1 - normL);

      r += 15 * highW + 9 * midW + 6 * shadW;
      g += 7 * highW + 4 * midW + 1 * shadW;
      b += -14 * highW - 5 * midW + 2 * shadW;

      out[i] = clampByte(r);
      out[i + 1] = clampByte(g);
      out[i + 2] = clampByte(b);
      out[i + 3] = a;
    }
    return out;
  }

  if (filterId === 'high-contrast') {
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a === 0) continue;
      const r0 = HIGH_CONTRAST_LUT[src[i]];
      const g0 = HIGH_CONTRAST_LUT[src[i + 1]];
      const b0 = HIGH_CONTRAST_LUT[src[i + 2]];

      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const curSat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      // Gentle vibrance boost that avoids oversaturating already-vivid skin tones
      const boost = 1 + 0.14 * (1 - curSat);
      const lum = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;

      out[i] = clampByte(lum + (r0 - lum) * boost);
      out[i + 1] = clampByte(lum + (g0 - lum) * boost);
      out[i + 2] = clampByte(lum + (b0 - lum) * boost);
      out[i + 3] = a;
    }
    return out;
  }

  if (filterId === 'cool-cinema') {
    const sat = 0.89;
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a === 0) continue;
      const r0 = CINEMA_LUT[src[i]];
      const g0 = CINEMA_LUT[src[i + 1]];
      const b0 = CINEMA_LUT[src[i + 2]];

      const lum = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
      let r = lum + (r0 - lum) * sat;
      let g = lum + (g0 - lum) * sat;
      let b = lum + (b0 - lum) * sat;

      // Teal-slate shadows + clean neutral-warm highlights
      const normL = lum / 255;
      const shadW = (1 - normL) * (1 - normL * 0.5);
      const highW = normL * normL;

      r += -9 * shadW + 5 * highW;
      g += 3 * shadW + 2 * highW;
      b += 13 * shadW - 4 * highW;

      out[i] = clampByte(r);
      out[i + 1] = clampByte(g);
      out[i + 2] = clampByte(b);
      out[i + 3] = a;
    }
    return out;
  }

  // 'vibrant-street': Bright tropical daylight with smart skin-safe vibrance
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    if (a === 0) continue;
    const r0 = VIBRANT_LUT[src[i]];
    const g0 = VIBRANT_LUT[src[i + 1]];
    const b0 = VIBRANT_LUT[src[i + 2]];

    const maxC = Math.max(r0, g0, b0);
    const minC = Math.min(r0, g0, b0);
    const curSat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    const isWarmSkinHue = r0 > g0 && g0 > b0 && r0 - b0 > 24;
    const vibranceAmt = isWarmSkinHue ? 0.16 : 0.34;
    const boost = 1 + vibranceAmt * (1 - curSat);
    const lum = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;

    out[i] = clampByte(lum + (r0 - lum) * boost);
    out[i + 1] = clampByte(lum + (g0 - lum) * boost);
    out[i + 2] = clampByte(lum + (b0 - lum) * boost);
    out[i + 3] = a;
  }
  return out;
}

function ensureCachedEntry(img: HTMLImageElement): CachedGradedEntry | null {
  const existing = imageFilterCache.get(img);
  if (existing) return existing;

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w <= 0 || h <= 0) return null;

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = w;
  baseCanvas.height = h;
  const ctx = baseCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const origData = ctx.getImageData(0, 0, w, h).data;

  const entry: CachedGradedEntry = {
    width: w,
    height: h,
    origData,
    gradedByFilter: {},
    canvasByKey: new Map(),
  };
  imageFilterCache.set(img, entry);
  return entry;
}

/**
 * Returns a graded CanvasImageSource (or the original HTMLImageElement when filter is 'normal'
 * or intensity is 0) while preserving exact cutout alpha transparency and caching results
 * per (image, filterId, intensityPct) for zero-latency pan/zoom rendering.
 */
export function getFilteredPhotoSource(
  img: HTMLImageElement,
  filterId: PhotoFilterId = 'normal',
  intensityPct = 100,
): CanvasImageSource {
  const clampedPct = Math.max(0, Math.min(100, Math.round(intensityPct)));
  if (filterId === 'normal' || clampedPct === 0) {
    return img;
  }

  const entry = ensureCachedEntry(img);
  if (!entry) return img;

  const cacheKey = `${filterId}:${clampedPct}`;
  const cachedCanvas = entry.canvasByKey.get(cacheKey);
  if (cachedCanvas) return cachedCanvas;

  let graded100 = entry.gradedByFilter[filterId];
  if (!graded100) {
    graded100 = gradeBuffer100(entry.origData, filterId);
    entry.gradedByFilter[filterId] = graded100;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = entry.width;
  outCanvas.height = entry.height;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return img;

  const outImgData = outCtx.createImageData(entry.width, entry.height);
  if (clampedPct === 100) {
    outImgData.data.set(graded100);
  } else {
    const dst = outImgData.data;
    const orig = entry.origData;
    const t = clampedPct / 100;
    for (let i = 0; i < orig.length; i += 4) {
      const a = orig[i + 3];
      if (a === 0) continue;
      dst[i] = clampByte(orig[i] + (graded100[i] - orig[i]) * t);
      dst[i + 1] = clampByte(orig[i + 1] + (graded100[i + 1] - orig[i + 1]) * t);
      dst[i + 2] = clampByte(orig[i + 2] + (graded100[i + 2] - orig[i + 2]) * t);
      dst[i + 3] = a;
    }
  }

  outCtx.putImageData(outImgData, 0, 0);

  // Cap per-image intensity cache size to avoid unbounded memory growth during slider scrubbing
  if (entry.canvasByKey.size >= 12) {
    const oldestKey = entry.canvasByKey.keys().next().value;
    if (oldestKey) entry.canvasByKey.delete(oldestKey);
  }
  entry.canvasByKey.set(cacheKey, outCanvas);

  return outCanvas;
}
