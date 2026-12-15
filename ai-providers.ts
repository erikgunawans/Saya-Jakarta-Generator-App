import type { PhotoAspectRatio } from './src/utils/photography.ts';

type ChatPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

const imageSizes: Record<PhotoAspectRatio, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '3:4': { width: 768, height: 1024 },
  '4:3': { width: 1024, height: 768 },
  '9:16': { width: 720, height: 1280 },
  '16:9': { width: 1280, height: 720 },
};

export function useFalImages() {
  return (process.env.AI_IMAGE_PROVIDER ?? (process.env.FAL_KEY ? 'fal' : 'google')) === 'fal';
}

export function campaignTextProvider() {
  return process.env.AI_TEXT_PROVIDER ?? (process.env.FAL_KEY ? 'fal' : process.env.OPENROUTER_API_KEY ? 'openrouter' : 'google');
}

export class ProviderError extends Error {
  constructor(readonly status: number, provider?: 'OpenRouter' | 'fal.ai') {
    const guidance: Record<number, string> = {
      401: 'Periksa API key yang tersimpan.',
      402: 'Periksa saldo dan batas penggunaan API key.',
      403: 'Periksa apakah API key aktif dan diizinkan.',
      404: 'Model tidak tersedia untuk konfigurasi ini.',
      429: 'Kuota sedang penuh. Coba lagi nanti.',
    };
    super(provider
      ? `${provider} (${status}). ${guidance[status] ?? 'Coba lagi nanti atau periksa konfigurasi server.'}`
      : status === 429 ? 'Kuota penyedia AI sedang penuh.' : 'Penyedia AI belum tersedia. Periksa konfigurasi server.');
  }
}

