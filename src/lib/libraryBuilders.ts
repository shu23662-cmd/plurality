import * as THREE from 'three';
import {
  BookFoilStyle,
  DiaryPage,
  LibraryBook,
  NoteItem,
  ShelfItem,
} from '../types/plurality';
import { DiaryCoverConfig } from '../types/diaryCustomization';
import { createLeatherTexture, createWoodTexture } from './proceduralTextures';

export type LibraryBayId = 'all' | 'notes' | 'diary' | 'books' | 'table';

export const LIBRARY_CAMERA_PRESETS: Record<
  LibraryBayId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  all: { label: 'Grand Hall', pos: [0, 3.15, 7.6], target: [0, 2.05, -2.5] },
  notes: { label: 'Notes Wing', pos: [-4.4, 2.25, 0.9], target: [-4.5, 1.95, -3.7] },
  diary: { label: 'Diary Alcove', pos: [0, 1.75, 0.45], target: [0, 1.35, -3.7] },
  books: { label: 'Books Wing', pos: [4.4, 2.25, 0.9], target: [4.5, 1.95, -3.7] },
  table: { label: 'Reading Table', pos: [2.65, 2.05, 3.35], target: [0, 0.85, 0.85] },
};

export const ARCHIVE_COVER_SWATCHES = [
  { name: 'Oxblood', hex: '#4E1E24' },
  { name: 'Forest', hex: '#1F3A2E' },
  { name: 'Slate Navy', hex: '#1E2D45' },
  { name: 'Mahogany', hex: '#5A301F' },
  { name: 'Deep Plum', hex: '#3B2038' },
  { name: 'Antique Teal', hex: '#1D3E42' },
  { name: 'Charcoal', hex: '#22242A' },
  { name: 'Parchment', hex: '#C8BA9E' },
];

const NOTE_PALETTE = [
  '#4E1E24',
  '#1F3A2E',
  '#1E2D45',
  '#5A301F',
  '#3B2038',
  '#1D3E42',
  '#3E2C1E',
  '#2E3548',
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function foilColorHex(foil: BookFoilStyle): string {
  switch (foil) {
    case 'silver':
      return '#D6DCE3';
    case 'rose':
      return '#DF9E96';
    case 'blind':
      return '#17120F';
    default:
      return '#DFC079';
  }
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 155;
}

function formatShortDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Recent';
  }
}

