import * as THREE from 'three';
import {
  BookmarkRibbon,
  CoverSticker,
  DiaryCoverConfig,
  DiaryPlantConfig,
  FoilStyle,
  StickerIconId,
  SunRayLevel,
} from '../types/diaryCustomization';

// ---------- Foil Palette ----------
function foilColors(foil: FoilStyle, coverHex: string): { main: string; dim: string } {
  if (foil === 'silver') return { main: '#D8DEE6', dim: 'rgba(216,222,230,0.45)' };
  if (foil === 'rose') return { main: '#E2AEA3', dim: 'rgba(226,174,163,0.45)' };
  if (foil === 'blind') {
    const isLight = isLightHex(coverHex);
    return isLight
      ? { main: 'rgba(70,58,44,0.48)', dim: 'rgba(70,58,44,0.28)' }
      : { main: 'rgba(0,0,0,0.52)', dim: 'rgba(255,255,255,0.12)' };
  }
  return { main: '#DFBE79', dim: 'rgba(223,190,121,0.45)' };
}

function isLightHex(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 150;
}

// ---------- Canvas Sticker Drawing ----------
export function drawStickerIcon(
  ctx: CanvasRenderingContext2D,
  icon: StickerIconId,
  cx: number,
  cy: number,
  radius: number,
  tint: string,
  rotation = 0,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  // Subtle sticker vinyl backing + drop shadow
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = radius * 0.28;
  ctx.shadowOffsetY = radius * 0.08;

  if (icon === 'stamp') {
    ctx.fillStyle = '#F3ECE0';
    const w = radius * 1.65;
    const h = radius * 1.9;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(110,85,60,0.55)';
    ctx.lineWidth = Math.max(2, radius * 0.06);
    ctx.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.15, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (icon === 'seal') {
    ctx.fillStyle = tint;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = radius * (0.86 + Math.sin(i * 3) * 0.08);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,235,215,0.42)';
    ctx.lineWidth = Math.max(2, radius * 0.07);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,235,215,0.6)';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Die-cut rounded vinyl badge for crisp contrast on any leather color
  ctx.fillStyle = 'rgba(248,243,234,0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = tint;
  ctx.strokeStyle = tint;
  ctx.lineWidth = Math.max(2, radius * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'moon': {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.6, 0.35, Math.PI * 2 - 0.35, false);
      ctx.arc(radius * 0.24, -radius * 0.06, radius * 0.45, Math.PI * 2 - 0.72, 0.72, true);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'sun': {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46);
        ctx.lineTo(Math.cos(a) * radius * 0.68, Math.sin(a) * radius * 0.68);
        ctx.stroke();
      }
      break;
    }
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? radius * 0.64 : radius * 0.28;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'leaf': {
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.62);
      ctx.quadraticCurveTo(-radius * 0.58, 0, 0, -radius * 0.64);
      ctx.quadraticCurveTo(radius * 0.58, 0, 0, radius * 0.62);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = Math.max(1.5, radius * 0.05);
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.54);
      ctx.lineTo(0, -radius * 0.42);
      ctx.stroke();
      break;
    }
    case 'lotus':
    case 'flower': {
      const petals = icon === 'lotus' ? 5 : 6;
      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i / petals) * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(0, -radius * 0.34, radius * 0.18, radius * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#F3D27A';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'butterfly': {
      ctx.beginPath();
      ctx.ellipse(-radius * 0.3, -radius * 0.14, radius * 0.32, radius * 0.24, -0.4, 0, Math.PI * 2);
      ctx.ellipse(radius * 0.3, -radius * 0.14, radius * 0.32, radius * 0.24, 0.4, 0, Math.PI * 2);
      ctx.ellipse(-radius * 0.22, radius * 0.22, radius * 0.22, radius * 0.16, 0.3, 0, Math.PI * 2);
      ctx.ellipse(radius * 0.22, radius * 0.22, radius * 0.22, radius * 0.16, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2B2118';
      ctx.fillRect(-radius * 0.05, -radius * 0.32, radius * 0.1, radius * 0.68);
      break;
    }
    case 'compass': {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.48);
      ctx.lineTo(radius * 0.16, 0);
      ctx.lineTo(0, radius * 0.48);
      ctx.lineTo(-radius * 0.16, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.48);
      ctx.bezierCurveTo(-radius * 0.72, radius * 0.05, -radius * 0.62, -radius * 0.58, 0, -radius * 0.18);
      ctx.bezierCurveTo(radius * 0.62, -radius * 0.58, radius * 0.72, radius * 0.05, 0, radius * 0.48);
      ctx.fill();
      break;
    }
    case 'sparkles': {
      const drawFourPoint = (x: number, y: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - r);
        ctx.fill();
      };
      drawFourPoint(-radius * 0.12, -radius * 0.06, radius * 0.46);
      drawFourPoint(radius * 0.34, -radius * 0.36, radius * 0.2);
      drawFourPoint(radius * 0.28, radius * 0.34, radius * 0.16);
      break;
    }
  }

  ctx.restore();
}

