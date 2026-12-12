import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, ImagePlus } from 'lucide-react';
import { COLOUR_SCHEMES, LAYOUTS, WORD_LIMIT } from '../templates';
import { parseCaption } from '../utils/caption';
import { downloadCanvasImage } from '../utils/exportImage';
import { renderCampaignCanvas } from '../utils/renderer';

const layout = LAYOUTS.find(template => template.id === 'P1')!;
const scheme = COLOUR_SCHEMES.find(palette => palette.id === 'C1')!;
const steps = ['Tambah foto', 'Tulis cerita', 'Pratinjau dan unduh'];
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-inverse px-4 py-2 font-semibold text-brand-inverse disabled:cursor-not-allowed';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-brand-line px-4 py-2 font-medium hover:underline';

export function QuickStory({ active, onExit }: { active: boolean; onExit: () => void }) {
  const [step, setStep] = useState(0);
  const [photo, setPhoto] = useState<{ image: HTMLImageElement; name: string } | null>(null);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [story, setStory] = useState('');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [rendered, setRendered] = useState<HTMLCanvasElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const caption = useMemo(() => parseCaption(story), [story]);

  useEffect(() => {
    if (active) heading.current?.focus();
  }, [active, step]);

  useEffect(() => {
    if (!active || step !== 2 || !photo) return;
    let cancelled = false;
    const frame = document.createElement('canvas');
    void renderCampaignCanvas(frame, {
      layout,
      scheme,
      treatment: 'C',
      caption,
      originalPhoto: photo.image,
      cutoutPhoto: null,
      cutoutMetrics: null,
      institutionLogo: null,
      photoOffsetX: 0,
      photoOffsetY: 0,
      photoScale: 1,
    }).then(() => {
      if (cancelled || !preview.current) return;
      preview.current.getContext('2d')?.drawImage(frame, 0, 0);
      setRendered(frame);
    }).catch(() => {
      if (!cancelled) setPreviewError('Pratinjau gagal dibuat. Kembali ke cerita lalu coba lagi.');
    });
    return () => { cancelled = true; };
  }, [active, step, photo, caption]);

  async function selectPhoto(file: File) {
    setLoadingPhoto(true);
    setPhotoError('');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      setPhoto({ image, name: file.name });
      setRightsConfirmed(false);
    } catch {
      setPhotoError('Foto tidak dapat dibaca. Coba berkas JPG, PNG, atau WebP.');
    } finally {
      URL.revokeObjectURL(url);
      setLoadingPhoto(false);
    }
  }

  function goTo(nextStep: number) {
    setRendered(null);
    setPreviewError('');
    setExportError('');
    setDownloaded(false);
    setStep(nextStep);
  }

  async function download() {
    if (!rendered || !rightsConfirmed || exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await downloadCanvasImage(rendered, 'saya-jakarta-cerita', 'png');
      setDownloaded(true);
    } catch {
      setExportError('PNG gagal dibuat. Coba unduh lagi.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section hidden={!active} aria-labelledby="quick-story-title" className="mx-auto max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-brand-ink">Buat visual cepat</p>
        <button type="button" onClick={onExit} className={secondary}>Buka editor lengkap</button>
      </div>
      <div className="rounded-2xl border border-brand-line bg-brand-surface p-4 sm:p-8">
        <h1 id="quick-story-title" className="text-2xl sm:text-3xl">Bagikan cerita saya</h1>
        <ol aria-label="Langkah pembuatan visual" className="my-5 grid grid-cols-3 gap-2 text-xs sm:text-sm">
          {steps.map((label, index) => (
            <li key={label} aria-current={index === step ? 'step' : undefined}
              className={`border-t-2 pt-2 ${index === step ? 'border-brand-ink font-bold' : 'border-brand-line text-brand-quiet'}`}>
              {index + 1}. {label}
            </li>
          ))}
        </ol>

        <h2 ref={heading} tabIndex={-1} className="text-xl">{steps[step]}</h2>
        {step === 0 && (
          <div className="mt-3 space-y-4">
            <p className="text-brand-quiet">Pilih foto JPG, PNG, atau WebP. Foto akan ditempatkan dalam lingkaran.</p>
            <label className={`relative cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 ${secondary}`}>
              <ImagePlus size={18} aria-hidden="true" />
              {photo ? 'Ganti foto' : 'Pilih foto'}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loadingPhoto}
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) void selectPhoto(file);
                }} />
            </label>
            {loadingPhoto && <p role="status">Membaca foto…</p>}
            {photoError && <p role="alert">{photoError}</p>}
            {photo && <>
              <p className="break-all text-sm text-brand-quiet">Foto dipilih: {photo.name}</p>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={rightsConfirmed}
                  onChange={event => setRightsConfirmed(event.target.checked)} />
                Saya berhak menggunakan foto ini.
              </label>
            </>}
          </div>
        )}
        {step === 1 && (
          <div className="mt-3 space-y-2">
            <label htmlFor="quick-story-text" className="block">Lengkapi kalimat “Saya … Jakarta.”</label>
            <textarea id="quick-story-text" value={story} rows={3}
              aria-describedby="quick-story-limit" aria-invalid={caption.isOverLimit}
              onChange={event => setStory(event.target.value)}
              placeholder="bangga tumbuh bersama"
              className="block w-full rounded-lg border border-brand-line bg-brand-surface p-3" />
            <p id="quick-story-limit" className="text-sm text-brand-quiet">
              {caption.wordCount}/{WORD_LIMIT} kata, termasuk “Saya” dan “Jakarta”
            </p>
            {caption.isOverLimit && <p role="alert">Singkat cerita menjadi paling banyak 8 kata.</p>}
            <p className="break-words font-semibold">{caption.fullText}</p>
          </div>
        )}
        {step === 2 && (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-brand-quiet">Potret feed · 1080 × 1350 px</p>
            {previewError ? <p role="alert">{previewError}</p> : (
              <div className="studio-canvas relative flex justify-center rounded-xl p-3">
                {!rendered && <p role="status" className="absolute inset-0 grid place-items-center">Membuat pratinjau…</p>}
                <canvas ref={preview} width={layout.width} height={layout.height}
                  aria-label={`Pratinjau: ${caption.fullText}`}
                  className={`h-auto max-h-[55svh] w-auto max-w-full rounded object-contain ${rendered ? '' : 'invisible'}`} />
              </div>
            )}
            {exportError && <p role="alert">{exportError}</p>}
            {downloaded && <p role="status">Unduhan PNG dimulai.</p>}
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          {step > 0 && <button type="button" className={secondary} disabled={exporting} onClick={() => goTo(step - 1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Kembali
          </button>}
          {step < 2 ? <button type="button" className={primary}
            disabled={step === 0 ? !photo || !rightsConfirmed || loadingPhoto : caption.isEmpty || caption.isOverLimit}
            onClick={() => goTo(step + 1)}>
            {step === 0 ? 'Lanjut ke cerita' : 'Lihat pratinjau'} <ArrowRight size={16} aria-hidden="true" />
          </button> : <button type="button" className={primary} disabled={!rendered || exporting} onClick={() => void download()}>
            <Download size={16} aria-hidden="true" /> {exporting ? 'Menyiapkan PNG…' : 'Unduh PNG'}
          </button>}
        </div>
      </div>
    </section>
  );
}
