import {
  ABAD_SIZE_LIST,
  AbadBgKey,
  AbadHandColorKey,
  AbadSizeSpec,
  AbadTemplateId,
  COLOUR_SCHEMES,
  CoBrandingLockupId,
  CoBrandingSystemId,
  ColourScheme,
  LAYOUTS,
  LayoutId,
  LayoutTemplate,
  PRESET_PHOTOS,
  PresetPhoto,
  SchemeId,
  TreatmentId,
  WORD_LIMIT,
} from '../templates';
import { ParsedCaption, parseCaption, sanitizeBrandSentenceCase } from './caption';

export interface BatchAbadColorScheme {
  code: string;
  background: AbadBgKey;
  handColor: AbadHandColorKey;
}

export interface BatchCsvRow {
  rowIndex: number; // 1-based data row index
  csvLineNumber: number; // 1-based line number in CSV
  rowKind: 'saya-jakarta' | '5-abad';
  photoFile: string;
  captionRaw: string;
  parsedCaption: ParsedCaption;
  abadHeadline: string;
  abadSubheadline: string;
  layoutRaw: string;
  layout: LayoutTemplate | null;
  abadSize: AbadSizeSpec | null;
  schemeRaw: string;
  scheme: ColourScheme | null;
  abadScheme: BatchAbadColorScheme | null;
  treatmentOverride: TreatmentId | null;
  abadTemplateOverride: AbadTemplateId | null;
  coBrandingSystemOverride: CoBrandingSystemId | null;
  coBrandingLockupOverride: CoBrandingLockupId | null;
}

export interface BatchCsvParseResult {
  rows: BatchCsvRow[];
  error: string | null;
}

export type ResolvedPhotoSource =
  | { kind: 'upload'; file: File; cacheKey: string; label: string }
  | { kind: 'preset'; preset: PresetPhoto; cacheKey: string; label: string }
  | null;

export interface EvaluatedBatchRow {
  row: BatchCsvRow;
  photoSource: ResolvedPhotoSource;
  effectiveTreatment: TreatmentId;
  effectiveAbadTemplate: AbadTemplateId;
  errors: string[];
  warnings: string[];
  isReady: boolean;
}

const REQUIRED_COLUMNS = ['photo_file', 'caption', 'layout', 'scheme'] as const;

const SCHEME_TO_ABAD_MAP: Record<SchemeId, BatchAbadColorScheme> = {
  C1: { code: 'C1', background: 'white', handColor: 'green' },
  C2: { code: 'C2', background: 'white', handColor: 'red' },
  C3: { code: 'C3', background: 'ink', handColor: 'yellow' },
  C4: { code: 'C4', background: 'ink', handColor: 'blue' },
  C5: { code: 'C5', background: 'white', handColor: 'purple' },
};

const ACCENT_TOKEN_MAP: Record<string, AbadHandColorKey> = {
  RED: 'red',
  MERAH: 'red',
  YELLOW: 'yellow',
  KUNING: 'yellow',
  GREEN: 'green',
  HIJAU: 'green',
  BLUE: 'blue',
  BIRU: 'blue',
  PURPLE: 'purple',
  UNGU: 'purple',
};

function detectDelimiter(text: string): string {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch === '\n' || ch === '\r') break;
      if (ch === ',') commas++;
      else if (ch === ';') semicolons++;
      else if (ch === '\t') tabs++;
    }
  }

  if (semicolons > commas && semicolons >= tabs) return ';';
  if (tabs > commas && tabs > semicolons) return '\t';
  return ',';
}

