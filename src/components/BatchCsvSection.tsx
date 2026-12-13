import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  FolderArchive,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ABAD_HAND_COLORS,
  AbadBgKey,
  AbadHandColorKey,
  AbadLogoLang,
  AbadSizeId,
  AbadTemplateId,
  CoBrandingLockupId,
  CoBrandingSystemId,
  LayoutId,
  PHOTO_FILTERS,
  PaletteKey,
  PhotoFilterId,
  SchemeId,
  TREATMENTS,
  TreatmentId,
  WORD_LIMIT,
} from '../templates';
import {
  BatchCsvRow,
  EvaluatedBatchRow,
  ResolvedPhotoSource,
  buildBatchPngFilename,
  buildSampleCsvContent,
  evaluateBatchRows,
  parseBatchCsv,
} from '../utils/batchCsv';
import { MeasuredLogo, renderAbadCanvas, renderCampaignCanvas } from '../utils/renderer';
import {
  SubjectMetrics,
  computeSubjectMetrics,
  hasRealTransparency,
  segmentInBrowser,
} from '../utils/segmentation';
import { ZipEntry, createZipBlob } from '../utils/zip';

const SWATCH_BG_CLASS: Record<PaletteKey, string> = {
  red: 'bg-[#FC482E]',
  blue: 'bg-[#139BFA]',
  green: 'bg-[#05D1A8]',
  ink: 'bg-[#0C121D]',
  purple: 'bg-[#9777C9]',
  yellow: 'bg-[#F8CC00]',
  white: 'bg-[#FFFFFF]',
};

export type BatchPreviewPayload =
  | {
      kind: 'saya-jakarta';
      photoSource: NonNullable<ResolvedPhotoSource>;
      captionRaw: string;
      layoutId: LayoutId;
      schemeId: SchemeId;
      treatment: TreatmentId;
      photoFilter?: PhotoFilterId;
    }
  | {
      kind: '5-abad';
      photoSource: NonNullable<ResolvedPhotoSource>;
      headline: string;
      subheadline: string;
      sizeId: AbadSizeId;
      templateId: AbadTemplateId;
      background: AbadBgKey;
      handColor: AbadHandColorKey;
      coBrandingSystem: CoBrandingSystemId;
      coBrandingLockup: CoBrandingLockupId;
      photoFilter?: PhotoFilterId;
    };

interface BatchCsvSectionProps {
  sectionRef?: React.RefObject<HTMLElement | null>;
  defaultTreatment: TreatmentId;
  defaultPhotoFilter: PhotoFilterId;
  defaultCoBrandingSystem?: CoBrandingSystemId;
  defaultCoBrandingLockup?: CoBrandingLockupId;
  defaultAbadLogoLang?: AbadLogoLang;
  institutionLogo: MeasuredLogo | null;
  onPreviewRow: (params: BatchPreviewPayload) => void;
}

interface CachedPhotoAssets {
  originalImg: HTMLImageElement;
  file: File;
  cutoutByMode: Partial<
    Record<
      'A' | 'B',
      {
        cutoutImg: HTMLImageElement;
        cutoutMetrics: SubjectMetrics;
      }
    >
  >;
}

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat berkas gambar.'));
    img.src = src;
  });
}

async function encodeImageForCutoutApi(
  img: HTMLImageElement,
  file: File,
): Promise<{ imageBase64: string; mimeType: string }> {
  const maxDim = 1600;
  const needsResize = Math.max(img.naturalWidth, img.naturalHeight) > maxDim;

  if (!needsResize && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      reader.readAsDataURL(file);
    });
    return {
      imageBase64: dataUrl.split(',')[1] || '',
      mimeType: file.type,
    };
  }

  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia.');
  ctx.drawImage(img, 0, 0, w, h);

  const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.92);
  return {
    imageBase64: dataUrl.split(',')[1] || '',
    mimeType,
  };
}

