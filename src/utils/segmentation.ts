import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

export interface SubjectMetrics {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  headCenterX: number;
  touchesLeftEdge: boolean;
  touchesRightEdge: boolean;
}

export function hasRealTransparency(img: HTMLImageElement, maxBackgroundAlpha = 244): boolean {
  const maxDim = 360;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const total = w * h;
  let transparentPixels = 0;
  let opaquePixels = 0;

  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (a <= maxBackgroundAlpha) transparentPixels++;
    if (a > 24) opaquePixels++;
  }

  const transparentRatio = transparentPixels / total;
  const opaqueRatio = opaquePixels / total;
  return transparentRatio >= 0.015 && opaqueRatio >= 0.015;
}

export function computeSubjectMetrics(img: HTMLImageElement): SubjectMetrics {
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      left: 0,
      top: 0,
      right: srcW,
      bottom: srcH,
      width: srcW,
      height: srcH,
      headCenterX: srcW / 2,
      touchesLeftEdge: false,
      touchesRightEdge: false,
    };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const rowCounts = new Uint32Array(h);
  const colCounts = new Uint32Array(w);
  let fbMinX = w;
  let fbMinY = h;
  let fbMaxX = -1;
  let fbMaxY = -1;

  for (let y = 0; y < h; y++) {
    const rowBase = y * w * 4;
    for (let x = 0; x < w; x++) {
      const a = data[rowBase + x * 4 + 3];
      if (a >= 96) {
        rowCounts[y]++;
        colCounts[x]++;
      }
      if (a > 24) {
        if (x < fbMinX) fbMinX = x;
        if (x > fbMaxX) fbMaxX = x;
        if (y < fbMinY) fbMinY = y;
        if (y > fbMaxY) fbMaxY = y;
      }
    }
  }

  const minRowPixels = Math.max(1, Math.min(3, Math.round(w * 0.0025)));
  const minColPixels = Math.max(1, Math.min(3, Math.round(h * 0.0025)));

  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    if (rowCounts[y] >= minRowPixels) {
      if (minY === h) minY = y;
      maxY = y;
    }
  }

  let minX = w;
  let maxX = -1;
  for (let x = 0; x < w; x++) {
    if (colCounts[x] >= minColPixels) {
      if (minX === w) minX = x;
      maxX = x;
    }
  }

  if (maxX < minX || maxY < minY) {
    minX = fbMinX;
    minY = fbMinY;
    maxX = fbMaxX;
    maxY = fbMaxY;
  }

  if (maxX < minX || maxY < minY) {
    return {
      left: 0,
      top: 0,
      right: srcW,
      bottom: srcH,
      width: srcW,
      height: srcH,
      headCenterX: srcW / 2,
      touchesLeftEdge: false,
      touchesRightEdge: false,
    };
  }

  // Locate head center X within the top 22% of the subject's vertical bounds
  const subjH = maxY - minY + 1;
  const headLimitY = minY + Math.max(2, Math.round(subjH * 0.22));
  let headSumX = 0;
  let headCount = 0;

  for (let y = minY; y <= headLimitY && y < h; y++) {
    const rowBase = y * w * 4;
    for (let x = minX; x <= maxX; x++) {
      const a = data[rowBase + x * 4 + 3];
      if (a >= 96) {
        headSumX += x;
        headCount++;
      }
    }
  }

  const inv = 1 / scale;
  const left = minX * inv;
  const top = minY * inv;
  const right = (maxX + 1) * inv;
  const bottom = (maxY + 1) * inv;
  const headCenterX =
    headCount > 0 ? (headSumX / headCount + 0.5) * inv : ((minX + maxX + 1) / 2) * inv;

  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
    headCenterX,
    touchesLeftEdge: minX <= 2,
    touchesRightEdge: maxX >= w - 3,
  };
}

let selfieSegmenterPromise: Promise<ImageSegmenter> | null = null;
let objectSegmenterPromise: Promise<ImageSegmenter> | null = null;

