import {
  COLOUR_SCHEMES,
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
import { ParsedCaption, parseCaption } from './caption';

export interface BatchCsvRow {
  rowIndex: number; // 1-based data row index
  csvLineNumber: number; // 1-based line number in CSV
  photoFile: string;
  captionRaw: string;
  parsedCaption: ParsedCaption;
  layoutRaw: string;
  layout: LayoutTemplate | null;
  schemeRaw: string;
  scheme: ColourScheme | null;
  treatmentOverride: TreatmentId | null;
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
  errors: string[];
  warnings: string[];
  isReady: boolean;
}

const REQUIRED_COLUMNS = ['photo_file', 'caption', 'layout', 'scheme'] as const;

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

function resolveScheme(raw: string): ColourScheme | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;
  return COLOUR_SCHEMES.find((s) => s.id === (cleaned as SchemeId)) ?? null;
}

function resolveTreatmentOverride(raw: string | undefined): TreatmentId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === 'A' || cleaned === 'B' || cleaned === 'C') {
    return cleaned;
  }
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

  const parsedRows: BatchCsvRow[] = rawRows.slice(1).map((entry, idx) => {
    const photoFile = (entry.cells[photoIdx] ?? '').trim();
    const captionRaw = (entry.cells[captionIdx] ?? '').trim();
    const layoutRaw = (entry.cells[layoutIdx] ?? '').trim();
    const schemeRaw = (entry.cells[schemeIdx] ?? '').trim();
    const treatmentCell = treatmentIdx !== undefined ? entry.cells[treatmentIdx] : undefined;

    return {
      rowIndex: idx + 1,
      csvLineNumber: entry.lineNumber,
      photoFile,
      captionRaw,
      parsedCaption: parseCaption(captionRaw),
      layoutRaw,
      layout: resolveLayout(layoutRaw),
      schemeRaw,
      scheme: resolveScheme(schemeRaw),
      treatmentOverride: resolveTreatmentOverride(treatmentCell),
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
      label: `${presetMatch.title} (Prasetel)`,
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

    if (!row.photoFile) {
      errors.push('Kolom photo_file kosong');
    } else if (!photoSource) {
      errors.push(`Berkas "${row.photoFile}" belum diunggah`);
    }

    if (!row.layout) {
      errors.push(
        row.layoutRaw
          ? `Layout "${row.layoutRaw}" tidak dikenal (gunakan L1, L2, P1, atau S1)`
          : 'Kolom layout kosong',
      );
    }

    if (!row.scheme) {
      errors.push(
        row.schemeRaw
          ? `Scheme "${row.schemeRaw}" tidak dikenal (gunakan C1–C5)`
          : 'Kolom scheme kosong',
      );
    }

    if (row.parsedCaption.isEmpty) {
      errors.push('Kolom caption kosong');
    } else if (row.parsedCaption.isOverLimit) {
      if (row.layout && !row.layout.blockDownloadOverLimit) {
        warnings.push(`${row.parsedCaption.wordCount}/${WORD_LIMIT} kata (Story tetap diizinkan)`);
      } else {
        errors.push(`Melebihi batas ${WORD_LIMIT} kata (${row.parsedCaption.wordCount} kata)`);
      }
    }

    return {
      row,
      photoSource,
      effectiveTreatment,
      errors,
      warnings,
      isReady: errors.length === 0,
    };
  });
}

export function buildBatchPngFilename(
  rowIndex: number,
  totalRows: number,
  layoutId: LayoutId,
  schemeId: SchemeId,
  photoFile: string,
  usedNames: Set<string>,
): string {
  const padWidth = Math.max(2, String(totalRows).length);
  const rowPrefix = String(rowIndex).padStart(padWidth, '0');
  const rawStem = stripExtension(getBasenameLower(photoFile))
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const safeStem = rawStem || `row-${rowPrefix}`;

  const base = `${rowPrefix}_saya-jakarta_${layoutId.toLowerCase()}_${schemeId.toLowerCase()}_${safeStem}`;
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
    'photo_file,caption,layout,scheme',
    'ojol-warga.jpg,"Saya hafal semua jalan tikus di Jakarta.",P1,C2',
    'petugas-mrt.jpg,"Saya mengantar ribuan warga pulang dengan aman di Jakarta.",L1,C1',
    'ikon-betawi.jpg,"Saya menjaga warisan budaya Betawi di Jakarta.",L2,C3',
    'bundaran-hi-malam.jpg,"Saya enggak sabar merayakan 5 Abad di Jakarta.",S1,C4',
  ].join('\n');
}
