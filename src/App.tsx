import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Cpu,
  Download,
  Eye,
  FlipHorizontal2,
  FolderArchive,
  Grid3x3,
  ImagePlus,
  Languages,
  Loader2,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ABAD_BACKGROUNDS,
  ABAD_CENTURY_ERAS,
  ABAD_DELIVERABLE_GROUPS,
  ABAD_HAND_COLORS,
  ABAD_HAND_PRESETS,
  ABAD_LOGO_LANGUAGES,
  ABAD_PLACEMENT_LABELS,
  ABAD_SIZES,
  ABAD_SIZE_LIST,
  ABAD_TEMPLATES,
  ABAD_VISUAL_CHARACTERS,
  AbadBgKey,
  AbadCenturyEraId,
  AbadDeliverableGroup,
  AbadHandColorKey,
  AbadHandPlacementId,
  AbadHandPresetId,
  AbadHandScaleId,
  AbadLogoLang,
  AbadSizeId,
  AbadTemplateId,
  AbadVisualCharacterId,
  CO_BRANDING_LOCKUPS,
  CO_BRANDING_SYSTEMS,
  COLOUR_SCHEMES,
  CoBrandingLockupId,
  CoBrandingSystemId,
  LAYOUTS,
  PHOTO_FILTERS,
  PRESET_PHOTOS,
  PhotoFilterId,
  PresetPhoto,
  PresetPhotoId,
  TEMPLATE_FAMILIES,
  TREATMENTS,
  TemplateFamilyId,
  WORD_LIMIT,
  LayoutId,
  PaletteKey,
  SchemeId,
  TreatmentId,
  computeLayoutGrid,
  resolveAbadGraphicGuardrails,
} from './templates';
import { AbadThumbnail } from './components/AbadThumbnail';
import { BatchCsvSection, BatchPreviewPayload } from './components/BatchCsvSection';
import { DeliverableFormatThumbnail, LayoutThumbnail } from './components/LayoutThumbnail';
import {
  OFFICIAL_CAMPAIGN_HASHTAGS,
  ensureOfficialHashtags,
  extractMiddleFromFullCaption,
  inspectBrandTextGuardrails,
  parseCaption,
} from './utils/caption';
import {
  AbadLogoPlacement,
  AbadRenderResult,
  MeasuredLogo,
  measureArtworkBounds,
  parseSvgIntrinsicSize,
  renderAbadCanvas,
  renderCampaignCanvas,
} from './utils/renderer';
import {
  SubjectMetrics,
  computeSubjectMetrics,
  hasRealTransparency,
  segmentInBrowser,
} from './utils/segmentation';

const SWATCH_BG_CLASS: Record<PaletteKey, string> = {
  red: 'bg-[#FC482E]',
  blue: 'bg-[#139BFA]',
  green: 'bg-[#05D1A8]',
  ink: 'bg-[#0C121D]',
  purple: 'bg-[#9777C9]',
  yellow: 'bg-[#F8CC00]',
  white: 'bg-[#FFFFFF]',
};

const CANVAS_ASPECT_CLASS: Record<LayoutId, string> = {
  L1: 'aspect-[16/9]',
  L2: 'aspect-[16/9]',
  P1: 'aspect-[4/5]',
  S1: 'aspect-[9/16]',
};

type CutoutSource = 'none' | 'gemini' | 'device';
type CutoutApiMode = 'A' | 'B' | 'subject';

interface PhotoVisionAnalysis {
  recommendedLogoVariant: 'color' | 'white';
  isTooBusy: boolean;
  suggestion: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal membaca gambar.'));
    img.src = src;
  });
}

function prepareVisionPreviewForApi(img: HTMLImageElement): {
  imageBase64: string;
  mimeType: string;
} {
  const maxDim = 768;
  const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Kanvas pratinjau tidak tersedia.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  return {
    imageBase64: dataUrl.split(',')[1] || '',
    mimeType: 'image/jpeg',
  };
}

async function prepareUploadForApi(
  img: HTMLImageElement,
  originalFile: File,
): Promise<{ imageBase64: string; mimeType: string }> {
  const maxDim = 1600;
  const needsResize = Math.max(img.naturalWidth, img.naturalHeight) > maxDim;

  if (!needsResize && ['image/jpeg', 'image/png', 'image/webp'].includes(originalFile.type)) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca berkas foto.'));
      reader.readAsDataURL(originalFile);
    });
    const base64 = dataUrl.split(',')[1] || '';
    return { imageBase64: base64, mimeType: originalFile.type };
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

  const mimeType = originalFile.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.92);
  return { imageBase64: dataUrl.split(',')[1] || '', mimeType };
}

function getFormattedDate(): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

