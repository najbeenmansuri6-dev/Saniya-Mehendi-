export const BRAND = {
  name: 'SANIYA MEHENDI ART',
  shortName: 'SANIYA MEHENDI ART',
  location: 'AHMEDABAD, SARKHEJ, GUJARAT, INDIA.',
  locationShort: 'AHMEDABAD, SARKHEJ, GUJARAT.',
  whatsappDisplay: '+91 91065 53624',
  whatsappUrl: 'https://wa.me/919106553624',
  instagramHandle: '@saniya.mehndi.art',
  instagramUrl: 'https://www.instagram.com/saniya.mehndi.art?bqrl=Y3hkMzJ2bmhlMHFm',
};

export type MediaKey =
  | 'bridalFull'
  | 'arabicFlow'
  | 'arabicBackhand'
  | 'traditionalRajasthani'
  | 'minimalBack'
  | 'engagementHands'
  | 'feetBridal';

export const MEHENDI_MEDIA: Record<MediaKey, string> = {
  bridalFull: '/src/assets/images/mehendi_bridal_full_1798028242742.jpg',
  arabicFlow: '/src/assets/images/mehendi_arabic_flow_1798028242640.jpg',
  arabicBackhand: '/src/assets/images/mehendi_arabic_backhand_1798029232397.jpg',
  traditionalRajasthani: '/src/assets/images/mehendi_traditional_rajasthani_1798028242169.jpg',
  minimalBack: '/src/assets/images/mehendi_minimal_back_1798028243948.jpg',
  engagementHands: '/src/assets/images/mehendi_engagement_hands_1798028243620.jpg',
  feetBridal: '/src/assets/images/mehendi_feet_bridal_1798028245808.jpg',
};

export type DesignFamily = 'bridal' | 'arabic' | 'traditional' | 'minimal' | 'engagement' | 'festive';
export type FilterFamily = 'all' | 'bridal' | 'arabic';

export const GALLERY_FILTERS = [
  'ALL DESIGNS',
  'BRIDAL',
  'ARABIC',
  'TRADITIONAL',
  'MINIMAL',
  'ENGAGEMENT',
  'FRONT HAND',
  'BACK HAND',
  'FULL HAND',
  'FEET MEHENDI',
] as const;

export type GalleryFilterLabel = (typeof GALLERY_FILTERS)[number];

export const ADMIN_GALLERY_CATEGORIES = [
  'Bridal Mehendi',
  'Arabic Mehendi',
  'Traditional Mehendi',
  'Minimal Mehendi',
  'Engagement Mehendi',
  'Front Hand',
  'Back Hand',
  'Full Hand',
  'Feet Mehendi',
] as const;

export interface GalleryApiItem {
  id: string;
  seed_key?: string | null;
  image_name: string;
  image_url: string;
  back_url: string;
  category: string;
  tags: string[];
  description: string;
  zoom: number;
  x: number;
  y: number;
  back_zoom: number;
  back_x: number;
  back_y: number;
  is_uploaded: boolean;
  storage_provider?: string;
  created_at: string;
}

function categoryToFamily(category: string): DesignFamily {
  const c = category.toLowerCase();
  if (c.includes('arabic')) return 'arabic';
  if (c.includes('traditional')) return 'traditional';
  if (c.includes('minimal')) return 'minimal';
  if (c.includes('engagement')) return 'engagement';
  if (c.includes('feet')) return 'festive';
  return 'bridal';
}

