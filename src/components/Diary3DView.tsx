import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BookOpen,
  BookOpenCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eraser,
  Link2,
  Loader2,
  Palette,
  PenTool,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DiaryReflectionResponse, reflectOnDiary } from '../lib/aiClient';
import {
  DiaryPage,
  DiaryStroke,
  NoteItem,
  PageSide,
  PenType,
} from '../types/plurality';
import {
  DiaryCustomization,
  loadDiaryCustomization,
  saveDiaryCustomization,
} from '../types/diaryCustomization';
import { INK_OPTIONS, PEN_OPTIONS } from '../lib/constants';
import { renderDiaryPageToCanvas } from '../lib/diaryCanvas';
import {
  buildCustomPlantPot,
  buildRibbonBookmarks,
  createLeafShadowOverlay,
  createSunRaySystem,
  renderBookCoverTexture,
} from '../lib/diaryProps';
import {
  createContactShadowTexture,
  createLeatherTexture,
  createPaperTurnSound,
  createWebGLSoftwareGuard,
  createWoodTexture,
} from '../lib/proceduralTextures';
import { DiaryCustomizeDrawer } from './DiaryCustomizeDrawer';

interface Diary3DViewProps {
  pages: DiaryPage[];
  strokesByPage: Record<string, DiaryStroke[]>;
  notes: NoteItem[];
  activePageId: string | null;
  onSelectPage: (pageId: string) => void;
  onEnsurePageLoaded: (pageId: string) => Promise<void>;
  onCreatePage: () => Promise<string | null>;
  onSavePage: (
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
  ) => Promise<void>;
  onAddStroke: (
    pageId: string,
    stroke: Omit<DiaryStroke, 'id' | 'ownerId' | 'createdAtMs'>,
  ) => Promise<void>;
  onDeleteStroke: (pageId: string, strokeId: string) => Promise<void>;
  onUndoStroke: (pageId: string, pageSide: PageSide) => Promise<void>;
  onClearSideStrokes: (pageId: string, pageSide: PageSide) => Promise<void>;
  onOpenNote: (noteId: string) => void;
}

const PAGE_W = 2.15;
const PAGE_H = 2.95;

const ERASER_RADII = {
  sm: 0.022,
  md: 0.036,
  lg: 0.056,
} as const;

type EraserSize = keyof typeof ERASER_RADII;

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return (px - qx) ** 2 + (py - qy) ** 2;
}

function strokeHitsCircle(points: number[], cx: number, cy: number, radius: number): boolean {
  const aspectY = PAGE_H / PAGE_W;
  const rSq = radius * radius;
  const scaledCy = cy * aspectY;
  if (points.length < 2) return false;
  if (points.length === 2) {
    const dx = points[0] - cx;
    const dy = points[1] * aspectY - scaledCy;
    return dx * dx + dy * dy <= rSq;
  }
  for (let i = 0; i < points.length - 2; i += 2) {
    const dSq = distToSegmentSq(
      cx,
      scaledCy,
      points[i],
      points[i + 1] * aspectY,
      points[i + 2],
      points[i + 3] * aspectY,
    );
    if (dSq <= rSq) return true;
  }
  return false;
}

function createPageGeometry(side: PageSide | 'turning'): THREE.BufferGeometry {
  const segX = 24;
  const segY = 12;
  const geo = new THREE.PlaneGeometry(PAGE_W, PAGE_H, segX, segY);
  // Shift geometry so spine hinge sits at x = 0
  if (side === 'left') {
    geo.translate(-PAGE_W / 2, 0, 0);
  } else {
    geo.translate(PAGE_W / 2, 0, 0);
  }
  geo.rotateX(-Math.PI / 2);

  // Positive resting open-book arch so outer edges stay cleanly above the page block
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = Math.abs(x) / PAGE_W;
    const arch = side === 'turning' ? 0 : Math.sin(t * Math.PI) * 0.075;
    pos.setY(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

function disposeGroupContents(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    });
  }
}

function buildCompositePen(penType: PenType): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    metalness: 0.92,
    roughness: 0.22,
  });

  if (penType === 'fountain') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x16181e,
      metalness: 0.25,
      roughness: 0.24,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 1.45, 20), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.15;
    barrel.castShadow = true;
    g.add(barrel);

    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.08, 20), brassMat);
    capBand.rotation.x = Math.PI / 2;
    capBand.position.z = 0.28;
    g.add(capBand);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.046, 16, 12), brassMat);
    finial.position.z = -0.88;
    g.add(finial);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.032, 0.26, 18), bodyMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = 0.68;
    g.add(grip);

    const nib = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 4), brassMat);
    nib.rotation.x = Math.PI / 2;
    nib.scale.set(1.15, 1, 0.3);
    nib.position.z = 0.9;
    g.add(nib);

    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.56), brassMat);
    clip.position.set(0, 0.06, -0.52);
    g.add(clip);
  } else if (penType === 'fineliner') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x2a2e38,
      metalness: 0.15,
      roughness: 0.62,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.55, 6), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.castShadow = true;
    g.add(barrel);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.035, 0.18, 12), brassMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.72;
    g.add(collar);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.2, 16), brassMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.9;
    g.add(cone);

    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), bodyMat);
    needle.rotation.x = Math.PI / 2;
    needle.position.z = 1.03;
    g.add(needle);

    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.1, 6), brassMat);
    endCap.rotation.x = Math.PI / 2;
    endCap.position.z = -0.82;
    g.add(endCap);
  } else if (penType === 'brush') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1d1a19,
      metalness: 0.1,
      roughness: 0.45,
    });
    const lacquerMat = new THREE.MeshStandardMaterial({
      color: 0x6e2429,
      metalness: 0.2,
      roughness: 0.28,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.026, 1.65, 18), bodyMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.1;
    shaft.castShadow = true;
    g.add(shaft);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.22, 18), lacquerMat);
    band.rotation.x = Math.PI / 2;
    band.position.z = 0.52;
    g.add(band);

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.034, 0.24, 18), brassMat);
    ferrule.rotation.x = Math.PI / 2;
    ferrule.position.z = 0.74;
    g.add(ferrule);

    const bristleMat = new THREE.MeshStandardMaterial({
      color: 0x2c221d,
      roughness: 0.85,
      metalness: 0,
    });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.033, 0.26, 16), bristleMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.99;
    g.add(tip);
  } else {
    // Brass dip pen with turned walnut shaft
    const walnutMat = new THREE.MeshStandardMaterial({
      color: 0x4b3120,
      roughness: 0.52,
      metalness: 0.08,
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.018, 1.72, 16), walnutMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.14;
    shaft.castShadow = true;
    g.add(shaft);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.12, 16), brassMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.68;
    g.add(collar);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.054, 16, 12), walnutMat);
    bulb.scale.set(1, 1, 1.6);
    bulb.position.z = 0.48;
    g.add(bulb);

    const nib = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.28, 4), brassMat);
    nib.rotation.x = Math.PI / 2;
    nib.scale.set(1.2, 1, 0.28);
    nib.position.z = 0.88;
    g.add(nib);
  }

  return g;
}