export default function App() {
  // Theme state (persists only UI dark mode preference, never uploaded photos)
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('saya-jakarta-theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      window.localStorage.setItem('saya-jakarta-theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('saya-jakarta-theme', 'light');
    }
  }, [isDark]);

  // Template Family switch above Step 1
  const [family, setFamily] = useState<TemplateFamilyId>('saya-jakarta');

  // Family 1 ("Saya … Jakarta") Step 1 state
  const [layoutId, setLayoutId] = useState<LayoutId>('L1');
  const [schemeId, setSchemeId] = useState<SchemeId>('C1');
  const [treatment, setTreatment] = useState<TreatmentId>('A');

  const activeLayout = useMemo(
    () => LAYOUTS.find((l) => l.id === layoutId) ?? LAYOUTS[0],
    [layoutId],
  );
  const activeScheme = useMemo(
    () => COLOUR_SCHEMES.find((s) => s.id === schemeId) ?? COLOUR_SCHEMES[0],
    [schemeId],
  );
  const activeTreatment = useMemo(
    () => TREATMENTS.find((t) => t.id === treatment) ?? TREATMENTS[0],
    [treatment],
  );

  // Family 2 ("5 Abad Jakarta") Step 1 state
  const [abadTemplateId, setAbadTemplateId] = useState<AbadTemplateId>('H1');
  const [abadDeliverableGroup, setAbadDeliverableGroup] = useState<AbadDeliverableGroup>('social');
  const [abadSizeId, setAbadSizeId] = useState<AbadSizeId>('feed');
  const [abadBackground, setAbadBackground] = useState<AbadBgKey>('white');
  const [abadHandColor, setAbadHandColor] = useState<AbadHandColorKey>('green');
  const [abadHandPreset, setAbadHandPreset] = useState<AbadHandPresetId>('full');
  const [abadHandScale, setAbadHandScale] = useState<AbadHandScaleId | undefined>(undefined);
  const [abadHandPlacement, setAbadHandPlacement] = useState<AbadHandPlacementId>('center');
  const [abadFlipHorizontal, setAbadFlipHorizontal] = useState<boolean>(false);
  const [abadResonance, setAbadResonance] = useState<boolean>(true);
  const [abadLogoLang, setAbadLogoLang] = useState<AbadLogoLang>('id');
  const [coBrandingSystem, setCoBrandingSystem] = useState<CoBrandingSystemId>('sistem-01');
  const [coBrandingLockup, setCoBrandingLockup] = useState<CoBrandingLockupId>('left');

  const activeAbadTemplate = useMemo(
    () => ABAD_TEMPLATES.find((t) => t.id === abadTemplateId) ?? ABAD_TEMPLATES[0],
    [abadTemplateId],
  );
  const activeAbadSize = useMemo(() => ABAD_SIZES[abadSizeId], [abadSizeId]);
  const abadGuardrails = useMemo(
    () =>
      resolveAbadGraphicGuardrails({
        templateId: abadTemplateId,
        sizeSpec: activeAbadSize,
        handPreset: abadHandPreset,
        handScale: abadHandScale,
        handPlacement: abadHandPlacement,
        flipHorizontal: abadFlipHorizontal,
        resonanceRequested: abadResonance,
      }),
    [
      abadTemplateId,
      activeAbadSize,
      abadHandPreset,
      abadHandScale,
      abadHandPlacement,
      abadFlipHorizontal,
      abadResonance,
    ],
  );

  // Family 2 ("5 Abad Jakarta") Step 4 state & AI 5-Era Narrative Engine
  const [abadHeadline, setAbadHeadline] = useState('5 Abad menyalakan masa depan');
  const [abadSubheadline, setAbadSubheadline] = useState('');
  const [abadBodyCopy, setAbadBodyCopy] = useState('');
  const [abadSocialCaption, setAbadSocialCaption] = useState(
    'Merayakan perjalanan 500 tahun Jakarta yang terus tumbuh bersama warganya menuju masa depan Kota Global yang inklusif dan berbudaya.\n\n#5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta',
  );
  const [narrativeTopic, setNarrativeTopic] = useState('');
  const [visualCharacter, setVisualCharacter] = useState<AbadVisualCharacterId>('Festive');
  const [centuryEra, setCenturyEra] = useState<AbadCenturyEraId>('Abad 5 (The Acceleration)');
  const [isGeneratingCopy, setIsGeneratingCopy] = useState(false);
  const [generateCopyError, setGenerateCopyError] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);

  // Atomic Bahasa Indonesia <-> English localization state
  const [isLocalizing, setIsLocalizing] = useState(false);
  const [localizationError, setLocalizationError] = useState<string | null>(null);

  // Multimodal Vision photo contrast & clutter analysis state
  const [photoAnalysis, setPhotoAnalysis] = useState<PhotoVisionAnalysis | null>(null);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoAnalysisError, setPhotoAnalysisError] = useState<string | null>(null);
  const [busyBannerDismissed, setBusyBannerDismissed] = useState(false);

  const [abadFitResult, setAbadFitResult] = useState<AbadRenderResult>({
    headlineFits: true,
    headlineLines: [],
    headlineFontSize: 64,
    subheadlineFits: true,
    subheadlineLines: [],
    bodyFits: true,
    bodyLines: [],
    logoPlacement: {
      logoBox: { x: 54, y: 54, w: 221, h: 128 },
      clearSpaceX: 25,
      safeZoneBox: { x: 29, y: 29, w: 271, h: 178 },
      minWidthPx: 221,
      lang: 'id',
    },
  });
  const [showLayoutGrid, setShowLayoutGrid] = useState(false);
  const [activeLogoPlacement, setActiveLogoPlacement] = useState<AbadLogoPlacement | null>(null);

  // Step 2: In-memory photo, preset gallery & cutout state (never stored on disk or localStorage)
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<PresetPhotoId | null>(null);
  const [loadingPresetId, setLoadingPresetId] = useState<PresetPhotoId | null>(null);
  const [failedPresetThumbs, setFailedPresetThumbs] = useState<Record<string, boolean>>({});
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [originalImg, setOriginalImg] = useState<HTMLImageElement | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(null);
  const [cutoutImg, setCutoutImg] = useState<HTMLImageElement | null>(null);
  const [cutoutMetrics, setCutoutMetrics] = useState<SubjectMetrics | null>(null);
  const [cutoutSource, setCutoutSource] = useState<CutoutSource>('none');
  const [cutoutNotice, setCutoutNotice] = useState<string | null>(null);
  const [isProcessingCutout, setIsProcessingCutout] = useState(false);
  const [lowResWarning, setLowResWarning] = useState<number | null>(null);

  // Optional institution logo (in memory only, used in Saya … Jakarta)
  const [institutionLogo, setInstitutionLogo] = useState<MeasuredLogo | null>(null);
  const [institutionPreviewUrl, setInstitutionPreviewUrl] = useState<string | null>(null);

  // Step 3: Position, scale & professional color grading filter
  const [photoOffsetX, setPhotoOffsetX] = useState(0);
  const [photoOffsetY, setPhotoOffsetY] = useState(0);
  const [photoScalePct, setPhotoScalePct] = useState(100);
  const [photoFilter, setPhotoFilter] = useState<PhotoFilterId>('normal');
  const [photoFilterIntensity, setPhotoFilterIntensity] = useState(100);

  const activePhotoFilter = useMemo(
    () => PHOTO_FILTERS.find((f) => f.id === photoFilter) ?? PHOTO_FILTERS[0],
    [photoFilter],
  );

  // Family 1 ("Saya … Jakarta") Step 4: Caption & Gemini suggestions
  const [middleCaption, setMiddleCaption] = useState('mengajak semua merayakan 5 Abad');
  const parsedCaption = useMemo(() => parseCaption(middleCaption), [middleCaption]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const batchSectionRef = useRef<HTMLElement | null>(null);
  const cutoutJobRef = useRef(0);
  const photoLoadRef = useRef(0);
  const visionJobRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const currentRequiresCutout =
    family === '5-abad' ? activeAbadTemplate.requiresCutout : activeTreatment.requiresCutout;

  const currentCanvasWidth = family === '5-abad' ? activeAbadSize.width : activeLayout.width;
  const currentCanvasHeight = family === '5-abad' ? activeAbadSize.height : activeLayout.height;
  const currentAspectClass =
    family === '5-abad' ? activeAbadSize.aspectClass : CANVAS_ASPECT_CLASS[activeLayout.id];

  const layoutGrid = useMemo(
    () =>
      computeLayoutGrid(
        currentCanvasWidth,
        currentCanvasHeight,
        family === '5-abad'
          ? {
              columns: activeAbadSize.gridColumns,
              rows: activeAbadSize.gridRows,
              marginOverride: activeAbadSize.margin,
            }
          : undefined,
      ),
    [currentCanvasWidth, currentCanvasHeight, family, activeAbadSize],
  );

  const middleGuardrailAudit = useMemo(
    () => inspectBrandTextGuardrails(middleCaption, { isMiddleFragment: true }),
    [middleCaption],
  );
  const abadHeadlineAudit = useMemo(
    () => inspectBrandTextGuardrails(abadHeadline, { preserveLineBreaks: true }),
    [abadHeadline],
  );
  const abadSubheadlineAudit = useMemo(
    () => inspectBrandTextGuardrails(abadSubheadline, { preserveLineBreaks: true }),
    [abadSubheadline],
  );
  const abadBodyAudit = useMemo(
    () => inspectBrandTextGuardrails(abadBodyCopy, { preserveLineBreaks: true }),
    [abadBodyCopy],
  );

  // Revoke object URLs on unmount or replacement
  useEffect(() => {
    return () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    };
  }, [originalUrl]);

  useEffect(() => {
    return () => {
      if (institutionPreviewUrl) URL.revokeObjectURL(institutionPreviewUrl);
    };
  }, [institutionPreviewUrl]);

  const runDeviceCutout = useCallback(
    async (img: HTMLImageElement, targetMode: CutoutApiMode, jobId: number, notice?: string) => {
      setIsProcessingCutout(true);
      const browserMode: 'A' | 'B' = targetMode === 'B' ? 'B' : 'A';
      try {
        const resultDataUrl = await segmentInBrowser(img, browserMode);
        if (cutoutJobRef.current !== jobId) return;
        const cutImg = await loadImageElement(resultDataUrl);
        if (cutoutJobRef.current !== jobId) return;
        const metrics = computeSubjectMetrics(cutImg);
        setCutoutUrl(resultDataUrl);
        setCutoutImg(cutImg);
        setCutoutMetrics(metrics);
        setCutoutSource('device');
        setCutoutNotice(notice ?? 'Dipotong langsung di perangkat menggunakan model peramban.');
      } catch (err) {
        if (cutoutJobRef.current !== jobId) return;
        setCutoutNotice(
          err instanceof Error
            ? `Pemotongan di perangkat gagal: ${err.message}`
            : 'Pemotongan di perangkat gagal.',
        );
      } finally {
        if (cutoutJobRef.current === jobId) {
          setIsProcessingCutout(false);
        }
      }
    },
    [],
  );

  const runGeminiCutout = useCallback(
    async (img: HTMLImageElement, file: File, targetMode: CutoutApiMode, jobId: number) => {
      setIsProcessingCutout(true);
      setCutoutNotice('Memproses pemotongan latar otomatis dengan Gemini...');
      try {
        const payload = await prepareUploadForApi(img, file);
        const resp = await fetch('/api/cutout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            treatment: targetMode,
          }),
        });

        if (cutoutJobRef.current !== jobId) return;

        if (!resp.ok) {
          const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `HTTP ${resp.status}`);
        }

        const data = (await resp.json()) as { imageDataUrl?: string };
        if (!data.imageDataUrl) {
          throw new Error('Respons Gemini tidak memuat gambar.');
        }

        const cutImg = await loadImageElement(data.imageDataUrl);
        if (cutoutJobRef.current !== jobId) return;

        if (!hasRealTransparency(cutImg)) {
          await runDeviceCutout(
            img,
            targetMode,
            jobId,
            'Hasil Gemini belum transparan penuh — beralih otomatis ke pemotongan di perangkat.',
          );
          return;
        }

        const metrics = computeSubjectMetrics(cutImg);
        setCutoutUrl(data.imageDataUrl);
        setCutoutImg(cutImg);
        setCutoutMetrics(metrics);
        setCutoutSource('gemini');
        setCutoutNotice('Pemotongan latar otomatis berhasil dengan Gemini.');
        setIsProcessingCutout(false);
      } catch {
        if (cutoutJobRef.current !== jobId) return;
        await runDeviceCutout(
          img,
          targetMode,
          jobId,
          'Layanan Gemini tidak tersedia saat ini — beralih otomatis ke pemotongan di perangkat.',
        );
      }
    },
    [runDeviceCutout],
  );

  const handleFamilyChange = (nextFamily: TemplateFamilyId) => {
    if (nextFamily === family) return;
    setFamily(nextFamily);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);

    if (originalImg && originalFile && !cutoutImg && !isProcessingCutout) {
      if (nextFamily === '5-abad' && abadTemplateId === 'H1') {
        const jobId = ++cutoutJobRef.current;
        void runGeminiCutout(originalImg, originalFile, 'subject', jobId);
      } else if (nextFamily === 'saya-jakarta' && (treatment === 'A' || treatment === 'B')) {
        const jobId = ++cutoutJobRef.current;
        void runGeminiCutout(originalImg, originalFile, treatment, jobId);
      }
    }
  };

  const runPhotoVisionAnalysis = useCallback(
    async (
      img: HTMLImageElement,
      options?: {
        language?: AbadLogoLang;
        keepDismissState?: boolean;
        applyBackgroundSync?: boolean;
      },
    ) => {
      const jobId = ++visionJobRef.current;
      setIsAnalyzingPhoto(true);
      setPhotoAnalysisError(null);
      if (!options?.keepDismissState) {
        setBusyBannerDismissed(false);
      }

      try {
        const preview = prepareVisionPreviewForApi(img);
        const logoCorner =
          family === 'saya-jakarta'
            ? 'top-right'
            : coBrandingSystem === 'sistem-02' && coBrandingLockup === 'center'
              ? 'top-center'
              : 'top-left';

        const resp = await fetch('/api/analyze-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...preview,
            logoCorner,
            language: options?.language ?? abadLogoLang,
          }),
        });

        if (visionJobRef.current !== jobId) return;

        const data = (await resp.json().catch(() => ({}))) as Partial<PhotoVisionAnalysis> & {
          error?: string;
        };

        if (!resp.ok || (data.recommendedLogoVariant !== 'color' && data.recommendedLogoVariant !== 'white')) {
          throw new Error(data.error || `HTTP ${resp.status}`);
        }

        const analysis: PhotoVisionAnalysis = {
          recommendedLogoVariant: data.recommendedLogoVariant,
          isTooBusy: Boolean(data.isTooBusy),
          suggestion:
            typeof data.suggestion === 'string' && data.suggestion.trim().length > 0
              ? data.suggestion.trim()
              : '',
        };

        setPhotoAnalysis(analysis);
        if (options?.applyBackgroundSync !== false) {
          setAbadBackground(analysis.recommendedLogoVariant === 'white' ? 'ink' : 'white');
        }
      } catch (err) {
        if (visionJobRef.current !== jobId) return;
        setPhotoAnalysisError(
          err instanceof Error ? err.message : 'Gagal menganalisis kontras & keramaian area logo.',
        );
      } finally {
        if (visionJobRef.current === jobId) {
          setIsAnalyzingPhoto(false);
        }
      }
    },
    [abadLogoLang, coBrandingLockup, coBrandingSystem, family],
  );

  const processUploadedFile = async (
    file: File,
    overrideMode?: {
      family: TemplateFamilyId;
      treatment: TreatmentId;
      abadTemplateId?: AbadTemplateId;
    },
  ) => {
    const targetFamily = overrideMode?.family ?? family;
    const targetTreatment = overrideMode?.treatment ?? treatment;
    const targetAbadTemplate = overrideMode?.abadTemplateId ?? abadTemplateId;
    const loadId = ++photoLoadRef.current;
    cutoutJobRef.current++;
    setLoadingPresetId(null);

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(objectUrl);
      if (photoLoadRef.current !== loadId) {
        URL.revokeObjectURL(objectUrl);
        return;
      }

      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      setLowResWarning(minSide < 1000 ? minSide : null);

      setSelectedPresetId(null);
      setOriginalUrl(objectUrl);
      setOriginalImg(img);
      setOriginalFile(file);
      setCutoutUrl(null);
      setCutoutImg(null);
      setCutoutMetrics(null);
      setCutoutSource('none');
      setCutoutNotice(null);
      setIsProcessingCutout(false);
      setPhotoOffsetX(0);
      setPhotoOffsetY(0);
      setPhotoScalePct(100);

      void runPhotoVisionAnalysis(img, {
        applyBackgroundSync: !overrideMode,
      });

      if (targetFamily === '5-abad') {
        if (targetAbadTemplate === 'H1') {
          const jobId = ++cutoutJobRef.current;
          void runGeminiCutout(img, file, 'subject', jobId);
        }
      } else if (targetTreatment === 'A' || targetTreatment === 'B') {
        const jobId = ++cutoutJobRef.current;
        void runGeminiCutout(img, file, targetTreatment, jobId);
      }
    } catch {
      URL.revokeObjectURL(objectUrl);
      if (photoLoadRef.current === loadId) {
        setCutoutNotice('Berkas gambar tidak dapat dibaca. Gunakan JPG, PNG, atau WebP.');
      }
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processUploadedFile(file);
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
  };

  const handleSelectPreset = async (
    preset: PresetPhoto,
    overrideMode?: {
      family: TemplateFamilyId;
      treatment: TreatmentId;
      abadTemplateId?: AbadTemplateId;
    },
  ) => {
    const targetFamily = overrideMode?.family ?? family;
    const targetTreatment = overrideMode?.treatment ?? treatment;
    const targetAbadTemplate = overrideMode?.abadTemplateId ?? abadTemplateId;
    if (loadingPresetId === preset.id) return;
    if (selectedPresetId === preset.id && originalImg && originalFile) {
      setRightsConfirmed(true);
      setPhotoOffsetX(0);
      setPhotoOffsetY(0);
      setPhotoScalePct(100);
      if (!photoAnalysis && !isAnalyzingPhoto) {
        void runPhotoVisionAnalysis(originalImg, {
          applyBackgroundSync: !overrideMode,
        });
      }
      if (targetFamily === '5-abad') {
        if (targetAbadTemplate === 'H1' && !cutoutImg) {
          const jobId = ++cutoutJobRef.current;
          void runGeminiCutout(originalImg, originalFile, 'subject', jobId);
        }
      } else if (
        (targetTreatment === 'A' || targetTreatment === 'B') &&
        (!cutoutImg || treatment !== targetTreatment)
      ) {
        const jobId = ++cutoutJobRef.current;
        void runGeminiCutout(originalImg, originalFile, targetTreatment, jobId);
      }
      return;
    }
    const loadId = ++photoLoadRef.current;
    cutoutJobRef.current++;
    setLoadingPresetId(preset.id);
    setCutoutNotice(null);

    let objectUrl: string | null = null;
    try {
      const resp = await fetch(preset.src);
      if (!resp.ok) {
        throw new Error('Gagal memuat foto prasetel.');
      }
      const blob = await resp.blob();
      if (photoLoadRef.current !== loadId) return;

      const mimeType = blob.type || 'image/jpeg';
      const file = new File([blob], `${preset.id}.jpg`, { type: mimeType });
      objectUrl = URL.createObjectURL(blob);

      const img = await loadImageElement(objectUrl);
      if (photoLoadRef.current !== loadId) {
        URL.revokeObjectURL(objectUrl);
        return;
      }

      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      setLowResWarning(minSide < 1000 ? minSide : null);

      setSelectedPresetId(preset.id);
      setRightsConfirmed(true);
      setOriginalUrl(objectUrl);
      setOriginalImg(img);
      setOriginalFile(file);
      setCutoutUrl(null);
      setCutoutImg(null);
      setCutoutMetrics(null);
      setCutoutSource('none');
      setCutoutNotice(null);
      setIsProcessingCutout(false);
      setPhotoOffsetX(0);
      setPhotoOffsetY(0);
      setPhotoScalePct(100);
      setLoadingPresetId(null);

      void runPhotoVisionAnalysis(img, {
        applyBackgroundSync: !overrideMode,
      });

      if (targetFamily === '5-abad') {
        if (targetAbadTemplate === 'H1') {
          const jobId = ++cutoutJobRef.current;
          void runGeminiCutout(img, file, 'subject', jobId);
        }
      } else if (targetTreatment === 'A' || targetTreatment === 'B') {
        const jobId = ++cutoutJobRef.current;
        void runGeminiCutout(img, file, targetTreatment, jobId);
      }
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (photoLoadRef.current === loadId) {
        setLoadingPresetId(null);
        setCutoutNotice('Foto prasetel tidak dapat dimuat saat ini. Silakan coba lagi atau unggah dari perangkat.');
      }
    }
  };

  const handlePreviewBatchRow = (params: BatchPreviewPayload) => {
    if (params.photoFilter) {
      setPhotoFilter(params.photoFilter);
      setPhotoFilterIntensity(100);
    }
    setRightsConfirmed(true);

    if (params.kind === '5-abad') {
      const nextSize = ABAD_SIZES[params.sizeId];
      setFamily('5-abad');
      setAbadDeliverableGroup(nextSize.deliverableGroup);
      setAbadSizeId(params.sizeId);
      setAbadHandScale(undefined);
      setAbadTemplateId(params.templateId);
      setAbadBackground(params.background);
      setAbadHandColor(params.handColor);
      setCoBrandingSystem(params.coBrandingSystem);
      setCoBrandingLockup(params.coBrandingLockup);
      setAbadHeadline(params.headline);
      setAbadSubheadline(params.subheadline);

      if (params.templateId === 'H2') {
        setAbadHandPreset('full');
        setAbadResonance(false);
      } else if (params.templateId === 'H3') {
        setAbadResonance(false);
      }

      const overrideMode = {
        family: '5-abad' as TemplateFamilyId,
        treatment: 'A' as TreatmentId,
        abadTemplateId: params.templateId,
      };
      if (params.photoSource.kind === 'preset') {
        void handleSelectPreset(params.photoSource.preset, overrideMode);
      } else {
        void processUploadedFile(params.photoSource.file, overrideMode);
      }
    } else {
      setFamily('saya-jakarta');
      setLayoutId(params.layoutId);
      setSchemeId(params.schemeId);
      setTreatment(params.treatment);
      setMiddleCaption(params.captionRaw);

      const overrideMode = {
        family: 'saya-jakarta' as TemplateFamilyId,
        treatment: params.treatment,
      };
      if (params.photoSource.kind === 'preset') {
        void handleSelectPreset(params.photoSource.preset, overrideMode);
      } else {
        void processUploadedFile(params.photoSource.file, overrideMode);
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTreatmentChange = (nextTreatment: TreatmentId) => {
    setTreatment(nextTreatment);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);

    if ((nextTreatment === 'A' || nextTreatment === 'B') && originalImg && originalFile) {
      const jobId = ++cutoutJobRef.current;
      void runGeminiCutout(originalImg, originalFile, nextTreatment, jobId);
    }
  };

  const handleAbadTemplateChange = (nextTemplate: AbadTemplateId) => {
    setAbadTemplateId(nextTemplate);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);

    // Chapter 3 Guardrails:
    // - H2 (photo masking inside hand) strictly locks hand preset to 'full' (0°) and disables Resonance
    // - H3 (full-bleed photographic background) automatically disables Resonance
    if (nextTemplate === 'H2') {
      setAbadHandPreset('full');
      setAbadResonance(false);
    } else if (nextTemplate === 'H3') {
      setAbadResonance(false);
      if (abadHandPreset === 'full') {
        setAbadHandPreset('halfRight');
      }
    }

    if (nextTemplate === 'H1' && originalImg && originalFile && !cutoutImg && !isProcessingCutout) {
      const jobId = ++cutoutJobRef.current;
      void runGeminiCutout(originalImg, originalFile, 'subject', jobId);
    }
  };

  const handleAbadPresetChange = (nextPreset: AbadHandPresetId) => {
    // Guardrail: never allow cropped hand presets when H2 photo masking is active
    if (abadTemplateId === 'H2' && nextPreset !== 'full') {
      return;
    }
    setAbadHandPreset(nextPreset);
    // CRITICAL RULE: automatically disable Resonance whenever any cropped hand preset (2, 3, or 4) is selected
    if (nextPreset !== 'full') {
      setAbadResonance(false);
    }
  };

  const handleDeviceRedo = () => {
    if (!originalImg) return;
    if (family === '5-abad') {
      if (abadTemplateId !== 'H1') return;
      const jobId = ++cutoutJobRef.current;
      void runDeviceCutout(originalImg, 'subject', jobId);
      return;
    }
    if (treatment !== 'A' && treatment !== 'B') return;
    const jobId = ++cutoutJobRef.current;
    void runDeviceCutout(originalImg, treatment, jobId);
  };

  const handleRemovePhoto = () => {
    photoLoadRef.current++;
    cutoutJobRef.current++;
    visionJobRef.current++;
    setSelectedPresetId(null);
    setLoadingPresetId(null);
    setOriginalUrl(null);
    setOriginalImg(null);
    setOriginalFile(null);
    setCutoutUrl(null);
    setCutoutImg(null);
    setCutoutMetrics(null);
    setCutoutSource('none');
    setCutoutNotice(null);
    setLowResWarning(null);
    setIsProcessingCutout(false);
    setPhotoAnalysis(null);
    setPhotoAnalysisError(null);
    setIsAnalyzingPhoto(false);
    setBusyBannerDismissed(false);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);
  };

  const handleApplyHandMaskRecommendation = () => {
    if (family !== '5-abad') {
      setFamily('5-abad');
    }
    handleAbadTemplateChange('H2');
  };

  const handleAtomicLanguageSwitch = async (nextLang: AbadLogoLang) => {
    if (nextLang === abadLogoLang || isLocalizing) return;

    setIsLocalizing(true);
    setLocalizationError(null);

    try {
      const hasAnyCopy = Boolean(
        abadHeadline.trim() ||
          abadSubheadline.trim() ||
          abadBodyCopy.trim() ||
          abadSocialCaption.trim(),
      );

      if (!hasAnyCopy) {
        setAbadLogoLang(nextLang);
        if (originalImg) {
          void runPhotoVisionAnalysis(originalImg, {
            language: nextLang,
            keepDismissState: true,
            applyBackgroundSync: false,
          });
        }
        return;
      }

      const resp = await fetch('/api/localize-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: nextLang,
          headline: abadHeadline,
          subheadline: abadSubheadline,
          bodyCopy: abadBodyCopy,
          caption: abadSocialCaption,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        headline?: string;
        subheadline?: string;
        bodyCopy?: string;
        caption?: string;
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || `Gagal menerjemahkan teks (HTTP ${resp.status}).`);
      }

      // ATOMIC STATE UPDATE: Swap logo language SVG asset AND translated canvas/social copy together
      // in one synchronous React render batch so mixed-language states never occur.
      setAbadLogoLang(nextLang);
      if (typeof data.headline === 'string') {
        setAbadHeadline(data.headline);
      }
      if (typeof data.subheadline === 'string') {
        setAbadSubheadline(data.subheadline);
      }
      if (typeof data.bodyCopy === 'string') {
        setAbadBodyCopy(data.bodyCopy);
      }
      if (typeof data.caption === 'string') {
        setAbadSocialCaption(data.caption ? ensureOfficialHashtags(data.caption) : '');
      }

      if (originalImg) {
        void runPhotoVisionAnalysis(originalImg, {
          language: nextLang,
          keepDismissState: true,
          applyBackgroundSync: false,
        });
      }
    } catch (err) {
      // Keep abadLogoLang unchanged on failure so English copy never pairs with Indonesian logo (or vice versa)
      setLocalizationError(
        err instanceof Error
          ? err.message
          : 'Gagal mengalihkan bahasa. Logo dan teks dipertahankan agar tidak bercampur bahasa.',
      );
    } finally {
      setIsLocalizing(false);
    }
  };

  const handleGenerateNarrativeCopy = async () => {
    if (isGeneratingCopy) return;
    setIsGeneratingCopy(true);
    setGenerateCopyError(null);

    try {
      const resp = await fetch('/api/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: narrativeTopic.trim(),
          visualCharacter,
          centuryEra,
          language: abadLogoLang,
          templateCategory: `${activeAbadSize.deliverableGroup}:${activeAbadSize.id}:${abadTemplateId}`,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        headline?: string;
        subheadline?: string;
        caption?: string;
        error?: string;
      };

      if (!resp.ok || !data.headline || !data.subheadline) {
        throw new Error(data.error || 'Gagal membuat narasi kampanye 5 Abad Jakarta.');
      }

      setAbadHeadline(data.headline);
      setAbadSubheadline(data.subheadline);
      if (typeof data.caption === 'string' && data.caption.trim().length > 0) {
        setAbadSocialCaption(ensureOfficialHashtags(data.caption));
      }
    } catch (err) {
      setGenerateCopyError(
        err instanceof Error ? err.message : 'Gagal menghubungi mesin narasi 5 Abad Jakarta.',
      );
    } finally {
      setIsGeneratingCopy(false);
    }
  };

  const handleCopySocialCaption = async () => {
    const finalCaption = ensureOfficialHashtags(abadSocialCaption);
    try {
      await navigator.clipboard.writeText(finalCaption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      setCopiedCaption(false);
    }
  };

  const handleInstitutionLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    try {
      const isSvg =
        file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
      const [img, svgSize] = await Promise.all([
        loadImageElement(url),
        isSvg ? file.text().then(parseSvgIntrinsicSize).catch(() => null) : Promise.resolve(null),
      ]);
      const measured = measureArtworkBounds(img, svgSize);
      setInstitutionPreviewUrl(url);
      setInstitutionLogo(measured);
    } catch {
      URL.revokeObjectURL(url);
    }
  };

  const handleRemoveInstitutionLogo = () => {
    setInstitutionPreviewUrl(null);
    setInstitutionLogo(null);
  };

  const handleSuggest = async () => {
    const middle = parsedCaption.cleanedMiddle;
    if (!middle) {
      setSuggestError('Ketik beberapa kata di tengah kalimat terlebih dahulu.');
      return;
    }

    setIsSuggesting(true);
    setSuggestError(null);
    try {
      const resp = await fetch('/api/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ middleText: middle }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        suggestions?: string[];
        error?: string;
      };
      if (!resp.ok || !Array.isArray(data.suggestions)) {
        throw new Error(data.error || 'Gagal mendapatkan saran kalimat.');
      }
      setSuggestions(data.suggestions);
    } catch (err) {
      setSuggestError(err instanceof Error ? err.message : 'Gagal menghubungi layanan saran.');
    } finally {
      setIsSuggesting(false);
    }
  };

  // Render live canvas whenever state changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    if (family === '5-abad') {
      const previewScale = Math.min(
        1,
        2200 / Math.max(activeAbadSize.width, activeAbadSize.height),
      );
      renderAbadCanvas(canvas, {
        templateId: abadTemplateId,
        sizeSpec: activeAbadSize,
        background: abadBackground,
        handColor: abadHandColor,
        resonanceEnabled: abadGuardrails.effectiveResonance,
        handPreset: abadGuardrails.effectivePreset,
        handScale: abadGuardrails.effectiveScale,
        handPlacement: abadGuardrails.effectivePlacement,
        flipHorizontal: abadGuardrails.flipHorizontal,
        logoLang: abadLogoLang,
        recommendedLogoVariant: photoAnalysis?.recommendedLogoVariant ?? null,
        coBrandingSystem,
        coBrandingLockup,
        institutionLogo,
        headline: abadHeadline,
        subheadline: abadSubheadline,
        bodyCopy: abadBodyCopy,
        originalPhoto: originalImg,
        cutoutPhoto: cutoutImg,
        cutoutMetrics,
        photoOffsetX,
        photoOffsetY,
        photoScale: photoScalePct / 100,
        photoFilter,
        photoFilterIntensity,
        exportScale: previewScale,
      })
        .then((res) => {
          if (!cancelled) {
            setAbadFitResult(res);
            setActiveLogoPlacement(res.logoPlacement);
            setRenderError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setRenderError(err instanceof Error ? err.message : 'Gagal menggambar pratinjau.');
          }
        });
    } else {
      renderCampaignCanvas(canvas, {
        layout: activeLayout,
        scheme: activeScheme,
        treatment,
        caption: parsedCaption,
        logoLang: abadLogoLang,
        originalPhoto: originalImg,
        cutoutPhoto: cutoutImg,
        cutoutMetrics,
        institutionLogo,
        photoOffsetX,
        photoOffsetY,
        photoScale: photoScalePct / 100,
        photoFilter,
        photoFilterIntensity,
        exportScale: 1,
      })
        .then((placement) => {
          if (!cancelled) {
            setActiveLogoPlacement(placement);
            setRenderError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setRenderError(err instanceof Error ? err.message : 'Gagal menggambar pratinjau.');
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [
    family,
    abadTemplateId,
    activeAbadSize,
    abadBackground,
    abadHandColor,
    abadGuardrails,
    abadLogoLang,
    photoAnalysis,
    coBrandingSystem,
    coBrandingLockup,
    abadHeadline,
    abadSubheadline,
    abadBodyCopy,
    activeLayout,
    activeScheme,
    treatment,
    parsedCaption,
    originalImg,
    cutoutImg,
    cutoutMetrics,
    institutionLogo,
    photoOffsetX,
    photoOffsetY,
    photoScalePct,
    photoFilter,
    photoFilterIntensity,
  ]);

  // Direct canvas pointer drag for repositioning photo subject
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!originalImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: photoOffsetX,
      origOffsetY: photoOffsetY,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const canvas = previewCanvasRef.current;
    if (!drag || !drag.active || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const scaleX = currentCanvasWidth / rect.width;
    const scaleY = currentCanvasHeight / rect.height;
    const dx = (e.clientX - drag.startX) * scaleX;
    const dy = (e.clientY - drag.startY) * scaleY;

    setPhotoOffsetX(Math.round(drag.origOffsetX + dx));
    setPhotoOffsetY(Math.round(drag.origOffsetY + dy));
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      dragRef.current = null;
    }
  };

  const isDownloadBlockedByWordLimit =
    family === 'saya-jakarta' &&
    parsedCaption.isOverLimit &&
    activeLayout.blockDownloadOverLimit;

  const isAbadMissingRequiredHeadline =
    family === '5-abad' && activeAbadTemplate.headlineRequired && !abadHeadline.trim();

  const canDownload =
    Boolean(originalImg) &&
    rightsConfirmed &&
    !isDownloadBlockedByWordLimit &&
    !isAbadMissingRequiredHeadline &&
    !isProcessingCutout &&
    !isExporting;

  const exportFileName =
    family === '5-abad'
      ? `5abad-jakarta_${abadTemplateId.toLowerCase()}_${abadSizeId}_${coBrandingSystem === 'sistem-02' ? 's02' : 's01'}_${getFormattedDate()}.png`
      : `saya-jakarta_${activeLayout.id.toLowerCase()}_${activeScheme.id.toLowerCase()}_${getFormattedDate()}.png`;

  const handleDownload = async (scaleMultiplier: 1 | 2) => {
    if (!canDownload) return;
    setIsExporting(true);
    try {
      const exportCanvas = document.createElement('canvas');
      if (family === '5-abad') {
        const maxSide = Math.max(activeAbadSize.width, activeAbadSize.height);
        const safeExportScale =
          scaleMultiplier === 2 && maxSide * 2 > 10000
            ? Math.max(1, 10000 / maxSide)
            : scaleMultiplier;
        await renderAbadCanvas(exportCanvas, {
          templateId: abadTemplateId,
          sizeSpec: activeAbadSize,
          background: abadBackground,
          handColor: abadHandColor,
          resonanceEnabled: abadGuardrails.effectiveResonance,
          handPreset: abadGuardrails.effectivePreset,
          handScale: abadGuardrails.effectiveScale,
          handPlacement: abadGuardrails.effectivePlacement,
          flipHorizontal: abadGuardrails.flipHorizontal,
          logoLang: abadLogoLang,
          recommendedLogoVariant: photoAnalysis?.recommendedLogoVariant ?? null,
          coBrandingSystem,
          coBrandingLockup,
          institutionLogo,
          headline: abadHeadline,
          subheadline: abadSubheadline,
          bodyCopy: abadBodyCopy,
          originalPhoto: originalImg,
          cutoutPhoto: cutoutImg,
          cutoutMetrics,
          photoOffsetX,
          photoOffsetY,
          photoScale: photoScalePct / 100,
          photoFilter,
          photoFilterIntensity,
          exportScale: safeExportScale,
        });
      } else {
        await renderCampaignCanvas(exportCanvas, {
          layout: activeLayout,
          scheme: activeScheme,
          treatment,
          caption: parsedCaption,
          logoLang: abadLogoLang,
          originalPhoto: originalImg,
          cutoutPhoto: cutoutImg,
          cutoutMetrics,
          institutionLogo,
          photoOffsetX,
          photoOffsetY,
          photoScale: photoScalePct / 100,
          photoFilter,
          photoFilterIntensity,
          exportScale: scaleMultiplier,
        });
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        exportCanvas.toBlob(resolve, 'image/png'),
      );
      if (!blob) throw new Error('Gagal membuat berkas PNG.');

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-950 transition-colors duration-200 dark:bg-[#0C121D] dark:text-neutral-100">
      {/* Top Workspace Bar with Atomic ID <-> EN Localization Switch */}
      <header className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#111927]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-lg font-extrabold tracking-tight text-neutral-950 whitespace-nowrap shrink-0 dark:text-white">
              {family === '5-abad'
                ? abadLogoLang === 'en'
                  ? '5 Centuries of Jakarta Generator'
                  : '5 Abad Jakarta Generator'
                : 'Saya … Jakarta Generator'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Prominent Atomic Bahasa Indonesia <-> English Switch */}
            <div
              role="group"
              aria-label="Alihkan bahasa logo dan teks kanvas secara atomik (ID / EN)"
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-700 dark:bg-neutral-900"
            >
              <span className="hidden items-center gap-1 pl-2 pr-1 text-[11px] font-bold text-neutral-600 sm:inline-flex dark:text-neutral-300">
                {isLocalizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#139BFA]" />
                ) : (
                  <Languages className="h-3.5 w-3.5 text-[#139BFA]" />
                )}
                <span>{isLocalizing ? 'Menerjemahkan…' : 'Bahasa'}</span>
              </span>

              <button
                type="button"
                disabled={isLocalizing}
                aria-pressed={abadLogoLang === 'id'}
                onClick={() => void handleAtomicLanguageSwitch('id')}
                title="Bahasa Indonesia — logo-5abad-color.svg / logo-5abad-white.svg + teks Bahasa Indonesia"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-extrabold transition-colors disabled:cursor-wait ${
                  abadLogoLang === 'id'
                    ? 'bg-[#0C121D] text-white shadow-xs dark:bg-[#139BFA] dark:text-white'
                    : 'text-neutral-700 hover:bg-white/80 dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                <span>ID</span>
                <span className="hidden text-[11px] font-semibold opacity-85 md:inline">
                  Indonesia
                </span>
              </button>

              <button
                type="button"
                disabled={isLocalizing}
                aria-pressed={abadLogoLang === 'en'}
                onClick={() => void handleAtomicLanguageSwitch('en')}
                title="English — logo-5abad-en-color.svg / logo-5abad-en-white.svg + English copy"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-extrabold transition-colors disabled:cursor-wait ${
                  abadLogoLang === 'en'
                    ? 'bg-[#0C121D] text-white shadow-xs dark:bg-[#139BFA] dark:text-white'
                    : 'text-neutral-700 hover:bg-white/80 dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                <span>EN</span>
                <span className="hidden text-[11px] font-semibold opacity-85 md:inline">
                  English
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800/70 dark:text-neutral-100 dark:hover:bg-neutral-800"
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="hidden sm:inline">{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
            </button>
          </div>
        </div>

        {localizationError && (
          <div className="border-t border-[#FC482E]/30 bg-[#FC482E]/10 px-4 py-2 sm:px-6">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 text-xs font-medium text-[#FC482E]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{localizationError}</span>
              </div>
              <button
                type="button"
                onClick={() => setLocalizationError(null)}
                aria-label="Tutup pesan kesalahan lokalisasi"
                className="rounded p-1 hover:bg-[#FC482E]/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Workspace: Mobile puts preview on top (flex-col-reverse), Desktop puts controls left + preview right */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="flex flex-col-reverse gap-8 lg:grid lg:grid-cols-[minmax(360px,460px)_1fr] lg:items-start">
          {/* LEFT COLUMN: Family Switch + 4 Steps */}
          <div className="space-y-6">
            {/* Family Switch above Step 1 */}
            <div
              role="tablist"
              aria-label="Pilih keluarga template"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-neutral-200 bg-white p-1.5 dark:border-neutral-800 dark:bg-[#111927]"
            >
              {TEMPLATE_FAMILIES.map((item) => {
                const active = item.id === family;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleFamilyChange(item.id)}
                    className={`rounded-lg px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[#0C121D] text-white dark:bg-[#139BFA] dark:text-white'
                        : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800/70'
                    }`}
                  >
                    <div className="text-xs font-extrabold leading-tight">{item.label}</div>
                    <div
                      className={`mt-0.5 text-[11px] font-medium leading-tight ${
                        active
                          ? 'text-neutral-300 dark:text-white/85'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick jump to Batch CSV -> ZIP section */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#111927]">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-neutral-950 dark:text-white">
                  Ekspor banyak baris sekaligus?
                </div>
                <div className="mt-0.5 truncate text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  CSV (L1–S1, IG Feed/Story, OOH, Poster, Merch) → ZIP
                </div>
              </div>
              <button
                type="button"
                onClick={() => batchSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-extrabold text-neutral-900 transition-colors hover:border-[#139BFA] hover:text-[#139BFA] whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:hover:border-[#139BFA]"
              >
                <FolderArchive className="h-3.5 w-3.5" />
                <span>Batch CSV → ZIP</span>
              </button>
            </div>

            {/* Step 1: Pilih template */}
            {family === 'saya-jakarta' ? (
              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111927]">
                <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                  1. Pilih template
                </h2>

                {/* Layout Thumbnails */}
                <div className="mt-4">
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Ukuran & tata letak
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    {LAYOUTS.map((layout) => {
                      const selected = layout.id === layoutId;
                      return (
                        <button
                          key={layout.id}
                          type="button"
                          onClick={() => setLayoutId(layout.id)}
                          className={`flex flex-col items-stretch gap-2.5 overflow-hidden rounded-lg border p-2.5 text-left transition-colors sm:p-3 ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex h-16 w-full items-center justify-center rounded-md bg-white/80 p-1.5 dark:bg-neutral-950/40">
                            <LayoutThumbnail layout={layout} scheme={activeScheme} />
                          </div>
                          <div className="w-full min-w-0">
                            <div className="text-xs font-extrabold leading-snug wrap-break-word text-neutral-950 dark:text-white">
                              {layout.id} · {layout.name}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium leading-tight text-neutral-500 tabular-nums dark:text-neutral-400">
                              {layout.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Photo Treatment */}
                <div className="mt-5">
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Perlakuan foto
                  </p>
                  <div className="mt-2 space-y-2">
                    {TREATMENTS.map((item) => {
                      const selected = item.id === treatment;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleTreatmentChange(item.id)}
                          className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-extrabold text-neutral-950 dark:text-white">
                              {item.label}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                              {item.description}
                            </div>
                          </div>
                          {selected && (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#139BFA]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Colour Scheme */}
                <div className="mt-5">
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Skema warna resmi
                  </p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {COLOUR_SCHEMES.map((scheme) => {
                      const selected = scheme.id === schemeId;
                      return (
                        <button
                          key={scheme.id}
                          type="button"
                          onClick={() => setSchemeId(scheme.id)}
                          title={scheme.name}
                          className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div className="grid grid-cols-2 gap-0.5 overflow-hidden rounded">
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.photoPanel]}`} />
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.circle]}`} />
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.quotePanel]}`} />
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.quoteMarks]}`} />
                          </div>
                          <span className="text-[11px] font-extrabold text-neutral-900 dark:text-neutral-100">
                            {scheme.id}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            ) : (
              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111927]">
                <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                  1. Pilih template
                </h2>

                {/* Template (H1, H2, H3) */}
                <div className="mt-4">
                  <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                    Template
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2.5">
                    {ABAD_TEMPLATES.map((tpl) => {
                      const selected = tpl.id === abadTemplateId;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleAbadTemplateChange(tpl.id)}
                          className={`flex flex-col items-stretch gap-2 overflow-hidden rounded-lg border p-2.5 text-left transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex h-16 w-full items-center justify-center rounded-md bg-white/80 p-1.5 dark:bg-neutral-950/40">
                            <AbadThumbnail
                              templateId={tpl.id}
                              sizeSpec={activeAbadSize}
                              background={abadBackground}
                              handColor={abadHandColor}
                              resonanceEnabled={tpl.allowsResonance && abadGuardrails.effectiveResonance}
                              handPreset={
                                tpl.id === 'H2'
                                  ? 'full'
                                  : tpl.id === 'H3' && abadHandPreset === 'full'
                                    ? 'halfRight'
                                    : abadGuardrails.effectivePreset
                              }
                              handScale={abadGuardrails.effectiveScale}
                              handPlacement={abadGuardrails.effectivePlacement}
                              flipHorizontal={abadFlipHorizontal}
                              coBrandingSystem={coBrandingSystem}
                              coBrandingLockup={coBrandingLockup}
                              hasPartnerLogo={Boolean(institutionLogo)}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold leading-snug text-neutral-950 dark:text-white">
                              {tpl.id}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium leading-tight text-neutral-600 dark:text-neutral-400">
                              {tpl.name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chapter 4 & 5 Complete Multi-Format Deliverable Suite */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Format &amp; ukuran deliverable (Bab 4 &amp; 5)
                    </p>
                    <span className="text-[11px] font-extrabold text-neutral-700 tabular-nums dark:text-neutral-300">
                      {activeAbadSize.csvCode}
                    </span>
                  </div>

                  {/* Category Tabs: Media Sosial / OOH & Cetak / Acara & Merch */}
                  <div
                    role="tablist"
                    aria-label="Kategori format deliverable 5 Abad Jakarta"
                    className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-neutral-200 bg-neutral-50 p-1 dark:border-neutral-800 dark:bg-neutral-900/60"
                  >
                    {ABAD_DELIVERABLE_GROUPS.map((grp) => {
                      const active = grp.id === abadDeliverableGroup;
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setAbadDeliverableGroup(grp.id)}
                          className={`rounded-md px-2 py-1.5 text-center transition-colors ${
                            active
                              ? 'bg-[#0C121D] text-white dark:bg-[#139BFA] dark:text-white'
                              : 'text-neutral-700 hover:bg-neutral-200/70 dark:text-neutral-300 dark:hover:bg-neutral-800'
                          }`}
                        >
                          <div className="truncate text-[11px] font-extrabold leading-tight">
                            {grp.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Format Cards in Active Deliverable Category */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {ABAD_SIZE_LIST.filter(
                      (sz) => sz.deliverableGroup === abadDeliverableGroup,
                    ).map((sz) => {
                      const selected = sz.id === abadSizeId;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => {
                            setAbadSizeId(sz.id);
                            setAbadHandScale(undefined);
                          }}
                          className={`flex flex-col items-stretch gap-2 overflow-hidden rounded-lg border p-2.5 text-left transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex h-14 w-full items-center justify-center rounded bg-white/85 p-1.5 dark:bg-neutral-950/45">
                            <DeliverableFormatThumbnail
                              sizeSpec={sz}
                              background={abadBackground}
                              handColor={abadHandColor}
                              coBrandingSystem={coBrandingSystem}
                              coBrandingLockup={coBrandingLockup}
                              hasPartnerLogo={Boolean(institutionLogo)}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-1">
                              <span className="truncate text-xs font-extrabold leading-snug text-neutral-950 dark:text-white">
                                {sz.name}
                              </span>
                              {selected && (
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#139BFA]" />
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium leading-tight text-neutral-500 tabular-nums dark:text-neutral-400">
                              {sz.description}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] font-medium text-neutral-400 tabular-nums dark:text-neutral-500">
                              {sz.physicalSpec ?? sz.logoSpec.specLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active format grid & logo specification summary */}
                  <div className="mt-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-[11px] font-medium text-neutral-600 tabular-nums dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
                    <div>
                      Grid <strong>{activeAbadSize.gridColumns} kol × 12 bar</strong> · Margin{' '}
                      <strong>{activeAbadSize.margin} px</strong> · Logo{' '}
                      <strong>{activeAbadSize.logoSpec.specLabel}</strong>
                    </div>
                    {activeAbadSize.physicalSpec && (
                      <div className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                        Spesifikasi fisik: {activeAbadSize.physicalSpec}
                      </div>
                    )}
                  </div>
                </div>

                {/* Institutional Co-Branding Toggle: Sistem 01 vs. Sistem 02 */}
                <div className="mt-5 rounded-lg border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-900/45">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-neutral-900 dark:text-white">
                      Sistem ko-branding instansi
                    </p>
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Bab 4 · Sistem 01 / 02
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {CO_BRANDING_SYSTEMS.map((sys) => {
                      const selected = sys.id === coBrandingSystem;
                      return (
                        <button
                          key={sys.id}
                          type="button"
                          onClick={() => setCoBrandingSystem(sys.id)}
                          title={sys.description}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/10 dark:border-[#139BFA] dark:bg-[#139BFA]/18'
                              : 'border-neutral-200 bg-white hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-neutral-950 dark:text-white">
                            {sys.shortLabel}
                          </div>
                          <div className="mt-0.5 text-[10px] font-medium leading-tight text-neutral-500 dark:text-neutral-400">
                            {sys.id === 'sistem-01' ? 'Standalone 5 Abad' : 'Jaya Raya + Instansi'}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {coBrandingSystem === 'sistem-02' && (
                    <div className="mt-3 space-y-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                      <div>
                        <p className="text-[11px] font-extrabold text-neutral-800 dark:text-neutral-200">
                          Tata letak penempatan logo (Sistem 02)
                        </p>
                        <div className="mt-1.5 space-y-1.5">
                          {CO_BRANDING_LOCKUPS.map((lkp) => {
                            const selected = lkp.id === coBrandingLockup;
                            return (
                              <button
                                key={lkp.id}
                                type="button"
                                onClick={() => setCoBrandingLockup(lkp.id)}
                                className={`flex w-full items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                                  selected
                                    ? 'border-[#139BFA] bg-[#139BFA]/10 dark:border-[#139BFA] dark:bg-[#139BFA]/18'
                                    : 'border-neutral-200 bg-white hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-neutral-950 dark:text-white">
                                    {lkp.label}
                                  </div>
                                  <div className="mt-0.5 text-[11px] font-medium leading-snug text-neutral-500 dark:text-neutral-400">
                                    {lkp.description}
                                  </div>
                                </div>
                                {selected && (
                                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#139BFA]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2.5 rounded-lg border border-neutral-200 bg-white p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-neutral-900 dark:text-white">
                            Logo mitra / BUMD / sponsor (opsional)
                          </div>
                          <div className="mt-0.5 text-[11px] font-medium leading-tight text-neutral-500 dark:text-neutral-400">
                            Mis. MRT Jakarta, Transjakarta, atau komunitas.
                          </div>
                        </div>

                        {institutionPreviewUrl ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <img
                              src={institutionPreviewUrl}
                              alt="Logo mitra instansi"
                              className="h-8 w-auto max-w-20 rounded border border-neutral-200 bg-white p-0.5 object-contain dark:border-neutral-700"
                            />
                            <button
                              type="button"
                              onClick={handleRemoveInstitutionLogo}
                              className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                              aria-label="Hapus logo mitra instansi"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-xs font-extrabold text-neutral-800 hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700">
                            <ImagePlus className="h-3.5 w-3.5" />
                            <span>Unggah logo</span>
                            <input
                              type="file"
                              accept="image/png,image/svg+xml,image/jpeg,image/webp"
                              onChange={handleInstitutionLogoUpload}
                              className="sr-only"
                            />
                          </label>
                        )}
                      </div>

                      <p className="text-[11px] leading-snug font-medium text-neutral-500 dark:text-neutral-400">
                        Aturan wajib: Lambang <strong>Jaya Raya</strong> selalu ditempatkan di
                        sebelah <strong>kiri</strong> logo <strong>5 Abad Jakarta</strong> dengan
                        jarak aman minimal <strong>1X</strong> (tinggi huruf &ldquo;J&rdquo;).
                      </p>
                    </div>
                  )}
                </div>

                {/* Background (strictly #FFFFFF or #0C121D) */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Warna latar resmi
                    </p>
                    {abadTemplateId === 'H3' && (
                      <span className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                        Tertutup foto penuh
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {ABAD_BACKGROUNDS.map((bg) => {
                      const selected = bg.id === abadBackground;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => setAbadBackground(bg.id)}
                          className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 shrink-0 rounded border border-neutral-300 dark:border-neutral-600 ${SWATCH_BG_CLASS[bg.id]}`}
                          />
                          <span className="text-xs font-extrabold text-neutral-950 dark:text-white">
                            {bg.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Solid 100%-opacity Hand Graphic Colour (5 official palette colours) */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Warna grafis tangan (100% solid)
                    </p>
                    <span className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                      5 warna resmi
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {ABAD_HAND_COLORS.map((col) => {
                      const selected = col.id === abadHandColor;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setAbadHandColor(col.id)}
                          title={`${col.label} (${col.hex})`}
                          className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <span className={`h-5 w-5 rounded ${SWATCH_BG_CLASS[col.id]}`} />
                          <span className="text-[11px] font-extrabold text-neutral-900 dark:text-neutral-100">
                            {col.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chapter 3 Legal Hand Silhouette Crop & Rotation Presets + Horizontal Flip */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Preset potongan &amp; rotasi siluet tangan
                    </p>
                    <button
                      type="button"
                      onClick={() => setAbadFlipHorizontal((prev) => !prev)}
                      aria-pressed={abadFlipHorizontal}
                      title="Balik siluet tangan secara horizontal (scaleX -1)"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-extrabold transition-colors ${
                        abadFlipHorizontal
                          ? 'border-[#139BFA] bg-[#139BFA]/12 text-[#139BFA] dark:border-[#139BFA] dark:bg-[#139BFA]/20'
                          : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                      }`}
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5" />
                      <span>Balik H</span>
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {ABAD_HAND_PRESETS.map((preset) => {
                      const selected = abadGuardrails.effectivePreset === preset.id;
                      const blockedByH2 =
                        abadGuardrails.croppedPresetsBlockedByPhotoMask && preset.isCropped;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={blockedByH2}
                          onClick={() => handleAbadPresetChange(preset.id)}
                          title={preset.description}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold text-neutral-950 dark:text-white">
                              {preset.label}
                            </div>
                            <div className="text-[11px] font-medium text-neutral-500 tabular-nums dark:text-neutral-400">
                              Rotasi {preset.rotationLabel}
                            </div>
                          </div>
                          {selected && <Check className="h-4 w-4 shrink-0 text-[#139BFA]" />}
                        </button>
                      );
                    })}
                  </div>

                  {abadGuardrails.croppedPresetsBlockedByPhotoMask && (
                    <p className="mt-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Pedoman Bab 3.16: Masking foto di dalam tangan (H2) hanya diizinkan pada{' '}
                      <strong>Siluet Utuh (0°)</strong> tanpa potongan.
                    </p>
                  )}
                </div>

                {/* Official Grid Scale Proportions & Focal Placement */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Proporsi skala resmi (
                      {activeAbadSize.formatCategory === 'horizontal' ? 'lebar' : 'tinggi'} kanvas)
                    </p>
                    <span className="text-[11px] font-extrabold text-neutral-700 tabular-nums dark:text-neutral-300">
                      {abadGuardrails.effectiveScale}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {abadGuardrails.allowedScales.map((scaleId) => {
                      const selected = abadGuardrails.effectiveScale === scaleId;
                      return (
                        <button
                          key={scaleId}
                          type="button"
                          onClick={() => setAbadHandScale(scaleId)}
                          className={`min-w-[3.25rem] flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold tabular-nums transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-[#139BFA]/8 text-neutral-950 dark:border-[#139BFA] dark:bg-[#139BFA]/15 dark:text-white'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300'
                          }`}
                        >
                          {scaleId}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {abadGuardrails.effectivePreset === 'full' &&
                  abadGuardrails.allowedPlacements.length > 1 && (
                    <div className="mt-4">
                      <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                        Titik fokus penempatan
                      </p>
                      <div className="mt-2 grid grid-cols-3 gap-1.5">
                        {abadGuardrails.allowedPlacements.map((placeId) => {
                          const selected = abadGuardrails.effectivePlacement === placeId;
                          return (
                            <button
                              key={placeId}
                              type="button"
                              onClick={() => setAbadHandPlacement(placeId)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition-colors ${
                                selected
                                  ? 'border-[#139BFA] bg-[#139BFA]/8 text-neutral-950 dark:border-[#139BFA] dark:bg-[#139BFA]/15 dark:text-white'
                                  : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300'
                              }`}
                            >
                              {ABAD_PLACEMENT_LABELS[placeId]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Exact 5-Ring Resonance Graphic & Logo Language */}
                <div className="mt-5 space-y-4">
                  {abadGuardrails.canEnableResonance ? (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                          Grafis resonansi (5 cincin konsentris)
                        </p>
                        <span className="text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                          0.5–1 pt · warna aksen
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAbadResonance(true)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-extrabold transition-colors ${
                            abadGuardrails.effectiveResonance
                              ? 'border-[#139BFA] bg-[#139BFA]/8 text-neutral-950 dark:border-[#139BFA] dark:bg-[#139BFA]/15 dark:text-white'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300'
                          }`}
                        >
                          Aktif (5 cincin)
                        </button>
                        <button
                          type="button"
                          onClick={() => setAbadResonance(false)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-extrabold transition-colors ${
                            !abadGuardrails.effectiveResonance
                              ? 'border-[#139BFA] bg-[#139BFA]/8 text-neutral-950 dark:border-[#139BFA] dark:bg-[#139BFA]/15 dark:text-white'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300'
                          }`}
                        >
                          Mati
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-[11px] font-medium text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-400">
                      <strong>Grafis resonansi dinonaktifkan otomatis</strong> (Bab 3.16): cincin
                      resonansi tidak ditampilkan pada{' '}
                      {abadGuardrails.resonanceDisabledReason === 'photo-bg'
                        ? 'latar belakang foto penuh (H3)'
                        : abadGuardrails.resonanceDisabledReason === 'cropped-hand'
                          ? 'preset siluet tangan terpotong'
                          : 'masking foto tanpa siluet tangan solid (H2)'}
                      .
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                        Bahasa logo &amp; teks (sinkron atomik)
                      </p>
                      {isLocalizing && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#139BFA]">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Menerjemahkan…</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {ABAD_LOGO_LANGUAGES.map((lang) => {
                        const selected = lang.id === abadLogoLang;
                        return (
                          <button
                            key={lang.id}
                            type="button"
                            disabled={isLocalizing}
                            onClick={() => void handleAtomicLanguageSwitch(lang.id)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-extrabold transition-colors disabled:cursor-wait disabled:opacity-60 ${
                              selected
                                ? 'border-[#139BFA] bg-[#139BFA]/8 text-neutral-950 dark:border-[#139BFA] dark:bg-[#139BFA]/15 dark:text-white'
                                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300'
                            }`}
                          >
                            {lang.id === 'id' ? 'Indonesia (ID)' : 'English (EN)'}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Mengganti <strong>ID ↔ EN</strong> menerjemahkan judul, sub-judul, &amp;
                      caption sekaligus menukar SVG logo resmi agar bahasa tidak pernah tercampur.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Step 2: Unggah foto */}
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111927]">
              <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                2. Unggah foto
              </h2>

              {/* Pre-upload Google privacy notice & official photography guidance */}
              {family === 'saya-jakarta' ? (
                <>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    Pada mode <strong>Potong orang</strong> atau <strong>Potong benda</strong>, foto
                    yang Anda unggah dikirim ke layanan Google untuk pemotongan latar otomatis. Foto
                    hanya diproses di memori peramban dan tidak pernah disimpan di server.
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {treatment === 'A'
                      ? 'Panduan foto manusia: gunakan ekspresi atau aktivitas natural dengan ruang di atas kepala agar efek pop-out di atas lingkaran tampak tiga dimensi.'
                      : treatment === 'B'
                        ? 'Panduan foto benda: tampilkan bagian paling ikonik, tajam, dan mudah dikenali dari objek tanpa latar yang ramai.'
                        : 'Panduan foto lingkaran: pastikan subjek utama berada jelas di tengah bidang foto dengan pencahayaan merata.'}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    Pada template <strong>H1 (Foto di depan tangan)</strong>, foto dikirim ke
                    layanan Google untuk pemotongan latar otomatis. Foto hanya diproses di memori
                    peramban dan tidak pernah disimpan di server.
                  </p>
                  <p className="mt-2 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {abadTemplateId === 'H1'
                      ? 'Subjek tampil di depan siluet tangan 5 jari (dengan efek pop-out pada Siluet Utuh 0°, atau berdiri utuh tanpa masking saat memakai preset tangan terpotong).'
                      : abadTemplateId === 'H2'
                        ? 'Foto penuh mengisi dan terpotong mengikuti Siluet Utuh 5 jari (0°).'
                        : 'Foto penuh mengisi latar kanvas di bawah siluet tangan solid 100%.'}
                  </p>
                </>
              )}

              {/* Preset campaign photo gallery */}
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-extrabold text-neutral-900 dark:text-white">
                    Galeri foto prasetel kampanye
                  </p>
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    Contoh resmi siap pakai
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {PRESET_PHOTOS.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    const isLoadingThis = loadingPresetId === preset.id;
                    const hasThumbFailed = Boolean(failedPresetThumbs[preset.id]);

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => void handleSelectPreset(preset)}
                        className={`group flex flex-col items-stretch overflow-hidden rounded-lg border p-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#139BFA] ${
                          isSelected
                            ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                            : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                        }`}
                      >
                        <div className="relative aspect-[3/4] w-full overflow-hidden rounded bg-neutral-200 dark:bg-neutral-800">
                          {hasThumbFailed ? (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-neutral-100 to-neutral-200 p-2 text-center dark:from-neutral-800 dark:to-neutral-900">
                              <ImagePlus className="h-5 w-5 text-neutral-500 dark:text-neutral-400" />
                              <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                                {preset.title}
                              </span>
                            </div>
                          ) : (
                            <img
                              src={preset.src}
                              alt={preset.alt}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedPresetThumbs((prev) => ({ ...prev, [preset.id]: true }))
                              }
                              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                          )}

                          {isLoadingThis && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                              <Loader2 className="h-5 w-5 animate-spin text-white" />
                            </div>
                          )}
                        </div>

                        <div className="mt-1.5 flex items-start justify-between gap-1 px-0.5">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold leading-snug text-neutral-950 dark:text-white">
                              {preset.title}
                            </div>
                            <div className="truncate text-[11px] font-medium leading-tight text-neutral-500 dark:text-neutral-400">
                              {preset.category}
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#139BFA]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Divider between preset gallery and device upload */}
              <div className="mt-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  atau unggah dari perangkat
                </span>
                <div className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
              </div>

              {/* Upload dropzone / button */}
              <div className="mt-3.5">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!isDraggingFile) setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handlePhotoDrop}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-4 text-center transition-colors ${
                    isDraggingFile
                      ? 'border-[#139BFA] bg-[#139BFA]/10'
                      : 'border-neutral-300 bg-neutral-50 hover:border-[#139BFA] hover:bg-[#139BFA]/5 dark:border-neutral-700 dark:bg-neutral-900/40 dark:hover:border-[#139BFA]'
                  }`}
                >
                  <Upload className="h-5 w-5 text-neutral-500 dark:text-neutral-400" />
                  <span className="text-xs font-extrabold text-neutral-900 dark:text-white">
                    {originalUrl && !selectedPresetId
                      ? 'Ganti foto perangkat'
                      : 'Pilih atau seret foto ke sini'}
                  </span>
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    JPG, PNG, atau WebP · disarankan sisi terpendek ≥ 1000 px
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* Rights confirmation checkbox */}
              <label className="mt-3.5 flex items-start gap-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200">
                <input
                  type="checkbox"
                  checked={rightsConfirmed}
                  onChange={(e) => setRightsConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 accent-[#139BFA]"
                />
                <span>
                  {selectedPresetId
                    ? 'Saya menggunakan foto contoh resmi kampanye ini sesuai ketentuan.'
                    : 'Saya berhak menggunakan foto ini.'}
                </span>
              </label>

              {/* Low-res warning */}
              {lowResWarning !== null && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Resolusi foto rendah (sisi terpendek {lowResWarning} px, di bawah 1000 px). Hasil
                    unduhan 2x dapat terlihat kurang tajam.
                  </span>
                </div>
              )}

              {/* Side-by-side Original vs Cut-out + "Potong di perangkat" */}
              {originalUrl && (
                <div className="mt-4 space-y-3">
                  {currentRequiresCutout ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="mb-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                            Asli
                          </p>
                          <div className="aspect-square overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900">
                            <img
                              src={originalUrl}
                              alt="Foto asli"
                              className="h-full w-full object-contain"
                            />
                          </div>
                        </div>

                        <div>
                          <p className="mb-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                            Hasil potong
                          </p>
                          <div className="checkerboard-bg relative aspect-square overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
                            {isProcessingCutout ? (
                              <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center">
                                <Loader2 className="h-5 w-5 animate-spin text-[#139BFA]" />
                                <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-200">
                                  Memotong latar…
                                </span>
                              </div>
                            ) : cutoutUrl ? (
                              <img
                                src={cutoutUrl}
                                alt="Hasil potongan foto"
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center p-2 text-center text-[11px] text-neutral-500">
                                Belum dipotong
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {cutoutNotice && (
                        <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                          {cutoutNotice}
                          {cutoutSource === 'gemini'
                            ? ' (Gemini)'
                            : cutoutSource === 'device'
                              ? ' (Perangkat)'
                              : ''}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDeviceRedo}
                          disabled={isProcessingCutout}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
                        >
                          <Cpu className="h-3.5 w-3.5" />
                          <span>Potong di perangkat</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus foto</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900/50">
                      <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        {family === '5-abad'
                          ? abadTemplateId === 'H2'
                            ? 'Foto penuh digunakan langsung di dalam siluet tangan.'
                            : 'Foto penuh digunakan langsung sebagai latar kanvas.'
                          : 'Foto penuh digunakan langsung di dalam lingkaran.'}
                      </span>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}

                  {/* Multimodal Vision Contrast & Clutter Analyzer Card */}
                  {isAnalyzingPhoto && (
                    <div className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-300">
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#139BFA]" />
                      <span>
                        Menganalisis luminansi &amp; keramaian sudut logo dengan Gemini Vision…
                      </span>
                    </div>
                  )}

                  {!isAnalyzingPhoto && photoAnalysis && (
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        photoAnalysis.isTooBusy
                          ? 'border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-100'
                          : 'border-[#05D1A8]/40 bg-[#05D1A8]/10 text-neutral-900 dark:border-[#05D1A8]/35 dark:bg-[#05D1A8]/12 dark:text-neutral-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-extrabold">
                          <Eye className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {photoAnalysis.recommendedLogoVariant === 'white'
                              ? `Logo Putih Otomatis (logo-5abad-${abadLogoLang === 'en' ? 'en-' : ''}white.svg)`
                              : `Logo Berwarna Otomatis (logo-5abad-${abadLogoLang === 'en' ? 'en-' : ''}color.svg)`}
                          </span>
                        </div>
                        <span className="rounded border border-current/25 px-1.5 py-0.5 text-[10px] font-extrabold uppercase">
                          {photoAnalysis.isTooBusy ? 'Area Ramai' : 'Kontras Bersih'}
                        </span>
                      </div>

                      {photoAnalysis.suggestion && (
                        <p className="mt-1.5 text-[11px] leading-relaxed opacity-90">
                          {photoAnalysis.suggestion}
                        </p>
                      )}

                      {photoAnalysis.isTooBusy && !(family === '5-abad' && abadTemplateId === 'H2') && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleApplyHandMaskRecommendation}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#0C121D] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-[#0C121D] dark:hover:bg-neutral-200"
                          >
                            <span>Gunakan Masking Siluet Tangan (H2)</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!isAnalyzingPhoto && photoAnalysisError && (
                    <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Catatan analisis kontras: {photoAnalysisError}
                    </p>
                  )}
                </div>
              )}

              {/* Optional Institution Logo (only for Saya … Jakarta family) */}
              {family === 'saya-jakarta' && (
                <div className="mt-5 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-neutral-900 dark:text-white">
                        Logo instansi (opsional)
                      </p>
                      <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Ditampilkan di sebelah kanan lambang Jaya Raya dengan tinggi sejajar.
                      </p>
                    </div>

                    {institutionPreviewUrl ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <img
                          src={institutionPreviewUrl}
                          alt="Logo instansi"
                          className="h-8 w-auto max-w-20 rounded border border-neutral-200 bg-white p-0.5 object-contain dark:border-neutral-700"
                        />
                        <button
                          type="button"
                          onClick={handleRemoveInstitutionLogo}
                          className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          aria-label="Hapus logo instansi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700">
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>Unggah logo</span>
                        <input
                          type="file"
                          accept="image/png,image/svg+xml,image/jpeg,image/webp"
                          onChange={handleInstitutionLogoUpload}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Step 3: Atur posisi & filter foto */}
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111927]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                  3. Atur posisi & filter foto
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoOffsetX(0);
                    setPhotoOffsetY(0);
                    setPhotoScalePct(100);
                    setPhotoFilter('normal');
                    setPhotoFilterIntensity(100);
                  }}
                  disabled={
                    photoOffsetX === 0 &&
                    photoOffsetY === 0 &&
                    photoScalePct === 100 &&
                    photoFilter === 'normal'
                  }
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100 disabled:opacity-40 whitespace-nowrap shrink-0 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <p className="mt-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Geser subjek langsung di kanvas pratinjau, atur skala, dan terapkan prasetel color
                grading langsung pada foto sebelum dirender.
              </p>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-neutral-700 dark:text-neutral-300">Skala foto</span>
                  <span className="font-extrabold text-neutral-950 tabular-nums dark:text-white">
                    {photoScalePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={200}
                  step={1}
                  value={photoScalePct}
                  disabled={!originalImg}
                  onChange={(e) => setPhotoScalePct(Number(e.target.value))}
                  className="mt-2 h-2 w-full appearance-none rounded-lg bg-neutral-200 accent-[#139BFA] disabled:opacity-40 dark:bg-neutral-800"
                />
                <div className="mt-1 flex justify-between text-[11px] font-medium text-neutral-500 tabular-nums dark:text-neutral-400">
                  <span>50%</span>
                  <span>100%</span>
                  <span>200%</span>
                </div>
              </div>

              {/* Professional Photo Color Grading Presets */}
              <div className="mt-5 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-extrabold text-neutral-900 dark:text-white">
                    Filter warna foto (Color grading)
                  </span>
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    {activePhotoFilter.label}
                    {photoFilter !== 'normal' ? ` · ${photoFilterIntensity}%` : ''}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Pilih filter warna foto"
                  className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
                >
                  {PHOTO_FILTERS.map((preset) => {
                    const selected = preset.id === photoFilter;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setPhotoFilter(preset.id);
                          if (preset.id !== 'normal' && photoFilterIntensity === 0) {
                            setPhotoFilterIntensity(100);
                          }
                        }}
                        className={`group flex flex-col items-stretch overflow-hidden rounded-lg border p-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#139BFA] ${
                          selected
                            ? 'border-[#139BFA] bg-[#139BFA]/8 dark:border-[#139BFA] dark:bg-[#139BFA]/15'
                            : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/50 dark:hover:border-neutral-700'
                        }`}
                      >
                        <div className="relative aspect-[16/10] w-full overflow-hidden rounded bg-neutral-200 dark:bg-neutral-800">
                          {originalUrl ? (
                            <img
                              src={originalUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${preset.previewFilterClass}`}
                            />
                          ) : (
                            <div className="grid h-full w-full grid-cols-3">
                              <span className={preset.tonePreviewClasses[0]} />
                              <span className={preset.tonePreviewClasses[1]} />
                              <span className={preset.tonePreviewClasses[2]} />
                            </div>
                          )}
                        </div>

                        <div className="mt-1.5 flex items-start justify-between gap-1 px-0.5">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold leading-snug text-neutral-950 dark:text-white">
                              {preset.label}
                            </div>
                            <div className="truncate text-[11px] font-medium leading-tight text-neutral-500 dark:text-neutral-400">
                              {preset.subtitle}
                            </div>
                          </div>
                          {selected && (
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#139BFA]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {photoFilter !== 'normal' && (
                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-neutral-700 dark:text-neutral-300">
                        Intensitas filter
                      </span>
                      <span className="font-extrabold text-neutral-950 tabular-nums dark:text-white">
                        {photoFilterIntensity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={photoFilterIntensity}
                      onChange={(e) => setPhotoFilterIntensity(Number(e.target.value))}
                      aria-label="Intensitas filter warna foto"
                      className="mt-1.5 h-2 w-full appearance-none rounded-lg bg-neutral-200 accent-[#139BFA] dark:bg-neutral-800"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* Step 4: Family-specific text inputs */}
            {family === 'saya-jakarta' ? (
              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111927]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                    4. Tulis kalimat
                  </h2>
                  <span
                    className={`text-xs font-extrabold tabular-nums ${
                      parsedCaption.isOverLimit
                        ? 'text-[#FC482E]'
                        : 'text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {parsedCaption.wordCount} / {WORD_LIMIT} kata
                  </span>
                </div>

                <div className="mt-3 flex items-stretch overflow-hidden rounded-lg border border-neutral-300 bg-white focus-within:border-[#139BFA] focus-within:ring-2 focus-within:ring-[#139BFA]/20 dark:border-neutral-700 dark:bg-neutral-900">
                  <span className="flex items-center border-r border-neutral-200 bg-neutral-100 px-3 text-sm font-extrabold text-neutral-900 select-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white">
                    Saya
                  </span>
                  <input
                    type="text"
                    value={middleCaption}
                    onChange={(e) => setMiddleCaption(e.target.value)}
                    placeholder="tulis isi kalimat Anda..."
                    className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm font-medium text-neutral-950 outline-none placeholder:text-neutral-400 dark:text-white dark:placeholder:text-neutral-500"
                  />
                  <span className="flex items-center border-l border-neutral-200 bg-neutral-100 px-3 text-sm font-extrabold text-neutral-900 select-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white">
                    Jakarta.
                  </span>
                </div>

                <p className="mt-2 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Tuliskan refleksi personal, aksi keseharian, profesi, atau personifikasi layanan.
                  Kata <strong>Saya</strong> dan <strong>Jakarta.</strong> otomatis memakai Plus
                  Jakarta Sans ExtraBold, sedangkan isi cerita memakai Medium (penulisan{' '}
                  <em>&ldquo;Lima Abad&rdquo;</em> otomatis disesuaikan menjadi{' '}
                  <strong>5 Abad</strong>).
                </p>

                {(middleGuardrailAudit.hadSpelledLimaAbad || middleGuardrailAudit.hadAllCaps) && (
                  <div className="mt-2.5 rounded-lg border border-[#139BFA]/35 bg-[#139BFA]/8 px-3 py-2 text-[11px] font-medium text-neutral-800 dark:border-[#139BFA]/40 dark:bg-[#139BFA]/15 dark:text-neutral-200">
                    Penyesuaian pedoman otomatis pada kanvas:{' '}
                    <strong className="font-extrabold">{parsedCaption.fullText}</strong>
                  </div>
                )}

                {parsedCaption.isOverLimit && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#FC482E]/40 bg-[#FC482E]/10 p-2.5 text-xs font-medium text-[#FC482E]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {activeLayout.blockDownloadOverLimit
                        ? `Kalimat melebihi batas ${WORD_LIMIT} kata (termasuk "Saya" dan "Jakarta."). Unduhan diblokir pada template ${activeLayout.id}.`
                        : `Kalimat melebihi ${WORD_LIMIT} kata. Peringatan pada format Story (${activeLayout.id}), unduhan tetap diperbolehkan.`}
                    </span>
                  </div>
                )}

                <div className="mt-3.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleSuggest}
                    disabled={isSuggesting || parsedCaption.isEmpty}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0C121D] px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-white dark:text-[#0C121D] dark:hover:bg-neutral-200"
                  >
                    {isSuggesting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Sarankan</span>
                  </button>

                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    3 alternatif Bahasa Indonesia ≤ 10 kata
                  </span>
                </div>

                {suggestError && (
                  <p className="mt-2 text-xs font-medium text-[#FC482E]">{suggestError}</p>
                )}

                {suggestions.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {suggestions.map((item, idx) => (
                      <button
                        key={`${item}-${idx}`}
                        type="button"
                        onClick={() => setMiddleCaption(extractMiddleFromFullCaption(item))}
                        className="block w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-left text-xs font-medium text-neutral-900 transition-colors hover:border-[#139BFA] hover:bg-[#139BFA]/5 dark:border-neutral-700 dark:bg-neutral-900/60 dark:text-neutral-100 dark:hover:border-[#139BFA]"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111927]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold tracking-tight text-neutral-950 dark:text-white">
                    4. Tulis kalimat &amp; narasi 5 Abad
                  </h2>
                  <span className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-extrabold uppercase text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    {abadLogoLang === 'en' ? 'EN · English' : 'ID · Indonesia'}
                  </span>
                </div>

                {/* 5-Era Narrative & Tone Engine */}
                <div className="mt-3.5 rounded-xl border border-[#139BFA]/30 bg-[#139BFA]/6 p-3.5 dark:border-[#139BFA]/35 dark:bg-[#139BFA]/12">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-neutral-950 dark:text-white">
                      <Sparkles className="h-3.5 w-3.5 text-[#139BFA]" />
                      <span>
                        {abadLogoLang === 'en'
                          ? '5-Era Narrative & Tone Engine'
                          : 'Mesin Narasi & Karakter 5 Abad'}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
                      Sentence Case · 5 {abadLogoLang === 'en' ? 'Centuries' : 'Abad'}
                    </span>
                  </div>

                  {/* Topic Input */}
                  <div className="mt-2.5">
                    <label
                      htmlFor="abad-narrative-topic"
                      className="text-[11px] font-bold text-neutral-700 dark:text-neutral-200"
                    >
                      {abadLogoLang === 'en'
                        ? 'Story topic or community moment'
                        : 'Topik cerita / momen warga / program kota'}
                    </label>
                    <input
                      id="abad-narrative-topic"
                      type="text"
                      value={narrativeTopic}
                      onChange={(e) => setNarrativeTopic(e.target.value)}
                      placeholder={
                        abadLogoLang === 'en'
                          ? 'e.g., Culinary heritage in Glodok, MRT night transit, coastal resilience...'
                          : 'Mis. kuliner legendaris Glodok, mobilitas MRT, festival ruang publik...'
                      }
                      className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-950 outline-none focus:border-[#139BFA] focus:ring-2 focus:ring-[#139BFA]/20 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500"
                    />
                  </div>

                  {/* 3 Official Visual Characters: Festive, Adaptif, Kontemporer */}
                  <div className="mt-3">
                    <span className="text-[11px] font-bold text-neutral-700 dark:text-neutral-200">
                      {abadLogoLang === 'en'
                        ? 'Official Visual Character'
                        : 'Karakter Visual Resmi'}
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {ABAD_VISUAL_CHARACTERS.map((charItem) => {
                        const selected = charItem.id === visualCharacter;
                        return (
                          <button
                            key={charItem.id}
                            type="button"
                            onClick={() => setVisualCharacter(charItem.id)}
                            title={
                              abadLogoLang === 'en'
                                ? charItem.descriptionEn
                                : charItem.descriptionId
                            }
                            className={`rounded-lg border px-2 py-2 text-left transition-colors ${
                              selected
                                ? 'border-[#139BFA] bg-white text-neutral-950 shadow-2xs dark:border-[#139BFA] dark:bg-neutral-900 dark:text-white'
                                : 'border-neutral-200/90 bg-white/60 text-neutral-700 hover:bg-white dark:border-neutral-700/80 dark:bg-neutral-900/50 dark:text-neutral-300 dark:hover:bg-neutral-900'
                            }`}
                          >
                            <div className="truncate text-xs font-extrabold">
                              {abadLogoLang === 'en' ? charItem.labelEn : charItem.labelId}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[10px] font-medium leading-tight text-neutral-500 dark:text-neutral-400">
                              {abadLogoLang === 'en'
                                ? charItem.descriptionEn
                                : charItem.descriptionId}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional 5-Century Historical Timeline Anchor */}
                  <div className="mt-3">
                    <label
                      htmlFor="abad-century-era"
                      className="text-[11px] font-bold text-neutral-700 dark:text-neutral-200"
                    >
                      {abadLogoLang === 'en'
                        ? '5-Century Historical Timeline (optional)'
                        : 'Jangkar Linimasa Sejarah 5 Abad (opsional)'}
                    </label>
                    <select
                      id="abad-century-era"
                      value={centuryEra}
                      onChange={(e) => setCenturyEra(e.target.value as AbadCenturyEraId)}
                      className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-xs font-bold text-neutral-900 outline-none focus:border-[#139BFA] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    >
                      {ABAD_CENTURY_ERAS.map((era) => (
                        <option key={era.id || 'all-eras'} value={era.id}>
                          {abadLogoLang === 'en'
                            ? `${era.labelEn} — ${era.themeEn}`
                            : `${era.labelId} — ${era.themeId}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGenerateNarrativeCopy()}
                      disabled={isGeneratingCopy || isLocalizing}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0C121D] px-3.5 py-2 text-xs font-extrabold text-white transition-colors hover:bg-neutral-800 disabled:cursor-wait disabled:opacity-55 dark:bg-[#139BFA] dark:text-white dark:hover:bg-[#0e86dc]"
                    >
                      {isGeneratingCopy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isGeneratingCopy
                          ? abadLogoLang === 'en'
                            ? 'Generating copy…'
                            : 'Menyusun narasi…'
                          : abadLogoLang === 'en'
                            ? 'Generate Headline & Caption'
                            : 'Buat Judul, Sub-judul & Caption'}
                      </span>
                    </button>
                  </div>

                  {generateCopyError && (
                    <p className="mt-2 text-xs font-medium text-[#FC482E]">{generateCopyError}</p>
                  )}
                </div>

                {/* Judul (Bold 700, leading 1.0) */}
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-judul"
                      className="text-xs font-extrabold text-neutral-900 dark:text-white"
                    >
                      Judul (Bold 700)
                    </label>
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      {activeAbadTemplate.headlineRequired ? 'Wajib pada H3' : '3–6 kata · Sentence Case'}
                    </span>
                  </div>
                  <textarea
                    id="abad-judul"
                    rows={2}
                    value={abadHeadline}
                    onChange={(e) => setAbadHeadline(e.target.value)}
                    placeholder="Tulis judul dalam sentence case (maksimal 3 baris)..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-950 outline-none focus:border-[#139BFA] focus:ring-2 focus:ring-[#139BFA]/20 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500"
                  />
                </div>

                {/* Sub-judul (Medium 500) */}
                <div className="mt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-subjudul"
                      className="text-xs font-extrabold text-neutral-900 dark:text-white"
                    >
                      Sub-judul (Medium 500)
                    </label>
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Opsional · 8–14 kata
                    </span>
                  </div>
                  <textarea
                    id="abad-subjudul"
                    rows={2}
                    value={abadSubheadline}
                    onChange={(e) => setAbadSubheadline(e.target.value)}
                    placeholder="Tulis sub-judul..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-950 outline-none focus:border-[#139BFA] focus:ring-2 focus:ring-[#139BFA]/20 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500"
                  />
                </div>

                {/* Teks isi / Body copy (Regular 400) */}
                <div className="mt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-bodycopy"
                      className="text-xs font-extrabold text-neutral-900 dark:text-white"
                    >
                      Teks isi (Regular 400)
                    </label>
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Opsional
                    </span>
                  </div>
                  <textarea
                    id="abad-bodycopy"
                    rows={2}
                    value={abadBodyCopy}
                    onChange={(e) => setAbadBodyCopy(e.target.value)}
                    placeholder="Tulis teks isi pendamping..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal text-neutral-950 outline-none focus:border-[#139BFA] focus:ring-2 focus:ring-[#139BFA]/20 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500"
                  />
                </div>

                {/* Social Media Post Caption + Official Hashtags */}
                <div className="mt-4 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-social-caption"
                      className="text-xs font-extrabold text-neutral-900 dark:text-white"
                    >
                      Caption unggahan media sosial
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleCopySocialCaption()}
                      disabled={!abadSocialCaption.trim()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-neutral-50 px-2.5 py-1 text-[11px] font-extrabold text-neutral-800 transition-colors hover:border-[#139BFA] hover:text-[#139BFA] disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
                    >
                      {copiedCaption ? (
                        <Check className="h-3 w-3 text-[#05D1A8]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedCaption ? 'Tersalin' : 'Salin Caption'}</span>
                    </button>
                  </div>

                  <textarea
                    id="abad-social-caption"
                    rows={4}
                    value={abadSocialCaption}
                    onChange={(e) => setAbadSocialCaption(e.target.value)}
                    placeholder="Caption multi-paragraf lengkap dengan tagar resmi..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed font-normal text-neutral-950 outline-none focus:border-[#139BFA] focus:ring-2 focus:ring-[#139BFA]/20 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:placeholder:text-neutral-500"
                  />

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#139BFA]">
                    {OFFICIAL_CAMPAIGN_HASHTAGS.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </div>

                <p className="mt-2.5 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Memakai <strong>Familjen Grotesk</strong> rata kiri dalam <em>sentence case</em>{' '}
                  (Bold 700 untuk Judul dengan <em>leading</em> terkunci 1.0, Medium 500 untuk
                  Sub-judul, Regular 400 untuk Teks isi). Huruf kapital semua, huruf kecil semua,
                  dan ejaan <em>&ldquo;Lima Abad&rdquo;</em> / <em>&ldquo;Five Centuries&rdquo;</em>{' '}
                  dinormalisasi otomatis ke angka <strong>5</strong>.
                </p>

                {(abadHeadlineAudit.hadSpelledLimaAbad ||
                  abadHeadlineAudit.hadAllCaps ||
                  abadHeadlineAudit.hadAllLowercase ||
                  abadSubheadlineAudit.hadSpelledLimaAbad ||
                  abadSubheadlineAudit.hadAllCaps ||
                  abadSubheadlineAudit.hadAllLowercase ||
                  abadBodyAudit.hadSpelledLimaAbad ||
                  abadBodyAudit.hadAllCaps ||
                  abadBodyAudit.hadAllLowercase) && (
                  <div className="mt-2.5 rounded-lg border border-[#139BFA]/35 bg-[#139BFA]/8 px-3 py-2 text-[11px] font-medium text-neutral-800 dark:border-[#139BFA]/40 dark:bg-[#139BFA]/15 dark:text-neutral-200">
                    Pedoman tipografi diterapkan otomatis pada kanvas (<em>sentence case</em> &amp;
                    angka <strong>5</strong>):{' '}
                    <strong className="font-extrabold">
                      {abadHeadlineAudit.sanitized ||
                        abadSubheadlineAudit.sanitized ||
                        abadBodyAudit.sanitized}
                    </strong>
                  </div>
                )}

                {isAbadMissingRequiredHeadline && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#FC482E]/40 bg-[#FC482E]/10 p-2.5 text-xs font-medium text-[#FC482E]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Judul wajib diisi pada template H3 (Foto latar penuh).</span>
                  </div>
                )}

                {!abadFitResult.headlineFits && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Judul masih melebihi 3 baris atau lebar kotak pada ukuran terkecil (
                      {activeAbadSize.headline.minSize} px). Persingkat judul agar muat dengan rapi.
                    </span>
                  </div>
                )}

                {!abadFitResult.subheadlineFits && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Sub-judul melewati batas margin bawah {layoutGrid.margin} px. Persingkat
                      sub-judul agar tetap di dalam area aman.
                    </span>
                  </div>
                )}

                {!abadFitResult.bodyFits && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Teks isi melewati batas margin bawah {layoutGrid.margin} px. Persingkat teks
                      isi agar tetap di dalam area aman.
                    </span>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* RIGHT COLUMN (TOP ON PHONES): Live Preview + Download Buttons */}
          <div className="lg:sticky lg:top-6">
            <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 dark:border-neutral-800 dark:bg-[#111927]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  <span className="font-extrabold text-neutral-950 dark:text-white">
                    Pratinjau Langsung
                  </span>
                  <span aria-hidden="true">·</span>
                  {family === '5-abad' ? (
                    <>
                      <span className="tabular-nums">
                        {activeAbadTemplate.id} · {activeAbadSize.name} ({activeAbadSize.width}×
                        {activeAbadSize.height})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {coBrandingSystem === 'sistem-02'
                          ? `Sistem 02 (${coBrandingLockup === 'center' ? 'Tengah' : 'Kiri'})`
                          : 'Sistem 01'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{abadLogoLang}</span>
                    </>
                  ) : (
                    <>
                      <span className="tabular-nums">
                        {activeLayout.id} ({activeLayout.width}×{activeLayout.height})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeScheme.id}</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {originalImg && (
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                      Seret foto untuk geser
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowLayoutGrid((prev) => !prev)}
                    aria-pressed={showLayoutGrid}
                    title={`Tampilkan grid tata letak ${layoutGrid.columnCount} kolom × ${layoutGrid.rowCount} baris, margin luar, dan zona aman logo 1X`}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                      showLayoutGrid
                        ? 'border-[#139BFA] bg-[#139BFA]/12 text-[#139BFA] dark:border-[#139BFA] dark:bg-[#139BFA]/20'
                        : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                  >
                    <Grid3x3 className="h-3.5 w-3.5" />
                    <span>
                      Grid {layoutGrid.columnCount}×{layoutGrid.rowCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Non-blocking Vision Clutter Advisory Banner above Live Canvas */}
              {originalImg &&
                photoAnalysis?.isTooBusy &&
                !busyBannerDismissed &&
                !(family === '5-abad' && abadTemplateId === 'H2') && (
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                      <div className="min-w-0">
                        <p className="font-extrabold">
                          {abadLogoLang === 'en'
                            ? 'Busy logo corner detected — Hand Silhouette Mask (H2) recommended'
                            : 'Area sudut logo terdeteksi ramai — disarankan Masking Siluet Tangan (H2)'}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug opacity-90">
                          {photoAnalysis.suggestion}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleApplyHandMaskRecommendation}
                        className="rounded-md bg-[#0C121D] px-2.5 py-1.5 text-[11px] font-extrabold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-[#0C121D] dark:hover:bg-neutral-200"
                      >
                        {abadLogoLang === 'en' ? 'Switch to H2 Mask' : 'Beralih ke H2'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBusyBannerDismissed(true)}
                        aria-label="Tutup saran tata letak H2"
                        className="rounded-md p-1 text-amber-800 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-900/50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

              <div className="flex items-center justify-center rounded-lg bg-neutral-100 p-3 dark:bg-neutral-900/80">
                <div className="relative inline-flex max-w-full items-center justify-center">
                  <canvas
                    ref={previewCanvasRef}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    onPointerCancel={handleCanvasPointerUp}
                    className={`${currentAspectClass} max-h-[70vh] w-auto max-w-full touch-none rounded shadow-sm ${
                      originalImg ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                    }`}
                  />

                  {showLayoutGrid && (
                    <svg
                      viewBox={`0 0 ${currentCanvasWidth} ${currentCanvasHeight}`}
                      aria-label={`Overlay grid tata letak ${layoutGrid.columnCount} kolom ${layoutGrid.rowCount} baris dan zona aman logo 1X`}
                      className="pointer-events-none absolute inset-0 h-full w-full rounded"
                    >
                      {/* Columns (10-col or 12-col per format spec) */}
                      {layoutGrid.columns.map((col) => (
                        <rect
                          key={`col-${col.index}`}
                          x={col.start}
                          y={layoutGrid.innerY}
                          width={col.size}
                          height={layoutGrid.innerH}
                          fill="#139BFA"
                          fillOpacity={0.11}
                          stroke="#139BFA"
                          strokeOpacity={0.45}
                          strokeWidth={1.5}
                        />
                      ))}

                      {/* 12 Rows */}
                      {layoutGrid.rows.map((row) => (
                        <rect
                          key={`row-${row.index}`}
                          x={layoutGrid.innerX}
                          y={row.start}
                          width={layoutGrid.innerW}
                          height={row.size}
                          fill="none"
                          stroke="#05D1A8"
                          strokeOpacity={0.5}
                          strokeWidth={1.5}
                        />
                      ))}

                      {/* Outer Margin Frame */}
                      <rect
                        x={layoutGrid.innerX}
                        y={layoutGrid.innerY}
                        width={layoutGrid.innerW}
                        height={layoutGrid.innerH}
                        fill="none"
                        stroke="#FC482E"
                        strokeOpacity={0.85}
                        strokeWidth={2.5}
                      />

                      {/* 1X Logo Safe Zone & Co-Branding Lockup Boxes */}
                      {activeLogoPlacement && (
                        <g>
                          <rect
                            x={activeLogoPlacement.safeZoneBox.x}
                            y={activeLogoPlacement.safeZoneBox.y}
                            width={activeLogoPlacement.safeZoneBox.w}
                            height={activeLogoPlacement.safeZoneBox.h}
                            fill="#F8CC00"
                            fillOpacity={0.14}
                            stroke="#F8CC00"
                            strokeWidth={2.5}
                            strokeDasharray="10 6"
                          />
                          <rect
                            x={activeLogoPlacement.logoBox.x}
                            y={activeLogoPlacement.logoBox.y}
                            width={activeLogoPlacement.logoBox.w}
                            height={activeLogoPlacement.logoBox.h}
                            fill="none"
                            stroke="#05D1A8"
                            strokeWidth={2}
                          />
                          {activeLogoPlacement.crestBox && (
                            <rect
                              x={activeLogoPlacement.crestBox.x}
                              y={activeLogoPlacement.crestBox.y}
                              width={activeLogoPlacement.crestBox.w}
                              height={activeLogoPlacement.crestBox.h}
                              fill="none"
                              stroke="#139BFA"
                              strokeWidth={2}
                              strokeDasharray="6 4"
                            />
                          )}
                          {activeLogoPlacement.partnerBox && (
                            <rect
                              x={activeLogoPlacement.partnerBox.x}
                              y={activeLogoPlacement.partnerBox.y}
                              width={activeLogoPlacement.partnerBox.w}
                              height={activeLogoPlacement.partnerBox.h}
                              fill="none"
                              stroke="#9777C9"
                              strokeWidth={2}
                              strokeDasharray="6 4"
                            />
                          )}
                        </g>
                      )}
                    </svg>
                  )}
                </div>
              </div>

              {showLayoutGrid && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-[11px] font-medium text-neutral-600 tabular-nums dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-300">
                  <span>
                    Grid{' '}
                    <strong>
                      {layoutGrid.columnCount} kol × {layoutGrid.rowCount} bar
                    </strong>{' '}
                    · Margin luar <strong>{layoutGrid.margin} px</strong> · Gutter{' '}
                    <strong>{layoutGrid.gutter} px</strong>
                  </span>
                  {activeLogoPlacement && (
                    <span>
                      Zona Aman <strong>1X = {Math.round(activeLogoPlacement.clearSpaceX)} px</strong>{' '}
                      · Logo Utama <strong>{Math.round(activeLogoPlacement.logoBox.w)} px</strong>
                      {activeLogoPlacement.crestBox ? ' · Jaya Raya di Kiri (≥1X)' : ''}
                    </span>
                  )}
                </div>
              )}

              {renderError && (
                <p className="mt-2 text-xs font-medium text-[#FC482E]">{renderError}</p>
              )}

              {/* Download Actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {!originalImg
                    ? 'Pilih foto prasetel atau unggah foto pada Langkah 2 untuk mengaktifkan unduhan.'
                    : !rightsConfirmed
                      ? 'Centang pernyataan hak guna foto pada Langkah 2.'
                      : isDownloadBlockedByWordLimit
                        ? `Kurangi kalimat hingga maksimal ${WORD_LIMIT} kata untuk mengunduh.`
                        : isAbadMissingRequiredHeadline
                          ? 'Isi Judul pada Langkah 4 untuk mengunduh template H3.'
                          : `Siap diunduh: ${exportFileName}`}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDownload(1)}
                    disabled={!canDownload}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#139BFA] px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#0e86dc] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh PNG</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownload(2)}
                    disabled={!canDownload}
                    className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-xs font-extrabold text-neutral-950 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:hover:bg-neutral-700"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh PNG 2x</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Batch CSV Upload & Multi-PNG ZIP Export */}
        <BatchCsvSection
          sectionRef={batchSectionRef}
          defaultTreatment={treatment}
          defaultPhotoFilter={photoFilter}
          defaultCoBrandingSystem={coBrandingSystem}
          defaultCoBrandingLockup={coBrandingLockup}
          defaultAbadLogoLang={abadLogoLang}
          institutionLogo={institutionLogo}
          onPreviewRow={handlePreviewBatchRow}
        />
      </main>
    </div>
  );
}