export async function generateWithFal(prompt: string, ratio: PhotoAspectRatio, editImage?: string) {
  const key = process.env.FAL_KEY;
  if (!key) throw new ProviderError(503);
  const model = editImage ? 'fal-ai/flux-2/klein/4b/edit' : 'fal-ai/flux-2/klein/4b';
  const response = await fetch(`https://fal.run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      image_size: imageSizes[ratio],
      num_images: 1,
      num_inference_steps: 4,
      ...(editImage ? { image_urls: [editImage] } : {}),
      enable_safety_checker: true,
      output_format: 'jpeg',
      sync_mode: true,
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new ProviderError(response.status);
  const result = await response.json() as { images?: Array<{ url?: string }>; has_nsfw_concepts?: boolean[] };
  if (result.has_nsfw_concepts?.[0]) throw new ProviderError(422);
  const imageDataUrl = result.images?.[0]?.url;
  if (!imageDataUrl || imageDataUrl.length > 4_000_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(imageDataUrl)) {
    throw new ProviderError(502);
  }
  return { imageDataUrl, model };
}

export async function refineWithFal(image: string, portrait: boolean) {
  const key = process.env.FAL_KEY;
  if (!key) throw new ProviderError(503, 'fal.ai');
  const response = await fetch('https://fal.run/fal-ai/birefnet/v2', {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json', 'X-Fal-Store-IO': '0' },
    body: JSON.stringify({
      image_url: image, model: portrait ? 'Portrait' : 'General Use (Heavy)',
      mask_only: true, output_format: 'png', sync_mode: true,
    }),
    signal: AbortSignal.timeout(50_000),
  });
  if (!response.ok) throw new ProviderError(response.status, 'fal.ai');
  const result = await response.json() as { image?: { url?: string } };
  const mask = result.image?.url;
  if (!mask || mask.length > 4_000_000 || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(mask)) {
    throw new ProviderError(502, 'fal.ai');
  }
  return { mask };
}

export async function renderDrinkwareWithFal(blank: string, artwork: string | undefined, product: 'mug' | 'tumbler', logoSide: boolean) {
  const prompt = artwork === undefined
        ? `Relight this blank white ${product === 'mug' ? 'ceramic mug' : 'travel tumbler'} as a premium studio product photo. Use soft directional window light from the left, gentle shading on the ${product === 'mug' ? 'curved ceramic body' : 'tapered base'} and a natural contact shadow. Keep the same white finish, neutral background, product dimensions, orientation, framing and camera angle. Leave every surface completely unprinted. Return one photograph.`
        : product === 'tumbler'
        ? `Create a realistic studio photograph of the exact travel tumbler in reference 1. Preserve the whole silhouette, straw, lid, handle, taper, finish, camera angle, lighting and background. Apply reference 2 as ink printed only on the ${logoSide ? 'narrow lower section below the shoulder. Center the small 50 by 29 mm logo near the base, leaving the upper body blank' : 'wide upper body between the lid and the shoulder. Center the 85 by 105 mm graphic, leaving the narrow base blank'}. White margins in the artwork represent unprinted surface. Keep faces, letters, colors and proportions faithful. Wrap the ink around the curved surface and retain its highlights and shadows. Add no other graphics or text. Return only the finished photograph.`
        : 'Photograph the identical ceramic mug in reference 1 with reference 2 printed on its front. Keep the original camera, framing, body shape, handle, background, lighting and rim. Reference 2 is final print artwork for one 100 by 95 mm face. Center it with realistic margins, conform ink to the cylinder, preserve ceramic highlights and shadows. Preserve every facial proportion, hand, logo, letter, color and contour line. Do not invent any writing, graphics, watermark or extra objects. Return only the finished product photograph.';
  return editWithNanoBanana('fal-ai/nano-banana-2/edit', prompt, artwork === undefined ? [blank] : [blank, artwork]);
}

export function makeFiveFingerPose(image: string) {
  const prompt = [
    'Edit the supplied portrait. Raise one of the subject’s existing hands naturally beside the shoulder, on whichever side has space.',
    'Show the palm facing the camera, with exactly four separated fingers and one thumb, all fingertips fully visible.',
    'Keep the wrist connected naturally to the forearm and the palm at a realistic size. Keep the face and clothing logos visible.',
    'Preserve the subject’s identity, expression, glasses, clothing, other arm, lighting, background, camera angle and framing.',
    'Change only what is necessary for the gesture. Add no people, text, numerals or graphics.',
  ].join(' ');
  return editWithNanoBanana('google/nano-banana-3/edit', prompt, [image]);
}

async function editWithNanoBanana(model: string, prompt: string, images: string[]) {
  const key = process.env.FAL_KEY;
  if (!key) throw new ProviderError(503, 'fal.ai');
  const response = await fetch(`https://fal.run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json', 'X-Fal-Store-IO': '0' },
    body: JSON.stringify({
      prompt, image_urls: images, num_images: 1, output_format: 'jpeg', resolution: '1K',
      aspect_ratio: 'auto', sync_mode: true,
    }),
    signal: AbortSignal.timeout(52_000),
  });
  if (!response.ok) throw new ProviderError(response.status, 'fal.ai');
  const result = await response.json() as { images?: { url?: string }[] };
  const image = result.images?.[0]?.url;
  if (!image || image.length > 4_000_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    throw new ProviderError(502, 'fal.ai');
  }
  return { imageDataUrl: image, model };
}

export async function generateChat(provider: 'fal' | 'openrouter', instruction: string, content: string | ChatPart[]) {
  const throughFal = provider === 'fal';
  const name = throughFal ? 'fal.ai' : 'OpenRouter';
  const key = (throughFal ? process.env.FAL_KEY : process.env.OPENROUTER_API_KEY)?.trim();
  if (!key) throw new ProviderError(503, name);
  const url = throughFal
    ? 'https://fal.run/openrouter/router/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `${throughFal ? 'Key' : 'Bearer'} ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL ?? 'google/gemini-3.1-flash-lite',
      messages: [{ role: 'system', content: instruction }, { role: 'user', content }],
      response_format: { type: 'json_object' },
      provider: { require_parameters: true },
      max_tokens: 1024,
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new ProviderError(response.status, name);
  const result = await response.json() as {
    error?: { code?: number };
    choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
  };
  if (result.error) {
    const status = result.error.code;
    throw new ProviderError(typeof status === 'number' && status >= 400 && status <= 599 ? status : 502, name);
  }
  const choice = result.choices?.[0];
  if (choice?.finish_reason === 'content_filter') return { text: undefined, blocked: true };
  if (!choice?.message?.content) throw new ProviderError(502, name);
  return { text: choice.message.content, blocked: false };
}