function wrapDescriptionLines(text: string): string[] {
  const clean = (text || 'Handcrafted Mehendi design by Saniya Mehendi Art.').trim().toUpperCase();
  if (clean.length <= 32) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= 28) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function getDesignDescription(design: DesignDef): string {
  const raw = (design.description ?? '').trim();
  if (raw) return raw;
  const joined = design.copy.join(' ').trim();
  if (!joined) return 'Handcrafted Mehendi design by Saniya Mehendi Art.';
  const lower = joined.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function mapGalleryApiToDesigns(items: GalleryApiItem[]): DesignDef[] {
  let nextUploadedId = 100;
  return items.map((item) => {
    const seedMatch = item.seed_key ? /^seed-(\d+)$/.exec(item.seed_key) : null;
    const legacyMatch = /^design-(\d+)$/.exec(item.id);
    const id = seedMatch ? Number(seedMatch[1]) : legacyMatch ? Number(legacyMatch[1]) : nextUploadedId++;
    const tags = Array.isArray(item.tags) && item.tags.length > 0 ? item.tags : ['BRIDAL'];
    return {
      id,
      name: (item.image_name || 'MEHENDI DESIGN').toUpperCase(),
      family: categoryToFamily(item.category),
      label: `${(item.category || 'MEHENDI').toUpperCase().replace(' MEHENDI', '')} · ${tags[tags.length - 1] ?? 'HANDCRAFTED'}`,
      tags,
      placements: tags.slice(0, 3),
      copy: wrapDescriptionLines(item.description),
      description: (item.description || 'Handcrafted Mehendi design by Saniya Mehendi Art.').trim(),
      frontUrl: item.image_url,
      backUrl: item.back_url || item.image_url,
      zoom: typeof item.zoom === 'number' ? item.zoom : 1.04,
      x: typeof item.x === 'number' ? item.x : 0,
      y: typeof item.y === 'number' ? item.y : 0,
      backZoom: typeof item.back_zoom === 'number' ? item.back_zoom : 1.85,
      backX: typeof item.back_x === 'number' ? item.back_x : 0,
      backY: typeof item.back_y === 'number' ? item.back_y : 0,
      isUserAdded: Boolean(item.is_uploaded),
    };
  });
}

export interface CategoryDef {
  id: string;
  word: string;
  shortTag: string;
  left: number;
  right: number;
  familyFilter: FilterFamily;
  galleryTag: GalleryFilterLabel;
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'bridal',
    word: 'BRIDAL MEHENDI',
    shortTag: 'BRIDAL',
    left: 0,
    right: 2,
    familyFilter: 'bridal',
    galleryTag: 'BRIDAL',
  },
  {
    id: 'arabic',
    word: 'ARABIC MEHENDI',
    shortTag: 'ARABIC',
    left: 1,
    right: 7,
    familyFilter: 'arabic',
    galleryTag: 'ARABIC',
  },
  {
    id: 'traditional',
    word: 'TRADITIONAL MEHENDI',
    shortTag: 'TRADITIONAL',
    left: 2,
    right: 6,
    familyFilter: 'all',
    galleryTag: 'TRADITIONAL',
  },
  {
    id: 'minimal',
    word: 'MINIMAL MEHENDI',
    shortTag: 'MINIMAL',
    left: 3,
    right: 9,
    familyFilter: 'all',
    galleryTag: 'MINIMAL',
  },
  {
    id: 'engagement',
    word: 'ENGAGEMENT MEHENDI',
    shortTag: 'ENGAGEMENT',
    left: 4,
    right: 8,
    familyFilter: 'all',
    galleryTag: 'ENGAGEMENT',
  },
  {
    id: 'festive',
    word: 'FESTIVE MEHENDI',
    shortTag: 'FESTIVE',
    left: 5,
    right: 10,
    familyFilter: 'all',
    galleryTag: 'FEET MEHENDI',
  },
];

export const START_CATEGORY_INDEX = 0; // BRIDAL MEHENDI

export interface DesignDef {
  id: number;
  name: string;
  family: DesignFamily;
  label: string; // short label displayed under oval (never a price)
  tags: string[]; // matches GALLERY_FILTERS labels
  placements: string[];
  copy: string[];
  description?: string;
  frontUrl: string;
  backUrl: string;
  zoom: number;
  x: number;
  y: number;
  backZoom: number;
  backX: number;
  backY: number;
  isUserAdded?: boolean;
}

