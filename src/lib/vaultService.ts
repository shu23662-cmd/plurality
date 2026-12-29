import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  orderBy,
  query,
  Query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  DocumentReference,
  DocumentData,
  QuerySnapshot,
} from 'firebase/firestore';
import {
  BookChapter,
  BookFoilStyle,
  DiaryPage,
  DiaryPhotoAttachment,
  DiaryStroke,
  DiaryWashiTape,
  LibraryBook,
  NoteItem,
  PageTemplate,
  PalaceObject,
  PalaceObjectType,
  PenType,
  RoomId,
  UserProfile,
  WashiPattern,
} from '../types/plurality';
import { CloudDiarySettings } from '../types/diaryCustomization';
import { db, handleFirestoreError, OperationType } from './firebase';

function isOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Firestore queues writes locally immediately in IndexedDB when offline,
 * but the promise does not resolve until the server reconnects.
 * Resolve right away offline so the UI stays crisp and auto-syncs later.
 */
export async function commitWrite(writePromise: Promise<void>, label: string): Promise<void> {
  if (isOfflineNow()) {
    writePromise.catch((err) => {
      console.error(`Offline queued write failed (${label}):`, err);
    });
    return;
  }
  await writePromise;
}

async function getQuerySnap(q: Query<DocumentData>): Promise<QuerySnapshot<DocumentData>> {
  if (isOfflineNow()) {
    try {
      return await getDocsFromCache(q);
    } catch {
      return getDocs(q);
    }
  }
  try {
    return await getDocs(q);
  } catch (err) {
    try {
      return await getDocsFromCache(q);
    } catch {
      throw err;
    }
  }
}

