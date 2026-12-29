import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudRain,
  List,
  Plus,
  Search,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BookChapter,
  BookFoilStyle,
  DiaryPage,
  LibraryBook,
  NoteItem,
  ShelfItem,
  ShelfItemKind,
} from '../types/plurality';
import { DiaryCoverConfig } from '../types/diaryCustomization';
import { AmbientMix } from '../lib/ambientAudio';
import {
  ARCHIVE_COVER_SWATCHES,
  buildInteractiveBookMesh,
  buildUnifiedShelfItems,
  buildVictorianLibraryHall,
  computeLibraryLayout,
  LIBRARY_CAMERA_PRESETS,
  LibraryBayId,
  LibraryBookMeshEntry,
  playLibraryBookSlide,
} from '../lib/libraryBuilders';
import { createWebGLSoftwareGuard } from '../lib/proceduralTextures';
import { AmbientSoundPopover } from './AmbientSoundPopover';
import { BookStudioDrawer } from './BookStudioDrawer';

interface Library3DViewProps {
  notes: NoteItem[];
  diaryPages: DiaryPage[];
  books: LibraryBook[];
  chaptersByBook: Record<string, BookChapter[]>;
  loadingChaptersBookId: string | null;
  diaryCover: DiaryCoverConfig;
  ambientMix: AmbientMix;
  onChangeAmbientMix: (next: AmbientMix) => void;
  onOpenNote: (noteId: string) => void;
  onOpenDiary: (pageId?: string) => void;
  onEnsureBookChapters: (bookId: string) => Promise<void>;
  onCreateBook: (input: {
    title: string;
    subtitle: string;
    author: string;
    shelf: string;
    synopsis: string;
    coverColor: string;
    foilStyle: BookFoilStyle;
  }) => Promise<LibraryBook | null>;
  onUpdateBook: (
    bookId: string,
    patch: Pick<
      LibraryBook,
      'title' | 'subtitle' | 'author' | 'shelf' | 'synopsis' | 'coverColor' | 'foilStyle' | 'chapterCount'
    >,
  ) => Promise<void>;
  onDeleteBook: (bookId: string) => Promise<void>;
  onCreateChapter: (bookId: string, title?: string) => Promise<BookChapter | null>;
  onUpdateChapter: (
    bookId: string,
    chapterId: string,
    patch: { order: number; title: string; content: string },
  ) => Promise<void>;
  onDeleteChapter: (bookId: string, chapterId: string) => Promise<void>;
  onReorderChapters: (bookId: string, nextOrdered: BookChapter[]) => Promise<void>;
}

const FOIL_CHOICES: { id: BookFoilStyle; label: string }[] = [
  { id: 'brass', label: 'Brass' },
  { id: 'silver', label: 'Silver' },
  { id: 'rose', label: 'Rose' },
  { id: 'blind', label: 'Blind' },
];