function buildInkwell(hex: string, isSoftwareGl: boolean): { group: THREE.Group; stopper: THREE.Group } {
  const group = new THREE.Group();

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdfe4ea,
    metalness: 0.05,
    roughness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.62,
    transmission: isSoftwareGl ? 0 : 0.55,
    thickness: 0.25,
    clearcoat: 1,
    depthWrite: false,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    metalness: 0.9,
    roughness: 0.25,
  });

  const liquidMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.18,
    metalness: 0.12,
    emissive: new THREE.Color(hex),
    emissiveIntensity: 0.16,
  });

  // Inner ink liquid
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.24, 20), liquidMat);
  liquid.position.y = 0.14;
  group.add(liquid);

  // Outer faceted glass vessel
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.36, 8), glassMat);
  body.position.y = 0.18;
  body.renderOrder = 2;
  group.add(body);

  // Brass base ring
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.31, 0.04, 8), brassMat);
  base.position.y = 0.02;
  group.add(base);

  // Brass collar neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.1, 16), brassMat);
  neck.position.y = 0.39;
  group.add(neck);

  // Removable stopper
  const stopper = new THREE.Group();
  stopper.position.y = 0.44;
  const cork = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.075, 0.07, 14),
    new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.85 }),
  );
  cork.position.y = 0.03;
  stopper.add(cork);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), brassMat);
  cap.position.y = 0.11;
  cap.scale.set(1, 0.72, 1);
  stopper.add(cap);

  group.add(stopper);

  return { group, stopper };
}