export const BASE_DESIGNS: DesignDef[] = [
  {
    id: 0,
    name: 'ROYAL DULHAN FULL HAND',
    family: 'bridal',
    label: 'BRIDAL · FULL HAND',
    tags: ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'],
    placements: ['FRONT HAND', 'FULL HAND', 'BRIDAL'],
    copy: [
      'INTRICATE DULHAN PORTRAITURE',
      'FRAMED BY LOTUS MANDALAS,',
      'FINE JALI LATTICEWORK AND',
      'SYMMETRICAL PEACOCK MOTIFS.',
    ],
    frontUrl: MEHENDI_MEDIA.bridalFull,
    backUrl: MEHENDI_MEDIA.bridalFull,
    zoom: 1.06,
    x: 0,
    y: 0.02,
    backZoom: 1.85,
    backX: 0,
    backY: -0.06,
  },
  {
    id: 1,
    name: 'ARABIC LOTUS TRAIL',
    family: 'arabic',
    label: 'ARABIC · FRONT HAND',
    tags: ['ARABIC', 'FRONT HAND'],
    placements: ['FRONT HAND', 'ARABIC'],
    copy: [
      'BOLD SHADED LOTUS PETALS',
      'FLOWING DIAGONALLY ACROSS',
      'THE PALM AND WRIST WITH',
      'GRACEFUL NEGATIVE SPACE.',
    ],
    frontUrl: MEHENDI_MEDIA.arabicFlow,
    backUrl: MEHENDI_MEDIA.arabicFlow,
    zoom: 1.04,
    x: 0,
    y: 0.01,
    backZoom: 1.9,
    backX: 0.05,
    backY: 0.14,
  },
  {
    id: 2,
    name: 'RAJASTHANI JALI BRIDAL',
    family: 'traditional',
    label: 'TRADITIONAL · FULL HAND',
    tags: ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'],
    placements: ['FRONT HAND', 'FULL HAND', 'TRADITIONAL'],
    copy: [
      'HERITAGE RAJASTHANI PALMS',
      'WOVEN WITH FINE JALI GRIDS,',
      'ROYAL ELEPHANT BORDERS AND',
      'TEMPLE ARCHED CUFFS.',
    ],
    frontUrl: MEHENDI_MEDIA.traditionalRajasthani,
    backUrl: MEHENDI_MEDIA.traditionalRajasthani,
    zoom: 1.06,
    x: 0,
    y: 0.02,
    backZoom: 1.95,
    backX: 0,
    backY: -0.08,
  },
  {
    id: 3,
    name: 'MINIMAL BOTANICAL VINE',
    family: 'minimal',
    label: 'MINIMAL · BACK HAND',
    tags: ['MINIMAL', 'BACK HAND'],
    placements: ['BACK HAND', 'MINIMAL'],
    copy: [
      'A SLENDER LEAFING VINE',
      'SWEEPING DOWN THE WRIST',
      'WITH A DELICATE CRESCENT',
      'AND AIRY FINGER DOTWORK.',
    ],
    frontUrl: MEHENDI_MEDIA.minimalBack,
    backUrl: MEHENDI_MEDIA.minimalBack,
    zoom: 1.06,
    x: 0,
    y: 0.0,
    backZoom: 1.85,
    backX: 0.04,
    backY: 0.1,
  },
  {
    id: 4,
    name: 'ENGAGEMENT LOTUS CUFFS',
    family: 'engagement',
    label: 'ENGAGEMENT · BACK HAND',
    tags: ['ENGAGEMENT', 'BACK HAND', 'ARABIC'],
    placements: ['BACK HAND', 'ENGAGEMENT'],
    copy: [
      'SCALLOPED FLORAL CUFFS',
      'CENTERED AROUND SHADED',
      'LOTUS MEDALLIONS AND FINE',
      'LACEWORK FINGERTIPS.',
    ],
    frontUrl: MEHENDI_MEDIA.engagementHands,
    backUrl: MEHENDI_MEDIA.engagementHands,
    zoom: 1.08,
    x: 0,
    y: 0.0,
    backZoom: 1.92,
    backX: 0.08,
    backY: 0.06,
  },
  {
    id: 5,
    name: 'BRIDAL TEMPLE FEET',
    family: 'bridal',
    label: 'FEET MEHENDI · BRIDAL',
    tags: ['BRIDAL', 'TRADITIONAL', 'FEET MEHENDI'],
    placements: ['FEET MEHENDI', 'BRIDAL'],
    copy: [
      'SYMMETRICAL ANKLE DOMES',
      'PAIRED WITH PAISLEY ARCHES',
      'AND DELICATE FLORAL RINGS',
      'ACROSS BOTH BRIDAL FEET.',
    ],
    frontUrl: MEHENDI_MEDIA.feetBridal,
    backUrl: MEHENDI_MEDIA.feetBridal,
    zoom: 1.06,
    x: 0,
    y: 0.0,
    backZoom: 1.85,
    backX: 0.02,
    backY: 0.14,
  },
  {
    id: 6,
    name: 'PEACOCK MANDALA PALMS',
    family: 'traditional',
    label: 'TRADITIONAL · FRONT HAND',
    tags: ['TRADITIONAL', 'BRIDAL', 'FRONT HAND', 'FULL HAND'],
    placements: ['FRONT HAND', 'TRADITIONAL'],
    copy: [
      'TWIN ROYAL PEACOCKS SET',
      'BELOW INTRICATE CHECKS,',
      'FINISHED WITH HERITAGE',
      'ARCHES ALONG EACH WRIST.',
    ],
    frontUrl: MEHENDI_MEDIA.traditionalRajasthani,
    backUrl: MEHENDI_MEDIA.bridalFull,
    zoom: 1.38,
    x: 0,
    y: 0.18,
    backZoom: 1.5,
    backX: 0,
    backY: 0.18,
  },
  {
    id: 7,
    name: 'CRESCENT ARABIC FLOW',
    family: 'arabic',
    label: 'ARABIC · BACK HAND',
    tags: ['ARABIC', 'MINIMAL', 'BACK HAND'],
    placements: ['BACK HAND', 'ARABIC'],
    copy: [
      'MODERN ARABIC FLORALS',
      'SCULPTED WITH FINE LEAVES,',
      'DELICATE SHADING AND OPEN',
      'AIRY SPACE ON THE HAND.',
    ],
    frontUrl: MEHENDI_MEDIA.arabicBackhand,
    backUrl: MEHENDI_MEDIA.arabicBackhand,
    zoom: 1.08,
    x: 0.0,
    y: 0.02,
    backZoom: 1.85,
    backX: 0.04,
    backY: 0.06,
  },
  {
    id: 8,
    name: 'SAFFRON RING CEREMONY',
    family: 'engagement',
    label: 'ENGAGEMENT · FULL HAND',
    tags: ['ENGAGEMENT', 'BRIDAL', 'BACK HAND', 'FULL HAND'],
    placements: ['BACK HAND', 'FULL HAND'],
    copy: [
      'DESIGNED TO FRAME YOUR',
      'ENGAGEMENT RING WITH FINE',
      'PETAL MEDALLIONS AND',
      'LACEWORK WRIST BANDS.',
    ],
    frontUrl: MEHENDI_MEDIA.engagementHands,
    backUrl: MEHENDI_MEDIA.engagementHands,
    zoom: 1.4,
    x: 0.06,
    y: -0.1,
    backZoom: 1.85,
    backX: -0.06,
    backY: 0.12,
  },
  {
    id: 9,
    name: 'DAINTY FINGER CRESCENT',
    family: 'minimal',
    label: 'MINIMAL · BACK HAND',
    tags: ['MINIMAL', 'BACK HAND'],
    placements: ['BACK HAND', 'MINIMAL'],
    copy: [
      'SUBTLE MODERN BOTANICALS',
      'FOR INTIMATE CELEBRATIONS,',
      'SANGEET NIGHTS AND QUIET',
      'FESTIVE GATHERINGS.',
    ],
    frontUrl: MEHENDI_MEDIA.minimalBack,
    backUrl: MEHENDI_MEDIA.minimalBack,
    zoom: 1.45,
    x: 0.0,
    y: -0.22,
    backZoom: 1.12,
    backX: 0,
    backY: 0.02,
  },
  {
    id: 10,
    name: 'PAYAL ANKLE ADORNMENT',
    family: 'festive',
    label: 'FEET MEHENDI · FESTIVE',
    tags: ['FEET MEHENDI', 'TRADITIONAL'],
    placements: ['FEET MEHENDI', 'FESTIVE'],
    copy: [
      'ORNATE ANKLET-INSPIRED',
      'BORDERS WITH FINE DOTTING',
      'AND GEOMETRIC TEMPLE',
      'PATTERNS FOR CELEBRATIONS.',
    ],
    frontUrl: MEHENDI_MEDIA.feetBridal,
    backUrl: MEHENDI_MEDIA.feetBridal,
    zoom: 1.48,
    x: 0.04,
    y: 0.22,
    backZoom: 1.48,
    backX: -0.02,
    backY: -0.22,
  },
  {
    id: 11,
    name: 'DULHAN STORY FOREARMS',
    family: 'bridal',
    label: 'BRIDAL · FULL HAND',
    tags: ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'],
    placements: ['FULL HAND', 'BRIDAL'],
    copy: [
      'CUSTOM WEDDING STORYLINE',
      'BLENDING BRIDE AND GROOM',
      'FIGURINES WITH DELICATE',
      'LOTUS WRIST BORDERS.',
    ],
    frontUrl: MEHENDI_MEDIA.bridalFull,
    backUrl: MEHENDI_MEDIA.traditionalRajasthani,
    zoom: 1.5,
    x: 0,
    y: -0.18,
    backZoom: 1.5,
    backX: 0,
    backY: -0.12,
  },
];

