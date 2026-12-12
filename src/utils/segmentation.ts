import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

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

export function hasRealTransparency(img: HTMLImageElement): boolean {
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
    if (a < 245) transparentPixels++;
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
  if (mode === 'A') {
    if (!selfieSegmenterPromise) {
      selfieSegmenterPromise = (async () => {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm',
        );
        return ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      })().catch((err) => {
        selfieSegmenterPromise = null;
        throw err;
      });
    }
    return selfieSegmenterPromise;
  }

  if (!objectSegmenterPromise) {
    objectSegmenterPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm',
      );
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/latest/deeplab_v3.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      });
    })().catch((err) => {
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

export async function segmentInBrowser(
  sourceImg: HTMLImageElement,
  treatment: 'A' | 'B',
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

  try {
    const segmenter = await getSegmenter(treatment);
    const result = segmenter.segment(workCanvas);
    const imageData = ctx.getImageData(0, 0, w, h);
    const pixels = imageData.data;

    let foregroundCount = 0;
    if (result.confidenceMasks && result.confidenceMasks.length > 0) {
      // Selfie segmenter: confidenceMasks[0] or [1] depending on model output
      const maskIdx = result.confidenceMasks.length > 1 ? 1 : 0;
      const mask = result.confidenceMasks[maskIdx].getAsFloat32Array();
      for (let i = 0; i < w * h; i++) {
        const conf = mask[i];
        // Smooth S-curve alpha feathering around 0.45 threshold
        const alphaNorm = conf <= 0.25 ? 0 : conf >= 0.72 ? 1 : (conf - 0.25) / (0.72 - 0.25);
        const alpha = Math.round(alphaNorm * 255);
        pixels[i * 4 + 3] = alpha;
        if (alpha > 24) foregroundCount++;
      }
      result.close();
    } else if (result.categoryMask) {
      const catMask = result.categoryMask.getAsUint8Array();
      for (let i = 0; i < w * h; i++) {
        const isFg = catMask[i] > 0;
        pixels[i * 4 + 3] = isFg ? 255 : 0;
        if (isFg) foregroundCount++;
      }
      result.close();
    } else {
      result.close();
      return fallbackForegroundExtraction(sourceImg);
    }

    const fgRatio = foregroundCount / (w * h);
    if (fgRatio < 0.015 || fgRatio > 0.985) {
      return fallbackForegroundExtraction(sourceImg);
    }

    ctx.putImageData(imageData, 0, 0);
    return workCanvas.toDataURL('image/png');
  } catch {
    return fallbackForegroundExtraction(sourceImg);
  }
}
