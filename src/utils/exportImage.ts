export type ImageFormat = 'png' | 'jpg';

export async function canvasImageFile(canvas: HTMLCanvasElement, basename: string, format: ImageFormat) {
  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, 0.95));
  if (!blob || blob.type !== mimeType) {
    throw new Error(`Gagal membuat gambar ${format.toUpperCase()}.`);
  }

  return new File([blob], `${basename}.${format}`, { type: mimeType });
}

export function downloadImageFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
