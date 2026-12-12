export type PaletteKey = 'red' | 'blue' | 'green' | 'ink' | 'purple' | 'yellow' | 'white';

export const PALETTE: Record<PaletteKey, string> = {
  red: '#FC482E',
  blue: '#139BFA',
  green: '#05D1A8',
  ink: '#0C121D',
  purple: '#9777C9',
  yellow: '#F8CC00',
  white: '#FFFFFF',
};

export const OFFICIAL_SOLID_BG_HEXES = ['#FFFFFF', '#0C121D'] as const;
export const OFFICIAL_ACCENT_HEXES = [
  '#FC482E',
  '#F8CC00',
  '#05D1A8',
  '#139BFA',
  '#9777C9',
] as const;

export const LAYOUT_GRID_COLUMNS = 10;
export const LAYOUT_GRID_ROWS = 12;

/**
 * Pedoman Identitas Visual Section 4.1:
 * Outer margin is dynamically calculated as Shorter Side ÷ 20 (e.g., 54px on 1080px width).
 */
export function calculateOuterMargin(width: number, height: number): number {
  return Math.round(Math.min(width, height) / 20);
}

export interface LayoutGridTrack {
  index: number;
  start: number;
  size: number;
  end: number;
}

export interface ComputedLayoutGrid {
  width: number;
  height: number;
  margin: number;
  gutter: number;
  columnCount: number;
  rowCount: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  columns: LayoutGridTrack[];
  rows: LayoutGridTrack[];
}

/**
 * Computes the official 10-column or 12-column / 12-row layout grid within dynamic Shorter Side ÷ 20
 * outer margins (or explicit physical margin override such as 4mm on Event ID Card).
 */
export function computeLayoutGrid(
  width: number,
  height: number,
  options?: {
    columns?: number;
    rows?: number;
    marginOverride?: number;
  },
): ComputedLayoutGrid {
  const columnCount = options?.columns ?? LAYOUT_GRID_COLUMNS;
  const rowCount = options?.rows ?? LAYOUT_GRID_ROWS;
  const margin = options?.marginOverride ?? calculateOuterMargin(width, height);
  const gutter = Math.max(4, Math.round(margin / 3));
  const innerX = margin;
  const innerY = margin;
  const innerW = Math.max(1, width - margin * 2);
  const innerH = Math.max(1, height - margin * 2);

  const colWidth = (innerW - gutter * (columnCount - 1)) / columnCount;
  const rowHeight = (innerH - gutter * (rowCount - 1)) / rowCount;

  const columns: LayoutGridTrack[] = Array.from({ length: columnCount }, (_, i) => {
    const start = innerX + i * (colWidth + gutter);
    return { index: i + 1, start, size: colWidth, end: start + colWidth };
  });

  const rows: LayoutGridTrack[] = Array.from({ length: rowCount }, (_, i) => {
    const start = innerY + i * (rowHeight + gutter);
    return { index: i + 1, start, size: rowHeight, end: start + rowHeight };
  });

  return {
    width,
    height,
    margin,
    gutter,
    columnCount,
    rowCount,
    innerX,
    innerY,
    innerW,
    innerH,
    columns,
    rows,
  };
}

export type TextContrastKey = 'white' | 'ink';

export function getContrastTextKey(bg: PaletteKey): TextContrastKey {
  if (bg === 'yellow' || bg === 'green') {
    return 'ink';
  }
  return 'white';
}

export function getContrastHex(bg: PaletteKey): string {
  return PALETTE[getContrastTextKey(bg)];
}

export function getResonanceStyle(quotePanelBg: PaletteKey): { color: string; opacity: number } {
  if (quotePanelBg === 'yellow' || quotePanelBg === 'green') {
    return { color: PALETTE.white, opacity: 0.32 };
  }
  return { color: PALETTE.white, opacity: 0.28 };
}

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CircleBox {
  cx: number;
  cy: number;
  r: number;
}

export interface CaptionBox extends RectBox {
  maxSize: number;
  minSize: number;
}

export interface ResonanceBox {
  cx: number;
  cy: number;
  width: number;
}

export type LayoutId = 'L1' | 'L2' | 'P1' | 'S1';

export interface LayoutTemplate {
  id: LayoutId;
  name: string;
  description: string;
  width: number;
  height: number;
  margin: number;
  isSingleBackground: boolean;
  blockDownloadOverLimit: boolean;
  photoPanel: RectBox;
  quotePanel: RectBox;
  resonance: ResonanceBox;
  circle: CircleBox;
  crest: RectBox;
  abad: RectBox;
  openQuote: RectBox;
  caption: CaptionBox;
  dash: RectBox;
  sjLogo: RectBox;
  closeQuote: RectBox;
}

const L1_MARGIN = calculateOuterMargin(1920, 1080);
const L2_MARGIN = calculateOuterMargin(1920, 1080);
const P1_MARGIN = calculateOuterMargin(1080, 1350);
const S1_MARGIN = calculateOuterMargin(1080, 1920);

export const LAYOUTS: LayoutTemplate[] = [
  {
    id: 'L1',
    name: 'Lanskap Foto Kiri',
    description: '1920 × 1080 · 16:9',
    width: 1920,
    height: 1080,
    margin: L1_MARGIN,
    isSingleBackground: false,
    blockDownloadOverLimit: true,
    photoPanel: { x: 0, y: 0, w: 956, h: 1080 },
    quotePanel: { x: 956, y: 0, w: 964, h: 1080 },
    resonance: { cx: 1455, cy: 539, width: 1156 },
    circle: { cx: 470, cy: 548, r: 366 },
    crest: { x: L1_MARGIN, y: L1_MARGIN, w: 84, h: 95 },
    abad: { x: 1920 - L1_MARGIN - 221, y: L1_MARGIN, w: 221, h: 128 },
    openQuote: { x: 1060, y: 204, w: 150, h: 113 },
    caption: { x: 1130, y: 352, w: 730, h: 300, maxSize: 96, minSize: 44 },
    dash: { x: 1130, y: 783, w: 54, h: 6 },
    sjLogo: { x: 1204, y: 764, w: 150, h: 72 },
    closeQuote: { x: 1690, y: 830, w: 150, h: 113 },
  },
  {
    id: 'L2',
    name: 'Lanskap Foto Kanan',
    description: '1920 × 1080 · 16:9',
    width: 1920,
    height: 1080,
    margin: L2_MARGIN,
    isSingleBackground: false,
    blockDownloadOverLimit: true,
    quotePanel: { x: 0, y: 0, w: 964, h: 1080 },
    photoPanel: { x: 964, y: 0, w: 956, h: 1080 },
    resonance: { cx: 495, cy: 539, width: 1156 },
    circle: { cx: 1442, cy: 548, r: 366 },
    crest: { x: L2_MARGIN, y: L2_MARGIN, w: 84, h: 95 },
    abad: { x: 1920 - L2_MARGIN - 221, y: L2_MARGIN, w: 221, h: 128 },
    openQuote: { x: 104, y: 204, w: 150, h: 113 },
    caption: { x: 174, y: 352, w: 730, h: 300, maxSize: 96, minSize: 44 },
    dash: { x: 174, y: 783, w: 54, h: 6 },
    sjLogo: { x: 248, y: 764, w: 150, h: 72 },
    closeQuote: { x: 734, y: 830, w: 150, h: 113 },
  },
  {
    id: 'P1',
    name: 'Potret Feed',
    description: '1080 × 1350 · 4:5',
    width: 1080,
    height: 1350,
    margin: P1_MARGIN,
    isSingleBackground: true,
    blockDownloadOverLimit: true,
    photoPanel: { x: 0, y: 0, w: 1080, h: 1350 },
    quotePanel: { x: 0, y: 0, w: 1080, h: 1350 },
    resonance: { cx: 552, cy: 595, width: 1445 },
    circle: { cx: 540, cy: 470, r: 330 },
    crest: { x: P1_MARGIN, y: P1_MARGIN, w: 68, h: 77 },
    abad: { x: 1080 - P1_MARGIN - 221, y: P1_MARGIN, w: 221, h: 128 },
    openQuote: { x: 96, y: 850, w: 110, h: 83 },
    caption: { x: 100, y: 950, w: 880, h: 240, maxSize: 64, minSize: 44 },
    dash: { x: 100, y: 1232, w: 46, h: 6 },
    sjLogo: { x: 162, y: 1216, w: 130, h: 62 },
    closeQuote: { x: 874, y: 1206, w: 110, h: 83 },
  },
  {
    id: 'S1',
    name: 'Story Vertikal',
    description: '1080 × 1920 · 9:16',
    width: 1080,
    height: 1920,
    margin: S1_MARGIN,
    isSingleBackground: true,
    blockDownloadOverLimit: false,
    photoPanel: { x: 0, y: 0, w: 1080, h: 1920 },
    quotePanel: { x: 0, y: 0, w: 1080, h: 1920 },
    resonance: { cx: 554, cy: 968, width: 1819 },
    circle: { cx: 540, cy: 700, r: 480 },
    crest: { x: S1_MARGIN, y: S1_MARGIN, w: 74, h: 84 },
    abad: { x: 1080 - S1_MARGIN - 221, y: S1_MARGIN, w: 221, h: 128 },
    openQuote: { x: 122, y: 1250, w: 144, h: 108 },
    caption: { x: 126, y: 1380, w: 900, h: 300, maxSize: 84, minSize: 54 },
    dash: { x: 126, y: 1745, w: 54, h: 6 },
    sjLogo: { x: 200, y: 1726, w: 150, h: 72 },
    closeQuote: { x: 812, y: 1714, w: 144, h: 108 },
  },
];

export type SchemeId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5';

export interface ColourScheme {
  id: SchemeId;
  name: string;
  photoPanel: PaletteKey;
  circle: PaletteKey;
  quotePanel: PaletteKey;
  quoteMarks: PaletteKey;
}

export const COLOUR_SCHEMES: ColourScheme[] = [
  {
    id: 'C1',
    name: 'Hijau · Kuning · Ungu',
    photoPanel: 'green',
    circle: 'yellow',
    quotePanel: 'purple',
    quoteMarks: 'blue',
  },
  {
    id: 'C2',
    name: 'Merah · Hijau · Biru',
    photoPanel: 'red',
    circle: 'green',
    quotePanel: 'blue',
    quoteMarks: 'yellow',
  },
  {
    id: 'C3',
    name: 'Biru · Ungu · Kuning',
    photoPanel: 'blue',
    circle: 'purple',
    quotePanel: 'yellow',
    quoteMarks: 'green',
  },
  {
    id: 'C4',
    name: 'Kuning · Biru · Merah',
    photoPanel: 'yellow',
    circle: 'blue',
    quotePanel: 'red',
    quoteMarks: 'blue',
  },
  {
    id: 'C5',
    name: 'Biru · Kuning · Hijau',
    photoPanel: 'blue',
    circle: 'yellow',
    quotePanel: 'yellow',
    quoteMarks: 'green',
  },
];