async function computeCutoutForBatch(
  img: HTMLImageElement,
  file: File,
  mode: 'A' | 'B',
  preferDeviceOnly: boolean,
): Promise<{ cutoutImg: HTMLImageElement; cutoutMetrics: SubjectMetrics }> {
  if (!preferDeviceOnly) {
    try {
      const payload = await encodeImageForCutoutApi(img, file);
      const resp = await fetch('/api/cutout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          treatment: mode,
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as { imageDataUrl?: string };
        if (json.imageDataUrl) {
          const cutImg = await loadImageFromUrl(json.imageDataUrl);
          if (hasRealTransparency(cutImg)) {
            return {
              cutoutImg: cutImg,
              cutoutMetrics: computeSubjectMetrics(cutImg),
            };
          }
        }
      }
    } catch {
      // Fall back to in-browser segmentation automatically
    }
  }

  const deviceDataUrl = await segmentInBrowser(img, mode);
  const cutImg = await loadImageFromUrl(deviceDataUrl);
  return {
    cutoutImg: cutImg,
    cutoutMetrics: computeSubjectMetrics(cutImg),
  };
}

function getFormattedDate(): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

export const BatchCsvSection: React.FC<BatchCsvSectionProps> = ({
  sectionRef,
  defaultTreatment,
  defaultPhotoFilter,
  defaultCoBrandingSystem = 'sistem-01',
  defaultCoBrandingLockup = 'left',
  defaultAbadLogoLang = 'id',
  institutionLogo,
  onPreviewRow,
}) => {
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvRows, setCsvRows] = useState<BatchCsvRow[]>([]);
  const [csvError, setCsvError] = useState<string | null>(null);

  const [uploadedPhotos, setUploadedPhotos] = useState<File[]>([]);
  const [rowFileOverrides, setRowFileOverrides] = useState<Record<number, File>>({});
  const [batchTreatment, setBatchTreatment] = useState<TreatmentId>(defaultTreatment);
  const [batchPhotoFilter, setBatchPhotoFilter] = useState<PhotoFilterId>(defaultPhotoFilter);
  const [preferDeviceOnly, setPreferDeviceOnly] = useState(false);
  const [isDraggingBatch, setIsDraggingBatch] = useState(false);

  const [isExportingZip, setIsExportingZip] = useState(false);
  const [exportProgress, setExportProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [exportSummary, setExportSummary] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const cancelExportRef = useRef(false);
  const assetCacheRef = useRef<Map<string, CachedPhotoAssets>>(new Map());

  const evaluatedRows: EvaluatedBatchRow[] = useMemo(() => {
    const base = evaluateBatchRows(csvRows, uploadedPhotos, batchTreatment);
    return base.map((item) => {
      const override = rowFileOverrides[item.row.rowIndex];
      if (!override) return item;

      const photoSource: ResolvedPhotoSource = {
        kind: 'upload',
        file: override,
        cacheKey: `upload:${override.name}:${override.size}:${override.lastModified}`,
        label: override.name,
      };
      const remainingErrors = item.errors.filter(
        (err) => !err.startsWith('Kolom photo_file') && !err.startsWith('Berkas "'),
      );
      return {
        ...item,
        photoSource,
        errors: remainingErrors,
        isReady: remainingErrors.length === 0,
      };
    });
  }, [csvRows, uploadedPhotos, batchTreatment, rowFileOverrides]);

  const readyRows = useMemo(
    () =>
      evaluatedRows.filter((item) => {
        if (!item.isReady || !item.photoSource) return false;
        if (item.row.rowKind === '5-abad') {
          return Boolean(item.row.abadSize && item.row.abadScheme);
        }
        return Boolean(item.row.layout && item.row.scheme);
      }),
    [evaluatedRows],
  );

  const unmatchedPhotoCount = useMemo(
    () => evaluatedRows.filter((item) => !item.photoSource).length,
    [evaluatedRows],
  );

  const mergeUploadedPhotos = (incoming: File[]) => {
    if (incoming.length === 0) return;
    setUploadedPhotos((prev) => {
      const byName = new Map<string, File>();
      for (const f of prev) {
        byName.set(f.name.toLowerCase(), f);
      }
      for (const f of incoming) {
        byName.set(f.name.toLowerCase(), f);
      }
      return Array.from(byName.values());
    });
    setExportSummary(null);
    setExportError(null);
  };

  const loadCsvFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = parseBatchCsv(text);
      setCsvFileName(file.name);
      setCsvRows(result.rows);
      setCsvError(result.error);
      setRowFileOverrides({});
      setExportSummary(null);
      setExportError(null);
    } catch {
      setCsvError('Gagal membaca berkas CSV. Pastikan berkas berformat teks UTF-8.');
    }
  };

  const handleCsvInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadCsvFile(file);
  };

  const handlePhotosInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    mergeUploadedPhotos(files);
  };

  const handleBatchDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingBatch(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length === 0) return;

    const csvFile = dropped.find(
      (f) => f.name.toLowerCase().endsWith('.csv') || f.type === 'text/csv',
    );
    const imageFiles = dropped.filter((f) =>
      /\.(jpe?g|png|webp)$/i.test(f.name) ||
      ['image/jpeg', 'image/png', 'image/webp'].includes(f.type),
    );

    if (imageFiles.length > 0) {
      mergeUploadedPhotos(imageFiles);
    }
    if (csvFile) {
      await loadCsvFile(csvFile);
    }
  };

  const handleDownloadSampleCsv = () => {
    const csvContent = buildSampleCsvContent();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'contoh-batch-saya-jakarta.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleClearBatch = () => {
    cancelExportRef.current = true;
    setCsvFileName(null);
    setCsvRows([]);
    setCsvError(null);
    setUploadedPhotos([]);
    setRowFileOverrides({});
    setExportProgress(null);
    setExportSummary(null);
    setExportError(null);
  };

  const loadPhotoAssetsForSource = async (
    source: NonNullable<ResolvedPhotoSource>,
  ): Promise<CachedPhotoAssets> => {
    const cached = assetCacheRef.current.get(source.cacheKey);
    if (cached) return cached;

    let file: File;
    if (source.kind === 'upload') {
      file = source.file;
    } else {
      const resp = await fetch(source.preset.src);
      if (!resp.ok) {
        throw new Error(`Gagal memuat foto prasetel ${source.preset.id}.`);
      }
      const blob = await resp.blob();
      file = new File([blob], `${source.preset.id}.jpg`, {
        type: blob.type || 'image/jpeg',
      });
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const originalImg = await loadImageFromUrl(objectUrl);
      const entry: CachedPhotoAssets = {
        originalImg,
        file,
        cutoutByMode: {},
      };
      assetCacheRef.current.set(source.cacheKey, entry);
      return entry;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleExportZip = async (exportScale: 1 | 2) => {
    if (readyRows.length === 0 || isExportingZip) return;

    cancelExportRef.current = false;
    setIsExportingZip(true);
    setExportSummary(null);
    setExportError(null);

    try {
      const zipEntries: ZipEntry[] = [];
      const usedFilenames = new Set<string>();
      const total = readyRows.length;

      for (let i = 0; i < total; i++) {
        if (cancelExportRef.current) {
          setExportSummary('Ekspor batch dibatalkan.');
          return;
        }

        const item = readyRows[i];
        const isAbadRow = item.row.rowKind === '5-abad';
        const photoSource = item.photoSource!;
        const effTreatment = item.effectiveTreatment;
        const effAbadTemplate = item.effectiveAbadTemplate;

        const pngFilename = isAbadRow
          ? buildBatchPngFilename(
              item.row.rowIndex,
              csvRows.length,
              item.row.abadSize!.csvCode,
              item.row.abadScheme!.code,
              item.row.photoFile,
              usedFilenames,
              '5abad-jakarta',
            )
          : buildBatchPngFilename(
              item.row.rowIndex,
              csvRows.length,
              item.row.layout!.id,
              item.row.scheme!.id,
              item.row.photoFile,
              usedFilenames,
              'saya-jakarta',
            );

        setExportProgress({
          current: i + 1,
          total,
          label: pngFilename,
        });

        const photoAssets = await loadPhotoAssetsForSource(photoSource);
        if (cancelExportRef.current) {
          setExportSummary('Ekspor batch dibatalkan.');
          return;
        }

        let cutoutImg: HTMLImageElement | null = null;
        let cutoutMetrics: SubjectMetrics | null = null;
        const needsCutout = isAbadRow
          ? effAbadTemplate === 'H1'
          : effTreatment === 'A' || effTreatment === 'B';
        const cutoutMode: 'A' | 'B' = !isAbadRow && effTreatment === 'B' ? 'B' : 'A';

        if (needsCutout) {
          let cachedCutout = photoAssets.cutoutByMode[cutoutMode];
          if (!cachedCutout) {
            cachedCutout = await computeCutoutForBatch(
              photoAssets.originalImg,
              photoAssets.file,
              cutoutMode,
              preferDeviceOnly,
            );
            photoAssets.cutoutByMode[cutoutMode] = cachedCutout;
          }
          cutoutImg = cachedCutout.cutoutImg;
          cutoutMetrics = cachedCutout.cutoutMetrics;
        }

        if (cancelExportRef.current) {
          setExportSummary('Ekspor batch dibatalkan.');
          return;
        }

        const offCanvas = document.createElement('canvas');
        if (isAbadRow) {
          const sizeSpec = item.row.abadSize!;
          const abadScheme = item.row.abadScheme!;
          const maxSide = Math.max(sizeSpec.width, sizeSpec.height);
          // Clamp ultra-large OOH 2x renders safely within browser 10,000px canvas ceiling
          const safeScale =
            exportScale === 2 && maxSide * 2 > 10000 ? Math.max(1, 10000 / maxSide) : exportScale;

          await renderAbadCanvas(offCanvas, {
            templateId: effAbadTemplate,
            sizeSpec,
            background: abadScheme.background,
            handColor: abadScheme.handColor,
            resonanceEnabled: effAbadTemplate === 'H1',
            handPreset: effAbadTemplate === 'H3' ? 'halfRight' : 'full',
            logoLang: defaultAbadLogoLang,
            coBrandingSystem: item.row.coBrandingSystemOverride ?? defaultCoBrandingSystem,
            coBrandingLockup: item.row.coBrandingLockupOverride ?? defaultCoBrandingLockup,
            institutionLogo,
            headline: item.row.abadHeadline,
            subheadline: item.row.abadSubheadline,
            originalPhoto: photoAssets.originalImg,
            cutoutPhoto: cutoutImg,
            cutoutMetrics,
            photoOffsetX: 0,
            photoOffsetY: 0,
            photoScale: 1,
            photoFilter: batchPhotoFilter,
            photoFilterIntensity: 100,
            exportScale: safeScale,
          });
        } else {
          await renderCampaignCanvas(offCanvas, {
            layout: item.row.layout!,
            scheme: item.row.scheme!,
            treatment: effTreatment,
            caption: item.row.parsedCaption,
            originalPhoto: photoAssets.originalImg,
            cutoutPhoto: cutoutImg,
            cutoutMetrics,
            institutionLogo,
            photoOffsetX: 0,
            photoOffsetY: 0,
            photoScale: 1,
            photoFilter: batchPhotoFilter,
            photoFilterIntensity: 100,
            exportScale,
          });
        }

        const pngBlob = await new Promise<Blob | null>((resolve) =>
          offCanvas.toBlob(resolve, 'image/png'),
        );
        if (!pngBlob) {
          throw new Error(`Gagal membuat PNG untuk baris #${item.row.rowIndex}.`);
        }

        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        zipEntries.push({
          filename: pngFilename,
          data: pngBytes,
        });
      }

      if (cancelExportRef.current) {
        setExportSummary('Ekspor batch dibatalkan.');
        return;
      }

      const zipBlob = createZipBlob(zipEntries);
      const zipFilename = `5abad-jakarta_batch_${getFormattedDate()}${exportScale === 2 ? '_2x' : ''}.zip`;
      const zipUrl = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = zipUrl;
      link.download = zipFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(zipUrl);

      setExportSummary(
        `Berhasil mengekspor ${zipEntries.length} berkas PNG ke dalam ${zipFilename}.`,
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat arsip ZIP.',
      );
    } finally {
      setIsExportingZip(false);
      setExportProgress(null);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="batch-csv-export"
      tabIndex={-1}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingBatch) setIsDraggingBatch(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDraggingBatch(false);
        }
      }}
      onDrop={(e) => void handleBatchDrop(e)}
      className={`studio-editor-panel mt-8 rounded-xl border bg-brand-surface p-5 transition-colors sm:p-6 ${
        isDraggingBatch
          ? 'border-[#139BFA]'
          : 'border-brand-line'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold tracking-tight text-brand-ink">
            Ekspor batch CSV untuk 5 Abad Jakarta dan Saya … Jakarta
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-brand-quiet">
            Unggah foto dan berkas CSV dengan kolom <code className="font-sans">photo_file, caption, layout, scheme</code>.
            Setiap baris menghasilkan satu gambar PNG dalam arsip ZIP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-xs font-medium text-brand-ink transition-colors hover:underline whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Unduh contoh CSV</span>
          </button>

          {(csvFileName || uploadedPhotos.length > 0) && (
            <button
              type="button"
              onClick={handleClearBatch}
              disabled={isExportingZip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line px-3 py-2 text-xs font-medium text-brand-quiet transition-colors hover:underline disabled:border-dashed whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bersihkan batch</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls Bar: 1. CSV Upload, 2. Photos Upload, 3. Batch Treatment */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 1. CSV File Picker */}
        <label className="studio-detail-card flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-brand-line bg-brand-surface px-4 py-3.5 transition-colors hover:border-[#139BFA]">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-brand-ink">
              {csvFileName ? csvFileName : 'Pilih berkas CSV'}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-normal text-brand-quiet">
              {csvRows.length > 0
                ? `${csvRows.length} baris dimuat · klik untuk ganti`
                : 'Pilih berkas .csv'}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-line bg-brand-surface px-2.5 py-1.5 text-xs font-medium text-brand-ink whitespace-nowrap shrink-0">
            <Upload className="h-3.5 w-3.5" />
            <span>Unggah CSV</span>
          </span>
          <input
            type="file"
            accept=".csv,text/csv,application/vnd.ms-excel"
            onChange={(e) => void handleCsvInputChange(e)}
            className="sr-only"
          />
        </label>

        {/* 2. Multi-Photo Picker */}
        <label className="studio-detail-card flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-brand-line bg-brand-surface px-4 py-3.5 transition-colors hover:border-[#139BFA]">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-brand-ink">
              {uploadedPhotos.length > 0
                ? `${uploadedPhotos.length} berkas foto diunggah`
                : 'Pilih berkas foto'}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-normal text-brand-quiet">
              {unmatchedPhotoCount > 0 && csvRows.length > 0
                ? `${unmatchedPhotoCount} baris masih menunggu berkas foto`
                : 'Pilih banyak JPG/PNG/WebP sekaligus atau pakai ID prasetel'}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-line bg-brand-surface px-2.5 py-1.5 text-xs font-medium text-brand-ink whitespace-nowrap shrink-0">
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Pilih foto</span>
          </span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotosInputChange}
            className="sr-only"
          />
        </label>

        {/* 3. Batch Photo Treatment */}
        <div className="studio-detail-card flex min-w-0 flex-col justify-center rounded-lg border border-brand-line bg-brand-surface px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-brand-ink">
              Perlakuan foto batch
            </span>
            {batchTreatment !== 'C' && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-brand-quiet">
                <input
                  type="checkbox"
                  checked={preferDeviceOnly}
                  onChange={(e) => setPreferDeviceOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-brand-line accent-[#139BFA]"
                />
                <span>Potong di perangkat saja</span>
              </label>
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {TREATMENTS.map((item) => {
              const active = item.id === batchTreatment;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBatchTreatment(item.id)}
                  aria-pressed={active}
                  className={`rounded-md border px-2 py-1.5 text-center text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'border-brand-line bg-brand-inverse text-brand-inverse'
                      : 'border-brand-line bg-brand-surface text-brand-ink hover:border-[#139BFA]'
                  }`}
                  title={item.label}
                >
                  {item.id === 'A' ? 'A · Orang' : item.id === 'B' ? 'B · Benda' : 'C · Lingkaran'}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <label
              htmlFor="batch-photo-filter"
              className="text-[11px] font-medium text-brand-quiet whitespace-nowrap"
            >
              Filter warna
            </label>
            <select
              id="batch-photo-filter"
              value={batchPhotoFilter}
              onChange={(e) => setBatchPhotoFilter(e.target.value as PhotoFilterId)}
              className="min-w-0 flex-1 rounded-md border border-brand-line bg-brand-surface px-2 py-1 text-[11px] font-medium text-brand-ink"
            >
              {PHOTO_FILTERS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label} ({preset.subtitle})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* CSV Parse Error */}
      {csvError && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-[#FC482E] bg-brand-surface p-3 text-xs font-medium text-brand-ink">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FC482E]" />
          <span>{csvError}</span>
        </div>
      )}

      {/* Table or Empty State */}
      {evaluatedRows.length > 0 ? (
        <div className="mt-5">
          <div className="overflow-x-auto rounded-lg border border-brand-line">
            <table className="min-w-full divide-y divide-brand-line text-left text-xs">
              <thead className="bg-brand-surface text-[11px] font-medium text-brand-ink">
                <tr>
                  <th scope="col" className="w-12 px-3 py-2.5 text-right tabular-nums">
                    #
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Berkas foto
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Teks
                  </th>
                  <th scope="col" className="w-32 px-3 py-2.5">
                    Tata letak
                  </th>
                  <th scope="col" className="w-28 px-3 py-2.5">
                    Skema
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Status
                  </th>
                  <th scope="col" className="w-24 px-3 py-2.5 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-line bg-brand-surface">
                {evaluatedRows.map((item) => {
                  const { row, photoSource, errors, warnings, isReady, effectiveTreatment } = item;
                  return (
                    <tr key={row.rowIndex}>
                      <td className="px-3 py-2.5 text-right text-[11px] text-brand-quiet tabular-nums">
                        {row.rowIndex}
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="text-[11px] font-medium text-brand-ink">
                          {row.photoFile || '—'}
                        </div>
                        {photoSource ? (
                          <div className="mt-0.5 text-[11px] text-brand-quiet">
                            {photoSource.label}
                          </div>
                        ) : (
                          <label className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-brand-ink underline">
                            <ImagePlus className="h-3 w-3" />
                            <span>Pilih berkas untuk baris ini</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                setRowFileOverrides((prev) => ({
                                  ...prev,
                                  [row.rowIndex]: file,
                                }));
                              }}
                              className="sr-only"
                            />
                          </label>
                        )}
                      </td>

                      <td className="max-w-md px-3 py-2.5">
                        {row.rowKind === '5-abad' ? (
                          <>
                            <div className="font-bold text-brand-ink">
                              {row.abadHeadline || '—'}
                            </div>
                            {row.abadSubheadline && (
                              <div className="mt-0.5 text-[11px] font-medium text-brand-quiet">
                                {row.abadSubheadline}
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <div className="font-medium text-brand-ink">
                              {row.parsedCaption.fullText}
                            </div>
                            <div
                              className={`mt-0.5 text-[11px] tabular-nums ${
                                row.parsedCaption.isOverLimit
                                  ? 'text-[#FC482E]'
                                  : 'text-brand-quiet'
                              }`}
                            >
                              {row.parsedCaption.wordCount} / {WORD_LIMIT} kata
                            </div>
                          </>
                        )}
                      </td>

                      <td className="px-3 py-2.5 tabular-nums">
                        {row.rowKind === '5-abad' && row.abadSize ? (
                          <div>
                            <span className="font-medium text-brand-ink">
                              {row.abadSize.name}
                            </span>
                            <div className="text-[11px] text-brand-quiet">
                              {row.abadSize.width}×{row.abadSize.height}
                            </div>
                          </div>
                        ) : row.layout ? (
                          <div>
                            <span className="font-medium text-brand-ink">
                              {row.layout.id}
                            </span>
                            <span className="ml-1.5 text-[11px] text-brand-quiet">
                              {row.layout.width}×{row.layout.height}
                            </span>
                          </div>
                        ) : (
                          <span className="font-medium text-brand-ink">
                            {row.layoutRaw || '—'}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        {row.rowKind === '5-abad' && row.abadScheme ? (
                          <div className="flex items-center gap-1.5">
                            <span className="flex overflow-hidden rounded-xs border border-brand-line">
                              <span
                                className={`h-3.5 w-2.5 ${SWATCH_BG_CLASS[row.abadScheme.background]}`}
                              />
                              <span
                                className={`h-3.5 w-2.5 ${SWATCH_BG_CLASS[row.abadScheme.handColor]}`}
                              />
                            </span>
                            <span className="font-medium text-brand-ink" title={row.abadScheme.code}>
                              {row.abadScheme.background === 'ink' ? 'Gelap' : 'Putih'} ·{' '}
                              {ABAD_HAND_COLORS.find((color) => color.id === row.abadScheme?.handColor)?.label.toLowerCase()}
                            </span>
                          </div>
                        ) : row.scheme ? (
                          <div className="flex items-center gap-1.5">
                            <span className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-brand-line">
                              <span
                                className={`h-2 w-2 ${SWATCH_BG_CLASS[row.scheme.photoPanel]}`}
                              />
                              <span className={`h-2 w-2 ${SWATCH_BG_CLASS[row.scheme.circle]}`} />
                              <span
                                className={`h-2 w-2 ${SWATCH_BG_CLASS[row.scheme.quotePanel]}`}
                              />
                              <span
                                className={`h-2 w-2 ${SWATCH_BG_CLASS[row.scheme.quoteMarks]}`}
                              />
                            </span>
                            <span className="font-medium text-brand-ink">
                              {row.scheme.id}
                            </span>
                          </div>
                        ) : (
                          <span className="font-medium text-brand-ink">
                            {row.schemeRaw || '—'}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        {isReady ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1 font-medium text-brand-ink">
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#05D1A8]" />
                              <span>Siap</span>
                            </div>
                            {warnings.map((w, idx) => (
                              <div
                                key={idx}
                                className="text-[11px] text-brand-ink"
                              >
                                {w}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="space-y-0.5 text-[11px] font-medium text-brand-ink">
                            {errors.map((err, idx) => (
                              <div key={idx} className="flex items-start gap-1">
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#FC482E]" />
                                <span>{err}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-right">
                        {isReady &&
                        photoSource &&
                        row.rowKind === '5-abad' &&
                        row.abadSize &&
                        row.abadScheme ? (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewRow({
                                kind: '5-abad',
                                photoSource,
                                headline: row.abadHeadline,
                                subheadline: row.abadSubheadline,
                                sizeId: row.abadSize!.id,
                                templateId: item.effectiveAbadTemplate,
                                background: row.abadScheme!.background,
                                handColor: row.abadScheme!.handColor,
                                coBrandingSystem:
                                  row.coBrandingSystemOverride ?? defaultCoBrandingSystem,
                                coBrandingLockup:
                                  row.coBrandingLockupOverride ?? defaultCoBrandingLockup,
                                photoFilter: batchPhotoFilter,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-brand-line bg-brand-surface px-2.5 py-1 text-[11px] font-medium text-brand-ink transition-colors hover:border-[#139BFA] hover:underline whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Pratinjau</span>
                          </button>
                        ) : isReady && photoSource && row.layout && row.scheme ? (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewRow({
                                kind: 'saya-jakarta',
                                photoSource,
                                captionRaw: row.parsedCaption.cleanedMiddle,
                                layoutId: row.layout!.id,
                                schemeId: row.scheme!.id,
                                treatment: effectiveTreatment,
                                photoFilter: batchPhotoFilter,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-brand-line bg-brand-surface px-2.5 py-1 text-[11px] font-medium text-brand-ink transition-colors hover:border-[#139BFA] hover:underline whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Pratinjau</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-brand-quiet">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p role="status" className="sr-only">
            {isExportingZip ? 'Ekspor ZIP sedang berlangsung.' : exportError || exportSummary || ''}
          </p>
          {/* Progress / Summary / Export Footer */}
          <div className="studio-batch-footer mt-4 rounded-lg border border-brand-line p-4">
            <div className="min-w-0">
              {isExportingZip && exportProgress ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-medium text-brand-ink tabular-nums">
                    <Loader2 className="h-4 w-4 animate-spin text-[#139BFA]" />
                    <span>
                      Mengekspor {exportProgress.current} / {exportProgress.total}:{' '}
                      <span className="text-[11px] font-normal text-brand-quiet">
                        {exportProgress.label}
                      </span>
                    </span>
                  </div>
                  <progress
                    aria-label="Progres ekspor ZIP"
                    value={exportProgress.current}
                    max={exportProgress.total}
                    className="h-1.5 w-full max-w-md overflow-hidden rounded-full accent-[#139BFA] [&::-moz-progress-bar]:bg-[#139BFA] [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-brand-surface [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#139BFA]"
                  />
                </div>
              ) : exportError ? (
                <p className="text-xs text-brand-ink">{exportError}</p>
              ) : exportSummary ? (
                <p className="text-xs text-brand-ink">
                  {exportSummary}
                </p>
              ) : (
                <div className="text-sm text-brand-quiet tabular-nums">
                  <span className="font-semibold text-brand-ink">{readyRows.length} siap diekspor</span>
                  <span aria-hidden="true"> · </span>
                  <span>{evaluatedRows.length} total baris</span>
                  {evaluatedRows.length - readyRows.length > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-[#FC482E]">
                        {evaluatedRows.length - readyRows.length} perlu diperbaiki
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isExportingZip ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelExportRef.current = true;
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line bg-brand-surface px-3.5 py-2.5 text-xs font-medium text-brand-ink transition-colors hover:underline whitespace-nowrap shrink-0"
                >
                  <X className="h-4 w-4" />
                  <span>Batalkan</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={readyRows.length === 0}
                    onClick={() => void handleExportZip(1)}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand-inverse px-4 py-2.5 text-xs font-medium text-brand-inverse transition-colors hover:underline disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-brand-line disabled:bg-brand-surface disabled:text-brand-quiet whitespace-nowrap shrink-0"
                  >
                    <FolderArchive className="h-4 w-4" />
                    <span>Unduh ZIP ({readyRows.length} PNG)</span>
                  </button>

                  <button
                    type="button"
                    disabled={readyRows.length === 0}
                    onClick={() => void handleExportZip(2)}
                    className="inline-flex items-center gap-2 rounded-lg border border-brand-line bg-brand-surface px-4 py-2.5 text-xs font-medium text-brand-ink transition-colors hover:underline disabled:cursor-not-allowed disabled:border disabled:border-dashed disabled:border-brand-line disabled:bg-brand-surface disabled:text-brand-quiet whitespace-nowrap shrink-0"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh ZIP 2x</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="studio-detail-card mt-4 rounded-lg border border-brand-line bg-brand-surface px-4 py-3.5 text-xs text-brand-quiet">
          Seret berkas CSV dan foto ke panel ini. Pilih <strong>Unduh contoh CSV</strong> untuk
          melihat kode format dan skema warna yang dapat digunakan.
        </div>
      )}
    </section>
  );
};
