export type ImageFormat = 'png' | 'jpg';

export async function downloadCanvasImage(canvas: HTMLCanvasElement, basename: string, format: ImageFormat) {
  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, 0.95));
  if (!blob || blob.type !== mimeType) {
    throw new Error(`Gagal membuat gambar ${format.toUpperCase()}.`);
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${basename}.${format}`;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
