import { emptyElbowFrame } from '../utils/elbowFrame';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Download, GitCompareArrows, ImagePlus, Share2 } from 'lucide-react';
import { COLOUR_SCHEMES, LAYOUTS, WORD_LIMIT } from '../templates';
import { loadQuickStoryDraft, saveQuickStoryDraft, type QuickStoryDraft, type SavedQuickStoryDraft, type StoryPosition } from '../utils/quickStoryDraft';
import { LowerCircleOption } from './LowerCircleOption';
import { CopyCaptionButton } from './CopyCaptionButton';
import { parseCaption } from '../utils/caption';
import { useImageExport } from './PhotoSave';
import { prepareCampaignCanvas } from '../utils/renderer';
import { computeSubjectMetrics, prepareCitizenSegmentation, segmentCitizenPortrait } from '../utils/segmentation';

import { PhotoEditPreview } from './PhotoEditPreview';
import { loadImageElement } from '../utils/photoEdits';
import type { PhotoPrivacyConfig } from '../utils/photoPrivacy';

const defaultLayout = LAYOUTS.find(template => template.id === 'P1')!;
const defaultScheme = COLOUR_SCHEMES.find(palette => palette.id === 'C1')!;
const steps = ['Tambah foto', 'Tulis cerita', 'Pratinjau dan unduh'];
type StoryPhoto = Awaited<ReturnType<typeof segmentCitizenPortrait>> & { file: File; source: HTMLImageElement; cutout?: Blob };
const initialPosition: StoryPosition = { x: 0, y: 0, scale: 1 };
const filename = 'saya-jakarta-cerita';
const positionLimit = 330;
type Point = { x: number; y: number };
type Gesture = { points: Map<number, Point>; anchor: Point; distance: number; position: StoryPosition };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function measureGesture(points: Map<number, Point>) {
  const [first, second] = points.values();
  return second ? {
    anchor: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
  } : { anchor: first, distance: 1 };
}
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg studio-primary-action px-4 py-2 font-semibold';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-brand-line px-4 py-2 font-medium hover:underline';

