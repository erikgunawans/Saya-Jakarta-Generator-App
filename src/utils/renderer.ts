import {
  ABAD_BODY_LINE_HEIGHT,
  ABAD_BODY_WEIGHT,
  ABAD_FONT_FAMILY,
  ABAD_H1_CLIP_SPLIT_RATIO,
  ABAD_H1_CUTOUT_HEIGHT_RATIO,
  ABAD_HAND_PATH,
  ABAD_HEADLINE_LINE_HEIGHT,
  ABAD_HEADLINE_MAX_LINES,
  ABAD_HEADLINE_WEIGHT,
  ABAD_LOGO_J_HEIGHT_VIEWBOX,
  ABAD_LOGO_MIN_WIDTH,
  ABAD_RESONANCE,
  ABAD_SUBHEADLINE_LINE_HEIGHT,
  ABAD_SUBHEADLINE_WEIGHT,
  AbadBgKey,
  AbadCropShapeId,
  AbadHandColorKey,
  AbadHandPlacementId,
  AbadHandPresetId,
  AbadHandScaleId,
  AbadLogoLang,
  AbadLogoVariant,
  AbadSizeSpec,
  AbadTemplateId,
  CoBrandingLockupId,
  CoBrandingSystemId,
  ColourScheme,
  ComputedAbadHandTransform,
  FONT_FAMILY,
  LayoutTemplate,
  LOGO_ASSETS,
  PALETTE,
  PhotoFilterId,
  QUOTE_MARKS,
  RESONANCE_HAND,
  RectBox,
  TreatmentId,
  calculateOuterMargin,
  computeAbadHandTransform,
  getAbadFamilyLogoSrc,
  getAbadHeadlineHexOnBg,
  getAbadLogoSrc,
  getAbadLogoVariantOnBackground,
  getAbadLogoVariantOnShape,
  getAbadResonanceHex,
  getContrastHex,
  getResonanceStyle,
  getSayaJakartaLogoSrc,
  resolveAbadGraphicGuardrails,
  resolveSchemeColors,
  resolveStrictAbadAccentHex,
  resolveStrictAbadBackgroundHex,
} from '../templates';
import { ParsedCaption, sanitizeBrandSentenceCase } from './caption';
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

export interface AbadLogoPlacement {
  logoBox: RectBox;
  crestBox?: RectBox;
  partnerBox?: RectBox;
  clearSpaceX: number;
  safeZoneBox: RectBox;
  minWidthPx: number;
  lang: AbadLogoLang;
  logoVariant?: AbadLogoVariant;
  logoAssetSrc?: string;
  coBrandingSystem?: CoBrandingSystemId;
  coBrandingLockup?: CoBrandingLockupId;
}

/**
 * Pedoman Identitas Visual Sections 2.4–2.10 & Chapters 4–5:
 * Computes and enforces:
 * 1. Format-specific primary logo width when defined by Chapter 4/5 deliverable presets, or
 *    minimum digital logo width: 221px (Indonesian) / 260px (English).
 * 2. 1X safe zone around all 4 sides of the logo, where X = rendered height of "J" in "Jakarta",
 *    combined with the deliverable outer margin.
 */
export function computeAbadLogoPlacement(
  logo: MeasuredLogo,
  options: {
    x: number;
    y: number;
    targetWidth?: number;
    targetHeight?: number;
    alignX?: 'left' | 'right';
    alignY?: 'top' | 'bottom';
    lang: AbadLogoLang;
    canvasWidth: number;
    canvasHeight: number;
    outerMarginOverride?: number;
    enforceDigitalMinWidth?: boolean;
  },
): AbadLogoPlacement {
  const {
    x,
    y,
    targetWidth,
    targetHeight,
    alignX = 'left',
    alignY = 'top',
    lang,
    canvasWidth,
    canvasHeight,
    outerMarginOverride,
    enforceDigitalMinWidth = true,
  } = options;

  const minWidthPx = enforceDigitalMinWidth
    ? ABAD_LOGO_MIN_WIDTH[lang]
    : Math.round(targetWidth ?? ABAD_LOGO_MIN_WIDTH[lang]);
  let scale: number;
  if (targetWidth !== undefined && targetHeight !== undefined) {
    scale = Math.min(targetWidth / logo.cropW, targetHeight / logo.cropH);
  } else if (targetWidth !== undefined) {
    scale = targetWidth / logo.cropW;
  } else if (targetHeight !== undefined) {
    scale = targetHeight / logo.cropH;
  } else {
    scale = ABAD_LOGO_MIN_WIDTH[lang] / logo.cropW;
  }

  // Enforce general digital minimum (221px ID / 260px EN) when not overridden by Chapter 4/5 grid ratio
  if (enforceDigitalMinWidth && logo.cropW * scale < ABAD_LOGO_MIN_WIDTH[lang]) {
    scale = ABAD_LOGO_MIN_WIDTH[lang] / logo.cropW;
  }

  const drawW = logo.cropW * scale;
  const drawH = logo.cropH * scale;

  // X = rendered pixel height of "J" in "Jakarta" from SVG viewBox geometry
  const clearSpaceX = ABAD_LOGO_J_HEIGHT_VIEWBOX[lang] * scale;
  const outerMargin = outerMarginOverride ?? calculateOuterMargin(canvasWidth, canvasHeight);
  const minEdgeInset = Math.max(outerMargin, clearSpaceX);

  let drawX = alignX === 'right' ? x - drawW : x;
  let drawY = alignY === 'bottom' ? y - drawH : y;

  // Clamp inside [minEdgeInset, canvasDim - minEdgeInset] so 1X safe zone & outer margin never clip
  const maxDrawX = Math.max(minEdgeInset, canvasWidth - minEdgeInset - drawW);
  const maxDrawY = Math.max(minEdgeInset, canvasHeight - minEdgeInset - drawH);
  drawX = Math.min(Math.max(drawX, minEdgeInset), maxDrawX);
  drawY = Math.min(Math.max(drawY, minEdgeInset), maxDrawY);

  const logoBox: RectBox = { x: drawX, y: drawY, w: drawW, h: drawH };
  const safeZoneBox: RectBox = {
    x: drawX - clearSpaceX,
    y: drawY - clearSpaceX,
    w: drawW + clearSpaceX * 2,
    h: drawH + clearSpaceX * 2,
  };

  return {
    logoBox,
    clearSpaceX,
    safeZoneBox,
    minWidthPx,
    lang,
    coBrandingSystem: 'sistem-01',
    coBrandingLockup: 'left',
  };
}