async function getSegmenter(mode: 'A' | 'B'): Promise<ImageSegmenter> {
  const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
  if (mode === 'A') {
    if (!selfieSegmenterPromise) {
      selfieSegmenterPromise = ImageSegmenter.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
        baseOptions: {
          // MediaPipe selfie_segmenter/float16/1, served locally with the matching WASM runtime.
          modelAssetPath: '/assets/selfie-segmenter-v1.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      }).catch((err) => {
        selfieSegmenterPromise = null;
        throw err;
      });
    }
    return selfieSegmenterPromise;
  }

  if (!objectSegmenterPromise) {
    objectSegmenterPromise = ImageSegmenter.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: {
        modelAssetPath: '/assets/deeplab-v3-v1.tflite',
        delegate: 'CPU',
      },
      runningMode: 'IMAGE',
      outputCategoryMask: true,
      outputConfidenceMasks: false,
    }).catch((err) => {
      objectSegmenterPromise = null;
      throw err;
    });
  }
  return objectSegmenterPromise;
}

// Deterministic border-background color flood-fill fallback if WASM/TFLite CDN is blocked
function fallbackForegroundExtraction(img: HTMLImageElement): string {
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img.src;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const { data } = imageData;

  // Sample corners & border midpoints to estimate background color
  const sampleCoords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
    [Math.floor(w / 2), 0],
    [0, Math.floor(h / 2)],
    [w - 1, Math.floor(h / 2)],
  ];

  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [sx, sy] of sampleCoords) {
    const idx = (sy * w + sx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= sampleCoords.length;
  bgG /= sampleCoords.length;
  bgB /= sampleCoords.length;

  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const colorDist = (idx: number) => {
    const dr = data[idx] - bgR;
    const dg = data[idx + 1] - bgG;
    const db = data[idx + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  // Seed flood fill from all border pixels matching background tolerance
  const threshold = 58;
  for (let x = 0; x < w; x++) {
    const topPos = x;
    const botPos = (h - 1) * w + x;
    if (colorDist(topPos * 4) < threshold) {
      visited[topPos] = 1;
      queue[tail++] = topPos;
    }
    if (!visited[botPos] && colorDist(botPos * 4) < threshold) {
      visited[botPos] = 1;
      queue[tail++] = botPos;
    }
  }
  for (let y = 1; y < h - 1; y++) {
    const leftPos = y * w;
    const rightPos = y * w + (w - 1);
    if (!visited[leftPos] && colorDist(leftPos * 4) < threshold) {
      visited[leftPos] = 1;
      queue[tail++] = leftPos;
    }
    if (!visited[rightPos] && colorDist(rightPos * 4) < threshold) {
      visited[rightPos] = 1;
      queue[tail++] = rightPos;
    }
  }

  while (head < tail) {
    const pos = queue[head++];
    bgMask[pos] = 1;
    const x = pos % w;
    const y = (pos - x) / w;
    const pIdx = pos * 4;

    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < w - 1 ? pos + 1 : -1,
      y > 0 ? pos - w : -1,
      y < h - 1 ? pos + w : -1,
    ];

    for (const nPos of neighbors) {
      if (nPos < 0 || visited[nPos]) continue;
      const nIdx = nPos * 4;
      const dr = data[nIdx] - data[pIdx];
      const dg = data[nIdx + 1] - data[pIdx + 1];
      const db = data[nIdx + 2] - data[pIdx + 2];
      const localDiff = Math.sqrt(dr * dr + dg * dg + db * db);
      if (localDiff < 24 || colorDist(nIdx) < threshold) {
        visited[nPos] = 1;
        queue[tail++] = nPos;
      }
    }
  }

  let fgCount = 0;
  for (let i = 0; i < w * h; i++) {
    if (bgMask[i]) {
      data[i * 4 + 3] = 0;
    } else {
      fgCount++;
    }
  }

  // If flood fill left almost nothing, fall back to a centered oval mask
  if (fgCount < w * h * 0.04) {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w * 0.36;
    const ry = h * 0.42;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const alpha = norm <= 0.85 ? 255 : norm >= 1.05 ? 0 : Math.round((1.05 - norm) / 0.2 * 255);
        data[(y * w + x) * 4 + 3] = alpha;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Trim the uncertain perimeter, then replace its mixed foreground/background
 * colors with nearby subject colors. The opaque interior is left untouched.
 */
function refinePersonEdges(alpha: Uint8Array, image: ImageData) {
  const { width, height, data } = image;
  const radius = Math.max(1, Math.min(7, Math.round(Math.min(width, height) * 0.006)));
  const horizontal = new Uint8Array(alpha.length);
  const inner = new Uint8Array(alpha.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      let coverage = alpha[index];
      for (let dx = -radius; dx <= radius && coverage > 0; dx++) {
        if (x + dx >= 0 && x + dx < width) coverage = Math.min(coverage, alpha[index + dx]);
      }
      horizontal[index] = coverage;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      let coverage = horizontal[index];
      for (let dy = -radius; dy <= radius && coverage > 0; dy++) {
        if (y + dy >= 0 && y + dy < height) coverage = Math.min(coverage, horizontal[index + dy * width]);
      }
      inner[index] = coverage;
    }
  }

  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < alpha.length; i++) {
    const pixel = i * 4;
    const coverage = Math.round(inner[i] * Math.min(1, alpha[i] / 230));
    data[pixel + 3] = coverage;
    if (coverage === 0 || coverage >= 250) continue;

    const x = i % width;
    const y = Math.floor(i / width);
    // Only sample pixels guaranteed to be left untouched by this pass.
    let donor = -1;
    for (let distance = 1; distance <= radius * 3 && donor < 0; distance++) {
      for (const [dx, dy] of directions) {
        const sampleX = x + dx * distance;
        const sampleY = y + dy * distance;
        if (sampleX < 0 || sampleX >= width || sampleY < 0 || sampleY >= height) continue;
        const sample = sampleY * width + sampleX;
        if (inner[sample] >= 250) {
          donor = sample * 4;
          break;
        }
      }
    }
    if (donor < 0) continue;
    const weight = 1 - coverage / 255;
    for (let channel = 0; channel < 3; channel++) {
      data[pixel + channel] += (data[donor + channel] - data[pixel + channel]) * weight;
    }
  }
}

export class PersonNotDetected extends Error {
  constructor() {
    super('Orang belum terdeteksi.');
  }
}

// A large selfie mask alone can mistake a tower for a portrait. Check that its
// confident core overlaps the independently classified person in DeepLab.
async function verifyPerson(canvas: HTMLCanvasElement, scores: Float32Array, width: number, height: number) {
  const segmenter = await getSegmenter('B');
  const person = segmenter.getLabels().indexOf('person');
  const result = segmenter.segment(canvas);
  try {
    const mask = result.categoryMask;
    if (!mask || person < 0) throw new Error('Pemeriksaan orang belum tersedia.');
    const categories = mask.getAsUint8Array();
    let confident = 0;
    let matching = 0;
    for (let y = 0; y < height; y++) {
      const row = Math.floor((y + 0.5) * mask.height / height) * mask.width;
      for (let x = 0; x < width; x++) {
        if (scores[y * width + x] < 0.8) continue;
        confident++;
        if (categories[row + Math.floor((x + 0.5) * mask.width / width)] === person) matching++;
      }
    }
    if (matching < scores.length * 0.012 || matching < confident * 0.45) throw new PersonNotDetected();
  } finally {
    result.close();
  }
}

async function extractForeground(
  sourceImg: HTMLImageElement,
  treatment: 'A' | 'B',
  onModelReady?: () => void,
  requirePerson = false,
): Promise<string> {
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(sourceImg.naturalWidth, sourceImg.naturalHeight));
  const w = Math.max(1, Math.round(sourceImg.naturalWidth * scale));
  const h = Math.max(1, Math.round(sourceImg.naturalHeight * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak tersedia.');

  ctx.drawImage(sourceImg, 0, 0, w, h);

  const segmenter = await getSegmenter(treatment);
  if (onModelReady) {
    onModelReady();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }
  const result = segmenter.segment(workCanvas);
  const noSubject = 'Subjek belum dapat dipisahkan. Coba potret yang lebih jelas atau unggah PNG transparan.';
  try {
    const mask = result.confidenceMasks?.[result.confidenceMasks.length > 1 ? 1 : 0] ?? result.categoryMask;
    if (!mask) throw requirePerson ? new PersonNotDetected() : new Error(noSubject);
    const confidence = result.confidenceMasks?.length ? mask.getAsFloat32Array() : null;
    if (requirePerson) {
      if (!confidence) throw new PersonNotDetected();
      await verifyPerson(workCanvas, confidence, mask.width, mask.height);
    }
    const categories = confidence ? null : mask.getAsUint8Array();
    const imageData = ctx.getImageData(0, 0, w, h);
    const alpha = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const maskY = Math.max(0, Math.min(mask.height - 1, (y + 0.5) * mask.height / h - 0.5));
      const y0 = Math.floor(maskY);
      const y1 = Math.min(y0 + 1, mask.height - 1);
      const blendY = maskY - y0;
      for (let x = 0; x < w; x++) {
        const maskX = Math.max(0, Math.min(mask.width - 1, (x + 0.5) * mask.width / w - 0.5));
        const x0 = Math.floor(maskX);
        const x1 = Math.min(x0 + 1, mask.width - 1);
        const blendX = maskX - x0;
        let coverage: number;
        if (confidence) {
          const top = confidence[y0 * mask.width + x0] * (1 - blendX) + confidence[y0 * mask.width + x1] * blendX;
          const bottom = confidence[y1 * mask.width + x0] * (1 - blendX) + confidence[y1 * mask.width + x1] * blendX;
          const score = top * (1 - blendY) + bottom * blendY;
          coverage = Math.max(0, Math.min(1, (score - 0.38) / (0.86 - 0.38)));
        } else {
          coverage = Number(categories![Math.round(maskY) * mask.width + Math.round(maskX)] > 0);
        }
        const index = y * w + x;
        alpha[index] = Math.round(imageData.data[index * 4 + 3] * coverage);
      }
    }

    if (confidence) {
      refinePersonEdges(alpha, imageData);
    } else {
      for (let i = 0; i < alpha.length; i++) imageData.data[i * 4 + 3] = alpha[i];
    }

    let visible = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (imageData.data[i * 4 + 3] > 24) visible++;
    }
    const clear = alpha.length - visible;
    if (Math.min(visible, clear) < w * h * 0.015) throw requirePerson ? new PersonNotDetected() : new Error(noSubject);
    ctx.putImageData(imageData, 0, 0);
    return workCanvas.toDataURL('image/png');
  } finally {
    result.close();
  }
}

export async function segmentInBrowser(
  sourceImg: HTMLImageElement,
  treatment: 'A' | 'B' | 'subject',
): Promise<string> {
  if (treatment === 'A') {
    if (hasRealTransparency(sourceImg, 24)) return sourceImg.src;
    return extractForeground(sourceImg, 'A', undefined, true);
  }
  try {
    return await extractForeground(sourceImg, treatment === 'subject' ? 'A' : 'B');
  } catch {
    return fallbackForegroundExtraction(sourceImg);
  }
}

/** Isolate the citizen for the raised portrait treatment. An unsuccessful mask must remain recoverable. */
export async function prepareCitizenSegmentation(): Promise<void> {
  await getSegmenter('A');
}

export async function segmentCitizenPortrait(source: HTMLImageElement, onModelReady?: () => void): Promise<{
  image: HTMLImageElement;
  metrics: SubjectMetrics;
}> {
  if (hasRealTransparency(source, 24)) return { image: source, metrics: computeSubjectMetrics(source) };
  const image = new Image();
  image.src = await extractForeground(source, 'A', onModelReady);
  await image.decode();
  return { image, metrics: computeSubjectMetrics(image) };
}

/** Apply the returned grayscale mask to the source colours, preserving existing transparency. */
export function applyRefinementMask(source: HTMLImageElement, mask: HTMLImageElement): string {
  const scale = Math.min(1, 3200 / Math.max(source.naturalWidth, source.naturalHeight));
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  const h = canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Kanvas tidak tersedia.');
  ctx.drawImage(mask, 0, 0, w, h);
  const grayscale = ctx.getImageData(0, 0, w, h).data;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const original = ctx.getImageData(0, 0, w, h);
  let foreground = 0;
  let background = 0;
  for (let i = 0; i < grayscale.length; i += 4) {
    const alpha = Math.round(original.data[i + 3] * grayscale[i] / 255);
    original.data[i + 3] = alpha;
    if (alpha > 128) foreground++;
    if (alpha < 32) background++;
  }
  if (Math.min(foreground, background) < w * h * 0.015) {
    throw new Error('Subjek terlalu kecil atau batasnya belum jelas. Coba foto yang lebih dekat.');
  }
  ctx.putImageData(original, 0, 0);
  return canvas.toDataURL('image/png');
}