async function getDocSnap(ref: DocumentReference<DocumentData>) {
  if (isOfflineNow()) {
    return getDocFromCache(ref);
  }
  return getDoc(ref);
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function extractWikiLinkTitles(content: string): string[] {
  const found = new Set<string>();
  const re = /\[\[([^\[\]]{1,120})\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(content)) !== null) {
    const raw = match[1].split('|')[0].trim();
    if (raw) found.add(raw);
  }
  return Array.from(found);
}

export function resolveLinkedNoteIds(
  content: string,
  allNotes: NoteItem[],
  excludeId?: string,
  existingExplicitIds: string[] = [],
): string[] {
  const titles = extractWikiLinkTitles(content);
  const byTitle = new Map<string, string>();
  allNotes.forEach((n) => {
    byTitle.set(n.title.trim().toLowerCase(), n.id);
  });

  const ids = new Set<string>();
  existingExplicitIds.forEach((id) => {
    if (id !== excludeId && allNotes.some((n) => n.id === id)) {
      ids.add(id);
    }
  });
  titles.forEach((t) => {
    const id = byTitle.get(t.toLowerCase());
    if (id && id !== excludeId) ids.add(id);
  });
  return Array.from(ids).slice(0, 50);
}

export function sanitizeTags(tags: string[]): string[] {
  const clean = new Set<string>();
  for (const tag of tags) {
    const trimmed = tag.trim().replace(/^#/, '').slice(0, 32);
    if (trimmed) clean.add(trimmed);
    if (clean.size >= 10) break;
  }
  return Array.from(clean);
}

// ---------- Profile ----------

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
): Promise<UserProfile> {
  const path = `users/${uid}/private/profile`;
  const ref = doc(db, 'users', uid, 'private', 'profile');
  try {
    const snap = await getDocSnap(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const payload = {
      ownerId: uid,
      displayName: (displayName || 'Archivist').slice(0, 120),
      email: (email || 'user@plurality.app').slice(0, 200),
      seededStarter: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await commitWrite(setDoc(ref, payload), path);
    return {
      ownerId: uid,
      displayName: payload.displayName,
      email: payload.email,
      seededStarter: false,
    };
  } catch (error) {
    if (isOfflineNow()) {
      return {
        ownerId: uid,
        displayName: (displayName || 'Archivist').slice(0, 120),
        email: (email || 'user@plurality.app').slice(0, 200),
        seededStarter: false,
      };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markStarterSeeded(uid: string): Promise<void> {
  const path = `users/${uid}/private/profile`;
  const ref = doc(db, 'users', uid, 'private', 'profile');
  try {
    await commitWrite(
      updateDoc(ref, {
        seededStarter: true,
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Cloud Diary Settings ----------

export async function fetchDiarySettings(uid: string): Promise<Partial<CloudDiarySettings> | null> {
  const path = `users/${uid}/private/diarySettings`;
  const ref = doc(db, 'users', uid, 'private', 'diarySettings');
  try {
    const snap = await getDocSnap(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      cover: data.cover as CloudDiarySettings['cover'],
      bookmarks: Array.isArray(data.bookmarks) ? (data.bookmarks as CloudDiarySettings['bookmarks']) : undefined,
      plant: data.plant as CloudDiarySettings['plant'],
      sunRays: data.sunRays as CloudDiarySettings['sunRays'],
      shadows: typeof data.shadows === 'boolean' ? data.shadows : undefined,
      quality: data.quality as CloudDiarySettings['quality'],
    };
  } catch (error) {
    if (isOfflineNow()) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDiarySettings(
  uid: string,
  settings: CloudDiarySettings,
  knownExists: boolean,
): Promise<void> {
  const path = `users/${uid}/private/diarySettings`;
  const ref = doc(db, 'users', uid, 'private', 'diarySettings');
  const cleanPayload = {
    cover: {
      color: /^#[0-9a-fA-F]{6}$/.test(settings.cover.color) ? settings.cover.color : '#1B191B',
      title: settings.cover.title.slice(0, 24),
      subtitle: settings.cover.subtitle.slice(0, 36),
      foil: settings.cover.foil,
      pattern: settings.cover.pattern,
      stickers: settings.cover.stickers.slice(0, 12).map((s) => ({
        id: s.id,
        icon: s.icon,
        x: Math.round(Math.max(0, Math.min(1, s.x)) * 1000) / 1000,
        y: Math.round(Math.max(0, Math.min(1, s.y)) * 1000) / 1000,
        scale: Math.round(Math.max(0.6, Math.min(1.6, s.scale)) * 100) / 100,
        rotation: Math.round(s.rotation * 1000) / 1000,
        tint: /^#[0-9a-fA-F]{6}$/.test(s.tint) ? s.tint : '#E9C97E',
      })),
    },
    bookmarks: settings.bookmarks.slice(0, 3).map((b) => ({
      id: b.id,
      color: /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : '#7A232B',
      offsetX: Math.round(b.offsetX * 1000) / 1000,
      label: b.label.slice(0, 24),
    })),
    plant: {
      visible: Boolean(settings.plant.visible),
      shape: settings.plant.shape,
      potColor: /^#[0-9a-fA-F]{6}$/.test(settings.plant.potColor) ? settings.plant.potColor : '#B56B4E',
      species: settings.plant.species,
      size: settings.plant.size,
    },
    sunRays: settings.sunRays,
    shadows: Boolean(settings.shadows),
    quality: settings.quality,
  };
  try {
    if (knownExists) {
      await commitWrite(
        updateDoc(ref, {
          ...cleanPayload,
          updatedAt: serverTimestamp(),
        }),
        path,
      );
      return;
    }
    const existing = await getDocSnap(ref).catch(() => null);
    if (existing?.exists()) {
      await commitWrite(
        updateDoc(ref, {
          ...cleanPayload,
          updatedAt: serverTimestamp(),
        }),
        path,
      );
    } else {
      await commitWrite(
        setDoc(ref, {
          ownerId: uid,
          ...cleanPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        path,
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------- Notes ----------

export async function fetchNotes(uid: string): Promise<NoteItem[]> {
  const path = `users/${uid}/notes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'notes'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(150),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        title: String(data.title || 'Untitled Note'),
        content: String(data.content || ''),
        folder: String(data.folder || 'Inbox'),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        linkedNoteIds: Array.isArray(data.linkedNoteIds) ? data.linkedNoteIds.map(String) : [],
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNote(
  uid: string,
  input: {
    id?: string;
    title: string;
    content: string;
    folder?: string;
    tags?: string[];
    linkedNoteIds?: string[];
  },
): Promise<NoteItem> {
  const id = input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id) ? input.id : makeId('note');
  const path = `users/${uid}/notes/${id}`;
  const title = (input.title.trim() || 'Untitled Note').slice(0, 160);
  const content = input.content.slice(0, 40000);
  const folder = (input.folder?.trim() || 'Inbox').slice(0, 64);
  const tags = sanitizeTags(input.tags || []);
  const linkedNoteIds = (input.linkedNoteIds || []).slice(0, 50);

  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'notes', id), {
        ownerId: uid,
        title,
        content,
        folder,
        tags,
        linkedNoteIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    const now = Date.now();
    return { id, ownerId: uid, title, content, folder, tags, linkedNoteIds, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNote(
  uid: string,
  noteId: string,
  patch: {
    title: string;
    content: string;
    folder: string;
    tags: string[];
    linkedNoteIds: string[];
  },
): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'notes', noteId), {
        title: (patch.title.trim() || 'Untitled Note').slice(0, 160),
        content: patch.content.slice(0, 40000),
        folder: (patch.folder.trim() || 'Inbox').slice(0, 64),
        tags: sanitizeTags(patch.tags),
        linkedNoteIds: patch.linkedNoteIds.slice(0, 50),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await commitWrite(deleteDoc(doc(db, 'users', uid, 'notes', noteId)), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Diary Pages ----------

export async function fetchDiaryPages(uid: string): Promise<DiaryPage[]> {
  const path = `users/${uid}/diaryPages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'diaryPages'),
      where('ownerId', '==', uid),
      orderBy('pageNumber', 'asc'),
      limit(100),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        pageNumber: Number(data.pageNumber || 1),
        dateLabel: String(data.dateLabel || ''),
        title: String(data.title || ''),
        leftText: String(data.leftText || ''),
        rightText: String(data.rightText || ''),
        leftInkColor: String(data.leftInkColor || '#1B1D22'),
        rightInkColor: String(data.rightInkColor || '#1B1D22'),
        leftPenType: (data.leftPenType as PenType) || 'fountain',
        rightPenType: (data.rightPenType as PenType) || 'fountain',
        leftTemplate: (data.leftTemplate as PageTemplate) || 'lined',
        rightTemplate: (data.rightTemplate as PageTemplate) || 'lined',
        linkedNoteIds: Array.isArray(data.linkedNoteIds) ? data.linkedNoteIds.map(String) : [],
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDiaryPage(
  uid: string,
  input: {
    id?: string;
    pageNumber: number;
    dateLabel: string;
    title: string;
    leftText?: string;
    rightText?: string;
    leftInkColor?: string;
    rightInkColor?: string;
    leftPenType?: PenType;
    rightPenType?: PenType;
    leftTemplate?: PageTemplate;
    rightTemplate?: PageTemplate;
    linkedNoteIds?: string[];
  },
): Promise<DiaryPage> {
  const id = input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id) ? input.id : makeId('page');
  const path = `users/${uid}/diaryPages/${id}`;
  const pageNumber = Math.max(1, Math.min(1000, Math.floor(input.pageNumber)));
  const dateLabel = input.dateLabel.slice(0, 64);
  const title = input.title.slice(0, 140);
  const leftText = (input.leftText || '').slice(0, 8000);
  const rightText = (input.rightText || '').slice(0, 8000);
  const leftInkColor = /^#[0-9a-fA-F]{6}$/.test(input.leftInkColor || '') ? input.leftInkColor! : '#1B1D22';
  const rightInkColor = /^#[0-9a-fA-F]{6}$/.test(input.rightInkColor || '') ? input.rightInkColor! : '#1B1D22';
  const leftPenType: PenType = input.leftPenType || 'fountain';
  const rightPenType: PenType = input.rightPenType || 'fountain';
  const leftTemplate: PageTemplate = input.leftTemplate || 'lined';
  const rightTemplate: PageTemplate = input.rightTemplate || 'lined';
  const linkedNoteIds = (input.linkedNoteIds || []).slice(0, 20);

  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'diaryPages', id), {
        ownerId: uid,
        pageNumber,
        dateLabel,
        title,
        leftText,
        rightText,
        leftInkColor,
        rightInkColor,
        leftPenType,
        rightPenType,
        leftTemplate,
        rightTemplate,
        linkedNoteIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    const now = Date.now();
    return {
      id,
      ownerId: uid,
      pageNumber,
      dateLabel,
      title,
      leftText,
      rightText,
      leftInkColor,
      rightInkColor,
      leftPenType,
      rightPenType,
      leftTemplate,
      rightTemplate,
      linkedNoteIds,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDiaryPage(
  uid: string,
  pageId: string,
  patch: Pick<
    DiaryPage,
    | 'dateLabel'
    | 'title'
    | 'leftText'
    | 'rightText'
    | 'leftInkColor'
    | 'rightInkColor'
    | 'leftPenType'
    | 'rightPenType'
    | 'leftTemplate'
    | 'rightTemplate'
    | 'linkedNoteIds'
  >,
): Promise<void> {
  const path = `users/${uid}/diaryPages/${pageId}`;
  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'diaryPages', pageId), {
        dateLabel: patch.dateLabel.slice(0, 64),
        title: patch.title.slice(0, 140),
        leftText: patch.leftText.slice(0, 8000),
        rightText: patch.rightText.slice(0, 8000),
        leftInkColor: /^#[0-9a-fA-F]{6}$/.test(patch.leftInkColor) ? patch.leftInkColor : '#1B1D22',
        rightInkColor: /^#[0-9a-fA-F]{6}$/.test(patch.rightInkColor) ? patch.rightInkColor : '#1B1D22',
        leftPenType: patch.leftPenType,
        rightPenType: patch.rightPenType,
        leftTemplate: patch.leftTemplate || 'lined',
        rightTemplate: patch.rightTemplate || 'lined',
        linkedNoteIds: patch.linkedNoteIds.slice(0, 20),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Diary Ink Strokes ----------

export async function fetchDiaryStrokes(uid: string, pageId: string): Promise<DiaryStroke[]> {
  const path = `users/${uid}/diaryPages/${pageId}/strokes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'diaryPages', pageId, 'strokes'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(180),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        pageSide: data.pageSide === 'right' ? 'right' : 'left',
        penType: (data.penType as PenType) || 'fountain',
        inkColor: String(data.inkColor || '#1B1D22'),
        width: Number(data.width || 2.5),
        points: Array.isArray(data.points) ? data.points.map(Number) : [],
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addDiaryStroke(
  uid: string,
  pageId: string,
  stroke: Omit<DiaryStroke, 'id' | 'ownerId' | 'createdAtMs'>,
): Promise<DiaryStroke> {
  const id = makeId('stroke');
  const path = `users/${uid}/diaryPages/${pageId}/strokes/${id}`;
  // Compact & bound to 400 numbers max (200 points)
  const boundedPoints = stroke.points.slice(0, 400).map((n) => Math.round(Math.max(0, Math.min(1, n)) * 1000) / 1000);
  if (boundedPoints.length < 2) {
    throw new Error('Stroke requires at least one coordinate pair.');
  }
  const width = Math.max(0.5, Math.min(48, stroke.width));
  const inkColor = /^#[0-9a-fA-F]{6}$/.test(stroke.inkColor) ? stroke.inkColor : '#1B1D22';

  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'strokes', id), {
        ownerId: uid,
        pageSide: stroke.pageSide,
        penType: stroke.penType,
        inkColor,
        width,
        points: boundedPoints,
        createdAt: serverTimestamp(),
      }),
      path,
    );
    return {
      id,
      ownerId: uid,
      pageSide: stroke.pageSide,
      penType: stroke.penType,
      inkColor,
      width,
      points: boundedPoints,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDiaryStroke(uid: string, pageId: string, strokeId: string): Promise<void> {
  const path = `users/${uid}/diaryPages/${pageId}/strokes/${strokeId}`;
  try {
    await commitWrite(deleteDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'strokes', strokeId)), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearDiarySideStrokes(
  uid: string,
  pageId: string,
  strokeIds: string[],
): Promise<void> {
  if (strokeIds.length === 0) return;
  const path = `users/${uid}/diaryPages/${pageId}/strokes`;
  try {
    const batch = writeBatch(db);
    strokeIds.slice(0, 100).forEach((sid) => {
      batch.delete(doc(db, 'users', uid, 'diaryPages', pageId, 'strokes', sid));
    });
    await commitWrite(batch.commit(), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Diary Washi Tape Subcollection ----------

export async function fetchDiaryWashiTapes(uid: string, pageId: string): Promise<DiaryWashiTape[]> {
  const path = `users/${uid}/diaryPages/${pageId}/washiTapes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'diaryPages', pageId, 'washiTapes'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(16),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        pageSide: data.pageSide === 'right' ? 'right' : 'left',
        pattern: (data.pattern as WashiPattern) || 'stripe',
        color: String(data.color || '#C9A45C'),
        x: Number(data.x ?? 0.5),
        y: Number(data.y ?? 0.2),
        length: Number(data.length ?? 0.34),
        width: Number(data.width ?? 0.048),
        rotation: Number(data.rotation ?? 0),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addDiaryWashiTape(
  uid: string,
  pageId: string,
  tape: Omit<DiaryWashiTape, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>,
): Promise<DiaryWashiTape> {
  const id = makeId('tape');
  const path = `users/${uid}/diaryPages/${pageId}/washiTapes/${id}`;
  const clean = {
    pageSide: tape.pageSide,
    pattern: tape.pattern,
    color: /^#[0-9a-fA-F]{6}$/.test(tape.color) ? tape.color : '#C9A45C',
    x: Math.round(Math.max(0, Math.min(1, tape.x)) * 1000) / 1000,
    y: Math.round(Math.max(0, Math.min(1, tape.y)) * 1000) / 1000,
    length: Math.round(Math.max(0.12, Math.min(0.65, tape.length)) * 1000) / 1000,
    width: Math.round(Math.max(0.025, Math.min(0.09, tape.width)) * 1000) / 1000,
    rotation: Math.round(Math.max(-1.57, Math.min(1.57, tape.rotation)) * 1000) / 1000,
  };
  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'washiTapes', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    const now = Date.now();
    return { id, ownerId: uid, ...clean, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDiaryWashiTape(
  uid: string,
  pageId: string,
  tapeId: string,
  patch: Pick<DiaryWashiTape, 'pageSide' | 'pattern' | 'color' | 'x' | 'y' | 'length' | 'width' | 'rotation'>,
): Promise<void> {
  const path = `users/${uid}/diaryPages/${pageId}/washiTapes/${tapeId}`;
  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'washiTapes', tapeId), {
        pageSide: patch.pageSide,
        pattern: patch.pattern,
        color: /^#[0-9a-fA-F]{6}$/.test(patch.color) ? patch.color : '#C9A45C',
        x: Math.round(Math.max(0, Math.min(1, patch.x)) * 1000) / 1000,
        y: Math.round(Math.max(0, Math.min(1, patch.y)) * 1000) / 1000,
        length: Math.round(Math.max(0.12, Math.min(0.65, patch.length)) * 1000) / 1000,
        width: Math.round(Math.max(0.025, Math.min(0.09, patch.width)) * 1000) / 1000,
        rotation: Math.round(Math.max(-1.57, Math.min(1.57, patch.rotation)) * 1000) / 1000,
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDiaryWashiTape(uid: string, pageId: string, tapeId: string): Promise<void> {
  const path = `users/${uid}/diaryPages/${pageId}/washiTapes/${tapeId}`;
  try {
    await commitWrite(deleteDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'washiTapes', tapeId)), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Diary Cloud Photo Attachments Subcollection ----------

export async function fetchDiaryPhotoAttachments(
  uid: string,
  pageId: string,
): Promise<DiaryPhotoAttachment[]> {
  const path = `users/${uid}/diaryPages/${pageId}/attachments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'diaryPages', pageId, 'attachments'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(6),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        pageSide: data.pageSide === 'right' ? 'right' : 'left',
        kind: 'photo',
        dataUrl: String(data.dataUrl || ''),
        x: Number(data.x ?? 0.5),
        y: Number(data.y ?? 0.45),
        width: Number(data.width ?? 0.5),
        rotation: Number(data.rotation ?? 0),
        caption: String(data.caption || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addDiaryPhotoAttachment(
  uid: string,
  pageId: string,
  input: Omit<DiaryPhotoAttachment, 'id' | 'ownerId' | 'kind' | 'createdAtMs' | 'updatedAtMs'> & {
    id?: string;
  },
): Promise<DiaryPhotoAttachment> {
  const id = input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id) ? input.id : makeId('photo');
  const path = `users/${uid}/diaryPages/${pageId}/attachments/${id}`;
  if (input.dataUrl.length > 130000 || !input.dataUrl.startsWith('data:image/jpeg;base64,')) {
    throw new Error('Compressed photo exceeds cloud size limit (130 KB).');
  }
  const clean = {
    pageSide: input.pageSide,
    kind: 'photo' as const,
    dataUrl: input.dataUrl,
    x: Math.round(Math.max(0, Math.min(1, input.x)) * 1000) / 1000,
    y: Math.round(Math.max(0, Math.min(1, input.y)) * 1000) / 1000,
    width: Math.round(Math.max(0.15, Math.min(0.85, input.width)) * 1000) / 1000,
    rotation: Math.round(Math.max(-0.6, Math.min(0.6, input.rotation)) * 1000) / 1000,
    caption: input.caption.slice(0, 80),
  };
  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'attachments', id), {
        ownerId: uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    const now = Date.now();
    return { id, ownerId: uid, ...clean, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDiaryPhotoAttachment(
  uid: string,
  pageId: string,
  photoId: string,
  patch: Pick<DiaryPhotoAttachment, 'pageSide' | 'x' | 'y' | 'width' | 'rotation' | 'caption'>,
): Promise<void> {
  const path = `users/${uid}/diaryPages/${pageId}/attachments/${photoId}`;
  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'attachments', photoId), {
        pageSide: patch.pageSide,
        x: Math.round(Math.max(0, Math.min(1, patch.x)) * 1000) / 1000,
        y: Math.round(Math.max(0, Math.min(1, patch.y)) * 1000) / 1000,
        width: Math.round(Math.max(0.15, Math.min(0.85, patch.width)) * 1000) / 1000,
        rotation: Math.round(Math.max(-0.6, Math.min(0.6, patch.rotation)) * 1000) / 1000,
        caption: patch.caption.slice(0, 80),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDiaryPhotoAttachment(
  uid: string,
  pageId: string,
  photoId: string,
): Promise<void> {
  const path = `users/${uid}/diaryPages/${pageId}/attachments/${photoId}`;
  try {
    await commitWrite(deleteDoc(doc(db, 'users', uid, 'diaryPages', pageId, 'attachments', photoId)), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Memory Palace Objects ----------

export async function fetchPalaceObjects(uid: string): Promise<PalaceObject[]> {
  const path = `users/${uid}/palaceObjects`;
  try {
    const q = query(
      collection(db, 'users', uid, 'palaceObjects'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        roomId: (data.roomId as RoomId) || 'foyer',
        anchorId: String(data.anchorId || 'foyer_center'),
        objectType: (data.objectType as PalaceObjectType) || 'codex',
        label: String(data.label || 'Memory Relic'),
        noteId: String(data.noteId || ''),
        accentColor: String(data.accentColor || '#C9A45C'),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPalaceObject(
  uid: string,
  input: {
    id?: string;
    roomId: RoomId;
    anchorId: string;
    objectType: PalaceObjectType;
    label: string;
    noteId: string;
    accentColor: string;
  },
): Promise<PalaceObject> {
  const id = input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id) ? input.id : makeId('obj');
  const path = `users/${uid}/palaceObjects/${id}`;
  const label = (input.label.trim() || 'Memory Relic').slice(0, 120);
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(input.accentColor) ? input.accentColor : '#C9A45C';

  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'palaceObjects', id), {
        ownerId: uid,
        roomId: input.roomId,
        anchorId: input.anchorId,
        objectType: input.objectType,
        label,
        noteId: input.noteId,
        accentColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    const now = Date.now();
    return {
      id,
      ownerId: uid,
      roomId: input.roomId,
      anchorId: input.anchorId,
      objectType: input.objectType,
      label,
      noteId: input.noteId,
      accentColor,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePalaceObject(
  uid: string,
  objectId: string,
  patch: Pick<PalaceObject, 'roomId' | 'anchorId' | 'objectType' | 'label' | 'noteId' | 'accentColor'>,
): Promise<void> {
  const path = `users/${uid}/palaceObjects/${objectId}`;
  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'palaceObjects', objectId), {
        roomId: patch.roomId,
        anchorId: patch.anchorId,
        objectType: patch.objectType,
        label: (patch.label.trim() || 'Memory Relic').slice(0, 120),
        noteId: patch.noteId,
        accentColor: /^#[0-9a-fA-F]{6}$/.test(patch.accentColor) ? patch.accentColor : '#C9A45C',
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePalaceObject(uid: string, objectId: string): Promise<void> {
  const path = `users/${uid}/palaceObjects/${objectId}`;
  try {
    await commitWrite(deleteDoc(doc(db, 'users', uid, 'palaceObjects', objectId)), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Multi-Chapter Library Books ----------

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.min(50000, trimmed.split(/\s+/).length);
}

const VALID_FOILS = new Set<BookFoilStyle>(['brass', 'silver', 'rose', 'blind']);

function sanitizeFoil(foil: unknown): BookFoilStyle {
  return typeof foil === 'string' && VALID_FOILS.has(foil as BookFoilStyle)
    ? (foil as BookFoilStyle)
    : 'brass';
}

export async function fetchBooks(uid: string): Promise<LibraryBook[]> {
  const path = `users/${uid}/books`;
  try {
    const q = query(
      collection(db, 'users', uid, 'books'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        title: String(data.title || 'Untitled Book'),
        subtitle: String(data.subtitle || ''),
        author: String(data.author || ''),
        shelf: String(data.shelf || 'Original Works'),
        synopsis: String(data.synopsis || ''),
        coverColor: String(data.coverColor || '#4E1E24'),
        foilStyle: sanitizeFoil(data.foilStyle),
        chapterCount: Number(data.chapterCount ?? 0),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBook(
  uid: string,
  input: {
    title: string;
    subtitle?: string;
    author?: string;
    shelf?: string;
    synopsis?: string;
    coverColor?: string;
    foilStyle?: BookFoilStyle;
  },
): Promise<{ book: LibraryBook; initialChapter: BookChapter }> {
  const bookId = makeId('book');
  const chapterId = makeId('chap');
  const bookPath = `users/${uid}/books/${bookId}`;

  const title = (input.title.trim() || 'Untitled Book').slice(0, 120);
  const subtitle = (input.subtitle?.trim() || '').slice(0, 160);
  const author = (input.author?.trim() || '').slice(0, 80);
  const shelf = (input.shelf?.trim() || 'Original Works').slice(0, 48);
  const synopsis = (input.synopsis?.trim() || '').slice(0, 600);
  const coverColor = /^#[0-9a-fA-F]{6}$/.test(input.coverColor || '') ? input.coverColor! : '#4E1E24';
  const foilStyle = sanitizeFoil(input.foilStyle);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'books', bookId), {
      ownerId: uid,
      title,
      subtitle,
      author,
      shelf,
      synopsis,
      coverColor,
      foilStyle,
      chapterCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'books', bookId, 'chapters', chapterId), {
      ownerId: uid,
      order: 0,
      title: 'Chapter 1',
      content: '',
      wordCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await commitWrite(batch.commit(), bookPath);
    const now = Date.now();
    return {
      book: {
        id: bookId,
        ownerId: uid,
        title,
        subtitle,
        author,
        shelf,
        synopsis,
        coverColor,
        foilStyle,
        chapterCount: 1,
        createdAtMs: now,
        updatedAtMs: now,
      },
      initialChapter: {
        id: chapterId,
        ownerId: uid,
        order: 0,
        title: 'Chapter 1',
        content: '',
        wordCount: 0,
        createdAtMs: now,
        updatedAtMs: now,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, bookPath);
  }
}

export async function updateBook(
  uid: string,
  bookId: string,
  patch: Pick<
    LibraryBook,
    'title' | 'subtitle' | 'author' | 'shelf' | 'synopsis' | 'coverColor' | 'foilStyle' | 'chapterCount'
  >,
): Promise<void> {
  const path = `users/${uid}/books/${bookId}`;
  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'books', bookId), {
        title: (patch.title.trim() || 'Untitled Book').slice(0, 120),
        subtitle: patch.subtitle.slice(0, 160),
        author: patch.author.slice(0, 80),
        shelf: (patch.shelf.trim() || 'Original Works').slice(0, 48),
        synopsis: patch.synopsis.slice(0, 600),
        coverColor: /^#[0-9a-fA-F]{6}$/.test(patch.coverColor) ? patch.coverColor : '#4E1E24',
        foilStyle: sanitizeFoil(patch.foilStyle),
        chapterCount: Math.max(0, Math.min(60, Math.floor(patch.chapterCount))),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBook(uid: string, bookId: string, chapterIds: string[] = []): Promise<void> {
  const path = `users/${uid}/books/${bookId}`;
  try {
    let ids = chapterIds;
    if (ids.length === 0) {
      const chapSnap = await getQuerySnap(
        query(
          collection(db, 'users', uid, 'books', bookId, 'chapters'),
          where('ownerId', '==', uid),
          limit(60),
        ),
      ).catch(() => null);
      ids = chapSnap ? chapSnap.docs.map((d) => d.id) : [];
    }
    const batch = writeBatch(db);
    ids.slice(0, 60).forEach((cid) => {
      batch.delete(doc(db, 'users', uid, 'books', bookId, 'chapters', cid));
    });
    batch.delete(doc(db, 'users', uid, 'books', bookId));
    await commitWrite(batch.commit(), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchBookChapters(uid: string, bookId: string): Promise<BookChapter[]> {
  const path = `users/${uid}/books/${bookId}/chapters`;
  try {
    const q = query(
      collection(db, 'users', uid, 'books', bookId, 'chapters'),
      where('ownerId', '==', uid),
      orderBy('order', 'asc'),
      limit(60),
    );
    const snap = await getQuerySnap(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        order: Number(data.order ?? 0),
        title: String(data.title || 'Untitled Chapter'),
        content: String(data.content || ''),
        wordCount: Number(data.wordCount ?? 0),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBookChapter(
  uid: string,
  bookId: string,
  input: { order: number; title: string; content?: string },
): Promise<BookChapter> {
  const id = makeId('chap');
  const path = `users/${uid}/books/${bookId}/chapters/${id}`;
  const order = Math.max(0, Math.min(200, Math.floor(input.order)));
  const title = (input.title.trim() || `Chapter ${order + 1}`).slice(0, 140);
  const content = (input.content || '').slice(0, 40000);
  const wordCount = countWords(content);

  try {
    await commitWrite(
      setDoc(doc(db, 'users', uid, 'books', bookId, 'chapters', id), {
        ownerId: uid,
        order,
        title,
        content,
        wordCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    const now = Date.now();
    return { id, ownerId: uid, order, title, content, wordCount, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBookChapter(
  uid: string,
  bookId: string,
  chapterId: string,
  patch: { order: number; title: string; content: string },
): Promise<number> {
  const path = `users/${uid}/books/${bookId}/chapters/${chapterId}`;
  const order = Math.max(0, Math.min(200, Math.floor(patch.order)));
  const title = (patch.title.trim() || 'Untitled Chapter').slice(0, 140);
  const content = patch.content.slice(0, 40000);
  const wordCount = countWords(content);

  try {
    await commitWrite(
      updateDoc(doc(db, 'users', uid, 'books', bookId, 'chapters', chapterId), {
        order,
        title,
        content,
        wordCount,
        updatedAt: serverTimestamp(),
      }),
      path,
    );
    return wordCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBookChapter(
  uid: string,
  bookId: string,
  chapterId: string,
): Promise<void> {
  const path = `users/${uid}/books/${bookId}/chapters/${chapterId}`;
  try {
    await commitWrite(deleteDoc(doc(db, 'users', uid, 'books', bookId, 'chapters', chapterId)), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reorderBookChapters(
  uid: string,
  bookId: string,
  orderedChapters: { id: string; order: number; title: string; content: string }[],
): Promise<void> {
  const path = `users/${uid}/books/${bookId}/chapters`;
  try {
    const batch = writeBatch(db);
    orderedChapters.slice(0, 60).forEach((ch) => {
      batch.update(doc(db, 'users', uid, 'books', bookId, 'chapters', ch.id), {
        order: Math.max(0, Math.min(200, Math.floor(ch.order))),
        title: (ch.title.trim() || 'Untitled Chapter').slice(0, 140),
        content: ch.content.slice(0, 40000),
        wordCount: countWords(ch.content),
        updatedAt: serverTimestamp(),
      });
    });
    await commitWrite(batch.commit(), path);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
