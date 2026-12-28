import * as THREE from 'three';

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function createWoodTexture(baseHex: string, grainHex: string, repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = grainHex;
  for (let y = 0; y < 512; y += 2) {
    ctx.globalAlpha = 0.08 + hash2d(y, 1) * 0.14;
    ctx.lineWidth = 1 + hash2d(y, 2) * 2.2;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.015 + y * 0.04) * 3.5 + Math.sin(x * 0.04 + y * 0.01) * 1.4;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLeatherTexture(baseHex = '#1E1A18'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const x = hash2d(i, 3) * 256;
    const y = hash2d(i, 7) * 256;
    const r = 0.7 + hash2d(i, 11) * 1.6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,240,220,0.035)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMarbleCheckerTexture(repeat = 6): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const tiles = 2;
  const size = 512 / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const dark = (r + c) % 2 === 0;
      ctx.fillStyle = dark ? '#16181E' : '#2E2D29';
      ctx.fillRect(c * size, r * size, size, size);

      // Subtle marble veining
      ctx.strokeStyle = dark ? 'rgba(201,164,92,0.08)' : 'rgba(236,234,228,0.12)';
      ctx.lineWidth = 1.2;
      for (let v = 0; v < 4; v++) {
        ctx.beginPath();
        const sy = r * size + hash2d(r * 10 + c, v) * size;
        ctx.moveTo(c * size, sy);
        for (let x = 0; x <= size; x += 32) {
          ctx.lineTo(c * size + x, sy + Math.sin(x * 0.04 + v * 2.1) * 18);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(201,164,92,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * size + 1, r * size + 1, size - 2, size - 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPlasterWallTexture(baseHex = '#1A1C22', panelTint = '#22252E'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle wainscoting panel framing
  ctx.fillStyle = panelTint;
  ctx.fillRect(28, 300, 200, 180);
  ctx.fillRect(284, 300, 200, 180);
  ctx.strokeStyle = 'rgba(201,164,92,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 300, 200, 180);
  ctx.strokeRect(284, 300, 200, 180);

  // Soft plaster grain
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.015)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(hash2d(i, 1) * 512, hash2d(i, 5) * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

let cachedSoftwareGl: boolean | null = null;

export function createWebGLSoftwareGuard(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function createPaperTurnSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const bufferSize = ctx.sampleRate * 0.28;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.08;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(750, ctx.currentTime + 0.28);
    filter.Q.value = 0.85;

    noise.connect(filter);
    filter.connect(ctx.destination);
    noise.start();
    noise.onended = () => {
      void ctx.close();
    };
  } catch {
    // Silent fallback when audio is blocked
  }
}
