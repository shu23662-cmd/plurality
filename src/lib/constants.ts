import { InkOption, PalaceObjectType, PalaceRoomDef, PenOption } from '../types/plurality';

export const INK_OPTIONS: InkOption[] = [
  { id: 'obsidian', name: 'Obsidian', hex: '#1B1D22', swatchRing: '#6C727F' },
  { id: 'sepia', name: 'Sepia', hex: '#5C3D28', swatchRing: '#9E7352' },
  { id: 'brass', name: 'Brass', hex: '#8E6A22', swatchRing: '#C9A45C' },
  { id: 'indigo', name: 'Indigo', hex: '#233B63', swatchRing: '#5C82BE' },
  { id: 'oxblood', name: 'Oxblood', hex: '#6E2429', swatchRing: '#B04A52' },
  { id: 'verdigris', name: 'Verdigris', hex: '#23524A', swatchRing: '#4E9487' },
];

export const PEN_OPTIONS: PenOption[] = [
  {
    id: 'fountain',
    name: 'Fountain',
    width: 2.6,
    opacity: 0.94,
    description: 'Smooth tapered nib',
  },
  {
    id: 'fineliner',
    name: 'Fineliner',
    width: 1.5,
    opacity: 0.98,
    description: 'Crisp drafting line',
  },
  {
    id: 'brush',
    name: 'Brush',
    width: 5.8,
    opacity: 0.78,
    description: 'Expressive broad stroke',
  },
  {
    id: 'dip',
    name: 'Dip Pen',
    width: 2.1,
    opacity: 0.88,
    description: 'Brass nib calligraphy',
  },
];

export const PALACE_OBJECT_OPTIONS: { id: PalaceObjectType; name: string; description: string }[] = [
  { id: 'orrery', name: 'Brass Orrery', description: 'Orbital model of systems' },
  { id: 'codex', name: 'Leather Codex', description: 'Bound folio volume' },
  { id: 'vial', name: 'Glass Vial', description: 'Distilled observation' },
  { id: 'scroll', name: 'Wax Scroll', description: 'Sealed parchment note' },
  { id: 'bust', name: 'Marble Bust', description: 'Classical portrait plinth' },
  { id: 'lamp', name: 'Brass Lamp', description: 'Illuminated key idea' },
  { id: 'frame', name: 'Gilded Frame', description: 'Gallery plate memory' },
  { id: 'compass', name: 'Compass', description: 'Directional principle' },
];

export const PALACE_ROOMS: PalaceRoomDef[] = [
  {
    id: 'foyer',
    name: 'Grand Foyer',
    subtitle: 'Checkered marble atrium and entry plinths',
    accent: '#C9A45C',
    center: [0, 0, 0],
    cameraPos: [0, 3.8, 10.2],
    cameraTarget: [0, 1.5, -0.5],
    anchors: [
      { id: 'foyer_center', label: 'Center Pedestal', position: [0, 1.15, 0], surfaceType: 'pedestal' },
      { id: 'foyer_west', label: 'West Column Plinth', position: [-4.2, 1.15, -1.6], surfaceType: 'pedestal' },
      { id: 'foyer_east', label: 'East Column Plinth', position: [4.2, 1.15, -1.6], surfaceType: 'pedestal' },
      { id: 'foyer_entry_l', label: 'South-West Urn Pedestal', position: [-4.0, 1.15, 3.2], surfaceType: 'pedestal' },
      { id: 'foyer_entry_r', label: 'South-East Urn Pedestal', position: [4.0, 1.15, 3.2], surfaceType: 'pedestal' },
    ],
  },
  {
    id: 'library',
    name: "Scholar's Library",
    subtitle: 'Mahogany stacks, reading table, and alcove',
    accent: '#D49A6A',
    center: [-20, 0, 0],
    cameraPos: [-20, 3.5, 9.6],
    cameraTarget: [-20, 1.4, -1.2],
    anchors: [
      { id: 'lib_desk_l', label: 'Reading Table Left', position: [-21.2, 0.92, 0.8], surfaceType: 'desk' },
      { id: 'lib_desk_r', label: 'Reading Table Right', position: [-18.8, 0.92, 0.8], surfaceType: 'desk' },
      { id: 'lib_plinth_l', label: 'North-West Lectern', position: [-24.0, 1.15, -2.5], surfaceType: 'pedestal' },
      { id: 'lib_plinth_r', label: 'North-East Lectern', position: [-16.0, 1.15, -2.5], surfaceType: 'pedestal' },
      { id: 'lib_shelf_mid', label: 'Alcove Display Shelf', position: [-20, 1.25, -4.6], surfaceType: 'shelf' },
    ],
  },
  {
    id: 'observatory',
    name: 'Observatory Salon',
    subtitle: 'Coffered dome, brass instruments, and night arches',
    accent: '#8FA8D1',
    center: [20, 0, 0],
    cameraPos: [20, 3.8, 9.8],
    cameraTarget: [20, 1.7, -0.8],
    anchors: [
      { id: 'obs_center', label: 'Astrolabe Dais', position: [20, 1.28, -0.4], surfaceType: 'pedestal' },
      { id: 'obs_west', label: 'Meridian Plinth', position: [16.0, 1.15, 0.8], surfaceType: 'pedestal' },
      { id: 'obs_east', label: 'Equinox Plinth', position: [24.0, 1.15, 0.8], surfaceType: 'pedestal' },
      { id: 'obs_north_w', label: 'Star Chart Table West', position: [17.4, 1.0, -3.5], surfaceType: 'desk' },
      { id: 'obs_north_e', label: 'Star Chart Table East', position: [22.6, 1.0, -3.5], surfaceType: 'desk' },
    ],
  },
  {
    id: 'conservatory',
    name: 'Archive Conservatory',
    subtitle: 'Travertine plinths beneath glass-framed arches',
    accent: '#7CA89C',
    center: [0, 0, -20],
    cameraPos: [0, 3.6, -10.4],
    cameraTarget: [0, 1.4, -20.5],
    anchors: [
      { id: 'con_center', label: 'Solstice Basin Plinth', position: [0, 1.15, -20.0], surfaceType: 'pedestal' },
      { id: 'con_nw', label: 'West Glass Bay', position: [-4.2, 1.15, -22.2], surfaceType: 'pedestal' },
      { id: 'con_ne', label: 'East Glass Bay', position: [4.2, 1.15, -22.2], surfaceType: 'pedestal' },
      { id: 'con_sw', label: 'South-West Display', position: [-3.8, 1.15, -17.0], surfaceType: 'pedestal' },
      { id: 'con_se', label: 'South-East Display', position: [3.8, 1.15, -17.0], surfaceType: 'pedestal' },
    ],
  },
];

export const ROOM_BY_ID: Record<string, PalaceRoomDef> = PALACE_ROOMS.reduce(
  (acc, room) => {
    acc[room.id] = room;
    return acc;
  },
  {} as Record<string, PalaceRoomDef>,
);
