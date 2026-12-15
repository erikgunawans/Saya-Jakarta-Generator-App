import { useGalleryPlayback } from './utils/useGalleryPlayback';
import { prefersDarkStudio, applyStudioTheme, saveStudioTheme } from './utils/theme';
import { MerchandisePreview, MERCHANDISE_SURFACES, PRODUCT_MOCKUPS, type MerchandisePreviewHandle } from './components/MerchandisePreview';
import { confirmPhotoTransfer, PHOTO_NOTICE_VERSION, type PhotoPrivacyConfig } from './utils/photoPrivacy';
import { FiveFingerPose } from './components/FiveFingerPose';
import { InstitutionLogoPicker } from './components/InstitutionLogoPicker';
import { BackToTop } from './components/BackToTop';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Pause,
  Play,
  Check,
  Cpu,
  Download,
  Eye,
  FlipHorizontal2,
  FolderArchive,
  Grid3x3,
  ImagePlus,
  Languages,
  LayoutTemplate,
  Quote,
  ScanFace,
  Loader2,
  LogOut,
  Maximize2,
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
import studioJakarta from './assets/images/jakarta-studio.webp';
import studioSejak from './assets/images/studio-sejak-1527.png';
import studioEnergi from './assets/images/studio-energi-2027.png';
import studioTransjakarta from './assets/images/studio-transjakarta.webp';
import studioAbangNone from './assets/images/studio-abang-none.webp';
import studioMonas from './assets/images/studio-monas.webp';
import studioMrt from './assets/images/studio-mrt.webp';
import studioKotaTua from './assets/images/preset_kota_tua_siang_1797077300111.jpg';
import studioBetawi from './assets/images/preset_ikon_betawi_1797077300520.jpg';

import { brandSentenceCase } from './utils/brand';
import { QuickStory } from './components/QuickStory';
import { CitizenEditor } from './components/CitizenEditor';
import { CopyCaptionButton } from './components/CopyCaptionButton';
import { PhotoSourceTabs, photoAspectRatio } from './components/AiPhotoGenerator';
import type { ImageFormat } from './utils/exportImage';
import { PhotoSaveProvider, useImageExport } from './components/PhotoSave';
import { AbadThumbnail } from './components/AbadThumbnail';
import { BatchCsvSection, BatchPreviewPayload } from './components/BatchCsvSection';
import merchIdcard from './assets/images/merchandise/idcard.webp';
import merchTotebag from './assets/images/merchandise/totebag.webp';
import merchMug from './assets/images/merchandise/mug.webp';
import merchNotebook from './assets/images/merchandise/notebook.webp';
import merchTumbler from './assets/images/merchandise/tumbler.webp';
import merchEmoney from './assets/images/merchandise/emoney.webp';
import type { AbadSizeSpec } from './templates';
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
  PersonNotDetected,
  applyRefinementMask,
} from './utils/segmentation';

// Physical mockups from Chapter 5 of the 5 Abad Jakarta visual identity guideline.
const MERCHANDISE_MOCKUPS: Readonly<Partial<Record<AbadSizeSpec['id'], string>>> = {
  'merch-idcard': merchIdcard, // p. 149
  'merch-totebag': merchTotebag, // p. 157
  'merch-mug': merchMug, // p. 159
  'merch-notebook': merchNotebook, // p. 161
  'merch-tumbler': merchTumbler, // p. 163
  'merch-emoney': merchEmoney, // p. 167
};

const STUDIO_BACKGROUNDS = [
  { src: studioJakarta, position: '55% 53%' },
  { src: studioEnergi, position: '42% 50%', banner: true },
  { src: studioSejak, position: '61% 50%', banner: true },
  { src: studioTransjakarta, position: '61% 58%' },
  { src: studioAbangNone, position: '49% 22%', crop: 'letterbox' },
  { src: studioKotaTua, position: '58% 40%' },
  { src: studioMonas, position: '50% 30%', credit: 'Indies1', source: 'https://commons.wikimedia.org/wiki/File:Jakarta_-_National_Monument.jpg' },
  { src: studioBetawi, position: '50% 18%' },
  { src: studioMrt, position: '66% 50%', credit: 'VulcanSphere', source: 'https://commons.wikimedia.org/wiki/File:Jakarta_MRT_train.jpg' },
];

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

type CutoutSource = 'none' | 'gemini' | 'device' | 'fal';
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
): Promise<{ imageBase64: string; mimeType: string }> {
  const maxDim = 1600;

  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia.');
  ctx.drawImage(img, 0, 0, w, h);

  const mimeType = 'image/jpeg';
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
  return <PhotoSaveProvider><Studio /></PhotoSaveProvider>;
}

