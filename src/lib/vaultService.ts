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
  DiaryPage,
  DiaryStroke,
  NoteItem,
  PalaceObject,
  PalaceObjectType,
  PenType,
  RoomId,
  UserProfile,
} from '../types/plurality';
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
  const width = Math.max(0.5, Math.min(30, stroke.width));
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
