export type WorkspaceMode = 'notes' | 'strings' | 'diary' | 'palace';

export type PenType = 'fountain' | 'fineliner' | 'brush' | 'dip';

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
