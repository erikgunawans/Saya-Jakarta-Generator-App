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
      className={`mt-8 rounded-xl border bg-white p-5 transition-colors sm:p-6 dark:bg-[#111927] ${
        isDraggingBatch
          ? 'border-[#139BFA] bg-[#139BFA]/5 dark:border-[#139BFA]'
          : 'border-neutral-200 dark:border-neutral-800'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
            Ekspor Batch CSV ke ZIP (Saya … Jakarta &amp; Multi-Format 5 Abad Jakarta)
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
            Unggah berkas CSV dengan kolom{' '}
            <code className="font-mono text-[11px] font-semibold text-neutral-900 dark:text-neutral-200">
              photo_file, caption, layout, scheme
            </code>{' '}
            (mendukung <code className="font-mono text-[11px]">L1–S1</code> maupun seluruh format Bab
            4 &amp; 5 seperti <code className="font-mono text-[11px]">IG_FEED</code>,{' '}
            <code className="font-mono text-[11px]">BANNER_2X1–5X1</code>,{' '}
            <code className="font-mono text-[11px]">POSTER_A4/A3</code>,{' '}
            <code className="font-mono text-[11px]">VBANNER_1X2–1X5</code>,{' '}
            <code className="font-mono text-[11px]">ID_CARD</code>,{' '}
            <code className="font-mono text-[11px]">TOTEBAG</code>,{' '}
            <code className="font-mono text-[11px]">MUG</code>,{' '}
            <code className="font-mono text-[11px]">TUMBLER</code>,{' '}
            <code className="font-mono text-[11px]">EMONEY</code>) untuk mengunduh ZIP sekaligus.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800/80 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Unduh contoh CSV</span>
          </button>

          {(csvFileName || uploadedPhotos.length > 0) && (
            <button
              type="button"
              onClick={handleClearBatch}
              disabled={isExportingZip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100 disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bersihkan batch</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls Bar: 1. CSV Upload, 2. Photos Upload, 3. Batch Treatment */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {/* 1. CSV File Picker */}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3.5 transition-colors hover:border-[#139BFA] hover:bg-[#139BFA]/5 dark:border-neutral-700 dark:bg-neutral-900/40 dark:hover:border-[#139BFA]">
          <div className="min-w-0">
            <div className="truncate text-xs font-extrabold text-neutral-950 dark:text-white">
              {csvFileName ? csvFileName : '1. Pilih berkas CSV'}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {csvRows.length > 0
                ? `${csvRows.length} baris dimuat · klik untuk ganti`
                : 'Kolom: photo_file, caption, layout, scheme'}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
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
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-3.5 transition-colors hover:border-[#139BFA] hover:bg-[#139BFA]/5 dark:border-neutral-700 dark:bg-neutral-900/40 dark:hover:border-[#139BFA]">
          <div className="min-w-0">
            <div className="truncate text-xs font-extrabold text-neutral-950 dark:text-white">
              {uploadedPhotos.length > 0
                ? `${uploadedPhotos.length} berkas foto diunggah`
                : '2. Pilih berkas foto'}
            </div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {unmatchedPhotoCount > 0 && csvRows.length > 0
                ? `${unmatchedPhotoCount} baris masih menunggu berkas foto`
                : 'Pilih banyak JPG/PNG/WebP sekaligus atau pakai ID prasetel'}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
            <ImagePlus className="h-3.5 w-3.5" />
            <span>Pilih Foto</span>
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
        <div className="flex flex-col justify-center rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900/40">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-neutral-950 dark:text-white">
              3. Perlakuan foto batch
            </span>
            {batchTreatment !== 'C' && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                <input
                  type="checkbox"
                  checked={preferDeviceOnly}
                  onChange={(e) => setPreferDeviceOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-neutral-300 accent-[#139BFA]"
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
                  className={`rounded-md border px-2 py-1.5 text-center text-[11px] font-extrabold transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'border-[#139BFA] bg-[#139BFA]/10 text-neutral-950 dark:border-[#139BFA] dark:bg-[#139BFA]/20 dark:text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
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
              className="text-[11px] font-medium text-neutral-600 whitespace-nowrap dark:text-neutral-400"
            >
              Filter warna:
            </label>
            <select
              id="batch-photo-filter"
              value={batchPhotoFilter}
              onChange={(e) => setBatchPhotoFilter(e.target.value as PhotoFilterId)}
              className="min-w-0 flex-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-semibold text-neutral-900 outline-none focus:border-[#139BFA] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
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
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-[#FC482E]/40 bg-[#FC482E]/10 p-3 text-xs font-medium text-[#FC482E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{csvError}</span>
        </div>
      )}

      {/* Table or Empty State */}
      {evaluatedRows.length > 0 ? (
        <div className="mt-5">
          <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-xs dark:divide-neutral-800">
              <thead className="bg-neutral-50 text-[11px] font-bold text-neutral-600 dark:bg-neutral-900/70 dark:text-neutral-400">
                <tr>
                  <th scope="col" className="w-12 px-3 py-2.5 text-right tabular-nums">
                    #
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    photo_file
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    caption
                  </th>
                  <th scope="col" className="w-32 px-3 py-2.5">
                    layout
                  </th>
                  <th scope="col" className="w-28 px-3 py-2.5">
                    scheme
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Status
                  </th>
                  <th scope="col" className="w-24 px-3 py-2.5 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white dark:divide-neutral-800 dark:bg-[#111927]">
                {evaluatedRows.map((item) => {
                  const { row, photoSource, errors, warnings, isReady, effectiveTreatment } = item;
                  return (
                    <tr
                      key={row.rowIndex}
                      className="transition-colors hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40"
                    >
                      <td className="px-3 py-2.5 text-right font-mono text-[11px] text-neutral-500 tabular-nums dark:text-neutral-400">
                        {row.rowIndex}
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="font-mono text-[11px] font-semibold text-neutral-900 dark:text-neutral-100">
                          {row.photoFile || '—'}
                        </div>
                        {photoSource ? (
                          <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                            Cocok: {photoSource.label}
                          </div>
                        ) : (
                          <label className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#139BFA] hover:underline">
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
                            <div className="font-medium text-neutral-900 dark:text-neutral-100">
                              {row.abadHeadline || '—'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                              {row.abadSubheadline
                                ? `Sub: ${row.abadSubheadline}`
                                : '5 Abad · Sentence case'}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-medium text-neutral-900 dark:text-neutral-100">
                              {row.parsedCaption.fullText}
                            </div>
                            <div
                              className={`mt-0.5 text-[11px] tabular-nums ${
                                row.parsedCaption.isOverLimit
                                  ? 'text-[#FC482E]'
                                  : 'text-neutral-500 dark:text-neutral-400'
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
                            <span className="font-extrabold text-neutral-900 dark:text-white">
                              {row.abadSize.csvCode}
                            </span>
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {row.abadSize.width}×{row.abadSize.height}
                            </div>
                          </div>
                        ) : row.layout ? (
                          <div>
                            <span className="font-extrabold text-neutral-900 dark:text-white">
                              {row.layout.id}
                            </span>
                            <span className="ml-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                              {row.layout.width}×{row.layout.height}
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-[#FC482E]">
                            {row.layoutRaw || '—'}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        {row.rowKind === '5-abad' && row.abadScheme ? (
                          <div className="flex items-center gap-1.5">
                            <span className="flex overflow-hidden rounded-xs border border-neutral-300/60 dark:border-neutral-700">
                              <span
                                className={`h-3.5 w-2.5 ${SWATCH_BG_CLASS[row.abadScheme.background]}`}
                              />
                              <span
                                className={`h-3.5 w-2.5 ${SWATCH_BG_CLASS[row.abadScheme.handColor]}`}
                              />
                            </span>
                            <span className="font-extrabold text-neutral-900 dark:text-white">
                              {row.abadScheme.code}
                            </span>
                          </div>
                        ) : row.scheme ? (
                          <div className="flex items-center gap-1.5">
                            <span className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-neutral-300/60 dark:border-neutral-700">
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
                            <span className="font-extrabold text-neutral-900 dark:text-white">
                              {row.scheme.id}
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-[#FC482E]">
                            {row.schemeRaw || '—'}
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        {isReady ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5 shrink-0" />
                              <span>Siap</span>
                            </div>
                            {warnings.map((w, idx) => (
                              <div
                                key={idx}
                                className="text-[11px] text-amber-700 dark:text-amber-400"
                              >
                                {w}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="space-y-0.5 text-[11px] font-medium text-[#FC482E]">
                            {errors.map((err, idx) => (
                              <div key={idx} className="flex items-start gap-1">
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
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
                            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 transition-colors hover:border-[#139BFA] hover:text-[#139BFA] whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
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
                            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 transition-colors hover:border-[#139BFA] hover:text-[#139BFA] whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Pratinjau</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-neutral-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Progress / Summary / Export Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              {isExportingZip && exportProgress ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 tabular-nums dark:text-white">
                    <Loader2 className="h-4 w-4 animate-spin text-[#139BFA]" />
                    <span>
                      Mengekspor {exportProgress.current} / {exportProgress.total}:{' '}
                      <span className="font-mono text-[11px] font-normal text-neutral-600 dark:text-neutral-300">
                        {exportProgress.label}
                      </span>
                    </span>
                  </div>
                  <progress
                    value={exportProgress.current}
                    max={exportProgress.total}
                    className="h-1.5 w-full max-w-md overflow-hidden rounded-full accent-[#139BFA] [&::-moz-progress-bar]:bg-[#139BFA] [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-neutral-200 dark:[&::-webkit-progress-bar]:bg-neutral-800 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#139BFA]"
                  />
                </div>
              ) : exportError ? (
                <p className="text-xs font-medium text-[#FC482E]">{exportError}</p>
              ) : exportSummary ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {exportSummary}
                </p>
              ) : (
                <div className="text-xs font-medium text-neutral-600 tabular-nums dark:text-neutral-400">
                  <span>{readyRows.length} siap diekspor</span>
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-xs font-extrabold text-neutral-900 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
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
                    className="inline-flex items-center gap-2 rounded-lg bg-[#139BFA] px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#0e86dc] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <FolderArchive className="h-4 w-4" />
                    <span>Unduh ZIP ({readyRows.length} PNG)</span>
                  </button>

                  <button
                    type="button"
                    disabled={readyRows.length === 0}
                    onClick={() => void handleExportZip(2)}
                    className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-xs font-extrabold text-neutral-950 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:hover:bg-neutral-700"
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
        <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50/70 px-4 py-3.5 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/30 dark:text-neutral-400">
          Seret berkas <strong className="text-neutral-900 dark:text-neutral-200">.csv</strong> dan
          berkas foto sekaligus ke panel ini, atau klik <strong>Unduh contoh CSV</strong> untuk
          melihat format tabel siap pakai (<code className="font-mono text-[11px]">L1–S1</code>,{' '}
          <code className="font-mono text-[11px]">IG_FEED</code>,{' '}
          <code className="font-mono text-[11px]">IG_STORY</code>,{' '}
          <code className="font-mono text-[11px]">BANNER_2X1/3X1/5X1</code>,{' '}
          <code className="font-mono text-[11px]">POSTER_A4/A3</code>,{' '}
          <code className="font-mono text-[11px]">VBANNER_1X2/1X3/1X5</code>,{' '}
          <code className="font-mono text-[11px]">ID_CARD</code>,{' '}
          <code className="font-mono text-[11px]">TOTEBAG</code>,{' '}
          <code className="font-mono text-[11px]">NOTEBOOK</code>,{' '}
          <code className="font-mono text-[11px]">MUG</code>,{' '}
          <code className="font-mono text-[11px]">TUMBLER</code>,{' '}
          <code className="font-mono text-[11px]">EMONEY</code>).
        </div>
      )}
    </section>
  );
};
