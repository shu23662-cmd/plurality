import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Library,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  NoteItem,
  PalaceObject,
  PalaceObjectType,
  RoomAnchor,
  RoomId,
} from '../types/plurality';
import { PALACE_OBJECT_OPTIONS, PALACE_ROOMS, ROOM_BY_ID } from '../lib/constants';
import { buildMansionArchitecture, buildPalaceRelic } from '../lib/palaceBuilders';
import { createWebGLSoftwareGuard } from '../lib/proceduralTextures';
import { suggestPalacePlacement } from '../lib/aiClient';

interface MemoryPalaceViewProps {
  notes: NoteItem[];
  palaceObjects: PalaceObject[];
  initialRoomId?: RoomId;
  initialObjectId?: string | null;
  onPlaceObject: (input: {
    roomId: RoomId;
    anchorId: string;
    objectType: PalaceObjectType;
    label: string;
    noteId: string;
    accentColor: string;
  }) => Promise<void>;
  onUpdateObject: (
    id: string,
    patch: Pick<PalaceObject, 'roomId' | 'anchorId' | 'objectType' | 'label' | 'noteId' | 'accentColor'>,
  ) => Promise<void>;
  onDeleteObject: (id: string) => Promise<void>;
  onOpenNote: (noteId: string) => void;
  onOpenStrings: () => void;
  onOpenLibrary?: () => void;
}

const ACCENT_CHOICES = ['#C9A45C', '#D49A6A', '#8FA8D1', '#7CA89C', '#B04A52'];