function Studio() {
  const { saveCanvas, pngLabel } = useImageExport();
  // Theme state (persists only UI dark mode preference, never uploaded photos)
  const [isDark, setIsDark] = useState<boolean>(prefersDarkStudio);

  useEffect(() => {
    applyStudioTheme(isDark);
  }, [isDark]);

  // Template Family switch above Step 1
  const [quickStoryOpen, setQuickStoryOpen] = useState(false);
  const [backgroundIndex, setBackgroundIndex] = useState(0);
  const { paused: backgroundPaused, setPaused: setBackgroundPaused, hidden: pageHidden } = useGalleryPlayback();
  const studioBackground = STUDIO_BACKGROUNDS[backgroundIndex];

  useEffect(() => {
    if (backgroundPaused || pageHidden || quickStoryOpen) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      for (let step = 1; step < STUDIO_BACKGROUNDS.length && !cancelled; step++) {
        const nextIndex = (backgroundIndex + step) % STUDIO_BACKGROUNDS.length;
        const nextImage = new Image();
        nextImage.src = STUDIO_BACKGROUNDS[nextIndex].src;
        try {
          await nextImage.decode();
        } catch {
          continue;
        }
        if (!cancelled && !document.hidden) setBackgroundIndex(nextIndex);
        break;
      }
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [backgroundIndex, backgroundPaused, pageHidden, quickStoryOpen]);

  const [quickStoryStarted, setQuickStoryStarted] = useState(false);
  const quickStoryLauncher = useRef<HTMLButtonElement>(null);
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
    'Merayakan perjalanan 500 tahun Jakarta yang terus tumbuh bersama warganya menuju masa depan kota global yang inklusif dan berbudaya.\n\n#5AbadJakarta #KotaGlobalDanBerbudaya #SayaJakarta',
  );
  const [narrativeTopic, setNarrativeTopic] = useState('');
  const [visualCharacter, setVisualCharacter] = useState<AbadVisualCharacterId>('Festive');
  const [centuryEra, setCenturyEra] = useState<AbadCenturyEraId>('Abad 5 (The Acceleration)');
  const [isGeneratingCopy, setIsGeneratingCopy] = useState(false);
  const [generateCopyError, setGenerateCopyError] = useState<string | null>(null);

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
  const [photoPrivacy, setPhotoPrivacy] = useState<PhotoPrivacyConfig | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/privacy/config', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(config => { if (!controller.signal.aborted) setPhotoPrivacy(config); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [isGeneratedPhoto, setIsGeneratedPhoto] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<PresetPhotoId | null>(null);
  const [loadingPresetId, setLoadingPresetId] = useState<PresetPhotoId | null>(null);
  const [failedPresetThumbs, setFailedPresetThumbs] = useState<Record<string, boolean>>({});
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [photoPickerVersion, setPhotoPickerVersion] = useState(0);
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
  const [institutionLogoBusy, setInstitutionLogoBusy] = useState(false);
  const [institutionLogoError, setInstitutionLogoError] = useState<string | null>(null);
  const institutionLogoRequest = useRef(0);

  // Step 3: Position, scale & professional color grading filter
  const [positioningPhoto, setPositioningPhoto] = useState(false);
  useEffect(() => setPositioningPhoto(false), [originalImg, family]);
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
  const [exportError, setExportError] = useState('');
  const [renderError, setRenderError] = useState<string | null>(null);

  const previewHeadingRef = useRef<HTMLHeadingElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const merchandisePreviewRef = useRef<MerchandisePreviewHandle>(null);
  const [showFlatMerchandise, setShowFlatMerchandise] = useState(false);
  const enlargedPreviewRef = useRef<HTMLCanvasElement>(null);
  const previewDialogRef = useRef<HTMLDialogElement>(null);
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

  const selectedCutoutMode = useRef<CutoutApiMode | null>(null);
  useLayoutEffect(() => {
    // A photo may finish loading after the user has chosen another treatment.
    selectedCutoutMode.current = family === '5-abad' && abadTemplateId === 'H1' ? 'subject'
      : family === 'saya-jakarta' && treatment !== 'C' ? treatment : null;
  }, [family, abadTemplateId, treatment]);

  const currentRequiresCutout =
    family === '5-abad' ? activeAbadTemplate.requiresCutout : activeTreatment.requiresCutout;

  const merchandiseId = family === '5-abad' ? activeAbadSize.id : undefined;
  const merchandiseSurface = merchandiseId ? MERCHANDISE_SURFACES[merchandiseId] : undefined;
  const merchandiseImage = merchandiseId ? MERCHANDISE_MOCKUPS[merchandiseId] : undefined;
  const productMockup = merchandiseId ? PRODUCT_MOCKUPS[merchandiseId] : undefined;
  const isDrinkware = productMockup === 'merch-mug' || productMockup === 'merch-tumbler';
  const hasMerchandisePreview = Boolean(merchandiseImage && (merchandiseSurface || productMockup));
  const showMerchandise = hasMerchandisePreview && !showFlatMerchandise && !showLayoutGrid;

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

  const correctedCanvasCopy = [abadHeadlineAudit, abadSubheadlineAudit, abadBodyAudit]
    .find((audit) => audit.wasModified)?.sanitized;

  // Revoke object URLs on unmount or replacement
  useEffect(() => {
    return () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    };
  }, [originalUrl]);

  useEffect(() => {
    return () => {
      if (institutionPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(institutionPreviewUrl);
    };
  }, [institutionPreviewUrl]);

  const runDeviceCutout = useCallback(
    async (img: HTMLImageElement, targetMode: CutoutApiMode, jobId: number, notice?: string) => {
      setIsProcessingCutout(true);
      setCutoutImg(null);
      setCutoutUrl(null);
      setCutoutMetrics(null);
      setCutoutSource('none');
      setCutoutNotice(null);
      try {
        const resultDataUrl = await segmentInBrowser(img, targetMode);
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
          err instanceof PersonNotDetected ? err.message : err instanceof Error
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
    async (img: HTMLImageElement, targetMode: CutoutApiMode, jobId: number) => {
      setIsProcessingCutout(true);
      setCutoutNotice('Memproses pemotongan latar otomatis dengan Gemini...');
      try {
        const payload = await prepareUploadForApi(img);
        const resp = await fetch('/api/cutout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            treatment: targetMode,
            photoConsent: PHOTO_NOTICE_VERSION,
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

  const handleRefineEdges = async () => {
    if (!originalImg || !photoPrivacy?.refinementAvailable || !currentRequiresCutout ||
      isProcessingCutout || (!rightsConfirmed && !isGeneratedPhoto)) return;
    if (!confirmPhotoTransfer('Perbaiki tepi', 'fal.ai (BiRefNet v2)')) return;
    const job = ++cutoutJobRef.current;
    setIsProcessingCutout(true);
    setCutoutNotice('Memperbaiki tepi foto…');
    try {
      const payload = await prepareUploadForApi(originalImg);
      if (job !== cutoutJobRef.current) return;
      const response = await fetch('/api/refine-cutout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, treatment: family === '5-abad' ? 'subject' : treatment, photoConsent: PHOTO_NOTICE_VERSION }),
      });
      const data = await response.json();
      if (!response.ok || !data.mask) throw new Error(data.error || 'Masker belum tersedia.');
      const mask = await loadImageElement(data.mask);
      if (job !== cutoutJobRef.current) return;
      const url = applyRefinementMask(originalImg, mask);
      const refined = await loadImageElement(url);
      if (job !== cutoutJobRef.current) return;
      setCutoutImg(refined);
      setCutoutUrl(url);
      setCutoutMetrics(computeSubjectMetrics(refined));
      setCutoutSource('fal');
      setCutoutNotice('Tepi diperbaiki dengan BiRefNet v2.');
    } catch (error) {
      if (job === cutoutJobRef.current) setCutoutNotice(error instanceof Error ? error.message : 'Perbaikan tepi gagal.');
    } finally {
      if (job === cutoutJobRef.current) setIsProcessingCutout(false);
    }
  };

  const handleFamilyChange = (nextFamily: TemplateFamilyId) => {
    if (nextFamily === family) return;
    ++cutoutJobRef.current;
    setIsProcessingCutout(false);
    setFamily(nextFamily);
    setExportError('');
    if (nextFamily === 'ekspresi-pribadi') return;
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);

    if (originalImg && originalFile) {
      if (nextFamily === '5-abad' && abadTemplateId === 'H1') {
        const jobId = ++cutoutJobRef.current;
        void runDeviceCutout(originalImg, 'subject', jobId);
      } else if (nextFamily === 'saya-jakarta' && (treatment === 'A' || treatment === 'B')) {
        const jobId = ++cutoutJobRef.current;
        void runDeviceCutout(originalImg, treatment, jobId);
      }
    }
  };

  const logoCorner = family === 'saya-jakarta' ? 'top-right'
    : coBrandingSystem === 'sistem-02' && coBrandingLockup === 'center' ? 'top-center' : 'top-left';

  const runPhotoVisionAnalysis = useCallback(
    async (img: HTMLImageElement) => {
      const jobId = ++visionJobRef.current;
      setIsAnalyzingPhoto(true);
      setPhotoAnalysisError(null);
      setBusyBannerDismissed(false);

      try {
        const preview = prepareVisionPreviewForApi(img);
        const resp = await fetch('/api/analyze-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...preview,
            logoCorner,
            language: abadLogoLang,
            photoConsent: PHOTO_NOTICE_VERSION,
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
              ? brandSentenceCase(data.suggestion)
              : '',
        };

        setPhotoAnalysis(analysis);
        if (family === '5-abad') setAbadBackground(analysis.recommendedLogoVariant === 'white' ? 'ink' : 'white');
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
    [abadLogoLang, family, logoCorner],
  );

  const clearPhotoAnalysis = () => {
    visionJobRef.current += 1;
    setIsAnalyzingPhoto(false);
    setPhotoAnalysis(null);
    setPhotoAnalysisError(null);
  };

  const requestCloudPhotoProcessing = (operation: 'cutout' | 'analysis') => {
    if (!originalImg || !photoPrivacy?.cloudEnabled || (!rightsConfirmed && !isGeneratedPhoto)) return;
    if (operation === 'analysis') {
      if (confirmPhotoTransfer('Analisis kontras', photoPrivacy.analysisProvider)) {
        void runPhotoVisionAnalysis(originalImg);
      }
      return;
    }
    const mode = family === '5-abad' ? 'subject' : treatment;
    if (mode !== 'C' && confirmPhotoTransfer('Pemotongan latar', photoPrivacy.cutoutProvider)) {
      void runGeminiCutout(originalImg, mode, ++cutoutJobRef.current);
    }
  };

  const cutNewPhoto = (img: HTMLImageElement) => {
    const jobId = ++cutoutJobRef.current;
    const mode = selectedCutoutMode.current;
    if (mode) void runDeviceCutout(img, mode, jobId);
  };

  const processUploadedFile = async (file: File, generation?: AbortSignal, poseEdit = false) => {
    const loadId = ++photoLoadRef.current;
    setLoadingPresetId(null);

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(objectUrl);
      if (photoLoadRef.current !== loadId || generation?.aborted) {
        URL.revokeObjectURL(objectUrl);
        return;
      }

      const minSide = Math.min(img.naturalWidth, img.naturalHeight);
      setLowResWarning(minSide < 1000 ? minSide : null);

      cutoutJobRef.current++;
      setSelectedPresetId(null);
      if (!poseEdit) setIsGeneratedPhoto(Boolean(generation));
      setOriginalUrl(objectUrl);
      setOriginalImg(img);
      setOriginalFile(file);
      setCutoutUrl(null);
      setCutoutImg(null);
      setCutoutMetrics(null);
      setCutoutSource('none');
      setCutoutNotice(null);
      setIsProcessingCutout(false);
      if (!poseEdit) {
        setPhotoOffsetX(0);
        setPhotoOffsetY(0);
        setPhotoScalePct(100);
        setRightsConfirmed(Boolean(generation));
      }
      clearPhotoAnalysis();

      cutNewPhoto(img);
    } catch {
      URL.revokeObjectURL(objectUrl);
      if (photoLoadRef.current === loadId && !generation?.aborted) {
        const message = 'Berkas gambar tidak dapat dibaca. Gunakan JPG, PNG, atau WebP.';
        setCutoutNotice(message);
        if (generation) throw new Error(message);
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
      if (targetFamily === '5-abad') {
        if (targetAbadTemplate === 'H1' && !cutoutImg) {
          const jobId = ++cutoutJobRef.current;
          void runDeviceCutout(originalImg, 'subject', jobId);
        }
      } else if (
        (targetTreatment === 'A' || targetTreatment === 'B') &&
        (!cutoutImg || treatment !== targetTreatment)
      ) {
        const jobId = ++cutoutJobRef.current;
        void runDeviceCutout(originalImg, targetTreatment, jobId);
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

      setIsGeneratedPhoto(false);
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

      clearPhotoAnalysis();

      cutNewPhoto(img);
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (photoLoadRef.current === loadId) {
        setLoadingPresetId(null);
        setCutoutNotice('Foto prasetel tidak dapat dimuat saat ini. Silakan coba lagi atau unggah dari perangkat.');
      }
    }
  };

  const handlePreviewBatchRow = (params: BatchPreviewPayload) => {
    setPhotoPickerVersion((v) => v + 1);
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
      setAbadHeadline(brandSentenceCase(params.headline));
      setAbadSubheadline(brandSentenceCase(params.subheadline));

      setAbadHandPreset(params.templateId === 'H3' ? 'halfRight' : 'full');
      setAbadResonance(params.templateId === 'H1');
      setAbadHandPlacement('center');
      setAbadFlipHorizontal(false);

      const overrideMode = {
        family: '5-abad' as TemplateFamilyId,
        treatment: 'A' as TreatmentId,
        abadTemplateId: params.templateId,
      };
      if (params.photoSource.kind === 'preset') {
        void handleSelectPreset(params.photoSource.preset, overrideMode);
      } else {
        void processUploadedFile(params.photoSource.file);
      }
    } else {
      setFamily('saya-jakarta');
      setLayoutId(params.layoutId);
      setSchemeId(params.schemeId);
      setTreatment(params.treatment);
      setMiddleCaption(extractMiddleFromFullCaption(params.captionRaw));

      const overrideMode = {
        family: 'saya-jakarta' as TemplateFamilyId,
        treatment: params.treatment,
      };
      if (params.photoSource.kind === 'preset') {
        void handleSelectPreset(params.photoSource.preset, overrideMode);
      } else {
        void processUploadedFile(params.photoSource.file);
      }
    }

    requestAnimationFrame(() => {
      const heading = previewHeadingRef.current;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    });
  };

  const handleTreatmentChange = (nextTreatment: TreatmentId) => {
    ++cutoutJobRef.current;
    setIsProcessingCutout(false);
    setCutoutNotice(null);
    setTreatment(nextTreatment);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);

    if ((nextTreatment === 'A' || nextTreatment === 'B') && originalImg && originalFile) {
      const jobId = ++cutoutJobRef.current;
      void runDeviceCutout(originalImg, nextTreatment, jobId);
    }
  };

  const handleAbadTemplateChange = (nextTemplate: AbadTemplateId) => {
    ++cutoutJobRef.current;
    setIsProcessingCutout(false);
    setAbadTemplateId(nextTemplate);
    setPhotoOffsetX(0);
    setPhotoOffsetY(0);
    setPhotoScalePct(100);

    // Chapter 3 Guardrails:
    // - H2 (photo masking inside hand) strictly locks hand preset to 'full' (0°) and disables Resonance
    // - H3 (full-bleed photographic background) automatically disables Resonance
    if (nextTemplate === 'H2') {
      setAbadHandPreset('full');
    } else if (nextTemplate === 'H3' && abadHandPreset === 'full') {
      setAbadHandPreset('halfRight');
    }

    if (nextTemplate === 'H1' && originalImg && originalFile && !cutoutImg) {
      const jobId = ++cutoutJobRef.current;
      void runDeviceCutout(originalImg, 'subject', jobId);
    }
  };

  const handleAbadPresetChange = (nextPreset: AbadHandPresetId) => {
    // Guardrail: never allow cropped hand presets when H2 photo masking is active
    if (abadTemplateId === 'H2' && nextPreset !== 'full') {
      return;
    }
    setAbadHandPreset(nextPreset);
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
    setIsGeneratedPhoto(false);
    setPhotoPickerVersion((v) => v + 1);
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
    if (!ABAD_LOGO_LANGUAGES.some((lang) => lang.id === nextLang && lang.available)) return;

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
        setAbadHeadline(brandSentenceCase(data.headline));
      }
      if (typeof data.subheadline === 'string') {
        setAbadSubheadline(brandSentenceCase(data.subheadline));
      }
      if (typeof data.bodyCopy === 'string') {
        setAbadBodyCopy(brandSentenceCase(data.bodyCopy));
      }
      if (typeof data.caption === 'string') {
        setAbadSocialCaption(data.caption ? ensureOfficialHashtags(data.caption) : '');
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

      setAbadHeadline(brandSentenceCase(data.headline));
      setAbadSubheadline(brandSentenceCase(data.subheadline));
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

  const applyInstitutionLogo = async (url: string, svgText?: Promise<string>) => {
    const request = ++institutionLogoRequest.current;
    setInstitutionLogoBusy(true);
    setInstitutionLogoError(null);
    let applied = false;
    try {
      const [img, svgSize] = await Promise.all([
        loadImageElement(url),
        svgText?.then(parseSvgIntrinsicSize).catch(() => null),
      ]);
      if (request !== institutionLogoRequest.current) return;
      setInstitutionLogo(measureArtworkBounds(img, svgSize));
      setInstitutionPreviewUrl(url);
      applied = true;
    } catch {
      if (request === institutionLogoRequest.current) {
        setInstitutionLogoError('Logo gagal dimuat. Coba pilih atau unggah kembali.');
      }
    } finally {
      if (!applied && url.startsWith('blob:')) URL.revokeObjectURL(url);
      if (request === institutionLogoRequest.current) setInstitutionLogoBusy(false);
    }
  };

  const handleInstitutionLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
    void applyInstitutionLogo(URL.createObjectURL(file), isSvg ? file.text() : undefined);
  };

  const handleRemoveInstitutionLogo = () => {
    institutionLogoRequest.current += 1;
    setInstitutionLogoBusy(false);
    setInstitutionLogoError(null);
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
      setSuggestions(data.suggestions.map((suggestion) => brandSentenceCase(suggestion)));
    } catch (err) {
      setSuggestError(err instanceof Error ? err.message : 'Gagal menghubungi layanan saran.');
    } finally {
      setIsSuggesting(false);
    }
  };

  // Render live canvas whenever state changes
  useEffect(() => {
    const preview = previewCanvasRef.current;
    if (!preview) return;
    merchandisePreviewRef.current?.invalidate();
    // Keep asynchronous logo and font loads from painting over a newer selection.
    const frame = document.createElement('canvas');
    let cancelled = false;
    const displayFrame = () => {
      preview.width = frame.width;
      preview.height = frame.height;
      preview.getContext('2d')?.drawImage(frame, 0, 0);
      merchandisePreviewRef.current?.paint(frame);
    };

    if (family === '5-abad') {
      const previewScale = Math.min(
        1,
        2200 / Math.max(activeAbadSize.width, activeAbadSize.height),
      );
      renderAbadCanvas(frame, {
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
            displayFrame();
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
      renderCampaignCanvas(frame, {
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
            displayFrame();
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
  const openEnlargedPreview = () => {
    const source = previewCanvasRef.current;
    const canvas = enlargedPreviewRef.current;
    const dialog = previewDialogRef.current;
    if (!source || !canvas || !dialog || dialog.open) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.width = source.width;
    canvas.height = source.height;
    context.drawImage(source, 0, 0);
    dialog.showModal();
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!originalImg || (e.pointerType !== 'mouse' && !positioningPhoto)) return;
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
    if (!drag || !drag.active || drag.pointerId !== e.pointerId || !canvas) return;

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
    family === '5-abad' && !isDrinkware && activeAbadTemplate.headlineRequired && !abadHeadline.trim();

  const needsPersonCutout = family === 'saya-jakarta' && treatment === 'A' && !cutoutImg;
  const canDownload =
    Boolean(originalImg) &&
    (isGeneratedPhoto || rightsConfirmed) &&
    !isDownloadBlockedByWordLimit &&
    !isAbadMissingRequiredHeadline &&
    !needsPersonCutout &&
    !isProcessingCutout &&
    !isExporting;

  const previewLayoutName = family === '5-abad' ? activeAbadTemplate.name : activeLayout.name;
  const previewPhoto = PRESET_PHOTOS.find(preset => preset.id === selectedPresetId)?.title;
  const previewCopy = family === '5-abad'
    ? [...abadFitResult.headlineLines, ...abadFitResult.subheadlineLines, ...abadFitResult.bodyLines].join(' ')
    : parsedCaption.fullText;
  const previewDescription = [
    previewLayoutName, `${currentCanvasWidth} × ${currentCanvasHeight} px.`,
    originalImg ? `Foto: ${previewPhoto || originalFile?.name || 'foto pilihan'}.` : 'Belum ada foto.',
    institutionLogo ? 'Logo instansi ditambahkan.' : '',
    previewCopy,
  ].filter(Boolean).join(' ');

  const exportBasename =
    family === '5-abad'
      ? `5abad-jakarta_${abadTemplateId.toLowerCase()}_${abadSizeId}_${coBrandingSystem === 'sistem-02' ? 's02' : 's01'}_${getFormattedDate()}`
      : `saya-jakarta_${activeLayout.id.toLowerCase()}_${activeScheme.id.toLowerCase()}_${getFormattedDate()}`;

  const handleDownload = async (format: ImageFormat) => {
    if (!canDownload) return;
    setIsExporting(true);
    setExportError('');
    try {
      const exportCanvas = document.createElement('canvas');
      if (family === '5-abad') {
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
          exportScale: 1,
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
          exportScale: 1,
        });
      }

      await saveCanvas(exportCanvas, exportBasename, format);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Gagal mengunduh gambar.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="studio min-h-dvh text-brand-ink">
      {/* Top Workspace Bar with Atomic ID <-> EN Localization Switch */}
      <a className="studio-skip" href="#generator-workspace">Lewati ke generator</a>
      <header id="studio-top" tabIndex={-1} className="studio-header mx-auto max-w-[1920px] px-4 pt-2.5 sm:px-6">
        <div data-campaign={family} className="studio-nav-island flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5">
          <img
            src="/assets/logo-saya-jakarta-white.svg"
            alt="Saya Jakarta"
            className="h-8 w-auto"
          />

          <div className="studio-header-actions flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
            {/* Prominent Atomic Bahasa Indonesia <-> English Switch */}
            {family !== 'ekspresi-pribadi' && <div
              role="group"
              aria-label="Bahasa logo dan teks kanvas"
              className="inline-flex items-center gap-1 rounded-lg border border-brand-line bg-brand-surface p-1"
            >
              <span className="hidden items-center gap-1 pl-2 pr-1 text-[11px] font-medium text-brand-quiet sm:inline-flex">
                {isLocalizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#139BFA]" />
                ) : (
                  <Languages className="h-3.5 w-3.5 text-[#139BFA]" />
                )}
                <span>{isLocalizing ? 'Menerjemahkan…' : 'Bahasa'}</span>
              </span>

              {ABAD_LOGO_LANGUAGES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  disabled={!lang.available || isLocalizing}
                  aria-pressed={abadLogoLang === lang.id}
                  onClick={() => void handleAtomicLanguageSwitch(lang.id)}
                  className={`inline-flex flex-col items-center rounded-md px-2 py-1 text-xs font-medium disabled:cursor-not-allowed ${
                    abadLogoLang === lang.id ? 'bg-brand-inverse text-brand-inverse' : 'text-brand-quiet'
                  }`}
                >
                  {lang.label}
                  {!lang.available && <span className="text-[10px] leading-tight">Belum tersedia</span>}
                </button>
              ))}
            </div>}

            <button
              type="button"
              onClick={() => {
                saveStudioTheme(!isDark);
                setIsDark(!isDark);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-xs font-medium text-brand-ink transition-colors hover:underline whitespace-nowrap shrink-0"
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span className="hidden sm:inline">{isDark ? 'Mode terang' : 'Mode gelap'}</span>
            </button>
            <a href="/privasi" className="studio-sign-out">Privasi</a>
            <form action="/auth/logout" method="post">
              <button type="submit" className="studio-sign-out" aria-label="Keluar" title="Keluar">
                <LogOut size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </form>
          </div>
        </div>

        {family !== 'ekspresi-pribadi' && localizationError && (
          <div className="border-t border-[#FC482E] bg-brand-surface px-4 py-2 sm:px-6">
            <div className="mx-auto flex max-w-[1920px] items-center justify-between gap-3 text-xs font-normal text-brand-ink">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{localizationError}</span>
              </div>
              <button
                type="button"
                onClick={() => setLocalizationError(null)}
                aria-label="Tutup pesan kesalahan lokalisasi"
                className="rounded p-1 hover:underline"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Workspace: Mobile puts preview on top (flex-col-reverse), Desktop puts controls left + preview right */}
      <main id="generator-workspace" tabIndex={-1} className="studio-main mx-auto max-w-[1920px] px-4 py-4 sm:px-6 lg:py-6">
        {quickStoryStarted && <QuickStory active={quickStoryOpen} onExit={() => {
          setQuickStoryOpen(false);
          requestAnimationFrame(() => quickStoryLauncher.current?.focus());
        }} />}
        <div hidden={quickStoryOpen} className="studio-workspace">
        <div className="studio-intro-shell">
        <section className="studio-intro">
          <div className="studio-intro-copy">
            <h1 className="max-w-5xl">{family === 'ekspresi-pribadi' ? 'Ekspresi pribadi / Saya Jakarta' : family === '5-abad'
                ? abadLogoLang === 'en'
                  ? 'Generator for 5 Centuries of Jakarta'
                  : 'Generator 5 Abad Jakarta'
                : 'Generator “Saya … Jakarta”'}</h1>
            <p>{family === 'ekspresi-pribadi'
              ? 'Bagikan potret dan harapan Anda untuk Jakarta.'
              : 'Buat visual kampanye 5 Abad Jakarta dengan foto dan teks Anda.'}</p>
            <div className="studio-intro-actions mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <button type="button" ref={quickStoryLauncher}
                className="studio-hero-cta min-h-11 font-semibold"
                onClick={() => {
                  setQuickStoryStarted(true);
                  setQuickStoryOpen(true);
                }}>
                Buat visual cepat
                <span className="studio-cta-icon"><ArrowDown aria-hidden="true" size={15} strokeWidth={1.65} /></span>
              </button>
              <a
                className="studio-edit-link"
                href={family === 'ekspresi-pribadi' ? '#citizen-photo-sources' : '#campaign-editing'}
              >
                {family === 'ekspresi-pribadi' ? 'Pilih foto' : 'Sesuaikan desain'}
                <span className="studio-cta-icon"><ArrowDown aria-hidden="true" size={15} strokeWidth={1.65} /></span>
              </a>
              <button
                type="button"
                className="studio-background-toggle"
                aria-label={backgroundPaused ? 'Putar latar otomatis' : 'Jeda latar otomatis'}
                title={backgroundPaused ? 'Putar latar otomatis' : 'Jeda latar otomatis'}
                onClick={() => setBackgroundPaused(paused => !paused)}
              >
                {backgroundPaused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
              </button>
            </div>
            <div className="studio-background-credit">
              {studioBackground.source && <>
                Foto <a href={studioBackground.source}>{studioBackground.credit} / Wikimedia Commons</a>
                {' · '}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · dipotong
              </>}
            </div>
          </div>
          <div className="studio-intro-art" data-banner={Boolean(studioBackground.banner)}>
            <img src={studioBackground.src} alt="" className="studio-city-image"
              data-crop={studioBackground.crop}
              style={{ objectPosition: studioBackground.position }} />
            {!studioBackground.banner && (
              <img
                src={abadLogoLang === 'en' ? '/assets/logo-5abad-en-white.svg' : '/assets/logo-5abad-white.svg'}
                alt=""
                className="studio-campaign-mark"
              />
            )}
          </div>
        </section>
        </div>
        <div className="studio-workspace-nav">
        <div
          role="tablist"
          aria-label="Pilih keluarga template"
          className="studio-tabs grid min-w-0 grid-cols-3 gap-1"
        >
          {TEMPLATE_FAMILIES.map((item, index) => {
            const active = item.id === family;
            const Icon = item.id === '5-abad' ? LayoutTemplate : item.id === 'ekspresi-pribadi' ? ScanFace : Quote;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`family-tab-${item.id}`}
                aria-controls="family-workspace"
                data-campaign={item.id}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => handleFamilyChange(item.id)}
                onKeyDown={(event) => {
                  const count = TEMPLATE_FAMILIES.length;
                  const destinations: Record<string, number> = {
                    ArrowRight: (index + 1) % count,
                    ArrowLeft: (index + count - 1) % count,
                    Home: 0,
                    End: count - 1,
                  };
                  const next = destinations[event.key];
                  if (typeof next !== 'number') return;
                  event.preventDefault();
                  handleFamilyChange(TEMPLATE_FAMILIES[next].id);
                  event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
                }}
                className="studio-family-tab min-w-0 text-left"
              >
                <Icon aria-hidden="true" size={18} strokeWidth={1.7} className="studio-tab-icon" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-tight sm:text-base">
                    {item.id === 'ekspresi-pribadi' ? <>
                      <span className="sm:hidden">Ekspresi pribadi</span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </> : item.label}
                  </span>
                  <span className="studio-family-subtitle mt-1 block text-xs leading-snug">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="studio-batch-jump"
          onClick={() => {
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            batchSectionRef.current?.focus({ preventScroll: true });
            batchSectionRef.current?.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth' });
          }}>
          <FolderArchive aria-hidden="true" size={17} strokeWidth={1.7} />
          Ekspor dari CSV
        </button>
        </div>

        <div role="tabpanel" id="family-workspace" aria-labelledby={`family-tab-${family}`} tabIndex={0} className="min-w-0">
        <CitizenEditor active={family === 'ekspresi-pribadi'} />
        {family !== 'ekspresi-pribadi' && <div className="studio-campaign-workspace flex min-w-0 flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(340px,380px)] lg:items-start">
          {/* Live preview and downloads */}
          <div className="studio-proof-shell min-w-0 lg:sticky lg:top-6">
            <div className="studio-proof overflow-hidden rounded-xl border border-brand-line bg-brand-surface p-4 sm:p-5">
              <div className="studio-proof-header mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="min-w-0 space-y-1">
                  <h2 ref={previewHeadingRef} tabIndex={-1} className="scroll-mt-6 text-lg font-semibold leading-tight text-brand-ink">
                    Pratinjau langsung
                  </h2>
                  <p aria-live="polite" aria-atomic="true" className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-brand-ink">
                    <span className="font-semibold">
                      {family === '5-abad' ? activeAbadTemplate.name : activeLayout.name}
                    </span>
                    <span className="studio-dimension-label whitespace-nowrap tabular-nums">
                      {currentCanvasWidth} × {currentCanvasHeight} px
                    </span>
                  </p>
                  <p className="text-xs text-brand-quiet">
                    {family === '5-abad'
                      ? [
                          activeAbadSize.name,
                          coBrandingSystem === 'sistem-02'
                            ? `Sistem 02 (${coBrandingLockup === 'center' ? 'tengah' : 'kiri'})`
                            : 'Sistem 01',
                          abadLogoLang === 'en' ? 'English' : 'Indonesia',
                        ].join(' · ')
                      : `${activeLayout.id} · ${activeScheme.id}`}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  {originalImg && !showMerchandise && (
                    <span className="text-[11px] font-normal text-brand-quiet">
                      Seret foto untuk geser
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowLayoutGrid((prev) => !prev)}
                    aria-pressed={showLayoutGrid}
                    title={`Tampilkan grid tata letak ${layoutGrid.columnCount} kolom × ${layoutGrid.rowCount} baris, margin luar, dan zona aman logo 1X`}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      showLayoutGrid
                        ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                        : 'border-brand-line bg-brand-surface text-brand-ink hover:underline'
                    }`}
                  >
                    <Grid3x3 className="h-3.5 w-3.5" />
                    <span className="studio-grid-label">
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
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2.5 rounded-lg border border-[#F8CC00] bg-brand-surface px-3 py-2.5 text-xs text-brand-ink">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" />
                      <div className="min-w-0">
                        <p className="font-medium">
                          {abadLogoLang === 'en'
                            ? 'A hand mask (H2) can help the logo stand out'
                            : 'Gunakan siluet tangan (H2) agar logo lebih jelas'}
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
                        className="rounded-md bg-brand-inverse px-2.5 py-1.5 text-[11px] font-medium text-brand-inverse transition-colors hover:underline"
                      >
                        {abadLogoLang === 'en' ? 'Use the H2 mask' : 'Beralih ke H2'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBusyBannerDismissed(true)}
                        aria-label="Tutup saran tata letak H2"
                        className="rounded-md p-1 text-brand-ink hover:underline"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

              {hasMerchandisePreview && merchandiseImage && (
                <>
                  <div role="group" aria-label="Tampilan pratinjau merchandise" className="mb-3 flex flex-wrap gap-2">
                    <button type="button" className="studio-merch-view" aria-pressed={Boolean(showMerchandise)}
                      onClick={() => { setShowFlatMerchandise(false); setShowLayoutGrid(false); }}>
                      Pada produk
                    </button>
                    <button type="button" className="studio-merch-view" aria-pressed={!showMerchandise}
                      onClick={() => setShowFlatMerchandise(true)}>
                      Desain cetak
                    </button>
                  </div>
                  <div style={{ display: showMerchandise ? undefined : 'none' }}>
                    <MerchandisePreview key={merchandiseId} image={merchandiseImage} surface={merchandiseSurface}
                      mockupEnabled={Boolean(productMockup === 'merch-tumbler' ? photoPrivacy?.tumblerMockupAvailable : photoPrivacy?.mugMockupAvailable)}
                      photoCleared={!originalImg || rightsConfirmed || isGeneratedPhoto}
                      product={productMockup} name={activeAbadSize.name} previewRef={merchandisePreviewRef} />
                  </div>
                </>
              )}
              <div className="studio-canvas flex items-center justify-center rounded-lg p-2 sm:p-4"
                style={{ display: showMerchandise ? 'none' : undefined }}>
                <div className="relative inline-flex max-w-full items-center justify-center">
                  <canvas
                    ref={previewCanvasRef}
                    role="img" aria-label="Pratinjau desain" aria-describedby="design-description"
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    onPointerCancel={handleCanvasPointerUp}
                    className={`${currentAspectClass} max-h-[70vh] w-auto max-w-full rounded border border-brand-line ${
                      positioningPhoto && originalImg ? 'touch-none cursor-grab active:cursor-grabbing' : 'touch-auto'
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
                          fill="none"
                          stroke="#139BFA"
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
                            fill="none"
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

              <p id="design-description" className="sr-only">{previewDescription}</p>
              {originalImg && !showMerchandise && <button type="button"
                aria-pressed={positioningPhoto} className="studio-option mt-2 min-h-11 px-3 text-sm"
                onClick={() => setPositioningPhoto(value => !value)}>
                {positioningPhoto ? 'Selesai menggeser foto' : 'Geser foto di kanvas'}
              </button>}

              {isDrinkware && !showMerchandise && (
                <div className="mt-2 grid grid-cols-2 text-center text-xs text-brand-quiet">
                  <span>Sisi grafis</span>
                  <span>Sisi logo</span>
                </div>
              )}

              {showLayoutGrid && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-brand-line bg-brand-surface px-3 py-1.5 text-[11px] font-normal text-brand-quiet tabular-nums">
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
                      Zona aman <strong>1X = {Math.round(activeLogoPlacement.clearSpaceX)} px</strong>{' '}
                      · Logo utama <strong>{Math.round(activeLogoPlacement.logoBox.w)} px</strong>
                      {activeLogoPlacement.crestBox ? ' · Jaya Raya di kiri (≥1X)' : ''}
                    </span>
                  )}
                </div>
              )}

              {renderError && (
                <p className="mt-2 text-xs font-normal text-brand-ink">{renderError}</p>
              )}

              {exportError && <p role="alert" className="mt-2 text-xs">{exportError}</p>}

              {/* Download Actions */}
              <div className="studio-proof-actions mt-4">
                <button type="button" onClick={openEnlargedPreview} className="studio-enlarge-preview">
                  <Maximize2 size={16} strokeWidth={1.7} aria-hidden="true" />
                  Perbesar pratinjau
                </button>
                <dialog ref={previewDialogRef} aria-labelledby="studio-enlarged-title" className="studio-preview-dialog">
                  <div className="studio-preview-dialog-header">
                    <div>
                      <h2 id="studio-enlarged-title" className="text-lg font-semibold">Pratinjau desain</h2>
                      <p className="text-sm tabular-nums text-brand-quiet">
                        {family === '5-abad' ? activeAbadTemplate.name : activeLayout.name}
                        {' · '}{currentCanvasWidth} × {currentCanvasHeight} px
                      </p>
                    </div>
                    <form method="dialog">
                      <button type="submit" aria-label="Tutup pratinjau" className="studio-close-preview">
                        <X size={20} strokeWidth={1.7} aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                  <div className="studio-canvas flex justify-center rounded-lg p-3 sm:p-4">
                    <p id="enlarged-design-description" className="sr-only">{previewDescription}</p>
                    <canvas ref={enlargedPreviewRef} role="img" aria-describedby="enlarged-design-description" aria-label="Tampilan desain yang diperbesar" className="max-h-[72dvh] max-w-full rounded object-contain" />
                  </div>
                </dialog>
                <div className="studio-export-bar">
                <div className="text-xs font-normal text-brand-quiet">
                  {!originalImg
                    ? 'Tambahkan foto pada langkah 2 untuk mengunduh gambar.'
                    : !isGeneratedPhoto && !rightsConfirmed
                      ? 'Centang pernyataan hak guna foto pada langkah 2.'
                      : needsPersonCutout && !isProcessingCutout
                        ? 'Pilih potongan lain atau perbaiki tepi pada langkah 2 untuk mengunduh.'
                      : isDownloadBlockedByWordLimit
                        ? `Kurangi kalimat hingga maksimal ${WORD_LIMIT} kata untuk mengunduh.`
                        : isAbadMissingRequiredHeadline
                          ? 'Isi judul pada langkah 4 untuk mengunduh template H3.'
                          : `Ukuran asli · ${currentCanvasWidth} × ${currentCanvasHeight} px`}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <CopyCaptionButton caption={family === '5-abad' ? abadSocialCaption : parsedCaption.isEmpty ? '' : parsedCaption.fullText} />
                  <button
                    type="button"
                    onClick={() => void handleDownload('png')}
                    disabled={!canDownload}
                    className="inline-flex items-center gap-2 rounded-lg studio-primary-action px-4 py-2.5 text-xs font-semibold max-w-full whitespace-normal"
                  >
                    <Download className="h-4 w-4" />
                    <span>{pngLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownload('jpg')}
                    disabled={!canDownload}
                    className="inline-flex items-center gap-2 rounded-lg border border-brand-line bg-brand-surface px-4 py-2.5 text-xs font-medium text-brand-ink transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-45 max-w-full whitespace-normal"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh JPG</span>
                  </button>
                </div>
              </div>
              </div>
            </div>
          </div>

          {/* Campaign editing controls */}
          <div id="campaign-editing" tabIndex={-1} className="space-y-6 scroll-mt-4">
            {/* Step 1: Pilih template */}
            {family === 'saya-jakarta' ? (
              <section className="studio-editor-panel rounded-xl border border-brand-line bg-brand-surface p-5">
                <h2 className="text-base font-bold tracking-tight text-brand-ink">
                  1. Pilih template
                </h2>

                {/* Layout Thumbnails */}
                <div className="mt-4">
                  <p className="text-xs font-medium text-brand-quiet">
                    Ukuran & tata letak
                  </p>
                  <div className="mt-3 grid grid-flow-dense grid-cols-2 gap-3">
                    {LAYOUTS.map((layout) => {
                      const selected = layout.id === layoutId;
                      return (
                        <button
                          key={layout.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setLayoutId(layout.id)}
                          className="studio-option flex flex-col items-stretch gap-3 overflow-hidden p-2 text-left"
                        >
                          <div className="studio-option-sample relative flex h-20 w-full items-center justify-center overflow-hidden rounded-md p-2 sm:h-24">
                            {selected && <span className="studio-format-check" aria-hidden="true"><Check size={12} strokeWidth={2} /></span>}
                            <LayoutThumbnail
                              layout={layout}
                              scheme={activeScheme}
                              logoLang={abadLogoLang}
                            />
                          </div>
                          <div className="w-full min-w-0">
                            <div className="text-xs font-medium leading-snug wrap-break-word text-brand-ink">
                              {layout.id} · {layout.name}
                            </div>
                            <div className="mt-0.5 text-[11px] font-normal leading-tight text-brand-quiet tabular-nums">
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
                  <p className="text-xs font-medium text-brand-quiet">
                    Perlakuan foto
                  </p>
                  <div className="mt-2 space-y-2">
                    {TREATMENTS.map((item) => {
                      const selected = item.id === treatment;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          data-treatment={item.id}
                          onClick={() => handleTreatmentChange(item.id)}
                          className="studio-option studio-photo-treatment flex w-full flex-wrap items-start justify-between gap-3 px-3.5 py-2.5 text-left"
                        >
                          <div className="min-w-0 flex-[1_1_7rem]">
                            <div className="text-xs font-medium text-brand-ink">
                              {item.label}
                            </div>
                            <div className="mt-0.5 text-[11px] font-normal text-brand-quiet">
                              {item.description}
                            </div>
                          </div>
                          <span className="studio-treatment-art" aria-hidden="true">
                            {selected && <Check className="studio-treatment-check" size={14} strokeWidth={2} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Colour Scheme */}
                <div className="mt-5">
                  <p className="text-xs font-medium text-brand-quiet">
                    Skema warna resmi
                  </p>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {COLOUR_SCHEMES.map((scheme) => {
                      const selected = scheme.id === schemeId;
                      return (
                        <button
                          key={scheme.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSchemeId(scheme.id)}
                          title={scheme.name}
                          className="studio-option flex flex-col items-center gap-1.5 p-2"
                        >
                          <div className="grid grid-cols-2 gap-0.5 overflow-hidden rounded">
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.photoPanel]}`} />
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.circle]}`} />
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.quotePanel]}`} />
                            <span className={`h-3.5 w-3.5 ${SWATCH_BG_CLASS[scheme.quoteMarks]}`} />
                          </div>
                          <span className="text-[11px] font-medium text-brand-ink">
                            {scheme.id}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            ) : (
              <section className="studio-editor-panel rounded-xl border border-brand-line bg-brand-surface p-5">
                <h2 className="text-base font-bold tracking-tight text-brand-ink">
                  1. Pilih template
                </h2>

                {/* Template (H1, H2, H3) */}
                <div className="mt-4">
                  <p className="text-xs font-medium text-brand-quiet">
                    Template
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2.5">
                    {ABAD_TEMPLATES.map((tpl) => {
                      const selected = tpl.id === abadTemplateId;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleAbadTemplateChange(tpl.id)}
                          className="studio-option flex flex-col items-stretch gap-2 overflow-hidden p-2.5 text-left"
                        >
                          <div className="studio-option-sample relative flex h-16 w-full items-center justify-center p-1.5">
                            {selected && <span className="studio-format-check" aria-hidden="true"><Check size={12} strokeWidth={2} /></span>}
                            <AbadThumbnail
                              templateId={tpl.id}
                              sizeSpec={activeAbadSize}
                              background={abadBackground}
                              handColor={abadHandColor}
                              resonanceEnabled={abadResonance}
                              handPreset={
                                tpl.id === 'H2'
                                  ? 'full'
                                  : tpl.id === 'H3' && !selected && abadHandPreset === 'full'
                                    ? 'halfRight'
                                    : abadHandPreset
                              }
                              handScale={abadHandScale}
                              handPlacement={abadHandPlacement}
                              flipHorizontal={abadFlipHorizontal}
                              coBrandingSystem={coBrandingSystem}
                              coBrandingLockup={coBrandingLockup}
                              logoLang={abadLogoLang}
                              institutionLogo={institutionLogo}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium leading-snug text-brand-ink">
                              {tpl.id}
                            </div>
                            <div className="mt-0.5 text-[11px] font-normal leading-tight text-brand-quiet">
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
                  <p className="text-xs font-medium text-brand-quiet">Format dan ukuran</p>

                  {/* Category Tabs: Media Sosial / OOH & Cetak / Acara & Merch */}
                  <div
                    role="tablist"
                    aria-label="Kategori format 5 Abad Jakarta"
                    className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-brand-line bg-brand-surface p-1"
                  >
                    {ABAD_DELIVERABLE_GROUPS.map((grp, index) => {
                      const active = grp.id === abadDeliverableGroup;
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          role="tab"
                          id={`abad-format-${grp.id}`}
                          aria-selected={active}
                          aria-controls="abad-format-panel"
                          tabIndex={active ? 0 : -1}
                          onClick={() => setAbadDeliverableGroup(grp.id)}
                          onKeyDown={event => {
                            const count = ABAD_DELIVERABLE_GROUPS.length;
                            const destinations: Record<string, number> = {
                              ArrowRight: (index + 1) % count,
                              ArrowLeft: (index + count - 1) % count,
                              Home: 0,
                              End: count - 1,
                            };
                            const next = destinations[event.key];
                            if (next === undefined) return;
                            event.preventDefault();
                            setAbadDeliverableGroup(ABAD_DELIVERABLE_GROUPS[next].id);
                            event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
                          }}
                          className={`min-h-11 min-w-0 rounded-md px-1 py-1.5 text-center transition-colors ${
                            active
                              ? 'bg-brand-inverse text-brand-inverse'
                              : 'text-brand-ink hover:underline'
                          }`}
                        >
                          <div className="break-words text-[11px] font-medium leading-tight">
                            {grp.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Format Cards in Active Deliverable Category */}
                  <div id="abad-format-panel" role="tabpanel" aria-labelledby={`abad-format-${abadDeliverableGroup}`}
                    className="mt-3 grid grid-cols-2 gap-3">
                    {ABAD_SIZE_LIST.filter(
                      (sz) => sz.deliverableGroup === abadDeliverableGroup,
                    ).map((sz) => {
                      const selected = sz.id === abadSizeId;
                      const mockup = MERCHANDISE_MOCKUPS[sz.id];
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setAbadSizeId(sz.id);
                            setAbadHandScale(undefined);
                          }}
                          className="studio-option flex flex-col items-stretch gap-2 overflow-hidden p-2.5 text-left"
                        >
                          {mockup ? (
                            <div className="overflow-hidden rounded-md border border-brand-line bg-brand-surface">
                              <img src={mockup} alt="" className="aspect-[4/3] w-full object-cover" />
                              <span className="block px-1.5 py-1 text-[10px] leading-tight text-brand-quiet">
                                Contoh penerapan
                              </span>
                            </div>
                          ) : (
                            <div className="studio-option-sample flex h-14 w-full items-center justify-center p-1.5">
                              <DeliverableFormatThumbnail
                                sizeSpec={sz}
                                background={abadBackground}
                                handColor={abadHandColor}
                                coBrandingSystem={coBrandingSystem}
                                coBrandingLockup={coBrandingLockup}
                                logoLang={abadLogoLang}
                                institutionLogo={institutionLogo}
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-1">
                              <span className="min-w-0 wrap-break-word text-xs font-medium leading-snug text-brand-ink">
                                {sz.name}
                              </span>
                              {selected && (
                                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#139BFA]" />
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-normal leading-tight text-brand-quiet tabular-nums">
                              {sz.description}
                            </div>
                            <div className="mt-0.5 text-[10px] font-normal leading-tight text-brand-quiet tabular-nums">
                              {sz.physicalSpec ?? sz.logoSpec.specLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active format grid & logo specification summary */}
                  <div className="studio-detail-card mt-2 rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-[11px] font-normal text-brand-quiet tabular-nums">
                    <div>
                      Grid <strong>{activeAbadSize.gridColumns} kol × 12 bar</strong> · Margin{' '}
                      <strong>{activeAbadSize.margin} px</strong> · Logo{' '}
                      <strong>{activeAbadSize.logoSpec.specLabel}</strong>
                    </div>
                    {activeAbadSize.physicalSpec && (
                      <div className="mt-0.5 text-brand-quiet">
                        Spesifikasi fisik: {activeAbadSize.physicalSpec}
                      </div>
                    )}
                  </div>
                </div>

                {/* Institutional Co-Branding Toggle: Sistem 01 vs. Sistem 02 */}
                <div className="studio-branding mt-5 rounded-xl p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-brand-ink">
                      Sistem ko-branding instansi
                    </p>
                    <span className="text-[11px] font-normal text-brand-quiet">
                      Bab 4 · Sistem 01 dan 02
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {CO_BRANDING_SYSTEMS.map((sys) => {
                      const selected = sys.id === coBrandingSystem;
                      const isCampaignLogo = sys.id === 'sistem-01';
                      return (
                        <button
                          key={sys.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setCoBrandingSystem(sys.id)}
                          title={sys.description}
                          className="studio-option flex items-stretch overflow-hidden text-left"
                        >
                          <span className="studio-cobrand-logo">
                            <img
                              src={isCampaignLogo ? '/assets/cobrand-5abad.svg' : '/assets/cobrand-jakarta-crest.svg'}
                              alt=""
                            />
                          </span>
                          <span className="min-w-0 self-center px-1.5 py-2 sm:px-2.5">
                            <span className="block text-xs font-medium text-brand-ink">{sys.shortLabel}</span>
                            <span className="mt-0.5 block text-[10px] font-normal leading-tight text-brand-quiet">
                              {isCampaignLogo ? 'Logo 5 Abad' : 'Jaya Raya dan instansi'}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {coBrandingSystem === 'sistem-02' && (
                    <div className="mt-3 space-y-3 border-t border-brand-line pt-3">
                      <div>
                        <p className="text-[11px] font-medium text-brand-ink">
                          Tata letak penempatan logo (Sistem 02)
                        </p>
                        <div className="mt-1.5 space-y-1.5">
                          {CO_BRANDING_LOCKUPS.map((lkp) => {
                            const selected = lkp.id === coBrandingLockup;
                            return (
                              <button
                                key={lkp.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => setCoBrandingLockup(lkp.id)}
                                className="studio-option flex w-full items-start justify-between gap-2 px-3 py-2 text-left"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-brand-ink">
                                    {lkp.label}
                                  </div>
                                  <div className="mt-0.5 text-[11px] font-normal leading-snug text-brand-quiet">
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

                      <div className="studio-detail-card flex items-center justify-between gap-2.5 rounded-lg border border-brand-line bg-brand-surface p-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-brand-ink">
                            Logo mitra / BUMD / sponsor (opsional)
                          </div>
                          <div className="mt-0.5 text-[11px] font-normal leading-tight text-brand-quiet">
                            Mis. MRT Jakarta, Transjakarta, atau komunitas.
                          </div>
                        </div>

                        {institutionPreviewUrl ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <img
                              src={institutionPreviewUrl}
                              alt="Logo mitra instansi"
                              className="h-8 w-auto max-w-20 rounded border border-brand-line bg-brand-surface p-0.5 object-contain"
                            />
                            <button
                              type="button"
                              onClick={handleRemoveInstitutionLogo}
                              className="rounded-lg border border-brand-line p-1.5 text-brand-quiet hover:underline"
                              aria-label="Hapus logo mitra instansi"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand-line bg-brand-surface px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:underline whitespace-nowrap shrink-0">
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

                      <p className="text-[11px] leading-snug font-normal text-brand-quiet">
                        Lambang <strong>Jaya Raya</strong> selalu ditempatkan di
                        sebelah <strong>kiri</strong> logo <strong>5 Abad Jakarta</strong> dengan
                        jarak aman minimal <strong>1X</strong> (tinggi huruf &ldquo;J&rdquo;).
                      </p>
                    </div>
                  )}
                </div>

                {/* Background (strictly #FFFFFF or #0C121D) */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-brand-quiet">
                      Warna latar resmi
                    </p>
                    {abadTemplateId === 'H3' && (
                      <span className="text-[11px] font-normal text-brand-quiet">
                        Tertutup foto penuh
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
                    {ABAD_BACKGROUNDS.map((bg) => {
                      const selected = bg.id === abadBackground;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setAbadBackground(bg.id)}
                          className="studio-option flex items-center gap-2.5 px-3 py-2 text-left"
                        >
                          <span
                            className={`h-4 w-4 shrink-0 rounded border border-brand-line ${SWATCH_BG_CLASS[bg.id]}`}
                          />
                          <span className="min-w-0 wrap-anywhere text-xs font-medium text-brand-ink">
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
                    <p className="text-xs font-medium text-brand-quiet">
                      Warna grafis tangan (100% solid)
                    </p>
                    <span className="text-[11px] font-normal text-brand-quiet">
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
                          aria-pressed={selected}
                          onClick={() => setAbadHandColor(col.id)}
                          title={`${col.label} (${col.hex})`}
                          className="studio-option flex flex-col items-center gap-1.5 p-2"
                        >
                          <span className={`h-5 w-5 rounded ${SWATCH_BG_CLASS[col.id]}`} />
                          <span className="text-[11px] font-medium text-brand-ink">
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
                    <p className="text-xs font-medium text-brand-quiet">
                      Preset potongan &amp; rotasi siluet tangan
                    </p>
                    <button
                      type="button"
                      onClick={() => setAbadFlipHorizontal((prev) => !prev)}
                      aria-pressed={abadFlipHorizontal}
                      title="Balik siluet tangan secara horizontal"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        abadFlipHorizontal
                          ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                          : 'border-brand-line bg-brand-surface text-brand-ink hover:border-[#139BFA]'
                      }`}
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5" />
                      <span>Balik horizontal</span>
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
                          aria-pressed={selected}
                          disabled={blockedByH2}
                          onClick={() => handleAbadPresetChange(preset.id)}
                          title={preset.description}
                          className="studio-option flex items-center justify-between gap-2 px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-brand-ink">
                              {preset.label}
                            </div>
                            <div className="text-[11px] font-normal text-brand-quiet tabular-nums">
                              Rotasi {preset.rotationLabel}
                            </div>
                          </div>
                          {selected && <Check className="h-4 w-4 shrink-0 text-[#139BFA]" />}
                        </button>
                      );
                    })}
                  </div>

                  {abadGuardrails.croppedPresetsBlockedByPhotoMask && (
                    <p className="mt-1.5 text-[11px] font-normal text-brand-quiet">
                      Foto pada template H2 mengikuti bentuk{' '}
                      <strong>siluet utuh (0°)</strong>.
                    </p>
                  )}
                </div>

                {/* Official Grid Scale Proportions & Focal Placement */}
                <div className="mt-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-brand-quiet">
                      Proporsi skala resmi (
                      {activeAbadSize.formatCategory === 'horizontal' ? 'lebar' : 'tinggi'} kanvas)
                    </p>
                    <span className="text-[11px] font-medium text-brand-ink tabular-nums">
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
                          className={`min-w-[3.25rem] flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                            selected
                              ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                              : 'border-brand-line bg-brand-surface text-brand-ink hover:border-[#139BFA]'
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
                      <p className="text-xs font-medium text-brand-quiet">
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
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                selected
                                  ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                                  : 'border-brand-line bg-brand-surface text-brand-ink hover:border-[#139BFA]'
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
                        <p className="text-xs font-medium text-brand-quiet">
                          Grafis resonansi (5 cincin konsentris)
                        </p>
                        <span className="text-[11px] font-normal text-brand-quiet">
                          0.5–1 pt · warna aksen
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          aria-pressed={abadGuardrails.effectiveResonance}
                          onClick={() => setAbadResonance(true)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                            abadGuardrails.effectiveResonance
                              ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                              : 'border-brand-line bg-brand-surface text-brand-ink hover:border-[#139BFA]'
                          }`}
                        >
                          Aktif (5 cincin)
                        </button>
                        <button
                          type="button"
                          aria-pressed={!abadGuardrails.effectiveResonance}
                          onClick={() => setAbadResonance(false)}
                          className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                            !abadGuardrails.effectiveResonance
                              ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                              : 'border-brand-line bg-brand-surface text-brand-ink hover:border-[#139BFA]'
                          }`}
                        >
                          Nonaktif
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-[11px] font-normal text-brand-quiet">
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
                      <p className="text-xs font-medium text-brand-quiet">
                        Bahasa logo dan teks
                      </p>
                      {isLocalizing && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-ink">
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
                            disabled={!lang.available || isLocalizing}
                            aria-pressed={selected}
                            onClick={() => void handleAtomicLanguageSwitch(lang.id)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed ${
                              selected
                                ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                                : 'border-brand-line bg-brand-surface text-brand-quiet'
                            }`}
                          >
                            {lang.label} ({lang.id.toUpperCase()})
                            {!lang.available && <span className="block text-[11px] font-normal">Belum tersedia</span>}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] font-normal text-brand-quiet">
                      Pilihan bahasa berlaku untuk judul, subjudul, isi,
                      keterangan media sosial, dan logo.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Step 2: Unggah foto */}
            <section className="studio-editor-panel rounded-xl border border-brand-line bg-brand-surface p-5">
              <h2 className="text-base font-bold tracking-tight text-brand-ink">
                2. Foto utama
              </h2>

              <p className="mt-2 text-xs leading-relaxed text-brand-quiet">
                Memilih foto tidak mengirim gambar ke server. Pemotongan latar dilakukan di perangkat.
                {' '}<a href="/privasi" className="underline underline-offset-2">Kebijakan Privasi</a>
              </p>
              {family === 'saya-jakarta' ? (
                <>
                  <p className="mt-2 text-[11px] leading-relaxed text-brand-quiet">
                    {treatment === 'A'
                      ? 'Panduan foto manusia: gunakan ekspresi atau aktivitas natural dengan ruang di atas kepala agar efek pop-out di atas lingkaran tampak tiga dimensi.'
                      : treatment === 'B'
                        ? 'Panduan foto benda: tampilkan bagian paling ikonik, tajam, dan mudah dikenali dari objek tanpa latar yang ramai.'
                        : 'Panduan foto lingkaran: pastikan subjek utama berada jelas di tengah bidang foto dengan pencahayaan merata.'}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[11px] leading-relaxed text-brand-quiet">
                    {abadTemplateId === 'H1'
                      ? 'Subjek tampil di depan siluet tangan 5 jari (dengan efek pop-out pada siluet utuh 0°, atau berdiri utuh tanpa masking saat memakai preset tangan terpotong).'
                      : abadTemplateId === 'H2'
                        ? 'Foto penuh mengisi dan terpotong mengikuti siluet utuh 5 jari (0°).'
                        : 'Foto penuh mengisi latar kanvas di bawah siluet tangan solid 100%.'}
                  </p>
                </>
              )}

              <div className="studio-photo-source mt-4 rounded-xl border border-brand-line p-3">
                <PhotoSourceTabs
                  key={`${family}-${photoPickerVersion}`}
                  aspectRatio={photoAspectRatio(currentCanvasWidth, currentCanvasHeight)}
                  logoCorner={logoCorner}
                  editSource={originalImg}
                  canEditSource={rightsConfirmed || isGeneratedPhoto}
                  cloudEditsEnabled={photoPrivacy?.cloudEnabled ?? false}
                  deviceUpload={
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!isDraggingFile) setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={handlePhotoDrop}
                      className={`studio-photo-drop flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center transition-colors ${
                        isDraggingFile
                          ? 'border-[#139BFA] bg-brand-surface'
                          : 'border-brand-line bg-brand-surface hover:border-[#139BFA]'
                      }`}
                    >
                      <span className="studio-portrait-frame" aria-hidden="true">
                        {originalUrl ? <img src={originalUrl} alt="" className="h-full w-full object-cover" /> : <Upload size={20} />}
                      </span>
                      <span className="studio-primary-action rounded-lg px-3 py-2 text-sm font-semibold">
                        {originalUrl ? 'Ganti foto' : 'Pilih foto'}
                      </span>
                      <span className="text-[11px] font-normal text-brand-quiet">
                        atau seret ke sini · JPG, PNG, atau WebP · disarankan sisi terpendek ≥ 1000 px
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoUpload}
                        className="sr-only"
                      />
                    </label>
                  }
                  onPhoto={(file, signal) => processUploadedFile(file, signal)}
                >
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
                          className="studio-option group flex flex-col items-stretch overflow-hidden p-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#139BFA]"
                        >
                          <div className="relative aspect-[3/4] w-full overflow-hidden rounded bg-brand-surface">
                            {hasThumbFailed ? (
                              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-brand-surface p-2 text-center">
                                <ImagePlus className="h-5 w-5 text-brand-quiet" />
                                <span className="text-[11px] font-medium text-brand-ink">
                                  {preset.title}
                                </span>
                              </div>
                            ) : (
                              <img
                                src={preset.thumbnailSrc}
                                loading="lazy"
                                decoding="async"
                                alt={preset.alt}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedPresetThumbs((prev) => ({ ...prev, [preset.id]: true }))
                                }
                                className="h-full w-full object-cover"
                              />
                            )}

                            {isLoadingThis && (
                              <div className="absolute inset-0 flex items-center justify-center bg-brand-inverse">
                                <Loader2 className="h-5 w-5 animate-spin text-brand-inverse" />
                              </div>
                            )}
                          </div>

                          <div className="mt-1.5 flex items-start justify-between gap-1 px-0.5">
                            <div className="min-w-0">
                              <div className="break-words text-xs font-medium leading-snug text-brand-ink">
                                {preset.title}
                              </div>
                              <div className="truncate text-[11px] font-normal leading-tight text-brand-quiet">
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
                </PhotoSourceTabs>

                {/* Rights confirmation checkbox */}
                {!isGeneratedPhoto && <label className="mt-3.5 flex items-start gap-2.5 text-xs font-medium text-brand-ink">
                  <input
                    type="checkbox"
                    checked={rightsConfirmed}
                    onChange={(e) => setRightsConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-brand-line accent-[#139BFA]"
                  />
                  <span>
                    {selectedPresetId
                      ? 'Saya menggunakan foto contoh resmi kampanye ini sesuai ketentuan.'
                      : 'Saya berhak menggunakan foto ini.'}
                  </span>
                </label>}
              </div>

              {originalImg && photoPrivacy?.handPoseAvailable && !loadingPresetId && (
                <FiveFingerPose key={originalImg.src} image={originalImg}
                  allowed={rightsConfirmed || isGeneratedPhoto}
                  getPhotoVersion={() => photoLoadRef.current}
                  preparePhoto={prepareUploadForApi}
                  applyPhoto={(file, signal) => processUploadedFile(file, signal, true)} />
              )}

              {originalImg && photoPrivacy?.cloudEnabled && (
                <div className="mt-4 space-y-2 rounded-lg border border-brand-line p-3">
                  <p className="text-xs font-semibold">Pemrosesan foto di cloud · Opsional</p>
                  {!rightsConfirmed && !isGeneratedPhoto && <p className="text-xs text-brand-quiet">Konfirmasi hak penggunaan foto terlebih dahulu.</p>}
                  <div className="flex flex-wrap gap-2">
                    {((family === 'saya-jakarta' && treatment !== 'C') || (family === '5-abad' && abadTemplateId === 'H1')) && (
                      <button type="button" className="min-h-11 rounded-lg border border-brand-line px-3 text-xs disabled:opacity-50"
                        disabled={!rightsConfirmed && !isGeneratedPhoto || isProcessingCutout}
                        onClick={() => requestCloudPhotoProcessing('cutout')}>Potong latar dengan Google</button>
                    )}
                    <button type="button" className="min-h-11 rounded-lg border border-brand-line px-3 text-xs disabled:opacity-50"
                      disabled={!rightsConfirmed && !isGeneratedPhoto || isAnalyzingPhoto}
                      onClick={() => requestCloudPhotoProcessing('analysis')}>Analisis kontras dengan AI</button>
                  </div>
                </div>
              )}

              {/* Low-res warning */}
              {lowResWarning !== null && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#F8CC00] bg-brand-surface p-3 text-xs text-brand-ink">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Resolusi foto rendah (sisi terpendek {lowResWarning} px, di bawah 1000 px). Foto dapat terlihat kurang tajam pada ukuran ekspor.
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
                          <p className="mb-1 text-[11px] font-normal text-brand-quiet">
                            Asli
                          </p>
                          <div className="aspect-square overflow-hidden rounded-lg border border-brand-line bg-brand-surface">
                            <img
                              src={originalUrl}
                              alt="Foto asli"
                              className="h-full w-full object-contain"
                            />
                          </div>
                        </div>

                        <div>
                          <p className="mb-1 text-[11px] font-normal text-brand-quiet">
                            Hasil potong
                          </p>
                          <div className="bg-brand-surface relative aspect-square overflow-hidden rounded-lg border border-brand-line">
                            {isProcessingCutout ? (
                              <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center">
                                <Loader2 className="h-5 w-5 animate-spin text-[#139BFA]" />
                                <span className="text-[11px] font-medium text-brand-ink">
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
                              <div className="flex h-full items-center justify-center p-2 text-center text-[11px] text-brand-quiet">
                                Belum dipotong
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {cutoutNotice && (
                        <p role="status" className="text-xs text-brand-ink">
                          {cutoutNotice}
                          {cutoutSource === 'gemini'
                            ? ' (Gemini)'
                            : cutoutSource === 'device'
                              ? ' (Perangkat)'
                              : ''}
                        </p>
                      )}

                      {family === 'saya-jakarta' && treatment !== 'C' && !isProcessingCutout && (!cutoutImg || treatment === 'B') && (
                        <div className="flex flex-wrap gap-2" aria-label="Pilihan untuk foto ini">
                          {(['B', 'C'] as const).filter(id => id !== treatment).map(id => (
                            <button key={id} type="button" className="min-h-11 rounded-lg border border-brand-line px-3 text-xs font-medium"
                              onClick={() => handleTreatmentChange(id)}>
                              {id === 'B' ? 'Potong benda' : 'Foto dalam lingkaran'}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {photoPrivacy?.refinementAvailable && (
                          <button type="button" className="min-h-11 rounded-lg border border-brand-line px-3 text-xs font-medium disabled:opacity-50"
                            disabled={isProcessingCutout || (!rightsConfirmed && !isGeneratedPhoto)}
                            onClick={handleRefineEdges}>Perbaiki tepi</button>
                        )}
                        <button
                          type="button"
                          onClick={handleDeviceRedo}
                          disabled={isProcessingCutout}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-xs font-medium text-brand-ink transition-colors hover:underline disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Cpu className="h-3.5 w-3.5" />
                          <span>Potong di perangkat</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line px-3 py-2 text-xs font-medium text-brand-quiet transition-colors hover:underline whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus foto</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="studio-detail-card flex items-center justify-between gap-3 rounded-lg border border-brand-line bg-brand-surface p-3">
                      <span className="text-xs font-medium text-brand-ink">
                        {family === '5-abad'
                          ? abadTemplateId === 'H2'
                            ? 'Foto penuh digunakan langsung di dalam siluet tangan.'
                            : 'Foto penuh digunakan langsung sebagai latar kanvas.'
                          : 'Foto penuh digunakan langsung di dalam lingkaran.'}
                      </span>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-brand-line bg-brand-surface px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:underline whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}

                  {/* Multimodal Vision Contrast & Clutter Analyzer Card */}
                  {isAnalyzingPhoto && (
                    <div className="studio-detail-card flex items-center gap-2 rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-xs font-normal text-brand-ink">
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
                          ? 'border-[#F8CC00] bg-brand-surface text-brand-ink'
                          : 'border-[#05D1A8] bg-brand-surface text-brand-ink'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-medium">
                          <Eye className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {photoAnalysis.recommendedLogoVariant === 'white'
                              ? `Logo putih otomatis (logo-5abad-${abadLogoLang === 'en' ? 'en-' : ''}white.svg)`
                              : `Logo berwarna otomatis (logo-5abad-${abadLogoLang === 'en' ? 'en-' : ''}color.svg)`}
                          </span>
                        </div>
                        <span className="rounded border border-current px-1.5 py-0.5 text-[10px] font-medium">
                          {photoAnalysis.isTooBusy ? 'Area ramai' : 'Kontras bersih'}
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
                            className="inline-flex items-center gap-1.5 rounded-md bg-brand-inverse px-2.5 py-1.5 text-[11px] font-medium text-brand-inverse transition-colors hover:underline"
                          >
                            <span>Gunakan siluet tangan (H2)</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!isAnalyzingPhoto && photoAnalysisError && (
                    <p className="text-[11px] font-normal text-brand-quiet">
                      Catatan analisis kontras: {photoAnalysisError}
                    </p>
                  )}
                </div>
              )}

              {family === 'saya-jakarta' && (
                <InstitutionLogoPicker
                  selectedUrl={institutionPreviewUrl}
                  busy={institutionLogoBusy}
                  error={institutionLogoError}
                  onSelect={url => void applyInstitutionLogo(url)}
                  onUpload={handleInstitutionLogoUpload}
                  onRemove={handleRemoveInstitutionLogo}
                />
              )}
            </section>

            {/* Step 3: Atur posisi & filter foto */}
            <section className="studio-editor-panel rounded-xl border border-brand-line bg-brand-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold tracking-tight text-brand-ink">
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
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-brand-quiet hover:underline disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <p className="mt-1.5 text-xs font-normal text-brand-quiet">
                Atur posisi, ukuran, dan filter foto. Untuk menggeser dengan sentuhan, pilih “Geser foto di kanvas” pada pratinjau.
              </p>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-medium">
                  <label htmlFor="photo-scale" className="text-brand-ink">Skala foto</label>
                  <span className="font-medium text-brand-ink tabular-nums">
                    {photoScalePct}%
                  </span>
                </div>
                <input
                  id="photo-scale"
                  type="range"
                  min={50}
                  max={200}
                  step={1}
                  value={photoScalePct}
                  disabled={!originalImg}
                  onChange={(e) => setPhotoScalePct(Number(e.target.value))}
                  className="mt-2 h-2 w-full rounded-lg accent-[#139BFA] disabled:opacity-40"
                />
                <div className="mt-1 flex justify-between text-[11px] font-normal text-brand-quiet tabular-nums">
                  <span>50%</span>
                  <span>100%</span>
                  <span>200%</span>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {([
                  ['Posisi horizontal', photoOffsetX, setPhotoOffsetX, currentCanvasWidth],
                  ['Posisi vertikal', photoOffsetY, setPhotoOffsetY, currentCanvasHeight],
                ] as const).map(([label, value, setOffset, dimension]) => (
                  <label key={label} className="grid gap-1 text-xs font-medium">
                    <span>{label} · {value} px</span>
                    <input type="range" aria-label={label} aria-valuetext={`${value} piksel`}
                      min={-Math.max(dimension, Math.abs(value))} max={Math.max(dimension, Math.abs(value))}
                      step={1} value={value} disabled={!originalImg}
                      onChange={event => setOffset(event.currentTarget.valueAsNumber)}
                      className="min-h-11 w-full accent-[var(--action)]" />
                  </label>
                ))}
              </div>
              {/* Professional Photo Color Grading Presets */}
              <div className="mt-5 border-t border-brand-line pt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-brand-ink">
                    Filter warna foto
                  </span>
                  <span className="text-[11px] font-normal text-brand-quiet">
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
                      <label key={preset.id}
                        className="studio-option group relative flex cursor-pointer flex-col items-stretch overflow-hidden p-1.5 text-left">
                        <input type="radio" name="photo-filter" checked={selected} aria-label={preset.label}
                          className="sr-only" onChange={() => {
                            setPhotoFilter(preset.id);
                            if (preset.id !== 'normal' && photoFilterIntensity === 0) setPhotoFilterIntensity(100);
                          }} />
                        <span className="relative block aspect-[16/10] w-full overflow-hidden rounded bg-brand-surface">
                          {originalUrl ? (
                            <img
                              src={originalUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${preset.previewFilterClass}`}
                            />
                          ) : (
                            <span className="grid h-full w-full grid-cols-3">
                              <span className={preset.tonePreviewClasses[0]} />
                              <span className={preset.tonePreviewClasses[1]} />
                              <span className={preset.tonePreviewClasses[2]} />
                            </span>
                          )}
                        </span>

                        <span className="mt-1.5 flex items-start justify-between gap-1 px-0.5">
                          <span className="block min-w-0">
                            <span className="break-words text-xs font-medium leading-snug text-brand-ink">
                              {preset.label}
                            </span>
                            <span className="block truncate text-[11px] font-normal leading-tight text-brand-quiet">
                              {preset.subtitle}
                            </span>
                          </span>
                          {selected && (
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#139BFA]" />
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {photoFilter !== 'normal' && (
                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-brand-ink">
                        Intensitas filter
                      </span>
                      <span className="font-medium text-brand-ink tabular-nums">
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
                      className="mt-1.5 h-2 w-full rounded-lg accent-[#139BFA]"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* Step 4: Family-specific text inputs */}
            {family === 'saya-jakarta' ? (
              <section className="studio-editor-panel rounded-xl border border-brand-line bg-brand-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold tracking-tight text-brand-ink">
                    4. Tulis kalimat
                  </h2>
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      parsedCaption.isOverLimit
                        ? 'text-brand-ink'
                        : 'text-brand-quiet'
                    }`}
                  >
                    {parsedCaption.wordCount} / {WORD_LIMIT} kata
                  </span>
                </div>

                <div className="studio-caption-input mt-3 flex items-stretch overflow-hidden rounded-lg border border-brand-line bg-brand-surface focus-within:border-[#139BFA] focus-within:ring-2 focus-within:ring-[#139BFA]">
                  <span className="flex items-center border-r border-brand-line bg-brand-surface px-3 text-sm font-bold text-brand-ink select-none">
                    Saya
                  </span>
                  <input
                    type="text"
                    value={middleCaption}
                    onChange={(e) => setMiddleCaption(e.target.value)}
                    onBlur={() => setMiddleCaption(parsedCaption.cleanedMiddle)}
                    placeholder="Tulis isi kalimat Anda…"
                    className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm font-medium text-brand-ink placeholder:text-brand-quiet"
                  />
                  <span className="flex items-center border-l border-brand-line bg-brand-surface px-3 text-sm font-bold text-brand-ink select-none">
                    Jakarta.
                  </span>
                </div>

                <p className="mt-2 text-[11px] leading-relaxed text-brand-quiet">
                  Tuliskan refleksi personal, aksi keseharian, profesi, atau personifikasi layanan.
                  Gunakan angka 5 untuk menyebut 5 Abad Jakarta.
                </p>

                {middleGuardrailAudit.wasModified && (
                  <div className="mt-2.5 rounded-lg border border-[#139BFA] bg-brand-surface px-3 py-2 text-[11px] font-normal text-brand-ink">
                    Penyesuaian pedoman otomatis pada kanvas:{' '}
                    <strong className="font-bold">{parsedCaption.fullText}</strong>
                  </div>
                )}

                {parsedCaption.isOverLimit && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#FC482E] bg-brand-surface p-2.5 text-xs font-normal text-brand-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {activeLayout.blockDownloadOverLimit
                        ? `Kalimat melebihi batas ${WORD_LIMIT} kata (termasuk "Saya" dan "Jakarta."). Unduhan diblokir pada template ${activeLayout.id}.`
                        : `Kalimat melebihi ${WORD_LIMIT} kata. Peringatan pada format Story (${activeLayout.id}), unduhan tetap diperbolehkan.`}
                    </span>
                  </div>
                )}

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleSuggest}
                    disabled={isSuggesting || parsedCaption.isEmpty}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand-inverse px-3.5 py-2 text-xs font-medium text-brand-inverse transition-colors hover:underline disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isSuggesting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Sarankan</span>
                  </button>

                  <span className="text-[11px] font-normal text-brand-quiet">
                    3 saran dalam bahasa Indonesia, maksimal 10 kata
                  </span>
                </div>

                {suggestError && (
                  <p className="mt-2 text-xs font-normal text-brand-ink">{suggestError}</p>
                )}

                {suggestions.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {suggestions.map((item, idx) => (
                      <button
                        key={`${item}-${idx}`}
                        type="button"
                        onClick={() => setMiddleCaption(extractMiddleFromFullCaption(item))}
                        className="block w-full rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-left text-xs font-medium text-brand-ink transition-colors hover:border-[#139BFA] hover:underline"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="studio-editor-panel rounded-xl border border-brand-line bg-brand-surface p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold tracking-tight text-brand-ink">
                    4. Tulis narasi 5 Abad
                  </h2>
                  <span className="rounded border border-brand-line bg-brand-surface px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                    {abadLogoLang === 'en' ? 'English' : 'Indonesia'}
                  </span>
                </div>

                {/* Story across 5 eras */}
                <div className="studio-detail-card mt-3.5 rounded-xl border border-[#139BFA] bg-brand-surface p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-brand-ink">
                      <Sparkles className="h-3.5 w-3.5 text-[#139BFA]" />
                      <span>
                        {abadLogoLang === 'en'
                          ? 'Story across 5 eras'
                          : 'Narasi 5 Abad'}
                      </span>
                    </div>
                    <span className="text-[11px] font-normal text-brand-quiet">
                      Sentence case · 5 {abadLogoLang === 'en' ? 'Centuries' : 'Abad'}
                    </span>
                  </div>

                  {/* Topic Input */}
                  <div className="mt-2.5">
                    <label
                      htmlFor="abad-narrative-topic"
                      className="text-[11px] font-medium text-brand-ink"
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
                          ? 'For example, culinary heritage in Glodok, MRT night transit, coastal resilience...'
                          : 'Mis. kuliner legendaris Glodok, mobilitas MRT, festival ruang publik...'
                      }
                      className="mt-1 block w-full rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-xs font-normal text-brand-ink placeholder:text-brand-quiet"
                    />
                  </div>

                  {/* 3 Visual characters: Festive, Adaptif, Kontemporer */}
                  <div className="mt-3">
                    <span className="text-[11px] font-medium text-brand-ink">
                      {abadLogoLang === 'en'
                        ? 'Visual character'
                        : 'Karakter visual'}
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
                                ? 'border-[#139BFA] bg-brand-surface text-brand-ink'
                                : 'border-brand-line bg-brand-surface text-brand-ink hover:underline'
                            }`}
                          >
                            <div className="truncate text-xs font-medium">
                              {abadLogoLang === 'en' ? charItem.labelEn : charItem.labelId}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[10px] font-normal leading-tight text-brand-quiet">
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
                      className="text-[11px] font-medium text-brand-ink"
                    >
                      {abadLogoLang === 'en'
                        ? 'Historical era (optional)'
                        : 'Periode sejarah 5 Abad (opsional)'}
                    </label>
                    <select
                      id="abad-century-era"
                      value={centuryEra}
                      onChange={(e) => setCenturyEra(e.target.value as AbadCenturyEraId)}
                      className="mt-1 block w-full rounded-lg border border-brand-line bg-brand-surface px-2.5 py-2 text-xs font-medium text-brand-ink"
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
                      className="inline-flex items-center gap-2 rounded-lg bg-brand-inverse px-3.5 py-2 text-xs font-medium text-brand-inverse transition-colors hover:underline disabled:cursor-wait disabled:opacity-55"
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
                            ? 'Generate headline and caption'
                            : 'Buat judul, subjudul, dan keterangan'}
                      </span>
                    </button>
                  </div>

                  {generateCopyError && (
                    <p className="mt-2 text-xs font-normal text-brand-ink">{generateCopyError}</p>
                  )}
                </div>

                {isDrinkware ? (
                  <p className="mt-4 text-xs text-brand-quiet">
                    Desain cetak menempatkan grafis dan logo pada dua sisi produk.
                  </p>
                ) : <>
                {/* Judul (Bold 700, leading 1.0) */}
                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-judul"
                      className="text-xs font-medium text-brand-ink"
                    >
                      Judul (tebal 700)
                    </label>
                    <span className="text-[11px] font-normal text-brand-quiet">
                      {activeAbadTemplate.headlineRequired ? 'Wajib pada H3' : '3–6 kata · sentence case'}
                    </span>
                  </div>
                  <textarea
                    id="abad-judul"
                    rows={2}
                    value={abadHeadline}
                    onChange={(e) => setAbadHeadline(e.target.value)}
                    onBlur={() => setAbadHeadline(abadHeadlineAudit.sanitized)}
                    placeholder="Tulis judul dalam sentence case (maksimal 3 baris)..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-sm font-bold text-brand-ink placeholder:text-brand-quiet"
                  />
                </div>

                {/* Subjudul (medium 500) */}
                <div className="mt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-subjudul"
                      className="text-xs font-medium text-brand-ink"
                    >
                      Subjudul (medium 500)
                    </label>
                    <span className="text-[11px] font-normal text-brand-quiet">
                      Opsional · 8–14 kata
                    </span>
                  </div>
                  <textarea
                    id="abad-subjudul"
                    rows={2}
                    value={abadSubheadline}
                    onChange={(e) => setAbadSubheadline(e.target.value)}
                    onBlur={() => setAbadSubheadline(abadSubheadlineAudit.sanitized)}
                    placeholder="Tulis sub-judul..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-sm font-medium text-brand-ink placeholder:text-brand-quiet"
                  />
                </div>

                {/* Teks isi / Body copy (Regular 400) */}
                <div className="mt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="abad-bodycopy"
                      className="text-xs font-medium text-brand-ink"
                    >
                      Teks isi (reguler 400)
                    </label>
                    <span className="text-[11px] font-normal text-brand-quiet">
                      Opsional
                    </span>
                  </div>
                  <textarea
                    id="abad-bodycopy"
                    rows={2}
                    value={abadBodyCopy}
                    onChange={(e) => setAbadBodyCopy(e.target.value)}
                    onBlur={() => setAbadBodyCopy(abadBodyAudit.sanitized)}
                    placeholder="Tulis teks isi pendamping..."
                    className="mt-1.5 block w-full resize-y rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-sm font-normal text-brand-ink placeholder:text-brand-quiet"
                  />
                </div>

                </>}

                {/* Social Media Post Caption + Official Hashtags */}
                <div className="mt-4 border-t border-brand-line pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="abad-social-caption"
                      className="text-xs font-medium text-brand-ink"
                    >
                      Keterangan media sosial
                    </label>
                    <CopyCaptionButton caption={abadSocialCaption} />
                  </div>

                  <textarea
                    id="abad-social-caption"
                    rows={4}
                    value={abadSocialCaption}
                    onChange={(e) => setAbadSocialCaption(e.target.value)}
                    onBlur={() => setAbadSocialCaption(brandSentenceCase(abadSocialCaption))}
                    placeholder="Tulis keterangan dan tagar resmi…"
                    className="mt-1.5 block w-full resize-y rounded-lg border border-brand-line bg-brand-surface px-3 py-2 text-xs leading-relaxed font-normal text-brand-ink placeholder:text-brand-quiet"
                  />

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-brand-ink">
                    {OFFICIAL_CAMPAIGN_HASHTAGS.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </div>

                <p className="mt-2.5 text-[11px] leading-relaxed text-brand-quiet">
                  Gunakan huruf kapital di awal kalimat dan pada nama diri. Tulis nama kampanye
                  sebagai <strong>5 Abad Jakarta</strong>.
                </p>

                {!isDrinkware && correctedCanvasCopy && (
                  <div className="mt-2.5 rounded-lg border border-[#139BFA] bg-brand-surface px-3 py-2 text-[11px] font-normal text-brand-ink">
                    Pedoman tipografi diterapkan otomatis pada kanvas (<em>sentence case</em> &amp;
                    angka <strong>5</strong>):{' '}
                    <strong className="font-bold">
                      {correctedCanvasCopy}
                    </strong>
                  </div>
                )}

                {isAbadMissingRequiredHeadline && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#FC482E] bg-brand-surface p-2.5 text-xs font-normal text-brand-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Judul wajib diisi pada template H3 (foto latar penuh).</span>
                  </div>
                )}

                {!abadFitResult.headlineFits && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#F8CC00] bg-brand-surface p-2.5 text-xs font-normal text-brand-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Judul masih melebihi 3 baris atau lebar kotak pada ukuran terkecil (
                      {activeAbadSize.headline.minSize} px). Persingkat judul agar muat dengan rapi.
                    </span>
                  </div>
                )}

                {!abadFitResult.subheadlineFits && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#F8CC00] bg-brand-surface p-2.5 text-xs font-normal text-brand-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Sub-judul melewati batas margin bawah {layoutGrid.margin} px. Persingkat
                      sub-judul agar tetap di dalam area aman.
                    </span>
                  </div>
                )}

                {!abadFitResult.bodyFits && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#F8CC00] bg-brand-surface p-2.5 text-xs font-normal text-brand-ink">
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

        </div>}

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
        </div>
      </main>
      <BackToTop dark={isDark} suspended={quickStoryOpen} />
    </div>
  );
}