function tokenizeCsvRows(rawText: string, delimiter: string): { cells: string[]; lineNumber: number }[] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: { cells: string[]; lineNumber: number }[] = [];
  let currentCells: string[] = [];
  let currentCell = '';
  let inQuotes = false;
  let currentLine = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') {
          currentLine++;
        } else if (ch === '\r') {
          currentLine++;
          if (text[i + 1] === '\n') {
            currentCell += '\r\n';
            i++;
            continue;
          }
        }
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"' && currentCell.trim().length === 0) {
      inQuotes = true;
      currentCell = '';
      continue;
    }

    if (ch === delimiter) {
      currentCells.push(currentCell);
      currentCell = '';
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      currentCells.push(currentCell);
      rows.push({ cells: currentCells, lineNumber: rowStartLine });
      currentCells = [];
      currentCell = '';
      currentLine++;
      rowStartLine = currentLine;
      continue;
    }

    currentCell += ch;
  }

  if (currentCell.length > 0 || currentCells.length > 0) {
    currentCells.push(currentCell);
    rows.push({ cells: currentCells, lineNumber: rowStartLine });
  }

  return rows.filter((r) => r.cells.some((c) => c.trim().length > 0));
}

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^["']+|["']+$/g, '')
    .replace(/[\s-]+/g, '_');
}

function resolveLayout(raw: string): LayoutTemplate | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  const direct = LAYOUTS.find((l) => l.id === (cleaned as LayoutId));
  if (direct) return direct;
  if (cleaned === 'FEED' || cleaned === 'PORTRAIT') {
    return LAYOUTS.find((l) => l.id === 'P1') ?? null;
  }
  if (cleaned === 'STORY') {
    return LAYOUTS.find((l) => l.id === 'S1') ?? null;
  }
  return null;
}

export function resolveAbadDeliverableSize(raw: string): AbadSizeSpec | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const upper = cleaned.toUpperCase().replace(/[\s-]+/g, '_');
  const rawUpper = cleaned.toUpperCase();

  for (const spec of ABAD_SIZE_LIST) {
    if (
      spec.id.toUpperCase() === rawUpper ||
      spec.id.toUpperCase().replace(/-/g, '_') === upper ||
      spec.csvCode.toUpperCase() === upper ||
      spec.csvAliases.some(
        (alias) => alias.toUpperCase() === rawUpper || alias.toUpperCase() === upper,
      )
    ) {
      return spec;
    }
  }
  return null;
}

function resolveScheme(raw: string): ColourScheme | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  return COLOUR_SCHEMES.find((s) => s.id === (cleaned as SchemeId)) ?? null;
}

export function resolveAbadColorScheme(raw: string): BatchAbadColorScheme | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;

  if (cleaned in SCHEME_TO_ABAD_MAP) {
    return SCHEME_TO_ABAD_MAP[cleaned as SchemeId];
  }

  // Direct patterns: WHITE-GREEN, INK-RED, DARK_YELLOW, PUTIH-BIRU, or single accent GREEN/RED/BLUE/YELLOW/PURPLE
  const parts = cleaned.split(/[\s_-]+/).filter(Boolean);
  if (parts.length === 1 && parts[0] in ACCENT_TOKEN_MAP) {
    const handColor = ACCENT_TOKEN_MAP[parts[0]];
    return {
      code: `WHITE-${handColor.toUpperCase()}`,
      background: 'white',
      handColor,
    };
  }

  if (parts.length >= 2) {
    const bgToken = parts[0];
    const accToken = parts[1];
    let background: AbadBgKey | null = null;
    if (bgToken === 'WHITE' || bgToken === 'PUTIH' || bgToken === 'LIGHT') {
      background = 'white';
    } else if (bgToken === 'INK' || bgToken === 'DARK' || bgToken === 'GELAP' || bgToken === 'BLACK') {
      background = 'ink';
    }
    const handColor = ACCENT_TOKEN_MAP[accToken] ?? null;
    if (background && handColor) {
      return {
        code: `${background.toUpperCase()}-${handColor.toUpperCase()}`,
        background,
        handColor,
      };
    }
  }

  return null;
}

function resolveTreatmentOverride(raw: string | undefined): TreatmentId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === 'A' || cleaned === 'B' || cleaned === 'C') {
    return cleaned;
  }
  return null;
}

function resolveAbadTemplateOverride(raw: string | undefined): AbadTemplateId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === 'H1' || cleaned === 'H2' || cleaned === 'H3') {
    return cleaned;
  }
  return null;
}

