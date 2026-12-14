import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, ImagePlus, Loader2, Sparkles, Upload } from 'lucide-react';
import { ABAD_HAND_COLORS, ABAD_SIZES, LAYOUTS, PRESET_PHOTOS } from '../templates';
import type { AbadBgKey, AbadHandColorKey } from '../templates';
import { ensureOfficialHashtags } from '../utils/campaignHashtags';
import { useImageExport } from './PhotoSave';
import { renderCitizenCanvas } from '../utils/renderer';
import { segmentCitizenPortrait } from '../utils/segmentation';
import { CopyCaptionButton } from './CopyCaptionButton';
import { PhotoSourceTabs, photoAspectRatio, usePhotoSourceDraft } from './AiPhotoGenerator';

const formats = [
  { id: 'feed', label: 'Feed', size: ABAD_SIZES.feed },
  { id: 'story', label: 'Story', size: ABAD_SIZES.story },
  { id: 'landscape', label: 'Lanskap', size: LAYOUTS[0] },
] as const;

const button = 'rounded-lg border border-brand-line px-3 py-2 text-sm font-medium hover:border-[#139BFA]';
const activeButton = button + ' bg-brand-inverse text-brand-inverse';
const section = 'studio-editor-panel min-w-0 rounded-xl border border-brand-line bg-brand-surface p-4 sm:p-5';
const field = 'mt-1.5 block w-full rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-sm font-normal';

type Portrait = { image: HTMLImageElement; source: string; name: string };
type SegmentationResult = Awaited<ReturnType<typeof segmentCitizenPortrait>>;

