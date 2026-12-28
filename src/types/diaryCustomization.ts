export type PotShape = 'terracotta' | 'ceramic' | 'brass' | 'slate';
export type PlantSpecies = 'monstera' | 'succulent' | 'fern' | 'bonsai';
export type PlantSize = 'sm' | 'md' | 'lg';

export type CoverPattern = 'plain' | 'frame' | 'botanical' | 'constellation' | 'grid';
export type FoilStyle = 'brass' | 'silver' | 'rose' | 'blind';
export type SunRayLevel = 'off' | 'soft' | 'golden';
export type QualityTier = 'auto' | 'high' | 'smooth';

export type StickerIconId =
  | 'moon'
  | 'compass'
  | 'leaf'
  | 'star'
  | 'seal'
  | 'sun'
  | 'butterfly'
  | 'lotus'
  | 'heart'
  | 'sparkles'
  | 'stamp'
  | 'flower';

export interface CoverSticker {
  id: string;
  icon: StickerIconId;
  x: number; // normalized 0..1 on front cover
  y: number; // normalized 0..1 on front cover
  scale: number; // 0.6 .. 1.6
  rotation: number; // radians
  tint: string;
}

export interface BookmarkRibbon {
  id: string;
  color: string;
  offsetX: number; // slight lateral spread at bottom edge
  label: string;
}

export interface DiaryPageImage {
  id: string;
  pageId: string;
  side: 'left' | 'right';
  dataUrl: string; // compressed JPEG data URL
  x: number; // normalized 0..1 center
  y: number; // normalized 0..1 center
  width: number; // normalized 0.2..0.75 of page width
  rotation: number; // slight polaroid tilt in radians
  caption: string;
  kind?: 'photo' | 'pdf';
  pdfMeta?: {
    fileName: string;
    pageNumber: number;
    totalPages: number;
  };
}

export interface DiaryCoverConfig {
  color: string;
  title: string;
  subtitle: string;
  foil: FoilStyle;
  pattern: CoverPattern;
  stickers: CoverSticker[];
}

export interface DiaryPlantConfig {
  visible: boolean;
  shape: PotShape;
  potColor: string;
  species: PlantSpecies;
  size: PlantSize;
}

export interface DiaryCustomization {
  cover: DiaryCoverConfig;
  bookmarks: BookmarkRibbon[];
  plant: DiaryPlantConfig;
  sunRays: SunRayLevel;
  shadows: boolean;
  quality: QualityTier;
  images: DiaryPageImage[];
}

export const COVER_COLORS = [
  { name: 'Obsidian', hex: '#1B191B' },
  { name: 'Oxblood', hex: '#542026' },
  { name: 'Forest', hex: '#1E3A2F' },
  { name: 'Navy', hex: '#1B2840' },
  { name: 'Cognac', hex: '#6B3E26' },
  { name: 'Linen', hex: '#D8CEBC' },
];

export const POT_COLORS = [
  { name: 'Terracotta', hex: '#B56B4E' },
  { name: 'Ivory', hex: '#E6E0D4' },
  { name: 'Sage', hex: '#6E8F82' },
  { name: 'Obsidian', hex: '#252832' },
  { name: 'Rose', hex: '#C48B92' },
  { name: 'Cobalt', hex: '#2E4A73' },
];

export const BOOKMARK_COLORS = [
  { name: 'Oxblood', hex: '#7A232B' },
  { name: 'Gold', hex: '#C9A45C' },
  { name: 'Emerald', hex: '#2A6252' },
  { name: 'Sapphire', hex: '#2E4F87' },
  { name: 'Rose', hex: '#B86E7A' },
  { name: 'Ivory', hex: '#E7DFCF' },
];

export const STICKER_PALETTE: { id: StickerIconId; label: string; defaultTint: string }[] = [
  { id: 'moon', label: 'Moon', defaultTint: '#E9C97E' },
  { id: 'sun', label: 'Sunburst', defaultTint: '#F0B65F' },
  { id: 'star', label: 'Star', defaultTint: '#E6D08C' },
  { id: 'leaf', label: 'Fern', defaultTint: '#7AB596' },
  { id: 'lotus', label: 'Lotus', defaultTint: '#E2A3B0' },
  { id: 'flower', label: 'Blossom', defaultTint: '#E8B7A6' },
  { id: 'butterfly', label: 'Butterfly', defaultTint: '#8FAFD6' },
  { id: 'compass', label: 'Compass', defaultTint: '#C9A45C' },
  { id: 'seal', label: 'Wax Seal', defaultTint: '#A63A43' },
  { id: 'stamp', label: 'Stamp', defaultTint: '#D8CFC0' },
  { id: 'heart', label: 'Heart', defaultTint: '#D6707E' },
  { id: 'sparkles', label: 'Sparkles', defaultTint: '#E8DEC8' },
];

export const DEFAULT_DIARY_CUSTOMIZATION: DiaryCustomization = {
  cover: {
    color: '#1B191B',
    title: 'PLURALITY',
    subtitle: 'Personal Journal',
    foil: 'brass',
    pattern: 'frame',
    stickers: [
      { id: 'stk_moon_init', icon: 'moon', x: 0.5, y: 0.34, scale: 1.15, rotation: 0, tint: '#E9C97E' },
    ],
  },
  bookmarks: [
    { id: 'bm_1', color: '#7A232B', offsetX: 0.14, label: 'Crimson' },
    { id: 'bm_2', color: '#C9A45C', offsetX: -0.1, label: 'Brass' },
  ],
  plant: {
    visible: true,
    shape: 'terracotta',
    potColor: '#B56B4E',
    species: 'monstera',
    size: 'md',
  },
  sunRays: 'soft',
  shadows: true,
  quality: 'auto',
  images: [],
};

const STORAGE_KEY = 'plurality_diary_custom_v1';

export function loadDiaryCustomization(): DiaryCustomization {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DIARY_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<DiaryCustomization>;
    return {
      cover: {
        ...DEFAULT_DIARY_CUSTOMIZATION.cover,
        ...(parsed.cover || {}),
        stickers: Array.isArray(parsed.cover?.stickers)
          ? parsed.cover!.stickers
          : DEFAULT_DIARY_CUSTOMIZATION.cover.stickers,
      },
      bookmarks: Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks
        : DEFAULT_DIARY_CUSTOMIZATION.bookmarks,
      plant: {
        ...DEFAULT_DIARY_CUSTOMIZATION.plant,
        ...(parsed.plant || {}),
      },
      sunRays:
        parsed.sunRays === 'off' || parsed.sunRays === 'soft' || parsed.sunRays === 'golden'
          ? parsed.sunRays
          : 'soft',
      shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : true,
      quality:
        parsed.quality === 'auto' || parsed.quality === 'high' || parsed.quality === 'smooth'
          ? parsed.quality
          : 'auto',
      images: Array.isArray(parsed.images) ? parsed.images : [],
    };
  } catch {
    return DEFAULT_DIARY_CUSTOMIZATION;
  }
}

export function saveDiaryCustomization(custom: DiaryCustomization): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
    return true;
  } catch {
    return false;
  }
}

/** Compress an uploaded image client-side so it fits smoothly in localStorage and WebGL textures. */
export async function compressPageImage(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