function resolveCoBrandingSystemOverride(raw: string | undefined): CoBrandingSystemId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[\s_]+/g, '-');
  if (cleaned === '01' || cleaned === '1' || cleaned === 'S1' || cleaned === 'SISTEM-01' || cleaned === 'STANDALONE') {
    return 'sistem-01';
  }
  if (cleaned === '02' || cleaned === '2' || cleaned === 'S2' || cleaned === 'SISTEM-02' || cleaned === 'INSTANSI') {
    return 'sistem-02';
  }
  return null;
}

function resolveCoBrandingLockupOverride(raw: string | undefined): CoBrandingLockupId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === 'LEFT' || cleaned === 'KIRI') return 'left';
  if (cleaned === 'CENTER' || cleaned === 'CENTRE' || cleaned === 'TENGAH') return 'center';
  return null;
}

export function parseBatchCsv(rawText: string): BatchCsvParseResult {
  const cleanedText = rawText.replace(/^\uFEFF/, '');
  if (!cleanedText.trim()) {
    return { rows: [], error: 'Berkas CSV kosong.' };
  }

  const delimiter = detectDelimiter(cleanedText);
  const rawRows = tokenizeCsvRows(cleanedText, delimiter);
  if (rawRows.length === 0) {
    return { rows: [], error: 'Berkas CSV kosong.' };
  }

  const headerCells = rawRows[0].cells.map(normalizeHeader);
  const colIndex = new Map<string, number>();
  headerCells.forEach((h, idx) => {
    if (h && !colIndex.has(h)) {
      colIndex.set(h, idx);
    }
  });

  const missing = REQUIRED_COLUMNS.filter((col) => !colIndex.has(col));
  if (missing.length > 0) {
    return {
      rows: [],
      error: `Kolom wajib tidak ditemukan pada header CSV: ${missing.join(', ')}. Gunakan header: photo_file, caption, layout, scheme.`,
    };
  }

  if (rawRows.length < 2) {
    return {
      rows: [],
      error: 'Berkas CSV hanya berisi baris header tanpa data baris.',
    };
  }

  const photoIdx = colIndex.get('photo_file')!;
  const captionIdx = colIndex.get('caption')!;
  const layoutIdx = colIndex.get('layout')!;
  const schemeIdx = colIndex.get('scheme')!;
  const treatmentIdx = colIndex.get('treatment');
  const templateIdx = colIndex.get('template');
  const subheadlineIdx = colIndex.get('subheadline') ?? colIndex.get('sub_judul');
  const sistemIdx = colIndex.get('sistem') ?? colIndex.get('cobranding');
  const lockupIdx = colIndex.get('lockup') ?? colIndex.get('alignment');

  const parsedRows: BatchCsvRow[] = rawRows.slice(1).map((entry, idx) => {
    const photoFile = (entry.cells[photoIdx] ?? '').trim();
    const captionRaw = (entry.cells[captionIdx] ?? '').trim();
    const layoutRaw = (entry.cells[layoutIdx] ?? '').trim();
    const schemeRaw = (entry.cells[schemeIdx] ?? '').trim();
    const treatmentCell = treatmentIdx !== undefined ? entry.cells[treatmentIdx] : undefined;
    const templateCell =
      templateIdx !== undefined ? entry.cells[templateIdx] : treatmentCell;
    const subheadlineRaw =
      subheadlineIdx !== undefined ? (entry.cells[subheadlineIdx] ?? '').trim() : '';
    const sistemCell = sistemIdx !== undefined ? entry.cells[sistemIdx] : undefined;
    const lockupCell = lockupIdx !== undefined ? entry.cells[lockupIdx] : undefined;

    const sayaLayout = resolveLayout(layoutRaw);
    const abadSize = sayaLayout ? null : resolveAbadDeliverableSize(layoutRaw);
    const rowKind: 'saya-jakarta' | '5-abad' = abadSize ? '5-abad' : 'saya-jakarta';

    return {
      rowIndex: idx + 1,
      csvLineNumber: entry.lineNumber,
      rowKind,
      photoFile,
      captionRaw,
      parsedCaption: parseCaption(captionRaw),
      abadHeadline: sanitizeBrandSentenceCase(captionRaw, { preserveLineBreaks: true }),
      abadSubheadline: sanitizeBrandSentenceCase(subheadlineRaw, { preserveLineBreaks: true }),
      layoutRaw,
      layout: sayaLayout,
      abadSize,
      schemeRaw,
      scheme: resolveScheme(schemeRaw),
      abadScheme: resolveAbadColorScheme(schemeRaw),
      treatmentOverride: resolveTreatmentOverride(treatmentCell),
      abadTemplateOverride: resolveAbadTemplateOverride(templateCell),
      coBrandingSystemOverride: resolveCoBrandingSystemOverride(sistemCell),
      coBrandingLockupOverride: resolveCoBrandingLockupOverride(lockupCell),
    };
  });

  return { rows: parsedRows, error: null };
}