// Five signature quick-switch ovals on the Design Detail view
export const SMALL_OVAL_IDS = [0, 1, 2, 3, 4];

// Sample review placeholders (clearly marked as editable placeholders per instructions)
export interface ReviewDef {
  id: string;
  name: string;
  rating: number;
  text: string;
  eventType: string;
  isPlaceholder?: boolean;
}

export const DEFAULT_REVIEWS: ReviewDef[] = [
  {
    id: 'sample-1',
    name: 'CLIENT NAME — PLACEHOLDER',
    rating: 5,
    text: 'Sample review slot for a bridal Mehendi client. Replace this placeholder text with a genuine client review once received.',
    eventType: 'BRIDAL MEHENDI · SAMPLE',
    isPlaceholder: true,
  },
  {
    id: 'sample-2',
    name: 'CLIENT NAME — PLACEHOLDER',
    rating: 5,
    text: 'Sample review slot for an engagement or Arabic Mehendi client. Use the Add Review button below to add real feedback.',
    eventType: 'ENGAGEMENT MEHENDI · SAMPLE',
    isPlaceholder: true,
  },
  {
    id: 'sample-3',
    name: 'CLIENT NAME — PLACEHOLDER',
    rating: 5,
    text: 'Sample review slot for a festive or traditional Mehendi client. All added reviews are saved in your browser.',
    eventType: 'FESTIVE MEHENDI · SAMPLE',
    isPlaceholder: true,
  },
];