function stripExcerpt(raw: string, maxLen = 180): string {
  const cleaned = raw
    .replace(/[#*_`>~]/g, '')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Open this volume to begin writing.';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen).trim()}…` : cleaned;
}

export function buildUnifiedShelfItems(
  notes: NoteItem[],
  diaryPages: DiaryPage[],
  books: LibraryBook[],
  diaryCover: DiaryCoverConfig,
): ShelfItem[] {
  const items: ShelfItem[] = [];

  // 1. Notes grouped by folder
  const sortedNotes = [...notes].sort((a, b) => {
    const fc = a.folder.localeCompare(b.folder);
    return fc !== 0 ? fc : a.title.localeCompare(b.title);
  });
  sortedNotes.forEach((n) => {
    const h = hashString(n.id);
    const words = n.content.trim() ? n.content.trim().split(/\s+/).length : 0;
    const thickness = Math.min(0.115, Math.max(0.056, 0.056 + Math.min(words, 900) / 15000));
    const height = 0.43 + (h % 7) * 0.015;
    const foils: BookFoilStyle[] = ['brass', 'silver', 'rose'];
    items.push({
      id: `shelf_note_${n.id}`,
      kind: 'note',
      refId: n.id,
      title: n.title,
      subtitle: n.folder || 'Inbox',
      shelfLabel: n.folder || 'Inbox',
      excerpt: stripExcerpt(n.content),
      coverColor: NOTE_PALETTE[h % NOTE_PALETTE.length],
      foilStyle: foils[h % foils.length],
      metaPrimary: `Note · ${n.folder || 'Inbox'}`,
      metaSecondary: `${words} words · ${formatShortDate(n.updatedAtMs)}`,
      thickness,
      height,
      updatedAtMs: n.updatedAtMs,
      noteFolder: n.folder || 'Inbox',
    });
  });

  // 2. Diary spreads grouped into leather-bound volumes (up to 24 spreads per volume)
  const sortedPages = [...diaryPages].sort((a, b) => a.pageNumber - b.pageNumber);
  if (sortedPages.length === 0) {
    items.push({
      id: 'shelf_diary_empty',
      kind: 'diary',
      refId: '',
      title: diaryCover.title || 'Personal Journal',
      subtitle: diaryCover.subtitle || '3D Diary Volume',
      shelfLabel: 'Personal Diary',
      excerpt: 'Your leather-bound 3D Diary awaits its first entry. Open the Diary Studio to start writing.',
      coverColor: diaryCover.color || '#1B191B',
      foilStyle: diaryCover.foil || 'brass',
      metaPrimary: '3D Diary Volume',
      metaSecondary: 'Ready for first entry',
      thickness: 0.11,
      height: 0.52,
      updatedAtMs: Date.now(),
    });
  } else {
    const chunkSize = 24;
    const numVols = Math.ceil(sortedPages.length / chunkSize);
    for (let v = 0; v < numVols; v++) {
      const slice = sortedPages.slice(v * chunkSize, (v + 1) * chunkSize);
      const first = slice[0];
      const last = slice[slice.length - 1];
      const latestMs = Math.max(...slice.map((p) => p.updatedAtMs));
      const preview = slice
        .map((p) => p.leftText || p.rightText || p.title)
        .find((t) => t.trim().length > 0) || '';
      const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][v] || String(v + 1);
      items.push({
        id: `shelf_diary_vol_${v + 1}`,
        kind: 'diary',
        refId: first.id,
        title: numVols === 1 ? diaryCover.title || 'Personal Journal' : `${diaryCover.title || 'Personal Journal'} — Vol. ${roman}`,
        subtitle: diaryCover.subtitle || `Spreads ${first.pageNumber}–${last.pageNumber}`,
        shelfLabel: 'Personal Diary',
        excerpt: stripExcerpt(preview),
        coverColor: diaryCover.color || '#1B191B',
        foilStyle: diaryCover.foil || 'brass',
        metaPrimary: `3D Diary · Vol. ${roman}`,
        metaSecondary: `${slice.length} spread${slice.length === 1 ? '' : 's'} · ${formatShortDate(latestMs)}`,
        thickness: Math.min(0.16, 0.088 + slice.length * 0.004),
        height: 0.53,
        updatedAtMs: latestMs,
        diaryPageId: first.id,
      });
    }
  }

  // 3. Multi-chapter Authored Books
  const sortedBooks = [...books].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  sortedBooks.forEach((b) => {
    const thickness = Math.min(0.145, Math.max(0.075, 0.072 + b.chapterCount * 0.008));
    items.push({
      id: `shelf_book_${b.id}`,
      kind: 'book',
      refId: b.id,
      title: b.title,
      subtitle: b.subtitle || b.author || b.shelf,
      shelfLabel: b.shelf || 'Original Works',
      excerpt: b.synopsis?.trim()
        ? stripExcerpt(b.synopsis, 210)
        : `A multi-chapter hardcover manuscript on the ${b.shelf || 'Original Works'} shelf.`,
      coverColor: b.coverColor || '#4E1E24',
      foilStyle: b.foilStyle || 'brass',
      metaPrimary: `Book · ${b.shelf || 'Original Works'}`,
      metaSecondary: `${b.chapterCount} chapter${b.chapterCount === 1 ? '' : 's'} · ${formatShortDate(b.updatedAtMs)}`,
      thickness,
      height: 0.5,
      updatedAtMs: b.updatedAtMs,
      chapterCount: b.chapterCount,
    });
  });

  return items;
}

export interface BookPlacement {
  item: ShelfItem;
  bay: 'notes' | 'diary' | 'books';
  pos: THREE.Vector3; // center of book resting on shelf
  rotationZ: number;
  baseZ: number;
  pullDir: THREE.Vector3;
}

export interface PlaquePlacement {
  label: string;
  pos: THREE.Vector3;
  width: number;
}

const BAY_CONFIG = {
  notes: { centerX: -4.5, width: 3.1, shelfYs: [0.92, 1.56, 2.2, 2.84, 4.18, 4.82] },
  diary: { centerX: 0, width: 2.55, shelfYs: [0.88, 1.52] },
  books: { centerX: 4.5, width: 3.1, shelfYs: [0.92, 1.56, 2.2, 2.84, 4.18, 4.82] },
};

export const SHELF_BACK_Z = -3.86;
export const BOOK_DEPTH = 0.34;
export const BOOK_FRONT_Z = SHELF_BACK_Z + 0.34;

export function computeLibraryLayout(items: ShelfItem[]): {
  books: BookPlacement[];
  plaques: PlaquePlacement[];
} {
  const placements: BookPlacement[] = [];
  const plaques: PlaquePlacement[] = [];

  const placeSection = (
    bay: 'notes' | 'diary' | 'books',
    sectionItems: ShelfItem[],
    groupByFolder = false,
  ) => {
    const cfg = BAY_CONFIG[bay];
    const startX = cfg.centerX - cfg.width * 0.5 + 0.14;
    const endX = cfg.centerX + cfg.width * 0.5 - 0.14;
    let tierIdx = 0;
    let cursorX = startX;
    let currentLabel = '';

    const placedLabels = new Set<string>();
    const addPlaque = (label: string, y: number) => {
      const key = `${bay}_${y}_${label}`;
      if (placedLabels.has(key)) return;
      placedLabels.add(key);
      plaques.push({
        label: label.slice(0, 22),
        pos: new THREE.Vector3(cfg.centerX, y - 0.036, SHELF_BACK_Z + 0.59),
        width: Math.min(1.45, Math.max(0.75, label.length * 0.065 + 0.28)),
      });
    };

    if (bay === 'notes') addPlaque('NOTES ARCHIVE', cfg.shelfYs[0]);
    if (bay === 'diary') addPlaque('PERSONAL DIARY', cfg.shelfYs[0]);
    if (bay === 'books') addPlaque('AUTHORED BOOKS', cfg.shelfYs[0]);

    for (const item of sectionItems) {
      if (tierIdx >= cfg.shelfYs.length) break;

      if (groupByFolder && item.shelfLabel !== currentLabel) {
        if (currentLabel !== '' && cursorX > startX + 0.08) {
          cursorX += 0.18;
        }
        currentLabel = item.shelfLabel;
        if (tierIdx < cfg.shelfYs.length && cursorX + item.thickness > endX) {
          tierIdx += 1;
          cursorX = startX;
          if (tierIdx < cfg.shelfYs.length) {
            addPlaque(currentLabel.toUpperCase(), cfg.shelfYs[tierIdx]);
          }
        }
      }

      if (cursorX + item.thickness > endX) {
        tierIdx += 1;
        cursorX = startX;
        if (tierIdx >= cfg.shelfYs.length) break;
        if (bay === 'notes') {
          addPlaque((item.shelfLabel || 'NOTES').toUpperCase(), cfg.shelfYs[tierIdx]);
        }
      }

      const shelfY = cfg.shelfYs[tierIdx];
      const cx = cursorX + item.thickness * 0.5;
      const cy = shelfY + item.height * 0.5;
      const depthJitter = ((hashString(item.id) % 5) - 2) * 0.005;
      const bz = SHELF_BACK_Z + 0.22 + BOOK_DEPTH * 0.5 + depthJitter;
      placements.push({
        item,
        bay,
        pos: new THREE.Vector3(cx, cy, bz),
        rotationZ: 0,
        baseZ: bz,
        pullDir: new THREE.Vector3(0, 0, 1),
      });
      cursorX += item.thickness + 0.016;
    }
  };

  placeSection('notes', items.filter((i) => i.kind === 'note'), true);
  placeSection('diary', items.filter((i) => i.kind === 'diary'), false);
  placeSection('books', items.filter((i) => i.kind === 'book'), false);

  return { books: placements, plaques };
}

function createBookSpineTexture(item: ShelfItem): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = item.coverColor;
  ctx.fillRect(0, 0, 128, 512);

  // Subtle leather vertical shading
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  grad.addColorStop(0.84, 'rgba(0,0,0,0.18)');
  grad.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);

  const foil = foilColorHex(item.foilStyle);
  const ink = item.foilStyle === 'blind' ? (isLightHex(item.coverColor) ? '#2D2620' : '#0F0B0A') : foil;

  // Raised gilded ribs
  ctx.fillStyle = ink;
  const ribYs = [46, 58, 126, 386, 452, 464];
  ribYs.forEach((y) => {
    ctx.globalAlpha = 0.85;
    ctx.fillRect(10, y, 108, 4);
  });
  ctx.globalAlpha = 1;

  // Kind diamond emblem
  ctx.save();
  ctx.translate(64, 92);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (item.kind === 'diary') {
    ctx.arc(0, 0, 12, 0.4, Math.PI * 1.6);
  } else if (item.kind === 'book') {
    ctx.moveTo(0, -12);
    ctx.lineTo(12, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(-12, 0);
    ctx.closePath();
  } else {
    ctx.rect(-8, -8, 16, 16);
  }
  ctx.stroke();
  ctx.restore();

  // Vertical title along spine
  ctx.save();
  ctx.translate(64, 256);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  const shortTitle = item.title.length > 22 ? `${item.title.slice(0, 20)}…` : item.title;
  ctx.fillText(shortTitle, 0, 0, 224);
  ctx.restore();

  // Bottom shelf code dot
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.65;
  ctx.font = '500 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(item.kind === 'diary' ? 'JRN' : item.kind === 'book' ? 'VOL' : 'NT', 64, 424);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBookCoverTexture(item: ShelfItem): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = item.coverColor;
  ctx.fillRect(0, 0, 384, 512);

  // Grain speckles
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,220,0.025)' : 'rgba(0,0,0,0.12)';
    const x = ((i * 73) % 384);
    const y = ((i * 197) % 512);
    ctx.fillRect(x, y, 2, 2);
  }

  const foil = foilColorHex(item.foilStyle);
  const ink = item.foilStyle === 'blind' ? (isLightHex(item.coverColor) ? '#2D2620' : '#0E0B09') : foil;

  // Ornate Victorian double border
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 336, 464);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, 312, 440);

  // Corner flourishes
  const corners: [number, number][] = [
    [36, 36],
    [348, 36],
    [36, 476],
    [348, 476],
  ];
  corners.forEach(([cx, cy]) => {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Emblem
  ctx.save();
  ctx.translate(192, 148);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 2.5;
  if (item.kind === 'diary') {
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0.45, Math.PI * 1.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, -4, 22, 0.55, Math.PI * 1.45);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(24, 0);
    ctx.lineTo(0, 24);
    ctx.lineTo(-24, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Wrapped Title
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = '600 32px Georgia, "Times New Roman", serif';
  const words = item.title.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (test.length > 16 && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, 192, 248 + idx * 40, 276);
  });

  // Divider
  ctx.fillRect(128, 386, 128, 2);

  // Subtitle
  ctx.globalAlpha = 0.85;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText(item.subtitle.slice(0, 30), 192, 422, 270);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface LibraryBookMeshEntry {
  item: ShelfItem;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  spineMat: THREE.MeshStandardMaterial;
  coverMat: THREE.MeshStandardMaterial;
  bay: 'notes' | 'diary' | 'books';
  homePos: THREE.Vector3;
  pullOffset: number;
  targetPullOffset: number;
  yaw: number;
  targetYaw: number;
  dimmed: boolean;
  highlighted: boolean;
  dispose: () => void;
}

export function buildInteractiveBookMesh(placement: BookPlacement): LibraryBookMeshEntry {
  const { item, bay, pos } = placement;
  const group = new THREE.Group();
  group.position.copy(pos);

  const w = item.thickness;
  const h = item.height;
  const d = BOOK_DEPTH;

  const spineTex = createBookSpineTexture(item);
  const coverTex = createBookCoverTexture(item);

  const leatherMat = new THREE.MeshStandardMaterial({
    color: item.coverColor,
    roughness: 0.72,
    metalness: 0.06,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    map: spineTex,
    roughness: 0.64,
    metalness: 0.14,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
  });
  const coverMat = new THREE.MeshStandardMaterial({
    map: coverTex,
    roughness: 0.62,
    metalness: 0.14,
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: '#DDD3BC',
    roughness: 0.94,
    metalness: 0,
  });

  // Order for BoxGeometry: +X (right cover), -X (left cover), +Y (top pages), -Y (bottom pages), +Z (spine facing hall), -Z (fore-edge pages)
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, [coverMat, leatherMat, pageMat, pageMat, spineMat, pageMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { shelfItemId: item.id, kind: 'book' };
  group.add(mesh);

  // Subtle gilded top headband trim
  const foilTrimMat = new THREE.MeshStandardMaterial({
    color: foilColorHex(item.foilStyle),
    roughness: 0.3,
    metalness: item.foilStyle === 'blind' ? 0.1 : 0.85,
  });
  const topTrimGeo = new THREE.BoxGeometry(w + 0.003, 0.012, 0.012);
  const topTrim = new THREE.Mesh(topTrimGeo, foilTrimMat);
  topTrim.position.set(0, h * 0.5 - 0.02, d * 0.5 + 0.002);
  group.add(topTrim);

  return {
    item,
    group,
    hitMesh: mesh,
    spineMat,
    coverMat,
    bay,
    homePos: pos.clone(),
    pullOffset: 0,
    targetPullOffset: 0,
    yaw: 0,
    targetYaw: 0,
    dimmed: false,
    highlighted: false,
    dispose: () => {
      geo.dispose();
      topTrimGeo.dispose();
      spineTex.dispose();
      coverTex.dispose();
      leatherMat.dispose();
      spineMat.dispose();
      coverMat.dispose();
      pageMat.dispose();
      foilTrimMat.dispose();
    },
  };
}

function createBrassPlaqueTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, '#D4B46A');
  grad.addColorStop(0.5, '#A78440');
  grad.addColorStop(1, '#7D6027');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 96);

  ctx.strokeStyle = '#3B2B0E';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 80);

  // Brass corner rivets
  ctx.fillStyle = '#3B2B0E';
  [[22, 22], [490, 22], [22, 74], [490, 74]].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#241807';
  ctx.font = '700 32px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 50, 430);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPersianRugTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4B1B22';
  ctx.fillRect(0, 0, 512, 384);

  // Outer borders
  ctx.strokeStyle = '#B8924C';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 348);
  ctx.strokeStyle = '#23323C';
  ctx.lineWidth = 14;
  ctx.strokeRect(36, 36, 440, 312);
  ctx.strokeStyle = '#C9A45C';
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 50, 412, 284);

  // Subtle diamond medallion
  ctx.fillStyle = '#23323C';
  ctx.beginPath();
  ctx.moveTo(256, 98);
  ctx.lineTo(352, 192);
  ctx.lineTo(256, 286);
  ctx.lineTo(160, 192);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#C9A45C';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#6E2830';
  ctx.beginPath();
  ctx.moveTo(256, 134);
  ctx.lineTo(312, 192);
  ctx.lineTo(256, 250);
  ctx.lineTo(200, 192);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Woven fiber grain
  for (let y = 0; y < 384; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,228,185,0.025)';
    ctx.fillRect(0, y, 512, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowGlassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 768);
  grad.addColorStop(0, '#0E1529');
  grad.addColorStop(0.45, '#1B2945');
  grad.addColorStop(1, '#2D3C58');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 768);

  // Soft moon glow
  const moonGrad = ctx.createRadialGradient(340, 190, 18, 340, 190, 190);
  moonGrad.addColorStop(0, 'rgba(232, 238, 255, 0.85)');
  moonGrad.addColorStop(0.22, 'rgba(182, 202, 240, 0.35)');
  moonGrad.addColorStop(1, 'rgba(27, 41, 69, 0)');
  ctx.fillStyle = moonGrad;
  ctx.fillRect(0, 0, 512, 768);

  // Subtle crescent moon silhouette
  ctx.save();
  ctx.fillStyle = '#EEF3FF';
  ctx.beginPath();
  ctx.arc(340, 190, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18243E';
  ctx.beginPath();
  ctx.arc(352, 182, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Stars
  ctx.fillStyle = '#DCE7FF';
  for (let i = 0; i < 45; i++) {
    const sx = (i * 137) % 490 + 11;
    const sy = (i * 89) % 420 + 20;
    const sr = i % 5 === 0 ? 2.1 : 1.1;
    ctx.globalAlpha = 0.35 + (i % 7) * 0.08;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Soft moonlit tree branches & leaves silhouetted outside the arched window
  ctx.save();
  ctx.strokeStyle = 'rgba(8, 11, 18, 0.92)';
  ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
  ctx.lineCap = 'round';
  const drawLeaf = (lx: number, ly: number, ang: number, sz: number) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sz * 0.55, -sz * 0.48, sz * 1.18, 0);
    ctx.quadraticCurveTo(sz * 0.55, sz * 0.48, 0, 0);
    ctx.fill();
    ctx.restore();
  };
  const drawBranch = (x0: number, y0: number, x1: number, y1: number, w: number, leafCount: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 26, x1, y1);
    ctx.stroke();
    for (let i = 1; i <= leafCount; i++) {
      const t = i / (leafCount + 0.35);
      const bx = x0 + (x1 - x0) * t;
      const by = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 14;
      const dir = i % 2 === 0 ? 1 : -1;
      drawLeaf(bx, by, dir * 0.65 - 0.2 + (i % 3) * 0.14, 18 + (i % 4) * 5);
    }
  };
  drawBranch(-20, 440, 290, 240, 12, 7);
  drawBranch(110, 355, 270, 160, 7, 6);
  drawBranch(210, 285, 420, 295, 6, 5);
  drawBranch(530, 340, 300, 130, 10, 7);
  drawBranch(430, 250, 280, 90, 6, 5);
  drawBranch(-10, 210, 210, 90, 8, 5);
  ctx.restore();

  // Leaded diamond muntins
  ctx.strokeStyle = '#151210';
  ctx.lineWidth = 6;
  for (let x = 0; x <= 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 768);
    ctx.stroke();
  }
  for (let y = 0; y <= 768; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#231E1A';
  for (let d = -512; d <= 1024; d += 64) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + 512, 768);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(d + 512, 0);
    ctx.lineTo(d, 768);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGodRayTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);

  // Vertical soft falloff from window down to floor
  const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
  vGrad.addColorStop(0.0, 'rgba(194, 216, 250, 0.56)');
  vGrad.addColorStop(0.24, 'rgba(170, 200, 245, 0.36)');
  vGrad.addColorStop(0.68, 'rgba(148, 182, 232, 0.14)');
  vGrad.addColorStop(1.0, 'rgba(140, 174, 224, 0.0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal edge feather + faint branch/muntin shadow shafts
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, 512, 0);
  hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  hGrad.addColorStop(0.32, 'rgba(255,255,255,0.38)');
  hGrad.addColorStop(0.46, 'rgba(255,255,255,1.0)');
  hGrad.addColorStop(0.62, 'rgba(255,255,255,0.44)');
  hGrad.addColorStop(0.76, 'rgba(255,255,255,0.9)');
  hGrad.addColorStop(0.88, 'rgba(255,255,255,0.35)');
  hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 512, 512);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonWindowFloorPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Soft arched window moonlight pool shape
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(96, 470);
  ctx.lineTo(96, 200);
  ctx.quadraticCurveTo(256, 30, 416, 200);
  ctx.lineTo(416, 470);
  ctx.closePath();
  ctx.clip();

  const rad = ctx.createRadialGradient(256, 260, 24, 256, 265, 255);
  rad.addColorStop(0, 'rgba(196, 220, 255, 0.54)');
  rad.addColorStop(0.58, 'rgba(148, 182, 232, 0.28)');
  rad.addColorStop(1, 'rgba(110, 145, 205, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle projected leaded-glass diamond muntin lines
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = 'rgba(0,0,0,0.48)';
  ctx.lineWidth = 8;
  [176, 256, 336].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  });
  [190, 290, 390].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  });
  ctx.lineWidth = 4;
  for (let d = -512; d <= 1024; d += 76) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + 512, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(d + 512, 0);
    ctx.lineTo(d, 512);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  // Gentle outer ambient moonlight bleed halo
  const bleed = ctx.createRadialGradient(256, 270, 60, 256, 270, 245);
  bleed.addColorStop(0, 'rgba(155, 190, 245, 0.16)');
  bleed.addColorStop(1, 'rgba(155, 190, 245, 0)');
  ctx.fillStyle = bleed;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLeafShadowGoboTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  const drawShadowLeaf = (x: number, y: number, ang: number, len: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = `rgba(6, 7, 13, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.32, -width, len * 0.78, -width * 0.72, len, 0);
    ctx.bezierCurveTo(len * 0.78, width * 0.72, len * 0.32, width, 0, 0);
    ctx.fill();
    ctx.restore();
  };

  const drawBough = (
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    thickness: number,
    leaves: number,
  ) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(6, 7, 13, 0.56)';
    ctx.lineCap = 'round';
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    for (let i = 1; i <= leaves; i++) {
      const t = i / (leaves + 0.3);
      const omt = 1 - t;
      const px = omt * omt * x0 + 2 * omt * t * cx + t * t * x1;
      const py = omt * omt * y0 + 2 * omt * t * cy + t * t * y1;
      const tx = 2 * omt * (cx - x0) + 2 * t * (x1 - cx);
      const ty = 2 * omt * (cy - y0) + 2 * t * (y1 - cy);
      const baseAng = Math.atan2(ty, tx);
      const side = i % 2 === 0 ? 1 : -1;
      drawShadowLeaf(
        px,
        py,
        baseAng + side * (0.62 + (i % 3) * 0.14),
        64 + (i % 4) * 14,
        21 + (i % 3) * 6,
        0.44 + (i % 3) * 0.08,
      );
      if (i % 3 === 0) {
        drawShadowLeaf(
          px,
          py,
          baseAng - side * 0.48,
          50 + (i % 3) * 10,
          17,
          0.36,
        );
      }
    }
    ctx.restore();
  };

  ctx.filter = 'blur(4px)';
  drawBough(120, 820, 380, 560, 660, 320, 18, 9);
  drawBough(360, 580, 480, 400, 690, 160, 11, 7);
  drawBough(900, 640, 670, 520, 410, 440, 16, 8);
  drawBough(710, 520, 580, 310, 460, 190, 10, 6);
  drawBough(180, 260, 380, 310, 540, 390, 12, 6);
  ctx.filter = 'none';

  // Soft circular vignette so edges blend cleanly into surrounding shadow
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(512, 512, 160, 512, 512, 495);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.75, 'rgba(255,255,255,0.85)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface LibraryArchitectureHandle {
  root: THREE.Group;
  ladder: THREE.Group;
  flames: { mesh: THREE.Mesh; baseScaleY: number; phase: number }[];
  candleLights: { light: THREE.PointLight; baseIntensity: number; phase: number }[];
  godRays: { mesh: THREE.Mesh; baseOpacity: number; phase: number }[];
  leafShadows: THREE.Mesh[];
  dustPoints: THREE.Points;
  plaqueGroup: THREE.Group;
  setPlaques: (plaques: PlaquePlacement[]) => void;
  dispose: () => void;
}

export function buildVictorianLibraryHall(): LibraryArchitectureHandle {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const mahoganyTex = track(createWoodTexture('#3B2216', '#21110A', 3, 2));
  const darkWalnutTex = track(createWoodTexture('#24150F', '#140B07', 2, 2));
  const floorOakTex = track(createWoodTexture('#2E1E14', '#1A0F09', 6, 4));
  const leatherTopTex = track(createLeatherTexture('#1B3027'));
  const rugTex = track(createPersianRugTexture());
  const windowTex = track(createWindowGlassTexture());

  const mahoganyMat = track(new THREE.MeshStandardMaterial({ map: mahoganyTex, roughness: 0.48, metalness: 0.05 }));
  const walnutMat = track(new THREE.MeshStandardMaterial({ map: darkWalnutTex, roughness: 0.56, metalness: 0.04 }));
  const floorMat = track(new THREE.MeshStandardMaterial({ map: floorOakTex, roughness: 0.44, metalness: 0.08 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: '#C59E54', roughness: 0.28, metalness: 0.88 }));
  const darkBrassMat = track(new THREE.MeshStandardMaterial({ color: '#8A6A30', roughness: 0.36, metalness: 0.82 }));
  const wallMat = track(new THREE.MeshStandardMaterial({ color: '#1E1613', roughness: 0.88, metalness: 0.02 }));
  const deskLeatherMat = track(new THREE.MeshStandardMaterial({ map: leatherTopTex, roughness: 0.65, metalness: 0.05 }));
  const emeraldGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1E7052',
      emissive: new THREE.Color('#19593E'),
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.15,
    }),
  );
  const waxMat = track(new THREE.MeshStandardMaterial({ color: '#EDE1C8', roughness: 0.78 }));
  const flameMat = track(
    new THREE.MeshBasicMaterial({ color: '#FFD88F' }),
  );

  // 1. Floor + Woven Rug
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 18)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const rug = new THREE.Mesh(
    track(new THREE.BoxGeometry(5.6, 0.024, 3.8)),
    track(new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95, metalness: 0.0 })),
  );
  rug.position.set(0, 0.012, 0.85);
  rug.receiveShadow = true;
  root.add(rug);

  // 2. Shell Walls & Coffered Ceiling
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(20, 7.6, 0.3)), wallMat);
  backWall.position.set(0, 3.8, SHELF_BACK_Z - 0.16);
  backWall.receiveShadow = true;
  root.add(backWall);

  const sideWallGeo = track(new THREE.BoxGeometry(0.3, 7.6, 16));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-8.2, 3.8, 1.5);
  root.add(leftWall);
  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(8.2, 3.8, 1.5);
  root.add(rightWall);

  // Ceiling slab + coffered beams
  const ceiling = new THREE.Mesh(track(new THREE.BoxGeometry(20, 0.25, 18)), walnutMat);
  ceiling.position.set(0, 7.4, 1.5);
  root.add(ceiling);
  const beamGeo = track(new THREE.BoxGeometry(18, 0.28, 0.34));
  [-2.6, 0.4, 3.4].forEach((z) => {
    const beam = new THREE.Mesh(beamGeo, mahoganyMat);
    beam.position.set(0, 7.16, z);
    root.add(beam);
  });

  // 3. Towering Carved Victorian Bookcase Bays (West Notes, Center Diary Alcove, East Books)
  const valanceGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: '#E6A856',
      transparent: true,
      opacity: 0.42,
    }),
  );

  const buildBookcaseBay = (centerX: number, bayWidth: number, shelfYs: number[], fullHeight: boolean) => {
    const bay = new THREE.Group();
    const h = fullHeight ? 6.1 : 2.15;
    const depth = 0.56;

    // Back panel with subtle vertical beadboard ribs
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth, h, 0.06)), walnutMat);
    back.position.set(centerX, h * 0.5, SHELF_BACK_Z + 0.03);
    back.receiveShadow = true;
    bay.add(back);

    const beadGeo = track(new THREE.BoxGeometry(0.024, h - 0.9, 0.02));
    for (let i = -3; i <= 3; i++) {
      const bead = new THREE.Mesh(beadGeo, mahoganyMat);
      bead.position.set(centerX + i * (bayWidth / 8), 0.88 + (h - 0.9) * 0.5, SHELF_BACK_Z + 0.065);
      bay.add(bead);
    }

    // Stepped Base Cabinet with Recessed Paneled Doors & Brass Knobs
    const cabinet = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth + 0.24, 0.86, depth + 0.12)), walnutMat);
    cabinet.position.set(centerX, 0.43, SHELF_BACK_Z + depth * 0.5);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    bay.add(cabinet);

    const toeKick = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth + 0.34, 0.12, depth + 0.18)), walnutMat);
    toeKick.position.set(centerX, 0.06, SHELF_BACK_Z + depth * 0.5 + 0.02);
    bay.add(toeKick);

    const doorCount = 2;
    const doorW = (bayWidth - 0.26) / doorCount;
    for (let d = 0; d < doorCount; d++) {
      const dx = centerX + (d === 0 ? -1 : 1) * (doorW * 0.5 + 0.04);
      const panel = new THREE.Mesh(track(new THREE.BoxGeometry(doorW, 0.52, 0.032)), mahoganyMat);
      panel.position.set(dx, 0.47, SHELF_BACK_Z + depth + 0.055);
      bay.add(panel);

      // Thin aged-brass door inlay molding
      const trim = new THREE.Mesh(track(new THREE.BoxGeometry(doorW - 0.1, 0.4, 0.012)), darkBrassMat);
      trim.position.set(dx, 0.47, SHELF_BACK_Z + depth + 0.07);
      bay.add(trim);
      const innerPanel = new THREE.Mesh(track(new THREE.BoxGeometry(doorW - 0.13, 0.37, 0.018)), mahoganyMat);
      innerPanel.position.set(dx, 0.47, SHELF_BACK_Z + depth + 0.074);
      bay.add(innerPanel);

      // Brass cabinet pull knob
      const knob = new THREE.Mesh(track(new THREE.SphereGeometry(0.022, 10, 10)), brassMat);
      knob.position.set(dx + (d === 0 ? doorW * 0.36 : -doorW * 0.36), 0.52, SHELF_BACK_Z + depth + 0.095);
      bay.add(knob);
    }

    // Counter lip atop base cabinet
    const counter = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth + 0.36, 0.055, depth + 0.2)), mahoganyMat);
    counter.position.set(centerX, 0.88, SHELF_BACK_Z + depth * 0.5 + 0.04);
    counter.castShadow = true;
    counter.receiveShadow = true;
    bay.add(counter);

    // Fluted Left / Right Carved Pilasters with Plinths, Capitals & Brass Collars
    const pilGeo = track(new THREE.BoxGeometry(0.26, h + 0.24, depth + 0.16));
    const fluteGeo = track(new THREE.BoxGeometry(0.028, h - 1.35, 0.024));
    [-1, 1].forEach((dir) => {
      const px = centerX + dir * (bayWidth * 0.5 + 0.11);
      const pil = new THREE.Mesh(pilGeo, mahoganyMat);
      pil.position.set(px, (h + 0.24) * 0.5, SHELF_BACK_Z + depth * 0.5);
      pil.castShadow = true;
      pil.receiveShadow = true;
      bay.add(pil);

      // Three carved front flutes
      [-0.068, 0, 0.068].forEach((fx) => {
        const flute = new THREE.Mesh(fluteGeo, walnutMat);
        flute.position.set(px + fx, 0.96 + (h - 1.35) * 0.5, SHELF_BACK_Z + depth + 0.082);
        bay.add(flute);
      });

      // Pilaster plinth foot seated at y=0
      const foot = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.16, depth + 0.22)), walnutMat);
      foot.position.set(px, 0.08, SHELF_BACK_Z + depth * 0.5 + 0.02);
      bay.add(foot);

      // Aged brass collar bands
      const collarYs = fullHeight ? [0.92, 3.65, h - 0.12] : [0.92, h - 0.06];
      collarYs.forEach((cy) => {
        const collar = new THREE.Mesh(track(new THREE.BoxGeometry(0.31, 0.075, depth + 0.2)), darkBrassMat);
        collar.position.set(px, cy, SHELF_BACK_Z + depth * 0.5 + 0.01);
        bay.add(collar);
      });
    });

    // Shelf planks with bullnose lip molding & cast-brass L-brackets
    const plankGeo = track(new THREE.BoxGeometry(bayWidth + 0.04, 0.055, depth));
    const lipGeo = track(new THREE.BoxGeometry(bayWidth + 0.06, 0.072, 0.042));
    const bracketGeo = track(new THREE.BoxGeometry(0.036, 0.085, 0.12));
    shelfYs.forEach((sy) => {
      const plank = new THREE.Mesh(plankGeo, mahoganyMat);
      plank.position.set(centerX, sy - 0.028, SHELF_BACK_Z + depth * 0.5);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bay.add(plank);

      const lip = new THREE.Mesh(lipGeo, walnutMat);
      lip.position.set(centerX, sy - 0.036, SHELF_BACK_Z + depth + 0.008);
      bay.add(lip);

      [-1, 1].forEach((dir) => {
        const br = new THREE.Mesh(bracketGeo, darkBrassMat);
        br.position.set(centerX + dir * (bayWidth * 0.5 - 0.03), sy - 0.095, SHELF_BACK_Z + depth - 0.08);
        bay.add(br);
      });

      // Subtle warm inlaid shelf-edge brass hairline
      const hairline = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth + 0.02, 0.008, 0.01)), brassMat);
      hairline.position.set(centerX, sy - 0.01, SHELF_BACK_Z + depth + 0.03);
      bay.add(hairline);
    });

    // Warm tucked shelf wash light strip under top valance
    if (fullHeight) {
      const strip = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth - 0.18, 0.018, 0.04)), valanceGlowMat);
      strip.position.set(centerX, h - 0.08, SHELF_BACK_Z + depth - 0.08);
      bay.add(strip);

      const lowerStrip = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth - 0.18, 0.015, 0.035)), valanceGlowMat);
      lowerStrip.position.set(centerX, 3.52, SHELF_BACK_Z + depth - 0.09);
      bay.add(lowerStrip);

      // Gentle shelf wash PointLight so embossed leather spines glint warmly
      const wash = new THREE.PointLight('#FFC074', 1.45, 5.2, 1.8);
      wash.position.set(centerX, 2.95, SHELF_BACK_Z + 1.05);
      bay.add(wash);
    }

    // Stepped Crown Cornice with Carved Dentil Blocks
    const cornice = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth + 0.48, 0.22, depth + 0.28)), walnutMat);
    cornice.position.set(centerX, h + 0.12, SHELF_BACK_Z + depth * 0.5 + 0.06);
    bay.add(cornice);

    const crownTop = new THREE.Mesh(track(new THREE.BoxGeometry(bayWidth + 0.6, 0.09, depth + 0.36)), mahoganyMat);
    crownTop.position.set(centerX, h + 0.27, SHELF_BACK_Z + depth * 0.5 + 0.09);
    bay.add(crownTop);

    const dentilGeo = track(new THREE.BoxGeometry(0.085, 0.065, 0.065));
    const numDentils = Math.floor((bayWidth + 0.18) / 0.18);
    for (let i = 0; i < numDentils; i++) {
      const dx = centerX - ((numDentils - 1) * 0.18) * 0.5 + i * 0.18;
      const dentil = new THREE.Mesh(dentilGeo, darkBrassMat);
      dentil.position.set(dx, h - 0.01, SHELF_BACK_Z + depth + 0.16);
      bay.add(dentil);
    }

    root.add(bay);
  };

  buildBookcaseBay(BAY_CONFIG.notes.centerX, BAY_CONFIG.notes.width, BAY_CONFIG.notes.shelfYs, true);
  buildBookcaseBay(BAY_CONFIG.diary.centerX, BAY_CONFIG.diary.width, BAY_CONFIG.diary.shelfYs, false);
  buildBookcaseBay(BAY_CONFIG.books.centerX, BAY_CONFIG.books.width, BAY_CONFIG.books.shelfYs, true);

  // Brass sculpted bookends flanking center Diary alcove shelves
  const bookendBaseGeo = track(new THREE.BoxGeometry(0.09, 0.012, 0.16));
  const bookendUpGeo = track(new THREE.BoxGeometry(0.016, 0.16, 0.16));
  BAY_CONFIG.diary.shelfYs.forEach((sy) => {
    [-1.12, 1.12].forEach((bx) => {
      const be = new THREE.Group();
      be.position.set(bx, sy, SHELF_BACK_Z + 0.36);
      const bBase = new THREE.Mesh(bookendBaseGeo, brassMat);
      bBase.position.y = 0.006;
      const bUp = new THREE.Mesh(bookendUpGeo, brassMat);
      bUp.position.set(bx < 0 ? -0.037 : 0.037, 0.08, 0);
      be.add(bBase, bUp);
      root.add(be);
    });
  });

  // Grounded stacked leather folios on Diary window sill (y = 2.41)
  const sillStack = new THREE.Group();
  sillStack.position.set(-0.92, 2.41, SHELF_BACK_Z + 0.22);
  [
    { w: 0.42, h: 0.055, d: 0.28, c: '#4E1E24', y: 0.0275, r: 0.04 },
    { w: 0.36, h: 0.048, d: 0.24, c: '#1E3A2F', y: 0.079, r: -0.09 },
  ].forEach((bk) => {
    const m = new THREE.Mesh(
      track(new THREE.BoxGeometry(bk.w, bk.h, bk.d)),
      track(new THREE.MeshStandardMaterial({ color: bk.c, roughness: 0.72 })),
    );
    m.position.y = bk.y;
    m.rotation.y = bk.r;
    sillStack.add(m);
  });
  root.add(sillStack);

  // Side accent wing bookcases (pure atmosphere, instanced filler volumes)
  const wingPositions: { x: number; z: number; rotY: number }[] = [
    { x: -7.55, z: -1.4, rotY: Math.PI / 2 },
    { x: 7.55, z: -1.4, rotY: -Math.PI / 2 },
  ];
  const fillerColors = ['#4A2226', '#26382E', '#243044', '#4B3220', '#382436', '#2A3E40', '#584430'];
  const fillerMatrices: { pos: THREE.Vector3; scale: THREE.Vector3; rotY: number; color: THREE.Color }[] = [];

  wingPositions.forEach((wp) => {
    const wing = new THREE.Group();
    wing.position.set(wp.x, 0, wp.z);
    wing.rotation.y = wp.rotY;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 5.9, 0.44)), walnutMat);
    frame.position.set(0, 2.95, 0);
    wing.add(frame);

    const wCrown = new THREE.Mesh(track(new THREE.BoxGeometry(3.45, 0.22, 0.62)), mahoganyMat);
    wCrown.position.set(0, 6.0, 0.14);
    wing.add(wCrown);

    const wBase = new THREE.Mesh(track(new THREE.BoxGeometry(3.38, 0.86, 0.56)), walnutMat);
    wBase.position.set(0, 0.43, 0.12);
    wing.add(wBase);

    [0.92, 1.56, 2.2, 2.84, 4.18, 4.82].forEach((sy) => {
      const plank = new THREE.Mesh(track(new THREE.BoxGeometry(3.05, 0.055, 0.46)), mahoganyMat);
      plank.position.set(0, sy - 0.03, 0.14);
      wing.add(plank);

      for (let i = 0; i < 24; i++) {
        const localX = -1.35 + i * 0.115;
        const bh = 0.34 + ((i * 19 + Math.round(sy * 10)) % 5) * 0.03;
        const bw = 0.072 + (i % 3) * 0.012;
        const v = new THREE.Vector3(localX, sy + bh * 0.5, 0.24);
        v.applyAxisAngle(new THREE.Vector3(0, 1, 0), wp.rotY);
        v.add(new THREE.Vector3(wp.x, 0, wp.z));
        fillerMatrices.push({
          pos: v,
          scale: new THREE.Vector3(bw, bh, 0.28),
          rotY: wp.rotY,
          color: new THREE.Color(fillerColors[(i + Math.round(sy * 7)) % fillerColors.length]),
        });
      }
    });
    root.add(wing);
  });

  // Top decorative shelves above main bays so the room feels cathedral-tall
  [BAY_CONFIG.notes.centerX, BAY_CONFIG.books.centerX].forEach((cx) => {
    const sy = 5.46;
    const plank = new THREE.Mesh(track(new THREE.BoxGeometry(3.14, 0.055, 0.5)), mahoganyMat);
    plank.position.set(cx, sy - 0.03, SHELF_BACK_Z + 0.28);
    root.add(plank);
    for (let i = 0; i < 26; i++) {
      const bx = cx - 1.4 + i * 0.11;
      const bh = 0.35 + (i % 4) * 0.032;
      fillerMatrices.push({
        pos: new THREE.Vector3(bx, sy + bh * 0.5, SHELF_BACK_Z + 0.36),
        scale: new THREE.Vector3(0.08, bh, 0.3),
        rotY: 0,
        color: new THREE.Color(fillerColors[(i * 3) % fillerColors.length]),
      });
    }
  });

  // InstancedMesh for atmospheric filler volumes (single draw call!)
  if (fillerMatrices.length > 0) {
    const fGeo = track(new THREE.BoxGeometry(1, 1, 1));
    const fMat = track(new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.06 }));
    const inst = new THREE.InstancedMesh(fGeo, fMat, fillerMatrices.length);
    const dummy = new THREE.Object3D();
    fillerMatrices.forEach((m, i) => {
      dummy.position.copy(m.pos);
      dummy.rotation.set(0, m.rotY, 0);
      dummy.scale.copy(m.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, m.color);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  // 4. Center Arched Leaded-Glass Moonlit Window (above Diary Alcove)
  const windowFrame = new THREE.Group();
  const winPane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.45, 3.65)),
    track(
      new THREE.MeshBasicMaterial({
        map: windowTex,
      }),
    ),
  );
  winPane.position.set(0, 4.18, SHELF_BACK_Z + 0.05);
  windowFrame.add(winPane);

  // Carved mahogany window surround + sill
  const sill = new THREE.Mesh(track(new THREE.BoxGeometry(3.15, 0.14, 0.42)), mahoganyMat);
  sill.position.set(0, 2.34, SHELF_BACK_Z + 0.18);
  windowFrame.add(sill);
  const wPilGeo = track(new THREE.BoxGeometry(0.24, 3.9, 0.24));
  [-1.34, 1.34].forEach((x) => {
    const p = new THREE.Mesh(wPilGeo, mahoganyMat);
    p.position.set(x, 4.25, SHELF_BACK_Z + 0.14);
    windowFrame.add(p);
  });
  const archTop = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.34, 0.16, 12, 32, Math.PI)),
    mahoganyMat,
  );
  archTop.position.set(0, 5.5, SHELF_BACK_Z + 0.14);
  windowFrame.add(archTop);
  root.add(windowFrame);

  // 4b. Volumetric Moonlit God Rays + Floor & Table Dappled Tree Leaf Shadows
  const godRayTex = track(createGodRayTexture());
  const godRays: { mesh: THREE.Mesh; baseOpacity: number; phase: number }[] = [];
  const rayConfigs = [
    { x: 0.0, y: 2.48, z: -1.15, wTop: 2.15, wBot: 4.5, h: 6.1, rotX: -0.66, rotZ: -0.05, op: 0.22, ph: 0 },
    { x: 0.18, y: 2.52, z: -1.02, wTop: 1.85, wBot: 3.9, h: 5.9, rotX: -0.65, rotZ: -0.08, op: 0.16, ph: 1.4 },
    { x: -0.22, y: 2.45, z: -1.24, wTop: 1.75, wBot: 3.6, h: 5.85, rotX: -0.67, rotZ: 0.03, op: 0.15, ph: 2.9 },
    { x: 0.08, y: 2.38, z: -0.82, wTop: 1.45, wBot: 3.1, h: 5.4, rotX: -0.66, rotZ: -0.03, op: 0.12, ph: 4.1 },
  ];
  rayConfigs.forEach((rc) => {
    const rayGeo = track(new THREE.PlaneGeometry(rc.wBot, rc.h, 1, 1));
    // Taper upper edge to match arched window width
    const posAttr = rayGeo.getAttribute('position');
    const ratio = rc.wTop / rc.wBot;
    for (let i = 0; i < posAttr.count; i++) {
      if (posAttr.getY(i) > 0) {
        posAttr.setX(i, posAttr.getX(i) * ratio);
      }
    }
    posAttr.needsUpdate = true;

    const rayMat = track(
      new THREE.MeshBasicMaterial({
        map: godRayTex,
        color: '#BFD6F8',
        transparent: true,
        opacity: rc.op,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const rayMesh = new THREE.Mesh(rayGeo, rayMat);
    rayMesh.position.set(rc.x, rc.y, rc.z);
    rayMesh.rotation.set(rc.rotX, 0, rc.rotZ);
    root.add(rayMesh);
    godRays.push({ mesh: rayMesh, baseOpacity: rc.op, phase: rc.ph });
  });

  // Floor moonlit window pool + animated tree leaf shadows
  const poolTex = track(createMoonWindowFloorPoolTexture());
  const leafGoboTex = track(createLeafShadowGoboTexture());

  const floorPool = new THREE.Mesh(
    track(new THREE.PlaneGeometry(5.8, 5.4)),
    track(
      new THREE.MeshBasicMaterial({
        map: poolTex,
        color: '#A9C8F5',
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  floorPool.rotation.x = -Math.PI / 2;
  floorPool.position.set(0.18, 0.028, 0.92);
  root.add(floorPool);

  const floorLeafShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(6.6, 5.8)),
    track(
      new THREE.MeshBasicMaterial({
        map: leafGoboTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    ),
  );
  floorLeafShadow.rotation.x = -Math.PI / 2;
  floorLeafShadow.position.set(0.22, 0.032, 0.95);
  root.add(floorLeafShadow);

  // Matching moonlit pool + leaf shadows draped across the reading table leather inlay
  const tablePool = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.85, 1.32)),
    track(
      new THREE.MeshBasicMaterial({
        map: poolTex,
        color: '#B6D1F7',
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  tablePool.rotation.x = -Math.PI / 2;
  tablePool.position.set(0.08, 0.888, 0.85);
  root.add(tablePool);

  const tableLeafShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.0, 1.38)),
    track(
      new THREE.MeshBasicMaterial({
        map: leafGoboTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    ),
  );
  tableLeafShadow.rotation.x = -Math.PI / 2;
  tableLeafShadow.position.set(0.08, 0.89, 0.85);
  root.add(tableLeafShadow);

  const leafShadows = [floorLeafShadow, tableLeafShadow];

  // Mezzanine brass railing strips with vertical turned balusters flanking window
  const railBarGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 3.65, 10));
  const balusterGeo = track(new THREE.CylinderGeometry(0.012, 0.016, 0.34, 8));
  [-4.5, 4.5].forEach((cx) => {
    const ledge = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.11, 0.48)), walnutMat);
    ledge.position.set(cx, 3.64, SHELF_BACK_Z + 0.42);
    root.add(ledge);

    const topRail = new THREE.Mesh(railBarGeo, brassMat);
    topRail.rotation.z = Math.PI / 2;
    topRail.position.set(cx, 4.02, SHELF_BACK_Z + 0.62);
    root.add(topRail);

    for (let i = -5; i <= 5; i++) {
      const bal = new THREE.Mesh(balusterGeo, darkBrassMat);
      bal.position.set(cx + i * 0.33, 3.85, SHELF_BACK_Z + 0.62);
      root.add(bal);
    }
  });

  // 5. Rolling Brass Rail & Interactive Wooden Victorian Ladder (mathematically seated on rail & floor)
  const railGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 12.6, 16));
  const brassRail = new THREE.Mesh(railGeo, brassMat);
  brassRail.rotation.z = Math.PI / 2;
  brassRail.position.set(0, 3.42, SHELF_BACK_Z + 0.78);
  root.add(brassRail);

  [-6.1, -2.9, 2.9, 6.1].forEach((bx) => {
    const bracket = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.07, 0.34)), darkBrassMat);
    bracket.position.set(bx, 3.42, SHELF_BACK_Z + 0.62);
    root.add(bracket);
  });

  const ladder = new THREE.Group();
  ladder.position.set(-2.35, 0, SHELF_BACK_Z + 0.78);
  const topY = 3.42;
  const botY = 0.045;
  const botZ = 0.67;
  const dyLad = topY - botY;
  const ladderLen = Math.hypot(dyLad, botZ);
  const ladderW = 0.56;
  const tilt = Math.atan2(botZ, dyLad);

  const railSideGeo = track(new THREE.BoxGeometry(0.055, ladderLen, 0.095));
  [-1, 1].forEach((dir) => {
    const side = new THREE.Mesh(railSideGeo, mahoganyMat);
    side.position.set(dir * (ladderW * 0.5), (topY + botY) * 0.5, botZ * 0.5);
    side.rotation.x = -tilt;
    side.castShadow = true;
    ladder.add(side);

    // Top brass hook gripping rail
    const hook = new THREE.Mesh(track(new THREE.TorusGeometry(0.056, 0.016, 10, 18, Math.PI * 1.45)), brassMat);
    hook.rotation.y = Math.PI / 2;
    hook.position.set(dir * (ladderW * 0.5), topY + 0.01, 0.0);
    ladder.add(hook);

    // Bottom brass floor wheel touching y=0
    const wheel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.032, 14)), brassMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(dir * (ladderW * 0.5), botY, botZ);
    ladder.add(wheel);
  });

  // 9 rungs aligned strictly along the side stile slope
  const rungGeo = track(new THREE.BoxGeometry(ladderW - 0.04, 0.036, 0.088));
  for (let i = 0; i < 9; i++) {
    const t = (i + 1) / 10;
    const rung = new THREE.Mesh(rungGeo, mahoganyMat);
    rung.position.set(0, botY + t * dyLad, botZ * (1 - t));
    rung.castShadow = true;
    ladder.add(rung);
  }
  root.add(ladder);

  // 6. Central Victorian Reading Table + Banker's Lamps + Brass Candelabra + Open Folio
  const table = new THREE.Group();
  table.position.set(0, 0, 0.85);

  const tabletop = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.1, 1.42)), mahoganyMat);
  tabletop.position.set(0, 0.82, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  table.add(tabletop);

  const inlay = new THREE.Mesh(track(new THREE.BoxGeometry(2.85, 0.018, 1.12)), deskLeatherMat);
  inlay.position.set(0, 0.875, 0);
  inlay.receiveShadow = true;
  table.add(inlay);

  const tableTrim = new THREE.Mesh(track(new THREE.BoxGeometry(3.24, 0.025, 1.46)), darkBrassMat);
  tableTrim.position.set(0, 0.77, 0);
  table.add(tableTrim);

  // Four turned legs seated flush at y=0
  const legGeo = track(new THREE.CylinderGeometry(0.068, 0.048, 0.78, 12));
  [[-1.32, -0.52], [1.32, -0.52], [-1.32, 0.52], [1.32, 0.52]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, walnutMat);
    leg.position.set(lx, 0.39, lz);
    leg.castShadow = true;
    table.add(leg);
    const foot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.072, 0.05, 12)), brassMat);
    foot.position.set(lx, 0.025, lz);
    table.add(foot);
  });

  // Tilted open folio reading stand at table center (flush on leather inlay y=0.884)
  const stand = new THREE.Group();
  stand.position.set(0, 0.884, 0.12);
  const standBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.05, 0.52)), walnutMat);
  standBase.rotation.x = 0.24;
  standBase.position.y = 0.09;
  stand.add(standBase);
  const leftFolio = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.34, 0.024, 0.44)),
    track(new THREE.MeshStandardMaterial({ color: '#EAE0C9', roughness: 0.92 })),
  );
  leftFolio.rotation.x = 0.24;
  leftFolio.position.set(-0.18, 0.12, 0);
  stand.add(leftFolio);
  const rightFolio = leftFolio.clone();
  rightFolio.position.set(0.18, 0.12, 0);
  stand.add(rightFolio);
  table.add(stand);

  // Two emerald-glass Banker's Lamps flanking the reading table (flush at y=0.884)
  [-1.08, 1.08].forEach((lx) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0.884, -0.24);
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 16)), brassMat);
    base.position.y = 0.02;
    lamp.add(base);
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 10)), brassMat);
    stem.position.y = 0.22;
    lamp.add(stem);
    const shade = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 16, 1, false, 0, Math.PI)),
      emeraldGlassMat,
    );
    shade.rotation.z = Math.PI / 2;
    shade.rotation.y = Math.PI / 2;
    shade.position.set(0, 0.42, 0.03);
    lamp.add(shade);
    table.add(lamp);
  });

  // Grounded Flickering Brass Candelabra (table centerpiece + floor pedestals + pilaster sconces)
  const flames: { mesh: THREE.Mesh; baseScaleY: number; phase: number }[] = [];
  const candleLights: { light: THREE.PointLight; baseIntensity: number; phase: number }[] = [];

  const addCandelabra = (pos: THREE.Vector3, arms: number, lightIntensity: number, phaseSeed: number) => {
    const g = new THREE.Group();
    g.position.copy(pos);

    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 0.05, 16)), brassMat);
    base.position.y = 0.025;
    g.add(base);
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.032, 0.34, 12)), brassMat);
    stem.position.y = 0.2;
    g.add(stem);

    if (arms === 3) {
      // Curved crossbar connecting the three candle cups to the stem
      const armBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.022, 0.028)), brassMat);
      armBar.position.set(0, 0.31, 0);
      g.add(armBar);
    }

    const offsets = arms === 3 ? [-0.15, 0, 0.15] : [0];
    offsets.forEach((ox, idx) => {
      const h = ox === 0 ? 0.42 : 0.35;
      const cup = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.022, 0.04, 12)), brassMat);
      cup.position.set(ox, h - 0.02, 0);
      g.add(cup);
      const wax = new THREE.Mesh(track(new THREE.CylinderGeometry(0.019, 0.021, 0.16, 10)), waxMat);
      wax.position.set(ox, h + 0.08, 0);
      g.add(wax);
      const flame = new THREE.Mesh(track(new THREE.ConeGeometry(0.018, 0.068, 8)), flameMat);
      flame.position.set(ox, h + 0.194, 0);
      g.add(flame);
      flames.push({ mesh: flame, baseScaleY: 1, phase: phaseSeed + idx * 2.1 });
    });

    const pLight = new THREE.PointLight('#FFB76B', lightIntensity, 10.5, 1.5);
    pLight.position.set(0, 0.72, 0.06);
    g.add(pLight);
    candleLights.push({ light: pLight, baseIntensity: lightIntensity, phase: phaseSeed });

    root.add(g);
  };

  // Reading table centerpiece (strictly flush on leather inlay y=0.884)
  addCandelabra(new THREE.Vector3(0, 0.884, 0.46), 3, 2.25, 0.4);

  // Two stately fluted mahogany floor pedestal stands seated flush at y=0 (clear of rolling ladder!)
  [-6.45, 6.45].forEach((px, idx) => {
    const ped = new THREE.Group();
    ped.position.set(px, 0, -2.25);

    const pBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.1, 0.46)), walnutMat);
    pBase.position.y = 0.05;
    pBase.castShadow = true;
    pBase.receiveShadow = true;
    ped.add(pBase);

    const pShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 0.84, 16)), mahoganyMat);
    pShaft.position.y = 0.52;
    pShaft.castShadow = true;
    ped.add(pShaft);

    const pCollar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16)), brassMat);
    pCollar.position.y = 0.92;
    ped.add(pCollar);

    const pTray = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.04, 0.4)), walnutMat);
    pTray.position.y = 0.96;
    pTray.receiveShadow = true;
    ped.add(pTray);
    root.add(ped);

    // Seat candelabra strictly flush on pedestal top (y = 0.98)
    addCandelabra(new THREE.Vector3(px, 0.98, -2.25), 1, 1.9, idx === 0 ? 2.0 : 4.3);
  });

  // Two wall-mounted brass candle sconces bolted directly onto the inner bookcase pilasters
  [-2.84, 2.84].forEach((sx, idx) => {
    const sconce = new THREE.Group();
    sconce.position.set(sx, 2.65, SHELF_BACK_Z + 0.665);

    const plate = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.28, 0.03)), brassMat);
    sconce.add(plate);
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.032, 0.18)), brassMat);
    arm.position.set(0, -0.04, 0.1);
    sconce.add(arm);
    const cup = new THREE.Mesh(track(new THREE.CylinderGeometry(0.044, 0.024, 0.036, 12)), brassMat);
    cup.position.set(0, 0.0, 0.18);
    sconce.add(cup);
    const wax = new THREE.Mesh(track(new THREE.CylinderGeometry(0.019, 0.021, 0.17, 10)), waxMat);
    wax.position.set(0, 0.103, 0.18);
    sconce.add(wax);
    const flame = new THREE.Mesh(track(new THREE.ConeGeometry(0.018, 0.068, 8)), flameMat);
    flame.position.set(0, 0.222, 0.18);
    sconce.add(flame);
    flames.push({ mesh: flame, baseScaleY: 1, phase: 5.1 + idx * 1.9 });

    const sLight = new THREE.PointLight('#FFB76B', 1.1, 6.2, 1.8);
    sLight.position.set(0, 0.28, 0.24);
    sconce.add(sLight);
    candleLights.push({ light: sLight, baseIntensity: 1.1, phase: 5.1 + idx * 1.9 });
    root.add(sconce);
  });

  // Overhead 6-arm Victorian Brass Wheel Chandelier (hub + spokes + bobeches + tapers + flames)
  const chand = new THREE.Group();
  chand.position.set(0, 5.15, 0.85);
  const chain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8)), darkBrassMat);
  chain.position.y = 1.1;
  chand.add(chain);
  const hub = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 16, 12)), brassMat);
  chand.add(hub);
  const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.75, 0.036, 12, 32)), brassMat);
  ring.rotation.x = Math.PI / 2;
  chand.add(ring);

  const spokeGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.74, 8));
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const fx = Math.cos(ang) * 0.75;
    const fz = Math.sin(ang) * 0.75;

    // Radial spoke connecting hub to ring
    const spoke = new THREE.Mesh(spokeGeo, darkBrassMat);
    spoke.position.set(Math.cos(ang) * 0.37, 0, Math.sin(ang) * 0.37);
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.y = -ang;
    chand.add(spoke);

    // Brass drip cup seated on ring
    const cup = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.032, 0.036, 12)), brassMat);
    cup.position.set(fx, 0.04, fz);
    chand.add(cup);

    // Ivory wax taper seated inside cup
    const taper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 10)), waxMat);
    taper.position.set(fx, 0.135, fz);
    chand.add(taper);

    // Flame perched cleanly on wick
    const f = new THREE.Mesh(track(new THREE.ConeGeometry(0.026, 0.092, 8)), flameMat);
    f.position.set(fx, 0.258, fz);
    chand.add(f);
    flames.push({ mesh: f, baseScaleY: 1, phase: i * 1.3 + 0.7 });
  }
  const chandLight = new THREE.PointLight('#FFBC70', 1.9, 13, 1.5);
  chandLight.position.set(0, -0.15, 0);
  chand.add(chandLight);
  candleLights.push({ light: chandLight, baseIntensity: 1.9, phase: 3.1 });
  root.add(chand);

  root.add(table);

  // 7. Floating Golden Dust Motes in Moonbeam
  const moteCount = 130;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (Math.random() - 0.5) * 11;
    motePositions[i * 3 + 1] = 0.6 + Math.random() * 5.2;
    motePositions[i * 3 + 2] = -3.1 + Math.random() * 6.0;
  }
  const moteGeo = track(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const mctx = moteCanvas.getContext('2d')!;
  const mgrad = mctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  mgrad.addColorStop(0, 'rgba(255,228,170,0.85)');
  mgrad.addColorStop(1, 'rgba(255,228,170,0)');
  mctx.fillStyle = mgrad;
  mctx.fillRect(0, 0, 32, 32);
  const moteTex = track(new THREE.CanvasTexture(moteCanvas));
  const moteMat = track(
    new THREE.PointsMaterial({
      map: moteTex,
      size: 0.085,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustPoints = new THREE.Points(moteGeo, moteMat);
  root.add(dustPoints);

  // 8. Dynamic Brass Shelf Plaques Group
  const plaqueGroup = new THREE.Group();
  root.add(plaqueGroup);
  let plaqueDisposables: { dispose: () => void }[] = [];

  const clearPlaques = () => {
    while (plaqueGroup.children.length > 0) {
      plaqueGroup.remove(plaqueGroup.children[0]);
    }
    plaqueDisposables.forEach((d) => d.dispose());
    plaqueDisposables = [];
  };

  const setPlaques = (plaques: PlaquePlacement[]) => {
    clearPlaques();
    plaques.forEach((p) => {
      const tex = createBrassPlaqueTexture(p.label);
      const geo = new THREE.BoxGeometry(p.width, 0.09, 0.018);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.72,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(p.pos);
      plaqueGroup.add(mesh);
      plaqueDisposables.push(tex, geo, mat);
    });
  };

  return {
    root,
    ladder,
    flames,
    candleLights,
    godRays,
    leafShadows,
    dustPoints,
    plaqueGroup,
    setPlaques,
    dispose: () => {
      clearPlaques();
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function playLibraryBookSlide() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const dur = 0.22;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.075;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(340, ctx.currentTime + dur);
    filter.Q.value = 1.4;
    src.connect(filter);
    filter.connect(ctx.destination);
    src.start();
    src.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // ignore audio errors
  }
}