function getBasenameLower(pathStr: string): string {
  const parts = pathStr.trim().replace(/\\/g, '/').split('/');
  return (parts[parts.length - 1] ?? '').trim().toLowerCase();
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[a-z0-9]+$/i, '');
}

export function resolveRowPhotoSource(
  photoFile: string,
  uploadedFiles: File[],
): ResolvedPhotoSource {
  const trimmed = photoFile.trim();
  if (!trimmed) return null;

  const targetFullLower = trimmed.replace(/\\/g, '/').toLowerCase();
  const targetBaseLower = getBasenameLower(trimmed);
  const targetStemLower = stripExtension(targetBaseLower);

  // 1. Exact relative path or exact basename match in uploaded files
  for (const file of uploadedFiles) {
    const relPath = (file.webkitRelativePath || file.name).replace(/\\/g, '/').toLowerCase();
    const fileBase = getBasenameLower(file.name);
    if (relPath === targetFullLower || fileBase === targetBaseLower) {
      return {
        kind: 'upload',
        file,
        cacheKey: `upload:${file.name}:${file.size}:${file.lastModified}`,
        label: file.name,
      };
    }
  }

  // 2. Unambiguous stem match in uploaded files (e.g. "budi" -> "budi.jpg")
  const stemMatches = uploadedFiles.filter(
    (file) => stripExtension(getBasenameLower(file.name)) === targetStemLower,
  );
  if (stemMatches.length === 1) {
    const file = stemMatches[0];
    return {
      kind: 'upload',
      file,
      cacheKey: `upload:${file.name}:${file.size}:${file.lastModified}`,
      label: file.name,
    };
  }

  // 3. Match against built-in official campaign preset photos (by id or id.jpg)
  const presetMatch = PRESET_PHOTOS.find((p) => {
    const idLower = p.id.toLowerCase();
    return (
      targetBaseLower === idLower ||
      targetStemLower === idLower ||
      targetBaseLower === `preset_${idLower.replace(/-/g, '_')}` ||
      stripExtension(targetBaseLower) === `preset_${idLower.replace(/-/g, '_')}`
    );
  });
  if (presetMatch) {
    return {
      kind: 'preset',
      preset: presetMatch,
      cacheKey: `preset:${presetMatch.id}`,
      label: `${presetMatch.title} (prasetel)`,
    };
  }

  return null;
}