// Local storage helpers so uploaded gallery images & reviews persist cleanly
const DESIGNS_STORAGE_KEY = 'saniya_mehendi_uploads_v1';
const REVIEWS_STORAGE_KEY = 'saniya_mehendi_reviews_v1';

export function loadUserDesigns(): DesignDef[] {
  try {
    const raw = window.localStorage.getItem(DESIGNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserDesigns(designs: DesignDef[]): void {
  try {
    window.localStorage.setItem(DESIGNS_STORAGE_KEY, JSON.stringify(designs));
  } catch {
    // Ignore quota errors
  }
}

export function loadUserReviews(): ReviewDef[] | null {
  try {
    const raw = window.localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveUserReviews(reviews: ReviewDef[]): void {
  try {
    window.localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(reviews));
  } catch {
    // Ignore quota errors
  }
}

// Wide scattered 12-slot table on 1440 x 848 frame: [x, y, w, h] (preserved verbatim)
export interface SlotSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
}

export const WIDE_SLOTS: SlotSpec[] = [
  { x: 245, y: 375, w: 280, h: 392, row: 0, col: 0 },
  { x: 1210, y: 615, w: 318, h: 446, row: 0, col: 3 },
  { x: 590, y: 545, w: 326, h: 456, row: 0, col: 1 },
  { x: 942, y: 420, w: 300, h: 416, row: 0, col: 2 },
  { x: 185, y: 805, w: 266, h: 372, row: 1, col: 0 },
  { x: 912, y: 1090, w: 298, h: 416, row: 1, col: 2 },
  { x: 558, y: 1175, w: 314, h: 438, row: 1, col: 1 },
  { x: 1222, y: 1220, w: 302, h: 422, row: 1, col: 3 },
  { x: 240, y: 1320, w: 318, h: 446, row: 2, col: 0 },
  { x: 895, y: 1585, w: 322, h: 448, row: 2, col: 2 },
  { x: 548, y: 1745, w: 296, h: 414, row: 2, col: 1 },
  { x: 1215, y: 1765, w: 312, h: 436, row: 2, col: 3 },
];

export const WIDE_SINGLE_SLOT: SlotSpec = { x: 720, y: 515, w: 380, h: 528, row: 0, col: 1 };

// Exact original cubic-bezier curves preserved verbatim
export const CURVES = {
  drop: [0.66, 0.02, 0.01, 0.98] as const,
  panel: [0.56, 0.18, 0.1, 0.69] as const,
  up: [0.63, 0.13, 0.01, 0.85] as const,
  slide: [0.66, 0, 0, 1] as const,
  name: [0.42, 0.08, 0.16, 1] as const,
  arc: [0.45, 0, 0, 1] as const,
  word: [0.2, 0.34, 0.3, 1] as const,
  pair: [0.72, 0, 0.12, 1] as const,
  soft: [0.4, 0.1, 0.1, 1] as const,
  gapClose: [0.5, 0.05, 0.6, 1] as const,
  rise: [0.45, 0.1, 0.1, 1] as const,
};

export function cssBezier(c: readonly [number, number, number, number]): string {
  return `cubic-bezier(${c[0]}, ${c[1]}, ${c[2]}, ${c[3]})`;
}

export function makeBezier(c: readonly [number, number, number, number]): (x: number) => number {
  const [x1, y1, x2, y2] = c;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const sampleDX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) return sampleY(t);
      const d = sampleDX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 12; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-6) break;
      if (err > 0) hi = t;
      else lo = t;
      t = (lo + hi) * 0.5;
    }
    return sampleY(t);
  };
}

