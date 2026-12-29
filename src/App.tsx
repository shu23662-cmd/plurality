import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BookOpen,
  Download,
  Landmark,
  Library,
  LogOut,
  Network,
  Palette,
  PenTool,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { NotesView } from './components/NotesView';

const StringsView = lazy(() =>
  import('./components/StringsView').then((m) => ({ default: m.StringsView })),
);
const Diary3DView = lazy(() =>
  import('./components/Diary3DView').then((m) => ({ default: m.Diary3DView })),
);
const MemoryPalaceView = lazy(() =>
  import('./components/MemoryPalaceView').then((m) => ({ default: m.MemoryPalaceView })),
);
const Library3DView = lazy(() =>
  import('./components/Library3DView').then((m) => ({ default: m.Library3DView })),
);
import { LunarSplash } from './components/LunarSplash';
import { LunarMoonLogo } from './components/LunarMoonLogo';
import { InstallAppModal } from './components/InstallAppModal';
import { AppearanceSheet } from './components/AppearanceSheet';
import { VaultAIDrawer } from './components/VaultAIDrawer';
import { CommandPalette } from './components/CommandPalette';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { auth, googleProvider } from './lib/firebase';
import {
  AmbientMix,
  AmbientSoundEngine,
  loadAmbientMix,
  saveAmbientMix,
} from './lib/ambientAudio';
import {
  DiaryCustomization,
  extractCloudSettings,
  isDefaultDiarySettings,
  loadDiaryCustomization,
  mergeCloudSettings,
  saveDiaryCustomization,
} from './types/diaryCustomization';
import {
  addDiaryPhotoAttachment,
  addDiaryStroke,
  addDiaryWashiTape,
  clearDiarySideStrokes,
  createBook,
  createBookChapter,
  createDiaryPage,
  createNote,
  createPalaceObject,
  deleteBook,
  deleteBookChapter,
  deleteDiaryPhotoAttachment,
  deleteDiaryStroke,
  deleteDiaryWashiTape,
  deleteNote,
  deletePalaceObject,
  ensureUserProfile,
  fetchBookChapters,
  fetchBooks,
  fetchDiaryPages,
  fetchDiaryPhotoAttachments,
  fetchDiarySettings,
  fetchDiaryStrokes,
  fetchDiaryWashiTapes,
  fetchNotes,
  fetchPalaceObjects,
  markStarterSeeded,
  reorderBookChapters,
  resolveLinkedNoteIds,
  saveDiarySettings,
  updateBook,
  updateBookChapter,
  updateDiaryPage,
  updateDiaryPhotoAttachment,
  updateDiaryWashiTape,
  updateNote,
  updatePalaceObject,
} from './lib/vaultService';
import { seedStarterVault } from './lib/starterVault';
import {
  BookChapter,
  BookFoilStyle,
  DiaryPage,
  DiaryPhotoAttachment,
  DiaryStroke,
  DiaryWashiTape,
  LibraryBook,
  NoteItem,
  PageSide,
  PalaceObject,
  PalaceObjectType,
  RoomId,
  WorkspaceMode,
} from './types/plurality';

function PluralityWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const pwa = usePWAInstall();
  const isOnline = useOnlineStatus();

  const [mode, setMode] = useState<WorkspaceMode>('notes');
  const [loadingVault, setLoadingVault] = useState(false);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [diaryPages, setDiaryPages] = useState<DiaryPage[]>([]);
  const [strokesByPage, setStrokesByPage] = useState<Record<string, DiaryStroke[]>>({});
  const [tapesByPage, setTapesByPage] = useState<Record<string, DiaryWashiTape[]>>({});
  const [photosByPage, setPhotosByPage] = useState<Record<string, DiaryPhotoAttachment[]>>({});
  const [palaceObjects, setPalaceObjects] = useState<PalaceObject[]>([]);
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [chaptersByBook, setChaptersByBook] = useState<Record<string, BookChapter[]>>({});
  const [loadingChaptersBookId, setLoadingChaptersBookId] = useState<string | null>(null);
  const [customization, setCustomization] = useState<DiaryCustomization>(() =>
    loadDiaryCustomization(),
  );
  const [diarySyncStatus, setDiarySyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'offline' | 'error'
  >('idle');
  const [ambientMix, setAmbientMix] = useState<AmbientMix>(() => loadAmbientMix());

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [palaceFocus, setPalaceFocus] = useState<{ roomId: RoomId; objectId: string | null }>({
    roomId: 'foyer',
    objectId: null,
  });

  const ambientEngineRef = useRef<AmbientSoundEngine | null>(null);
  const customizationRef = useRef<DiaryCustomization>(customization);
  const settingsDocExistsRef = useRef(false);
  const settingsSyncTimerRef = useRef<number | null>(null);
  const tapeUpdateTimersRef = useRef<Map<string, number>>(new Map());
  const photoUpdateTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    customizationRef.current = customization;
  }, [customization]);

  useEffect(() => {
    const engine = new AmbientSoundEngine();
    ambientEngineRef.current = engine;
    const tapeTimers = tapeUpdateTimersRef.current;
    const photoTimers = photoUpdateTimersRef.current;
    return () => {
      engine.dispose();
      ambientEngineRef.current = null;
      if (settingsSyncTimerRef.current !== null) {
        window.clearTimeout(settingsSyncTimerRef.current);
        settingsSyncTimerRef.current = null;
      }
      tapeTimers.forEach((id) => window.clearTimeout(id));
      tapeTimers.clear();
      photoTimers.forEach((id) => window.clearTimeout(id));
      photoTimers.clear();
    };
  }, []);

  useEffect(() => {
    if (!user || showSplash) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, showSplash]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleChangeAmbientMix = useCallback((next: AmbientMix) => {
    setAmbientMix(next);
    saveAmbientMix(next);
    ambientEngineRef.current?.applyMix(next, true);
  }, []);

  const loadVault = useCallback(
    async (uid: string, displayName: string, email: string) => {
      setLoadingVault(true);
      const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
      try {
        await ensureUserProfile(uid, displayName, email);
        const [loadedNotes, loadedPages, loadedObjects, loadedBooks, cloudSettings] =
          await Promise.all([
            fetchNotes(uid),
            fetchDiaryPages(uid),
            fetchPalaceObjects(uid),
            fetchBooks(uid).catch(() => []),
            fetchDiarySettings(uid).catch(() => null),
          ]);
        setNotes(loadedNotes);
        setDiaryPages(loadedPages);
        setPalaceObjects(loadedObjects);
        setBooks(loadedBooks);
        setSelectedNoteId((prev) => prev || loadedNotes[0]?.id || null);
        setActivePageId((prev) => prev || loadedPages[0]?.id || null);

        const localCustom = loadDiaryCustomization();
        if (cloudSettings) {
          const merged = mergeCloudSettings(localCustom, cloudSettings);
          customizationRef.current = merged;
          setCustomization(merged);
          saveDiaryCustomization(merged);
          settingsDocExistsRef.current = true;
          setDiarySyncStatus(onlineNow ? 'synced' : 'offline');
        } else if (onlineNow && !isDefaultDiarySettings(localCustom)) {
          // One-time auto-migration of existing local diary customization to cloud
          try {
            setDiarySyncStatus('syncing');
            await saveDiarySettings(uid, extractCloudSettings(localCustom), false);
            settingsDocExistsRef.current = true;
            setDiarySyncStatus('synced');
          } catch {
            setDiarySyncStatus('error');
          }
        } else {
          settingsDocExistsRef.current = false;
          setDiarySyncStatus(onlineNow ? 'idle' : 'offline');
        }
      } catch (err) {
        console.error('Failed to load vault:', err);
        showToast('Could not load your cloud vault. Please refresh.');
        setDiarySyncStatus(onlineNow ? 'error' : 'offline');
      } finally {
        setLoadingVault(false);
      }
    },
    [showToast],
  );

  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setDiarySyncStatus((prev) => (prev === 'error' ? prev : 'offline'));
      return;
    }
    if (wasOfflineRef.current && user) {
      wasOfflineRef.current = false;
      showToast('Back online — syncing changes...');
      void loadVault(user.uid, user.displayName || 'Archivist', user.email || '');
    }
  }, [isOnline, user, loadVault, showToast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadVault(nextUser.uid, nextUser.displayName || 'Archivist', nextUser.email || '');
      } else {
        setNotes([]);
        setDiaryPages([]);
        setStrokesByPage({});
        setTapesByPage({});
        setPhotosByPage({});
        setPalaceObjects([]);
        setBooks([]);
        setChaptersByBook({});
        setLoadingChaptersBookId(null);
        settingsDocExistsRef.current = false;
        setDiarySyncStatus('idle');
      }
    });
    return unsub;
  }, [loadVault]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out failed:', err);
      showToast('Could not sign out right now.');
    }
  };

  const handleSeedStarter = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedStarterVault(user.uid);
      await markStarterSeeded(user.uid);
      await loadVault(user.uid, user.displayName || 'Archivist', user.email || '');
      showToast('Starter vault loaded across Notes, Strings, Diary, and Palace.');
    } catch (err) {
      console.error(err);
      showToast('Failed to load starter vault.');
    } finally {
      setSeeding(false);
    }
  };

  // ---------- Notes Handlers ----------
  const handleCreateNote = async (title = 'Untitled Note', folder = 'Inbox') => {
    if (!user) return;
    setSavingState('saving');
    try {
      const created = await createNote(user.uid, {
        title,
        content: '',
        folder,
        tags: [],
        linkedNoteIds: [],
      });
      setNotes((prev) => [created, ...prev]);
      setSelectedNoteId(created.id);
      setMode('notes');
      setSavingState('saved');
    } catch {
      setSavingState('error');
      showToast('Could not create note.');
    }
  };

  const handleSaveNote = async (
    id: string,
    patch: { title: string; content: string; folder: string; tags: string[] },
  ) => {
    if (!user) return;
    setSavingState('saving');
    const current = notes.find((n) => n.id === id);
    const linkedNoteIds = resolveLinkedNoteIds(
      patch.content,
      notes,
      id,
      current?.linkedNoteIds || [],
    );
    try {
      await updateNote(user.uid, id, {
        ...patch,
        linkedNoteIds,
      });
      setNotes((prev) =>
        prev.map((n) =>
          n.id === id
            ? {
                ...n,
                title: patch.title.trim() || 'Untitled Note',
                content: patch.content,
                folder: patch.folder.trim() || 'Inbox',
                tags: patch.tags,
                linkedNoteIds,
                updatedAtMs: Date.now(),
              }
            : n,
        ),
      );
      setSavingState('saved');
    } catch {
      setSavingState('error');
      showToast('Could not save note changes.');
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!user) return;
    try {
      await deleteNote(user.uid, id);
      const remaining = notes.filter((n) => n.id !== id);
      setNotes(remaining);
      setSelectedNoteId(remaining[0]?.id || null);
      showToast('Note removed.');
    } catch {
      showToast('Could not delete note.');
    }
  };

  const handleLinkOrCreateTitle = async (title: string) => {
    const existing = notes.find((n) => n.title.toLowerCase() === title.trim().toLowerCase());
    if (existing) {
      setSelectedNoteId(existing.id);
      return;
    }
    await handleCreateNote(title.trim(), 'Inbox');
  };

  // ---------- Strings Direct Linking ----------
  const handleConnectNotes = async (sourceNoteId: string, targetNoteId: string) => {
    if (!user) return;
    const source = notes.find((n) => n.id === sourceNoteId);
    const target = notes.find((n) => n.id === targetNoteId);
    if (!source || !target) return;
    if (source.linkedNoteIds.includes(targetNoteId)) {
      showToast(`Already linked to ${target.title}.`);
      return;
    }
    const nextIds = [...source.linkedNoteIds, targetNoteId].slice(0, 50);
    try {
      await updateNote(user.uid, source.id, {
        title: source.title,
        content: source.content,
        folder: source.folder,
        tags: source.tags,
        linkedNoteIds: nextIds,
      });
      setNotes((prev) =>
        prev.map((n) => (n.id === source.id ? { ...n, linkedNoteIds: nextIds } : n)),
      );
      showToast(`Wove string: ${source.title} → ${target.title}`);
    } catch {
      showToast('Could not connect notes.');
    }
  };

  const handleConnectDiaryToNote = async (pageId: string, noteId: string) => {
    if (!user) return;
    const page = diaryPages.find((p) => p.id === pageId);
    const note = notes.find((n) => n.id === noteId);
    if (!page || !note) return;
    if (page.linkedNoteIds.includes(noteId)) {
      showToast(`Already connected to ${note.title}.`);
      return;
    }
    const nextIds = [...page.linkedNoteIds, noteId].slice(0, 20);
    await handleSaveDiaryPage(page.id, {
      dateLabel: page.dateLabel,
      title: page.title,
      leftText: page.leftText,
      rightText: page.rightText,
      leftInkColor: page.leftInkColor,
      rightInkColor: page.rightInkColor,
      leftPenType: page.leftPenType,
      rightPenType: page.rightPenType,
      leftTemplate: page.leftTemplate || 'lined',
      rightTemplate: page.rightTemplate || 'lined',
      linkedNoteIds: nextIds,
    });
    showToast(`Connected Diary Spread ${page.pageNumber} → ${note.title}`);
  };

  // ---------- Diary Handlers ----------
  const handleEnsurePageLoaded = useCallback(
    async (pageId: string) => {
      if (!user) return;
      const needStrokes = !strokesByPage[pageId];
      const needTapes = !tapesByPage[pageId];
      const needPhotos = !photosByPage[pageId];
      if (!needStrokes && !needTapes && !needPhotos) return;

      const tasks: Promise<void>[] = [];
      if (needStrokes) {
        tasks.push(
          fetchDiaryStrokes(user.uid, pageId)
            .then((list) => setStrokesByPage((prev) => ({ ...prev, [pageId]: list })))
            .catch(() => {
              // Keep unloaded on transient failure so retry is possible
            }),
        );
      }
      if (needTapes) {
        tasks.push(
          fetchDiaryWashiTapes(user.uid, pageId)
            .then((list) => setTapesByPage((prev) => ({ ...prev, [pageId]: list })))
            .catch(() => {
              // Ignore transient failure
            }),
        );
      }
      if (needPhotos) {
        tasks.push(
          fetchDiaryPhotoAttachments(user.uid, pageId)
            .then((list) => setPhotosByPage((prev) => ({ ...prev, [pageId]: list })))
            .catch(() => {
              // Ignore transient failure
            }),
        );
      }
      await Promise.all(tasks);
    },
    [user, strokesByPage, tapesByPage, photosByPage],
  );

  const handleCreateDiaryPage = async (): Promise<string | null> => {
    if (!user) return null;
    const nextNum = diaryPages.length > 0 ? Math.max(...diaryPages.map((p) => p.pageNumber)) + 1 : 1;
    const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    try {
      const created = await createDiaryPage(user.uid, {
        pageNumber: nextNum,
        dateLabel: today,
        title: `Entry ${nextNum}`,
      });
      setDiaryPages((prev) => [...prev, created]);
      setStrokesByPage((prev) => ({ ...prev, [created.id]: [] }));
      setTapesByPage((prev) => ({ ...prev, [created.id]: [] }));
      setPhotosByPage((prev) => ({ ...prev, [created.id]: [] }));
      setActivePageId(created.id);
      return created.id;
    } catch {
      showToast('Could not add diary spread.');
      return null;
    }
  };

  const handleSaveDiaryPage = async (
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
  ) => {
    if (!user) return;
    const resolved = resolveLinkedNoteIds(
      `${patch.leftText}\n${patch.rightText}`,
      notes,
      undefined,
      patch.linkedNoteIds,
    ).slice(0, 20);
    const normalizedPatch = {
      ...patch,
      leftTemplate: patch.leftTemplate || 'lined',
      rightTemplate: patch.rightTemplate || 'lined',
      linkedNoteIds: resolved,
    };
    try {
      await updateDiaryPage(user.uid, pageId, normalizedPatch);
      setDiaryPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, ...normalizedPatch, updatedAtMs: Date.now() } : p,
        ),
      );
    } catch {
      showToast('Could not save diary spread.');
    }
  };

  const handleAddStroke = async (
    pageId: string,
    stroke: Omit<DiaryStroke, 'id' | 'ownerId' | 'createdAtMs'>,
  ) => {
    if (!user) return;
    try {
      const created = await addDiaryStroke(user.uid, pageId, stroke);
      setStrokesByPage((prev) => ({
        ...prev,
        [pageId]: [...(prev[pageId] || []), created],
      }));
    } catch {
      showToast('Could not save ink stroke.');
    }
  };

  const handleDeleteStroke = async (pageId: string, strokeId: string) => {
    if (!user) return;
    const prevList = strokesByPage[pageId] || [];
    const removed = prevList.find((s) => s.id === strokeId);
    if (!removed) return;
    // Optimistically remove immediately so erasing feels crisp while dragging
    setStrokesByPage((prev) => ({
      ...prev,
      [pageId]: (prev[pageId] || []).filter((s) => s.id !== strokeId),
    }));
    try {
      await deleteDiaryStroke(user.uid, pageId, strokeId);
    } catch {
      setStrokesByPage((prev) => ({
        ...prev,
        [pageId]: prev[pageId] ? [...prev[pageId], removed] : [removed],
      }));
      showToast('Could not erase stroke.');
    }
  };

  const handleUndoStroke = async (pageId: string, pageSide: PageSide) => {
    if (!user) return;
    const current = strokesByPage[pageId] || [];
    const target = [...current].reverse().find((s) => s.pageSide === pageSide);
    if (!target) return;
    try {
      await deleteDiaryStroke(user.uid, pageId, target.id);
      setStrokesByPage((prev) => ({
        ...prev,
        [pageId]: (prev[pageId] || []).filter((s) => s.id !== target.id),
      }));
    } catch {
      showToast('Could not undo stroke.');
    }
  };

  const handleClearSideStrokes = async (pageId: string, pageSide: PageSide) => {
    if (!user) return;
    const ids = (strokesByPage[pageId] || [])
      .filter((s) => s.pageSide === pageSide)
      .map((s) => s.id);
    if (ids.length === 0) return;
    try {
      await clearDiarySideStrokes(user.uid, pageId, ids);
      setStrokesByPage((prev) => ({
        ...prev,
        [pageId]: (prev[pageId] || []).filter((s) => s.pageSide !== pageSide),
      }));
    } catch {
      showToast('Could not clear ink.');
    }
  };

  // ---------- Diary Customization Cloud Sync ----------
  const handleUpdateCustomization = useCallback(
    (updater: (prev: DiaryCustomization) => DiaryCustomization) => {
      const prev = customizationRef.current;
      const next = updater(prev);
      customizationRef.current = next;
      setCustomization(next);
      saveDiaryCustomization(next);

      if (!user) return;
      const prevCloud = extractCloudSettings(prev);
      const nextCloud = extractCloudSettings(next);
      if (JSON.stringify(prevCloud) === JSON.stringify(nextCloud)) {
        // Local-only PDF image change — skip Firestore write
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setDiarySyncStatus('offline');
        return;
      }

      setDiarySyncStatus('syncing');
      if (settingsSyncTimerRef.current !== null) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
      const uid = user.uid;
      settingsSyncTimerRef.current = window.setTimeout(() => {
        settingsSyncTimerRef.current = null;
        const latestCloud = extractCloudSettings(customizationRef.current);
        void saveDiarySettings(uid, latestCloud, settingsDocExistsRef.current)
          .then(() => {
            settingsDocExistsRef.current = true;
            setDiarySyncStatus('synced');
          })
          .catch(() => {
            setDiarySyncStatus(
              typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
            );
          });
      }, 1200);
    },
    [user],
  );

  // ---------- Diary Washi Tape Handlers ----------
  const handleAddWashiTape = async (
    pageId: string,
    tape: Omit<DiaryWashiTape, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>,
  ): Promise<DiaryWashiTape | null> => {
    if (!user) return null;
    const existing = tapesByPage[pageId] || [];
    if (existing.length >= 16) {
      showToast('Maximum 16 washi tape strips per spread.');
      return null;
    }
    try {
      const created = await addDiaryWashiTape(user.uid, pageId, tape);
      setTapesByPage((prev) => ({
        ...prev,
        [pageId]: [...(prev[pageId] || []), created],
      }));
      return created;
    } catch {
      showToast('Could not save washi tape.');
      return null;
    }
  };

  const handleUpdateWashiTape = useCallback(
    (
      pageId: string,
      tapeId: string,
      patch: Pick<
        DiaryWashiTape,
        'pageSide' | 'pattern' | 'color' | 'x' | 'y' | 'length' | 'width' | 'rotation'
      >,
    ) => {
      if (!user) return;
      setTapesByPage((prev) => ({
        ...prev,
        [pageId]: (prev[pageId] || []).map((t) =>
          t.id === tapeId ? { ...t, ...patch, updatedAtMs: Date.now() } : t,
        ),
      }));
      const prevTimer = tapeUpdateTimersRef.current.get(tapeId);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
      }
      const uid = user.uid;
      const timerId = window.setTimeout(() => {
        tapeUpdateTimersRef.current.delete(tapeId);
        void updateDiaryWashiTape(uid, pageId, tapeId, patch).catch(() => {
          showToast('Could not sync washi tape change.');
        });
      }, 420);
      tapeUpdateTimersRef.current.set(tapeId, timerId);
    },
    [user, showToast],
  );

  const handleDeleteWashiTape = async (pageId: string, tapeId: string) => {
    if (!user) return;
    const pendingTimer = tapeUpdateTimersRef.current.get(tapeId);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      tapeUpdateTimersRef.current.delete(tapeId);
    }
    const prevList = tapesByPage[pageId] || [];
    const removed = prevList.find((t) => t.id === tapeId);
    if (!removed) return;
    setTapesByPage((prev) => ({
      ...prev,
      [pageId]: (prev[pageId] || []).filter((t) => t.id !== tapeId),
    }));
    try {
      await deleteDiaryWashiTape(user.uid, pageId, tapeId);
    } catch {
      setTapesByPage((prev) => ({
        ...prev,
        [pageId]: prev[pageId] ? [...prev[pageId], removed] : [removed],
      }));
      showToast('Could not remove washi tape.');
    }
  };

  // ---------- Diary Cloud Photo Handlers ----------
  const handleAddCloudPhoto = async (
    pageId: string,
    input: {
      pageSide: PageSide;
      dataUrl: string;
      x: number;
      y: number;
      width: number;
      rotation: number;
      caption: string;
    },
  ) => {
    if (!user) return;
    const existing = photosByPage[pageId] || [];
    if (existing.length >= 6) {
      showToast('Maximum 6 cloud photos per spread.');
      return;
    }
    setDiarySyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing');
    try {
      const created = await addDiaryPhotoAttachment(user.uid, pageId, input);
      setPhotosByPage((prev) => ({
        ...prev,
        [pageId]: [...(prev[pageId] || []), created],
      }));
      setDiarySyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced');
    } catch {
      setDiarySyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      showToast('Could not sync photo to cloud.');
    }
  };

  const handleUpdateCloudPhoto = useCallback(
    (
      pageId: string,
      photoId: string,
      patch: Pick<DiaryPhotoAttachment, 'pageSide' | 'x' | 'y' | 'width' | 'rotation' | 'caption'>,
    ) => {
      if (!user) return;
      setPhotosByPage((prev) => ({
        ...prev,
        [pageId]: (prev[pageId] || []).map((p) =>
          p.id === photoId ? { ...p, ...patch, updatedAtMs: Date.now() } : p,
        ),
      }));
      const prevTimer = photoUpdateTimersRef.current.get(photoId);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
      }
      const uid = user.uid;
      setDiarySyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'syncing');
      const timerId = window.setTimeout(() => {
        photoUpdateTimersRef.current.delete(photoId);
        void updateDiaryPhotoAttachment(uid, pageId, photoId, patch)
          .then(() => {
            setDiarySyncStatus(
              typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
            );
          })
          .catch(() => {
            setDiarySyncStatus(
              typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
            );
            showToast('Could not sync photo change.');
          });
      }, 700);
      photoUpdateTimersRef.current.set(photoId, timerId);
    },
    [user, showToast],
  );

  const handleDeleteCloudPhoto = async (pageId: string, photoId: string) => {
    if (!user) return;
    const pendingTimer = photoUpdateTimersRef.current.get(photoId);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      photoUpdateTimersRef.current.delete(photoId);
    }
    const prevList = photosByPage[pageId] || [];
    const removed = prevList.find((p) => p.id === photoId);
    if (!removed) return;
    setPhotosByPage((prev) => ({
      ...prev,
      [pageId]: (prev[pageId] || []).filter((p) => p.id !== photoId),
    }));
    try {
      await deleteDiaryPhotoAttachment(user.uid, pageId, photoId);
      setDiarySyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced');
    } catch {
      setPhotosByPage((prev) => ({
        ...prev,
        [pageId]: prev[pageId] ? [...prev[pageId], removed] : [removed],
      }));
      setDiarySyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      showToast('Could not remove cloud photo.');
    }
  };

  // ---------- Memory Palace Handlers ----------
  const handlePlaceObject = async (input: {
    roomId: RoomId;
    anchorId: string;
    objectType: PalaceObjectType;
    label: string;
    noteId: string;
    accentColor: string;
  }) => {
    if (!user) return;
    try {
      const created = await createPalaceObject(user.uid, input);
      setPalaceObjects((prev) => [...prev, created]);
      showToast(`Placed ${created.label} in the Memory Palace.`);
    } catch {
      showToast('Could not place object.');
    }
  };

  const handleUpdateObject = async (
    id: string,
    patch: Pick<PalaceObject, 'roomId' | 'anchorId' | 'objectType' | 'label' | 'noteId' | 'accentColor'>,
  ) => {
    if (!user) return;
    try {
      await updatePalaceObject(user.uid, id, patch);
      setPalaceObjects((prev) =>
        prev.map((o) => (o.id === id ? { ...o, ...patch, updatedAtMs: Date.now() } : o)),
      );
    } catch {
      showToast('Could not update object.');
    }
  };

  const handleDeleteObject = async (id: string) => {
    if (!user) return;
    try {
      await deletePalaceObject(user.uid, id);
      setPalaceObjects((prev) => prev.filter((o) => o.id !== id));
      showToast('Removed object from room.');
    } catch {
      showToast('Could not remove object.');
    }
  };

  // ---------- Library Multi-Chapter Books Handlers ----------
  const handleEnsureBookChapters = useCallback(
    async (bookId: string) => {
      if (!user || chaptersByBook[bookId]) return;
      setLoadingChaptersBookId(bookId);
      try {
        const list = await fetchBookChapters(user.uid, bookId);
        setChaptersByBook((prev) => ({ ...prev, [bookId]: list }));
      } catch {
        showToast('Could not load book chapters.');
      } finally {
        setLoadingChaptersBookId((prev) => (prev === bookId ? null : prev));
      }
    },
    [user, chaptersByBook, showToast],
  );

  const handleCreateBook = async (input: {
    title: string;
    subtitle: string;
    author: string;
    shelf: string;
    synopsis: string;
    coverColor: string;
    foilStyle: BookFoilStyle;
  }): Promise<LibraryBook | null> => {
    if (!user) return null;
    if (books.length >= 50) {
      showToast('Maximum 50 books in your library.');
      return null;
    }
    try {
      const { book, initialChapter } = await createBook(user.uid, input);
      setBooks((prev) => [book, ...prev]);
      setChaptersByBook((prev) => ({ ...prev, [book.id]: [initialChapter] }));
      showToast(`Bound "${book.title}" onto the Books shelf.`);
      return book;
    } catch {
      showToast('Could not create book.');
      return null;
    }
  };

  const handleUpdateBook = async (
    bookId: string,
    patch: Pick<
      LibraryBook,
      'title' | 'subtitle' | 'author' | 'shelf' | 'synopsis' | 'coverColor' | 'foilStyle' | 'chapterCount'
    >,
  ) => {
    if (!user) return;
    try {
      await updateBook(user.uid, bookId, patch);
      setBooks((prev) =>
        prev.map((b) => (b.id === bookId ? { ...b, ...patch, updatedAtMs: Date.now() } : b)),
      );
      showToast('Book details saved.');
    } catch {
      showToast('Could not update book details.');
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    if (!user) return;
    const chapIds = (chaptersByBook[bookId] || []).map((c) => c.id);
    try {
      await deleteBook(user.uid, bookId, chapIds);
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      setChaptersByBook((prev) => {
        const next = { ...prev };
        delete next[bookId];
        return next;
      });
      showToast('Removed book from your library.');
    } catch {
      showToast('Could not delete book.');
    }
  };

  const handleCreateChapter = async (bookId: string, title?: string): Promise<BookChapter | null> => {
    if (!user) return null;
    const existing = chaptersByBook[bookId] || [];
    if (existing.length >= 60) {
      showToast('Maximum 60 chapters per book.');
      return null;
    }
    const book = books.find((b) => b.id === bookId);
    try {
      const created = await createBookChapter(user.uid, bookId, {
        order: existing.length,
        title: title || `Chapter ${existing.length + 1}`,
        content: '',
      });
      const nextCount = existing.length + 1;
      setChaptersByBook((prev) => ({
        ...prev,
        [bookId]: [...(prev[bookId] || []), created],
      }));
      if (book) {
        setBooks((prev) =>
          prev.map((b) =>
            b.id === bookId ? { ...b, chapterCount: nextCount, updatedAtMs: Date.now() } : b,
          ),
        );
        void updateBook(user.uid, bookId, {
          title: book.title,
          subtitle: book.subtitle,
          author: book.author,
          shelf: book.shelf,
          synopsis: book.synopsis,
          coverColor: book.coverColor,
          foilStyle: book.foilStyle,
          chapterCount: nextCount,
        }).catch(() => {});
      }
      return created;
    } catch {
      showToast('Could not add chapter.');
      return null;
    }
  };

  const handleUpdateChapter = async (
    bookId: string,
    chapterId: string,
    patch: { order: number; title: string; content: string },
  ) => {
    if (!user) return;
    try {
      const wordCount = await updateBookChapter(user.uid, bookId, chapterId, patch);
      setChaptersByBook((prev) => ({
        ...prev,
        [bookId]: (prev[bookId] || []).map((c) =>
          c.id === chapterId
            ? { ...c, order: patch.order, title: patch.title, content: patch.content, wordCount, updatedAtMs: Date.now() }
            : c,
        ),
      }));
    } catch {
      showToast('Could not save chapter changes.');
    }
  };

  const handleDeleteChapter = async (bookId: string, chapterId: string) => {
    if (!user) return;
    const prevList = chaptersByBook[bookId] || [];
    const remaining = prevList
      .filter((c) => c.id !== chapterId)
      .map((c, idx) => ({ ...c, order: idx }));
    setChaptersByBook((prev) => ({ ...prev, [bookId]: remaining }));
    const book = books.find((b) => b.id === bookId);
    try {
      await deleteBookChapter(user.uid, bookId, chapterId);
      if (remaining.length > 0) {
        await reorderBookChapters(user.uid, bookId, remaining);
      }
      if (book) {
        setBooks((prev) =>
          prev.map((b) =>
            b.id === bookId ? { ...b, chapterCount: remaining.length, updatedAtMs: Date.now() } : b,
          ),
        );
        void updateBook(user.uid, bookId, {
          title: book.title,
          subtitle: book.subtitle,
          author: book.author,
          shelf: book.shelf,
          synopsis: book.synopsis,
          coverColor: book.coverColor,
          foilStyle: book.foilStyle,
          chapterCount: remaining.length,
        }).catch(() => {});
      }
    } catch {
      setChaptersByBook((prev) => ({ ...prev, [bookId]: prevList }));
      showToast('Could not delete chapter.');
    }
  };

  const handleReorderChapters = async (bookId: string, nextOrdered: BookChapter[]) => {
    if (!user) return;
    const prevList = chaptersByBook[bookId] || [];
    setChaptersByBook((prev) => ({ ...prev, [bookId]: nextOrdered }));
    try {
      await reorderBookChapters(user.uid, bookId, nextOrdered);
    } catch {
      setChaptersByBook((prev) => ({ ...prev, [bookId]: prevList }));
      showToast('Could not reorder chapters.');
    }
  };

  const handleJumpToMode = (
    targetMode: WorkspaceMode,
    context?: { noteId?: string; pageId?: string; roomId?: RoomId; objectId?: string },
  ) => {
    if (context?.noteId) setSelectedNoteId(context.noteId);
    if (context?.pageId) setActivePageId(context.pageId);
    if (context?.roomId) {
      setPalaceFocus({ roomId: context.roomId, objectId: context.objectId || null });
    }
    setMode(targetMode);
  };

  const handleOpenNoteByTitle = (title: string) => {
    const found = notes.find((n) => n.title.trim().toLowerCase() === title.trim().toLowerCase());
    if (found) {
      setSelectedNoteId(found.id);
      setMode('notes');
    } else {
      void handleCreateNote(title.trim(), 'Inbox');
    }
  };

  if (showSplash) {
    return (
      <>
        <LunarSplash
          isSignedIn={Boolean(user)}
          loading={!authReady}
          onComplete={() => setShowSplash(false)}
        />
        <InstallAppModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
          isInstallable={pwa.isInstallable}
          isInstalled={pwa.isInstalled}
          detectedPlatform={pwa.platform}
          onInstall={pwa.install}
        />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <SignInScreen
          onSignIn={() => void handleSignIn()}
          loading={signingIn}
          error={authError}
          onReplaySplash={() => setShowSplash(true)}
          showInstallButton={!pwa.isInstalled}
          onOpenInstall={() => setInstallModalOpen(true)}
          onOpenAppearance={() => setAppearanceOpen(true)}
        />
        <AppearanceSheet
          open={appearanceOpen}
          onClose={() => setAppearanceOpen(false)}
          showInstallAction={!pwa.isInstalled}
          onOpenInstall={() => setInstallModalOpen(true)}
        />
        <InstallAppModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
          isInstallable={pwa.isInstallable}
          isInstalled={pwa.isInstalled}
          detectedPlatform={pwa.platform}
          onInstall={pwa.install}
        />
      </>
    );
  }

  const navModes: { id: WorkspaceMode; label: string; icon: typeof BookOpen }[] = [
    { id: 'notes', label: 'Notes', icon: BookOpen },
    { id: 'strings', label: 'Strings', icon: Network },
    { id: 'diary', label: 'Diary', icon: PenTool },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'palace', label: 'Palace', icon: Landmark },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--text-primary)]">
      {/* Material 3 + One UI 9 Top Bar */}
      <header className="relative z-30 flex h-[60px] shrink-0 items-center justify-between gap-4 border-b border-[var(--outline-subtle)] bg-[var(--surface)] px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setMode('notes')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus:outline-none"
          title="Enter Plurality Notes"
        >
          <LunarMoonLogo size={26} />
          <span className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Plurality
          </span>
        </button>

        {/* Desktop Segmented Mode Switcher */}
        <nav
          className="hidden items-center gap-1 rounded-full bg-[var(--surface-container)] p-1 md:flex"
          aria-label="Workspace modes"
        >
          {navModes.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--accent-text)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="Quick search and commands"
            title="Quick Search (Ctrl/Cmd + K)"
            className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-container)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Search</span>
            <kbd className="hidden rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] xl:inline">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setAiDrawerOpen(true)}
            className="hidden items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)] transition-opacity hover:opacity-85 sm:flex whitespace-nowrap shrink-0"
            title="Ask Your Vault AI"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={() => setAppearanceOpen(true)}
            aria-label="Theme, font and color mode"
            title="Appearance (Themes, Fonts & Mode)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-high)] hover:text-[var(--text-primary)]"
          >
            <Palette className="h-4 w-4" />
          </button>

          {!pwa.isInstalled && (
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="hidden items-center gap-1.5 rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-high)] lg:flex whitespace-nowrap shrink-0"
              title="Install Plurality on Windows, macOS, or Android"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Get App</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCreateNote('Untitled Note', 'Inbox')}
            className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Note</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            title={`Sign out (${user.email || user.displayName || 'User'})`}
            aria-label="Sign out"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Viewport */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {loadingVault ? (
          <div className="flex h-full w-full items-center justify-center text-sm text-[var(--text-secondary)]">
            Loading your cloud vault...
          </div>
        ) : mode === 'notes' ? (
          <NotesView
            notes={notes}
            diaryPages={diaryPages}
            palaceObjects={palaceObjects}
            selectedNoteId={selectedNoteId}
            onSelectNote={setSelectedNoteId}
            onCreateNote={handleCreateNote}
            onSaveNote={handleSaveNote}
            onDeleteNote={handleDeleteNote}
            onJumpToMode={handleJumpToMode}
            onLinkOrCreateTitle={handleLinkOrCreateTitle}
            onSeedStarter={notes.length === 0 ? handleSeedStarter : undefined}
            seeding={seeding}
            savingState={savingState}
          />
        ) : mode === 'strings' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center text-sm text-[var(--text-secondary)]">
                Weaving Strings...
              </div>
            }
          >
            <StringsView
              notes={notes}
              diaryPages={diaryPages}
              palaceObjects={palaceObjects}
              onConnectNotes={handleConnectNotes}
              onConnectDiaryToNote={handleConnectDiaryToNote}
              onJumpToMode={handleJumpToMode}
            />
          </Suspense>
        ) : mode === 'diary' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#0B0C10] text-sm text-[#C6C9D2]">
                Opening 3D Diary...
              </div>
            }
          >
            <Diary3DView
              pages={diaryPages}
              strokesByPage={strokesByPage}
              tapesByPage={tapesByPage}
              photosByPage={photosByPage}
              customization={customization}
              syncStatus={diarySyncStatus}
              ambientMix={ambientMix}
              notes={notes}
              activePageId={activePageId}
              onSelectPage={setActivePageId}
              onEnsurePageLoaded={handleEnsurePageLoaded}
              onCreatePage={handleCreateDiaryPage}
              onSavePage={handleSaveDiaryPage}
              onAddStroke={handleAddStroke}
              onDeleteStroke={handleDeleteStroke}
              onUndoStroke={handleUndoStroke}
              onClearSideStrokes={handleClearSideStrokes}
              onAddWashiTape={handleAddWashiTape}
              onUpdateWashiTape={handleUpdateWashiTape}
              onDeleteWashiTape={handleDeleteWashiTape}
              onUpdateCustomization={handleUpdateCustomization}
              onAddCloudPhoto={handleAddCloudPhoto}
              onUpdateCloudPhoto={handleUpdateCloudPhoto}
              onDeleteCloudPhoto={handleDeleteCloudPhoto}
              onChangeAmbientMix={handleChangeAmbientMix}
              onTapePlaceSound={() => ambientEngineRef.current?.playTapePress()}
              onOpenNote={(noteId) => handleJumpToMode('notes', { noteId })}
            />
          </Suspense>
        ) : mode === 'library' ? (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#140F0C] text-sm text-[#D6C8B6]">
                Opening Grand Library...
              </div>
            }
          >
            <Library3DView
              notes={notes}
              diaryPages={diaryPages}
              books={books}
              chaptersByBook={chaptersByBook}
              loadingChaptersBookId={loadingChaptersBookId}
              diaryCover={customization.cover}
              ambientMix={ambientMix}
              onChangeAmbientMix={handleChangeAmbientMix}
              onOpenNote={(noteId) => handleJumpToMode('notes', { noteId })}
              onOpenDiary={(pageId) => handleJumpToMode('diary', pageId ? { pageId } : undefined)}
              onEnsureBookChapters={handleEnsureBookChapters}
              onCreateBook={handleCreateBook}
              onUpdateBook={handleUpdateBook}
              onDeleteBook={handleDeleteBook}
              onCreateChapter={handleCreateChapter}
              onUpdateChapter={handleUpdateChapter}
              onDeleteChapter={handleDeleteChapter}
              onReorderChapters={handleReorderChapters}
            />
          </Suspense>
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#0B0C10] text-sm text-[#C6C9D2]">
                Entering Memory Palace...
              </div>
            }
          >
            <MemoryPalaceView
              notes={notes}
              palaceObjects={palaceObjects}
              initialRoomId={palaceFocus.roomId}
              initialObjectId={palaceFocus.objectId}
              onPlaceObject={handlePlaceObject}
              onUpdateObject={handleUpdateObject}
              onDeleteObject={handleDeleteObject}
              onOpenNote={(noteId) => handleJumpToMode('notes', { noteId })}
              onOpenStrings={() => setMode('strings')}
              onOpenLibrary={() => setMode('library')}
            />
          </Suspense>
        )}
      </main>

      {/* One UI 9 style floating mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="m3-elevated fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1.5 md:hidden"
      >
        {navModes.map((item) => {
          const Icon = item.icon;
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {active && <span>{item.label}</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAiDrawerOpen(true)}
          aria-label="Ask AI"
          className="flex items-center justify-center rounded-full bg-[var(--accent)] px-3 py-2 text-[var(--accent-contrast)] shrink-0"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </nav>

      {toast && (
        <div className="m3-elevated fixed top-[70px] left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
          {toast}
        </div>
      )}

      {!isOnline && (
        <div className="m3-elevated fixed bottom-20 left-4 z-50 rounded-full px-4 py-1.5 text-xs font-medium text-[var(--accent-text)] md:bottom-4">
          Offline — edits save locally and auto-sync when online
        </div>
      )}

      <AppearanceSheet
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        showInstallAction={!pwa.isInstalled}
        onOpenInstall={() => setInstallModalOpen(true)}
      />

      <VaultAIDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        notes={notes}
        diaryPages={diaryPages}
        onOpenNoteByTitle={handleOpenNoteByTitle}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        notes={notes}
        diaryPages={diaryPages}
        books={books}
        onJumpToMode={handleJumpToMode}
        onCreateNote={() => void handleCreateNote('Untitled Note', 'Inbox')}
        onCreateSpread={() => {
          setMode('diary');
          void handleCreateDiaryPage();
        }}
        onOpenAppearance={() => setAppearanceOpen(true)}
        onOpenAI={() => setAiDrawerOpen(true)}
        onApplyAmbientMix={(mix, label) => {
          handleChangeAmbientMix(mix);
          showToast(mix.muted ? 'Ambient sound paused.' : `Soundscape: ${label}`);
        }}
      />

      <InstallAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        isInstallable={pwa.isInstallable}
        isInstalled={pwa.isInstalled}
        detectedPlatform={pwa.platform}
        onInstall={pwa.install}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PluralityWorkspace />
    </ErrorBoundary>
  );
}