export function resolveSchemeColors(layout: LayoutTemplate, scheme: ColourScheme) {
  const quotePanelBg = scheme.quotePanel;
  const photoPanelBg = layout.isSingleBackground ? scheme.quotePanel : scheme.photoPanel;
  const circleColor =
    layout.isSingleBackground && scheme.circle === quotePanelBg
      ? scheme.photoPanel
      : scheme.circle;

  return {
    photoPanelBg,
    quotePanelBg,
    circleColor,
    quoteMarksColor: scheme.quoteMarks,
  };
}

export type TreatmentId = 'A' | 'B' | 'C';

export interface TreatmentOption {
  id: TreatmentId;
  label: string;
  description: string;
  requiresCutout: boolean;
}

export const TREATMENTS: TreatmentOption[] = [
  {
    id: 'A',
    label: 'Potong orang',
    description: 'Latar dihapus otomatis; kepala subjek muncul tiga dimensi (pop-out) di atas lingkaran.',
    requiresCutout: true,
  },
  {
    id: 'B',
    label: 'Potong benda',
    description: 'Latar dihapus otomatis; objek ikonik ditempatkan utuh di atas lingkaran.',
    requiresCutout: true,
  },
  {
    id: 'C',
    label: 'Foto dalam lingkaran',
    description: 'Foto penuh mengisi bidang lingkaran tanpa pemotongan latar.',
    requiresCutout: false,
  },
];

// Official Jakarta City Branding "J."-derived geometric quote marks (Proposal p. 11 & Guideline p. 9)
export const QUOTE_MARKS = {
  viewBoxW: 154,
  viewBoxH: 116,
  openPath:
    'M0 116V60A60 60 0 0 1 60 0H71.5V28H60A32 32 0 0 0 28 60H71.5V116Z M82.5 116V60A60 60 0 0 1 142.5 0H154V28H142.5A32 32 0 0 0 110.5 60H154V116Z',
  closePath:
    'M0 0H71.5V56A60 60 0 0 1 11.5 116H0V88H11.5A32 32 0 0 0 43.5 56H0Z M82.5 0H154V56A60 60 0 0 1 94 116H82.5V88H94A32 32 0 0 0 126 56H82.5Z',
};

// Official 5 Abad Jakarta "Resonansi" supergraphic: geometric 5-finger hand + 5 concentric offset outlines
export const RESONANCE_HAND = {
  viewBoxW: 1819,
  viewBoxH: 2048,
  paths: [
    'M1079 487L1081 487L1082 492L1157 848L1158 489L1333 489L1332 1298L1328 1324L1320 1353L1300 1397L1285 1420L1268 1441L1244 1465L1223 1482L1199 1498L1170 1513L1144 1524L1112 1534L1053 1544L1023 1545L986 1544L945 1538L905 1528L863 1513L828 1498L697 1433L473 1308L530 1170L785 1248L460 746L598 651L817 945L674 612L825 543L983 884L911 519Z',
    'M1070 401L1094 401L1122 410L1150 403L1350 404L1372 411L1389 422L1404 438L1414 456L1420 487L1419 1299L1415 1332L1406 1370L1393 1406L1376 1440L1336 1496L1310 1523L1282 1547L1252 1568L1218 1587L1147 1615L1073 1630L1028 1633L990 1632L939 1626L891 1615L843 1599L784 1574L652 1508L435 1387L418 1376L401 1358L393 1344L387 1324L388 1290L447 1145L459 1121L483 1098L512 1086L540 1085L583 1096L385 791L375 769L372 743L375 723L381 708L392 691L402 681L550 579L573 568L600 564L618 545L635 534L800 460L824 456L848 459L866 445L887 436Z',
    'M1074 314L1101 315L1125 319L1157 316L1334 316L1375 321L1413 335L1447 358L1473 386L1492 419L1502 450L1506 483L1505 1306L1499 1353L1489 1394L1474 1436L1453 1479L1432 1513L1400 1554L1367 1588L1335 1615L1265 1660L1220 1681L1178 1696L1136 1707L1081 1716L1035 1719L983 1718L924 1711L864 1697L813 1680L743 1650L613 1585L385 1458L352 1433L332 1410L313 1376L302 1339L300 1296L305 1266L377 1090L399 1058L435 1026L305 825L290 785L286 736L291 703L300 677L315 650L332 629L358 606L516 499L558 482L598 456L774 378L824 369L871 351Z',
    'M1066 228L1096 228L1128 232L1339 230L1374 233L1406 240L1454 259L1499 289L1538 329L1566 374L1584 422L1592 475L1592 1296L1587 1350L1575 1407L1559 1456L1538 1503L1513 1547L1483 1589L1452 1625L1409 1666L1371 1696L1324 1726L1271 1753L1223 1772L1173 1787L1118 1798L1047 1805L993 1805L921 1798L851 1783L783 1761L702 1726L572 1661L336 1529L295 1498L264 1463L239 1422L222 1376L214 1331L215 1279L222 1243L234 1208L295 1061L323 1013L240 885L220 847L203 789L200 763L200 729L206 688L219 647L240 607L265 574L305 538L468 427L517 405L564 377L746 296L800 285L856 266Z',
    'M1058 142L1100 142L1131 145L1349 144L1395 149L1437 159L1474 173L1504 188L1557 225L1602 271L1639 327L1655 362L1666 394L1675 436L1678 467L1678 1304L1672 1366L1660 1424L1644 1475L1619 1534L1589 1588L1552 1641L1518 1681L1467 1730L1414 1771L1358 1806L1306 1832L1238 1858L1180 1874L1112 1886L1054 1891L985 1891L906 1883L820 1864L743 1838L661 1802L539 1741L293 1604L244 1568L220 1545L195 1515L165 1467L143 1414L130 1355L127 1296L132 1250L144 1202L221 1015L164 926L139 877L119 809L113 743L118 688L133 630L154 583L187 533L214 502L249 472L412 360L525 300L717 215L777 201L836 182L1014 148Z',
    'M1075 55L1130 58L1357 58L1420 66L1478 82L1546 113L1578 133L1612 159L1645 190L1668 216L1712 281L1732 323L1748 369L1759 419L1764 467L1764 1302L1757 1376L1745 1436L1725 1502L1696 1571L1661 1634L1625 1686L1583 1736L1522 1795L1467 1838L1402 1879L1333 1913L1264 1939L1189 1959L1126 1970L1058 1976L979 1976L900 1968L808 1949L716 1919L624 1879L491 1812L246 1675L215 1654L180 1625L128 1568L88 1504L63 1444L47 1380L41 1309L45 1251L57 1192L72 1148L124 1022L78 948L62 915L47 874L31 802L28 769L28 722L36 659L53 599L83 534L119 480L153 442L192 407L368 286L492 220L651 148L692 132L821 97L1010 61Z',
  ],
};

export const LOGO_ASSETS = {
  crest: '/assets/crest-dki.svg',
  sayaJakartaWhite: '/assets/logo-saya-jakarta-white.svg',
  sayaJakartaInk: '/assets/logo-saya-jakarta-ink.svg',
  abadColor: '/assets/logo-5abad-color.svg',
  abadWhite: '/assets/logo-5abad-white.svg',
  abadBlack: '/assets/logo-5abad-black.svg',
  abadEnColor: '/assets/logo-5abad-en-color.svg',
  abadEnWhite: '/assets/logo-5abad-en-white.svg',
  abadEnBlack: '/assets/logo-5abad-en-black.svg',
} as const;

export function getAbadLogoSrc(bgKey: PaletteKey, lang: AbadLogoLang = 'id'): string {
  if (bgKey === 'white') {
    return lang === 'en' ? LOGO_ASSETS.abadEnColor : LOGO_ASSETS.abadColor;
  }
  const contrast = getContrastTextKey(bgKey);
  if (contrast === 'ink') {
    return lang === 'en' ? LOGO_ASSETS.abadEnBlack : LOGO_ASSETS.abadBlack;
  }
  return lang === 'en' ? LOGO_ASSETS.abadEnWhite : LOGO_ASSETS.abadWhite;
}

export function getSayaJakartaLogoSrc(bgKey: PaletteKey): string {
  const contrast = getContrastTextKey(bgKey);
  return contrast === 'ink' ? LOGO_ASSETS.sayaJakartaInk : LOGO_ASSETS.sayaJakartaWhite;
}

export const WORD_LIMIT = 10;
export const FONT_FAMILY = '"Plus Jakarta Sans", sans-serif';

// ============================================================================
// SECOND TEMPLATE FAMILY: "5 Abad Jakarta"
// ============================================================================

export type TemplateFamilyId = 'saya-jakarta' | '5-abad';

export const TEMPLATE_FAMILIES: { id: TemplateFamilyId; label: string; subtitle: string }[] = [
  {
    id: 'saya-jakarta',
    label: 'Saya … Jakarta',
    subtitle: 'Kampanye cerita warga & kutipan',
  },
  {
    id: '5-abad',
    label: '5 Abad Jakarta',
    subtitle: 'Identitas utama grafis tangan & resonansi',
  },
];

export const ABAD_FONT_FAMILY = '"Familjen Grotesk", sans-serif';
export const ABAD_HEADLINE_WEIGHT = 700 as const;
export const ABAD_SUBHEADLINE_WEIGHT = 500 as const;
export const ABAD_BODY_WEIGHT = 400 as const;
export const ABAD_HEADLINE_LINE_HEIGHT = 1.0 as const;
export const ABAD_SUBHEADLINE_LINE_HEIGHT = 1.25 as const;
export const ABAD_BODY_LINE_HEIGHT = 1.4 as const;
export const ABAD_HEADLINE_MAX_LINES = 3;
export const ABAD_MARGIN = calculateOuterMargin(1080, 1350);

export type AbadBgKey = 'white' | 'ink';
export type AbadHandColorKey = 'red' | 'yellow' | 'green' | 'blue' | 'purple';
export type AbadLogoLang = 'id' | 'en';
export type AbadLogoVariant = 'color' | 'white' | 'black';

