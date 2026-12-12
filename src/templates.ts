export type PaletteKey = 'red' | 'blue' | 'green' | 'ink' | 'purple' | 'yellow' | 'white';

export const PALETTE: Record<PaletteKey, string> = {
  red: '#FC482E',
  blue: '#139BFA',
  green: '#05D1A8',
  ink: '#0C121D',
  purple: '#9777C9',
  yellow: '#F7CC00',
  white: '#FFFFFF',
};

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

export const LAYOUTS: LayoutTemplate[] = [
  {
    id: 'L1',
    name: 'Lanskap Foto Kiri',
    description: '1920 × 1080 · 16:9',
    width: 1920,
    height: 1080,
    isSingleBackground: false,
    blockDownloadOverLimit: true,
    photoPanel: { x: 0, y: 0, w: 956, h: 1080 },
    quotePanel: { x: 956, y: 0, w: 964, h: 1080 },
    resonance: { cx: 1455, cy: 539, width: 1156 },
    circle: { cx: 470, cy: 548, r: 366 },
    crest: { x: 40, y: 36, w: 84, h: 95 },
    abad: { x: 1700, y: 40, w: 180, h: 104 },
    openQuote: { x: 1060, y: 190, w: 150, h: 113 },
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
    isSingleBackground: false,
    blockDownloadOverLimit: true,
    quotePanel: { x: 0, y: 0, w: 964, h: 1080 },
    photoPanel: { x: 964, y: 0, w: 956, h: 1080 },
    resonance: { cx: 495, cy: 539, width: 1156 },
    circle: { cx: 1442, cy: 548, r: 366 },
    crest: { x: 40, y: 36, w: 84, h: 95 },
    abad: { x: 1700, y: 40, w: 180, h: 104 },
    openQuote: { x: 104, y: 190, w: 150, h: 113 },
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
    isSingleBackground: true,
    blockDownloadOverLimit: true,
    photoPanel: { x: 0, y: 0, w: 1080, h: 1350 },
    quotePanel: { x: 0, y: 0, w: 1080, h: 1350 },
    resonance: { cx: 552, cy: 595, width: 1445 },
    circle: { cx: 540, cy: 470, r: 330 },
    crest: { x: 52, y: 60, w: 68, h: 77 },
    abad: { x: 880, y: 60, w: 148, h: 85 },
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
    isSingleBackground: true,
    blockDownloadOverLimit: false,
    photoPanel: { x: 0, y: 0, w: 1080, h: 1920 },
    quotePanel: { x: 0, y: 0, w: 1080, h: 1920 },
    resonance: { cx: 554, cy: 968, width: 1819 },
    circle: { cx: 540, cy: 700, r: 480 },
    crest: { x: 52, y: 98, w: 74, h: 84 },
    abad: { x: 868, y: 100, w: 160, h: 92 },
    openQuote: { x: 124, y: 1250, w: 144, h: 108 },
    caption: { x: 128, y: 1380, w: 900, h: 300, maxSize: 84, minSize: 54 },
    dash: { x: 128, y: 1745, w: 54, h: 6 },
    sjLogo: { x: 202, y: 1726, w: 150, h: 72 },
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

export function getAbadLogoSrc(bgKey: PaletteKey): string {
  const contrast = getContrastTextKey(bgKey);
  return contrast === 'ink' ? LOGO_ASSETS.abadBlack : LOGO_ASSETS.abadWhite;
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
export const ABAD_HEADLINE_WEIGHT = 700;
export const ABAD_SUBHEADLINE_WEIGHT = 500;
export const ABAD_HEADLINE_LINE_HEIGHT = 1.0;
export const ABAD_SUBHEADLINE_LINE_HEIGHT = 1.25;
export const ABAD_HEADLINE_MAX_LINES = 3;
export const ABAD_MARGIN = 54;

export type AbadBgKey = 'white' | 'ink';
export type AbadHandColorKey = 'red' | 'yellow' | 'green' | 'blue' | 'purple';
export type AbadLogoLang = 'id' | 'en';
export type AbadLogoVariant = 'color' | 'white' | 'black';
export type AbadSizeId = 'feed' | 'story';
export type AbadTemplateId = 'H1' | 'H2' | 'H3';
export type AbadCropShapeId = 'bottomBand' | 'topBand';
export type AbadAllCropShapeId = 'bottomBand' | 'topBand' | 'rightBlock';

export const ABAD_BACKGROUNDS: { id: AbadBgKey; label: string; hex: string }[] = [
  { id: 'white', label: 'Putih', hex: PALETTE.white },
  { id: 'ink', label: 'Hitam (#0C121D)', hex: PALETTE.ink },
];

export const ABAD_HAND_COLORS: { id: AbadHandColorKey; label: string; hex: string }[] = [
  { id: 'red', label: 'Merah', hex: PALETTE.red },
  { id: 'yellow', label: 'Kuning', hex: PALETTE.yellow },
  { id: 'green', label: 'Hijau', hex: PALETTE.green },
  { id: 'blue', label: 'Biru', hex: PALETTE.blue },
  { id: 'purple', label: 'Ungu', hex: PALETTE.purple },
];

export const ABAD_LOGO_LANGUAGES: { id: AbadLogoLang; label: string }[] = [
  { id: 'id', label: 'Indonesia' },
  { id: 'en', label: 'English' },
];

export const ABAD_LOGO_MIN_WIDTH: Record<AbadLogoLang, number> = {
  id: 221,
  en: 260,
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
    description: 'Subjek dipotong otomatis di depan siluet tangan dengan efek pop-out di bagian atas.',
    requiresCutout: true,
    headlineRequired: false,
    allowsResonance: true,
  },
  {
    id: 'H2',
    name: 'Foto di dalam tangan',
    description: 'Foto penuh mengisi dan terpotong mengikuti bentuk siluet tangan.',
    requiresCutout: false,
    headlineRequired: false,
    allowsResonance: true,
  },
  {
    id: 'H3',
    name: 'Foto latar penuh',
    description: 'Foto memenuhi kanvas dengan satu bidang potong warna di atas atau di bawah.',
    requiresCutout: false,
    headlineRequired: true,
    allowsResonance: false,
  },
];

export interface AbadSizeSpec {
  id: AbadSizeId;
  name: string;
  description: string;
  aspectClass: string;
  width: number;
  height: number;
  margin: number;
  logo: { x: number; y: number; height: number };
  handBox: RectBox;
  headline: { x: number; y: number; w: number; maxSize: number; minSize: number };
  subheadline: { x: number; y: number; w: number; size: number };
}

export const ABAD_SIZES: Record<AbadSizeId, AbadSizeSpec> = {
  feed: {
    id: 'feed',
    name: 'Feed',
    description: '1080 × 1350 · 4:5',
    aspectClass: 'aspect-[4/5]',
    width: 1080,
    height: 1350,
    margin: ABAD_MARGIN,
    logo: { x: 54, y: 54, height: 186 },
    handBox: { x: 268, y: 310, w: 544, h: 660 },
    headline: { x: 74, y: 1040, w: 440, maxSize: 64, minSize: 44 },
    subheadline: { x: 560, y: 1150, w: 446, size: 24 },
  },
  story: {
    id: 'story',
    name: 'Story',
    description: '1080 × 1920 · 9:16',
    aspectClass: 'aspect-[9/16]',
    width: 1080,
    height: 1920,
    margin: ABAD_MARGIN,
    logo: { x: 54, y: 54, height: 181 },
    handBox: { x: 170, y: 490, w: 741, h: 900 },
    headline: { x: 74, y: 1580, w: 440, maxSize: 68, minSize: 48 },
    subheadline: { x: 560, y: 1700, w: 446, size: 26 },
  },
};

export const ABAD_SIZE_LIST: AbadSizeSpec[] = [ABAD_SIZES.feed, ABAD_SIZES.story];

export const ABAD_HAND_PATH = {
  viewBoxW: 823.5,
  viewBoxH: 1000,
  d: 'M656.3 2.2L656.3 333.4L586.4 0L424.3 30.9L491.3 368.5L345.6 52.7L201.2 118.4L334.3 426.2L132.2 154.5L0 245.2L305.3 717.4L67.5 643.6L12.9 775.5C12.9 775.5 217.3 890.9 237.1 900.5C325.1 942.6 399.1 990.4 499.1 998.8C506 999.4 512.9 999.7 519.7 999.8C522.2 999.9 524.8 1000 527.4 1000L527.5 1000C531.8 1000 536.1 999.9 540.3 999.7C542.6 999.6 544.9 999.5 547.2 999.4C547.6 999.4 548 999.3 548.5 999.3C709.3 990 823.5 875.4 823.5 744.3L823.5 2.2Z',
} as const;

export const ABAD_CROP_SHAPES: {
  viewBoxW: number;
  viewBoxH: number;
  shapes: Record<
    AbadAllCropShapeId,
    { id: AbadAllCropShapeId; label: string; anchor: 'top' | 'bottom'; d: string }
  >;
} = {
  viewBoxW: 1000,
  viewBoxH: 1411,
  shapes: {
    bottomBand: {
      id: 'bottomBand',
      label: 'Pita bawah',
      anchor: 'bottom',
      d: 'M-324 877L178 1094L-373 982L-433 1249L94 1356L-451 1383L-447 1645L107 1644L-437 1774L-387 2034L529 1879L261 2192L425 2362C425 2362 735 2126 762 2102C884 1996 1005 1915 1083 1769C1089 1759 1094 1748 1098 1738C1100 1734 1102 1730 1104 1726L1104 1726C1106 1720 1109 1713 1112 1707C1113 1703 1114 1699 1116 1696C1116 1695 1116 1695 1116 1694C1208 1443 1109 1195 910 1109C903 1106 -214 623 -214 623Z',
    },
    topBand: {
      id: 'topBand',
      label: 'Pita atas',
      anchor: 'top',
      d: 'M-12 -618L401 -393L-62 -532L-134 -308L308 -175L-161 -195L-177 30L297 73L-179 141L-156 368L640 307L386 554L513 712C513 712 797 535 822 517C934 435 1044 375 1123 256C1128 248 1133 239 1138 231C1140 228 1142 225 1144 221L1144 221C1147 216 1149 210 1152 205C1154 202 1155 199 1156 196C1157 196 1157 195 1157 195C1255 -13 1190 -233 1027 -322C1021 -326 102 -827 102 -827Z',
    },
    rightBlock: {
      id: 'rightBlock',
      label: 'Blok kanan',
      anchor: 'bottom',
      d: 'M626 372L626 1101L471 367L114 435L261 1136L-60 483L-379 627L-85 1305L-532 707L-824 907L-149 1946L-674 1784L-795 2074C-795 2074 -344 2328 -300 2349C-106 2442 58 2547 279 2566C294 2567 309 2568 324 2568C330 2568 335 2568 341 2568L341 2568C351 2568 360 2568 370 2568C375 2568 380 2567 385 2567C386 2567 387 2567 388 2567C743 2546 995 2294 995 2005C995 1995 995 372 995 372Z',
    },
  },
};

export const ABAD_H3_CROP_OPTIONS: { id: AbadCropShapeId; label: string }[] = [
  { id: 'bottomBand', label: 'Pita bawah' },
  { id: 'topBand', label: 'Pita atas' },
];

export const ABAD_H1_CUTOUT_HEIGHT_RATIO = 0.95;
export const ABAD_H1_CLIP_SPLIT_RATIO = 0.55;

export const ABAD_RESONANCE = {
  count: 5,
  baseOffsetPx: 42,
  baseCanvasWidth: 1080,
  strokePx: 2,
  inkBrightness: 0.45,
} as const;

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

export function scaleHexBrightness(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function getAbadResonanceHex(handColor: AbadHandColorKey, bg: AbadBgKey): string {
  const baseHex = PALETTE[handColor];
  if (bg === 'white') {
    return baseHex;
  }
  return scaleHexBrightness(baseHex, ABAD_RESONANCE.inkBrightness);
}

export function toAbadSentenceCase(raw: string): string {
  const trimmed = raw.replace(/[ \t]+/g, ' ').trim();
  if (!trimmed) return '';

  // Never allow ALL-CAPS headlines: if alphabetical chars (len > 3) are all uppercase, convert to sentence case
  const lettersOnly = trimmed.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  let normalized = trimmed;
  if (lettersOnly.length > 3 && lettersOnly === lettersOnly.toUpperCase()) {
    normalized = trimmed.toLowerCase().replace(/\bjakarta\b/gi, 'Jakarta');
  }

  // Ensure first alphabetical character at start of text (or after sentence-ending punctuation) is capitalized
  return normalized.replace(/(^\s*[^A-Za-zÀ-ÖØ-öø-ÿ]*|[.!?]\s+)([a-zà-öø-ÿ])/g, (_m, prefix: string, ch: string) => {
    return `${prefix}${ch.toUpperCase()}`;
  });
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
    tonePreviewClasses: ['bg-[#16324F]', 'bg-[#05D1A8]', 'bg-[#F7CC00]'],
  },
];