export function CitizenEditor({ active }: { active: boolean }) {
  const { saveCanvas, pngLabel } = useImageExport();
  const [style, setStyle] = useState<'A' | 'B'>('A');
  const [background, setBackground] = useState<AbadBgKey>('white');
  const [handColor, setHandColor] = useState<AbadHandColorKey>('green');
  const [format, setFormat] = useState<(typeof formats)[number]>(formats[0]);
  const [portrait, setPortrait] = useState<Portrait | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [uploadVersion, setUploadVersion] = useState(0);
  const photoDraft = usePhotoSourceDraft();
  const [photoError, setPhotoError] = useState('');
  const [cutout, setCutout] = useState<{ portrait: Portrait; result: SegmentationResult } | null>(null);
  const [segmentError, setSegmentError] = useState('');
  const [segmentAttempt, setSegmentAttempt] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [topic, setTopic] = useState('');
  const [caption, setCaption] = useState('');
  const [generating, setGenerating] = useState(false);
  const [captionError, setCaptionError] = useState('');
  const [renderError, setRenderError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const photoRequest = useRef(0);
  const mounted = useRef(true);
  const captionRequest = useRef<AbortController | null>(null);
  const ownedUrl = useRef<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      photoRequest.current++;
      captionRequest.current?.abort();
      if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
    };
  }, []);

  useEffect(() => {
    if (!active) {
      captionRequest.current?.abort();
      setGenerating(false);
      photoRequest.current++;
      setLoadingPhoto(false);
    }
  }, [active]);

  async function selectPhoto(source: string | File, name: string, signal?: AbortSignal) {
    const request = ++photoRequest.current;
    setPhotoError('');
    setLoadingPhoto(true);
    let temporaryUrl: string | null = null;
    try {
      if (typeof source !== 'string' && !['image/png', 'image/jpeg', 'image/webp'].includes(source.type)) {
        throw new Error('Pilih berkas JPG, PNG, atau WebP.');
      }
      const image = new Image();
      image.src = typeof source === 'string' ? source : (temporaryUrl = URL.createObjectURL(source));
      await image.decode();
      if (request !== photoRequest.current || signal?.aborted) return;
      if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
      ownedUrl.current = temporaryUrl;
      temporaryUrl = null;
      setPortrait({ image, source: typeof source === 'string' ? source : image.src, name });
      setZoom(100);
      setOffsetX(0);
      setOffsetY(0);
      setCutout(null);
      setSegmentError('');
      setExportError('');
    } catch (error) {
      if (request !== photoRequest.current || signal?.aborted) return;
      const message = error instanceof Error && error.message.startsWith('Pilih berkas')
        ? error.message : 'Foto tidak dapat dibaca. Pilih foto lain.';
      setPhotoError(message);
      throw new Error(message);
    } finally {
      if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
      if (request === photoRequest.current) setLoadingPhoto(false);
    }
  }

  const isolated = cutout?.portrait === portrait ? cutout?.result : undefined;
  useEffect(() => {
    if (!active || style !== 'B' || !portrait || isolated) return;
    let current = true;
    setSegmentError('');
    segmentCitizenPortrait(portrait.image).then((result) => {
      if (current) setCutout({ portrait, result });
    }).catch(() => {
      if (current) setSegmentError('Subjek belum berhasil dipisahkan. Coba lagi atau pilih potret dengan latar yang lebih sederhana.');
    });
    return () => { current = false; };
  }, [active, style, portrait, isolated, segmentAttempt]);

  const settings = useMemo(() => ({
    style, background, handColor, sizeSpec: format.size,
    photo: portrait?.image ?? null,
    cutoutPhoto: isolated?.image ?? null,
    cutoutMetrics: isolated?.metrics ?? null,
    photoScale: zoom / 100,
    photoOffsetX: (offsetX / 100) * format.size.width,
    photoOffsetY: (offsetY / 100) * format.size.height,
  }), [style, background, handColor, format, portrait, isolated, zoom, offsetX, offsetY]);
  const [rendered, setRendered] = useState<{ settings: typeof settings; frame: HTMLCanvasElement } | null>(null);

  useEffect(() => {
    if (!active) return;
    let current = true;
    const frame = document.createElement('canvas');
    setRenderError('');
    renderCitizenCanvas(frame, settings).then(() => {
      const canvas = preview.current;
      if (!current || !canvas) return;
      canvas.width = frame.width;
      canvas.height = frame.height;
      canvas.getContext('2d')?.drawImage(frame, 0, 0);
      setRendered({ settings, frame });
    }).catch(() => {
      if (current) setRenderError('Pratinjau belum dapat ditampilkan. Muat ulang halaman untuk mencoba lagi.');
    });
    return () => { current = false; };
  }, [active, settings]);

  const ready = Boolean(portrait && !loadingPhoto && (style === 'A' || isolated) && rendered?.settings === settings);
  async function download(formatId: 'png' | 'jpg') {
    if (!ready || !rendered || exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await saveCanvas(rendered.frame, `saya-jakarta_${style.toLowerCase()}_${format.id}`, formatId);
    } catch {
      setExportError('Gambar belum berhasil diunduh. Coba lagi.');
    } finally {
      if (mounted.current) setExporting(false);
    }
  }

  async function generateCaption() {
    if (generating) return;
    const controller = new AbortController();
    captionRequest.current = controller;
    setGenerating(true);
    setCaptionError('');
    try {
      const response = await fetch('/api/citizen-caption', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topic.trim() }), signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || typeof data.caption !== 'string' || !data.caption.trim()) {
        throw new Error(data.error || 'Keterangan belum berhasil dibuat. Coba lagi atau tulis keterangan sendiri.');
      }
      if (!controller.signal.aborted) setCaption(ensureOfficialHashtags(data.caption));
    } catch (error) {
      if (!controller.signal.aborted) setCaptionError(error instanceof Error ? error.message : 'Keterangan belum berhasil dibuat.');
    } finally {
      if (!controller.signal.aborted) setGenerating(false);
    }
  }

  const pendingSegmentation = style === 'B' && portrait && !isolated;
  if (!active) return null;
  return (
    <section aria-label="Ekspresi pribadi" className="studio-citizen-workspace grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,380px)] lg:items-start">
      <div className="studio-proof-shell min-w-0 lg:sticky lg:top-6">
      <section className={`${section} studio-proof overflow-hidden`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Pratinjau potret</h2>
          <p aria-live="polite" aria-atomic="true" className="w-full text-sm tabular-nums">
            <span className="font-semibold">{format.label}</span>
            {' · '}
            <span className="whitespace-nowrap">{format.size.width} × {format.size.height} px</span>
          </p>
        </div>
        <div className="studio-canvas mt-3 flex justify-center rounded-xl p-3 sm:p-5">
          <canvas ref={preview} aria-label="Pratinjau potret Saya Jakarta"
            className={`block h-auto max-w-full rounded border border-brand-line object-contain ${portrait ? 'max-h-[58vh]' : 'max-h-[clamp(10rem,calc(100svh_-_23rem),42svh)] lg:max-h-[58vh]'}`} />
        </div>
        {pendingSegmentation && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {segmentError ? (
              <>
                <span>{segmentError}</span>
                <button type="button" className={button} onClick={() => setSegmentAttempt(value => value + 1)}>
                  Coba lagi
                </button>
              </>
            ) : (
              <><Loader2 size={16} className="animate-spin" /> Memisahkan subjek dari latar…</>
            )}
          </div>
        )}
        {(renderError || exportError) && <p role="alert" className="mt-2 text-sm">{renderError || exportError}</p>}
        {portrait ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={`${button} studio-primary-action inline-flex items-center gap-2`} disabled={!ready || exporting} onClick={() => download('png')}>
              <Download size={16} /> {pngLabel}
            </button>
            <button type="button" className={`${button} inline-flex items-center gap-2`} disabled={!ready || exporting} onClick={() => download('jpg')}>
              <Download size={16} /> Unduh JPG
            </button>
          </div>
        ) : (
          <a href="#citizen-photo-sources"
            className={`${activeButton} mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 sm:w-auto`}>
            <ImagePlus size={16} aria-hidden="true" /> Pilih foto
          </a>
        )}
      </section>
      </div>

      <div className="grid min-w-0 gap-5">
        <section className={section}>
          <h2 className="text-lg font-bold">Potret Saya Jakarta</h2>
          <div role="group" aria-label="Gaya potret" className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={style === 'A'} className={style === 'A' ? activeButton : button}
              onClick={() => {
                setStyle('A');
                setZoom(value => Math.max(value, 100));
              }}>
              Gaya A · Masker tangan
            </button>
            <button type="button" aria-pressed={style === 'B'} className={style === 'B' ? activeButton : button} onClick={() => setStyle('B')}>
              Gaya B · Potret timbul
            </button>
          </div>
          <p className="mt-2 text-sm">
            {style === 'A'
              ? 'Foto mengisi siluet tangan utuh dengan 5 jari.'
              : 'Kepala dan tangan muncul di atas siluet. Bagian bawah tubuh mengikuti lekukan telapak.'}
          </p>
          <div id="citizen-photo-sources" role="group" aria-label="Sumber foto potret" tabIndex={-1} className="mt-4 scroll-mt-4">
            <PhotoSourceTabs
              key={uploadVersion}
              draft={photoDraft}
              logoCorner="top-left"
              aspectRatio={photoAspectRatio(format.size.width, format.size.height)}
              onPhoto={(file, signal) => selectPhoto(file, 'Foto dari AI', signal)}
            >
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {PRESET_PHOTOS.map((photo) => (
                  <button key={photo.id} type="button" aria-pressed={portrait?.source === photo.src}
                    className={`min-w-0 overflow-hidden rounded-md border text-left ${portrait?.source === photo.src ? 'border-[#139BFA] ring-1 ring-[#139BFA]' : 'border-brand-line'}`}
                    onClick={() => void selectPhoto(photo.src, photo.title).catch(() => {})}>
                    <img src={photo.thumbnailSrc} alt="" className="aspect-[4/5] w-full object-cover" />
                    <span className="block p-1 text-xs font-medium">{photo.title}</span>
                  </button>
                ))}
              </div>
            </PhotoSourceTabs>
          </div>
          <label className={`${button} relative mt-3 flex cursor-pointer items-center justify-center gap-2 focus-within:outline-2 focus-within:outline-[#139BFA]`}>
            <Upload size={16} /> Unggah potret
            <input aria-label="Unggah potret" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                photoDraft.update({ source: 'presets' });
                setUploadVersion(value => value + 1);
                void selectPhoto(file, file.name).catch(() => {});
              }} />
          </label>
          <p role="status" className="mt-2 break-words text-sm">
            {loadingPhoto ? 'Memuat potret…' : photoError || (portrait ? `Foto terpilih: ${portrait.name}` : 'Pilih foto galeri atau unggah potret Anda.')}
          </p>
        </section>

        <section className={section}>
          <h2 className="text-lg font-bold">Tampilan</h2>
          <label htmlFor="citizen-size" className="mt-3 block text-sm">Ukuran gambar</label>
          <select id="citizen-size" className={field} value={format.id}
            onChange={event => setFormat(formats.find(item => item.id === event.target.value) ?? formats[0])}>
            {formats.map(item => <option key={item.id} value={item.id}>{item.label} · {item.size.width} × {item.size.height} px</option>)}
          </select>
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Warna latar</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {(['white', 'ink'] as const).map(color => (
                <button key={color} type="button" onClick={() => setBackground(color)} aria-pressed={color === background} className={color === background ? activeButton : button}>
                  {color === 'white' ? 'Putih' : 'Gelap'}
                </button>
              ))}
            </div>
          </fieldset>
          {style === 'B' && (
            <fieldset className="mt-4">
              <legend className="text-sm font-medium">Warna siluet</legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {ABAD_HAND_COLORS.map(color => (
                  <button key={color.id} type="button" aria-label={color.label} aria-pressed={handColor === color.id} title={color.label}
                    onClick={() => setHandColor(color.id)} className="grid size-9 place-items-center rounded-md border border-brand-line"
                    style={{ backgroundColor: color.hex, color: '#0C121D' }}>
                    {handColor === color.id && <Check size={18} />}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {portrait && (
            <details className="mt-4 border-t border-brand-line pt-3 text-sm">
              <summary className="cursor-pointer font-medium">Atur posisi foto</summary>
              {[
                { label: 'Skala', value: zoom, set: setZoom, min: style === 'A' ? 100 : 50, max: 180 },
                { label: 'Geser mendatar', value: offsetX, set: setOffsetX, min: -35, max: 35 },
                { label: 'Geser vertikal', value: offsetY, set: setOffsetY, min: -35, max: 35 },
              ].map(({ label, value, set, min, max }) => (
                <label key={label} className="mt-3 block">
                  <span className="flex justify-between">{label} <span>{value}%</span></span>
                  <input type="range" aria-label={label} min={min} max={max} value={value} onChange={event => set(Number(event.target.value))} className="w-full accent-[#139BFA]" />
                </label>
              ))}
            </details>
          )}
        </section>

        <section className={section}>
          <h2 className="text-lg font-bold">Harapan untuk Jakarta</h2>
          <label htmlFor="citizen-topic" className="mt-3 block text-sm">Topik harapan (opsional)</label>
          <input id="citizen-topic" className={field} maxLength={280} placeholder="Misalnya, taman untuk anak di dekat rumah" value={topic} onChange={event => setTopic(event.target.value)} />
          <button type="button" disabled={generating} onClick={generateCaption} className={`${activeButton} mt-3 inline-flex items-center gap-2`}>
            {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {generating ? 'Menyusun harapan…' : 'Harapan saya untuk Jakarta'}
          </button>
          {captionError && <p role="alert" className="mt-2 text-sm">{captionError}</p>}
          <label htmlFor="citizen-caption" className="mt-4 block text-sm">Keterangan media sosial</label>
          <textarea id="citizen-caption" rows={5} className={field} value={caption} disabled={generating}
            placeholder="Tulis harapan Anda untuk Jakarta…" onChange={event => setCaption(event.target.value)}
            onBlur={() => { if (caption.trim()) setCaption(ensureOfficialHashtags(caption)); }} />
          <div className="mt-2"><CopyCaptionButton caption={caption} /></div>
        </section>
      </div>
    </section>
  );
}
