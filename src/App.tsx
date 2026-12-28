import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BookOpen,
  Download,
  Landmark,
  LogOut,
  Network,
  Palette,
  PenTool,
  Plus,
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
import { LunarSplash } from './components/LunarSplash';
import { LunarMoonLogo } from './components/LunarMoonLogo';
import { InstallAppModal } from './components/InstallAppModal';
import { AppearanceSheet } from './components/AppearanceSheet';
import { VaultAIDrawer } from './components/VaultAIDrawer';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { auth, googleProvider } from './lib/firebase';
import {
  addDiaryStroke,
  clearDiarySideStrokes,
  createDiaryPage,
  createNote,
  createPalaceObject,
  deleteDiaryStroke,
  deleteNote,
  deletePalaceObject,
  ensureUserProfile,
  fetchDiaryPages,
  fetchDiaryStrokes,
  fetchNotes,
  fetchPalaceObjects,
  markStarterSeeded,
  resolveLinkedNoteIds,
  updateDiaryPage,
  updateNote,
  updatePalaceObject,
} from './lib/vaultService';
import { seedStarterVault } from './lib/starterVault';
import {
  DiaryPage,
  DiaryStroke,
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
  const [palaceObjects, setPalaceObjects] = useState<PalaceObject[]>([]);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [palaceFocus, setPalaceFocus] = useState<{ roomId: RoomId; objectId: string | null }>({
    roomId: 'foyer',
    objectId: null,
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadVault = useCallback(async (uid: string, displayName: string, email: string) => {
    setLoadingVault(true);
    try {
      await ensureUserProfile(uid, displayName, email);
      const [loadedNotes, loadedPages, loadedObjects] = await Promise.all([
        fetchNotes(uid),
        fetchDiaryPages(uid),
        fetchPalaceObjects(uid),
      ]);
      setNotes(loadedNotes);
      setDiaryPages(loadedPages);
      setPalaceObjects(loadedObjects);
      setSelectedNoteId((prev) => prev || loadedNotes[0]?.id || null);
      setActivePageId((prev) => prev || loadedPages[0]?.id || null);
    } catch (err) {
      console.error('Failed to load vault:', err);
      showToast('Could not load your cloud vault. Please refresh.');
    } finally {
      setLoadingVault(false);
    }
  }, [showToast]);

  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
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
        setPalaceObjects([]);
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
      linkedNoteIds: nextIds,
    });
    showToast(`Connected Diary Spread ${page.pageNumber} → ${note.title}`);
  };

  // ---------- Diary Handlers ----------
  const handleEnsurePageLoaded = useCallback(
    async (pageId: string) => {
      if (!user || strokesByPage[pageId]) return;
      try {
        const list = await fetchDiaryStrokes(user.uid, pageId);
        setStrokesByPage((prev) => ({ ...prev, [pageId]: list }));
      } catch {
        // Keep empty array on transient failure
      }
    },
    [user, strokesByPage],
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
    try {
      await updateDiaryPage(user.uid, pageId, {
        ...patch,
        linkedNoteIds: resolved,
      });
      setDiaryPages((prev) =>
        prev.map((p) =>
          p.id === pageId
            ? { ...p, ...patch, linkedNoteIds: resolved, updatedAtMs: Date.now() }
            : p,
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
          <LunarMoonLogo size={26} withRing />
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
              onOpenNote={(noteId) => handleJumpToMode('notes', { noteId })}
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