export function Diary3DView({
  pages,
  strokesByPage,
  notes,
  activePageId,
  onSelectPage,
  onEnsurePageLoaded,
  onCreatePage,
  onSavePage,
  onAddStroke,
  onDeleteStroke,
  onUndoStroke,
  onClearSideStrokes,
  onOpenNote,
}: Diary3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [toolMode, setToolMode] = useState<
    'inspect' | 'draw' | 'erase' | 'type' | 'links' | 'reflect' | 'customize'
  >('draw');
  const [eraserSize, setEraserSize] = useState<EraserSize>('md');
  const [activePen, setActivePen] = useState<PenType>('fountain');
  const [activeInk, setActiveInk] = useState<string>(INK_OPTIONS[0].hex);
  const [activeSide, setActiveSide] = useState<PageSide>('right');
  const [dockOpen, setDockOpen] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [bookOpen, setBookOpen] = useState(true);
  const [customization, setCustomization] = useState<DiaryCustomization>(() =>
    loadDiaryCustomization(),
  );
  const [webglError, setWebglError] = useState<string | null>(null);
  const [reflectLoading, setReflectLoading] = useState(false);
  const [reflectError, setReflectError] = useState<string | null>(null);
  const [reflection, setReflection] = useState<DiaryReflectionResponse | null>(null);

  const handleUpdateCustomization = (
    updater: (prev: DiaryCustomization) => DiaryCustomization,
  ) => {
    setCustomization((prev) => {
      const next = updater(prev);
      saveDiaryCustomization(next);
      return next;
    });
  };

  const currentIdx = Math.max(
    0,
    pages.findIndex((p) => p.id === activePageId),
  );
  const currentPage = pages[currentIdx] || null;
  const currentStrokes = useMemo(
    () => (currentPage ? strokesByPage[currentPage.id] || [] : []),
    [currentPage, strokesByPage],
  );

  // Typing drafts
  const [dateDraft, setDateDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [leftDraft, setLeftDraft] = useState('');
  const [rightDraft, setRightDraft] = useState('');
  const loadedPageIdRef = useRef<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!currentPage) return;
    void onEnsurePageLoaded(currentPage.id);
    if (loadedPageIdRef.current !== currentPage.id) {
      loadedPageIdRef.current = currentPage.id;
      setDateDraft(currentPage.dateLabel);
      setTitleDraft(currentPage.title);
      setLeftDraft(currentPage.leftText);
      setRightDraft(currentPage.rightText);
    }
  }, [currentPage, onEnsurePageLoaded]);

  const draftPage: DiaryPage | null = useMemo(() => {
    if (!currentPage) return null;
    return {
      ...currentPage,
      dateLabel: dateDraft,
      title: titleDraft,
      leftText: leftDraft,
      rightText: rightDraft,
    };
  }, [currentPage, dateDraft, titleDraft, leftDraft, rightDraft]);

  const pendingSaveRef = useRef<DiaryPage | null>(null);

  const flushPendingPageSave = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const next = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (!next) return;
    void onSavePage(next.id, {
      dateLabel: next.dateLabel,
      title: next.title,
      leftText: next.leftText,
      rightText: next.rightText,
      leftInkColor: next.leftInkColor,
      rightInkColor: next.rightInkColor,
      leftPenType: next.leftPenType,
      rightPenType: next.rightPenType,
      linkedNoteIds: next.linkedNoteIds,
    });
  };

  useEffect(() => {
    return () => {
      flushPendingPageSave();
    };
  }, []);

  const schedulePageSave = (next: DiaryPage) => {
    pendingSaveRef.current = next;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      flushPendingPageSave();
    }, 1000);
  };

  // Refs shared with the single-mount Three.js scene
  const refs = useRef({
    draftPage,
    currentStrokes,
    toolMode,
    activePen,
    activeInk,
    pages,
    strokesByPage,
    currentIdx,
    soundOn,
    bookOpen,
    customization,
    eraserSize,
    onSelectPen: (pen: PenType) => {
      setActivePen(pen);
      setToolMode((m) => (m === 'erase' ? 'draw' : m));
    },
    onSelectInk: (hex: string) => setActiveInk(hex),
    onSetBookOpen: (open: boolean) => setBookOpen(open),
    onAddStroke,
    onDeleteStroke,
    onSelectPage,
  });
  refs.current = {
    draftPage,
    currentStrokes,
    toolMode,
    activePen,
    activeInk,
    pages,
    strokesByPage,
    currentIdx,
    soundOn,
    bookOpen,
    customization,
    eraserSize,
    onSelectPen: (pen: PenType) => {
      setActivePen(pen);
      setToolMode((m) => (m === 'erase' ? 'draw' : m));
    },
    onSelectInk: (hex: string) => setActiveInk(hex),
    onSetBookOpen: (open: boolean) => setBookOpen(open),
    onAddStroke,
    onDeleteStroke,
    onSelectPage,
  };

  // Bridge to trigger canvas texture updates, prop rebuilds, and animated page turns
  const sceneApiRef = useRef<{
    redrawPages: () => void;
    syncCover: () => void;
    syncPlant: () => void;
    syncBookmarks: () => void;
    syncEnvironment: () => void;
    syncBookOpen: () => void;
    flipToIndex: (targetIdx: number) => void;
    resetCamera: () => void;
  } | null>(null);

  useEffect(() => {
    sceneApiRef.current?.redrawPages();
  }, [
    draftPage,
    currentStrokes,
    activePen,
    activeInk,
    toolMode,
    eraserSize,
    customization.images,
    customization.quality,
  ]);

  useEffect(() => {
    sceneApiRef.current?.syncCover();
  }, [customization.cover]);

  useEffect(() => {
    sceneApiRef.current?.syncPlant();
  }, [customization.plant, customization.shadows]);

  useEffect(() => {
    sceneApiRef.current?.syncBookmarks();
  }, [customization.bookmarks, customization.shadows]);

  useEffect(() => {
    sceneApiRef.current?.syncEnvironment();
  }, [customization.sunRays, customization.shadows, customization.quality]);

  useEffect(() => {
    sceneApiRef.current?.syncBookOpen();
  }, [bookOpen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = createWebGLSoftwareGuard();
    const isLowPowerHw =
      (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4) ||
      window.innerWidth < 768;

    const getQualityProfile = () => {
      const tier = refs.current.customization.quality;
      const high = tier === 'high' || (tier === 'auto' && !isLowPowerHw && !isSoftwareGl);
      return {
        high,
        pixelRatio: isSoftwareGl
          ? 1
          : high
            ? Math.min(window.devicePixelRatio || 1, 2)
            : Math.min(window.devicePixelRatio || 1, 1.35),
        shadowMapSize: high ? 2048 : 1024,
        pageRes: (high ? 'high' : 'smooth') as 'high' | 'smooth',
      };
    };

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

    const initProfile = getQualityProfile();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(initProfile.pixelRatio);
    renderer.shadowMap.enabled = !isSoftwareGl && refs.current.customization.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D graphics context was interrupted.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B0C10');
    scene.fog = new THREE.FogExp2('#0B0C10', 0.036);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const getDefaultCamPos = (aspect: number) => {
      if (aspect < 0.78) return new THREE.Vector3(0, 7.6, 5.9);
      if (aspect < 1.1) return new THREE.Vector3(0, 6.2, 4.9);
      return new THREE.Vector3(0, 5.15, 4.1);
    };

    const initAspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(38, initAspect, 0.1, 60);
    const defaultTarget = new THREE.Vector3(0, 0.1, 0.15);
    camera.position.copy(getDefaultCamPos(initAspect));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.12;
    controls.minDistance = 2.6;
    controls.maxDistance = 12.5;
    controls.update();

    // Lighting rig: warm right-side sunlight + cool sky fill + brass desk lamp
    const hemi = new THREE.HemisphereLight(0xa3b7d4, 0x2a2118, 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe0ac, 2.25);
    keyLight.position.set(7.5, 6.2, 1.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = refs.current.customization.shadows;
      keyLight.shadow.mapSize.set(initProfile.shadowMapSize, initProfile.shadowMapSize);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      const d = 6.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.024;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9fb8e0, 0.68);
    rimLight.position.set(-5.0, 3.6, -4.5);
    scene.add(rimLight);

    const lampLight = new THREE.PointLight(0xffcf87, 3.2, 12, 1.5);
    lampLight.position.set(-3.4, 2.3, -1.8);
    scene.add(lampLight);

    // Volumetric sun rays coming from the right side + dappled leaf shadows over the book
    const sunRays = createSunRaySystem(isSoftwareGl, !initProfile.high);
    sunRays.setLevel(refs.current.customization.sunRays);
    scene.add(sunRays.group);

    const leafShadows = createLeafShadowOverlay();
    leafShadows.setLevel(refs.current.customization.sunRays);
    scene.add(leafShadows.mesh);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const walnutTex = createWoodTexture('#241C16', '#3A2D23', 3, 2);
    walnutTex.anisotropy = maxAniso;
    const leatherTex = createLeatherTexture('#FFFFFF');
    leatherTex.anisotropy = maxAniso;
    const shadowTex = createContactShadowTexture();

    const disposables: { dispose: () => void }[] = [walnutTex, leatherTex, shadowTex];

    // Desk surface
    const deskMat = new THREE.MeshStandardMaterial({
      map: walnutTex,
      roughness: 0.6,
      metalness: 0.05,
    });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 10), deskMat);
    desk.position.set(0, -0.2, 0);
    desk.receiveShadow = true;
    scene.add(desk);

    // Subtle inlaid desk blotter
    const blotterMat = new THREE.MeshStandardMaterial({
      color: 0x13151b,
      roughness: 0.88,
      metalness: 0.04,
    });
    const blotter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.025, 3.85), blotterMat);
    blotter.position.set(0, 0.012, 0);
    blotter.receiveShadow = true;
    scene.add(blotter);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc9a45c,
      metalness: 0.9,
      roughness: 0.24,
    });

    // Contact shadow beneath diary (damps width smoothly when closing/opening)
    const diaryShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 3.8),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.68, depthWrite: false }),
    );
    diaryShadow.rotation.x = -Math.PI / 2;
    diaryShadow.position.set(0, 0.028, 0.05);
    scene.add(diaryShadow);

    // -------- Composite Closable 3D Hardcover Diary --------
    const bookGroup = new THREE.Group();
    bookGroup.position.set(0, 0.04, 0);
    scene.add(bookGroup);

    const leatherMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(refs.current.customization.cover.color),
      map: leatherTex,
      roughness: 0.72,
      metalness: 0.08,
    });

    const coverW = PAGE_W + 0.16;
    const coverH = PAGE_H + 0.18;

    // Stationary right cover & spine
    const rightCover = new THREE.Mesh(new THREE.BoxGeometry(coverW, 0.07, coverH), leatherMat);
    rightCover.position.set(coverW / 2 + 0.06, 0.035, 0);
    rightCover.castShadow = true;
    rightCover.receiveShadow = true;
    bookGroup.add(rightCover);

    const spine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, coverH, 16, 1, false, Math.PI, Math.PI),
      leatherMat,
    );
    spine.rotation.x = Math.PI / 2;
    spine.rotation.y = Math.PI / 2;
    spine.position.set(0, 0.06, 0);
    spine.castShadow = true;
    bookGroup.add(spine);

    // Right brass corner guards
    const cornerGeo = new THREE.BoxGeometry(0.18, 0.085, 0.18);
    [
      [coverW + 0.04, 0.04, -coverH / 2 + 0.04],
      [coverW + 0.04, 0.04, coverH / 2 - 0.04],
    ].forEach(([cx, cy, cz]) => {
      const c = new THREE.Mesh(cornerGeo, brassMat);
      c.position.set(cx, cy, cz);
      c.castShadow = true;
      bookGroup.add(c);
    });

    // Stacked right page block
    const blockMat = new THREE.MeshStandardMaterial({
      color: 0xd9ccb2,
      roughness: 0.9,
      metalness: 0,
    });
    const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W, 0.14, PAGE_H), blockMat);
    rightBlock.position.set(PAGE_W / 2 + 0.02, 0.14, 0);
    rightBlock.castShadow = true;
    rightBlock.receiveShadow = true;
    bookGroup.add(rightBlock);

    // Hinged Front Cover Pivot (rot.z = 0 open, -Math.PI closed over right half)
    const frontCoverPivot = new THREE.Group();
    frontCoverPivot.position.set(0, 0.215, 0);
    bookGroup.add(frontCoverPivot);

    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(coverW, 0.07, coverH), leatherMat);
    leftCover.position.set(-coverW / 2 - 0.06, -0.18, 0);
    leftCover.castShadow = true;
    leftCover.receiveShadow = true;
    leftCover.userData = { isClosedCover: true };
    frontCoverPivot.add(leftCover);

    [
      [-coverW - 0.04, -0.175, -coverH / 2 + 0.04],
      [-coverW - 0.04, -0.175, coverH / 2 - 0.04],
    ].forEach(([cx, cy, cz]) => {
      const c = new THREE.Mesh(cornerGeo, brassMat);
      c.position.set(cx, cy, cz);
      c.castShadow = true;
      frontCoverPivot.add(c);
    });

    // Customizable outer front cover artwork (faces desk when open, faces camera upright when closed!)
    const coverCanvas = document.createElement('canvas');
    const coverTex = new THREE.CanvasTexture(coverCanvas);
    coverTex.colorSpace = THREE.SRGBColorSpace;
    coverTex.anisotropy = maxAniso;
    disposables.push(coverTex);

    const outerCoverGeo = new THREE.PlaneGeometry(coverW - 0.02, coverH - 0.02);
    outerCoverGeo.rotateX(-Math.PI / 2);
    const outerCoverMesh = new THREE.Mesh(
      outerCoverGeo,
      new THREE.MeshStandardMaterial({
        map: coverTex,
        roughness: 0.62,
        metalness: 0.1,
      }),
    );
    outerCoverMesh.rotation.z = Math.PI;
    outerCoverMesh.position.set(-coverW / 2 - 0.06, -0.217, 0);
    outerCoverMesh.receiveShadow = true;
    outerCoverMesh.userData = { isClosedCover: true };
    frontCoverPivot.add(outerCoverMesh);

    const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W, 0.14, PAGE_H), blockMat);
    leftBlock.position.set(-PAGE_W / 2 - 0.02, -0.075, 0);
    leftBlock.castShadow = true;
    leftBlock.receiveShadow = true;
    frontCoverPivot.add(leftBlock);

    // Dynamic Silk Bookmark Ribbons Group
    const bookmarkHolder = new THREE.Group();
    bookGroup.add(bookmarkHolder);

    // Dynamic Canvas Textures for Left, Right, and Turning Front/Back
    const leftCanvas = document.createElement('canvas');
    const rightCanvas = document.createElement('canvas');
    const turnFrontCanvas = document.createElement('canvas');
    const turnBackCanvas = document.createElement('canvas');

    const makeTex = (canvas: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      return t;
    };
    const leftTex = makeTex(leftCanvas);
    const rightTex = makeTex(rightCanvas);
    const turnFrontTex = makeTex(turnFrontCanvas);
    const turnBackTex = makeTex(turnBackCanvas);
    disposables.push(leftTex, rightTex, turnFrontTex, turnBackTex);

    const leftPageMesh = new THREE.Mesh(
      createPageGeometry('left'),
      new THREE.MeshStandardMaterial({ map: leftTex, roughness: 0.94, metalness: 0 }),
    );
    // Relative to frontCoverPivot (y = 0.215) -> world y = 0.218
    leftPageMesh.position.set(-0.015, 0.003, 0);
    leftPageMesh.receiveShadow = true;
    leftPageMesh.userData = { pageSide: 'left' };
    frontCoverPivot.add(leftPageMesh);

    const rightPageMesh = new THREE.Mesh(
      createPageGeometry('right'),
      new THREE.MeshStandardMaterial({ map: rightTex, roughness: 0.94, metalness: 0 }),
    );
    rightPageMesh.position.set(0.015, 0.218, 0);
    rightPageMesh.receiveShadow = true;
    rightPageMesh.userData = { pageSide: 'right' };
    bookGroup.add(rightPageMesh);

    // Turning Page Mesh
    const turnPivot = new THREE.Group();
    turnPivot.position.set(0, 0.23, 0);
    turnPivot.visible = false;
    bookGroup.add(turnPivot);

    const turnGeo = createPageGeometry('turning');
    const turnBasePos = new Float32Array(turnGeo.attributes.position.array);
    const turnFrontMesh = new THREE.Mesh(
      turnGeo,
      new THREE.MeshStandardMaterial({ map: turnFrontTex, roughness: 0.94, side: THREE.FrontSide }),
    );
    const turnBackGeo = createPageGeometry('turning');
    const backUv = turnBackGeo.attributes.uv;
    for (let i = 0; i < backUv.count; i++) {
      backUv.setX(i, 1 - backUv.getX(i));
    }
    const turnBackMesh = new THREE.Mesh(
      turnBackGeo,
      new THREE.MeshStandardMaterial({ map: turnBackTex, roughness: 0.94, side: THREE.BackSide }),
    );
    turnFrontMesh.castShadow = true;
    turnPivot.add(turnFrontMesh);
    turnPivot.add(turnBackMesh);

    const applyPageCurl = (progress: number) => {
      const angle = progress * Math.PI;
      const archLift = Math.sin(angle);
      const posA = turnGeo.attributes.position;
      const posB = turnBackGeo.attributes.position;
      for (let i = 0; i < posA.count; i++) {
        const bx = turnBasePos[i * 3];
        const bz = turnBasePos[i * 3 + 2];
        const t = bx / PAGE_W;
        const bendAngle = angle - archLift * t * 0.52;
        const r = bx;
        const nx = Math.cos(bendAngle) * r;
        const ny = Math.sin(bendAngle) * r + Math.sin(t * Math.PI) * 0.14 * (1 - archLift * 0.35);
        posA.setXYZ(i, nx, ny, bz);
        posB.setXYZ(i, nx, ny - 0.002, bz);
      }
      posA.needsUpdate = true;
      posB.needsUpdate = true;
      turnGeo.computeVertexNormals();
      turnBackGeo.computeVertexNormals();
    };

    // -------- Desk Lamp (Left Rear) --------
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-3.75, 0, -2.05);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.1, 28), brassMat);
    lampBase.position.y = 0.05;
    lampBase.castShadow = true;
    lampGroup.add(lampBase);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.05, 16), brassMat);
    stem.position.y = 1.05;
    stem.castShadow = true;
    lampGroup.add(stem);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.05), brassMat);
    arm.position.set(0.42, 2.02, 0.25);
    arm.rotation.y = -0.45;
    arm.castShadow = true;
    lampGroup.add(arm);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.58, 0.36, 24, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x1a2822,
        roughness: 0.38,
        metalness: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    shade.position.set(0.76, 1.85, 0.45);
    shade.rotation.z = -0.25;
    shade.castShadow = true;
    lampGroup.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe4b3 }),
    );
    bulb.position.set(0.76, 1.72, 0.45);
    lampGroup.add(bulb);
    scene.add(lampGroup);

    // -------- Customizable Potted Plant (Right Rear, inside Sun Rays) --------
    const plantHolder = new THREE.Group();
    plantHolder.position.set(3.55, 0, -2.15);
    scene.add(plantHolder);

    // -------- Brass Pen Tray & 4 Selectable Pens (Right Side) --------
    const trayGroup = new THREE.Group();
    trayGroup.position.set(3.45, 0, 0.2);
    scene.add(trayGroup);

    const trayBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.09, 3.1),
      new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.65, metalness: 0.2 }),
    );
    trayBase.position.y = 0.045;
    trayBase.castShadow = true;
    trayBase.receiveShadow = true;
    trayGroup.add(trayBase);

    const trayTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.04, 3.16), brassMat);
    trayTrim.position.y = 0.02;
    trayTrim.castShadow = true;
    trayGroup.add(trayTrim);

    const penEntries: { type: PenType; group: THREE.Group; baseY: number; baseX: number }[] = [];
    PEN_OPTIONS.forEach((opt, i) => {
      const pGroup = buildCompositePen(opt.id);
      const px = -0.45 + i * 0.3;
      const py = 0.14;
      pGroup.position.set(px, py, 0);
      pGroup.traverse((child) => {
        child.userData = { penType: opt.id };
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
        }
      });
      trayGroup.add(pGroup);
      penEntries.push({ type: opt.id, group: pGroup, baseY: py, baseX: px });
    });

    // -------- Slate Coaster & 6 Glass Inkwells (Left Side) --------
    const inkTray = new THREE.Group();
    inkTray.position.set(-3.45, 0, 0.35);
    scene.add(inkTray);

    const coaster = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.06, 2.35),
      new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.78, metalness: 0.12 }),
    );
    coaster.position.y = 0.03;
    coaster.castShadow = true;
    coaster.receiveShadow = true;
    inkTray.add(coaster);

    const inkEntries: { hex: string; group: THREE.Group; stopper: THREE.Group; baseStopperY: number }[] = [];
    INK_OPTIONS.forEach((ink, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const { group, stopper } = buildInkwell(ink.hex, isSoftwareGl);
      group.position.set(-0.36 + col * 0.72, 0.06, -0.72 + row * 0.72);
      group.traverse((child) => {
        child.userData = { inkHex: ink.hex };
        if ((child as THREE.Mesh).isMesh && child !== group.children[1]) {
          child.castShadow = true;
        }
      });
      inkTray.add(group);
      inkEntries.push({ hex: ink.hex, group, stopper, baseStopperY: stopper.position.y });
    });

    // Rendering & animation loop management
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let ambientTime = 0;
    let activeFlip: {
      active: boolean;
      dir: 1 | -1;
      progress: number;
      targetIdx: number;
    } | null = null;

    let liveStroke: {
      pageSide: PageSide;
      penType: PenType;
      inkColor: string;
      width: number;
      points: number[];
    } | null = null;

    let isErasing = false;
    let eraserSide: PageSide | null = null;
    const erasedIdsThisDrag = new Set<string>();
    let hoverEraser: { pageSide: PageSide; x: number; y: number } | null = null;

    const redrawPages = () => {
      const { draftPage: page, currentStrokes: strokes, customization: custom, toolMode: mode, eraserSize: eSize } =
        refs.current;
      const { pageRes } = getQualityProfile();
      const eRadius = ERASER_RADII[eSize];
      const leftCursor =
        mode === 'erase' && hoverEraser?.pageSide === 'left'
          ? { x: hoverEraser.x, y: hoverEraser.y, radius: eRadius }
          : null;
      const rightCursor =
        mode === 'erase' && hoverEraser?.pageSide === 'right'
          ? { x: hoverEraser.x, y: hoverEraser.y, radius: eRadius }
          : null;

      renderDiaryPageToCanvas(
        leftCanvas,
        page,
        'left',
        strokes.filter((s) => !erasedIdsThisDrag.has(s.id)),
        liveStroke && liveStroke.pageSide === 'left' ? liveStroke : null,
        undefined,
        { images: custom.images, resolution: pageRes, onImageReady: redrawPages, eraserCursor: leftCursor },
      );
      renderDiaryPageToCanvas(
        rightCanvas,
        page,
        'right',
        strokes.filter((s) => !erasedIdsThisDrag.has(s.id)),
        liveStroke && liveStroke.pageSide === 'right' ? liveStroke : null,
        undefined,
        { images: custom.images, resolution: pageRes, onImageReady: redrawPages, eraserCursor: rightCursor },
      );
      leftTex.needsUpdate = true;
      rightTex.needsUpdate = true;
      requestRender();
    };

    const syncCover = () => {
      const cover = refs.current.customization.cover;
      leatherMat.color.set(cover.color);
      renderBookCoverTexture(coverCanvas, cover);
      coverTex.needsUpdate = true;
      requestRender();
    };

    const syncPlant = () => {
      disposeGroupContents(plantHolder);
      const { plant, shadows } = refs.current.customization;
      plantHolder.visible = plant.visible;
      if (plant.visible) {
        const plantMesh = buildCustomPlantPot(plant, !isSoftwareGl && shadows);
        plantHolder.add(plantMesh);
      }
      requestRender();
    };

    const syncBookmarks = () => {
      disposeGroupContents(bookmarkHolder);
      const { bookmarks, shadows } = refs.current.customization;
      if (bookmarks.length > 0) {
        bookmarkHolder.add(buildRibbonBookmarks(bookmarks, PAGE_H, !isSoftwareGl && shadows));
      }
      requestRender();
    };

    let lastShadowsEnabled = !isSoftwareGl && refs.current.customization.shadows;
    const syncEnvironment = () => {
      const { sunRays: sunLevel, shadows } = refs.current.customization;
      const profile = getQualityProfile();
      sunRays.setLevel(sunLevel);
      leafShadows.setLevel(sunLevel);
      renderer.setPixelRatio(profile.pixelRatio);
      const enableShadows = !isSoftwareGl && shadows;
      renderer.shadowMap.enabled = enableShadows;
      keyLight.castShadow = enableShadows;
      if (enableShadows && keyLight.shadow.mapSize.x !== profile.shadowMapSize) {
        keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
      }
      if (enableShadows !== lastShadowsEnabled) {
        lastShadowsEnabled = enableShadows;
        scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material;
            if (mat && !Array.isArray(mat)) mat.needsUpdate = true;
          }
        });
      }
      requestRender();
    };

    const syncBookOpen = () => {
      if (!refs.current.bookOpen && turnPivot.visible) {
        activeFlip = null;
        turnPivot.visible = false;
      }
      if (refs.current.soundOn) createPaperTurnSound();
      requestRender();
    };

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
      ambientTime += dt;
      let keepGoing = false;

      // Animate pen hover lifts smoothly
      penEntries.forEach((p) => {
        const isSel = refs.current.activePen === p.type;
        const targetY = isSel ? p.baseY + 0.16 : p.baseY;
        const nextY = THREE.MathUtils.damp(p.group.position.y, targetY, 10, dt);
        if (Math.abs(nextY - targetY) > 0.002) keepGoing = true;
        p.group.position.y = nextY;
        const targetRotZ = isSel ? 0.08 : 0;
        p.group.rotation.z = THREE.MathUtils.damp(p.group.rotation.z, targetRotZ, 10, dt);
      });

      // Animate active inkwell stopper open/lift
      inkEntries.forEach((k) => {
        const isSel = refs.current.activeInk.toLowerCase() === k.hex.toLowerCase();
        const targetY = isSel ? k.baseStopperY + 0.18 : k.baseStopperY;
        const nextY = THREE.MathUtils.damp(k.stopper.position.y, targetY, 10, dt);
        if (Math.abs(nextY - targetY) > 0.002) keepGoing = true;
        k.stopper.position.y = nextY;
      });

      // Smoothly animate book opening / closing along spine hinge
      const isOpen = refs.current.bookOpen;
      const targetPivotZ = isOpen ? 0 : -Math.PI;
      const nextPivotZ = THREE.MathUtils.damp(frontCoverPivot.rotation.z, targetPivotZ, 7, dt);
      if (Math.abs(nextPivotZ - targetPivotZ) > 0.004) keepGoing = true;
      frontCoverPivot.rotation.z = nextPivotZ;

      const targetBookX = isOpen ? 0 : -coverW / 2 - 0.04;
      const nextBookX = THREE.MathUtils.damp(bookGroup.position.x, targetBookX, 7, dt);
      if (Math.abs(nextBookX - targetBookX) > 0.003) keepGoing = true;
      bookGroup.position.x = nextBookX;

      const targetShadowScale = isOpen ? 1 : 0.56;
      diaryShadow.scale.x = THREE.MathUtils.damp(diaryShadow.scale.x, targetShadowScale, 7, dt);

      // Animate realistic curved page flip
      if (activeFlip && activeFlip.active) {
        activeFlip.progress += dt * 1.65 * activeFlip.dir;
        if (activeFlip.dir === 1 && activeFlip.progress >= 1) {
          const targetIdx = activeFlip.targetIdx;
          activeFlip = null;
          turnPivot.visible = false;
          const nextPage = refs.current.pages[targetIdx];
          if (nextPage) refs.current.onSelectPage(nextPage.id);
        } else if (activeFlip.dir === -1 && activeFlip.progress <= 0) {
          const targetIdx = activeFlip.targetIdx;
          activeFlip = null;
          turnPivot.visible = false;
          const nextPage = refs.current.pages[targetIdx];
          if (nextPage) refs.current.onSelectPage(nextPage.id);
        } else {
          applyPageCurl(activeFlip.progress);
          keepGoing = true;
        }
      }

      // Gentle sun-ray shimmer, drifting dust motes & dappled leaf shadows when visible
      if (!isSoftwareGl && refs.current.customization.sunRays !== 'off' && !document.hidden) {
        sunRays.update(ambientTime);
        leafShadows.update(ambientTime, isOpen);
        keepGoing = true;
      }

      controls.update();
      renderer.render(scene, camera);

      const done = () => {
        renderBusy = false;
        if ((renderDirty || keepGoing) && !document.hidden) requestRender();
      };
      if (isSoftwareGl && keepGoing) {
        afterDraw(done);
      } else {
        done();
      }
    }

    function requestRender() {
      if (document.hidden) return;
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

    const flipToIndex = (targetIdx: number) => {
      const {
        pages: allPages,
        strokesByPage: sMap,
        currentIdx: curIdx,
        soundOn: snd,
        customization: custom,
      } = refs.current;
      if (!refs.current.bookOpen) {
        refs.current.onSetBookOpen(true);
      }
      if (activeFlip || targetIdx === curIdx || targetIdx < 0 || targetIdx >= allPages.length) return;
      const curPage = allPages[curIdx];
      const nextPage = allPages[targetIdx];
      if (!curPage || !nextPage) return;

      if (snd) createPaperTurnSound();
      const { pageRes } = getQualityProfile();
      const opts = { images: custom.images, resolution: pageRes, onImageReady: redrawPages };

      const forward = targetIdx > curIdx;
      turnPivot.visible = true;

      if (forward) {
        renderDiaryPageToCanvas(turnFrontCanvas, curPage, 'right', sMap[curPage.id] || [], null, undefined, opts);
        renderDiaryPageToCanvas(turnBackCanvas, nextPage, 'left', sMap[nextPage.id] || [], null, undefined, opts);
        renderDiaryPageToCanvas(rightCanvas, nextPage, 'right', sMap[nextPage.id] || [], null, undefined, opts);
        rightTex.needsUpdate = true;
        turnFrontTex.needsUpdate = true;
        turnBackTex.needsUpdate = true;
        activeFlip = { active: true, dir: 1, progress: 0.01, targetIdx };
      } else {
        renderDiaryPageToCanvas(turnBackCanvas, curPage, 'left', sMap[curPage.id] || [], null, undefined, opts);
        renderDiaryPageToCanvas(turnFrontCanvas, nextPage, 'right', sMap[nextPage.id] || [], null, undefined, opts);
        renderDiaryPageToCanvas(leftCanvas, nextPage, 'left', sMap[nextPage.id] || [], null, undefined, opts);
        leftTex.needsUpdate = true;
        turnFrontTex.needsUpdate = true;
        turnBackTex.needsUpdate = true;
        activeFlip = { active: true, dir: -1, progress: 0.99, targetIdx };
      }
      applyPageCurl(activeFlip.progress);
      requestRender();
    };

    const resetCamera = () => {
      const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
      camera.position.copy(getDefaultCamPos(aspect));
      controls.target.copy(defaultTarget);
      controls.update();
      requestRender();
    };

    sceneApiRef.current = {
      redrawPages,
      syncCover,
      syncPlant,
      syncBookmarks,
      syncEnvironment,
      syncBookOpen,
      flipToIndex,
      resetCamera,
    };
    controls.addEventListener('change', requestRender);

    // Raycasting for pens, inkwells, closed book reopen, and direct freehand page drawing
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const penObjects = penEntries.map((p) => p.group);
    const inkObjects = inkEntries.map((k) => k.group);
    const pageObjects = [leftPageMesh, rightPageMesh];
    const closedCoverObjects = [outerCoverMesh, leftCover];

    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);

      // 0. Tap closed cover to smoothly reopen the diary
      if (!refs.current.bookOpen) {
        const coverHits = raycaster.intersectObjects(closedCoverObjects, false);
        if (coverHits.length > 0) {
          refs.current.onSetBookOpen(true);
          requestRender();
          return;
        }
      }

      // 1. Check 3D pen click
      const penHits = raycaster.intersectObjects(penObjects, true);
      if (penHits.length > 0 && penHits[0].object.userData.penType) {
        refs.current.onSelectPen(penHits[0].object.userData.penType as PenType);
        requestRender();
        return;
      }

      // 2. Check 3D inkwell click
      const inkHits = raycaster.intersectObjects(inkObjects, true);
      if (inkHits.length > 0 && inkHits[0].object.userData.inkHex) {
        refs.current.onSelectInk(String(inkHits[0].object.userData.inkHex));
        requestRender();
        return;
      }

      const eraseAtUv = (side: PageSide, nx: number, ny: number) => {
        const page = refs.current.draftPage;
        if (!page) return;
        const radius = ERASER_RADII[refs.current.eraserSize];
        const candidates = refs.current.currentStrokes.filter(
          (s) => s.pageSide === side && !erasedIdsThisDrag.has(s.id),
        );
        let removedAny = false;
        for (const stroke of candidates) {
          if (strokeHitsCircle(stroke.points, nx, ny, radius)) {
            erasedIdsThisDrag.add(stroke.id);
            void refs.current.onDeleteStroke(page.id, stroke.id);
            removedAny = true;
          }
        }
        if (removedAny) redrawPages();
      };

      // 3. Freehand ink draw or erase on page UV (only when book is open)
      if (refs.current.bookOpen && refs.current.draftPage) {
        if (refs.current.toolMode === 'erase') {
          const pageHits = raycaster.intersectObjects(pageObjects, false);
          const hit = pageHits[0];
          const uv = hit?.uv;
          if (hit && uv) {
            e.stopPropagation();
            controls.enabled = false;
            isErasing = true;
            eraserSide = hit.object.userData.pageSide as PageSide;
            setActiveSide(eraserSide);
            hoverEraser = { pageSide: eraserSide, x: uv.x, y: 1 - uv.y };
            renderer.domElement.setPointerCapture(e.pointerId);
            eraseAtUv(eraserSide, uv.x, 1 - uv.y);
            redrawPages();
          }
          return;
        }
        if (refs.current.toolMode === 'draw') {
          const pageHits = raycaster.intersectObjects(pageObjects, false);
          const hit = pageHits[0];
          const uv = hit?.uv;
          if (hit && uv) {
            e.stopPropagation();
            controls.enabled = false;
            const side = hit.object.userData.pageSide as PageSide;
            const penDef = PEN_OPTIONS.find((p) => p.id === refs.current.activePen) || PEN_OPTIONS[0];
            liveStroke = {
              pageSide: side,
              penType: refs.current.activePen,
              inkColor: refs.current.activeInk,
              width: penDef.width,
              points: [uv.x, 1 - uv.y],
            };
            setActiveSide(side);
            renderer.domElement.setPointerCapture(e.pointerId);
            redrawPages();
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (refs.current.bookOpen && refs.current.toolMode === 'erase' && !liveStroke) {
        updatePointer(e);
        raycaster.setFromCamera(pointer, camera);
        const pageHits = raycaster.intersectObjects(
          isErasing && eraserSide
            ? [eraserSide === 'left' ? leftPageMesh : rightPageMesh]
            : pageObjects,
          false,
        );
        const hit = pageHits[0];
        const uv = hit?.uv;
        if (hit && uv) {
          const side = hit.object.userData.pageSide as PageSide;
          const nx = uv.x;
          const ny = 1 - uv.y;
          hoverEraser = { pageSide: side, x: nx, y: ny };
          if (isErasing && refs.current.draftPage) {
            const radius = ERASER_RADII[refs.current.eraserSize];
            const candidates = refs.current.currentStrokes.filter(
              (s) => s.pageSide === side && !erasedIdsThisDrag.has(s.id),
            );
            for (const stroke of candidates) {
              if (strokeHitsCircle(stroke.points, nx, ny, radius)) {
                erasedIdsThisDrag.add(stroke.id);
                void refs.current.onDeleteStroke(refs.current.draftPage.id, stroke.id);
              }
            }
          }
          redrawPages();
        } else if (hoverEraser) {
          hoverEraser = null;
          redrawPages();
        }
        return;
      }

      if (!liveStroke) return;
      updatePointer(e);
      raycaster.setFromCamera(pointer, camera);
      const targetMesh = liveStroke.pageSide === 'left' ? leftPageMesh : rightPageMesh;
      const hits = raycaster.intersectObject(targetMesh, false);
      if (hits.length > 0 && hits[0].uv) {
        const nx = hits[0].uv.x;
        const ny = 1 - hits[0].uv.y;
        const pts = liveStroke.points;
        const lx = pts[pts.length - 2];
        const ly = pts[pts.length - 1];
        if ((nx - lx) ** 2 + (ny - ly) ** 2 > 0.00004 && pts.length < 396) {
          pts.push(nx, ny);
          redrawPages();
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isErasing) {
        isErasing = false;
        eraserSide = null;
        erasedIdsThisDrag.clear();
        controls.enabled = true;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
        redrawPages();
        return;
      }
      if (!liveStroke) return;
      const finished = liveStroke;
      liveStroke = null;
      controls.enabled = true;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
      const page = refs.current.draftPage;
      if (page && finished.points.length >= 2) {
        void refs.current.onAddStroke(page.id, finished);
      }
      redrawPages();
    };

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const onVisibilityChange = () => {
      if (!document.hidden) {
        clock.getDelta();
        requestRender();
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (isErasing) {
        isErasing = false;
        eraserSide = null;
        erasedIdsThisDrag.clear();
      }
      liveStroke = null;
      hoverEraser = null;
      controls.enabled = true;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
      redrawPages();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Initial paint & prop sync
    syncCover();
    syncPlant();
    syncBookmarks();
    redrawPages();
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      sunRays.dispose();
      leafShadows.dispose();
      disposeGroupContents(plantHolder);
      disposeGroupContents(bookmarkHolder);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  const handleToggleLinkedNote = async (noteId: string) => {
    if (!draftPage) return;
    const exists = draftPage.linkedNoteIds.includes(noteId);
    const nextIds = exists
      ? draftPage.linkedNoteIds.filter((id) => id !== noteId)
      : [...draftPage.linkedNoteIds, noteId].slice(0, 20);
    await onSavePage(draftPage.id, {
      dateLabel: draftPage.dateLabel,
      title: draftPage.title,
      leftText: draftPage.leftText,
      rightText: draftPage.rightText,
      leftInkColor: draftPage.leftInkColor,
      rightInkColor: draftPage.rightInkColor,
      leftPenType: draftPage.leftPenType,
      rightPenType: draftPage.rightPenType,
      linkedNoteIds: nextIds,
    });
  };

  const applyActiveInkToTypedPage = (side: PageSide, hex: string, pen: PenType) => {
    if (!draftPage) return;
    const next: DiaryPage =
      side === 'left'
        ? { ...draftPage, leftInkColor: hex, leftPenType: pen }
        : { ...draftPage, rightInkColor: hex, rightPenType: pen };
    void onSavePage(next.id, {
      dateLabel: next.dateLabel,
      title: next.title,
      leftText: next.leftText,
      rightText: next.rightText,
      leftInkColor: next.leftInkColor,
      rightInkColor: next.rightInkColor,
      leftPenType: next.leftPenType,
      rightPenType: next.rightPenType,
      linkedNoteIds: next.linkedNoteIds,
    });
  };

  const handleRunReflect = async () => {
    if (!draftPage || reflectLoading) return;
    if (!draftPage.leftText.trim() && !draftPage.rightText.trim()) {
      setReflectError('Write a few words in this spread first so AI can reflect on it.');
      setReflection(null);
      return;
    }
    setReflectLoading(true);
    setReflectError(null);
    try {
      const res = await reflectOnDiary({
        title: draftPage.title,
        dateLabel: draftPage.dateLabel,
        leftText: draftPage.leftText,
        rightText: draftPage.rightText,
      });
      setReflection(res);
    } catch (err) {
      setReflectError(err instanceof Error ? err.message : 'Unable to generate reflection.');
    } finally {
      setReflectLoading(false);
    }
  };

  const handleAppendReflectionPrompt = (promptText: string) => {
    if (!draftPage) return;
    const nextRight = `${draftPage.rightText.trimEnd()}\n\n— ${promptText}`.trim();
    setRightDraft(nextRight);
    schedulePageSave({ ...draftPage, rightText: nextRight });
    setActiveSide('right');
    setToolMode('type');
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0B0C10]">
      {/* Dedicated WebGL container */}
      <div ref={mountRef} className="h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[var(--app-bg)] px-6 text-center">
          <div className="m3-elevated max-w-md rounded-[28px] p-8">
            <h2 className="font-display text-3xl text-[var(--text-primary)]">3D Diary unavailable</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Header Plaque (light text over dark walnut desk scene) */}
      <div className="pointer-events-none fixed top-[74px] left-6 z-10">
        <h2 className="font-display text-3xl font-semibold text-[#ECEAE4] drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]">
          {bookOpen ? currentPage?.title || 'Diary Desk' : customization.cover.title || 'Plurality'}
        </h2>
        <p className="font-mono-tabular text-xs text-[#C6C9D2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
          {!bookOpen
            ? 'Closed · Tap cover or Open Book to continue writing'
            : currentPage
              ? `Spread ${currentPage.pageNumber} of ${pages.length} · ${currentPage.dateLabel || 'Undated'}`
              : 'Click New Spread to open your diary'}
        </p>
      </div>

      {/* Empty diary prompt */}
      {pages.length === 0 && (
        <div className="m3-elevated fixed inset-x-0 top-1/2 z-20 mx-auto max-w-sm -translate-y-1/2 rounded-[28px] p-6 text-center">
          <p className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Open your first spread
          </p>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Write in ink, sketch directly onto archival paper, and weave diary entries into Strings.
          </p>
          <button
            type="button"
            onClick={() => void onCreatePage()}
            className="mt-5 rounded-full bg-[var(--accent)] px-6 py-2.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            Create First Spread
          </button>
        </div>
      )}

      {/* Typing Drawer (solid surface — no backdrop-filter over WebGL) */}
      {dockOpen && currentPage && toolMode === 'type' && (
        <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 w-[min(780px,94vw)] -translate-x-1/2 rounded-[28px] p-4 md:bottom-[104px]">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--outline-subtle)] pb-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <input
                type="text"
                value={dateDraft}
                onChange={(e) => {
                  if (!draftPage) return;
                  const val = e.target.value;
                  setDateDraft(val);
                  schedulePageSave({ ...draftPage, dateLabel: val });
                }}
                placeholder="Date label"
                className="w-28 rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
              />
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => {
                  if (!draftPage) return;
                  const val = e.target.value;
                  setTitleDraft(val);
                  schedulePageSave({ ...draftPage, title: val });
                }}
                placeholder="Spread title..."
                className="w-44 rounded-full bg-[var(--surface-container)] px-3.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:w-56"
              />
              <div className="flex items-center rounded-full bg-[var(--surface-container)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveSide('left')}
                  className={`rounded-full px-3 py-1 font-medium whitespace-nowrap shrink-0 ${
                    activeSide === 'left'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Left Page
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSide('right')}
                  className={`rounded-full px-3 py-1 font-medium whitespace-nowrap shrink-0 ${
                    activeSide === 'right'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Right Page
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => applyActiveInkToTypedPage(activeSide, activeInk, activePen)}
              className="rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-[11px] font-semibold text-[var(--accent-text)] whitespace-nowrap shrink-0"
            >
              Apply active ink
            </button>
          </div>

          <textarea
            value={activeSide === 'left' ? leftDraft : rightDraft}
            onChange={(e) => {
              if (!draftPage) return;
              const val = e.target.value;
              if (activeSide === 'left') {
                setLeftDraft(val);
                schedulePageSave({ ...draftPage, leftText: val });
              } else {
                setRightDraft(val);
                schedulePageSave({ ...draftPage, rightText: val });
              }
            }}
            rows={4}
            placeholder={`Write on the ${activeSide} page. Use [[Note Title]] to connect notes into Strings...`}
            className="mt-3 w-full resize-none rounded-2xl bg-[var(--surface-container)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
          />
        </div>
      )}

      {/* AI Reflect Drawer */}
      {dockOpen && currentPage && toolMode === 'reflect' && (
        <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 w-[min(640px,94vw)] -translate-x-1/2 rounded-[28px] p-5 md:bottom-[104px]">
          <div className="flex items-center justify-between border-b border-[var(--outline-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                AI Reflection · Spread {currentPage.pageNumber}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={reflectLoading}
                onClick={() => void handleRunReflect()}
                className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {reflectLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>{reflection ? 'Reflect Again' : 'Generate Reflection'}</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('draw')}
                aria-label="Close reflection panel"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-3 text-xs leading-relaxed">
            {reflectError ? (
              <p className="rounded-2xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-[var(--danger)]">
                {reflectError}
              </p>
            ) : reflection ? (
              <div className="space-y-3">
                <p className="text-sm text-[var(--text-primary)]">{reflection.reflection}</p>
                {reflection.themes.length > 0 && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Themes: {reflection.themes.join(' · ')}
                  </p>
                )}
                <div className="rounded-2xl bg-[var(--surface-container)] p-3.5">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {reflection.promptQuestion}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleAppendReflectionPrompt(reflection.promptQuestion)}
                    className="mt-2.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1 text-[11px] font-semibold text-[var(--accent-text)]"
                  >
                    Insert prompt on right page
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[var(--text-secondary)]">
                Tap Generate Reflection to receive a thoughtful summary, emerging themes, and a
                follow-up journal prompt for this spread.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Links Drawer */}
      {dockOpen && currentPage && toolMode === 'links' && (
        <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 w-[min(640px,94vw)] -translate-x-1/2 rounded-[28px] p-4 md:bottom-[104px]">
          <div className="flex items-center justify-between border-b border-[var(--outline-subtle)] pb-2.5">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Connect notes to Spread {currentPage.pageNumber}
            </span>
            <button
              type="button"
              onClick={() => setToolMode('draw')}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-container)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto">
            {notes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Create a note first to connect it here.</p>
            ) : (
              notes.map((n) => {
                const linked = currentPage.linkedNoteIds.includes(n.id);
                return (
                  <div
                    key={n.id}
                    className="flex items-center justify-between rounded-2xl bg-[var(--surface-container)] px-3.5 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenNote(n.id)}
                      className="truncate text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                    >
                      {n.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleLinkedNote(n.id)}
                      className={`rounded-full px-3.5 py-1 font-semibold whitespace-nowrap shrink-0 ${
                        linked
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {linked ? 'Connected' : 'Connect'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Customize Drawer (Cover, Stickers, Ribbons, Plant Pot, Page Photos, Sun Rays & Speed) */}
      {dockOpen && toolMode === 'customize' && (
        <DiaryCustomizeDrawer
          customization={customization}
          currentPageId={currentPage?.id ?? null}
          activeSide={activeSide}
          onChangeSide={setActiveSide}
          onUpdate={handleUpdateCustomization}
          onClose={() => setToolMode('draw')}
          onPreviewClosedCover={() => {
            setBookOpen(false);
          }}
          onInsertText={(side, text) => {
            if (!draftPage || !text.trim()) return;
            if (side === 'left') {
              const next = `${draftPage.leftText.trimEnd()}\n\n${text.trim()}`.trim();
              setLeftDraft(next);
              schedulePageSave({ ...draftPage, leftText: next });
            } else {
              const next = `${draftPage.rightText.trimEnd()}\n\n${text.trim()}`.trim();
              setRightDraft(next);
              schedulePageSave({ ...draftPage, rightText: next });
            }
            setActiveSide(side);
          }}
        />
      )}

      {/* Compact Floating Eraser Size Pill */}
      {dockOpen && bookOpen && toolMode === 'erase' && (
        <div className="m3-elevated fixed bottom-[164px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs md:bottom-[104px]">
          <Eraser className="h-3.5 w-3.5 text-[var(--accent-text)]" />
          <span className="font-medium text-[var(--text-secondary)] whitespace-nowrap">
            Drag over any line to erase
          </span>
          <div className="flex items-center gap-1 rounded-full bg-[var(--surface-container)] p-0.5">
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setEraserSize(sz)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                  eraserSize === sz
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (solid surface — zero backdrop-filter) */}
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
          {/* Page Turn */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => sceneApiRef.current?.flipToIndex(currentIdx - 1)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-container)] disabled:opacity-30"
              title="Turn to previous spread"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono-tabular px-1 text-xs text-[var(--text-secondary)] whitespace-nowrap">
              {pages.length > 0 ? `${currentIdx + 1}/${pages.length}` : '0/0'}
            </span>
            <button
              type="button"
              disabled={currentIdx >= pages.length - 1}
              onClick={() => sceneApiRef.current?.flipToIndex(currentIdx + 1)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-container)] disabled:opacity-30"
              title="Turn to next spread"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void onCreatePage()}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]"
              title="New spread"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          {/* Mode Toggle */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setBookOpen((v) => !v)}
              title={bookOpen ? 'Close book cover' : 'Open book'}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                !bookOpen
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'bg-[var(--surface-container)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
              }`}
            >
              {bookOpen ? <BookOpen className="h-3.5 w-3.5" /> : <BookOpenCheck className="h-3.5 w-3.5" />}
              <span>{bookOpen ? 'Close' : 'Open'}</span>
            </button>
            {(
              [
                { id: 'draw', label: 'Draw', icon: PenTool },
                { id: 'erase', label: 'Erase', icon: Eraser },
                { id: 'type', label: 'Type', icon: Type },
                { id: 'links', label: `Link (${currentPage?.linkedNoteIds.length || 0})`, icon: Link2 },
                { id: 'reflect', label: 'Reflect', icon: Sparkles },
                { id: 'customize', label: 'Customize', icon: Palette },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'draw' || id === 'erase' || id === 'type') setBookOpen(true);
                  setToolMode(id);
                }}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  toolMode === id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          {/* Selectable Pens */}
          <div className="flex items-center gap-1 shrink-0">
            {PEN_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePen(p.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activePen === p.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          {/* Selectable Ink Colors */}
          <div className="flex items-center gap-1.5 shrink-0">
            {INK_OPTIONS.map((ink) => {
              const active = activeInk.toLowerCase() === ink.hex.toLowerCase();
              return (
                <button
                  key={ink.id}
                  type="button"
                  onClick={() => setActiveInk(ink.hex)}
                  title={`${ink.name} ink`}
                  aria-label={`${ink.name} ink`}
                  className="h-5 w-5 rounded-full transition-transform hover:scale-110 shrink-0"
                  style={{
                    backgroundColor: ink.hex,
                    outline: active ? `2px solid var(--accent)` : `1px solid ${ink.swatchRing}`,
                    outlineOffset: active ? '2px' : '0px',
                  }}
                />
              );
            })}
          </div>

          <div className="h-5 w-px bg-[var(--outline-subtle)] shrink-0" />

          {/* Stroke Actions & Sound */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!currentPage}
              onClick={() => currentPage && void onUndoStroke(currentPage.id, activeSide)}
              title={`Undo last stroke (${activeSide} page)`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!currentPage}
              onClick={() => currentPage && void onClearSideStrokes(currentPage.id, activeSide)}
              title={`Clear all ink (${activeSide} page)`}
              aria-label={`Clear all ink on ${activeSide} page`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] disabled:opacity-30"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? 'Mute page sound' : 'Enable page sound'}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-container)] hover:text-[var(--text-primary)]"
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
