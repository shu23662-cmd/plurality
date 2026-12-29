/**
 * 100% offline procedural ambient soundscape engine using Web Audio API.
 * Synthesizes gentle rain, crackling fireplace embers, and window wind
 * with zero external downloads, seamless non-looping texture, and smooth fades.
 */

export interface AmbientMix {
  rain: number; // 0..1
  fireplace: number; // 0..1
  wind: number; // 0..1
  muted: boolean;
}

export interface AmbientPreset {
  id: string;
  name: string;
  mix: AmbientMix;
}

export const AMBIENT_PRESETS: AmbientPreset[] = [
  { id: 'evening', name: 'Quiet Evening', mix: { rain: 0.38, fireplace: 0.28, wind: 0.14, muted: false } },
  { id: 'storm', name: 'Stormy Study', mix: { rain: 0.72, fireplace: 0.18, wind: 0.48, muted: false } },
  { id: 'hearth', name: 'Hearthside', mix: { rain: 0.08, fireplace: 0.68, wind: 0.12, muted: false } },
  { id: 'silence', name: 'Silence', mix: { rain: 0, fireplace: 0, wind: 0, muted: true } },
];

export const DEFAULT_AMBIENT_MIX: AmbientMix = {
  rain: 0,
  fireplace: 0,
  wind: 0,
  muted: true,
};

const STORAGE_KEY = 'plurality_ambient_mix_v1';

export function loadAmbientMix(): AmbientMix {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AMBIENT_MIX;
    const p = JSON.parse(raw) as Partial<AmbientMix>;
    const clamp = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
    return {
      rain: clamp(p.rain),
      fireplace: clamp(p.fireplace),
      wind: clamp(p.wind),
      muted: typeof p.muted === 'boolean' ? p.muted : true,
    };
  } catch {
    return DEFAULT_AMBIENT_MIX;
  }
}

export function saveAmbientMix(mix: AmbientMix): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mix));
  } catch {
    // ignore storage errors
  }
}

function createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown', seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    if (type === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
    } else {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.2;
      }
    }
  }
  return buffer;
}

export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private crackleTimer: number | null = null;
  private fireLevel = 0;
  private isMuted = true;
  private disposed = false;

  private ensureInit() {
    if (this.ctx || this.disposed) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    const pinkBuf = createNoiseBuffer(ctx, 'pink', 4);
    const brownBuf = createNoiseBuffer(ctx, 'brown', 4);

    // 1. RAIN — warm window-patter pink noise + soft high shimmer
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainGain.connect(master);
    this.rainGain = rainGain;

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pinkBuf;
    rainSrc.loop = true;

    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 2600;
    rainLP.Q.value = 0.6;

    const rainHP = ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 280;

    rainSrc.connect(rainHP);
    rainHP.connect(rainLP);
    rainLP.connect(rainGain);
    rainSrc.start();

    // Soft secondary mist layer for depth
    const mistSrc = ctx.createBufferSource();
    mistSrc.buffer = brownBuf;
    mistSrc.loop = true;
    const mistBP = ctx.createBiquadFilter();
    mistBP.type = 'bandpass';
    mistBP.frequency.value = 900;
    mistBP.Q.value = 0.5;
    const mistGain = ctx.createGain();
    mistGain.gain.value = 0.35;
    mistSrc.connect(mistBP);
    mistBP.connect(mistGain);
    mistGain.connect(rainGain);
    mistSrc.start();

    // 2. FIREPLACE — low hearth rumble + procedural ember crackles
    const fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    fireGain.connect(master);
    this.fireGain = fireGain;

    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = brownBuf;
    fireSrc.loop = true;
    const fireLP = ctx.createBiquadFilter();
    fireLP.type = 'lowpass';
    fireLP.frequency.value = 260;
    fireLP.Q.value = 0.8;
    const fireRumbleGain = ctx.createGain();
    fireRumbleGain.gain.value = 0.9;
    fireSrc.connect(fireLP);
    fireLP.connect(fireRumbleGain);
    fireRumbleGain.connect(fireGain);
    fireSrc.start();

    // Crackle scheduler (lightweight bursts when fire channel is active)
    const scheduleCrackle = () => {
      if (this.disposed) return;
      const delay = 140 + Math.random() * 520;
      this.crackleTimer = window.setTimeout(() => {
        if (!this.disposed && this.ctx && this.fireGain && !this.isMuted && this.fireLevel > 0.04) {
          this.triggerEmberPop();
        }
        scheduleCrackle();
      }, delay);
    };
    scheduleCrackle();

    // 3. WIND — slowly breathing bandpass breeze
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    windGain.connect(master);
    this.windGain = windGain;

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;

    const windBP = ctx.createBiquadFilter();
    windBP.type = 'bandpass';
    windBP.frequency.value = 380;
    windBP.Q.value = 3.2;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.11;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 190;
    windLfo.connect(lfoDepth);
    lfoDepth.connect(windBP.frequency);
    windLfo.start();

    const windAmpLfo = ctx.createOscillator();
    windAmpLfo.type = 'sine';
    windAmpLfo.frequency.value = 0.07;
    const windMod = ctx.createGain();
    windMod.gain.value = 0.55;
    const windAmpDepth = ctx.createGain();
    windAmpDepth.gain.value = 0.25;
    windAmpLfo.connect(windAmpDepth);
    windAmpDepth.connect(windMod.gain);
    windAmpLfo.start();

    windSrc.connect(windBP);
    windBP.connect(windMod);
    windMod.connect(windGain);
    windSrc.start();
  }

  private triggerEmberPop() {
    const ctx = this.ctx;
    const target = this.fireGain;
    if (!ctx || !target || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const dur = 0.012 + Math.random() * 0.022;
    const buf = ctx.createBuffer(1, Math.max(16, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.pow(1 - i / data.length, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1400 + Math.random() * 2400;
    hp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.value = 0.14 + Math.random() * 0.22;

    src.connect(hp);
    hp.connect(g);
    g.connect(target);
    src.start(now);
  }

  public applyMix(mix: AmbientMix, allowAutoResume = true) {
    this.fireLevel = mix.fireplace;
    this.isMuted = mix.muted;
    const hasActive = !mix.muted && (mix.rain > 0.01 || mix.fireplace > 0.01 || mix.wind > 0.01);
    if (!hasActive && !this.ctx) return;

    if (allowAutoResume && hasActive) {
      this.ensureInit();
    }
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.rainGain || !this.fireGain || !this.windGain) return;

    if (allowAutoResume && hasActive && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const tc = 0.16;
    this.masterGain.gain.setTargetAtTime(mix.muted ? 0 : 0.72, now, tc);
    this.rainGain.gain.setTargetAtTime(mix.rain * 0.85, now, tc);
    this.fireGain.gain.setTargetAtTime(mix.fireplace * 0.75, now, tc);
    this.windGain.gain.setTargetAtTime(mix.wind * 0.9, now, tc);
  }

  public playTapePress() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const dur = 0.09;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.12;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 1.1;
    src.connect(bp);
    bp.connect(ctx.destination);
    src.start(now);
  }

  public dispose() {
    this.disposed = true;
    if (this.crackleTimer !== null) {
      window.clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