/**
 * Chapter 4 & 5 Institutional Co-Branding System:
 * - Sistem 01 (Standalone): Only the 5 Abad Jakarta logo.
 * - Sistem 02 (Dengan Logo Instansi): "Jaya Raya" (crest-dki.svg) strictly to the LEFT of
 *   5 Abad Jakarta (separated by >= 1X), plus optional partner/BUMD/sponsor logo in Left or Center lockup.
 */
export type CoBrandingSystemId = 'sistem-01' | 'sistem-02';
export type CoBrandingLockupId = 'left' | 'center';

export const CO_BRANDING_SYSTEMS: {
  id: CoBrandingSystemId;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'sistem-01',
    label: 'Sistem 01 · Standalone',
    shortLabel: 'Sistem 01',
    description: 'Hanya menampilkan logo utama 5 Abad Jakarta.',
  },
  {
    id: 'sistem-02',
    label: 'Sistem 02 · Dengan Logo Instansi',
    shortLabel: 'Sistem 02',
    description: 'Lambang Jaya Raya di kiri logo 5 Abad Jakarta (jarak ≥ 1X) + opsi logo mitra/BUMD.',
  },
];

export const CO_BRANDING_LOCKUPS: {
  id: CoBrandingLockupId;
  label: string;
  description: string;
}[] = [
  {
    id: 'left',
    label: 'Penempatan Logo di Kiri',
    description: '[Jaya Raya] + [5 Abad Jakarta] di margin kiri; logo mitra di margin kanan.',
  },
  {
    id: 'center',
    label: 'Penempatan Logo di Tengah',
    description: '[Jaya Raya] + [5 Abad Jakarta] + [Logo Mitra] sejajar rata tengah.',
  },
];

export type AbadDeliverableGroup = 'social' | 'ooh-print' | 'merchandise';

export const ABAD_DELIVERABLE_GROUPS: {
  id: AbadDeliverableGroup;
  label: string;
  subtitle: string;
}[] = [
  { id: 'social', label: 'Media Sosial', subtitle: 'Feed 4:5 & Story 9:16' },
  { id: 'ooh-print', label: 'OOH & Cetak', subtitle: 'Spanduk 2:1–5:1, A4/A3, Vertikal' },
  { id: 'merchandise', label: 'Acara & Merch', subtitle: 'ID Card, Tote Bag, Mug, E-Money' },
];

export type AbadSizeId =
  | 'feed'
  | 'story'
  | 'banner-2x1'
  | 'banner-3x1'
  | 'banner-5x1'
  | 'poster-a4'
  | 'poster-a3'
  | 'vbanner-1x2'
  | 'vbanner-1x3'
  | 'vbanner-1x5'
  | 'merch-idcard'
  | 'merch-totebag'
  | 'merch-notebook'
  | 'merch-mug'
  | 'merch-tumbler'
  | 'merch-emoney';

export type AbadFormatCategory = 'portrait' | 'vertical' | 'horizontal';
export type AbadTemplateId = 'H1' | 'H2' | 'H3';

/**
 * Chapter 3 ("Elemen Grafis", Sections 3.10–3.14):
 * Strictly restricted to the 4 official Hand Silhouette crop & rotation presets.
 */
export type AbadHandPresetId = 'full' | 'topRight' | 'halfLeft' | 'halfRight';
export type AbadCropShapeId = AbadHandPresetId;

export type AbadHandScaleId = '1/4' | '2/6' | '1/2' | '4/6' | '3/4' | '5/6';
export type AbadHandPlacementId = 'center' | 'left' | 'right' | 'top' | 'bottom';

export interface AbadHandPresetOption {
  id: AbadHandPresetId;
  label: string;
  shortLabel: string;
  rotationLabel: string;
  displayRotationDeg: 0 | 60 | 90;
  /** Canvas/SVG Y-down rotation angle in degrees (+90 = 90° CW from left edge; -60 = 60° inward from right edge) */
  canvasRotationDeg: 0 | -60 | 90;
  isCropped: boolean;
  description: string;
}

export const ABAD_HAND_PRESETS: AbadHandPresetOption[] = [
  {
    id: 'full',
    label: 'Siluet Utuh',
    shortLabel: 'Utuh · 0°',
    rotationLabel: '0°',
    displayRotationDeg: 0,
    canvasRotationDeg: 0,
    isCropped: false,
    description: 'Siluet tangan 5 jari utuh tanpa potongan (rotasi 0°).',
  },
  {
    id: 'topRight',
    label: 'Pojok Kanan Atas',
    shortLabel: 'Kanan Atas · 0°',
    rotationLabel: '0°',
    displayRotationDeg: 0,
    canvasRotationDeg: 0,
    isCropped: true,
    description: 'Terpotong ke pojok kanan atas kanvas (rotasi 0°).',
  },
  {
    id: 'halfLeft',
    label: '1/2 Kiri',
    shortLabel: '1/2 Kiri · 90°',
    rotationLabel: '90°',
    displayRotationDeg: 90,
    canvasRotationDeg: 90,
    isCropped: true,
    description: 'Rotasi 90° searah jarum jam, terpotong garis tengah vertikal di tepi kiri.',
  },
  {
    id: 'halfRight',
    label: '1/2 Kanan',
    shortLabel: '1/2 Kanan · 60°',
    rotationLabel: '60°',
    displayRotationDeg: 60,
    canvasRotationDeg: -60,
    isCropped: true,
    description: 'Rotasi 60°, terpotong garis tengah vertikal di tepi kanan.',
  },
];

export const ABAD_HAND_SCALE_RATIOS: Record<AbadHandScaleId, number> = {
  '1/4': 0.25,
  '2/6': 2 / 6,
  '1/2': 0.5,
  '4/6': 4 / 6,
  '3/4': 0.75,
  '5/6': 5 / 6,
};

export const ABAD_PLACEMENT_LABELS: Record<AbadHandPlacementId, string> = {
  center: 'Tengah',
  left: 'Kiri',
  right: 'Kanan',
  top: 'Atas',
  bottom: 'Bawah',
};

export const ABAD_BACKGROUNDS: { id: AbadBgKey; label: string; hex: string }[] = [
  { id: 'white', label: 'Putih (#FFFFFF)', hex: PALETTE.white },
  { id: 'ink', label: 'Gelap (#0C121D)', hex: PALETTE.ink },
];

export const ABAD_HAND_COLORS: { id: AbadHandColorKey; label: string; hex: string }[] = [
  { id: 'red', label: 'Merah', hex: PALETTE.red },
  { id: 'yellow', label: 'Kuning', hex: PALETTE.yellow },
  { id: 'green', label: 'Hijau', hex: PALETTE.green },
  { id: 'blue', label: 'Biru', hex: PALETTE.blue },
  { id: 'purple', label: 'Ungu', hex: PALETTE.purple },
];

/**
 * Pedoman Identitas Visual Sections 2.2, 2.7, 3.3:
 * Restrict solid canvas background colors strictly to White (#FFFFFF) and Dark (#0C121D).
 */
export function resolveStrictAbadBackgroundHex(bg: AbadBgKey | string): '#FFFFFF' | '#0C121D' {
  if (bg === 'ink' || bg === '#0C121D') {
    return '#0C121D';
  }
  return '#FFFFFF';
}

/**
 * Pedoman Identitas Visual Sections 2.2, 3.3, 3.16:
 * Restrict graphic accents strictly to the 5 official palette colors at 100% opacity.
 */
export function resolveStrictAbadAccentHex(accent: AbadHandColorKey | string): string {
  if (accent in PALETTE && accent !== 'white' && accent !== 'ink') {
    const candidate = PALETTE[accent as AbadHandColorKey];
    if ((OFFICIAL_ACCENT_HEXES as readonly string[]).includes(candidate)) {
      return candidate;
    }
  }
  if ((OFFICIAL_ACCENT_HEXES as readonly string[]).includes(accent.toUpperCase())) {
    return accent.toUpperCase();
  }
  return PALETTE.red;
}

export const ABAD_LOGO_LANGUAGES: { id: AbadLogoLang; label: string }[] = [
  { id: 'id', label: 'Indonesia' },
  { id: 'en', label: 'English' },
];

export type AbadVisualCharacterId = 'Festive' | 'Adaptif' | 'Kontemporer';

export interface AbadVisualCharacterOption {
  id: AbadVisualCharacterId;
  labelId: string;
  labelEn: string;
  descriptionId: string;
  descriptionEn: string;
}

export const ABAD_VISUAL_CHARACTERS: AbadVisualCharacterOption[] = [
  {
    id: 'Festive',
    labelId: 'Festive',
    labelEn: 'Festive',
    descriptionId: 'Meriah, penuh sukacita, semarak, dan penuh harapan.',
    descriptionEn: 'Celebratory, joyful, vibrant, and full of hope.',
  },
  {
    id: 'Adaptif',
    labelId: 'Adaptif',
    labelEn: 'Adaptive',
    descriptionId: 'Inklusif, kolaboratif, merangkul beragam cerita warga & komunitas.',
    descriptionEn: 'Inclusive, collaborative, welcoming diverse citizen stories.',
  },
  {
    id: 'Kontemporer',
    labelId: 'Kontemporer',
    labelEn: 'Contemporary',
    descriptionId: 'Modern, progresif, dan berorientasi masa depan Kota Global.',
    descriptionEn: 'Modern, progressive, forward-looking global city tone.',
  },
];

export type AbadCenturyEraId =
  | ''
  | 'Abad 1 (The Spark)'
  | 'Abad 2 (The Convergence)'
  | 'Abad 3 (The Expansion)'
  | 'Abad 4 (The Transformation)'
  | 'Abad 5 (The Acceleration)';

export interface AbadCenturyEraOption {
  id: AbadCenturyEraId;
  labelId: string;
  labelEn: string;
  themeId: string;
  themeEn: string;
}