export function QuickStory({ active, onExit, privacy }: { active: boolean; privacy: PhotoPrivacyConfig | null; onExit: () => void }) {
  const { saveCanvas, saveFile, pngLabel } = useImageExport();
  const [elbowFrame, setElbowFrame] = useState(emptyElbowFrame);
  const [layout, setLayout] = useState(defaultLayout);
  const [scheme, setScheme] = useState(defaultScheme);
  const [step, setStep] = useState(0);
  const [photo, setPhoto] = useState<StoryPhoto | null>(null);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [story, setStory] = useState('');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [position, setPosition] = useState(initialPosition);
  const [expanded, setExpanded] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [originalUrl, setOriginalUrl] = useState('');
  const [draft, setDraft] = useState<QuickStoryDraft | null>(null);
  const [draftMode, setDraftMode] = useState<'loading' | 'choice' | 'editing'>('loading');
  const [draftError, setDraftError] = useState('');
  const [draftNotice, setDraftNotice] = useState('');
  const [draftBusy, setDraftBusy] = useState(false);
  const [conflict, setConflict] = useState<{ current: SavedQuickStoryDraft | null; revision: string | null } | null>(null);
  const conflictRef = useRef<typeof conflict>(null);
  const revisionRef = useRef<string | null>(null);
  const savedSnapshot = useRef<QuickStoryDraft | null>(null);
  const draftWrites = useRef(Promise.resolve());
  const [sharing, setSharing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [shareFile, setShareFile] = useState<{ input: object; file: File } | null>(null);
  const [rendered, setRendered] = useState<{ frame: HTMLCanvasElement; input: object } | null>(null);
  const design = useMemo(() => ({ photo, layout, scheme, elbowFrame }), [photo, layout, scheme, elbowFrame]);
  const [prepared, setPrepared] = useState<{ design: typeof design; draw: Awaited<ReturnType<typeof prepareCampaignCanvas>> } | null>(null);
  const drag = useRef<Gesture | null>(null);
  const livePosition = useRef(initialPosition);
  const title = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [previewScale, setPreviewScale] = useState(0.4);
  const caption = useMemo(() => parseCaption(story), [story]);
  const renderInput = useMemo(() => ({ design, caption, position }), [design, caption, position]);
  const readyFrame = rendered?.input === renderInput && !previewError ? rendered.frame : null;
  const readyShare = shareFile && readyFrame && shareFile.input === renderInput && navigator.canShare?.({ files: [shareFile.file] })
    ? shareFile.file : null;
  const photoVersion = useRef(0);
  const photoFile = photo?.file ?? null;

  useEffect(() => {
    let cancelled = false;
    void loadQuickStoryDraft().then(({ current: saved, revision }) => {
      if (cancelled) return;
      revisionRef.current = revision;
      setDraft(saved);
      setDraftMode(saved ? 'choice' : 'editing');
    }).catch(() => {
      if (cancelled) return;
      setDraftError('Draf tidak dapat disimpan di perangkat ini.');
      setDraftMode('editing');
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!photoFile) return;
    const url = URL.createObjectURL(photoFile);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const draftSnapshot = useMemo<QuickStoryDraft>(() => ({
    file: photoFile, cutout: photo?.cutout, story, rightsConfirmed, step, position, layoutId: layout.id, schemeId: scheme.id, elbowFrame,
  }), [photoFile, photo?.cutout, story, rightsConfirmed, step, position, layout, scheme, elbowFrame]);

  useEffect(() => {
    if (draftMode !== 'editing' || dragging || draftBusy || conflict || (!photoFile && !story)) return;
    const saved = savedSnapshot.current;
    if (saved && saved.file === photoFile && saved.story === story && saved.rightsConfirmed === rightsConfirmed
      && saved.layoutId === draftSnapshot.layoutId && saved.schemeId === draftSnapshot.schemeId
      && (saved.elbowFrame ?? emptyElbowFrame) === draftSnapshot.elbowFrame
      && saved.step === step && saved.position === position && saved.cutout === draftSnapshot.cutout) return;
    let superseded = false;
    draftWrites.current = draftWrites.current.then(async () => {
      if (superseded || conflictRef.current) return;
      try {
        const result = await saveQuickStoryDraft(draftSnapshot, revisionRef.current);
        if (result.status === 'conflict') {
          conflictRef.current = result;
          setConflict(result);
        } else {
          revisionRef.current = result.revision;
          savedSnapshot.current = draftSnapshot;
          setDraftError('');
        }
      } catch {
        setDraftError('Draf tidak dapat disimpan di perangkat ini.');
      }
    });
    return () => { superseded = true; };
  }, [draftMode, dragging, draftBusy, conflict, photoFile, story, rightsConfirmed, step, position, draftSnapshot]);

  useEffect(() => {
    if (active) (heading.current ?? title.current)?.focus();
  }, [active, draftMode, step]);

  useEffect(() => {
    if (!active || !photo || prepared?.design === design) return;
    let cancelled = false;
    void prepareCampaignCanvas({
      layout, scheme, elbowFrame, treatment: 'A', caption: parseCaption(''),
      originalPhoto: null, cutoutPhoto: photo.image, cutoutMetrics: photo.metrics,
      institutionLogo: null, photoOffsetX: 0, photoOffsetY: 0, photoScale: 1,
    }).then(draw => {
      if (!cancelled) setPrepared({ design, draw });
    }).catch(() => {
      if (!cancelled) setPreviewError('Aset pratinjau gagal dimuat. Periksa koneksi lalu coba lagi.');
    });
    return () => { cancelled = true; };
  }, [active, design, layout, scheme, photo, prepared, previewAttempt, elbowFrame]);

  useLayoutEffect(() => {
    const canvas = preview.current;
    if (!active || !canvas) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width) return;
      const pixels = Math.ceil(entry.contentRect.width * Math.min(window.devicePixelRatio || 1, 1.5));
      setPreviewScale(Math.min(720, pixels) / layout.width);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [active, step, layout]);

  useLayoutEffect(() => {
    const canvas = preview.current;
    if (!active || step === 0 || !canvas || !prepared || prepared.design !== design) return;
    try {
      prepared.draw(canvas, {
        caption, photoOffsetX: position.x, photoOffsetY: position.y, photoScale: position.scale, exportScale: previewScale,
      });
      setRendered({ frame: canvas, input: renderInput });
      setPreviewError('');
    } catch {
      setPreviewError('Pratinjau gagal dibuat. Ubah cerita atau kembali untuk mencoba lagi.');
    }
  }, [active, step, prepared, design, caption, position, renderInput, previewScale]);

  useEffect(() => {
    if (step !== 2 || !readyFrame || !prepared || dragging || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const frame = document.createElement('canvas');
      try {
        prepared.draw(frame, {
          caption, photoOffsetX: position.x, photoOffsetY: position.y, photoScale: position.scale,
        });
        frame.toBlob(blob => {
          if (blob && !cancelled) {
            setShareFile({ input: renderInput, file: new File([blob], filename + '.png', { type: 'image/png' }) });
          }
        }, 'image/png');
      } catch {
        if (!cancelled) setShareFile(null);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [step, readyFrame, dragging, renderInput, prepared, caption, position]);

  function warmPhotoTools() {
    void prepareCitizenSegmentation().catch(() => {
      // The upload retries initialization and reports any failure in context.
    });
  }

  function restoreDesign(saved?: QuickStoryDraft) {
    setElbowFrame(saved?.elbowFrame ?? emptyElbowFrame);
    setLayout(LAYOUTS.find(option => option.id === saved?.layoutId) ?? defaultLayout);
    setScheme(COLOUR_SCHEMES.find(option => option.id === saved?.schemeId) ?? defaultScheme);
  }

  async function selectPhoto(file: File, restored?: QuickStoryDraft, editSignal?: AbortSignal) {
    const version = ++photoVersion.current;
    if (!editSignal) setLoadingPhoto(true);
    setPhotoError('');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        if (editSignal?.aborted || version !== photoVersion.current) return false;
        setPhotoError('Foto tidak dapat dibaca. Coba berkas JPG, PNG, atau WebP.');
        return false;
      }
      let cutout;
      let cachedCutout = restored?.cutout;
      if (cachedCutout) {
        const cutoutUrl = URL.createObjectURL(cachedCutout);
        try {
          const subject = new Image();
          subject.src = cutoutUrl;
          await subject.decode();
          cutout = { image: subject, metrics: computeSubjectMetrics(subject) };
        } catch {
          cachedCutout = undefined;
        } finally {
          URL.revokeObjectURL(cutoutUrl);
        }
      }
      if (!cutout) {
        cutout = await segmentCitizenPortrait(image, () => { if (!editSignal) setProcessingPhoto(true); });
        if (cutout.image !== image) {
          cachedCutout = await fetch(cutout.image.src).then(response => response.blob()).catch(() => undefined);
        } else {
          cachedCutout = file;
        }
      }
      if (editSignal?.aborted || version !== photoVersion.current) return false;
      if (!restored) setElbowFrame(emptyElbowFrame);
      setPreviewError('');
      setPhoto({ ...cutout, file, source: image, cutout: cachedCutout });
      if (!editSignal) {
        setRightsConfirmed(restored?.rightsConfirmed ?? false);
        setPosition(restored?.position ?? initialPosition);
      }
      if (restored) {
        const restoredStep = restored.rightsConfirmed ? restored.step : 0;
        savedSnapshot.current = { ...restored, step: restoredStep };
        restoreDesign(restored);
        setStory(restored.story);
        setStep(restoredStep);
        setDraftMode('editing');
      }
      return true;
    } catch {
      if (editSignal?.aborted || version !== photoVersion.current) return false;
      setPhotoError('Subjek belum dapat dipisahkan. Coba foto dengan satu orang dan kepala terlihat utuh.');
      return false;
    } finally {
      URL.revokeObjectURL(url);
      if (version === photoVersion.current) {
        setLoadingPhoto(false);
        setProcessingPhoto(false);
      }
    }
  }

  async function applyPhotoEdit(file: File, signal: AbortSignal, kind: 'pose' | 'edges') {
    if (kind === 'pose') {
      const applied = await selectPhoto(file, undefined, signal);
      if (!applied && !signal.aborted) throw new Error('Foto hasil belum dapat dipasang.');
      return;
    }
    const version = photoVersion.current;
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImageElement(url);
      if (signal.aborted || version !== photoVersion.current) return;
      const metrics = computeSubjectMetrics(image);
      setPhoto(current => current && { ...current, image, metrics, cutout: file });
      setPreviewError('');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function goTo(nextStep: number) {
    drag.current = null;
    setDragging(false);
    setExpanded(false);
    setComparing(false);
    setRendered(null);
    setExportError('');
    setDownloaded(false);
    setStep(nextStep);
  }

  async function download() {
    if (!readyFrame || !prepared || !rightsConfirmed || exporting || sharing) return;
    setExporting(true);
    setExportError('');
    try {
      if (readyShare) {
        setDownloaded(saveFile(readyShare) === 'download');
      } else {
        const frame = document.createElement('canvas');
        prepared.draw(frame, {
          caption, photoOffsetX: position.x, photoOffsetY: position.y, photoScale: position.scale,
        });
        setDownloaded(await saveCanvas(frame, filename, 'png') === 'download');
      }
    } catch {
      setExportError('PNG gagal dibuat. Coba unduh lagi.');
    } finally {
      setExporting(false);
    }
  }

  async function resumeDraft() {
    if (!draft || loadingPhoto) return;
    if (draft.file) await selectPhoto(draft.file, draft);
    else {
      savedSnapshot.current = { ...draft, rightsConfirmed: false, step: 0, position: initialPosition };
      restoreDesign(draft);
      setStory(draft.story);
      setDraftMode('editing');
    }
  }

  function clearDraftEditor() {
    savedSnapshot.current = null;
    restoreDesign();
    setPhoto(null);
    setStory('');
    setRightsConfirmed(false);
    setPosition(initialPosition);
    setDraft(null);
    setPhotoError('');
    goTo(0);
    setDraftMode('editing');
  }

  async function resolveDraft(action: 'delete' | 'reload' | 'replace') {
    if (draftBusy || loadingPhoto) return;
    setDraftBusy(true);
    setDraftError('');
    setDraftNotice('');
    try {
      await draftWrites.current;
      const pending = conflictRef.current;
      if (action === 'delete' && pending) return;
      if (action === 'reload') {
        const { current: latest, revision } = await loadQuickStoryDraft();
        if (latest?.file) {
          const loaded = await selectPhoto(latest.file, latest);
          if (!loaded) {
            setDraftError('Foto draf tersimpan gagal dimuat. Perubahan di tab ini masih tersedia.');
            return;
          }
          goTo(latest.rightsConfirmed ? latest.step : 0);
        } else {
          clearDraftEditor();
          if (latest) {
            savedSnapshot.current = { ...latest, rightsConfirmed: false, step: 0, position: initialPosition };
            restoreDesign(latest);
            setStory(latest.story);
          }
        }
        revisionRef.current = revision;
      } else {
        if (action === 'replace' && !pending) return;
        const result = await saveQuickStoryDraft(
          action === 'delete' ? null : draftSnapshot,
          pending ? pending.revision : revisionRef.current,
        );
        if (result.status === 'conflict') {
          conflictRef.current = result;
          setConflict(result);
          return;
        }
        revisionRef.current = result.revision;
        if (action === 'delete') clearDraftEditor();
        else savedSnapshot.current = draftSnapshot;
      }
      conflictRef.current = null;
      setConflict(null);
      setDraftNotice(action === 'replace' ? 'Versi tab ini telah disimpan.'
        : action === 'delete' || !savedSnapshot.current ? 'Draf tersimpan telah dihapus.'
          : 'Versi tersimpan telah dimuat.');
    } catch {
      setDraftError('Draf gagal diperbarui. Coba lagi.');
    } finally {
      setDraftBusy(false);
    }
  }

  function confirmDeleteDraft() {
    if (window.confirm('Hapus foto, cerita, dan pengaturan dari draf ini?')) void resolveDraft('delete');
  }

  function startPortrait(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || (!readyFrame && !drag.current)) return;
    const points = drag.current?.points ?? new Map<number, Point>();
    if (points.size >= 2) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!drag.current) livePosition.current = position;
    drag.current = { points, ...measureGesture(points), position: livePosition.current };
    setDragging(true);
  }

  function movePortrait(event: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current;
    if (!start?.points.has(event.pointerId)) return;
    start.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const bounds = event.currentTarget.getBoundingClientRect();
    const { anchor, distance } = measureGesture(start.points);
    const scale = clamp(start.position.scale * distance / start.distance, 0.6, 1.8);
    const ratio = scale / start.position.scale;
    const pointX = (start.anchor.x - bounds.left) * layout.width / bounds.width;
    const pointY = (start.anchor.y - bounds.top) * layout.height / bounds.height;
    const x = start.position.x + (anchor.x - start.anchor.x) * layout.width / bounds.width
      + (pointX - layout.circle.cx - start.position.x) * (1 - ratio);
    const y = start.position.y + (anchor.y - start.anchor.y) * layout.height / bounds.height
      + (pointY - layout.circle.cy - start.position.y) * (1 - ratio);
    const next = { x: clamp(x, -positionLimit, positionLimit), y: clamp(y, -positionLimit, positionLimit), scale };
    livePosition.current = next;
    setPosition(next);
  }

  function endPortrait(event: PointerEvent<HTMLCanvasElement>) {
    const gesture = drag.current;
    if (!gesture?.points.delete(event.pointerId)) return;
    if (gesture.points.size) {
      drag.current = { points: gesture.points, ...measureGesture(gesture.points), position: livePosition.current };
    } else {
      drag.current = null;
      setDragging(false);
    }
  }

  async function share() {
    if (!readyShare || sharing || exporting) return;
    setSharing(true);
    setExportError('');
    try {
      await navigator.share({ files: [readyShare], text: caption.fullText });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setExportError('Gambar gagal dibagikan. Anda dapat mengunduh PNG.');
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <section hidden={!active} data-quick-story aria-labelledby="quick-story-title" className="studio-quick-shell mx-auto max-w-2xl">
      <div className="studio-editor-panel studio-quick-core rounded-xl border border-brand-line bg-brand-surface p-4 sm:p-8">
        <header className="quick-story-heading">
          <h1 ref={title} tabIndex={-1} id="quick-story-title" className="text-2xl leading-tight sm:text-3xl">Bagikan cerita saya</h1>
          <button type="button" onClick={onExit} className={secondary}>Buka editor lengkap</button>
        </header>
        {draftError && <p role="alert" className="mt-2 text-sm">{draftError}</p>}
        {draftNotice && !conflict && <p role="status" className="mt-2 text-sm text-brand-quiet">{draftNotice}</p>}
        {conflict && (
          <section aria-labelledby="quick-story-conflict" className="mt-4 space-y-4 rounded-xl border border-brand-line bg-[var(--page)] p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <GitCompareArrows aria-hidden="true" size={20} className="mt-0.5 shrink-0 text-brand-quiet" />
              <div role="alert" className="min-w-0 space-y-1">
                <h2 id="quick-story-conflict" className="text-base font-semibold">
                  {conflict.current ? 'Draf diubah di tab lain' : 'Draf dihapus di tab lain'}
                </h2>
                <p className="text-sm text-brand-quiet">
                  {photoFile || story ? 'Simpan otomatis dijeda. Pilih versi yang ingin Anda simpan.'
                    : 'Muat versi terbaru sebelum melanjutkan.'}
                </p>
              </div>
            </div>
            <dl className="grid gap-2 sm:grid-cols-2">
              <div className="studio-detail-card min-w-0 rounded-lg border border-brand-line bg-brand-surface p-3">
                <dt className="text-sm font-semibold">Versi tersimpan</dt>
                <dd className="mt-1 line-clamp-2 text-sm wrap-anywhere text-brand-quiet">
                  {conflict.current?.story.trim() ? parseCaption(conflict.current.story).fullText
                    : conflict.current ? 'Cerita belum ditulis.' : 'Tidak ada draf tersimpan.'}
                </dd>
              </div>
              <div className="studio-detail-card min-w-0 rounded-lg border border-brand-line bg-brand-surface p-3">
                <dt className="text-sm font-semibold">Versi tab ini</dt>
                <dd className="mt-1 line-clamp-2 text-sm wrap-anywhere text-brand-quiet">
                  {story.trim() ? caption.fullText : photoFile ? 'Cerita belum ditulis.' : 'Tidak ada perubahan di tab ini.'}
                </dd>
              </div>
            </dl>
            {draftBusy && <p role="status" className="text-sm text-brand-quiet">Memperbarui draf…</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primary} disabled={draftBusy || loadingPhoto || (!photoFile && !story)}
                onClick={() => {
                  if (window.confirm('Ganti draf tersimpan dengan perubahan dari tab ini?')) void resolveDraft('replace');
                }}>Simpan versi tab ini</button>
              <button type="button" className={secondary} disabled={draftBusy || loadingPhoto}
                onClick={() => {
                  if (window.confirm('Muat versi terbaru dan buang perubahan yang belum tersimpan di tab ini?')) void resolveDraft('reload');
                }}>Muat versi terbaru</button>
            </div>
          </section>
        )}
        {draftMode === 'loading' && <p role="status" className="mt-3">Memeriksa draf…</p>}
        {draftMode === 'choice' && (
          <div className="mt-4 space-y-3">
            <p>Draf tersimpan di perangkat ini.</p>
            {loadingPhoto && <p role="status">Menyiapkan foto draf…</p>}
            {photoError && <p role="alert">{photoError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primary} disabled={loadingPhoto} onClick={() => void resumeDraft()}>Lanjutkan draf</button>
              <button type="button" className={secondary} disabled={loadingPhoto || draftBusy || Boolean(conflict)} onClick={confirmDeleteDraft}>Hapus draf</button>
            </div>
          </div>
        )}
        {draftMode === 'editing' && <>
        <ol aria-label="Langkah pembuatan visual" className="quick-story-steps my-4 grid grid-cols-3 gap-1 text-xs sm:text-sm">
          {steps.map((label, index) => (
            <li key={label} aria-current={index === step ? 'step' : undefined}
              className="min-w-0 rounded-md px-2 py-2 leading-tight wrap-anywhere">
              {index + 1}. {label}
            </li>
          ))}
        </ol>

        <div key={step} className="quick-story-step">
        <h2 ref={heading} tabIndex={-1} className="text-xl">{steps[step]}</h2>
        <div className="my-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">Ukuran dan tata letak
            <select value={layout.id} onChange={event => {
              setLayout(LAYOUTS.find(option => option.id === event.target.value)!);
              setDownloaded(false);
            }} className="min-h-11 w-full rounded-lg border border-brand-line bg-brand-surface px-2">
              {LAYOUTS.map(option => <option key={option.id} value={option.id}>{option.name} · {option.width} × {option.height}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Skema warna
            <select value={scheme.id} onChange={event => {
              setScheme(COLOUR_SCHEMES.find(option => option.id === event.target.value)!);
              setDownloaded(false);
            }} className="min-h-11 w-full rounded-lg border border-brand-line bg-brand-surface px-2">
              {COLOUR_SCHEMES.map(option => <option key={option.id} value={option.id}>{option.id} · {option.name}</option>)}
            </select>
          </label>
        </div>
        {step === 0 && (
          <div className="mt-3 space-y-4">
            <div className="space-y-2 text-brand-quiet">
              <p>Pilih foto JPG, PNG, atau WebP dengan satu orang dan kepala terlihat utuh.</p>
              <p className="text-sm">Latar dipisahkan di perangkat agar kepala terlihat di luar lingkaran.</p>
              <p id="quick-story-storage" className="text-sm">Foto dan cerita tersimpan sebagai draf di browser ini. Gunakan Hapus draf untuk menghapusnya.</p>
            </div>
            <label className={`relative cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 ${secondary}`}>
              <ImagePlus size={18} aria-hidden="true" />
              {photo ? 'Ganti foto' : 'Pilih foto'}
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="quick-story-storage" disabled={loadingPhoto}
                className="absolute inset-0 cursor-pointer opacity-0"
                onPointerDown={warmPhotoTools}
                onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) void selectPhoto(file);
                }} />
            </label>
            {loadingPhoto && <p role="status">{processingPhoto ? 'Memisahkan subjek dari latar…' : 'Menyiapkan alat foto…'}</p>}
            {photoError && <p role="alert">{photoError}</p>}
            {photo && <>
              <p className="break-words text-sm text-brand-quiet">Foto dipilih: {photo.file.name}</p>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={rightsConfirmed}
                  onChange={event => setRightsConfirmed(event.target.checked)} />
                Saya berhak menggunakan foto ini.
              </label>
              {active && !loadingPhoto && !conflict && (privacy?.handPoseAvailable || privacy?.refinementAvailable) && (
                <PhotoEditPreview image={photo.source} allowed={rightsConfirmed}
                  enablePose={privacy.handPoseAvailable} enableEdges={privacy.refinementAvailable}
                  getPhotoVersion={() => photoVersion.current} applyPhoto={applyPhotoEdit} />
              )}
            </>}
          </div>
        )}
        {step > 0 && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-brand-quiet">{layout.name} · {layout.width} × {layout.height} px</p>
              {step === 1 && <button type="button" className={secondary} aria-expanded={expanded}
                aria-controls="quick-story-artwork" onClick={() => setExpanded(value => !value)}>
                {expanded ? 'Perkecil pratinjau' : 'Perbesar pratinjau'}
              </button>}
              {step === 2 && <button type="button" className={secondary} aria-pressed={comparing}
                onClick={() => setComparing(value => !value)}>
                {comparing ? 'Lihat hasil potongan' : 'Bandingkan foto asli'}
              </button>}
            </div>
            {previewError && (
              <div className="space-y-2">
                <p role="alert">{previewError}</p>
                <button type="button" className={secondary} onClick={() => {
                  setPreviewError('');
                  setPrepared(null);
                  setPreviewAttempt(attempt => attempt + 1);
                }}>Coba lagi pratinjau</button>
              </div>
            )}
            <div id="quick-story-artwork" className="studio-canvas relative flex justify-center rounded-xl p-3">
              {!readyFrame && !previewError && !comparing && <p role="status" className="absolute inset-0 grid place-items-center">Membuat pratinjau…</p>}
              {comparing && <img src={originalUrl} alt="Foto asli sebelum latar dipisahkan" className="max-h-[55svh] max-w-full object-contain" />}
              <canvas key="artwork" ref={preview} width={layout.width} height={layout.height}
                aria-label={`Pratinjau: ${caption.fullText}`}
                onPointerDown={step === 2 ? startPortrait : undefined}
                onPointerMove={step === 2 ? movePortrait : undefined}
                onPointerUp={endPortrait}
                onPointerCancel={endPortrait}
                onLostPointerCapture={endPortrait}
                style={{ aspectRatio: `${layout.width} / ${layout.height}`, maxWidth: step === 2 || expanded ? `${55 * layout.width / layout.height}svh` : '8rem' }}
                className={`h-auto w-full rounded object-contain ${step === 2 ? 'touch-none cursor-grab active:cursor-grabbing' : ''} ${comparing ? 'hidden' : readyFrame ? '' : 'invisible'}`} />
            </div>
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
          <div className="mt-4 space-y-4">
            <fieldset className="grid gap-3 rounded-xl border border-brand-line p-4 sm:grid-cols-3">
              <legend className="px-1 font-semibold">Atur posisi foto</legend>
              <p className="text-sm text-brand-quiet sm:col-span-3">Seret untuk menggeser, cubit untuk zoom, atau gunakan penggeser.</p>
              <label className="grid gap-1">Geser mendatar
                <input type="range" min={-positionLimit} max={positionLimit} value={Math.round(position.x)} className="h-11 w-full accent-brand-ink"
                  onChange={event => setPosition({ ...position, x: Number(event.target.value) })} />
              </label>
              <label className="grid gap-1">Geser vertikal
                <input type="range" min={-positionLimit} max={positionLimit} value={Math.round(position.y)} className="h-11 w-full accent-brand-ink"
                  onChange={event => setPosition({ ...position, y: Number(event.target.value) })} />
              </label>
              <label className="grid gap-1">Zoom ({Math.round(position.scale * 100)}%)
                <input type="range" min={60} max={180} value={Math.round(position.scale * 100)} className="h-11 w-full accent-brand-ink"
                  onChange={event => setPosition({ ...position, scale: Number(event.target.value) / 100 })} />
              </label>
              <div className="sm:col-span-3">
                <LowerCircleOption frame={elbowFrame} photo={photo?.image ?? null} onChange={setElbowFrame} />
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-3">
                <button type="button" className={secondary} onClick={() => setPosition(initialPosition)}>Atur ulang posisi</button>
                <button type="button" className={secondary} onClick={() => goTo(0)}>Ganti foto</button>
              </div>
            </fieldset>
            {exportError && <p role="alert">{exportError}</p>}
            {downloaded && <p role="status">Unduhan PNG dimulai.</p>}
          </div>
        )}

        </div>
        <div className="quick-story-actions sticky bottom-0 mt-5 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-brand-line p-3">
          {step === 0 && !loadingPhoto && (!photo || !rightsConfirmed) && (
            <p className="w-full text-sm text-brand-quiet sm:w-auto sm:flex-1">
              {photo ? 'Konfirmasi hak guna foto untuk melanjutkan.' : 'Tambahkan foto untuk melanjutkan.'}
            </p>
          )}
          {step > 0 && <button type="button" className={secondary} disabled={exporting || sharing} onClick={() => goTo(step - 1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Kembali
          </button>}
          {step < 2 ? <button type="button" className={primary}
            disabled={step === 0 ? !photo || !rightsConfirmed || loadingPhoto : caption.isEmpty || caption.isOverLimit}
            onClick={() => goTo(step + 1)}>
            {step === 0 ? 'Lanjut ke cerita' : 'Lihat pratinjau'} <ArrowRight size={16} aria-hidden="true" />
          </button> : <button type="button" className={primary} disabled={!readyFrame || exporting || sharing} onClick={() => void download()}>
            <Download size={16} aria-hidden="true" /> {exporting ? 'Menyiapkan PNG…' : pngLabel}
          </button>}
        </div>
        {step === 2 && readyFrame && (
          <div className="quick-story-sharing mt-2 flex flex-wrap items-center gap-3">
            {readyShare && <button type="button" className={secondary} disabled={sharing || exporting} onClick={() => void share()}>
              <Share2 size={16} aria-hidden="true" /> Bagikan gambar
            </button>}
            <CopyCaptionButton caption={caption.fullText} />
          </div>
        )}
        {(photo || story) && <button type="button" className="mt-4 min-h-11 text-sm underline" disabled={loadingPhoto || exporting || sharing || draftBusy || Boolean(conflict)}
          onClick={confirmDeleteDraft}>Hapus draf</button>}
        </>}
      </div>
    </section>
  );
}
