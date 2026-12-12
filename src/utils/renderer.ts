import {
  ABAD_CROP_SHAPES,
  ABAD_FONT_FAMILY,
  ABAD_H1_CLIP_SPLIT_RATIO,
  ABAD_H1_CUTOUT_HEIGHT_RATIO,
  ABAD_HAND_PATH,
  ABAD_HEADLINE_LINE_HEIGHT,
  ABAD_HEADLINE_MAX_LINES,
  ABAD_HEADLINE_WEIGHT,
  ABAD_LOGO_MIN_WIDTH,
  ABAD_RESONANCE,
  ABAD_SUBHEADLINE_LINE_HEIGHT,
  ABAD_SUBHEADLINE_WEIGHT,
  AbadBgKey,
  AbadCropShapeId,
  AbadHandColorKey,
  AbadLogoLang,
  AbadLogoVariant,
  AbadSizeSpec,
  AbadTemplateId,
  ColourScheme,
  FONT_FAMILY,
  LayoutTemplate,
  LOGO_ASSETS,
  PALETTE,
  PhotoFilterId,
  QUOTE_MARKS,
  RESONANCE_HAND,
  RectBox,
  TreatmentId,
  getAbadFamilyLogoSrc,
  getAbadHeadlineHexOnBand,
  getAbadHeadlineHexOnBg,
  getAbadLogoSrc,
  getAbadLogoVariantOnBackground,
  getAbadLogoVariantOnShape,
  getAbadResonanceHex,
  getContrastHex,
  getResonanceStyle,
  getSayaJakartaLogoSrc,
  resolveSchemeColors,
  toAbadSentenceCase,
} from '../templates';
import { ParsedCaption } from './caption';
import { getFilteredPhotoSource } from './photoFilters';
import { SubjectMetrics, computeSubjectMetrics } from './segmentation';

export interface MeasuredLogo {
  img: HTMLImageElement;
  fullW: number;
  fullH: number;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
}