export function MemoryPalaceView({
  notes,
  palaceObjects,
  initialRoomId = 'foyer',
  initialObjectId = null,
  onPlaceObject,
  onUpdateObject,
  onDeleteObject,
  onOpenNote,
  onOpenStrings,
  onOpenLibrary,
}: MemoryPalaceViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<RoomId>(initialRoomId);
  const [dockOpen, setDockOpen] = useState(true);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(initialObjectId);
  const [placingAnchor, setPlacingAnchor] = useState<RoomAnchor | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Place / Edit form state
  const [formNoteId, setFormNoteId] = useState<string>('');
  const [formType, setFormType] = useState<PalaceObjectType>('orrery');
  const [formLabel, setFormLabel] = useState<string>('');
  const [formAccent, setFormAccent] = useState<string>('#C9A45C');
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [aiCue, setAiCue] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setActiveRoomId(initialRoomId);
  }, [initialRoomId]);

  useEffect(() => {
    if (initialObjectId) setSelectedObjectId(initialObjectId);
  }, [initialObjectId]);

  const activeRoom = ROOM_BY_ID[activeRoomId] || PALACE_ROOMS[0];
  const selectedObject = useMemo(
    () => palaceObjects.find((o) => o.id === selectedObjectId) || null,
    [palaceObjects, selectedObjectId],
  );
  const linkedNote = useMemo(
    () => (selectedObject ? notes.find((n) => n.id === selectedObject.noteId) || null : null),
    [notes, selectedObject],
  );

  const openAnchors = useMemo(() => {
    const occupied = new Set(palaceObjects.map((o) => o.anchorId));
    return activeRoom.anchors.filter((a) => !occupied.has(a.id));
  }, [activeRoom, palaceObjects]);

  const sceneApiRef = useRef<{
    glideToRoom: (roomId: RoomId) => void;
    syncObjects: (objects: PalaceObject[]) => void;
  } | null>(null);

  const callbacksRef = useRef({
    onSelectObject: (id: string) => {
      setSelectedObjectId(id);
      setPlacingAnchor(null);
    },
    onSelectAnchor: (roomId: RoomId, anchor: RoomAnchor) => {
      setActiveRoomId(roomId);
      setSelectedObjectId(null);
      setPlacingAnchor(anchor);
      setFormNoteId(notes[0]?.id || '');
      setFormLabel(notes[0]?.title || '');
    },
  });
  callbacksRef.current = {
    onSelectObject: (id: string) => {
      setSelectedObjectId(id);
      setPlacingAnchor(null);
    },
    onSelectAnchor: (roomId: RoomId, anchor: RoomAnchor) => {
      setActiveRoomId(roomId);
      setSelectedObjectId(null);
      setPlacingAnchor(anchor);
      const firstNote = notes[0];
      setFormNoteId(firstNote?.id || '');
      setFormLabel(firstNote?.title || '');
    },
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = createWebGLSoftwareGuard();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D Memory Palace context was interrupted.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090A0D');
    scene.fog = new THREE.FogExp2('#090A0D', 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const startRoom = ROOM_BY_ID[activeRoomId] || PALACE_ROOMS[0];
    const camera = new THREE.PerspectiveCamera(
      46,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      90,
    );
    camera.position.set(...startRoom.cameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...startRoom.cameraTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.16;
    controls.minDistance = 2.6;
    controls.maxDistance = 13.5;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xa3b7d8, 0x261e17, 0.72);
    scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xffe0b2, 1.45);
    keyDir.position.set(12, 18, 14);
    scene.add(keyDir);

    const disposables: { dispose: () => void }[] = [];
    buildMansionArchitecture(scene, renderer.capabilities.getMaxAnisotropy(), disposables);

    // Anchor marker rings for open slots
    const anchorRingGeo = new THREE.RingGeometry(0.24, 0.34, 28);
    const anchorMarkers: { roomId: RoomId; anchor: RoomAnchor; mesh: THREE.Mesh }[] = [];
    PALACE_ROOMS.forEach((room) => {
      room.anchors.forEach((anchor) => {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xc9a45c,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.42,
        });
        const ring = new THREE.Mesh(anchorRingGeo, mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(anchor.position[0], anchor.position[1] + 0.015, anchor.position[2]);
        ring.userData = { roomId: room.id, anchor };
        scene.add(ring);
        anchorMarkers.push({ roomId: room.id, anchor, mesh: ring });
      });
    });

    const relicsGroup = new THREE.Group();
    scene.add(relicsGroup);
    let relicMeshes: THREE.Object3D[] = [];

    const desiredCamPos = new THREE.Vector3(...startRoom.cameraPos);
    const desiredTarget = new THREE.Vector3(...startRoom.cameraTarget);
    let camTransitioning = false;

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext>;
      if (typeof gl.fenceSync !== 'function' || typeof gl.getSyncParameter !== 'function' || typeof gl.deleteSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE!, 0);
      gl.flush?.();
      const poll = () => {
        const state = sync && gl.getSyncParameter!(sync, gl.SYNC_STATUS!);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync!(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepAndRender() {
      const dt = Math.min(0.05, clock.getDelta());
      let keepGoing = false;

      if (camTransitioning) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 5.5, dt);

        if (
          camera.position.distanceTo(desiredCamPos) < 0.04 &&
          controls.target.distanceTo(desiredTarget) < 0.04
        ) {
          camTransitioning = false;
        } else {
          keepGoing = true;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const done = () => {
        renderBusy = false;
        if (renderDirty || keepGoing) requestRender();
      };
      if (isSoftwareGl && keepGoing) {
        afterDraw(done);
      } else {
        done();
      }
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        stepAndRender();
      });
    }

    controls.addEventListener('start', () => {
      camTransitioning = false;
    });
    controls.addEventListener('change', requestRender);

    const glideToRoom = (roomId: RoomId) => {
      const room = ROOM_BY_ID[roomId] || PALACE_ROOMS[0];
      desiredCamPos.set(...room.cameraPos);
      desiredTarget.set(...room.cameraTarget);
      camTransitioning = true;
      requestRender();
    };

    const syncObjects = (objects: PalaceObject[]) => {
      while (relicsGroup.children.length > 0) {
        relicsGroup.remove(relicsGroup.children[0]);
      }
      relicMeshes = [];
      const occupied = new Set(objects.map((o) => o.anchorId));

      anchorMarkers.forEach((m) => {
        m.mesh.visible = !occupied.has(m.anchor.id);
      });

      objects.forEach((obj) => {
        const room = ROOM_BY_ID[obj.roomId];
        const anchor = room?.anchors.find((a) => a.id === obj.anchorId);
        if (!anchor) return;
        const relic = buildPalaceRelic(obj.objectType, obj.accentColor, isSoftwareGl);
        relic.position.set(anchor.position[0], anchor.position[1], anchor.position[2]);
        relic.userData = { objectId: obj.id };
        relic.traverse((child) => {
          child.userData = { objectId: obj.id };
        });
        relicsGroup.add(relic);
        relicMeshes.push(relic);
      });

      requestRender();
    };

    sceneApiRef.current = { glideToRoom, syncObjects };
    syncObjects(palaceObjects);

    // Raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const relicHits = raycaster.intersectObjects(relicMeshes, true);
      if (relicHits.length > 0 && relicHits[0].object.userData.objectId) {
        callbacksRef.current.onSelectObject(String(relicHits[0].object.userData.objectId));
        return;
      }

      const visibleMarkers = anchorMarkers.filter((m) => m.mesh.visible).map((m) => m.mesh);
      const anchorHits = raycaster.intersectObjects(visibleMarkers, false);
      if (anchorHits.length > 0 && anchorHits[0].object.userData.anchor) {
        callbacksRef.current.onSelectAnchor(
          anchorHits[0].object.userData.roomId as RoomId,
          anchorHits[0].object.userData.anchor as RoomAnchor,
        );
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current?.syncObjects(palaceObjects);
  }, [palaceObjects]);

  useEffect(() => {
    sceneApiRef.current?.glideToRoom(activeRoomId);
  }, [activeRoomId]);

  const handleConfirmPlacement = async () => {
    if (!placingAnchor || !formNoteId) return;
    await onPlaceObject({
      roomId: activeRoomId,
      anchorId: placingAnchor.id,
      objectType: formType,
      label: formLabel || notes.find((n) => n.id === formNoteId)?.title || 'Memory Relic',
      noteId: formNoteId,
      accentColor: formAccent,
    });
    setPlacingAnchor(null);
  };

  const handleSwapObjectType = async (newType: PalaceObjectType) => {
    if (!selectedObject) return;
    await onUpdateObject(selectedObject.id, {
      roomId: selectedObject.roomId,
      anchorId: selectedObject.anchorId,
      objectType: newType,
      label: selectedObject.label,
      noteId: selectedObject.noteId,
      accentColor: selectedObject.accentColor,
    });
  };

  const roomObjectCount = (roomId: RoomId) =>
    palaceObjects.filter((o) => o.roomId === roomId).length;

  const handleAISuggest = async () => {
    const note = notes.find((n) => n.id === formNoteId);
    if (!note || aiSuggesting) return;
    setAiSuggesting(true);
    setAiError(null);
    try {
      const suggestion = await suggestPalacePlacement(note.title, note.content);
      setFormType(suggestion.objectType);
      setFormAccent(suggestion.accentColor);
      setAiCue(suggestion.memoryCue);
      if (suggestion.roomId !== activeRoomId) {
        setActiveRoomId(suggestion.roomId);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to suggest placement right now.');
    } finally {
      setAiSuggesting(false);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090A0D]">
      <div ref={mountRef} className="h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[var(--app-bg)] px-6 text-center">
          <div className="m3-elevated max-w-md rounded-[28px] p-8">
            <h2 className="font-display text-3xl text-[var(--text-primary)]">
              Memory Palace unavailable
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Room Plaque (light text over atmospheric mansion scene) */}
      <div className="pointer-events-none fixed top-[74px] left-6 z-10">
        <h2 className="font-display text-3xl font-semibold text-[#ECEAE4] drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          {activeRoom.name}
        </h2>
        <p className="font-mono-tabular text-xs text-[#C6C9D2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
          {roomObjectCount(activeRoom.id)} objects placed · {openAnchors.length} open plinths
        </p>
      </div>

      {/* Selected Relic Inspector */}
      {selectedObject && (
        <div className="m3-elevated fixed top-[74px] right-5 z-20 w-80 rounded-[24px] p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--text-secondary)]">
                {ROOM_BY_ID[selectedObject.roomId]?.name} · {selectedObject.objectType}
              </p>
              <h3 className="font-display mt-0.5 truncate text-2xl font-semibold text-[var(--text-primary)]">
                {selectedObject.label}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedObjectId(null)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3 line-clamp-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            {linkedNote?.content || 'This object is ready to be linked to a note.'}
          </p>

          <div className="mt-4 border-t border-[var(--outline-subtle)] pt-3">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">Change relic shape</p>
            <div className="mt-2 grid grid-cols-4 gap-1">
              {PALACE_OBJECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSwapObjectType(opt.id)}
                  className={`rounded-xl py-1.5 text-[10px] font-semibold transition-colors ${
                    selectedObject.objectType === opt.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.name.split(' ').pop()}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            {linkedNote && (
              <button
                type="button"
                onClick={() => onOpenNote(linkedNote.id)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                <span>Open Note</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenStrings}
              className="rounded-full bg-[var(--surface-container)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-high)]"
            >
              Strings
            </button>
            <button
              type="button"
              onClick={async () => {
                await onDeleteObject(selectedObject.id);
                setSelectedObjectId(null);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              title="Remove object"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Place Note as 3D Object Drawer */}
      {placingAnchor && (
        <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 w-[min(680px,94vw)] -translate-x-1/2 rounded-[28px] p-5 md:bottom-[104px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--outline-subtle)] pb-3">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Place on {placingAnchor.label} · {activeRoom.name}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!formNoteId || aiSuggesting}
                onClick={() => void handleAISuggest()}
                className="flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--accent-text)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {aiSuggesting ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>AI Suggest</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlacingAnchor(null);
                  setAiCue(null);
                  setAiError(null);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {aiError && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
              {aiError}
            </p>
          )}
          {aiCue && (
            <p className="mt-3 rounded-2xl bg-[var(--surface-container)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
              <span className="font-semibold text-[var(--accent-text)]">Memory cue: </span>
              {aiCue}
            </p>
          )}

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                Note to anchor
              </label>
              <select
                value={formNoteId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFormNoteId(id);
                  setAiCue(null);
                  const n = notes.find((x) => x.id === id);
                  if (n) setFormLabel(n.title);
                }}
                className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
              >
                {notes.length === 0 && <option value="">No notes yet</option>}
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                Object plaque label
              </label>
              <input
                type="text"
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                placeholder="Label..."
                className="mt-1 w-full rounded-2xl bg-[var(--surface-container)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1">
              {PALACE_OBJECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormType(opt.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    formType === opt.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {ACCENT_CHOICES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setFormAccent(hex)}
                  className="h-4 w-4 rounded-full"
                  style={{
                    backgroundColor: hex,
                    outline: formAccent === hex ? '2px solid var(--accent)' : 'none',
                    outlineOffset: '2px',
                  }}
                />
              ))}
              <button
                type="button"
                disabled={!formNoteId}
                onClick={() => void handleConfirmPlacement()}
                className="ml-2 rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-40 whitespace-nowrap"
              >
                Place Relic
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock (solid surface — zero backdrop-filter over WebGL) */}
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

        <div className="m3-elevated flex max-w-[94vw] items-center gap-2 overflow-x-auto rounded-full px-3 py-2">
          <div className="flex items-center gap-1 shrink-0">
            {PALACE_ROOMS.map((room) => (
              <button
                key={room.id}
                type="button"
                onClick={() => {
                  setActiveRoomId(room.id);
                  setPlacingAnchor(null);
                  setSelectedObjectId(null);
                  setAiCue(null);
                  setAiError(null);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeRoomId === room.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]'
                }`}
              >
                {room.name}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          <button
            type="button"
            disabled={openAnchors.length === 0 || notes.length === 0}
            onClick={() => {
              const firstOpen = openAnchors[0];
              if (firstOpen) {
                setSelectedObjectId(null);
                setPlacingAnchor(firstOpen);
                setAiCue(null);
                setAiError(null);
                setFormNoteId(notes[0]?.id || '');
                setFormLabel(notes[0]?.title || '');
              }
            }}
            className="flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-text)] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Place Note</span>
          </button>

          {activeRoomId === 'library' && onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
            >
              <Library className="h-3.5 w-3.5" />
              <span>Enter Grand Library</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