// ---------- Book Cover Dynamic Canvas Texture ----------
export function renderBookCoverTexture(canvas: HTMLCanvasElement, cover: DiaryCoverConfig) {
  const W = 768;
  const H = 1024;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base leather / linen fill
  ctx.fillStyle = cover.color;
  ctx.fillRect(0, 0, W, H);

  // Subtle leather pebble grain
  const isLight = isLightHex(cover.color);
  for (let i = 0; i < 3600; i++) {
    const x = ((i * 227) % W) + ((i * 13) % 7);
    const y = ((i * 397) % H) + ((i * 19) % 5);
    const r = 0.8 + (i % 3) * 0.7;
    ctx.fillStyle =
      i % 2 === 0
        ? isLight
          ? 'rgba(90,72,48,0.04)'
          : 'rgba(255,245,225,0.035)'
        : 'rgba(0,0,0,0.09)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spine crease shadow on left edge
  const spineGrad = ctx.createLinearGradient(0, 0, 88, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.42)');
  spineGrad.addColorStop(0.5, 'rgba(0,0,0,0.12)');
  spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 88, H);

  const foil = foilColors(cover.foil, cover.color);
  ctx.save();
  ctx.strokeStyle = foil.dim;
  ctx.fillStyle = foil.main;

  if (cover.pattern === 'frame' || cover.pattern === 'botanical') {
    ctx.lineWidth = 3;
    ctx.strokeRect(64, 58, W - 128, H - 116);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(80, 74, W - 160, H - 148);
  }

  if (cover.pattern === 'botanical') {
    // Delicate corner leaf sprigs
    const corners = [
      [112, 108, 1, 1],
      [W - 112, 108, -1, 1],
      [112, H - 108, 1, -1],
      [W - 112, H - 108, -1, -1],
    ];
    corners.forEach(([x, y, sx, sy]) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(46, 12, 74, 62);
      ctx.stroke();
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 18, i * 11, 11, 5, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  if (cover.pattern === 'constellation') {
    const stars = [
      [160, 170],
      [270, 210],
      [380, 140],
      [510, 195],
      [610, 145],
      [190, 820],
      [330, 860],
      [480, 800],
      [600, 855],
    ];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    stars.slice(0, 5).forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.beginPath();
    stars.slice(5).forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    stars.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  if (cover.pattern === 'grid') {
    ctx.strokeStyle = foil.dim;
    ctx.lineWidth = 1;
    for (let x = 96; x < W - 64; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x, H - 64);
      ctx.stroke();
    }
    for (let y = 96; y < H - 64; y += 64) {
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.lineTo(W - 64, y);
      ctx.stroke();
    }
  }

  // Embossed Title & Subtitle
  ctx.textAlign = 'center';
  ctx.fillStyle = foil.main;
  ctx.font = '600 58px "Cormorant Garamond", Georgia, serif';
  ctx.fillText((cover.title || '').toUpperCase().slice(0, 22), W / 2, H * 0.56);

  if (cover.subtitle) {
    ctx.fillStyle = foil.dim;
    ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(cover.subtitle.slice(0, 32), W / 2, H * 0.615);
  }
  ctx.restore();

  // Render vinyl stickers placed on the cover
  cover.stickers.forEach((stk: CoverSticker) => {
    drawStickerIcon(
      ctx,
      stk.icon,
      stk.x * W,
      stk.y * H,
      58 * stk.scale,
      stk.tint,
      stk.rotation,
    );
  });
}

// ---------- Customizable Potted Plant Builder ----------
export function buildCustomPlantPot(
  config: DiaryPlantConfig,
  castShadows: boolean,
): THREE.Group {
  const root = new THREE.Group();
  const scaleMap = { sm: 0.78, md: 1.0, lg: 1.24 };
  root.scale.setScalar(scaleMap[config.size] || 1.0);

  const potMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.potColor),
    roughness: config.shape === 'brass' ? 0.28 : config.shape === 'ceramic' ? 0.42 : 0.78,
    metalness: config.shape === 'brass' ? 0.85 : 0.04,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x261d17,
    roughness: 0.96,
    metalness: 0,
  });

  let rimY = 0.72;

  if (config.shape === 'terracotta') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.66, 22), potMat);
    body.position.y = 0.33;
    body.castShadow = castShadows;
    body.receiveShadow = true;
    root.add(body);

    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.43, 0.14, 22), potMat);
    lip.position.y = 0.68;
    lip.castShadow = castShadows;
    root.add(lip);

    // Saucer dish
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.05, 20), potMat);
    saucer.position.y = 0.025;
    saucer.receiveShadow = true;
    root.add(saucer);
    rimY = 0.71;
  } else if (config.shape === 'ceramic') {
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 22, 14, 0, Math.PI * 2, Math.PI * 0.24, Math.PI * 0.76),
      potMat,
    );
    bowl.scale.set(1, 0.88, 1);
    bowl.position.y = 0.38;
    bowl.castShadow = castShadows;
    bowl.receiveShadow = true;
    root.add(bowl);
    rimY = 0.62;
  } else if (config.shape === 'brass') {
    // Mid-century brass planter on 3 dark walnut legs
    const legMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.7 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.34, 10), legMat);
      leg.position.set(Math.cos(a) * 0.28, 0.17, Math.sin(a) * 0.28);
      leg.rotation.z = Math.cos(a) * 0.14;
      leg.rotation.x = -Math.sin(a) * 0.14;
      leg.castShadow = castShadows;
      root.add(leg);
    }
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.56, 24), potMat);
    cyl.position.y = 0.52;
    cyl.castShadow = castShadows;
    root.add(cyl);
    rimY = 0.77;
  } else {
    // Architectural slate cube planter
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.72), potMat);
    cube.position.y = 0.34;
    cube.castShadow = castShadows;
    cube.receiveShadow = true;
    root.add(cube);
    rimY = 0.67;
  }

  // Soil disc
  const soil =
    config.shape === 'slate'
      ? new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.62), soilMat)
      : new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.06, 18), soilMat);
  soil.position.y = rimY;
  soil.receiveShadow = true;
  root.add(soil);

  // Leaf materials
  const leafDark = new THREE.MeshStandardMaterial({
    color: 0x2f5e3e,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const leafBright = new THREE.MeshStandardMaterial({
    color: 0x4b8054,
    roughness: 0.54,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b633c, roughness: 0.75 });

  if (config.species === 'monstera') {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.2;
      const h = 0.62 + (i % 3) * 0.22;
      const reach = 0.26 + (i % 2) * 0.16;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, rimY, 0),
        new THREE.Vector3(Math.cos(a) * reach * 0.5, rimY + h * 0.65, Math.sin(a) * reach * 0.5),
        new THREE.Vector3(Math.cos(a) * reach, rimY + h, Math.sin(a) * reach),
      ]);
      const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.022, 6, false), stemMat);
      stem.castShadow = castShadows;
      root.add(stem);

      const leafGeo = new THREE.CircleGeometry(0.24 + (i % 2) * 0.05, 10);
      leafGeo.scale(0.86, 1.25, 1);
      const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? leafDark : leafBright);
      leaf.position.set(Math.cos(a) * reach, rimY + h + 0.02, Math.sin(a) * reach);
      leaf.rotation.x = -Math.PI * 0.36;
      leaf.rotation.y = -a + Math.PI / 2;
      leaf.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
      leaf.castShadow = castShadows;
      leaf.receiveShadow = true;
      root.add(leaf);
    }
  } else if (config.species === 'succulent') {
    const petalMatA = new THREE.MeshStandardMaterial({ color: 0x5c8c78, roughness: 0.55 });
    const petalMatB = new THREE.MeshStandardMaterial({ color: 0x7ea892, roughness: 0.48 });
    for (let i = 0; i < 20; i++) {
      const golden = i * 2.39996;
      const radius = 0.06 + Math.sqrt(i) * 0.068;
      const tilt = 0.28 + i * 0.045;
      const pGeo = new THREE.SphereGeometry(0.11, 10, 8);
      pGeo.scale(0.75, 0.42, 1.55);
      const petal = new THREE.Mesh(pGeo, i % 2 === 0 ? petalMatA : petalMatB);
      petal.position.set(
        Math.cos(golden) * radius,
        rimY + 0.09 + (20 - i) * 0.008,
        Math.sin(golden) * radius,
      );
      petal.rotation.order = 'YXZ';
      petal.rotation.y = -golden + Math.PI / 2;
      petal.rotation.x = tilt;
      petal.castShadow = castShadows;
      root.add(petal);
    }
  } else if (config.species === 'fern') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const frond = new THREE.Group();
      frond.position.set(0, rimY + 0.02, 0);
      frond.rotation.y = a;
      for (let j = 1; j <= 5; j++) {
        const t = j / 5;
        const r = t * 0.55;
        const y = Math.sin(t * Math.PI * 0.78) * 0.55;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.14 * (1.15 - t * 0.5), 0.015, 0.08),
          j % 2 === 0 ? leafBright : leafDark,
        );
        blade.position.set(0, y, r);
        blade.rotation.x = t * 0.65;
        blade.castShadow = castShadows;
        frond.add(blade);
      }
      root.add(frond);
    }
  } else {
    // Sculpted miniature bonsai tree
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3728, roughness: 0.88 });
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, rimY, 0),
      new THREE.Vector3(-0.12, rimY + 0.34, 0.06),
      new THREE.Vector3(0.08, rimY + 0.68, -0.04),
      new THREE.Vector3(-0.04, rimY + 0.96, 0.02),
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 14, 0.055, 8, false), trunkMat);
    trunk.castShadow = castShadows;
    root.add(trunk);

    const pads: [number, number, number, number][] = [
      [-0.24, rimY + 0.66, 0.14, 0.24],
      [0.24, rimY + 0.8, -0.1, 0.22],
      [-0.04, rimY + 1.04, 0.02, 0.3],
    ];
    pads.forEach(([x, y, z, r], idx) => {
      const tuft = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        idx % 2 === 0 ? leafDark : leafBright,
      );
      tuft.scale.set(1.25, 0.58, 1.15);
      tuft.position.set(x, y, z);
      tuft.castShadow = castShadows;
      root.add(tuft);
    });
  }

  return root;
}