export const ABAD_CENTURY_ERAS: AbadCenturyEraOption[] = [
  {
    id: '',
    labelId: 'Lintas 5 Abad (Umum)',
    labelEn: 'All 5 Centuries (General)',
    themeId: 'Perayaan utuh perjalanan 500 tahun Jakarta',
    themeEn: 'Holistic 500-year celebration of Jakarta',
  },
  {
    id: 'Abad 1 (The Spark)',
    labelId: 'Abad 1 (The Spark)',
    labelEn: 'Century 1 — The Spark',
    themeId: 'Keberanian untuk berdaulat',
    themeEn: 'Courage to stand sovereign',
  },
  {
    id: 'Abad 2 (The Convergence)',
    labelId: 'Abad 2 (The Convergence)',
    labelEn: 'Century 2 — The Convergence',
    themeId: 'Akulturasi budaya & titik temu maritim',
    themeEn: 'Cultural acculturation and melting pot',
  },
  {
    id: 'Abad 3 (The Expansion)',
    labelId: 'Abad 3 (The Expansion)',
    labelEn: 'Century 3 — The Expansion',
    themeId: 'Perluasan pengaruh kawasan',
    themeEn: 'Growing regional influence',
  },
  {
    id: 'Abad 4 (The Transformation)',
    labelId: 'Abad 4 (The Transformation)',
    labelEn: 'Century 4 — The Transformation',
    themeId: 'Pembangunan & infrastruktur modern',
    themeEn: 'Modern infrastructure and urban development',
  },
  {
    id: 'Abad 5 (The Acceleration)',
    labelId: 'Abad 5 (The Acceleration)',
    labelEn: 'Century 5 — The Acceleration',
    themeId: 'Ekonomi & konektivitas menuju Kota Global',
    themeEn: 'Global economy, connectivity, and cultural leadership',
  },
];

export const ABAD_LOGO_MIN_WIDTH: Record<AbadLogoLang, number> = {
  id: 221,
  en: 260,
};

/**
 * Exact height of glyph "J" in "Jakarta" inside public/assets/logo-5abad-*.svg viewBox units:
 * - logo-5abad-*.svg (viewBox 0 0 180 104): "J" path y = 58.8..77.8 => 19.0 units
 * - logo-5abad-en-*.svg (viewBox 0 0 206 104): "J" path y = 59.7..80.0 => 20.3 units
 */
export const ABAD_LOGO_J_HEIGHT_VIEWBOX: Record<AbadLogoLang, number> = {
  id: 19.0,
  en: 20.3,
};

export interface AbadTemplateOption {
  id: AbadTemplateId;
  name: string;
  description: string;
  requiresCutout: boolean;
  headlineRequired: boolean;
  allowsResonance: boolean;
}

export const ABAD_TEMPLATES: AbadTemplateOption[] = [
  {
    id: 'H1',
    name: 'Foto di depan tangan',
    description: 'Subjek dipotong otomatis di depan siluet tangan 5 jari (dengan opsi resonansi 5 cincin).',
    requiresCutout: true,
    headlineRequired: false,
    allowsResonance: true,
  },
  {
    id: 'H2',
    name: 'Foto di dalam tangan',
    description: 'Foto penuh terpotong di dalam siluet tangan utuh (0°, tanpa potongan siluet).',
    requiresCutout: false,
    headlineRequired: false,
    allowsResonance: false,
  },
  {
    id: 'H3',
    name: 'Foto latar penuh',
    description: 'Foto memenuhi latar kanvas dengan elemen grafis tangan solid (resonansi otomatis nonaktif).',
    requiresCutout: false,
    headlineRequired: true,
    allowsResonance: false,
  },
];

export interface AbadDeliverableLogoSpec {
  /** Primary 5 Abad Jakarta logo width in Sistem 01 (px) */
  sistem01Width: number;
  /** Primary 5 Abad Jakarta logo width in Sistem 02 (px) */
  sistem02Width: number;
  /** Optional physical bounding height cap for merchandise specs (e.g., 17×10mm, 78×45mm) */
  maxLogoHeight?: number;
  /** Institutional partner / BUMD logo width cap in Sistem 02 (px) */
  partnerWidth: number;
  /** Human-readable spec label for UI guardrails */
  specLabel: string;
}

export interface AbadSizeSpec {
  id: AbadSizeId;
  csvCode: string;
  csvAliases: string[];
  deliverableGroup: AbadDeliverableGroup;
  formatCategory: AbadFormatCategory;
  name: string;
  description: string;
  physicalSpec?: string;
  aspectClass: string;
  width: number;
  height: number;
  margin: number;
  gridColumns: 10 | 12;
  gridRows: 12;
  logo: { x: number; y: number; height: number };
  logoSpec: AbadDeliverableLogoSpec;
  handBox: RectBox;
  /** Explicit physical hand graphic box when mandated by Chapter 5 (e.g. Tumbler 85×105mm) */
  customHandArea?: { w: number; h: number };
  /** Explicit photo slot box when mandated by Chapter 5 (e.g. Event ID Card 35×60mm) */
  photoSlotBox?: RectBox;
  /** Deliverable-specific default scale proportions (hand vs resonance) */
  preferredHandScale?: AbadHandScaleId;
  preferredResonanceScale?: AbadHandScaleId;
  headline: { x: number; y: number; w: number; maxSize: number; minSize: number };
  subheadline: { x: number; y: number; w: number; size: number };
  body: { x: number; w: number; size: number; gapTop: number };
  /** Stack subheadline directly beneath headline on narrow cards/vertical banners */
  stackSubheadlineBelowHeadline?: boolean;
}

const ABAD_FEED_MARGIN = calculateOuterMargin(1080, 1350); // 54px
const ABAD_STORY_MARGIN = calculateOuterMargin(1080, 1920); // 54px
const OOH_H1000_MARGIN = calculateOuterMargin(2000, 1000); // 50px
const POSTER_A4_MARGIN = calculateOuterMargin(2480, 3508); // 124px
const POSTER_A3_MARGIN = calculateOuterMargin(2970, 4400); // 149px
const VBANNER_W1000_MARGIN = calculateOuterMargin(1000, 2000); // 50px