const logoCache = new Map<string, Promise<MeasuredLogo>>();
const resonanceOutlineCache = new Map<string, Path2D[]>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat aset: ${src}`));
    img.src = src;
  });
}

export function parseSvgIntrinsicSize(
  svgText: string,
): { width: number; height: number } | null {
  try {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return null;

    const vbAttr = svgEl.getAttribute('viewBox');
    if (vbAttr) {
      const parts = vbAttr
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      if (
        parts.length === 4 &&
        parts[2] > 0 &&
        parts[3] > 0 &&
        Number.isFinite(parts[2]) &&
        Number.isFinite(parts[3])
      ) {
        return { width: parts[2], height: parts[3] };
      }
    }

    const w = parseFloat(svgEl.getAttribute('width') || '');
    const h = parseFloat(svgEl.getAttribute('height') || '');
    if (w > 0 && h > 0 && Number.isFinite(w) && Number.isFinite(h)) {
      return { width: w, height: h };
    }
    return null;
  } catch {
    return null;
  }
}

async function tryExtractSvgSize(
  src: string,
): Promise<{ width: number; height: number } | null> {
  if (!/\.svg(?:$|\?)/i.test(src) && !src.startsWith('data:image/svg+xml')) {
    return null;
  }
  try {
    const resp = await fetch(src);
    if (!resp.ok) return null;
    const svgText = await resp.text();
    return parseSvgIntrinsicSize(svgText);
  } catch {
    return null;
  }
}

export function loadMeasuredLogo(src: string): Promise<MeasuredLogo> {
  const cached = logoCache.get(src);
  if (cached) return cached;

  const promise = (async () => {
    const [img, svgSize] = await Promise.all([loadImage(src), tryExtractSvgSize(src)]);
    return measureArtworkBounds(img, svgSize);
  })().catch((err) => {
    logoCache.delete(src);
    throw err;
  });

  logoCache.set(src, promise);
  return promise;
}

export function measureArtworkBounds(
  img: HTMLImageElement,
  intrinsicSize?: { width: number; height: number } | null,
): MeasuredLogo {
  const fullW = Math.max(1, intrinsicSize?.width || img.naturalWidth || img.width || 300);
  const fullH = Math.max(1, intrinsicSize?.height || img.naturalHeight || img.height || 300);

  // Sample at up to 1024px along the longest side while preserving exact fullW:fullH aspect ratio
  const maxSampleDim = 1024;
  const sampleScale = Math.min(12, maxSampleDim / Math.max(fullW, fullH));
  const w = Math.max(1, Math.round(fullW * sampleScale));
  const h = Math.max(1, Math.round(fullH * sampleScale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { img, fullW, fullH, cropX: 0, cropY: 0, cropW: fullW, cropH: fullH };
  }

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOffset + x * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { img, fullW, fullH, cropX: 0, cropY: 0, cropW: fullW, cropH: fullH };
  }

  const scaleX = fullW / w;
  const scaleY = fullH / h;

  return {
    img,
    fullW,
    fullH,
    cropX: Math.max(0, minX * scaleX),
    cropY: Math.max(0, minY * scaleY),
    cropW: Math.max(1e-3, (maxX - minX + 1) * scaleX),
    cropH: Math.max(1e-3, (maxY - minY + 1) * scaleY),
  };
}

function drawFittedLogo(
  ctx: CanvasRenderingContext2D,
  logo: MeasuredLogo,
  box: { x: number; y: number; w: number; h: number },
  alignX: 'left' | 'center' | 'right' = 'center',
  alignY: 'top' | 'center' | 'bottom' = 'center',
): { x: number; y: number; w: number; h: number } {
  const scale = Math.min(box.w / logo.cropW, box.h / logo.cropH);
  const artDrawW = logo.cropW * scale;
  const artDrawH = logo.cropH * scale;

  let artDrawX = box.x + (box.w - artDrawW) / 2;
  if (alignX === 'left') artDrawX = box.x;
  if (alignX === 'right') artDrawX = box.x + (box.w - artDrawW);

  let artDrawY = box.y + (box.h - artDrawH) / 2;
  if (alignY === 'top') artDrawY = box.y;
  if (alignY === 'bottom') artDrawY = box.y + (box.h - artDrawH);

  // Use 5-argument drawImage so vector SVGs render directly at target canvas resolution without
  // browser 9-argument source-crop coordinate shifts, anchoring artwork bounds to exact (artDrawX, artDrawY).
  const fullDrawW = logo.fullW * scale;
  const fullDrawH = logo.fullH * scale;
  const fullDrawX = artDrawX - logo.cropX * scale;
  const fullDrawY = artDrawY - logo.cropY * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(artDrawX - 1, artDrawY - 1, artDrawW + 2, artDrawH + 2);
  ctx.clip();
  ctx.drawImage(logo.img, fullDrawX, fullDrawY, fullDrawW, fullDrawH);
  ctx.restore();

  return { x: artDrawX, y: artDrawY, w: artDrawW, h: artDrawH };
}

function drawQuoteMark(
  ctx: CanvasRenderingContext2D,
  pathData: string,
  box: { x: number; y: number; w: number; h: number },
  fillHex: string,
) {
  const scale = Math.min(box.w / QUOTE_MARKS.viewBoxW, box.h / QUOTE_MARKS.viewBoxH);
  const drawW = QUOTE_MARKS.viewBoxW * scale;
  const drawH = QUOTE_MARKS.viewBoxH * scale;
  const offsetX = box.x + (box.w - drawW) / 2;
  const offsetY = box.y + (box.h - drawH) / 2;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);
  ctx.fillStyle = fillHex;
  ctx.fill(new Path2D(pathData));
  ctx.restore();
}

export function createScaledHandPath(handBox: RectBox): Path2D {
  const sx = handBox.w / ABAD_HAND_PATH.viewBoxW;
  const sy = handBox.h / ABAD_HAND_PATH.viewBoxH;
  const matrix = new DOMMatrix([sx, 0, 0, sy, handBox.x, handBox.y]);
  const scaled = new Path2D();
  scaled.addPath(new Path2D(ABAD_HAND_PATH.d), matrix);
  return scaled;
}

function interpAlpha(aFrom: number, aTo: number): number {
  const denom = aTo - aFrom;
  if (Math.abs(denom) < 1e-6) return 0.5;
  const t = (127.5 - aFrom) / denom;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function traceAlphaContourPath(
  alpha: Uint8Array,
  w: number,
  h: number,
  originX: number,
  originY: number,
  invTraceScale: number,
): Path2D {
  const stride = w * 2;
  const nextEdge = new Map<number, number>();
  const edgeX = new Map<number, number>();
  const edgeY = new Map<number, number>();

  const setHCoord = (id: number, i: number, j: number, aLeft: number, aRight: number) => {
    if (!edgeX.has(id)) {
      edgeX.set(id, i + 0.5 + interpAlpha(aLeft, aRight));
      edgeY.set(id, j + 0.5);
    }
  };

  const setVCoord = (id: number, i: number, j: number, aTop: number, aBottom: number) => {
    if (!edgeX.has(id)) {
      edgeX.set(id, i + 0.5);
      edgeY.set(id, j + 0.5 + interpAlpha(aTop, aBottom));
    }
  };

  for (let j = 0; j < h - 1; j++) {
    const row0 = j * w;
    const row1 = (j + 1) * w;

    for (let i = 0; i < w - 1; i++) {
      const a0 = alpha[row0 + i];
      const a1 = alpha[row0 + i + 1];
      const a2 = alpha[row1 + i + 1];
      const a3 = alpha[row1 + i];

      const code =
        (a0 >= 128 ? 1 : 0) |
        (a1 >= 128 ? 2 : 0) |
        (a2 >= 128 ? 4 : 0) |
        (a3 >= 128 ? 8 : 0);

      if (code === 0 || code === 15) continue;

      const topId = j * stride + i * 2;
      const bottomId = (j + 1) * stride + i * 2;
      const leftId = j * stride + i * 2 + 1;
      const rightId = j * stride + (i + 1) * 2 + 1;

      if ((code & 1) !== ((code >> 1) & 1)) setHCoord(topId, i, j, a0, a1);
      if (((code >> 3) & 1) !== ((code >> 2) & 1)) setHCoord(bottomId, i, j + 1, a3, a2);
      if ((code & 1) !== ((code >> 3) & 1)) setVCoord(leftId, i, j, a0, a3);
      if (((code >> 1) & 1) !== ((code >> 2) & 1)) setVCoord(rightId, i + 1, j, a1, a2);

      switch (code) {
        case 1:
          nextEdge.set(leftId, topId);
          break;
        case 2:
          nextEdge.set(topId, rightId);
          break;
        case 3:
          nextEdge.set(leftId, rightId);
          break;
        case 4:
          nextEdge.set(rightId, bottomId);
          break;
        case 5: {
          if (a0 + a1 + a2 + a3 >= 512) {
            nextEdge.set(leftId, bottomId);
            nextEdge.set(rightId, topId);
          } else {
            nextEdge.set(leftId, topId);
            nextEdge.set(rightId, bottomId);
          }
          break;
        }
        case 6:
          nextEdge.set(topId, bottomId);
          break;
        case 7:
          nextEdge.set(leftId, bottomId);
          break;
        case 8:
          nextEdge.set(bottomId, leftId);
          break;
        case 9:
          nextEdge.set(bottomId, topId);
          break;
        case 10: {
          if (a0 + a1 + a2 + a3 >= 512) {
            nextEdge.set(topId, leftId);
            nextEdge.set(bottomId, rightId);
          } else {
            nextEdge.set(topId, rightId);
            nextEdge.set(bottomId, leftId);
          }
          break;
        }
        case 11:
          nextEdge.set(bottomId, rightId);
          break;
        case 12:
          nextEdge.set(rightId, leftId);
          break;
        case 13:
          nextEdge.set(rightId, topId);
          break;
        case 14:
          nextEdge.set(topId, leftId);
          break;
      }
    }
  }

  const visited = new Set<number>();
  let bestLoop: [number, number][] = [];

  for (const startId of nextEdge.keys()) {
    if (visited.has(startId)) continue;
    const loop: [number, number][] = [];
    let curr: number | undefined = startId;

    while (curr !== undefined && !visited.has(curr)) {
      visited.add(curr);
      const gx = edgeX.get(curr) ?? 0;
      const gy = edgeY.get(curr) ?? 0;
      loop.push([gx, gy]);
      curr = nextEdge.get(curr);
    }

    if (loop.length > bestLoop.length) {
      bestLoop = loop;
    }
  }

  const outPath = new Path2D();
  if (bestLoop.length < 3) {
    return outPath;
  }

  // Two gentle Laplacian smoothing passes to remove 8-bit alpha quantization ripple
  let pts = bestLoop;
  for (let pass = 0; pass < 2; pass++) {
    const n = pts.length;
    const smoothed: [number, number][] = new Array(n);
    for (let k = 0; k < n; k++) {
      const prev = pts[(k - 1 + n) % n];
      const cur = pts[k];
      const nxt = pts[(k + 1) % n];
      smoothed[k] = [
        0.25 * prev[0] + 0.5 * cur[0] + 0.25 * nxt[0],
        0.25 * prev[1] + 0.5 * cur[1] + 0.25 * nxt[1],
      ];
    }
    pts = smoothed;
  }

  for (let k = 0; k < pts.length; k++) {
    const cx = originX + pts[k][0] * invTraceScale;
    const cy = originY + pts[k][1] * invTraceScale;
    if (k === 0) {
      outPath.moveTo(cx, cy);
    } else {
      outPath.lineTo(cx, cy);
    }
  }
  outPath.closePath();
  return outPath;
}

/**
 * Shared resonance-line builder used by both "5 Abad Jakarta" and "Saya … Jakarta".
 * Strokes (+ fills) the hand path with lineWidth = 2 * offset (round joins) on an offscreen
 * canvas for n = 1..5 and traces the outer edge of each result into a smooth Path2D.
 */
export function buildResonanceOutlines(handBox: RectBox, stepOffsetPx: number): Path2D[] {
  const cacheKey = `${handBox.x.toFixed(2)},${handBox.y.toFixed(2)},${handBox.w.toFixed(2)},${handBox.h.toFixed(2)},${stepOffsetPx.toFixed(2)}`;
  const cached = resonanceOutlineCache.get(cacheKey);
  if (cached) return cached;

  const count = ABAD_RESONANCE.count;
  const maxOffset = count * stepOffsetPx;
  const pad = Math.ceil(maxOffset + 18);
  const originX = Math.floor(handBox.x - pad);
  const originY = Math.floor(handBox.y - pad);
  const fullW = Math.ceil(handBox.w + pad * 2);
  const fullH = Math.ceil(handBox.h + pad * 2);

  const traceScale = 0.5;
  const invTraceScale = 1 / traceScale;
  const w = Math.max(8, Math.ceil(fullW * traceScale));
  const h = Math.max(8, Math.ceil(fullH * traceScale));

  const offCanvas = document.createElement('canvas');
  offCanvas.width = w;
  offCanvas.height = h;
  const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
  if (!offCtx) {
    return [];
  }

  const handPath = createScaledHandPath(handBox);
  const alphaBuf = new Uint8Array(w * h);
  const outlines: Path2D[] = [];

  for (let n = 1; n <= count; n++) {
    const offset = n * stepOffsetPx;
    offCtx.clearRect(0, 0, w, h);
    offCtx.save();
    offCtx.scale(traceScale, traceScale);
    offCtx.translate(-originX, -originY);
    offCtx.fillStyle = '#000000';
    offCtx.strokeStyle = '#000000';
    offCtx.lineJoin = 'round';
    offCtx.lineCap = 'round';
    offCtx.lineWidth = 2 * offset;
    offCtx.fill(handPath);
    offCtx.stroke(handPath);
    offCtx.restore();

    const { data } = offCtx.getImageData(0, 0, w, h);
    for (let p = 0, q = 3; p < w * h; p++, q += 4) {
      alphaBuf[p] = data[q];
    }

    outlines.push(traceAlphaContourPath(alphaBuf, w, h, originX, originY, invTraceScale));
  }

  resonanceOutlineCache.set(cacheKey, outlines);
  return outlines;
}

function drawResonanceLines(
  ctx: CanvasRenderingContext2D,
  layout: LayoutTemplate,
  quotePanelBg: Parameters<typeof getResonanceStyle>[0],
) {
  const style = getResonanceStyle(quotePanelBg);
  const { quotePanel, resonance } = layout;
  const s = resonance.width / RESONANCE_HAND.viewBoxW;
  const originX = resonance.cx - (RESONANCE_HAND.viewBoxW * s) / 2;
  const originY = resonance.cy - (RESONANCE_HAND.viewBoxH * s) / 2;

  // Map the inner hand box inside RESONANCE_HAND (460, 487, 873, 1058) and reuse buildResonanceOutlines
  const handBox: RectBox = {
    x: originX + 460 * s,
    y: originY + 487 * s,
    w: 873 * s,
    h: 1058 * s,
  };
  const stepOffset = 86 * s;
  const innerHandPath = createScaledHandPath(handBox);
  const outlines = buildResonanceOutlines(handBox, stepOffset);

  ctx.save();
  ctx.beginPath();
  ctx.rect(quotePanel.x, quotePanel.y, quotePanel.w, quotePanel.h);
  ctx.clip();

  ctx.strokeStyle = style.color;
  ctx.globalAlpha = style.opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.6;

  ctx.stroke(innerHandPath);
  for (const outline of outlines) {
    ctx.stroke(outline);
  }

  ctx.restore();
}

interface CaptionLine {
  tokens: { text: string; weight: 500 | 800; width: number }[];
}

function layoutCaptionLines(
  ctx: CanvasRenderingContext2D,
  caption: ParsedCaption,
  boxW: number,
  boxH: number,
  maxSize: number,
  minSize: number,
): { fontSize: number; lineHeight: number; lines: CaptionLine[] } {
  for (let size = maxSize; size >= minSize; size -= 2) {
    const lineHeight = size * 1.18;
    const lines: CaptionLine[] = [];
    let currentLine: CaptionLine['tokens'] = [];
    let currentWidth = 0;

    ctx.font = `500 ${size}px ${FONT_FAMILY}`;
    const spaceWidth = ctx.measureText(' ').width;

    for (const token of caption.tokens) {
      ctx.font = `${token.weight} ${size}px ${FONT_FAMILY}`;
      const tokenWidth = ctx.measureText(token.text).width;

      if (currentLine.length === 0) {
        currentLine.push({ text: token.text, weight: token.weight, width: tokenWidth });
        currentWidth = tokenWidth;
      } else if (currentWidth + spaceWidth + tokenWidth <= boxW) {
        currentLine.push({ text: token.text, weight: token.weight, width: tokenWidth });
        currentWidth += spaceWidth + tokenWidth;
      } else {
        lines.push({ tokens: currentLine });
        currentLine = [{ text: token.text, weight: token.weight, width: tokenWidth }];
        currentWidth = tokenWidth;
      }
    }

    if (currentLine.length > 0) {
      lines.push({ tokens: currentLine });
    }

    const totalHeight = lines.length * lineHeight;
    if (totalHeight <= boxH || size === minSize) {
      return { fontSize: size, lineHeight, lines };
    }
  }

  return { fontSize: minSize, lineHeight: minSize * 1.18, lines: [] };
}

export interface RenderParams {
  layout: LayoutTemplate;
  scheme: ColourScheme;
  treatment: TreatmentId;
  caption: ParsedCaption;
  originalPhoto: HTMLImageElement | null;
  cutoutPhoto: HTMLImageElement | null;
  cutoutMetrics: SubjectMetrics | null;
  institutionLogo: MeasuredLogo | null;
  photoOffsetX: number;
  photoOffsetY: number;
  photoScale: number; // 0.5 to 2.0
  photoFilter?: PhotoFilterId;
  photoFilterIntensity?: number; // 0 to 100
  exportScale?: number; // 1 for preview/1x, 2 for 2x export
}

export async function ensureFontsLoaded(): Promise<void> {
  await document.fonts.ready;
  await Promise.all([
    document.fonts.load(`500 48px "Plus Jakarta Sans"`),
    document.fonts.load(`800 48px "Plus Jakarta Sans"`),
    document.fonts.load(`500 26px "Familjen Grotesk"`),
    document.fonts.load(`700 68px "Familjen Grotesk"`),
  ]);
  await document.fonts.ready;
}

export async function renderCampaignCanvas(
  canvas: HTMLCanvasElement,
  params: RenderParams,
): Promise<void> {
  const {
    layout,
    scheme,
    treatment,
    caption,
    originalPhoto,
    cutoutPhoto,
    cutoutMetrics,
    institutionLogo,
    photoOffsetX,
    photoOffsetY,
    photoScale,
    photoFilter = 'normal',
    photoFilterIntensity = 100,
    exportScale = 1,
  } = params;

  await ensureFontsLoaded();

  const colors = resolveSchemeColors(layout, scheme);
  const textHex = getContrastHex(colors.quotePanelBg);
  const abadCenterX = layout.abad.x + layout.abad.w / 2;
  const abadInPhotoPanel =
    !layout.isSingleBackground &&
    abadCenterX >= layout.photoPanel.x &&
    abadCenterX <= layout.photoPanel.x + layout.photoPanel.w;
  const abadBg = abadInPhotoPanel ? colors.photoPanelBg : colors.quotePanelBg;
  const abadSrc = getAbadLogoSrc(abadBg);
  const sjSrc = getSayaJakartaLogoSrc(colors.quotePanelBg);

  const [crestLogo, abadLogo, sjLogo] = await Promise.all([
    loadMeasuredLogo(LOGO_ASSETS.crest),
    loadMeasuredLogo(abadSrc),
    loadMeasuredLogo(sjSrc),
  ]);

  canvas.width = Math.round(layout.width * exportScale);
  canvas.height = Math.round(layout.height * exportScale);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(exportScale, exportScale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Panels
  if (layout.isSingleBackground) {
    ctx.fillStyle = PALETTE[colors.quotePanelBg];
    ctx.fillRect(0, 0, layout.width, layout.height);
  } else {
    ctx.fillStyle = PALETTE[colors.photoPanelBg];
    ctx.fillRect(layout.photoPanel.x, layout.photoPanel.y, layout.photoPanel.w, layout.photoPanel.h);

    ctx.fillStyle = PALETTE[colors.quotePanelBg];
    ctx.fillRect(layout.quotePanel.x, layout.quotePanel.y, layout.quotePanel.w, layout.quotePanel.h);
  }

  // 2. Resonance lines over quote panel
  drawResonanceLines(ctx, layout, colors.quotePanelBg);

  // 3. Circle
  ctx.fillStyle = PALETTE[colors.circleColor];
  ctx.beginPath();
  ctx.arc(layout.circle.cx, layout.circle.cy, layout.circle.r, 0, Math.PI * 2);
  ctx.fill();

  // 4. Photo
  const activePhoto =
    treatment === 'C' ? originalPhoto : cutoutPhoto ?? originalPhoto;

  if (activePhoto && activePhoto.naturalWidth > 0 && activePhoto.naturalHeight > 0) {
    const { cx, cy, r } = layout.circle;
    const imgW = activePhoto.naturalWidth;
    const imgH = activePhoto.naturalHeight;
    const gradedPhoto = getFilteredPhotoSource(activePhoto, photoFilter, photoFilterIntensity);

    ctx.save();

    if (treatment === 'A') {
      const metrics = cutoutMetrics ?? computeSubjectMetrics(activePhoto);
      let baseScale = (2.18 * r) / metrics.height;

      // Enlarge if subject touches left/right edge of source photo until edge clears circle
      if (metrics.touchesLeftEdge) {
        const minScaleLeft = r / Math.max(1, metrics.headCenterX);
        if (baseScale < minScaleLeft) baseScale = minScaleLeft;
      }
      if (metrics.touchesRightEdge) {
        const minScaleRight = r / Math.max(1, imgW - metrics.headCenterX);
        if (baseScale < minScaleRight) baseScale = minScaleRight;
      }

      const targetMaskTopY = cy - r - 0.18 * r;
      const baseDrawY = targetMaskTopY - metrics.top * baseScale;
      const anchorImgX = metrics.headCenterX;
      const anchorImgY = (cy - baseDrawY) / baseScale;

      const scale = baseScale * photoScale;
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = cx - anchorImgX * scale + photoOffsetX;
      const drawY = cy - anchorImgY * scale + photoOffsetY;

      // Clip to union of circle AND upper pop-out region above y = cy - 0.22 * r (bounded horizontally by circle tangents)
      const clipPath = new Path2D();
      clipPath.arc(cx, cy, r, 0, Math.PI * 2, false);
      const topCutoffY = cy - 0.22 * r;
      if (topCutoffY > layout.photoPanel.y) {
        const popLeft = Math.max(layout.photoPanel.x, cx - r);
        const popRight = Math.min(layout.photoPanel.x + layout.photoPanel.w, cx + r);
        if (popRight > popLeft) {
          clipPath.rect(
            popLeft,
            layout.photoPanel.y,
            popRight - popLeft,
            topCutoffY - layout.photoPanel.y,
          );
        }
      }
      ctx.clip(clipPath, 'nonzero');
      ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
    } else if (treatment === 'B') {
      const metrics = cutoutMetrics ?? computeSubjectMetrics(activePhoto);
      const targetW = 0.9 * r;
      const targetH = 2.0 * r;
      const baseScale = Math.min(targetW / metrics.width, targetH / metrics.height);
      const scale = baseScale * photoScale;

      const subjCenterX = (metrics.left + metrics.right) / 2;
      const subjCenterY = (metrics.top + metrics.bottom) / 2;
      const anchorCenterY = cy - 0.075 * r;

      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = cx - subjCenterX * scale + photoOffsetX;
      const drawY = anchorCenterY - subjCenterY * scale + photoOffsetY;

      // No clipping in Treatment B
      ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
    } else {
      // Treatment C: Cover-fit to circle and clip to circle
      const baseScale = Math.max((2 * r) / imgW, (2 * r) / imgH);
      const scale = baseScale * photoScale;
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = cx - drawW / 2 + photoOffsetX;
      const drawY = cy - drawH / 2 + photoOffsetY;

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
    }

    ctx.restore();
  }

  // 5. Crest (top-left corner) + Optional Institution Logo + 5 Abad Logo (top-right corner)
  const crestBoxDrawn = drawFittedLogo(ctx, crestLogo, layout.crest, 'left', 'top');
  if (institutionLogo) {
    const instGap = Math.round(crestBoxDrawn.h * 0.28);
    const instScale = crestBoxDrawn.h / institutionLogo.cropH;
    const instDrawW = institutionLogo.cropW * instScale;
    drawFittedLogo(
      ctx,
      institutionLogo,
      {
        x: crestBoxDrawn.x + crestBoxDrawn.w + instGap,
        y: crestBoxDrawn.y,
        w: instDrawW,
        h: crestBoxDrawn.h,
      },
      'left',
      'top',
    );
  }
  drawFittedLogo(ctx, abadLogo, layout.abad, 'right', 'top');

  // 6. Quote marks, caption, dash, Saya-Jakarta logo
  const quoteMarkHex = PALETTE[colors.quoteMarksColor];
  drawQuoteMark(ctx, QUOTE_MARKS.openPath, layout.openQuote, quoteMarkHex);
  drawQuoteMark(ctx, QUOTE_MARKS.closePath, layout.closeQuote, quoteMarkHex);

  const { fontSize, lineHeight, lines } = layoutCaptionLines(
    ctx,
    caption,
    layout.caption.w,
    layout.caption.h,
    layout.caption.maxSize,
    layout.caption.minSize,
  );

  const blockHeight = lines.length * lineHeight;
  const startY = layout.caption.y + (layout.caption.h - blockHeight) / 2;

  ctx.fillStyle = textHex;
  ctx.textBaseline = 'top';

  lines.forEach((line, lineIdx) => {
    ctx.font = `500 ${fontSize}px ${FONT_FAMILY}`;
    const spaceW = ctx.measureText(' ').width;
    let cursorX = layout.caption.x;
    const lineY = startY + lineIdx * lineHeight + (lineHeight - fontSize) / 2;

    line.tokens.forEach((tok, tokIdx) => {
      ctx.font = `${tok.weight} ${fontSize}px ${FONT_FAMILY}`;
      ctx.fillText(tok.text, cursorX, lineY);
      cursorX += tok.width + (tokIdx < line.tokens.length - 1 ? spaceW : 0);
    });
  });

  // Dash
  ctx.fillStyle = textHex;
  ctx.fillRect(layout.dash.x, layout.dash.y, layout.dash.w, layout.dash.h);

  // Saya-Jakarta logo (top-left anchored so first line "Saya•••" centers vertically with dash)
  drawFittedLogo(ctx, sjLogo, layout.sjLogo, 'left', 'top');

  ctx.restore();
}

// ============================================================================
// SECOND FAMILY RENDERER: "5 Abad Jakarta" (H1, H2, H3)
// ============================================================================

export interface AbadRenderParams {
  templateId: AbadTemplateId;
  sizeSpec: AbadSizeSpec;
  background: AbadBgKey;
  handColor: AbadHandColorKey;
  resonanceEnabled: boolean;
  cropShape: AbadCropShapeId;
  logoLang: AbadLogoLang;
  headline: string;
  subheadline: string;
  originalPhoto: HTMLImageElement | null;
  cutoutPhoto: HTMLImageElement | null;
  cutoutMetrics: SubjectMetrics | null;
  photoOffsetX: number;
  photoOffsetY: number;
  photoScale: number;
  photoFilter?: PhotoFilterId;
  photoFilterIntensity?: number;
  exportScale?: number;
}

export interface AbadRenderResult {
  headlineFits: boolean;
  headlineLines: string[];
  headlineFontSize: number;
  subheadlineFits: boolean;
  subheadlineLines: string[];
}

function wrapWordsToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): { lines: string[]; hasOverflowingWord: boolean } {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  let hasOverflowingWord = false;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = '';
    for (const word of words) {
      if (ctx.measureText(word).width > maxWidth) {
        hasOverflowingWord = true;
      }
      if (!current) {
        current = word;
      } else {
        const candidate = `${current} ${word}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          lines.push(current);
          current = word;
        }
      }
    }
    if (current) {
      lines.push(current);
    }
  }

  return { lines, hasOverflowingWord };
}

