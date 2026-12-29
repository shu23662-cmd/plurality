export type WorkspaceMode = 'notes' | 'strings' | 'diary' | 'library' | 'palace';

export type PenType = 'fountain' | 'fineliner' | 'brush' | 'dip' | 'highlighter';

export type PageTemplate = 'lined' | 'blank' | 'dotted' | 'grid' | 'planner';

export type WashiPattern = 'solid' | 'stripe' | 'plaid' | 'dots' | 'botanical' | 'stars';

export type PageSide = 'left' | 'right';

export type RoomId = 'foyer' | 'library' | 'observatory' | 'conservatory';

export type PalaceObjectType =
  | 'orrery'
  | 'codex'
  | 'vial'
  | 'scroll'
  | 'bust'
  | 'lamp'
  | 'frame'
  | 'compass';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  seededStarter: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NoteItem {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  linkedNoteIds: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DiaryPage {
  id: string;
  ownerId: string;
  pageNumber: number;
  dateLabel: string;
  title: string;
  leftText: string;
  rightText: string;
  leftInkColor: string;
  rightInkColor: string;
  leftPenType: PenType;
  rightPenType: PenType;
  leftTemplate?: PageTemplate;
  rightTemplate?: PageTemplate;
  linkedNoteIds: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DiaryStroke {
  id: string;
  ownerId: string;
  pageSide: PageSide;
  penType: PenType;
  inkColor: string;
  width: number;
  points: number[]; // flattened normalized [x0, y0, x1, y1, ...] in 0..1
  createdAtMs: number;
}

export interface DiaryWashiTape {
  id: string;
  ownerId: string;
  pageSide: PageSide;
  pattern: WashiPattern;
  color: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  length: number; // normalized 0.12..0.65 of page width
  width: number; // normalized 0.025..0.09 of page width
  rotation: number; // radians -1.57..1.57
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DiaryPhotoAttachment {
  id: string;
  ownerId: string;
  pageSide: PageSide;
  kind: 'photo';
  dataUrl: string; // JPEG base64 <= 130000 chars
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0.15..0.85
  rotation: number; // radians -0.6..0.6
  caption: string; // <= 80 chars
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PalaceObject {
  id: string;
  ownerId: string;
  roomId: RoomId;
  anchorId: string;
  objectType: PalaceObjectType;
  label: string;
  noteId: string;
  accentColor: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type BookFoilStyle = 'brass' | 'silver' | 'rose' | 'blind';

export interface LibraryBook {
  id: string;
  ownerId: string;
  title: string;
  subtitle: string;
  author: string;
  shelf: string;
  synopsis: string;
  coverColor: string;
  foilStyle: BookFoilStyle;
  chapterCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BookChapter {
  id: string;
  ownerId: string;
  order: number;
  title: string;
  content: string;
  wordCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ShelfItemKind = 'note' | 'diary' | 'book';

export interface ShelfItem {
  id: string;
  kind: ShelfItemKind;
  refId: string;
  title: string;
  subtitle: string;
  shelfLabel: string;
  excerpt: string;
  coverColor: string;
  foilStyle: BookFoilStyle;
  metaPrimary: string;
  metaSecondary: string;
  thickness: number;
  height: number;
  updatedAtMs: number;
  noteFolder?: string;
  diaryPageId?: string;
  chapterCount?: number;
}

export interface InkOption {
  id: string;
  name: string;
  hex: string;
  swatchRing: string;
}

export interface PenOption {
  id: PenType;
  name: string;
  width: number;
  opacity: number;
  description: string;
}

export interface RoomAnchor {
  id: string;
  label: string;
  position: [number, number, number];
  surfaceType: 'pedestal' | 'desk' | 'shelf' | 'wall';
  rotationY?: number;
}

export interface PalaceRoomDef {
  id: RoomId;
  name: string;
  subtitle: string;
  accent: string;
  center: [number, number, number];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  anchors: RoomAnchor[];
}

export type GraphNodeKind = 'note' | 'diary' | 'room';

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  refId: string;
  subtitle: string;
  color: string;
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'note-link' | 'diary-link' | 'palace-link';
}