// Exact coin-flip curves preserved verbatim
export function flipEaseIn(x: number): number {
  const c = Math.exp(-5.3);
  return (Math.exp(5.3 * (x - 1)) - c) / (1 - c);
}

export function flipEaseOut(x: number): number {
  return (1 - Math.exp(-6.4 * x)) / (1 - Math.exp(-6.4));
}

export function invFlipEaseIn(y: number): number {
  const c = Math.exp(-5.3);
  const v = Math.max(c, Math.min(1, y * (1 - c) + c));
  return 1 + Math.log(v) / 5.3;
}

export function invFlipEaseOut(y: number): number {
  const c = 1 - Math.exp(-6.4);
  const v = Math.max(1e-6, 1 - Math.max(0, Math.min(0.9999, y)) * c);
  return -Math.log(v) / 6.4;
}

export type LayoutMode = 'wide' | 'tablet' | 'phone';

export interface Metrics {
  mode: LayoutMode;
  W: number;
  H: number;
  u: number;
  X: number;
  sideMargin: number;
  hairlineInset: number;
  navY: number;
  navFontSize: number;
  navGap: number;
  navRight: number;
  filterBottomY: number;
  filterFontSize: number;
  filterBtnH: number;
  filterPadX: number;
  filterGap: number;
  catWordSize: number;
  catWordStep: number;
  catActiveY: number;
  prodLineY: number;
  prodTitleY: number;
  prodTitleSize: number;
  subFilterTop: number;
  subFilterSize: number;
  subFilterGap: number;
  uiFontSize: number;
  priceFontSize: number;
  priceOffset: number;
  ovalNameGap: number;
  ovalNameSize: number;
  ovalFamilySize: number;
  detailPathY: number;
  detailPathSize: number;
}