// Chapter 4 & 5 Complete Multi-Format Deliverable Suite
export const ABAD_SIZES: Record<AbadSizeId, AbadSizeSpec> = {
  // -------------------------------------------------------------------------
  // 1. SOCIAL MEDIA FORMATS (10-col grid, Shorter Side ÷ 20 = 54px margin)
  // -------------------------------------------------------------------------
  feed: {
    id: 'feed',
    csvCode: 'IG_FEED',
    csvAliases: ['IG_FEED', 'ABAD_FEED', 'FEED_4X5', '1080X1350'],
    deliverableGroup: 'social',
    formatCategory: 'portrait',
    name: 'Instagram Feed',
    description: '1080 × 1350 px · 4:5',
    aspectClass: 'aspect-[4/5]',
    width: 1080,
    height: 1350,
    margin: ABAD_FEED_MARGIN,
    gridColumns: 10,
    gridRows: 12,
    logo: { x: ABAD_FEED_MARGIN, y: ABAD_FEED_MARGIN, height: 94 },
    logoSpec: {
      sistem01Width: 162, // 1.5/10 of 1080px
      sistem02Width: 108, // 1/10 of 1080px
      partnerWidth: 108, // 1/10 of 1080px
      specLabel: 'S01: 1.5/10 (162px) · S02: 1/10 (108px)',
    },
    handBox: { x: 262, y: 302, w: 556, h: 675 },
    headline: { x: ABAD_FEED_MARGIN, y: 1040, w: 477, maxSize: 64, minSize: 44 },
    subheadline: { x: 549, y: 1120, w: 477, size: 24 },
    body: { x: 549, w: 477, size: 18, gapTop: 10 },
  },
  story: {
    id: 'story',
    csvCode: 'IG_STORY',
    csvAliases: ['IG_STORY', 'ABAD_STORY', 'REELS', 'IG_REELS', '1080X1920'],
    deliverableGroup: 'social',
    formatCategory: 'vertical',
    name: 'Instagram Story / Reels',
    description: '1080 × 1920 px · 9:16',
    aspectClass: 'aspect-[9/16]',
    width: 1080,
    height: 1920,
    margin: ABAD_STORY_MARGIN,
    gridColumns: 10,
    gridRows: 12,
    logo: { x: ABAD_STORY_MARGIN, y: ABAD_STORY_MARGIN, height: 63 },
    logoSpec: {
      sistem01Width: 108, // 1/10 of 1080px
      sistem02Width: 108, // 1/10 of 1080px
      partnerWidth: 108, // 1/10 of 1080px
      specLabel: '1/10 lebar (108px)',
    },
    handBox: { x: 145, y: 460, w: 791, h: 960 },
    headline: { x: ABAD_STORY_MARGIN, y: 1580, w: 477, maxSize: 68, minSize: 48 },
    subheadline: { x: 549, y: 1670, w: 477, size: 26 },
    body: { x: 549, w: 477, size: 20, gapTop: 12 },
  },

  // -------------------------------------------------------------------------
  // 2. OOH HORIZONTAL BANNERS (10-col grid; primary 2/10, partner 1/10)
  // -------------------------------------------------------------------------
  'banner-2x1': {
    id: 'banner-2x1',
    csvCode: 'BANNER_2X1',
    csvAliases: ['BANNER_2X1', 'OOH_2X1', '2:1', '2000X1000', 'HORIZONTAL'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'horizontal',
    name: 'Spanduk Horizontal 2:1',
    description: '2000 × 1000 px · 2:1',
    aspectClass: 'aspect-[2/1]',
    width: 2000,
    height: 1000,
    margin: OOH_H1000_MARGIN,
    gridColumns: 10,
    gridRows: 12,
    logo: { x: OOH_H1000_MARGIN, y: OOH_H1000_MARGIN, height: 232 },
    logoSpec: {
      sistem01Width: 400, // 2/10 of 2000px
      sistem02Width: 400,
      partnerWidth: 200, // 1/10 of 2000px
      specLabel: 'Utama 2/10 (400px) · Mitra 1/10 (200px)',
    },
    handBox: { x: 750, y: 196, w: 500, h: 607 },
    headline: { x: OOH_H1000_MARGIN, y: 740, w: 910, maxSize: 64, minSize: 42 },
    subheadline: { x: 1040, y: 790, w: 910, size: 24 },
    body: { x: 1040, w: 910, size: 18, gapTop: 10 },
  },
  'banner-3x1': {
    id: 'banner-3x1',
    csvCode: 'BANNER_3X1',
    csvAliases: ['BANNER_3X1', 'OOH_3X1', '3:1', '3000X1000'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'horizontal',
    name: 'Spanduk Horizontal 3:1',
    description: '3000 × 1000 px · 3:1',
    aspectClass: 'aspect-[3/1]',
    width: 3000,
    height: 1000,
    margin: OOH_H1000_MARGIN,
    gridColumns: 10,
    gridRows: 12,
    logo: { x: OOH_H1000_MARGIN, y: OOH_H1000_MARGIN, height: 348 },
    logoSpec: {
      sistem01Width: 600, // 2/10 of 3000px
      sistem02Width: 600,
      partnerWidth: 300, // 1/10 of 3000px
      specLabel: 'Utama 2/10 (600px) · Mitra 1/10 (300px)',
    },
    handBox: { x: 1215, y: 180, w: 570, h: 692 },
    headline: { x: OOH_H1000_MARGIN, y: 730, w: 1380, maxSize: 72, minSize: 46 },
    subheadline: { x: 1560, y: 780, w: 1390, size: 28 },
    body: { x: 1560, w: 1390, size: 20, gapTop: 12 },
  },
  'banner-5x1': {
    id: 'banner-5x1',
    csvCode: 'BANNER_5X1',
    csvAliases: ['BANNER_5X1', 'OOH_5X1', '5:1', '5000X1000'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'horizontal',
    name: 'Spanduk Horizontal 5:1',
    description: '5000 × 1000 px · 5:1',
    aspectClass: 'aspect-[5/1]',
    width: 5000,
    height: 1000,
    margin: OOH_H1000_MARGIN,
    gridColumns: 10,
    gridRows: 12,
    logo: { x: OOH_H1000_MARGIN, y: OOH_H1000_MARGIN, height: 320 },
    logoSpec: {
      sistem01Width: 1000, // 2/10 of 5000px
      sistem02Width: 1000,
      maxLogoHeight: 340, // keeps 5:1 header balanced above bottom headline
      partnerWidth: 500, // 1/10 of 5000px
      specLabel: 'Utama 2/10 (1000px) · Mitra 1/10 (500px)',
    },
    handBox: { x: 2180, y: 160, w: 640, h: 777 },
    headline: { x: OOH_H1000_MARGIN, y: 720, w: 2200, maxSize: 78, minSize: 50 },
    subheadline: { x: 2560, y: 770, w: 2390, size: 32 },
    body: { x: 2560, w: 2390, size: 24, gapTop: 12 },
  },

  // -------------------------------------------------------------------------
  // 3. PORTRAIT PRINT POSTERS A4 & A3 (12-unit grid; primary 2/12, partner 1/12)
  // -------------------------------------------------------------------------
  'poster-a4': {
    id: 'poster-a4',
    csvCode: 'POSTER_A4',
    csvAliases: ['POSTER_A4', 'A4', '2480X3508'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'portrait',
    name: 'Poster Cetak A4',
    description: '2480 × 3508 px · 210×297 mm',
    physicalSpec: '210 × 297 mm (300 DPI)',
    aspectClass: 'aspect-[210/297]',
    width: 2480,
    height: 3508,
    margin: POSTER_A4_MARGIN,
    gridColumns: 12,
    gridRows: 12,
    logo: { x: POSTER_A4_MARGIN, y: POSTER_A4_MARGIN, height: 240 },
    logoSpec: {
      sistem01Width: Math.round((2480 * 2) / 12), // 413px (2/12)
      sistem02Width: Math.round((2480 * 2) / 12),
      partnerWidth: Math.round(2480 / 12), // 207px (1/12)
      specLabel: 'Utama 2/12 (413px) · Mitra 1/12 (207px)',
    },
    handBox: { x: 518, y: 800, w: 1444, h: 1754 },
    headline: { x: POSTER_A4_MARGIN, y: 2740, w: 1096, maxSize: 148, minSize: 96 },
    subheadline: { x: 1260, y: 2920, w: 1096, size: 54 },
    body: { x: 1260, w: 1096, size: 40, gapTop: 22 },
  },
  'poster-a3': {
    id: 'poster-a3',
    csvCode: 'POSTER_A3',
    csvAliases: ['POSTER_A3', 'A3', '2970X4400'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'portrait',
    name: 'Poster Cetak A3',
    description: '2970 × 4400 px · 297×440 mm',
    physicalSpec: '297 × 440 mm',
    aspectClass: 'aspect-[297/440]',
    width: 2970,
    height: 4400,
    margin: POSTER_A3_MARGIN,
    gridColumns: 12,
    gridRows: 12,
    logo: { x: POSTER_A3_MARGIN, y: POSTER_A3_MARGIN, height: 287 },
    logoSpec: {
      sistem01Width: Math.round((2970 * 2) / 12), // 495px (2/12)
      sistem02Width: Math.round((2970 * 2) / 12),
      partnerWidth: Math.round(2970 / 12), // 248px (1/12)
      specLabel: 'Utama 2/12 (495px) · Mitra 1/12 (248px)',
    },
    handBox: { x: 579, y: 1020, w: 1812, h: 2200 },
    headline: { x: POSTER_A3_MARGIN, y: 3440, w: 1310, maxSize: 178, minSize: 112 },
    subheadline: { x: 1510, y: 3670, w: 1311, size: 64 },
    body: { x: 1510, w: 1311, size: 48, gapTop: 26 },
  },

  // -------------------------------------------------------------------------
  // 4. OOH VERTICAL BANNERS (12-unit grid; primary 1/12, partner 1/12)
  // -------------------------------------------------------------------------
  'vbanner-1x2': {
    id: 'vbanner-1x2',
    csvCode: 'VBANNER_1X2',
    csvAliases: ['VBANNER_1X2', 'OOH_1X2', '1:2', '1000X2000'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'vertical',
    name: 'Spanduk Vertikal 1:2',
    description: '1000 × 2000 px · 1:2',
    aspectClass: 'aspect-[1/2]',
    width: 1000,
    height: 2000,
    margin: VBANNER_W1000_MARGIN,
    gridColumns: 12,
    gridRows: 12,
    logo: { x: VBANNER_W1000_MARGIN, y: VBANNER_W1000_MARGIN, height: 48 },
    logoSpec: {
      sistem01Width: Math.round(1000 / 12), // 83px (1/12)
      sistem02Width: Math.round(1000 / 12),
      partnerWidth: Math.round(1000 / 12), // 83px (1/12)
      specLabel: 'Utama 1/12 (83px) · Mitra 1/12 (83px)',
    },
    handBox: { x: 129, y: 500, w: 742, h: 900 },
    headline: { x: VBANNER_W1000_MARGIN, y: 1590, w: 438, maxSize: 62, minSize: 42 },
    subheadline: { x: 512, y: 1680, w: 438, size: 24 },
    body: { x: 512, w: 438, size: 18, gapTop: 10 },
  },
  'vbanner-1x3': {
    id: 'vbanner-1x3',
    csvCode: 'VBANNER_1X3',
    csvAliases: ['VBANNER_1X3', 'OOH_1X3', '1:3', '1000X3000'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'vertical',
    name: 'Spanduk Vertikal 1:3',
    description: '1000 × 3000 px · 1:3',
    aspectClass: 'aspect-[1/3]',
    width: 1000,
    height: 3000,
    margin: VBANNER_W1000_MARGIN,
    gridColumns: 12,
    gridRows: 12,
    logo: { x: VBANNER_W1000_MARGIN, y: VBANNER_W1000_MARGIN, height: 48 },
    logoSpec: {
      sistem01Width: Math.round(1000 / 12), // 83px (1/12)
      sistem02Width: Math.round(1000 / 12),
      partnerWidth: Math.round(1000 / 12), // 83px (1/12)
      specLabel: 'Utama 1/12 (83px) · Mitra 1/12 (83px)',
    },
    handBox: { x: 88, y: 860, w: 824, h: 1000 },
    headline: { x: VBANNER_W1000_MARGIN, y: 2460, w: 900, maxSize: 72, minSize: 46 },
    subheadline: { x: VBANNER_W1000_MARGIN, y: 2700, w: 900, size: 28 },
    body: { x: VBANNER_W1000_MARGIN, w: 900, size: 20, gapTop: 12 },
    stackSubheadlineBelowHeadline: true,
  },
  'vbanner-1x5': {
    id: 'vbanner-1x5',
    csvCode: 'VBANNER_1X5',
    csvAliases: ['VBANNER_1X5', 'OOH_1X5', '1:5', '1000X5000'],
    deliverableGroup: 'ooh-print',
    formatCategory: 'vertical',
    name: 'Spanduk Vertikal 1:5',
    description: '1000 × 5000 px · 1:5',
    aspectClass: 'aspect-[1/5]',
    width: 1000,
    height: 5000,
    margin: VBANNER_W1000_MARGIN,
    gridColumns: 12,
    gridRows: 12,
    logo: { x: VBANNER_W1000_MARGIN, y: VBANNER_W1000_MARGIN, height: 48 },
    logoSpec: {
      sistem01Width: Math.round(1000 / 12), // 83px (1/12)
      sistem02Width: Math.round(1000 / 12),
      partnerWidth: Math.round(1000 / 12), // 83px (1/12)
      specLabel: 'Utama 1/12 (83px) · Mitra 1/12 (83px)',
    },
    handBox: { x: 88, y: 1700, w: 824, h: 1000 },
    preferredHandScale: '2/6',
    preferredResonanceScale: '2/6',
    headline: { x: VBANNER_W1000_MARGIN, y: 4220, w: 900, maxSize: 78, minSize: 48 },
    subheadline: { x: VBANNER_W1000_MARGIN, y: 4520, w: 900, size: 32 },
    body: { x: VBANNER_W1000_MARGIN, w: 900, size: 22, gapTop: 14 },
    stackSubheadlineBelowHeadline: true,
  },

  // -------------------------------------------------------------------------
  // 5. EVENT & MERCHANDISE PREVIEW TEMPLATES (Chapter 5 Exact Physical Specs)
  // -------------------------------------------------------------------------
  'merch-idcard': {
    // 65 × 105 mm @ 20 px/mm = 1300 × 2100 px; 4mm margin = 80px; 17×10mm logo = 340×200px;
    // 35×60mm photo slot = 700×1200px; 20pt Headline = 141px; 11pt Sub-headline = 78px; Resonance at 1/2 height
    id: 'merch-idcard',
    csvCode: 'ID_CARD',
    csvAliases: ['ID_CARD', 'EVENT_ID', 'IDCARD', 'LANYARD_ID'],
    deliverableGroup: 'merchandise',
    formatCategory: 'portrait',
    name: 'Event ID Card',
    description: '65 × 105 mm · 1300×2100 px',
    physicalSpec: '65×105 mm · Margin 4 mm · Logo 17×10 mm · Foto 35×60 mm',
    aspectClass: 'aspect-[65/105]',
    width: 1300,
    height: 2100,
    margin: 80, // 4 mm @ 20 px/mm
    gridColumns: 10,
    gridRows: 12,
    logo: { x: 80, y: 80, height: 200 },
    logoSpec: {
      sistem01Width: 340, // 17 mm @ 20 px/mm
      sistem02Width: 300,
      maxLogoHeight: 200, // 10 mm @ 20 px/mm
      partnerWidth: 200,
      specLabel: 'Logo 17×10 mm · Margin 4 mm',
    },
    photoSlotBox: { x: 300, y: 390, w: 700, h: 1200 }, // 35 × 60 mm @ 20 px/mm
    handBox: { x: 218, y: 525, w: 865, h: 1050 }, // 1/2 card height
    preferredHandScale: '1/2',
    preferredResonanceScale: '1/2',
    headline: { x: 80, y: 1650, w: 1140, maxSize: 141, minSize: 68 }, // 20pt @ 20 px/mm = 141px
    subheadline: { x: 80, y: 1850, w: 1140, size: 78 }, // 11pt @ 20 px/mm = 78px
    body: { x: 80, w: 1140, size: 46, gapTop: 14 },
    stackSubheadlineBelowHeadline: true,
  },
  'merch-totebag': {
    // 350 × 400 mm @ 4 px/mm = 1400 × 1600 px; 78×45mm logo = 312×180px; Hand 3/4 or Resonance 2/3 (4/6)
    id: 'merch-totebag',
    csvCode: 'TOTEBAG',
    csvAliases: ['TOTEBAG', 'TOTE_BAG'],
    deliverableGroup: 'merchandise',
    formatCategory: 'portrait',
    name: 'Tote Bag',
    description: '350 × 400 mm · 1400×1600 px',
    physicalSpec: '350×400 mm · Logo 78×45 mm · Tangan 3/4 · Resonansi 2/3',
    aspectClass: 'aspect-[7/8]',
    width: 1400,
    height: 1600,
    margin: calculateOuterMargin(1400, 1600), // 70px
    gridColumns: 10,
    gridRows: 12,
    logo: { x: 70, y: 70, height: 180 },
    logoSpec: {
      sistem01Width: 312, // 78 mm @ 4 px/mm
      sistem02Width: 280,
      maxLogoHeight: 180, // 45 mm @ 4 px/mm
      partnerWidth: 160,
      specLabel: 'Logo 78×45 mm',
    },
    handBox: { x: 206, y: 260, w: 988, h: 1200 },
    preferredHandScale: '3/4',
    preferredResonanceScale: '4/6', // 2/3 area
    headline: { x: 70, y: 1280, w: 610, maxSize: 72, minSize: 46 },
    subheadline: { x: 720, y: 1350, w: 610, size: 28 },
    body: { x: 720, w: 610, size: 20, gapTop: 12 },
  },
  'merch-notebook': {
    // 140 × 200 mm @ 10 px/mm = 1400 × 2000 px; 43×25mm logo = 430×250px; Hand 3/4 or Resonance 2/3 (4/6)
    id: 'merch-notebook',
    csvCode: 'NOTEBOOK',
    csvAliases: ['NOTEBOOK', 'BUKU_CATATAN'],
    deliverableGroup: 'merchandise',
    formatCategory: 'portrait',
    name: 'Notebook',
    description: '140 × 200 mm · 1400×2000 px',
    physicalSpec: '140×200 mm · Logo 43×25 mm · Tangan 3/4 · Resonansi 2/3',
    aspectClass: 'aspect-[7/10]',
    width: 1400,
    height: 2000,
    margin: calculateOuterMargin(1400, 2000), // 70px
    gridColumns: 10,
    gridRows: 12,
    logo: { x: 70, y: 70, height: 250 },
    logoSpec: {
      sistem01Width: 430, // 43 mm @ 10 px/mm
      sistem02Width: 360,
      maxLogoHeight: 250, // 25 mm @ 10 px/mm
      partnerWidth: 210,
      specLabel: 'Logo 43×25 mm',
    },
    handBox: { x: 148, y: 380, w: 1104, h: 1340 },
    preferredHandScale: '3/4',
    preferredResonanceScale: '4/6', // 2/3 area
    headline: { x: 70, y: 1590, w: 610, maxSize: 78, minSize: 48 },
    subheadline: { x: 720, y: 1680, w: 610, size: 30 },
    body: { x: 720, w: 610, size: 22, gapTop: 12 },
  },
  'merch-mug': {
    // 200 × 95 mm mug wrap @ 10 px/mm = 2000 × 950 px; 45×25mm logo = 450×250px
    id: 'merch-mug',
    csvCode: 'MUG',
    csvAliases: ['MUG', 'CANGKIR'],
    deliverableGroup: 'merchandise',
    formatCategory: 'horizontal',
    name: 'Mug Keramik',
    description: '200 × 95 mm · 2000×950 px',
    physicalSpec: 'Bidang cetak 200×95 mm · Logo 45×25 mm',
    aspectClass: 'aspect-[40/19]',
    width: 2000,
    height: 950,
    margin: calculateOuterMargin(2000, 950), // 48px
    gridColumns: 10,
    gridRows: 12,
    logo: { x: 48, y: 48, height: 250 },
    logoSpec: {
      sistem01Width: 450, // 45 mm @ 10 px/mm
      sistem02Width: 380,
      maxLogoHeight: 250, // 25 mm @ 10 px/mm
      partnerWidth: 210,
      specLabel: 'Logo 45×25 mm',
    },
    handBox: { x: 1180, y: 140, w: 550, h: 668 },
    headline: { x: 48, y: 670, w: 900, maxSize: 64, minSize: 42 },
    subheadline: { x: 1030, y: 730, w: 922, size: 26 },
    body: { x: 1030, w: 922, size: 18, gapTop: 10 },
  },
  'merch-tumbler': {
    // 110 × 220 mm tumbler face @ 10 px/mm = 1100 × 2200 px; 50×29mm logo = 500×290px; 85×105mm hand area = 850×1050px
    id: 'merch-tumbler',
    csvCode: 'TUMBLER',
    csvAliases: ['TUMBLER', 'BOTOL_MINUM'],
    deliverableGroup: 'merchandise',
    formatCategory: 'vertical',
    name: 'Tumbler',
    description: '110 × 220 mm · 1100×2200 px',
    physicalSpec: '110×220 mm · Logo 50×29 mm · Grafis Tangan 85×105 mm',
    aspectClass: 'aspect-[1/2]',
    width: 1100,
    height: 2200,
    margin: calculateOuterMargin(1100, 2200), // 55px
    gridColumns: 10,
    gridRows: 12,
    logo: { x: 55, y: 55, height: 290 },
    logoSpec: {
      sistem01Width: 500, // 50 mm @ 10 px/mm
      sistem02Width: 410,
      maxLogoHeight: 290, // 29 mm @ 10 px/mm
      partnerWidth: 220,
      specLabel: 'Logo 50×29 mm · Tangan 85×105 mm',
    },
    customHandArea: { w: 850, h: 1050 }, // 85 × 105 mm @ 10 px/mm
    handBox: { x: 125, y: 575, w: 850, h: 1050 },
    preferredHandScale: '1/2',
    preferredResonanceScale: '1/2',
    headline: { x: 55, y: 1740, w: 990, maxSize: 68, minSize: 44 },
    subheadline: { x: 55, y: 1960, w: 990, size: 28 },
    body: { x: 55, w: 990, size: 20, gapTop: 10 },
    stackSubheadlineBelowHeadline: true,
  },
  'merch-emoney': {
    // 85.6 × 54 mm ISO card @ 20 px/mm = 1712 × 1080 px; 25×14mm logo = 500×280px
    id: 'merch-emoney',
    csvCode: 'EMONEY',
    csvAliases: ['EMONEY', 'E_MONEY', 'KARTU_EMONEY', 'JAKCARD'],
    deliverableGroup: 'merchandise',
    formatCategory: 'horizontal',
    name: 'Kartu E-Money',
    description: '85.6 × 54 mm · 1712×1080 px',
    physicalSpec: '85.6×54 mm · Logo 25×14 mm',
    aspectClass: 'aspect-[856/540]',
    width: 1712,
    height: 1080,
    margin: calculateOuterMargin(1712, 1080), // 54px
    gridColumns: 10,
    gridRows: 12,
    logo: { x: 54, y: 54, height: 280 },
    logoSpec: {
      sistem01Width: 500, // 25 mm @ 20 px/mm
      sistem02Width: 400,
      maxLogoHeight: 280, // 14 mm @ 20 px/mm
      partnerWidth: 220,
      specLabel: 'Logo 25×14 mm',
    },
    handBox: { x: 980, y: 190, w: 560, h: 680 },
    headline: { x: 54, y: 780, w: 790, maxSize: 64, minSize: 42 },
    subheadline: { x: 890, y: 840, w: 768, size: 28 },
    body: { x: 890, w: 768, size: 20, gapTop: 10 },
  },
};

export const ABAD_SIZE_LIST: AbadSizeSpec[] = Object.values(ABAD_SIZES);

/**
 * Chapter 3 ("Elemen Grafis"):
 * Simplified 5-finger Hand Silhouette ("Grafis Tangan") extracted from the 5 Abad logo
 * WITHOUT the negative-space number "5" cutout (single closed contour, zero inner cutouts).
 */
export const ABAD_HAND_PATH = {
  viewBoxW: 823.5,
  viewBoxH: 1000,
  d: 'M656.3 2.2L656.3 333.4L586.4 0L424.3 30.9L491.3 368.5L345.6 52.7L201.2 118.4L334.3 426.2L132.2 154.5L0 245.2L305.3 717.4L67.5 643.6L12.9 775.5C12.9 775.5 217.3 890.9 237.1 900.5C325.1 942.6 399.1 990.4 499.1 998.8C506 999.4 512.9 999.7 519.7 999.8C522.2 999.9 524.8 1000 527.4 1000L527.5 1000C531.8 1000 536.1 999.9 540.3 999.7C542.6 999.6 544.9 999.5 547.2 999.4C547.6 999.4 548 999.3 548.5 999.3C709.3 990 823.5 875.4 823.5 744.3L823.5 2.2Z',
} as const;

export const ABAD_H1_CUTOUT_HEIGHT_RATIO = 0.95;
export const ABAD_H1_CLIP_SPLIT_RATIO = 0.55;

/**
 * Chapter 3 ("Grafis Resonansi", Sections 3.4–3.9):
 * - EXACTLY 5 concentric offset paths around the solid uncropped Hand Silhouette.
 * - 0.5pt to 1pt stroke weight (1.0px on 1080px reference canvas = 1.0pt @ 72dpi / 0.75pt @ 96dpi).
 * - ~1.5cm / 42px offset step per ring on a 1080px reference canvas, rounded line joins.
 */
export const ABAD_RESONANCE = {
  count: 5,
  baseOffsetPx: 42,
  baseCanvasWidth: 1080,
  strokePx: 1.0,
} as const;

export function getAllowedAbadHandScales(
  formatCategory: AbadFormatCategory,
  resonanceActive: boolean,
  sizeSpec?: AbadSizeSpec,
): AbadHandScaleId[] {
  if (resonanceActive) {
    if (formatCategory === 'portrait') {
      if (sizeSpec?.preferredResonanceScale === '4/6') {
        return ['1/2', '4/6', '3/4'];
      }
      return ['1/2', '3/4'];
    }
    if (formatCategory === 'horizontal') return ['1/4', '1/2'];
    return ['2/6', '1/2'];
  }
  if (formatCategory === 'portrait') {
    return ['1/4', '2/6', '1/2', '4/6', '3/4', '5/6'];
  }
  if (formatCategory === 'horizontal') {
    return ['1/4', '1/2', '3/4'];
  }
  return ['2/6', '1/2', '4/6', '5/6'];
}

export function getAllowedAbadPlacements(
  formatCategory: AbadFormatCategory,
): AbadHandPlacementId[] {
  if (formatCategory === 'horizontal') return ['left', 'center', 'right'];
  if (formatCategory === 'vertical') return ['top', 'center', 'bottom'];
  return ['center'];
}

export interface AbadGraphicGuardrailState {
  effectivePreset: AbadHandPresetId;
  presetOption: AbadHandPresetOption;
  canEnableResonance: boolean;
  effectiveResonance: boolean;
  resonanceDisabledReason: 'photo-bg' | 'cropped-hand' | 'photo-mask' | null;
  croppedPresetsBlockedByPhotoMask: boolean;
  allowedScales: AbadHandScaleId[];
  effectiveScale: AbadHandScaleId;
  allowedPlacements: AbadHandPlacementId[];
  effectivePlacement: AbadHandPlacementId;
  flipHorizontal: boolean;
}

/**
 * Enforces all Chapter 3 mandatory visual guardrails:
 * 1. Photo masking inside a cropped hand silhouette is strictly prohibited (H2 forces 'full').
 * 2. Resonance 5-ring graphic is automatically disabled & hidden whenever a photographic
 *    background is active (H3), whenever photo-masking replaces the solid inner hand (H2),
 *    or whenever any cropped hand preset (Presets 2, 3, or 4) is selected.
 * 3. Hand crop/rotation, proportions, and placements are locked strictly to legal presets.
 */
export function resolveAbadGraphicGuardrails(params: {
  templateId: AbadTemplateId;
  sizeSpec: AbadSizeSpec;
  handPreset?: AbadHandPresetId;
  handScale?: AbadHandScaleId;
  handPlacement?: AbadHandPlacementId;
  flipHorizontal?: boolean;
  resonanceRequested?: boolean;
}): AbadGraphicGuardrailState {
  const {
    templateId,
    sizeSpec,
    handPreset = 'full',
    handScale,
    handPlacement = 'center',
    flipHorizontal = false,
    resonanceRequested = false,
  } = params;

  const validPreset =
    ABAD_HAND_PRESETS.find((p) => p.id === handPreset) ?? ABAD_HAND_PRESETS[0];
  const croppedPresetsBlockedByPhotoMask = templateId === 'H2';
  const presetOption = croppedPresetsBlockedByPhotoMask ? ABAD_HAND_PRESETS[0] : validPreset;
  const effectivePreset = presetOption.id;

  const isPhotoBackground = templateId === 'H3';
  const isPhotoMaskWithoutSolidHand = templateId === 'H2';
  const isCroppedHand = presetOption.isCropped;

  let resonanceDisabledReason: AbadGraphicGuardrailState['resonanceDisabledReason'] = null;
  if (isPhotoBackground) {
    resonanceDisabledReason = 'photo-bg';
  } else if (isCroppedHand) {
    resonanceDisabledReason = 'cropped-hand';
  } else if (isPhotoMaskWithoutSolidHand) {
    resonanceDisabledReason = 'photo-mask';
  }

  const canEnableResonance = resonanceDisabledReason === null;
  const effectiveResonance = canEnableResonance && Boolean(resonanceRequested);

  const allowedScales = getAllowedAbadHandScales(
    sizeSpec.formatCategory,
    effectiveResonance,
    sizeSpec,
  );
  const specPreferredScale = effectiveResonance
    ? sizeSpec.preferredResonanceScale
    : sizeSpec.preferredHandScale;
  const defaultScale: AbadHandScaleId =
    specPreferredScale && allowedScales.includes(specPreferredScale)
      ? specPreferredScale
      : sizeSpec.formatCategory === 'horizontal'
        ? allowedScales.includes('1/4') && effectivePreset === 'full'
          ? '1/4'
          : '1/2'
        : '1/2';
  const effectiveScale =
    handScale && allowedScales.includes(handScale) ? handScale : defaultScale;

  const allowedPlacements = getAllowedAbadPlacements(sizeSpec.formatCategory);
  const effectivePlacement = allowedPlacements.includes(handPlacement)
    ? handPlacement
    : 'center';

  return {
    effectivePreset,
    presetOption,
    canEnableResonance,
    effectiveResonance,
    resonanceDisabledReason,
    croppedPresetsBlockedByPhotoMask,
    allowedScales,
    effectiveScale,
    allowedPlacements,
    effectivePlacement,
    flipHorizontal: Boolean(flipHorizontal),
  };
}

export interface ComputedAbadHandTransform {
  preset: AbadHandPresetId;
  isCropped: boolean;
  displayRotationDeg: 0 | 60 | 90;
  canvasRotationDeg: 0 | -60 | 90;
  flipHorizontal: boolean;
  scaleProportion: AbadHandScaleId;
  placement: AbadHandPlacementId;
  centerX: number;
  centerY: number;
  drawW: number;
  drawH: number;
  scaleX: number;
  scaleY: number;
  /** Axis-aligned unrotated bounding box centered at (centerX, centerY) */
  unrotatedBox: RectBox;
}

/**
 * Computes exact center, dimensions, rotation, and flip parameters for the simplified
 * 5-finger Hand Silhouette ("Grafis Tangan") shared by both Canvas 2D and SVG thumbnails.
 */
export function computeAbadHandTransform(params: {
  sizeSpec: AbadSizeSpec;
  guardrails: AbadGraphicGuardrailState;
}): ComputedAbadHandTransform {
  const { sizeSpec, guardrails } = params;
  const { width: W, height: H, margin } = sizeSpec;
  const {
    effectivePreset,
    presetOption,
    effectiveResonance,
    effectiveScale,
    effectivePlacement,
    flipHorizontal,
  } = guardrails;

  const handAspect = ABAD_HAND_PATH.viewBoxW / ABAD_HAND_PATH.viewBoxH;
  const ratio = ABAD_HAND_SCALE_RATIOS[effectiveScale];
  const refShorter = Math.min(W, H);
  const stepOffsetPx =
    ABAD_RESONANCE.baseOffsetPx * (refShorter / ABAD_RESONANCE.baseCanvasWidth);

  let drawW: number;
  let drawH: number;

  if (
    sizeSpec.customHandArea &&
    !presetOption.isCropped &&
    effectiveScale === (sizeSpec.preferredHandScale ?? '1/2')
  ) {
    // Chapter 5 physical hand graphic area (e.g., Tumbler 85 × 105 mm)
    const fitScale = Math.min(
      sizeSpec.customHandArea.w / ABAD_HAND_PATH.viewBoxW,
      sizeSpec.customHandArea.h / ABAD_HAND_PATH.viewBoxH,
    );
    drawW = ABAD_HAND_PATH.viewBoxW * fitScale;
    drawH = ABAD_HAND_PATH.viewBoxH * fitScale;
  } else if (sizeSpec.formatCategory === 'horizontal') {
    if (!presetOption.isCropped) {
      if (effectiveResonance) {
        // Horizontal Resonance focal point at 1/4 or 1/2 canvas width
        const targetGraphicW = W * ratio;
        const ringAllowance = effectiveScale === '1/2' ? 2 * ABAD_RESONANCE.count * stepOffsetPx : 0;
        const rawHandW = Math.max(W * 0.14, targetGraphicW - ringAllowance);
        const maxUncroppedH = H - margin * 2;
        drawH = Math.min(maxUncroppedH, rawHandW / handAspect);
        drawW = drawH * handAspect;
      } else {
        // Uncropped horizontal hand: scale cleanly against canvas height/width without clipping edges
        const heightFactor =
          effectiveScale === '1/4' ? 0.5 : effectiveScale === '1/2' ? 0.72 : 0.88;
        drawH = Math.min(H - margin * 2, H * heightFactor);
        drawW = drawH * handAspect;
      }
    } else {
      // Cropped presets on horizontal format scale directly against canvas width (1/4, 1/2, 3/4)
      drawW = W * ratio;
      drawH = drawW / handAspect;
    }
  } else {
    // Portrait & Vertical formats scale directly against canvas height (2/6, 1/2, 4/6, 5/6, 1/4, 3/4)
    drawH = H * ratio;
    drawW = drawH * handAspect;
    if (!presetOption.isCropped) {
      // Guarantee Preset 1 (Full Silhouette) never clips against canvas edges
      const maxUncroppedW = W - margin * 2;
      const maxUncroppedH = H - margin * 2;
      if (drawW > maxUncroppedW) {
        drawW = maxUncroppedW;
        drawH = drawW / handAspect;
      }
      if (drawH > maxUncroppedH) {
        drawH = maxUncroppedH;
        drawW = drawH * handAspect;
      }
    }
  }

  let centerX = W / 2;
  let centerY = H / 2;

  if (effectivePreset === 'full') {
    if (sizeSpec.formatCategory === 'horizontal') {
      if (effectivePlacement === 'left') {
        centerX = Math.max(margin + drawW / 2, W * 0.28);
      } else if (effectivePlacement === 'right') {
        centerX = Math.min(W - margin - drawW / 2, W * 0.74);
      } else {
        centerX = W * 0.5;
      }
      centerY = H * 0.47;
    } else if (sizeSpec.formatCategory === 'vertical') {
      centerX = W * 0.5;
      if (effectivePlacement === 'top') {
        const logoSafeBottom = sizeSpec.logo.y + sizeSpec.logo.height + 44;
        centerY = Math.max(logoSafeBottom + drawH / 2, H * 0.31);
      } else if (effectivePlacement === 'bottom') {
        const headlineSafeTop = sizeSpec.headline.y - 36;
        centerY = Math.min(headlineSafeTop - drawH / 2, H * 0.67);
      } else {
        centerY = H * 0.49;
      }
    } else {
      // Portrait (1080x1350): centered focal point
      centerX = W * 0.5;
      centerY = H * 0.474;
    }

    // Clamp uncropped hand strictly within outer margins
    centerX = Math.min(Math.max(centerX, margin + drawW / 2), W - margin - drawW / 2);
    centerY = Math.min(Math.max(centerY, margin + drawH / 2), H - margin - drawH / 2);
  } else if (effectivePreset === 'topRight') {
    // Preset 2: Upper Top-Right Crop ("Pojok Kanan Atas"), 0° rotation
    centerX = W - drawW * 0.18;
    centerY = drawH * 0.24;
  } else if (effectivePreset === 'halfLeft') {
    // Preset 3: 1/2 Left Crop ("1/2 Kiri"), 90° clockwise rotation, cropped at vertical midline on left edge
    centerX = 0;
    centerY = H * 0.5;
  } else {
    // Preset 4: 1/2 Right Crop ("1/2 Kanan"), 60° rotation, cropped at vertical midline on right edge
    centerX = W;
    centerY = H * 0.5;
  }

  const unrotatedBox: RectBox = {
    x: centerX - drawW / 2,
    y: centerY - drawH / 2,
    w: drawW,
    h: drawH,
  };

  return {
    preset: effectivePreset,
    isCropped: presetOption.isCropped,
    displayRotationDeg: presetOption.displayRotationDeg,
    canvasRotationDeg: presetOption.canvasRotationDeg,
    flipHorizontal,
    scaleProportion: effectiveScale,
    placement: effectivePlacement,
    centerX,
    centerY,
    drawW,
    drawH,
    scaleX: drawW / ABAD_HAND_PATH.viewBoxW,
    scaleY: drawH / ABAD_HAND_PATH.viewBoxH,
    unrotatedBox,
  };
}

export function getAbadFamilyLogoSrc(variant: AbadLogoVariant, lang: AbadLogoLang): string {
  if (lang === 'en') {
    if (variant === 'color') return LOGO_ASSETS.abadEnColor;
    if (variant === 'black') return LOGO_ASSETS.abadEnBlack;
    return LOGO_ASSETS.abadEnWhite;
  }
  if (variant === 'color') return LOGO_ASSETS.abadColor;
  if (variant === 'black') return LOGO_ASSETS.abadBlack;
  return LOGO_ASSETS.abadWhite;
}

export function getAbadLogoVariantOnBackground(bg: AbadBgKey): AbadLogoVariant {
  return bg === 'white' ? 'color' : 'white';
}

export function getAbadLogoVariantOnShape(handColor: AbadHandColorKey): AbadLogoVariant {
  if (handColor === 'green' || handColor === 'yellow') {
    return 'black';
  }
  return 'white';
}

export function getAbadHeadlineHexOnBg(bg: AbadBgKey): string {
  return bg === 'white' ? PALETTE.ink : PALETTE.white;
}

export function getAbadHeadlineHexOnBand(handColor: AbadHandColorKey): string {
  if (handColor === 'yellow' || handColor === 'green') {
    return PALETTE.ink;
  }
  return PALETTE.white;
}

/**
 * Chapter 3 ("Grafis Resonansi", Sections 3.4–3.9):
 * Resonance rings MUST match the exact official accent color of the inner hand silhouette
 * on both White (#FFFFFF) and Dark (#0C121D) solid backgrounds.
 */
export function getAbadResonanceHex(handColor: AbadHandColorKey, _bg?: AbadBgKey): string {
  return resolveStrictAbadAccentHex(handColor);
}

export function toAbadSentenceCase(raw: string): string {
  const trimmed = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
    .join('\n')
    .trim();
  if (!trimmed) return '';

  const lettersOnly = trimmed.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  let normalized = trimmed;
  if (lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase()) {
    normalized = trimmed.toLowerCase();
  }

  // Enforce numeral "5 Abad" (never spelled-out "Lima Abad") and proper noun capitalization
  normalized = normalized
    .replace(/\blima\s+abad\b/gi, '5 Abad')
    .replace(/\b5\s+abad\b/gi, '5 Abad')
    .replace(/\bfive\s+centuries\b/gi, '5 Centuries')
    .replace(/\b5\s+centuries\b/gi, '5 Centuries')
    .replace(/\bjakarta\b/gi, 'Jakarta')
    .replace(/\bindonesia\b/gi, 'Indonesia')
    .replace(/\bbetawi\b/gi, 'Betawi');

  // Ensure first alphabetical character at start of sentence (when starting with a word) is capitalized
  normalized = normalized.replace(
    /(^\s*[^A-Za-z0-9À-ÖØ-öø-ÿ]*|[.!?]\s+[^A-Za-z0-9À-ÖØ-öø-ÿ]*)([a-zà-öø-ÿ])/g,
    (_m, prefix: string, ch: string) => `${prefix}${ch.toUpperCase()}`,
  );

  // Block all-lowercase strings even if starting with a numeral
  const postLetters = normalized.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (postLetters.length > 0 && postLetters === postLetters.toLowerCase()) {
    normalized = normalized.replace(/[a-zà-öø-ÿ]/, (ch) => ch.toUpperCase());
  }

  return normalized;
}

// ============================================================================
// OFFICIAL CAMPAIGN PRESET PHOTO GALLERY (Shared across both template families)
// ============================================================================

export type PresetPhotoId =
  | 'ojol-warga'
  | 'petugas-mrt'
  | 'ikon-betawi'
  | 'kota-tua-siang'
  | 'bundaran-hi-malam';

export interface PresetPhoto {
  id: PresetPhotoId;
  title: string;
  category: string;
  alt: string;
  src: string;
}

export const PRESET_PHOTOS: PresetPhoto[] = [
  {
    id: 'ojol-warga',
    title: 'Pengemudi Ojol',
    category: 'Potret warga',
    alt: 'Potret pengemudi ojek daring Jakarta tersenyum ramah mengenakan jaket hijau',
    src: new URL('./assets/images/preset_ojol_warga_1797077297418.jpg', import.meta.url).href,
  },
  {
    id: 'petugas-mrt',
    title: 'Petugas Stasiun',
    category: 'Layanan publik',
    alt: 'Potret petugas transportasi publik Jakarta berseragam rapi di peron stasiun',
    src: new URL('./assets/images/preset_petugas_mrt_1797077300599.jpg', import.meta.url).href,
  },
  {
    id: 'ikon-betawi',
    title: 'Ondel-ondel Betawi',
    category: 'Ikon budaya',
    alt: 'Figur budaya Ondel-ondel Betawi khas Jakarta dengan ornamen warna cerah',
    src: new URL('./assets/images/preset_ikon_betawi_1797077300520.jpg', import.meta.url).href,
  },
  {
    id: 'kota-tua-siang',
    title: 'Kota Tua Siang',
    category: 'Latar terang',
    alt: 'Suasana pelataran Museum Fatahillah Kota Tua Jakarta di bawah langit siang cerah',
    src: new URL('./assets/images/preset_kota_tua_siang_1797077300111.jpg', import.meta.url).href,
  },
  {
    id: 'bundaran-hi-malam',
    title: 'Bundaran HI Malam',
    category: 'Latar gelap',
    alt: 'Panorama malam Bundaran HI dan gedung pencakar langit Jakarta dengan kembang api',
    src: new URL('./assets/images/preset_bundaran_hi_malam_1797077300870.jpg', import.meta.url).href,
  },
];

// ============================================================================
// PROFESSIONAL PHOTO COLOR GRADING PRESETS (Shared across both template families)
// ============================================================================

export type PhotoFilterId =
  | 'normal'
  | 'monochrome'
  | 'warm-vintage'
  | 'high-contrast'
  | 'cool-cinema'
  | 'vibrant-street';

export interface PhotoFilterOption {
  id: PhotoFilterId;
  label: string;
  subtitle: string;
  previewFilterClass: string;
  tonePreviewClasses: [string, string, string];
}

export const PHOTO_FILTERS: PhotoFilterOption[] = [
  {
    id: 'normal',
    label: 'Asli',
    subtitle: 'Warna natural',
    previewFilterClass: '',
    tonePreviewClasses: ['bg-neutral-700', 'bg-sky-500', 'bg-amber-300'],
  },
  {
    id: 'monochrome',
    label: 'Monokrom',
    subtitle: 'Hitam putih',
    previewFilterClass: 'grayscale contrast-125',
    tonePreviewClasses: ['bg-neutral-950', 'bg-neutral-500', 'bg-neutral-100'],
  },
  {
    id: 'warm-vintage',
    label: 'Warm Vintage',
    subtitle: 'Analog hangat',
    previewFilterClass: 'sepia-[.38] contrast-[.96] brightness-105 saturate-[.86]',
    tonePreviewClasses: ['bg-[#3A2B22]', 'bg-[#B98552]', 'bg-[#F4DFC0]'],
  },
  {
    id: 'high-contrast',
    label: 'Kontras Tinggi',
    subtitle: 'Tajam & tegas',
    previewFilterClass: 'contrast-[1.32] saturate-110',
    tonePreviewClasses: ['bg-[#090D16]', 'bg-[#1D6FDB]', 'bg-[#FFF5D6]'],
  },
  {
    id: 'cool-cinema',
    label: 'Sinema Sejuk',
    subtitle: 'Teal & editorial',
    previewFilterClass: 'saturate-[.88] contrast-115 -hue-rotate-6',
    tonePreviewClasses: ['bg-[#102A38]', 'bg-[#3C7A89]', 'bg-[#EAE4D7]'],
  },
  {
    id: 'vibrant-street',
    label: 'Vibrant',
    subtitle: 'Cerah & hidup',
    previewFilterClass: 'saturate-[1.3] contrast-105 brightness-105',
    tonePreviewClasses: ['bg-[#16324F]', 'bg-[#05D1A8]', 'bg-[#F8CC00]'],
  },
];


