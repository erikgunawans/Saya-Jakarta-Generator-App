import { useEffect, useRef, useState } from 'react';
import { Hand } from 'lucide-react';
import { confirmPhotoTransfer, PHOTO_NOTICE_VERSION } from '../utils/photoPrivacy';

type Props = {
  image: HTMLImageElement;
  allowed: boolean;
  getPhotoVersion: () => number;
  preparePhoto: (image: HTMLImageElement) => Promise<{ imageBase64: string; mimeType: string }>;
  applyPhoto: (file: File, signal: AbortSignal) => Promise<void>;
};

export function FiveFingerPose({ image, allowed, getPhotoVersion, preparePhoto, applyPhoto }: Props) {
  const operation = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ url: string; version: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setPreview(null);
    setBusy(false);
    setError('');
    return () => {
      operation.current?.abort();
      operation.current = null;
    };
  }, [allowed, image]);

  async function edit() {
    if (!allowed || operation.current || !confirmPhotoTransfer('Salam 5 Jari', 'fal.ai (Google Nano Banana 3)')) return;
    const version = getPhotoVersion();
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError('');
    try {
      const photo = await preparePhoto(image);
      if (controller.signal.aborted || version !== getPhotoVersion()) return;
      const response = await fetch('/api/hand-pose', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...photo, photoConsent: PHOTO_NOTICE_VERSION }), signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || !data.imageDataUrl) throw new Error(data.error || 'Belum ada hasil. Silakan coba lagi.');
      if (!controller.signal.aborted && version === getPhotoVersion()) setPreview({ url: data.imageDataUrl, version });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Pose belum berhasil dibuat.');
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  async function apply() {
    if (!allowed || !preview || operation.current || preview.version !== getPhotoVersion()) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError('');
    try {
      const blob = await (await fetch(preview.url, { signal: controller.signal })).blob();
      if (!controller.signal.aborted && preview.version === getPhotoVersion()) {
        await applyPhoto(new File([blob], 'salam-5-jari.jpg', { type: 'image/jpeg' }), controller.signal);
      }
    } catch {
      if (!controller.signal.aborted) setError('Hasil belum bisa dipasang. Coba lagi.');
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="mt-4 space-y-2 rounded-lg border border-brand-line p-3">
    {preview && allowed ? <>
      <p className="text-sm font-bold">Pratinjau Salam 5 Jari</p>
      <img src={preview.url} alt="Pratinjau potret dengan pose lima jari" className="max-h-72 w-full rounded-lg object-contain" />
      <p className="text-xs text-brand-quiet">Periksa wajah dan kelima jari sebelum memakai hasilnya.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="studio-primary-action min-h-11 rounded-lg px-3" disabled={busy} onClick={apply}>Gunakan hasil</button>
        <button type="button" className="min-h-11 rounded-lg border border-brand-line px-3" disabled={busy}
          onClick={() => { setPreview(null); setError(''); }}>Tetap pakai foto asli</button>
      </div>
    </> : <>
      <button type="button" disabled={!allowed || busy} onClick={edit}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-line px-3 text-sm font-bold disabled:opacity-60">
        <Hand size={17} aria-hidden="true" /> Salam 5 Jari
      </button>
      <p className="text-xs text-brand-quiet" role="status">{busy ? 'Membuat pratinjau pose…' : allowed
        ? 'Gunakan potret satu orang untuk membuat pose telapak tangan terbuka di samping wajah.'
        : 'Konfirmasi hak penggunaan foto untuk membuat pose.'}</p>
    </>}
    {error && <p role="alert" className="text-sm text-brand-ink">{error}</p>}
  </div>;
}