export function evaluateBatchRows(
  rows: BatchCsvRow[],
  uploadedFiles: File[],
  defaultTreatment: TreatmentId,
): EvaluatedBatchRow[] {
  return rows.map((row) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const photoSource = resolveRowPhotoSource(row.photoFile, uploadedFiles);
    const effectiveTreatment = row.treatmentOverride ?? defaultTreatment;
    const effectiveAbadTemplate: AbadTemplateId =
      row.abadTemplateOverride ?? (effectiveTreatment === 'C' ? 'H2' : 'H1');

    if (!row.photoFile) {
      errors.push('Kolom photo_file kosong');
    } else if (!photoSource) {
      errors.push(`Berkas "${row.photoFile}" belum diunggah`);
    }

    if (row.rowKind === '5-abad') {
      if (!row.abadSize) {
        errors.push(`Format "${row.layoutRaw}" tidak dikenal`);
      }
      if (!row.abadScheme) {
        errors.push(
          row.schemeRaw
            ? `Skema "${row.schemeRaw}" tidak dikenal (gunakan C1–C5 atau WHITE-GREEN / INK-RED)`
            : 'Kolom scheme kosong',
        );
      }
      if (effectiveAbadTemplate === 'H3' && !row.abadHeadline) {
        errors.push('Kolom caption (judul) wajib diisi pada template H3');
      }
    } else {
      if (!row.layout) {
        errors.push(
          row.layoutRaw
            ? `Tata letak "${row.layoutRaw}" tidak dikenal (gunakan L1, L2, P1, S1, atau kode 5 Abad seperti IG_FEED, BANNER_2X1, POSTER_A4, ID_CARD)`
            : 'Kolom layout kosong',
        );
      }

      if (!row.scheme) {
        errors.push(
          row.schemeRaw
            ? `Skema "${row.schemeRaw}" tidak dikenal (gunakan C1–C5)`
            : 'Kolom scheme kosong',
        );
      }

      if (row.parsedCaption.isEmpty) {
        errors.push('Kolom caption kosong');
      } else if (row.parsedCaption.isOverLimit) {
        if (row.layout && !row.layout.blockDownloadOverLimit) {
          warnings.push(`${row.parsedCaption.wordCount}/${WORD_LIMIT} kata (format cerita tetap diizinkan)`);
        } else {
          errors.push(`Melebihi batas ${WORD_LIMIT} kata (${row.parsedCaption.wordCount} kata)`);
        }
      }
    }

    return {
      row,
      photoSource,
      effectiveTreatment,
      effectiveAbadTemplate,
      errors,
      warnings,
      isReady: errors.length === 0,
    };
  });
}

export function buildBatchPngFilename(
  rowIndex: number,
  totalRows: number,
  layoutCode: string,
  schemeCode: string,
  photoFile: string,
  usedNames: Set<string>,
  familyPrefix: 'saya-jakarta' | '5abad-jakarta' = 'saya-jakarta',
): string {
  const padWidth = Math.max(2, String(totalRows).length);
  const rowPrefix = String(rowIndex).padStart(padWidth, '0');
  const rawStem = stripExtension(getBasenameLower(photoFile))
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const safeStem = rawStem || `row-${rowPrefix}`;
  const cleanLayout = layoutCode.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  const cleanScheme = schemeCode.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');

  const base = `${rowPrefix}_${familyPrefix}_${cleanLayout}_${cleanScheme}_${safeStem}`;
  let candidate = `${base}.png`;
  let dup = 2;
  while (usedNames.has(candidate)) {
    candidate = `${base}_${dup}.png`;
    dup++;
  }
  usedNames.add(candidate);
  return candidate;
}

export function buildSampleCsvContent(): string {
  return [
    'photo_file,caption,layout,scheme,subheadline,sistem,lockup',
    'ojol-warga.jpg,"Saya hafal semua jalan tikus di Jakarta.",P1,C2,,,',
    'petugas-mrt.jpg,"Saya mengantar ribuan warga pulang dengan aman di Jakarta.",L1,C1,,,',
    'ojol-warga.jpg,"5 Abad menyalakan masa depan",IG_FEED,WHITE-GREEN,"22 Juni 2027",02,left',
    'petugas-mrt.jpg,"5 Abad menyalakan masa depan",BANNER_2X1,INK-YELLOW,"Transportasi publik Jakarta",02,center',
    'ikon-betawi.jpg,"Merayakan warisan budaya Betawi",POSTER_A4,WHITE-RED,"Pameran arsip dan budaya",01,left',
    'petugas-mrt.jpg,"Panitia pelaksana",ID_CARD,WHITE-BLUE,"Dinas Kebudayaan DKI Jakarta",02,left',
  ].join('\n');
}