function drawAbadLogoWithGuardrails(
  ctx: CanvasRenderingContext2D,
  logo: MeasuredLogo,
  options: Parameters<typeof computeAbadLogoPlacement>[1],
): AbadLogoPlacement {
  const placement = computeAbadLogoPlacement(logo, options);
  drawFittedLogo(ctx, logo, placement.logoBox, 'left', 'top');
  return placement;
}

/**
 * Chapters 4 & 5 Institutional Co-Branding Header Engine ("Sistem 01 vs. Sistem 02"):
 * - Sistem 01 (Standalone): Renders only the 5 Abad Jakarta logo at the format's Sistem 01 width.
 * - Sistem 02 (Dengan Logo Instansi):
 *   * STRICT ORDER RULE: "Jaya Raya" (crest-dki.svg) MUST ALWAYS sit to the LEFT of the
 *     5 Abad Jakarta logo, separated horizontally by at least 1X (X = height of "J" in "Jakarta").
 *     Jaya Raya is NEVER placed on the right.
 *   * Left-Aligned Lockup ("left"): [Jaya Raya] + (>=1X) + [5 Abad Jakarta] anchored on the left
 *     margin; optional institutional/partner logo anchored on the opposite RIGHT margin.
 *   * Center-Aligned Lockup ("center"): [Jaya Raya] + (>=1X) + [5 Abad Jakarta] + (optional >=1X + [Partner Logo])
 *     aligned horizontally side-by-side and vertically centered together.
 */