export function Library3DView({
  notes,
  diaryPages,
  books,
  chaptersByBook,
  loadingChaptersBookId,
  diaryCover,
  ambientMix,
  onChangeAmbientMix,
  onOpenNote,
  onOpenDiary,
  onEnsureBookChapters,
  onCreateBook,
  onUpdateBook,
  onDeleteBook,
  onCreateChapter,
  onUpdateChapter,
  onDeleteChapter,
  onReorderChapters,
}: Library3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [activeBay, setActiveBay] = useState<LibraryBayId>('all');
  const [dockOpen, setDockOpen] = useState(true);
  const [soundOpen, setSoundOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);

  const [filterKind, setFilterKind] = useState<'all' | ShelfItemKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredItem, setHoveredItem] = useState<ShelfItem | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);

  // New Book Modal state
  const [newBookOpen, setNewBookOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newShelf, setNewShelf] = useState('Original Works');
  const [newSynopsis, setNewSynopsis] = useState('');
  const [newColor, setNewColor] = useState('#4E1E24');
  const [newFoil, setNewFoil] = useState<BookFoilStyle>('brass');
  const [creatingBook, setCreatingBook] = useState(false);

  // Book Studio drawer state
  const [openBookId, setOpenBookId] = useState<string | null>(null);

  const shelfItems = useMemo(
    () => buildUnifiedShelfItems(notes, diaryPages, books, diaryCover),
    [notes, diaryPages, books, diaryCover],
  );

  const layout = useMemo(() => computeLibraryLayout(shelfItems), [shelfItems]);

  const matchingIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const set = new Set<string>();
    shelfItems.forEach((item) => {
      if (filterKind !== 'all' && item.kind !== filterKind) return;
      if (
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.shelfLabel.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q)
      ) {
        set.add(item.id);
      }
    });
    return set;
  }, [shelfItems, filterKind, searchQuery]);

  const filteredList = useMemo(
    () => shelfItems.filter((item) => matchingIds.has(item.id)),
    [shelfItems, matchingIds],
  );

  const selectedItem = useMemo(
    () => shelfItems.find((item) => item.id === selectedItemId) || null,
    [shelfItems, selectedItemId],
  );

  const openBook = useMemo(
    () => books.find((b) => b.id === openBookId) || null,
    [books, openBookId],
  );

  const isFiltering = filterKind !== 'all' || searchQuery.trim().length > 0;
  const ambientActive =
    !ambientMix.muted &&
    (ambientMix.rain > 0.01 || ambientMix.fireplace > 0.01 || ambientMix.wind > 0.01);

  const sceneApiRef = useRef<{
    syncLayout: (nextLayout: ReturnType<typeof computeLibraryLayout>) => void;
    syncHighlights: (ids: Set<string>, activeFilter: boolean, selId: string | null) => void;
    glideToPreset: (bay: LibraryBayId) => void;
    nudgeLadder: (dx: number) => void;
    focusBookById: (id: string | null) => void;
  } | null>(null);

  const callbacksRef = useRef({
    onHover: (item: ShelfItem | null) => setHoveredItem(item),
    onSelect: (id: string | null) => {
      setSelectedItemId(id);
      setConfirmDeleteSelected(false);
      if (id) playLibraryBookSlide();
    },
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = createWebGLSoftwareGuard();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('3D Library graphics are unavailable on this device. Use the shelf index instead.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D view paused while graphics reset.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#140F0C');
    scene.fog = new THREE.FogExp2('#140F0C', 0.048);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.24;

    const camera = new THREE.PerspectiveCamera(
      44,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      60,
    );
    camera.position.set(...LIBRARY_CAMERA_PRESETS.all.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...LIBRARY_CAMERA_PRESETS.all.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.65;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.minAzimuthAngle = -Math.PI * 0.42;
    controls.maxAzimuthAngle = Math.PI * 0.42;
    controls.update();

    // Lighting Rig: Warm candlelit interior + cool moonlit window shaft + soft hemisphere fill
    const hemi = new THREE.HemisphereLight('#8FA8D6', '#3A2316', 0.48);
    scene.add(hemi);

    const moonKey = new THREE.DirectionalLight('#A6BFE6', 0.92);
    moonKey.position.set(0.5, 6.2, -5.2);
    moonKey.target.position.set(0, 0.8, 0.9);
    scene.add(moonKey);
    scene.add(moonKey.target);

    const warmRim = new THREE.DirectionalLight('#FFCA86', 0.72);
    warmRim.position.set(3.8, 4.4, 5.2);
    if (!isSoftwareGl) {
      warmRim.castShadow = true;
      warmRim.shadow.mapSize.set(1024, 1024);
      warmRim.shadow.camera.near = 0.5;
      warmRim.shadow.camera.far = 20;
      warmRim.shadow.camera.left = -8;
      warmRim.shadow.camera.right = 8;
      warmRim.shadow.camera.top = 7;
      warmRim.shadow.camera.bottom = -2;
      warmRim.shadow.bias = -0.0005;
    }
    scene.add(warmRim);

    const hall = buildVictorianLibraryHall();
    scene.add(hall.root);

    const bookGroup = new THREE.Group();
    scene.add(bookGroup);

    let bookEntries: LibraryBookMeshEntry[] = [];
    let currentHoveredId: string | null = null;
    let currentSelectedId: string | null = null;
    let currentMatchingIds = new Set<string>();
    let currentActiveFilter = false;

    const camGoalPos = new THREE.Vector3(...LIBRARY_CAMERA_PRESETS.all.pos);
    const camGoalTarget = new THREE.Vector3(...LIBRARY_CAMERA_PRESETS.all.target);
    let camTransitioning = false;
    let ladderTargetX = hall.ladder.position.x;

    const clearBooks = () => {
      bookEntries.forEach((entry) => {
        bookGroup.remove(entry.group);
        entry.dispose();
      });
      bookEntries = [];
    };

    const applyVisualStates = () => {
      bookEntries.forEach((entry) => {
        const isSel = entry.item.id === currentSelectedId;
        const isHov = entry.item.id === currentHoveredId;
        const isMatch = !currentActiveFilter || currentMatchingIds.has(entry.item.id);
        entry.targetPullOffset = isSel ? 0.56 : isHov ? 0.09 : 0;
        entry.targetYaw = isSel ? (entry.bay === 'books' ? -0.58 : 0.58) : 0;

        const dim = currentActiveFilter && !isMatch && !isSel;
        const glow = isSel ? 0.42 : isHov ? 0.28 : currentActiveFilter && isMatch ? 0.22 : 0;
        const glowHex = isSel ? '#E5BA67' : '#D9AA5B';
        entry.spineMat.emissive.set(glowHex);
        entry.spineMat.emissiveIntensity = glow;
        entry.coverMat.emissive.set(glowHex);
        entry.coverMat.emissiveIntensity = isSel ? 0.14 : 0;
        entry.spineMat.color.set(dim ? '#5A504A' : '#FFFFFF');
        entry.coverMat.color.set(dim ? '#5A504A' : '#FFFFFF');
      });
    };

    const syncLayout = (nextLayout: ReturnType<typeof computeLibraryLayout>) => {
      clearBooks();
      hall.setPlaques(nextLayout.plaques);
      bookEntries = nextLayout.books.map((bp) => {
        const entry = buildInteractiveBookMesh(bp);
        bookGroup.add(entry.group);
        return entry;
      });
      applyVisualStates();
    };

    const focusBookById = (id: string | null) => {
      currentSelectedId = id;
      if (id) {
        const entry = bookEntries.find((e) => e.item.id === id);
        if (entry) {
          ladderTargetX = Math.max(-5.5, Math.min(5.5, entry.homePos.x + (entry.bay === 'books' ? -0.7 : 0.7)));
          const sideOffset = entry.bay === 'books' ? -0.42 : entry.bay === 'notes' ? 0.42 : 0.28;
          camGoalTarget.set(entry.homePos.x, Math.max(1.15, entry.homePos.y), entry.homePos.z + 0.52);
          camGoalPos.set(
            entry.homePos.x + sideOffset,
            Math.max(1.38, entry.homePos.y + 0.18),
            entry.homePos.z + 2.35,
          );
          camTransitioning = true;
        }
      }
      applyVisualStates();
    };

    const glideToPreset = (bay: LibraryBayId) => {
      const p = LIBRARY_CAMERA_PRESETS[bay];
      camGoalPos.set(...p.pos);
      camGoalTarget.set(...p.target);
      camTransitioning = true;
    };

    const nudgeLadder = (dx: number) => {
      ladderTargetX = Math.max(-5.5, Math.min(5.5, ladderTargetX + dx));
    };

    sceneApiRef.current = {
      syncLayout,
      syncHighlights: (ids, activeFilter, selId) => {
        currentMatchingIds = ids;
        currentActiveFilter = activeFilter;
        currentSelectedId = selId;
        applyVisualStates();
      },
      glideToPreset,
      nudgeLadder,
      focusBookById,
    };

    syncLayout(layout);

    // Stop camera auto-glide when user manually orbits
    const onControlStart = () => {
      camTransitioning = false;
    };
    controls.addEventListener('start', onControlStart);

    // Pointer raycasting for hover + click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getHitBook = (clientX: number, clientY: number): LibraryBookMeshEntry | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hitMeshes = bookEntries.map((e) => e.hitMesh);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return null;
      const itemId = hits[0].object.userData.shelfItemId as string | undefined;
      return bookEntries.find((e) => e.item.id === itemId) || null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const hit = getHitBook(e.clientX, e.clientY);
      const nextId = hit ? hit.item.id : null;
      if (nextId !== currentHoveredId) {
        currentHoveredId = nextId;
        renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
        callbacksRef.current.onHover(hit ? hit.item : null);
        applyVisualStates();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > 6) return; // ignore orbit drag
      const hit = getHitBook(e.clientX, e.clientY);
      if (hit) {
        focusBookById(hit.item.id);
        callbacksRef.current.onSelect(hit.item.id);
      } else if (currentSelectedId) {
        focusBookById(null);
        callbacksRef.current.onSelect(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const lerpFactor = reducedMotion ? 1 : Math.min(1, dt * 6.5);

      // Gentle candle flame shimmer
      if (!reducedMotion) {
        hall.flames.forEach((f) => {
          const s = 0.88 + Math.sin(elapsed * 7.5 + f.phase) * 0.1 + Math.sin(elapsed * 13.2 + f.phase) * 0.06;
          f.mesh.scale.set(0.95 + (s - 1) * 0.3, s, 0.95 + (s - 1) * 0.3);
        });
        hall.candleLights.forEach((cl) => {
          cl.light.intensity =
            cl.baseIntensity +
            Math.sin(elapsed * 5.8 + cl.phase) * 0.12 +
            Math.sin(elapsed * 11.4 + cl.phase) * 0.06;
        });
        hall.godRays.forEach((gr) => {
          const mat = gr.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = gr.baseOpacity * (0.9 + Math.sin(elapsed * 0.55 + gr.phase) * 0.12);
        });
        hall.leafShadows.forEach((ls, idx) => {
          ls.rotation.z = Math.sin(elapsed * 0.42 + idx * 1.1) * 0.022;
          ls.position.x = (idx === 0 ? 0.22 : 0.08) + Math.sin(elapsed * 0.36 + idx) * 0.045;
        });
        hall.dustPoints.rotation.y = elapsed * 0.015;
        hall.dustPoints.position.y = Math.sin(elapsed * 0.35) * 0.08;
      }

      // Rolling ladder damped horizontal slide
      hall.ladder.position.x = THREE.MathUtils.lerp(
        hall.ladder.position.x,
        ladderTargetX,
        reducedMotion ? 1 : Math.min(1, dt * 3.8),
      );

      // Book pull-out & yaw animations
      bookEntries.forEach((entry) => {
        entry.pullOffset = THREE.MathUtils.lerp(entry.pullOffset, entry.targetPullOffset, lerpFactor);
        entry.yaw = THREE.MathUtils.lerp(entry.yaw, entry.targetYaw, lerpFactor);
        entry.group.position.z = entry.homePos.z + entry.pullOffset;
        entry.group.rotation.y = entry.yaw;
      });

      if (camTransitioning) {
        const camRate = reducedMotion ? 1 : Math.min(1, dt * 4.2);
        camera.position.lerp(camGoalPos, camRate);
        controls.target.lerp(camGoalTarget, camRate);
        if (camera.position.distanceTo(camGoalPos) < 0.03) {
          camTransitioning = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      clearBooks();
      hall.dispose();
      envTex.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
    // Mount Three.js scene once; subsequent data changes sync via sceneApiRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncLayout(layout);
  }, [layout]);

  useEffect(() => {
    sceneApiRef.current?.syncHighlights(matchingIds, isFiltering, selectedItemId);
  }, [matchingIds, isFiltering, selectedItemId]);

  const handleOpenSelected = async () => {
    if (!selectedItem) return;
    if (selectedItem.kind === 'note') {
      onOpenNote(selectedItem.refId);
    } else if (selectedItem.kind === 'diary') {
      onOpenDiary(selectedItem.diaryPageId);
    } else if (selectedItem.kind === 'book') {
      setOpenBookId(selectedItem.refId);
      await onEnsureBookChapters(selectedItem.refId);
    }
  };

  const handlePutBack = () => {
    setSelectedItemId(null);
    setConfirmDeleteSelected(false);
    sceneApiRef.current?.focusBookById(null);
  };

  const handleJumpToBookFromIndex = (item: ShelfItem) => {
    setIndexOpen(false);
    setSelectedItemId(item.id);
    setConfirmDeleteSelected(false);
    playLibraryBookSlide();
    sceneApiRef.current?.focusBookById(item.id);
  };

  const handleSubmitNewBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creatingBook) return;
    setCreatingBook(true);
    try {
      const created = await onCreateBook({
        title: newTitle.trim(),
        subtitle: newSubtitle.trim(),
        author: newAuthor.trim(),
        shelf: newShelf.trim() || 'Original Works',
        synopsis: newSynopsis.trim(),
        coverColor: newColor,
        foilStyle: newFoil,
      });
      if (created) {
        setNewBookOpen(false);
        setNewTitle('');
        setNewSubtitle('');
        setNewAuthor('');
        setNewSynopsis('');
        setOpenBookId(created.id);
      }
    } finally {
      setCreatingBook(false);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#140F0C]">
      {/* 3D Canvas Mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Top-Left Search & Collection Filter Overlay (solid surface — zero backdrop-filter over WebGL) */}
      <div className="pointer-events-auto absolute top-4 left-4 z-20 flex max-w-[calc(100vw-2rem)] flex-col gap-2">
        <div className="m3-elevated flex items-center gap-2 rounded-full px-3.5 py-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find a book, folder, or note…"
            className="w-44 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:w-56"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'All Shelves' },
              { id: 'note', label: 'Notes' },
              { id: 'diary', label: 'Diary' },
              { id: 'book', label: 'Books' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filterKind === tab.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'm3-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hover Spine Title Cue */}
      {hoveredItem && !selectedItem && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-20 -translate-x-1/2 md:bottom-24">
          <div className="m3-elevated rounded-full px-4 py-1.5 text-center">
            <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
              {hoveredItem.title}
            </span>
            <span className="ml-2 text-xs text-[var(--text-muted)]">· {hoveredItem.shelfLabel}</span>
          </div>
        </div>
      )}

      {/* Selected Book Quick Preview Card */}
      {selectedItem && (
        <aside className="m3-elevated fixed top-20 right-4 z-20 flex w-[min(340px,calc(100vw-2rem))] flex-col gap-3 rounded-[26px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div
                className="mt-0.5 h-12 w-3.5 shrink-0 rounded-sm border border-black/20"
                style={{ backgroundColor: selectedItem.coverColor }}
              />
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-muted)]">{selectedItem.metaPrimary}</div>
                <h3 className="font-display text-xl font-semibold leading-snug text-[var(--text-primary)]">
                  {selectedItem.title}
                </h3>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {selectedItem.metaSecondary}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handlePutBack}
              aria-label="Put book back"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="line-clamp-4 font-display text-sm leading-relaxed text-[var(--text-secondary)]">
            {selectedItem.excerpt}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleOpenSelected()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>
                {selectedItem.kind === 'book'
                  ? 'Open Book Studio'
                  : selectedItem.kind === 'diary'
                    ? 'Open 3D Diary'
                    : 'Open Note'}
              </span>
            </button>
            <button
              type="button"
              onClick={handlePutBack}
              className="rounded-full bg-[var(--surface-container)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-high)] whitespace-nowrap"
            >
              Put Back
            </button>
          </div>

          {selectedItem.kind === 'book' && (
            <div className="border-t border-[var(--outline-subtle)] pt-2.5">
              {!confirmDeleteSelected ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSelected(true)}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete book</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-red-400">Remove permanently?</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteBook(selectedItem.refId);
                        handlePutBack();
                      }}
                      className="rounded-full bg-red-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSelected(false)}
                      className="rounded-full bg-[var(--surface-container)] px-2.5 py-1 text-[var(--text-secondary)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      )}

      {/* Searchable 2D Shelf Index Panel (also serves as accessible fallback) */}
      {(indexOpen || webglError) && (
        <aside className="m3-elevated fixed top-24 left-4 z-30 flex max-h-[60vh] w-[min(340px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px]">
          <div className="flex items-center justify-between border-b border-[var(--outline-subtle)] px-4 py-3">
            <div>
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Shelf Directory</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {webglError || `${filteredList.length} volumes indexed`}
              </p>
            </div>
            {!webglError && (
              <button
                type="button"
                onClick={() => setIndexOpen(false)}
                aria-label="Close directory"
                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-container)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="overflow-y-auto p-2">
            {filteredList.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                No matching titles on the shelves.
              </div>
            ) : (
              filteredList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (webglError) {
                      if (item.kind === 'note') onOpenNote(item.refId);
                      else if (item.kind === 'diary') onOpenDiary(item.diaryPageId);
                      else {
                        setOpenBookId(item.refId);
                        void onEnsureBookChapters(item.refId);
                      }
                    } else {
                      handleJumpToBookFromIndex(item);
                    }
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-[var(--surface-container)]"
                >
                  <span
                    className="h-6 w-2 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.coverColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.metaPrimary}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Ambient Sound Popover */}
      {soundOpen && (
        <AmbientSoundPopover
          mix={ambientMix}
          onChangeMix={onChangeAmbientMix}
          onClose={() => setSoundOpen(false)}
        />
      )}

      {/* Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-20 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center transition-transform duration-200 md:bottom-5 ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-36px)]'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="m3-elevated mb-1.5 flex items-center gap-1.5 rounded-full px-4 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        <div className="m3-elevated flex max-w-[95vw] items-center gap-1.5 overflow-x-auto rounded-full px-2.5 py-2">
          {/* Bay Camera Jump Buttons */}
          {(['all', 'notes', 'diary', 'books', 'table'] as LibraryBayId[]).map((bayId) => (
            <button
              key={bayId}
              type="button"
              onClick={() => {
                setActiveBay(bayId);
                sceneApiRef.current?.glideToPreset(bayId);
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeBay === bayId
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]'
              }`}
            >
              {LIBRARY_CAMERA_PRESETS[bayId].label}
            </button>
          ))}

          <div className="mx-1 h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          {/* Rolling Ladder Controls */}
          <button
            type="button"
            onClick={() => sceneApiRef.current?.nudgeLadder(-1.4)}
            title="Slide rolling ladder left"
            aria-label="Slide rolling ladder left"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => sceneApiRef.current?.nudgeLadder(1.4)}
            title="Slide rolling ladder right"
            aria-label="Slide rolling ladder right"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
          >
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIndexOpen((v) => !v)}
            title="Browse shelf directory"
            aria-label="Browse shelf directory"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
              indexOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]'
            }`}
          >
            <List className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSoundOpen((v) => !v)}
            title="Ambient soundscapes"
            aria-label="Ambient soundscapes"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
              ambientActive || soundOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]'
            }`}
          >
            {ambientActive ? (
              <Volume2 className="h-4 w-4" />
            ) : soundOpen ? (
              <CloudRain className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          <div className="mx-1 h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          <button
            type="button"
            onClick={() => setNewBookOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Book</span>
          </button>
        </div>
      </div>

      {/* New Multi-Chapter Book Modal */}
      {newBookOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create a new book"
          onClick={() => setNewBookOpen(false)}
        >
          <form
            onSubmit={handleSubmitNewBook}
            onClick={(e) => e.stopPropagation()}
            className="m3-elevated w-full max-w-md space-y-4 rounded-[28px] p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                Bind a New Book
              </h3>
              <button
                type="button"
                onClick={() => setNewBookOpen(false)}
                aria-label="Close"
                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--surface-container)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Title</span>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  maxLength={120}
                  placeholder="The Quiet Atlas"
                  className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Subtitle</span>
                  <input
                    value={newSubtitle}
                    onChange={(e) => setNewSubtitle(e.target.value)}
                    maxLength={160}
                    placeholder="Essays & Notes"
                    className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Author</span>
                  <input
                    value={newAuthor}
                    onChange={(e) => setNewAuthor(e.target.value)}
                    maxLength={80}
                    placeholder="Pen name"
                    className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Shelf / Genre</span>
                <input
                  value={newShelf}
                  onChange={(e) => setNewShelf(e.target.value)}
                  maxLength={48}
                  placeholder="Original Works"
                  className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[var(--text-secondary)]">Synopsis</span>
                <textarea
                  value={newSynopsis}
                  onChange={(e) => setNewSynopsis(e.target.value)}
                  rows={2}
                  maxLength={600}
                  placeholder="A short note shown when pulled from the shelf…"
                  className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </label>

              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">Cover Color</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ARCHIVE_COVER_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setNewColor(sw.hex)}
                      title={sw.name}
                      className="h-7 w-7 rounded-full border border-black/15"
                      style={{
                        backgroundColor: sw.hex,
                        outline: newColor === sw.hex ? '2px solid var(--accent)' : 'none',
                        outlineOffset: '2px',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">Foil Finish</span>
                <div className="mt-2 flex gap-1.5">
                  {FOIL_CHOICES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewFoil(opt.id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        newFoil === opt.id
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'bg-[var(--surface-container)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewBookOpen(false)}
                className="rounded-full bg-[var(--surface-container)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newTitle.trim() || creatingBook}
                className="rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
              >
                {creatingBook ? 'Binding…' : 'Create Book'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full-Height Multi-Chapter Book Studio */}
      <BookStudioDrawer
        open={Boolean(openBook)}
        book={openBook}
        chapters={openBook ? chaptersByBook[openBook.id] || [] : []}
        loadingChapters={Boolean(openBook && loadingChaptersBookId === openBook.id)}
        onClose={() => setOpenBookId(null)}
        onUpdateBook={onUpdateBook}
        onDeleteBook={async (id) => {
          await onDeleteBook(id);
          setOpenBookId(null);
          handlePutBack();
        }}
        onCreateChapter={onCreateChapter}
        onUpdateChapter={onUpdateChapter}
        onDeleteChapter={onDeleteChapter}
        onReorderChapters={onReorderChapters}
      />
    </div>
  );
}