function fitAbadHeadline(
  ctx: CanvasRenderingContext2D,
  normalizedHeadline: string,
  spec: AbadSizeSpec,
): { lines: string[]; fontSize: number; fits: boolean } {
  const { maxSize, minSize, w, y } = spec.headline;
  const maxBottom = spec.height - spec.margin;

  if (!normalizedHeadline) {
    return { lines: [], fontSize: maxSize, fits: true };
  }

  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${ABAD_HEADLINE_WEIGHT} ${size}px ${ABAD_FONT_FAMILY}`;
    const { lines, hasOverflowingWord } = wrapWordsToWidth(ctx, normalizedHeadline, w);
    const totalBottom = y + lines.length * size * ABAD_HEADLINE_LINE_HEIGHT;
    const fits =
      lines.length <= ABAD_HEADLINE_MAX_LINES &&
      !hasOverflowingWord &&
      totalBottom <= maxBottom + 0.5;

    if (fits) {
      return { lines, fontSize: size, fits: true };
    }
    if (size - 2 < minSize) {
      return { lines, fontSize: size, fits: false };
    }
  }

  return { lines: [], fontSize: minSize, fits: true };
}

function sampleRegionIsLight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  exportScale: number,
): boolean {
  const px = Math.max(0, Math.round(x * exportScale));
  const py = Math.max(0, Math.round(y * exportScale));
  const pw = Math.max(1, Math.min(ctx.canvas.width - px, Math.round(w * exportScale)));
  const ph = Math.max(1, Math.min(ctx.canvas.height - py, Math.round(h * exportScale)));

  const { data } = ctx.getImageData(px, py, pw, ph);
  let sumLum = 0;
  let count = 0;
  const step = 16; // sample every 4th pixel

  for (let i = 0; i < data.length; i += step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    sumLum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    count++;
  }

  if (count === 0) return true;
  return sumLum / count >= 0.52;
}

function drawAbadLogoWithMinWidth(
  ctx: CanvasRenderingContext2D,
  logo: MeasuredLogo,
  x: number,
  y: number,
  targetHeight: number,
  minWidth: number,
) {
  let scale = targetHeight / logo.cropH;
  if (logo.cropW * scale < minWidth) {
    scale = minWidth / logo.cropW;
  }
  const drawW = logo.cropW * scale;
  const drawH = logo.cropH * scale;
  drawFittedLogo(ctx, logo, { x, y, w: drawW, h: drawH }, 'left', 'top');
}

export async function renderAbadCanvas(
  canvas: HTMLCanvasElement,
  params: AbadRenderParams,
): Promise<AbadRenderResult> {
  const {
    templateId,
    sizeSpec,
    background,
    handColor,
    resonanceEnabled,
    cropShape,
    logoLang,
    headline,
    subheadline,
    originalPhoto,
    cutoutPhoto,
    cutoutMetrics,
    photoOffsetX,
    photoOffsetY,
    photoScale,
    photoFilter = 'normal',
    photoFilterIntensity = 100,
    exportScale = 1,
  } = params;

  await ensureFontsLoaded();

  canvas.width = Math.round(sizeSpec.width * exportScale);
  canvas.height = Math.round(sizeSpec.height * exportScale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      headlineFits: true,
      headlineLines: [],
      headlineFontSize: sizeSpec.headline.maxSize,
      subheadlineFits: true,
      subheadlineLines: [],
    };
  }

  ctx.save();
  ctx.scale(exportScale, exportScale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Base background (strictly white #FFFFFF or ink #0C121D)
  ctx.fillStyle = PALETTE[background];
  ctx.fillRect(0, 0, sizeSpec.width, sizeSpec.height);

  const handHex = PALETTE[handColor];
  const minLogoW = ABAD_LOGO_MIN_WIDTH[logoLang];

  if (templateId === 'H1' || templateId === 'H2') {
    const handPath = createScaledHandPath(sizeSpec.handBox);

    // 2. Optional resonance lines behind the hand (never over a photo or without the hand)
    if (resonanceEnabled) {
      const widthScale = sizeSpec.width / ABAD_RESONANCE.baseCanvasWidth;
      const stepOffset = ABAD_RESONANCE.baseOffsetPx * widthScale;
      const outlines = buildResonanceOutlines(sizeSpec.handBox, stepOffset);

      ctx.save();
      ctx.strokeStyle = getAbadResonanceHex(handColor, background);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = ABAD_RESONANCE.strokePx * widthScale;
      for (const outline of outlines) {
        ctx.stroke(outline);
      }
      ctx.restore();
    }

    // 3. Solid hand in chosen colour (never tiled, never transparent)
    ctx.save();
    ctx.fillStyle = handHex;
    ctx.fill(handPath);
    ctx.restore();

    // 4. Subject / Photo
    if (templateId === 'H1') {
      const activePhoto = cutoutPhoto ?? originalPhoto;
      if (activePhoto && activePhoto.naturalWidth > 0 && activePhoto.naturalHeight > 0) {
        const imgW = activePhoto.naturalWidth;
        const imgH = activePhoto.naturalHeight;
        const metrics = cutoutMetrics ?? computeSubjectMetrics(activePhoto);
        const gradedPhoto = getFilteredPhotoSource(activePhoto, photoFilter, photoFilterIntensity);

        const baseScale = (ABAD_H1_CUTOUT_HEIGHT_RATIO * sizeSpec.handBox.h) / metrics.height;
        const scale = baseScale * photoScale;
        const subjCenterX = (metrics.left + metrics.right) / 2;

        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const drawX =
          sizeSpec.handBox.x + sizeSpec.handBox.w / 2 - subjCenterX * scale + photoOffsetX;
        const drawY =
          sizeSpec.handBox.y + sizeSpec.handBox.h - metrics.bottom * scale + photoOffsetY;

        const splitY = Math.round(
          sizeSpec.handBox.y + ABAD_H1_CLIP_SPLIT_RATIO * sizeSpec.handBox.h,
        );

        // Above 55% down the hand box: draw whole cut-out
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, sizeSpec.width, splitY);
        ctx.clip();
        ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
        ctx.restore();

        // Below 55% down the hand box: clip cut-out to the hand path
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, splitY, sizeSpec.width, sizeSpec.height - splitY);
        ctx.clip();
        ctx.clip(handPath);
        ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
    } else {
      // H2: Photo cover-fitted to the hand box and clipped to the hand path (no background removal)
      if (originalPhoto && originalPhoto.naturalWidth > 0 && originalPhoto.naturalHeight > 0) {
        const imgW = originalPhoto.naturalWidth;
        const imgH = originalPhoto.naturalHeight;
        const gradedPhoto = getFilteredPhotoSource(originalPhoto, photoFilter, photoFilterIntensity);
        const baseScale = Math.max(sizeSpec.handBox.w / imgW, sizeSpec.handBox.h / imgH);
        const scale = baseScale * photoScale;
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const drawX = sizeSpec.handBox.x + (sizeSpec.handBox.w - drawW) / 2 + photoOffsetX;
        const drawY = sizeSpec.handBox.y + (sizeSpec.handBox.h - drawH) / 2 + photoOffsetY;

        ctx.save();
        ctx.clip(handPath);
        ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
    }

    // 5. Logo top-left
    const logoVariant = getAbadLogoVariantOnBackground(background);
    const logo = await loadMeasuredLogo(getAbadFamilyLogoSrc(logoVariant, logoLang));
    drawAbadLogoWithMinWidth(
      ctx,
      logo,
      sizeSpec.logo.x,
      sizeSpec.logo.y,
      sizeSpec.logo.height,
      minLogoW,
    );
  } else {
    // H3: Full-bleed photo cover-fitted to canvas + one crop shape (bottomBand or topBand)
    if (originalPhoto && originalPhoto.naturalWidth > 0 && originalPhoto.naturalHeight > 0) {
      const imgW = originalPhoto.naturalWidth;
      const imgH = originalPhoto.naturalHeight;
      const gradedPhoto = getFilteredPhotoSource(originalPhoto, photoFilter, photoFilterIntensity);
      const baseScale = Math.max(sizeSpec.width / imgW, sizeSpec.height / imgH);
      const scale = baseScale * photoScale;
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = (sizeSpec.width - drawW) / 2 + photoOffsetX;
      const drawY = (sizeSpec.height - drawH) / 2 + photoOffsetY;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
      ctx.clip();
      ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
      ctx.restore();
    }

    // Determine logo variant if bottomBand (logo sits on top-left of photo before crop shape is drawn)
    let h3LogoVariant: AbadLogoVariant;
    if (cropShape === 'topBand') {
      h3LogoVariant = getAbadLogoVariantOnShape(handColor);
    } else if (originalPhoto) {
      const approxW = Math.max(
        minLogoW,
        sizeSpec.logo.height * (logoLang === 'en' ? 2.04 : 1.79),
      );
      const isLightPhoto = sampleRegionIsLight(
        ctx,
        sizeSpec.logo.x,
        sizeSpec.logo.y,
        approxW,
        sizeSpec.logo.height,
        exportScale,
      );
      h3LogoVariant = isLightPhoto ? 'color' : 'white';
    } else {
      h3LogoVariant = getAbadLogoVariantOnBackground(background);
    }

    // Draw crop shape on top, clipped to canvas
    const shapeDef = ABAD_CROP_SHAPES.shapes[cropShape];
    const shapeScale = sizeSpec.width / ABAD_CROP_SHAPES.viewBoxW;
    const shiftY =
      shapeDef.anchor === 'top' ? 0 : sizeSpec.height - ABAD_CROP_SHAPES.viewBoxH * shapeScale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
    ctx.clip();
    ctx.translate(0, shiftY);
    ctx.scale(shapeScale, shapeScale);
    ctx.fillStyle = handHex;
    ctx.fill(new Path2D(shapeDef.d));
    ctx.restore();

    // Draw logo top-left
    const logo = await loadMeasuredLogo(getAbadFamilyLogoSrc(h3LogoVariant, logoLang));
    drawAbadLogoWithMinWidth(
      ctx,
      logo,
      sizeSpec.logo.x,
      sizeSpec.logo.y,
      sizeSpec.logo.height,
      minLogoW,
    );
  }

  // 6. Headline & Sub-headline (Familjen Grotesk, sentence case, left aligned)
  const normalizedHeadline = toAbadSentenceCase(headline);
  const normalizedSubheadline = toAbadSentenceCase(subheadline);

  let textHex: string;
  if (templateId === 'H3') {
    textHex =
      cropShape === 'bottomBand' ? getAbadHeadlineHexOnBand(handColor) : PALETTE.white;
  } else {
    textHex = getAbadHeadlineHexOnBg(background);
  }

  const headlineFit = fitAbadHeadline(ctx, normalizedHeadline, sizeSpec);

  ctx.save();
  ctx.fillStyle = textHex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (headlineFit.lines.length > 0) {
    ctx.font = `${ABAD_HEADLINE_WEIGHT} ${headlineFit.fontSize}px ${ABAD_FONT_FAMILY}`;
    const lineStep = headlineFit.fontSize * ABAD_HEADLINE_LINE_HEIGHT;
    headlineFit.lines.forEach((line, idx) => {
      ctx.fillText(line, sizeSpec.headline.x, sizeSpec.headline.y + idx * lineStep);
    });
  }

  let subheadlineLines: string[] = [];
  let subheadlineFits = true;
  if (normalizedSubheadline) {
    const subSize = sizeSpec.subheadline.size;
    ctx.font = `${ABAD_SUBHEADLINE_WEIGHT} ${subSize}px ${ABAD_FONT_FAMILY}`;
    const wrappedSub = wrapWordsToWidth(ctx, normalizedSubheadline, sizeSpec.subheadline.w);
    subheadlineLines = wrappedSub.lines;
    const subLineStep = subSize * ABAD_SUBHEADLINE_LINE_HEIGHT;
    const subBottom = sizeSpec.subheadline.y + subheadlineLines.length * subLineStep;
    subheadlineFits =
      !wrappedSub.hasOverflowingWord && subBottom <= sizeSpec.height - sizeSpec.margin + 0.5;

    subheadlineLines.forEach((line, idx) => {
      ctx.fillText(line, sizeSpec.subheadline.x, sizeSpec.subheadline.y + idx * subLineStep);
    });
  }

  ctx.restore();
  ctx.restore();

  return {
    headlineFits: headlineFit.fits,
    headlineLines: headlineFit.lines,
    headlineFontSize: headlineFit.fontSize,
    subheadlineFits,
    subheadlineLines,
  };
}
