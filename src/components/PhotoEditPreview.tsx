import { useEffect, useRef, useState } from 'react';
import { Hand, Scissors } from 'lucide-react';
import { confirmPhotoTransfer, PHOTO_NOTICE_VERSION } from '../utils/photoPrivacy';

import { prepareUploadForApi, refinePhotoEdges } from '../utils/photoEdits';

type Edit = 'pose' | 'edges';
const labels = { pose: 'Salam 5 Jari', edges: 'Perbaiki tepi' };
type Props = {
  image: HTMLImageElement;
  allowed: boolean;
  getPhotoVersion: () => number;
  enablePose?: boolean;
  enableEdges?: boolean;
  applyPhoto: (file: File, signal: AbortSignal, edit: Edit) => Promise<void>;
};

export function PhotoEditPreview({ image, allowed, getPhotoVersion, enablePose, enableEdges, applyPhoto }: Props) {
  const operation = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ url: string; version: number; kind: Edit } | null>(null);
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

  async function edit(kind: Edit) {
    if (!allowed || operation.current || !confirmPhotoTransfer(labels[kind], kind === 'pose' ? 'fal.ai (Google Nano Banana 3)' : 'fal.ai (BiRefNet v2)')) return;
    const version = getPhotoVersion();
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError('');
    try {
      let url: string;
      if (kind === 'edges') {
        url = await refinePhotoEdges(image, 'A', controller.signal);
      } else {
        const photo = await prepareUploadForApi(image);
        if (controller.signal.aborted || version !== getPhotoVersion()) return;
        const response = await fetch('/api/hand-pose', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...photo, photoConsent: PHOTO_NOTICE_VERSION }), signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok || !data.imageDataUrl) throw new Error(data.error || 'Belum ada hasil. Silakan coba lagi.');
        url = data.imageDataUrl;
      }
      if (!controller.signal.aborted && version === getPhotoVersion()) setPreview({ url, version, kind });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Pratinjau belum berhasil dibuat.');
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
        const name = preview.kind === 'pose' ? 'salam-5-jari.jpg' : 'potongan.png';
        await applyPhoto(new File([blob], name, { type: blob.type }), controller.signal, preview.kind);
        if (!controller.signal.aborted) setPreview(null);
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
      <p className="text-sm font-bold">Pratinjau {labels[preview.kind]}</p>
      <img src={preview.url} alt={preview.kind === 'pose' ? 'Pratinjau potret dengan pose lima jari' : 'Pratinjau tepi potongan foto'} className="max-h-72 w-full rounded-lg object-contain" />
      <p className="text-xs text-brand-quiet">{preview.kind === 'pose' ? 'Periksa wajah dan kelima jari sebelum memakai hasilnya.' : 'Periksa tepi rambut dan tangan sebelum memakai potongan ini.'}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="studio-primary-action min-h-11 rounded-lg px-3" disabled={busy} onClick={apply}>Gunakan hasil</button>
        <button type="button" className="min-h-11 rounded-lg border border-brand-line px-3" disabled={busy}
          onClick={() => { setPreview(null); setError(''); }}>Tetap pakai foto asli</button>
      </div>
    </> : <>
      <div className="flex flex-wrap gap-2">
        {(['pose', 'edges'] as const).filter(kind => kind === 'pose' ? enablePose : enableEdges).map(kind => (
          <button key={kind} type="button" disabled={!allowed || busy} onClick={() => void edit(kind)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-line px-3 text-sm font-bold disabled:opacity-60">
            {kind === 'pose' ? <Hand size={17} aria-hidden="true" /> : <Scissors size={17} aria-hidden="true" />}
            {labels[kind]}
          </button>
        ))}
      </div>
      <p className="text-xs text-brand-quiet" role="status">{busy ? 'Membuat pratinjau…' : allowed
        ? 'Anda dapat memeriksa hasil sebelum menggunakannya.'
        : 'Konfirmasi hak penggunaan foto untuk melihat pratinjau.'}</p>
    </>}
    {error && <p role="alert" className="text-sm text-brand-ink">{error}</p>}
  </div>;
}
