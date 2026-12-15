import { applyRefinementMask } from './segmentation';
import { PHOTO_NOTICE_VERSION } from './photoPrivacy';

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca gambar.'));
    img.src = src;
  });
}

export async function prepareUploadForApi(
  img: HTMLImageElement,
): Promise<{ imageBase64: string; mimeType: string }> {
  const maxDim = 1600;

  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia.');
  ctx.drawImage(img, 0, 0, w, h);

  const mimeType = 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.92);
  return { imageBase64: dataUrl.split(',')[1] || '', mimeType };
}

export async function refinePhotoEdges(image: HTMLImageElement, treatment: string, signal?: AbortSignal) {
  const photo = await prepareUploadForApi(image);
  const response = await fetch('/api/refine-cutout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ ...photo, treatment, photoConsent: PHOTO_NOTICE_VERSION }),
  });
  const result = await response.json();
  if (!response.ok || !result.mask) throw new Error(result.error || 'Masker belum tersedia.');
  const mask = await loadImageElement(result.mask);
  return applyRefinementMask(image, mask);
}