export function computeMetrics(W: number, H: number): Metrics {
  const ratio = W / Math.max(1, H);
  const mode: LayoutMode = ratio >= 1.12 ? 'wide' : W >= 600 ? 'tablet' : 'phone';
  const u = Math.min(W / 1440, H / 848);
  const X = W / 1440;

  if (mode === 'wide') {
    const sideMargin = 52 * X;
    return {
      mode,
      W,
      H,
      u,
      X,
      sideMargin,
      hairlineInset: 0.62 * sideMargin,
      navY: Math.max(22, 40 * u),
      navFontSize: Math.max(11, Math.min(15, 16 * u)),
      navGap: Math.max(16, 26 * u),
      navRight: 36 * X,
      filterBottomY: H * 0.0585,
      filterFontSize: Math.max(11, 16 * u),
      filterBtnH: Math.max(32, 42 * u),
      filterPadX: Math.max(18, 30 * u),
      filterGap: Math.max(10, 24 * u),
      // Sized so full category names like TRADITIONAL MEHENDI sit cleanly between both tall ovals
      catWordSize: Math.max(28, 48 * u),
      catWordStep: Math.max(42, 62 * u),
      catActiveY: H * 0.48,
      prodLineY: Math.max(82, 100 * u),
      prodTitleY: Math.max(50, 62 * u),
      prodTitleSize: Math.max(12, 20 * u),
      subFilterTop: Math.max(82, 100 * u) + 12 * u,
      subFilterSize: Math.max(11, 13 * u),
      subFilterGap: Math.max(16, 26 * u),
      uiFontSize: Math.max(12, 17 * u),
      priceFontSize: Math.max(11, 13 * u),
      priceOffset: 13 * u + 8,
      ovalNameGap: 17 * u,
      ovalNameSize: Math.max(13, 30 * u),
      ovalFamilySize: Math.max(11, 13 * u),
      detailPathY: Math.max(76, 92 * u),
      detailPathSize: Math.max(11, 14 * u),
    };
  }

  if (mode === 'tablet') {
    const sideMargin = 32;
    return {
      mode,
      W,
      H,
      u: Math.min(W / 768, H / 1024),
      X: W / 768,
      sideMargin,
      hairlineInset: 0.62 * sideMargin,
      navY: 36,
      navFontSize: 13,
      navGap: 18,
      navRight: sideMargin,
      filterBottomY: H * 0.0585,
      filterFontSize: 13,
      filterBtnH: 36,
      filterPadX: 20,
      filterGap: 14,
      catWordSize: Math.max(22, Math.min(34, 30 * (W / 768))),
      catWordStep: Math.max(36, Math.min(48, 44 * (W / 768))),
      catActiveY: H * 0.48,
      prodLineY: 104,
      prodTitleY: 68,
      prodTitleSize: 16,
      subFilterTop: 116,
      subFilterSize: 12,
      subFilterGap: 18,
      uiFontSize: 15,
      priceFontSize: 11,
      priceOffset: 16,
      ovalNameGap: 13,
      ovalNameSize: Math.max(16, Math.min(24, 21 * (W / 768))),
      ovalFamilySize: 11,
      detailPathY: 74,
      detailPathSize: 12,
    };
  }

  // Phone
  const sideMargin = 20;
  return {
    mode,
    W,
    H,
    u: Math.min(W / 390, H / 844),
    X: W / 390,
    sideMargin,
    hairlineInset: 0.62 * sideMargin,
    navY: 28,
    navFontSize: 12,
    navGap: 12,
    navRight: sideMargin,
    filterBottomY: H * 0.045,
    filterFontSize: 12,
    filterBtnH: 32,
    filterPadX: 16,
    filterGap: 8,
    catWordSize: Math.max(18, Math.min(26, 23 * (W / 390))),
    catWordStep: Math.max(30, Math.min(38, 34 * (W / 390))),
    catActiveY: H * 0.47,
    prodLineY: 84,
    prodTitleY: 56,
    prodTitleSize: 13,
    subFilterTop: 94,
    subFilterSize: 11,
    subFilterGap: 14,
    uiFontSize: 13,
    priceFontSize: 11,
    priceOffset: 14,
    ovalNameGap: 10,
    ovalNameSize: Math.max(12, Math.min(17, 15 * (W / 390))),
    ovalFamilySize: 11,
    detailPathY: 60,
    detailPathSize: 11,
  };
}

export function getOrderedDesignIds(categoryIndex: number, allDesigns: DesignDef[]): number[] {
  const cat = CATEGORIES[categoryIndex] ?? CATEGORIES[0];
  const ordered: number[] = [];
  const push = (id: number) => {
    if (allDesigns.some((d) => d.id === id) && !ordered.includes(id)) ordered.push(id);
  };
  push(cat.left);
  push(cat.right);
  allDesigns.forEach((d) => push(d.id));
  return ordered;
}

export function buildWhatsAppBookingUrl(fields: {
  bookingId?: string;
  name: string;
  phone: string;
  eventType: string;
  eventDate: string;
  location: string;
  preferredStyle: string;
  notes: string;
}): string {
  const lines = [
    'Hello Saniya Mehendi Art!',
    '',
    'I would like to book a Mehendi appointment.',
    '',
  ];
  if (fields.bookingId) lines.push(`Booking ID: ${fields.bookingId}`);
  lines.push(
    `Name: ${fields.name}`,
    `Phone: ${fields.phone}`,
    `Event Type: ${fields.eventType}`,
    `Event Date: ${fields.eventDate}`,
    `Location: ${fields.location}`,
    `Preferred Design: ${fields.preferredStyle}`,
    `Additional Requirements: ${fields.notes || 'None'}`,
    '',
    'Please share your availability and booking details.',
    '',
    'Thank you!'
  );

  return `${BRAND.whatsappUrl}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointer(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches && !window.matchMedia('(hover: none)').matches;
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia('(hover: none)').matches || window.matchMedia('(pointer: coarse)').matches);
}