// ---------- Soft Volumetric Sun Rays from the Right Side ----------
export function createSunRaySystem(
  isSoftwareGl: boolean,
  lowPower: boolean,
): {
  group: THREE.Group;
  setLevel: (level: SunRayLevel) => void;
  update: (timeSec: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();

  // Procedural feathered light shaft gradient texture
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 256;
  texCanvas.height = 512;
  const ctx = texCanvas.getContext('2d')!;
  const gradV = ctx.createLinearGradient(0, 0, 0, 512);
  gradV.addColorStop(0, 'rgba(255,226,168,0.52)');
  gradV.addColorStop(0.55, 'rgba(255,214,148,0.16)');
  gradV.addColorStop(1, 'rgba(255,204,132,0)');
  ctx.fillStyle = gradV;
  ctx.fillRect(0, 0, 256, 512);

  // Soft horizontal edge fade
  ctx.globalCompositeOperation = 'destination-in';
  const gradH = ctx.createLinearGradient(0, 0, 256, 0);
  gradH.addColorStop(0, 'rgba(255,255,255,0)');
  gradH.addColorStop(0.28, 'rgba(255,255,255,1)');
  gradH.addColorStop(0.72, 'rgba(255,255,255,1)');
  gradH.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradH;
  ctx.fillRect(0, 0, 256, 512);

  const rayTex = new THREE.CanvasTexture(texCanvas);
  rayTex.colorSpace = THREE.SRGBColorSpace;

  const shafts: THREE.Mesh[] = [];
  const shaftMats: THREE.MeshBasicMaterial[] = [];

  const configs = [
    { pos: [4.6, 3.3, -1.0], w: 2.3, h: 9.0, rotZ: 0.68, rotY: -0.22, baseOp: 0.24 },
    { pos: [5.0, 3.1, 0.9], w: 2.0, h: 8.6, rotZ: 0.71, rotY: -0.14, baseOp: 0.2 },
    { pos: [4.1, 3.5, -2.6], w: 1.6, h: 8.4, rotZ: 0.64, rotY: -0.3, baseOp: 0.14 },
  ];

  configs.forEach((cfg) => {
    const mat = new THREE.MeshBasicMaterial({
      map: rayTex,
      transparent: true,
      opacity: cfg.baseOp,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), mat);
    mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    mesh.rotation.set(-0.08, cfg.rotY, cfg.rotZ);
    mesh.userData = { baseOp: cfg.baseOp };
    group.add(mesh);
    shafts.push(mesh);
    shaftMats.push(mat);
  });

  // Subtle floating dust motes caught inside the right-side sunbeam
  const moteCount = isSoftwareGl ? 0 : lowPower ? 24 : 52;
  let points: THREE.Points | null = null;
  let moteMat: THREE.PointsMaterial | null = null;
  let moteBasePos: Float32Array | null = null;
  let moteGeo: THREE.BufferGeometry | null = null;

  if (moteCount > 0) {
    moteGeo = new THREE.BufferGeometry();
    const arr = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      arr[i * 3] = 0.2 + Math.random() * 5.2;
      arr[i * 3 + 1] = 0.5 + Math.random() * 3.8;
      arr[i * 3 + 2] = -2.8 + Math.random() * 4.8;
    }
    moteBasePos = new Float32Array(arr);
    moteGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    moteMat = new THREE.PointsMaterial({
      color: 0xffe4ad,
      size: 0.055,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    points = new THREE.Points(moteGeo, moteMat);
    group.add(points);
  }

  let levelMult = 1;
  const setLevel = (level: SunRayLevel) => {
    if (level === 'off') {
      group.visible = false;
      levelMult = 0;
    } else if (level === 'soft') {
      group.visible = true;
      levelMult = 0.72;
    } else {
      group.visible = true;
      levelMult = 1.25;
    }
    shafts.forEach((s, idx) => {
      shaftMats[idx].opacity = (s.userData.baseOp as number) * levelMult;
    });
    if (moteMat) moteMat.opacity = Math.min(0.85, 0.36 * levelMult);
  };

  setLevel('soft');

  const update = (timeSec: number) => {
    if (!group.visible) return;
    shafts.forEach((s, idx) => {
      const base = s.userData.baseOp as number;
      const shimmer = 0.92 + Math.sin(timeSec * 0.65 + idx * 1.9) * 0.08;
      shaftMats[idx].opacity = Math.min(0.6, base * levelMult * shimmer);
    });
    if (moteGeo && moteBasePos) {
      const attr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        attr.setXYZ(
          i,
          moteBasePos[i * 3] + Math.sin(timeSec * 0.35 + i) * 0.14,
          moteBasePos[i * 3 + 1] + Math.cos(timeSec * 0.42 + i * 1.3) * 0.12,
          moteBasePos[i * 3 + 2] + Math.sin(timeSec * 0.28 + i * 0.7) * 0.1,
        );
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = () => {
    rayTex.dispose();
    shaftMats.forEach((m) => m.dispose());
    shafts.forEach((s) => s.geometry.dispose());
    moteGeo?.dispose();
    moteMat?.dispose();
  };

  return { group, setLevel, update, dispose };
}

// ---------- Silk Bookmark Ribbons ----------
export function buildRibbonBookmarks(
  bookmarks: BookmarkRibbon[],
  pageH: number,
  castShadows: boolean,
): THREE.Group {
  const group = new THREE.Group();
  bookmarks.slice(0, 3).forEach((bm, idx) => {
    const spread = bm.offsetX + (idx - (bookmarks.length - 1) / 2) * 0.16;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.228, -pageH / 2 - 0.04),
      new THREE.Vector3(spread * 0.25, 0.236, -0.2),
      new THREE.Vector3(spread * 0.85, 0.225, pageH / 2 - 0.05),
      new THREE.Vector3(spread * 1.4, 0.045, pageH / 2 + 0.44 + idx * 0.08),
    ]);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.022, 6, false),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(bm.color),
        roughness: 0.68,
        metalness: 0.06,
      }),
    );
    mesh.scale.set(1.55, 0.24, 1);
    mesh.castShadow = castShadows;
    group.add(mesh);
  });
  return group;
}