async function drawAbadCoBrandedHeader(
  ctx: CanvasRenderingContext2D,
  options: {
    abadLogo: MeasuredLogo;
    partnerLogo: MeasuredLogo | null;
    sizeSpec: AbadSizeSpec;
    logoLang: AbadLogoLang;
    coBrandingSystem: CoBrandingSystemId;
    coBrandingLockup: CoBrandingLockupId;
  },
): Promise<AbadLogoPlacement> {
  const {
    abadLogo,
    partnerLogo,
    sizeSpec,
    logoLang,
    coBrandingSystem,
    coBrandingLockup,
  } = options;

  const outerMargin = sizeSpec.margin;

  if (coBrandingSystem === 'sistem-01') {
    return drawAbadLogoWithGuardrails(ctx, abadLogo, {
      x: Math.max(outerMargin, sizeSpec.logo.x),
      y: Math.max(outerMargin, sizeSpec.logo.y),
      targetWidth: sizeSpec.logoSpec.sistem01Width,
      targetHeight: sizeSpec.logoSpec.maxLogoHeight,
      alignX: 'left',
      alignY: 'top',
      lang: logoLang,
      canvasWidth: sizeSpec.width,
      canvasHeight: sizeSpec.height,
      outerMarginOverride: outerMargin,
      enforceDigitalMinWidth: false,
    });
  }

  // Sistem 02: Co-branding with Jaya Raya strictly on the LEFT + optional Partner/BUMD logo
  const crestLogo = await loadMeasuredLogo(LOGO_ASSETS.crest);
  const targetAbadW = sizeSpec.logoSpec.sistem02Width;
  let abadScale =
    sizeSpec.logoSpec.maxLogoHeight !== undefined
      ? Math.min(
          targetAbadW / abadLogo.cropW,
          sizeSpec.logoSpec.maxLogoHeight / abadLogo.cropH,
        )
      : targetAbadW / abadLogo.cropW;

  let abadW = abadLogo.cropW * abadScale;
  let abadH = abadLogo.cropH * abadScale;
  let clearSpaceX = ABAD_LOGO_J_HEIGHT_VIEWBOX[logoLang] * abadScale;

  // Size "Jaya Raya" optically to 88% of 5 Abad height (capped by partnerWidth)
  const targetCrestH = abadH * 0.88;
  let crestScale = Math.min(
    targetCrestH / crestLogo.cropH,
    sizeSpec.logoSpec.partnerWidth / crestLogo.cropW,
  );
  let crestW = crestLogo.cropW * crestScale;
  let crestH = crestLogo.cropH * crestScale;

  let partnerW = 0;
  let partnerH = 0;
  if (partnerLogo) {
    const partnerMaxW = sizeSpec.logoSpec.partnerWidth;
    const partnerMaxH = abadH * 0.88;
    const partnerScale = Math.min(
      partnerMaxW / partnerLogo.cropW,
      partnerMaxH / partnerLogo.cropH,
    );
    partnerW = partnerLogo.cropW * partnerScale;
    partnerH = partnerLogo.cropH * partnerScale;
  }

  // Guarantee entire lockup + 1X gaps fits cleanly inside [minEdgeInset .. width - minEdgeInset]
  const baseInset = Math.max(outerMargin, clearSpaceX);
  const usableW = Math.max(120, sizeSpec.width - baseInset * 2);
  const minRequiredSpan =
    crestW + clearSpaceX + abadW + (partnerLogo ? clearSpaceX + partnerW : 0);

  if (minRequiredSpan > usableW) {
    const fitFactor = usableW / minRequiredSpan;
    abadScale *= fitFactor;
    crestScale *= fitFactor;
    abadW *= fitFactor;
    abadH *= fitFactor;
    clearSpaceX *= fitFactor;
    crestW *= fitFactor;
    crestH *= fitFactor;
    partnerW *= fitFactor;
    partnerH *= fitFactor;
  }

  const minEdgeInset = Math.max(outerMargin, clearSpaceX);
  const topY = Math.max(minEdgeInset, sizeSpec.logo.y);
  const rowH = Math.max(crestH, abadH, partnerH);

  let crestBox: RectBox;
  let abadBox: RectBox;
  let partnerBox: RectBox | undefined;

  if (coBrandingLockup === 'center') {
    // Center-Aligned Lockup ("Penempatan Logo di Tengah"):
    // [Jaya Raya] + (>=1X) + [5 Abad Jakarta] + (optional >=1X + [Partner Logo]) centered together
    const groupW =
      crestW + clearSpaceX + abadW + (partnerLogo ? clearSpaceX + partnerW : 0);
    const startX = Math.max(minEdgeInset, (sizeSpec.width - groupW) / 2);

    crestBox = {
      x: startX,
      y: topY + (rowH - crestH) / 2,
      w: crestW,
      h: crestH,
    };
    abadBox = {
      x: crestBox.x + crestBox.w + clearSpaceX,
      y: topY + (rowH - abadH) / 2,
      w: abadW,
      h: abadH,
    };
    if (partnerLogo) {
      partnerBox = {
        x: abadBox.x + abadBox.w + clearSpaceX,
        y: topY + (rowH - partnerH) / 2,
        w: partnerW,
        h: partnerH,
      };
    }
  } else {
    // Left-Aligned Lockup ("Penempatan Logo di Kiri"):
    // [Jaya Raya] + (>=1X) + [5 Abad Jakarta] anchored left; optional [Partner Logo] anchored right
    crestBox = {
      x: minEdgeInset,
      y: topY + (rowH - crestH) / 2,
      w: crestW,
      h: crestH,
    };
    abadBox = {
      x: crestBox.x + crestBox.w + clearSpaceX,
      y: topY + (rowH - abadH) / 2,
      w: abadW,
      h: abadH,
    };
    if (partnerLogo) {
      const rightAnchoredX = Math.max(
        abadBox.x + abadBox.w + clearSpaceX,
        sizeSpec.width - minEdgeInset - partnerW,
      );
      partnerBox = {
        x: rightAnchoredX,
        y: topY + (rowH - partnerH) / 2,
        w: partnerW,
        h: partnerH,
      };
    }
  }

  const crestDrawn = drawFittedLogo(ctx, crestLogo, crestBox, 'left', 'center');
  const abadDrawn = drawFittedLogo(ctx, abadLogo, abadBox, 'left', 'center');
  let partnerDrawn: RectBox | undefined;
  if (partnerLogo && partnerBox) {
    partnerDrawn = drawFittedLogo(ctx, partnerLogo, partnerBox, 'left', 'center');
  }

  const groupLeft = crestDrawn.x;
  const groupRight =
    coBrandingLockup === 'center' && partnerDrawn
      ? partnerDrawn.x + partnerDrawn.w
      : abadDrawn.x + abadDrawn.w;
  const groupTop = Math.min(
    crestDrawn.y,
    abadDrawn.y,
    partnerDrawn ? partnerDrawn.y : abadDrawn.y,
  );
  const groupBottom = Math.max(
    crestDrawn.y + crestDrawn.h,
    abadDrawn.y + abadDrawn.h,
    partnerDrawn ? partnerDrawn.y + partnerDrawn.h : abadDrawn.y + abadDrawn.h,
  );

  const safeZoneBox: RectBox = {
    x: groupLeft - clearSpaceX,
    y: groupTop - clearSpaceX,
    w: groupRight - groupLeft + clearSpaceX * 2,
    h: groupBottom - groupTop + clearSpaceX * 2,
  };

  return {
    logoBox: abadDrawn,
    crestBox: crestDrawn,
    partnerBox: partnerDrawn,
    clearSpaceX,
    safeZoneBox,
    minWidthPx: Math.round(targetAbadW),
    lang: logoLang,
    coBrandingSystem,
    coBrandingLockup,
  };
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

export function createScaledHandPath(handBox: RectBox, flipHorizontal = false): Path2D {
  const sx = handBox.w / ABAD_HAND_PATH.viewBoxW;
  const sy = handBox.h / ABAD_HAND_PATH.viewBoxH;
  const matrix = flipHorizontal
    ? new DOMMatrix([-sx, 0, 0, sy, handBox.x + handBox.w, handBox.y])
    : new DOMMatrix([sx, 0, 0, sy, handBox.x, handBox.y]);
  const scaled = new Path2D();
  scaled.addPath(new Path2D(ABAD_HAND_PATH.d), matrix);
  return scaled;
}

/**
 * Builds the simplified 5-finger Hand Silhouette ("Grafis Tangan", WITHOUT the "5" cutout)
 * transformed by one of the 4 legal crop/rotation presets and optional horizontal flip.
 */
export function createTransformedAbadHandPath(transform: ComputedAbadHandTransform): Path2D {
  const localCx = ABAD_HAND_PATH.viewBoxW / 2;
  const localCy = ABAD_HAND_PATH.viewBoxH / 2;
  const matrix = new DOMMatrix()
    .translate(transform.centerX, transform.centerY)
    .rotate(transform.canvasRotationDeg)
    .scale(
      transform.flipHorizontal ? -transform.scaleX : transform.scaleX,
      transform.scaleY,
    )
    .translate(-localCx, -localCy);
  const transformed = new Path2D();
  transformed.addPath(new Path2D(ABAD_HAND_PATH.d), matrix);
  return transformed;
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
 * Shared resonance-line builder ("Grafis Resonansi", Sections 3.4–3.9):
 * Generates EXACTLY 5 concentric offset paths (n = 1..5) with round joins around the
 * simplified 5-finger Hand Silhouette, supporting optional horizontal flip.
 */
export function buildResonanceOutlines(
  handBox: RectBox,
  stepOffsetPx: number,
  flipHorizontal = false,
): Path2D[] {
  const cacheKey = `${handBox.x.toFixed(2)},${handBox.y.toFixed(2)},${handBox.w.toFixed(2)},${handBox.h.toFixed(2)},${stepOffsetPx.toFixed(2)},${flipHorizontal ? 'flip' : 'norm'}`;
  const cached = resonanceOutlineCache.get(cacheKey);
  if (cached) return cached;

  // Strictly locked to 5 concentric rings (no fewer than 5, no more than 5)
  const count = 5;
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

  const handPath = createScaledHandPath(handBox, flipHorizontal);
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
  logoLang?: AbadLogoLang;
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

let familjenFontFacePromise: Promise<void> | null = null;

function ensureFamiljenVariableRegistered(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') {
    return Promise.resolve();
  }
  if (familjenFontFacePromise) {
    return familjenFontFacePromise;
  }

  // Verify whether @font-face in index.css already registered Familjen Grotesk
  let alreadyDeclared = false;
  document.fonts.forEach((face) => {
    if (face.family.replace(/["']/g, '').trim() === 'Familjen Grotesk') {
      alreadyDeclared = true;
    }
  });

  if (alreadyDeclared) {
    familjenFontFacePromise = Promise.resolve();
    return familjenFontFacePromise;
  }

  const variableFace = new FontFace(
    'Familjen Grotesk',
    "url('/assets/FamiljenGrotesk-Variable.ttf') format('truetype')",
    { weight: '400 700', style: 'normal', display: 'swap' },
  );
  familjenFontFacePromise = variableFace
    .load()
    .then((loaded) => {
      document.fonts.add(loaded);
    })
    .catch(() => {
      familjenFontFacePromise = null;
    });

  return familjenFontFacePromise;
}

export async function ensureFontsLoaded(): Promise<void> {
  await ensureFamiljenVariableRegistered();
  await document.fonts.ready;
  // Explicitly load Bold (700) for Headlines, Medium (500) for Sub-headlines, Regular (400) for Body Copy
  await Promise.all([
    document.fonts.load(`500 48px "Plus Jakarta Sans"`),
    document.fonts.load(`800 48px "Plus Jakarta Sans"`),
    document.fonts.load(`${ABAD_BODY_WEIGHT} 18px "Familjen Grotesk"`),
    document.fonts.load(`${ABAD_SUBHEADLINE_WEIGHT} 26px "Familjen Grotesk"`),
    document.fonts.load(`${ABAD_HEADLINE_WEIGHT} 68px "Familjen Grotesk"`),
  ]);
  await document.fonts.ready;
}

export async function renderCampaignCanvas(
  canvas: HTMLCanvasElement,
  params: RenderParams,
): Promise<AbadLogoPlacement> {
  const {
    layout,
    scheme,
    treatment,
    caption,
    logoLang = 'id',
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
  const abadSrc = getAbadLogoSrc(abadBg, logoLang);
  const sjSrc = getSayaJakartaLogoSrc(colors.quotePanelBg);

  const [crestLogo, abadLogo, sjLogo] = await Promise.all([
    loadMeasuredLogo(LOGO_ASSETS.crest),
    loadMeasuredLogo(abadSrc),
    loadMeasuredLogo(sjSrc),
  ]);

  canvas.width = Math.round(layout.width * exportScale);
  canvas.height = Math.round(layout.height * exportScale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      logoBox: layout.abad,
      clearSpaceX: 24,
      safeZoneBox: layout.abad,
      minWidthPx: ABAD_LOGO_MIN_WIDTH[logoLang],
      lang: logoLang,
      logoAssetSrc: abadSrc,
    };
  }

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

  // 5. Top-right 5 Abad Logo (enforcing 221px min width & 1X safe zone) + Top-left Crest + Optional Institution Logo
  const outerMargin = calculateOuterMargin(layout.width, layout.height);
  const abadPlacement = drawAbadLogoWithGuardrails(ctx, abadLogo, {
    x: layout.width - outerMargin,
    y: outerMargin,
    targetWidth: layout.abad.w,
    targetHeight: layout.abad.h,
    alignX: 'right',
    alignY: 'top',
    lang: logoLang,
    canvasWidth: layout.width,
    canvasHeight: layout.height,
  });
  abadPlacement.logoAssetSrc = abadSrc;

  const crestBox: RectBox = {
    x: Math.max(outerMargin, layout.crest.x),
    y: Math.max(outerMargin, layout.crest.y),
    w: layout.crest.w,
    h: layout.crest.h,
  };
  const crestBoxDrawn = drawFittedLogo(ctx, crestLogo, crestBox, 'left', 'top');
  if (institutionLogo) {
    const instGap = Math.round(crestBoxDrawn.h * 0.28);
    const instX = crestBoxDrawn.x + crestBoxDrawn.w + instGap;
    // Ensure optional institution logo never intrudes into the 5 Abad logo's 1X safe zone
    const maxAllowedInstW = Math.max(36, abadPlacement.safeZoneBox.x - instX);
    const instScale = Math.min(
      crestBoxDrawn.h / institutionLogo.cropH,
      maxAllowedInstW / institutionLogo.cropW,
    );
    const instDrawW = institutionLogo.cropW * instScale;
    const instDrawH = institutionLogo.cropH * instScale;
    drawFittedLogo(
      ctx,
      institutionLogo,
      {
        x: instX,
        y: crestBoxDrawn.y + (crestBoxDrawn.h - instDrawH) / 2,
        w: instDrawW,
        h: instDrawH,
      },
      'left',
      'top',
    );
  }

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
  return abadPlacement;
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
  handPreset?: AbadHandPresetId;
  cropShape?: AbadCropShapeId;
  handScale?: AbadHandScaleId;
  handPlacement?: AbadHandPlacementId;
  flipHorizontal?: boolean;
  logoLang: AbadLogoLang;
  recommendedLogoVariant?: 'color' | 'white' | null;
  coBrandingSystem?: CoBrandingSystemId;
  coBrandingLockup?: CoBrandingLockupId;
  institutionLogo?: MeasuredLogo | null;
  headline: string;
  subheadline: string;
  bodyCopy?: string;
  headlineAlign?: CanvasTextAlign;
  headlineRotationDeg?: number;
  headlineLeadingMode?: 'ratio' | 'minus10pt';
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
  bodyFits: boolean;
  bodyLines: string[];
  logoPlacement: AbadLogoPlacement;
}

/**
 * Pedoman Identitas Visual Sections 2.11–2.15:
 * Locks headline leading strictly to 1.0 (or fontSize - 10pt when minus10pt mode is requested).
 */
export function getLockedHeadlineLeading(
  fontSizePx: number,
  mode: 'ratio' | 'minus10pt' = 'ratio',
): number {
  if (mode === 'minus10pt') {
    return Math.max(fontSizePx * 0.78, fontSizePx - 10);
  }
  return fontSizePx * ABAD_HEADLINE_LINE_HEIGHT;
}

/**
 * Pedoman Identitas Visual Sections 2.11–2.15:
 * Strictly blocks right-aligned, centered, skewed, or rotated headlines.
 */
function enforceLockedHeadlineCanvasState(
  ctx: CanvasRenderingContext2D,
  exportScale: number,
  _requestedAlign?: CanvasTextAlign,
  _requestedRotationDeg?: number,
): void {
  ctx.setTransform(exportScale, 0, 0, exportScale, 0, 0);
  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  ctx.textBaseline = 'top';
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
  outerMargin: number,
  effectiveHeadlineY: number,
  leadingMode: 'ratio' | 'minus10pt' = 'ratio',
): { lines: string[]; fontSize: number; fits: boolean } {
  const { maxSize, minSize, w } = spec.headline;
  const maxBottom = spec.height - outerMargin;

  if (!normalizedHeadline) {
    return { lines: [], fontSize: maxSize, fits: true };
  }

  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${ABAD_HEADLINE_WEIGHT} ${size}px ${ABAD_FONT_FAMILY}`;
    const { lines, hasOverflowingWord } = wrapWordsToWidth(ctx, normalizedHeadline, w);
    const lineStep = getLockedHeadlineLeading(size, leadingMode);
    const totalBottom = effectiveHeadlineY + lines.length * lineStep;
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
    handPreset,
    cropShape,
    handScale,
    handPlacement = 'center',
    flipHorizontal = false,
    logoLang,
    recommendedLogoVariant = null,
    coBrandingSystem = 'sistem-01',
    coBrandingLockup = 'left',
    institutionLogo = null,
    headline,
    subheadline,
    bodyCopy = '',
    headlineAlign,
    headlineRotationDeg,
    headlineLeadingMode = 'ratio',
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

  const outerMargin = sizeSpec.margin;
  const specPrimaryLogoW =
    coBrandingSystem === 'sistem-02'
      ? sizeSpec.logoSpec.sistem02Width
      : sizeSpec.logoSpec.sistem01Width;

  // Auto-enforce all Chapter 3 ("Elemen Grafis") mandatory visual guardrails
  const guardrails = resolveAbadGraphicGuardrails({
    templateId,
    sizeSpec,
    handPreset: handPreset ?? cropShape ?? 'full',
    handScale,
    handPlacement,
    flipHorizontal,
    resonanceRequested: resonanceEnabled,
  });
  const handTransform = computeAbadHandTransform({ sizeSpec, guardrails });
  const handPath = createTransformedAbadHandPath(handTransform);

  canvas.width = Math.round(sizeSpec.width * exportScale);
  canvas.height = Math.round(sizeSpec.height * exportScale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallbackBox: RectBox = {
      x: outerMargin,
      y: outerMargin,
      w: specPrimaryLogoW,
      h: sizeSpec.logo.height,
    };
    return {
      headlineFits: true,
      headlineLines: [],
      headlineFontSize: sizeSpec.headline.maxSize,
      subheadlineFits: true,
      subheadlineLines: [],
      bodyFits: true,
      bodyLines: [],
      logoPlacement: {
        logoBox: fallbackBox,
        clearSpaceX: 24,
        safeZoneBox: fallbackBox,
        minWidthPx: specPrimaryLogoW,
        lang: logoLang,
        coBrandingSystem,
        coBrandingLockup,
      },
    };
  }

  ctx.save();
  ctx.scale(exportScale, exportScale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Base background (strictly White #FFFFFF or Dark #0C121D — Sections 2.2, 2.7, 3.3)
  const strictBgHex = resolveStrictAbadBackgroundHex(background);
  ctx.fillStyle = strictBgHex;
  ctx.fillRect(0, 0, sizeSpec.width, sizeSpec.height);

  // Graphic accent strictly restricted to the 5 official palette colors at 100% opacity (no tiling, no alpha reduction)
  const handHex = resolveStrictAbadAccentHex(handColor);
  let logoPlacement: AbadLogoPlacement;

  if (templateId === 'H1' || templateId === 'H2') {
    // 2. Exact 5-Ring Resonance Graphic ("Grafis Resonansi", Sections 3.4–3.9 & 3.16):
    // Automatically disabled & hidden on photographic backgrounds (H3), photo-mask mode (H2),
    // or whenever any cropped hand preset (Presets 2, 3, or 4) is active.
    if (guardrails.effectiveResonance && !handTransform.isCropped) {
      const refShorter = Math.min(sizeSpec.width, sizeSpec.height);
      const refScale = refShorter / ABAD_RESONANCE.baseCanvasWidth;
      const stepOffset = ABAD_RESONANCE.baseOffsetPx * refScale;
      const outlines = buildResonanceOutlines(
        handTransform.unrotatedBox,
        stepOffset,
        handTransform.flipHorizontal,
      );

      if (outlines.length === ABAD_RESONANCE.count) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
        ctx.clip();
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        ctx.strokeStyle = getAbadResonanceHex(handColor, background);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.lineWidth = ABAD_RESONANCE.strokePx * refScale;
        for (let idx = 0; idx < ABAD_RESONANCE.count; idx++) {
          ctx.stroke(outlines[idx]);
        }
        ctx.restore();
      }
    }

    // 3. Solid inner simplified 5-finger Hand Silhouette at 100% opacity (NEVER outline-only, NEVER tiled, NEVER <100% opacity)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
    ctx.clip();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = handHex;
    ctx.fill(handPath);
    ctx.restore();

    // 4. Subject / Photo (including Chapter 5 Event ID Card 35×60 mm photo slot when defined)
    if (sizeSpec.photoSlotBox && templateId === 'H1') {
      const slot = sizeSpec.photoSlotBox;
      const activePhoto = cutoutPhoto ?? originalPhoto;
      if (activePhoto && activePhoto.naturalWidth > 0 && activePhoto.naturalHeight > 0) {
        const imgW = activePhoto.naturalWidth;
        const imgH = activePhoto.naturalHeight;
        const gradedPhoto = getFilteredPhotoSource(activePhoto, photoFilter, photoFilterIntensity);

        if (cutoutPhoto) {
          const metrics = cutoutMetrics ?? computeSubjectMetrics(cutoutPhoto);
          const baseScale = (slot.h * 0.94) / metrics.height;
          const scale = baseScale * photoScale;
          const subjCenterX = (metrics.left + metrics.right) / 2;
          const drawW = imgW * scale;
          const drawH = imgH * scale;
          const drawX = slot.x + slot.w / 2 - subjCenterX * scale + photoOffsetX;
          const drawY = slot.y + slot.h - metrics.bottom * scale + photoOffsetY;

          ctx.save();
          ctx.beginPath();
          ctx.rect(slot.x, slot.y, slot.w, slot.h);
          ctx.clip();
          ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
          ctx.restore();
        } else {
          const baseScale = Math.max(slot.w / imgW, slot.h / imgH);
          const scale = baseScale * photoScale;
          const drawW = imgW * scale;
          const drawH = imgH * scale;
          const drawX = slot.x + (slot.w - drawW) / 2 + photoOffsetX;
          const drawY = slot.y + (slot.h - drawH) / 2 + photoOffsetY;

          ctx.save();
          ctx.beginPath();
          ctx.rect(slot.x, slot.y, slot.w, slot.h);
          ctx.clip();
          ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
          ctx.restore();
        }
      }

      // Crisp 35×60 mm ID Card photo slot border in active official accent hex
      ctx.save();
      ctx.strokeStyle = handHex;
      ctx.lineWidth = 4;
      if (!activePhoto) {
        ctx.setLineDash([14, 10]);
      }
      ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);
      ctx.restore();
    } else if (templateId === 'H1') {
      const activePhoto = cutoutPhoto ?? originalPhoto;
      if (activePhoto && activePhoto.naturalWidth > 0 && activePhoto.naturalHeight > 0) {
        const imgW = activePhoto.naturalWidth;
        const imgH = activePhoto.naturalHeight;
        const metrics = cutoutMetrics ?? computeSubjectMetrics(activePhoto);
        const gradedPhoto = getFilteredPhotoSource(activePhoto, photoFilter, photoFilterIntensity);

        if (!handTransform.isCropped) {
          // Uncropped Full Silhouette (0°): Subject stands in front with upper pop-out and lower hand contour clip
          const box = handTransform.unrotatedBox;
          const baseScale = (ABAD_H1_CUTOUT_HEIGHT_RATIO * box.h) / metrics.height;
          const scale = baseScale * photoScale;
          const subjCenterX = (metrics.left + metrics.right) / 2;

          const drawW = imgW * scale;
          const drawH = imgH * scale;
          const drawX = box.x + box.w / 2 - subjCenterX * scale + photoOffsetX;
          const drawY = box.y + box.h - metrics.bottom * scale + photoOffsetY;

          const splitY = Math.round(box.y + ABAD_H1_CLIP_SPLIT_RATIO * box.h);

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, sizeSpec.width, splitY);
          ctx.clip();
          ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, splitY, sizeSpec.width, sizeSpec.height - splitY);
          ctx.clip();
          ctx.clip(handPath);
          ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
          ctx.restore();
        } else {
          // Cropped Hand Presets (Presets 2, 3, 4): Guardrail — NEVER apply photo masking inside a cropped hand!
          // Render cut-out subject unmasked in front of the solid cropped hand graphic.
          const targetSubjH = sizeSpec.height * 0.56;
          const baseScale = targetSubjH / metrics.height;
          const scale = baseScale * photoScale;
          const subjCenterX = (metrics.left + metrics.right) / 2;
          const drawW = imgW * scale;
          const drawH = imgH * scale;
          const drawX = sizeSpec.width * 0.5 - subjCenterX * scale + photoOffsetX;
          const anchorBottomY = Math.min(sizeSpec.headline.y - 28, sizeSpec.height * 0.78);
          const drawY = anchorBottomY - metrics.bottom * scale + photoOffsetY;

          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
          ctx.clip();
          ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
          ctx.restore();
        }
      }
    } else {
      // H2: Photo cover-fitted and masked ONLY inside the full, uncropped hand silhouette (0°)
      // (guardrails.effectivePreset is strictly locked to 'full' for H2)
      if (
        !handTransform.isCropped &&
        originalPhoto &&
        originalPhoto.naturalWidth > 0 &&
        originalPhoto.naturalHeight > 0
      ) {
        const box = handTransform.unrotatedBox;
        const imgW = originalPhoto.naturalWidth;
        const imgH = originalPhoto.naturalHeight;
        const gradedPhoto = getFilteredPhotoSource(originalPhoto, photoFilter, photoFilterIntensity);
        const baseScale = Math.max(box.w / imgW, box.h / imgH);
        const scale = baseScale * photoScale;
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const drawX = box.x + (box.w - drawW) / 2 + photoOffsetX;
        const drawY = box.y + (box.h - drawH) / 2 + photoOffsetY;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
        ctx.clip();
        ctx.clip(handPath);
        ctx.drawImage(gradedPhoto, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
    }

    // 5. Header Logo Lockup (Sistem 01 Standalone vs Sistem 02 Co-Branding with 1X safe zone)
    const sampleCenterX =
      coBrandingSystem === 'sistem-02' && coBrandingLockup === 'center'
        ? sizeSpec.width * 0.5
        : Math.max(outerMargin, sizeSpec.logo.x) + specPrimaryLogoW * 0.5;
    const sampleCenterY = Math.max(outerMargin, sizeSpec.logo.y) + sizeSpec.logo.height * 0.5;
    const logoCenterInHand = ctx.isPointInPath(
      handPath,
      sampleCenterX * exportScale,
      sampleCenterY * exportScale,
    );
    const logoVariant = logoCenterInHand
      ? getAbadLogoVariantOnShape(handColor)
      : getAbadLogoVariantOnBackground(background);
    const logoAssetSrc = getAbadFamilyLogoSrc(logoVariant, logoLang);
    const abadLogo = await loadMeasuredLogo(logoAssetSrc);
    logoPlacement = await drawAbadCoBrandedHeader(ctx, {
      abadLogo,
      partnerLogo: institutionLogo,
      sizeSpec,
      logoLang,
      coBrandingSystem,
      coBrandingLockup,
    });
    logoPlacement.logoVariant = logoVariant;
    logoPlacement.logoAssetSrc = logoAssetSrc;
  } else {
    // H3: Full-bleed photographic background + solid 100%-opacity Graphic Hand preset on top
    // CRITICAL GUARDRAIL: Resonance rings are strictly disabled & never rendered on H3.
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

    // Draw simplified 5-finger solid hand silhouette at 100% opacity (strictly restricted to legal presets)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, sizeSpec.width, sizeSpec.height);
    ctx.clip();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = handHex;
    ctx.fill(handPath);
    ctx.restore();

    const logoProbeX =
      coBrandingSystem === 'sistem-02' && coBrandingLockup === 'center'
        ? (sizeSpec.width - specPrimaryLogoW) / 2
        : Math.max(outerMargin, sizeSpec.logo.x);
    const logoProbeY = Math.max(outerMargin, sizeSpec.logo.y);
    const logoOverHand = ctx.isPointInPath(
      handPath,
      (logoProbeX + specPrimaryLogoW * 0.5) * exportScale,
      (logoProbeY + sizeSpec.logo.height * 0.5) * exportScale,
    );

    let h3LogoVariant: AbadLogoVariant;
    if (logoOverHand) {
      h3LogoVariant = getAbadLogoVariantOnShape(handColor);
    } else if (originalPhoto) {
      if (recommendedLogoVariant === 'color' || recommendedLogoVariant === 'white') {
        h3LogoVariant = recommendedLogoVariant;
      } else {
        const isLightPhoto = sampleRegionIsLight(
          ctx,
          logoProbeX,
          logoProbeY,
          specPrimaryLogoW,
          sizeSpec.logo.height,
          exportScale,
        );
        h3LogoVariant = isLightPhoto ? 'color' : 'white';
      }
    } else {
      h3LogoVariant = getAbadLogoVariantOnBackground(background);
    }

    const h3LogoSrc = getAbadFamilyLogoSrc(h3LogoVariant, logoLang);
    const abadLogo = await loadMeasuredLogo(h3LogoSrc);
    logoPlacement = await drawAbadCoBrandedHeader(ctx, {
      abadLogo,
      partnerLogo: institutionLogo,
      sizeSpec,
      logoLang,
      coBrandingSystem,
      coBrandingLockup,
    });
    logoPlacement.logoVariant = h3LogoVariant;
    logoPlacement.logoAssetSrc = h3LogoSrc;
  }

  // 6. Typography Enforcement (Sections 2.11–2.15):
  // - Familjen Grotesk Bold (700) for Headlines, Medium (500) for Sub-headlines, Regular (400) for Body Copy
  // - Sentence Case enforced, "Lima Abad" -> "5 Abad", ALL CAPS & all-lowercase blocked
  // - Right-aligned & rotated headlines strictly blocked; leading locked to 1.0 (or fontSize - 10pt)
  const normalizedHeadline = sanitizeBrandSentenceCase(headline, { preserveLineBreaks: true });
  const normalizedSubheadline = sanitizeBrandSentenceCase(subheadline, { preserveLineBreaks: true });
  const normalizedBodyCopy = sanitizeBrandSentenceCase(bodyCopy, { preserveLineBreaks: true });

  const safeTextMinY = logoPlacement.safeZoneBox.y + logoPlacement.safeZoneBox.h;
  const headlineX = Math.max(outerMargin, sizeSpec.headline.x);
  const headlineY = Math.max(safeTextMinY, sizeSpec.headline.y);

  let textHex: string;
  if (templateId === 'H3') {
    const sampleH = Math.max(48, Math.min(180, sizeSpec.height - outerMargin - headlineY));
    const isLightUnderHeadline = sampleRegionIsLight(
      ctx,
      headlineX,
      headlineY,
      sizeSpec.headline.w,
      sampleH,
      exportScale,
    );
    textHex = isLightUnderHeadline ? PALETTE.ink : PALETTE.white;
  } else {
    textHex = getAbadHeadlineHexOnBg(background);
  }

  const headlineFit = fitAbadHeadline(
    ctx,
    normalizedHeadline,
    sizeSpec,
    outerMargin,
    headlineY,
    headlineLeadingMode,
  );

  ctx.save();
  enforceLockedHeadlineCanvasState(ctx, exportScale, headlineAlign, headlineRotationDeg);
  ctx.fillStyle = textHex;

  let headlineRenderedBottom = headlineY;
  if (headlineFit.lines.length > 0) {
    ctx.font = `${ABAD_HEADLINE_WEIGHT} ${headlineFit.fontSize}px ${ABAD_FONT_FAMILY}`;
    const lineStep = getLockedHeadlineLeading(headlineFit.fontSize, headlineLeadingMode);
    headlineFit.lines.forEach((line, idx) => {
      ctx.fillText(line, headlineX, headlineY + idx * lineStep);
    });
    headlineRenderedBottom = headlineY + headlineFit.lines.length * lineStep;
  }

  let subheadlineLines: string[] = [];
  let subheadlineFits = true;
  const subX = Math.max(outerMargin, sizeSpec.subheadline.x);
  const subMaxW = Math.min(sizeSpec.subheadline.w, sizeSpec.width - outerMargin - subX);
  let nextRightColY = sizeSpec.stackSubheadlineBelowHeadline
    ? Math.max(
        safeTextMinY,
        headlineFit.lines.length > 0
          ? headlineRenderedBottom + Math.round(sizeSpec.subheadline.size * 0.35)
          : sizeSpec.headline.y,
      )
    : Math.max(safeTextMinY, sizeSpec.subheadline.y);

  if (normalizedSubheadline) {
    const subSize = sizeSpec.subheadline.size;
    ctx.font = `${ABAD_SUBHEADLINE_WEIGHT} ${subSize}px ${ABAD_FONT_FAMILY}`;
    const wrappedSub = wrapWordsToWidth(ctx, normalizedSubheadline, subMaxW);
    subheadlineLines = wrappedSub.lines;
    const subLineStep = subSize * ABAD_SUBHEADLINE_LINE_HEIGHT;
    const subBottom = nextRightColY + subheadlineLines.length * subLineStep;
    subheadlineFits =
      !wrappedSub.hasOverflowingWord && subBottom <= sizeSpec.height - outerMargin + 0.5;

    subheadlineLines.forEach((line, idx) => {
      ctx.fillText(line, subX, nextRightColY + idx * subLineStep);
    });
    nextRightColY = subBottom + sizeSpec.body.gapTop;
  }

  let bodyLines: string[] = [];
  let bodyFits = true;
  if (normalizedBodyCopy) {
    const bodyX = Math.max(outerMargin, sizeSpec.body.x);
    const bodyMaxW = Math.min(sizeSpec.body.w, sizeSpec.width - outerMargin - bodyX);
    const bodySize = sizeSpec.body.size;
    ctx.font = `${ABAD_BODY_WEIGHT} ${bodySize}px ${ABAD_FONT_FAMILY}`;
    const wrappedBody = wrapWordsToWidth(ctx, normalizedBodyCopy, bodyMaxW);
    bodyLines = wrappedBody.lines;
    const bodyLineStep = bodySize * ABAD_BODY_LINE_HEIGHT;
    const bodyBottom = nextRightColY + bodyLines.length * bodyLineStep;
    bodyFits =
      !wrappedBody.hasOverflowingWord && bodyBottom <= sizeSpec.height - outerMargin + 0.5;

    bodyLines.forEach((line, idx) => {
      ctx.fillText(line, bodyX, nextRightColY + idx * bodyLineStep);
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
    bodyFits,
    bodyLines,
    logoPlacement,
  };
}