// ---------- Soft Dappled Botanical Leaf Shadows Over the Book ----------
export function createLeafShadowOverlay(): {
  mesh: THREE.Mesh;
  setLevel: (level: SunRayLevel) => void;
  update: (timeSec: number, isBookOpen: boolean) => void;
  dispose: () => void;
} {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Softly blurred overhanging branches & monstera-like leaves entering from top-right
  ctx.save();
  ctx.filter = 'blur(9px)';
  ctx.fillStyle = '#18110B';
  ctx.strokeStyle = '#18110B';
  ctx.lineCap = 'round';

  const drawStem = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
  };

  const drawLeaf = (x: number, y: number, rx: number, ry: number, rot: number, alpha: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.bezierCurveTo(rx * 1.15, -ry * 0.45, rx * 1.05, ry * 0.55, 0, ry);
    ctx.bezierCurveTo(-rx * 1.05, ry * 0.55, -rx * 1.15, -ry * 0.45, 0, -ry);
    ctx.fill();
    ctx.restore();
  };

  // Upper-right branch sweeping onto the right page
  ctx.globalAlpha = 0.55;
  drawStem(W + 20, 40, 390, 120, 265, 210, 7);
  drawLeaf(420, 95, 34, 62, 1.05, 0.72);
  drawLeaf(365, 138, 30, 56, 0.65, 0.68);
  drawLeaf(330, 196, 28, 52, 1.38, 0.64);
  drawLeaf(278, 224, 24, 46, 0.85, 0.52);

  // Mid-right leafy frond grazing the lower-right page corner
  ctx.globalAlpha = 0.48;
  drawStem(W + 16, 285, 420, 315, 315, 370, 6);
  drawLeaf(455, 280, 28, 58, 1.25, 0.66);
  drawLeaf(408, 326, 26, 52, 0.78, 0.62);
  drawLeaf(362, 368, 24, 48, 1.48, 0.54);
  drawLeaf(316, 388, 20, 38, 1.05, 0.4);

  // A couple of delicate stray dappled leaves touching the center-left margin
  drawLeaf(220, 125, 22, 42, 0.92, 0.34);
  drawLeaf(178, 165, 18, 34, 1.35, 0.24);
  drawLeaf(245, 318, 20, 36, 0.6, 0.22);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const geo = new THREE.PlaneGeometry(5.6, 3.8);
  geo.rotateX(-Math.PI / 2);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.35, 0.36, -0.05);
  mesh.renderOrder = 4;

  let baseOpacity = 0.22;
  const setLevel = (level: SunRayLevel) => {
    if (level === 'off') {
      mesh.visible = false;
      baseOpacity = 0;
    } else if (level === 'soft') {
      mesh.visible = true;
      baseOpacity = 0.22;
    } else {
      mesh.visible = true;
      baseOpacity = 0.32;
    }
    mat.opacity = baseOpacity;
  };

  setLevel('soft');

  const update = (timeSec: number, isBookOpen: boolean) => {
    if (!mesh.visible) return;
    // Gentle breeze drift from the right window
    const targetY = isBookOpen ? 0.36 : 0.48;
    mesh.position.y += (targetY - mesh.position.y) * 0.08;
    mesh.position.x = (isBookOpen ? 0.32 : 0.12) + Math.sin(timeSec * 0.45) * 0.09;
    mesh.position.z = -0.04 + Math.cos(timeSec * 0.38) * 0.06;
    mesh.rotation.y = Math.sin(timeSec * 0.32) * 0.025;
    mat.opacity = baseOpacity * (0.94 + Math.sin(timeSec * 0.55) * 0.06);
  };

  const dispose = () => {
    tex.dispose();
    geo.dispose();
    mat.dispose();
  };

  return { mesh, setLevel, update, dispose };
}
