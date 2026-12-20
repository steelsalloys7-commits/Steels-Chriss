import type {
  BondProfile,
  EnergyStatePreset,
  InterestSymbolId,
  SoulNode,
  TouchRipple,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  averageAuraHex,
  blendAuraRgb,
  computeSoulNodePositions,
  createRipplePool,
  DEFAULT_BOND_PROFILE,
  ENERGY_STATE_MAP,
  hexToRgbString,
  sampleSoulAuraRgba,
  spawnRipple,
  stepRipples,
} from './bondLogic';

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  huePos: number;
  twinklePhase: number;
}

interface OrbitGlyphState {
  phaseOffset: number;
  radiusMul: number;
  speedMul: number;
  bobAmp: number;
  sizeMul: number;
}

export interface EnergyFieldState {
  elapsed: number;
  particlePhase: number;
  driftPhase: number;
  spectrum: Float32Array;
  particles: DustParticle[];
  ripples: TouchRipple[];
  glyphSeeds: OrbitGlyphState[];
  bgCache: HTMLCanvasElement | null;
  bgCacheKey: string;
}

const MAX_PARTICLES = 150;
const SPECTRUM_BARS = 52;

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createEnergyFieldState(seed = 2026): EnergyFieldState {
  const rand = createSeededRandom(seed);
  const particles: DustParticle[] = Array.from({length: MAX_PARTICLES}, () => ({
    x: rand(),
    y: rand(),
    vx: (rand() - 0.5) * 0.018,
    vy: -0.004 - rand() * 0.022,
    radius: 0.7 + rand() * 1.9,
    alpha: 0.2 + rand() * 0.65,
    huePos: rand(),
    twinklePhase: rand() * Math.PI * 2,
  }));

  const glyphSeeds: OrbitGlyphState[] = Array.from({length: 12}, (_, i) => ({
    phaseOffset: (i / 12) * Math.PI * 2,
    radiusMul: 1.05 + (i % 3) * 0.24 + rand() * 0.08,
    speedMul: (i % 2 === 0 ? 1 : -0.82) * (0.75 + rand() * 0.35),
    bobAmp: 0.015 + rand() * 0.02,
    sizeMul: 0.9 + rand() * 0.25,
  }));

  return {
    elapsed: 0,
    particlePhase: 0,
    driftPhase: 0,
    spectrum: new Float32Array(SPECTRUM_BARS),
    particles,
    ripples: createRipplePool(14),
    glyphSeeds,
    bgCache: null,
    bgCacheKey: '',
  };
}

let mandalaCachePromise: Promise<HTMLImageElement> | null = null;

export function loadMandalaImage(): Promise<HTMLImageElement> {
  if (mandalaCachePromise) return mandalaCachePromise;
  mandalaCachePromise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      mandalaCachePromise = null;
      reject(err);
    };
    img.src = '/mandala-hq.png';
  });
  return mandalaCachePromise;
}

export function triggerFieldRipple(
  state: EnergyFieldState,
  normX: number,
  normY: number,
  width: number,
  height: number,
  bond: BondProfile,
  settings: WallpaperSettings,
  strength = 1
): void {
  const safeBond = bond || DEFAULT_BOND_PROFILE;
  const souls = safeBond.souls.length > 0 ? safeBond.souls : DEFAULT_BOND_PROFILE.souls;
  const energyState =
    ENERGY_STATE_MAP[settings.energyState] ??
    ENERGY_STATE_MAP[safeBond.energyState] ??
    ENERGY_STATE_MAP.harmony;

  const isLandscape = width > height;
  const cx = width * 0.5;
  const cy = isLandscape ? height * 0.44 : height * 0.42;
  const orbitRx = isLandscape ? width * 0.24 : width * 0.34;
  const orbitRy = isLandscape ? height * 0.25 : height * 0.19;
  const positions = computeSoulNodePositions(
    souls.length,
    cx,
    cy,
    orbitRx,
    orbitRy,
    state.elapsed,
    energyState
  );

  // Pick the closest soul node color so each touch connects naturally to its nearest aura
  let closestColor = averageAuraHex(souls);
  let bestDist = Infinity;
  const px = normX * width;
  const py = normY * height;
  for (let i = 0; i < positions.length; i++) {
    const dx = px - positions[i].x;
    const dy = py - positions[i].y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDist) {
      bestDist = distSq;
      closestColor = souls[i]?.color ?? closestColor;
    }
  }

  spawnRipple(
    state.ripples,
    normX,
    normY,
    closestColor,
    strength,
    energyState.rippleSpeed * Math.max(0.55, settings.animationSpeed * 0.85)
  );
}

export function stepEnergyFieldState(
  state: EnergyFieldState,
  dt: number,
  settings: WallpaperSettings,
  bond: BondProfile,
  audioBins?: Float32Array,
  audioActive = false
): void {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  const energy =
    ENERGY_STATE_MAP[settings.energyState] ??
    ENERGY_STATE_MAP[bond.energyState] ??
    ENERGY_STATE_MAP.harmony;

  state.elapsed += safeDt * settings.animationSpeed;
  state.particlePhase += safeDt * settings.snowSpeed;
  state.driftPhase += safeDt * (0.4 + settings.mandalaDrift * 0.7);
  stepRipples(state.ripples, safeDt);

  const activeParticles = Math.max(
    24,
    Math.min(MAX_PARTICLES, Math.round(MAX_PARTICLES * settings.particleDensity * 0.65))
  );
  for (let i = 0; i < activeParticles; i++) {
    const p = state.particles[i];
    p.x += p.vx * safeDt * settings.snowSpeed * (0.6 + energy.orbitSpeed * 0.35);
    p.y += p.vy * safeDt * settings.snowSpeed * (0.6 + energy.orbitSpeed * 0.35);
    if (p.y < -0.04) {
      p.y = 1.04;
      p.x = (p.x + 0.37) % 1;
    }
    if (p.x < -0.04) p.x = 1.04;
    if (p.x > 1.04) p.x = -0.04;
  }

  const smoothing = 1 - Math.exp(-safeDt * 10);
  for (let i = 0; i < SPECTRUM_BARS; i++) {
    let target: number;
    if (audioActive && audioBins && audioBins.length > 0) {
      const binIdx = Math.min(
        audioBins.length - 1,
        Math.floor((i / SPECTRUM_BARS) * audioBins.length * 0.85)
      );
      target = Math.max(0.08, Math.min(1, audioBins[binIdx]));
    } else {
      const waveA = Math.sin(
        state.elapsed * 1.45 * energy.orbitSpeed + i * 0.38
      );
      const waveB = Math.cos(
        state.elapsed * 0.85 * energy.orbitSpeed - i * 0.21
      );
      const waveC = Math.sin(
        state.elapsed * 2.1 + i * (0.14 * energy.waveHarmonic)
      );
      target = 0.22 + 0.28 * (0.5 + 0.5 * waveA) + 0.16 * (0.5 + 0.5 * waveB) + 0.08 * waveC;
    }
    state.spectrum[i] += (target - state.spectrum[i]) * smoothing;
  }
}

function ensureBackgroundCache(
  state: EnergyFieldState,
  width: number,
  height: number,
  energy: EnergyStatePreset,
  souls: SoulNode[],
  horizonHaze: number,
  vignetteDepth: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const avgHex = averageAuraHex(souls);
  const firstHex = souls[0]?.color ?? '#00f5ff';
  const lastHex = souls[souls.length - 1]?.color ?? '#ff23c3';
  const key = `${width}x${height}|${energy.id}|${avgHex}|${firstHex}|${lastHex}|${horizonHaze.toFixed(
    2
  )}|${vignetteDepth.toFixed(2)}`;
  if (state.bgCache && state.bgCacheKey === key) return state.bgCache;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const bctx = canvas.getContext('2d');
  if (!bctx) return null;

  // Deep obsidian vertical sky gradient
  const grad = bctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, energy.skyTop);
  grad.addColorStop(0.52, energy.skyMid);
  grad.addColorStop(1, energy.skyBottom);
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, width, height);

  // Broad ambient aura blooms anchored subtly behind the core and lower corner
  const cx = width * 0.5;
  const cy = width > height ? height * 0.44 : height * 0.42;
  const mainRadius = Math.max(width, height) * 0.56;
  const hazeAlpha = 0.08 + horizonHaze * 0.24;

  const bloomA = bctx.createRadialGradient(
    cx - width * 0.16,
    cy - height * 0.08,
    0,
    cx - width * 0.16,
    cy - height * 0.08,
    mainRadius * 0.85
  );
  bloomA.addColorStop(0, `rgba(${hexToRgbString(firstHex)},${hazeAlpha.toFixed(3)})`);
  bloomA.addColorStop(0.55, `rgba(${hexToRgbString(firstHex)},${(hazeAlpha * 0.28).toFixed(3)})`);
  bloomA.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = bloomA;
  bctx.fillRect(0, 0, width, height);

  const bloomB = bctx.createRadialGradient(
    cx + width * 0.18,
    cy + height * 0.12,
    0,
    cx + width * 0.18,
    cy + height * 0.12,
    mainRadius * 0.8
  );
  bloomB.addColorStop(0, `rgba(${hexToRgbString(lastHex)},${(hazeAlpha * 0.92).toFixed(3)})`);
  bloomB.addColorStop(0.55, `rgba(${hexToRgbString(lastHex)},${(hazeAlpha * 0.25).toFixed(3)})`);
  bloomB.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = bloomB;
  bctx.fillRect(0, 0, width, height);

  // Horizon ambient shelf glow
  if (horizonHaze > 0.01) {
    const shelf = bctx.createRadialGradient(
      cx,
      height * 0.88,
      0,
      cx,
      height * 0.88,
      Math.max(width, height) * 0.55
    );
    shelf.addColorStop(
      0,
      `rgba(${hexToRgbString(avgHex)},${(horizonHaze * 0.16).toFixed(3)})`
    );
    shelf.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = shelf;
    bctx.fillRect(0, 0, width, height);
  }

  // Soft edge vignette for crisp lock-screen readability
  if (vignetteDepth > 0.01) {
    const vig = bctx.createRadialGradient(
      cx,
      cy,
      Math.min(width, height) * 0.22,
      cx,
      cy,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2,4,10,${(vignetteDepth * 0.72).toFixed(3)})`);
    bctx.fillStyle = vig;
    bctx.fillRect(0, 0, width, height);
  }

  state.bgCache = canvas;
  state.bgCacheKey = key;
  return canvas;
}

function drawHarmonicRings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseRadius: number,
  state: EnergyFieldState,
  souls: SoulNode[],
  energy: EnergyStatePreset,
  glow: number,
  ribbonIntensity: number
): void {
  const ringCount = 5;
  ctx.save();
  for (let r = 0; r < ringCount; r++) {
    const t = r / ringCount;
    const rad = baseRadius * (1.18 + r * 0.34);
    const freq = energy.waveHarmonic + r;
    const rot = state.elapsed * (r % 2 === 0 ? 0.12 : -0.09) * energy.orbitSpeed;
    const alpha = Math.min(0.65, (0.28 - r * 0.032) * glow * Math.max(0.25, ribbonIntensity));
    if (alpha <= 0.01) continue;

    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        Math.sin(a * freq + state.elapsed * 0.9 + r * 1.1) *
        (baseRadius * 0.045 * (0.45 + ribbonIntensity * 0.55));
      const x = cx + Math.cos(a + rot) * (rad + wobble);
      const y = cy + Math.sin(a + rot) * (rad * 0.94 + wobble);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = sampleSoulAuraRgba(
      souls,
      t + state.elapsed * 0.04,
      alpha
    );
    ctx.lineWidth = r === 0 ? 2.1 : 1.15;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPrismConstellation(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseRadius: number,
  state: EnergyFieldState,
  souls: SoulNode[],
  energy: EnergyStatePreset,
  glow: number,
  ribbonIntensity: number
): void {
  const outerCount = 12;
  const innerCount = 6;
  const outerPts: {x: number; y: number}[] = [];
  const innerPts: {x: number; y: number}[] = [];

  for (let i = 0; i < outerCount; i++) {
    const a =
      (i / outerCount) * Math.PI * 2 +
      state.elapsed * 0.065 * energy.orbitSpeed;
    const rad =
      baseRadius *
      (1.85 + 0.22 * Math.sin(state.elapsed * 0.7 + i * 1.7));
    outerPts.push({x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad * 0.92});
  }
  for (let i = 0; i < innerCount; i++) {
    const a =
      (i / innerCount) * Math.PI * 2 -
      state.elapsed * 0.095 * energy.orbitSpeed;
    const rad =
      baseRadius *
      (1.22 + 0.14 * Math.cos(state.elapsed * 0.8 + i * 2.1));
    innerPts.push({x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad * 0.92});
  }

  ctx.save();
  const facetAlpha = Math.min(0.28, 0.09 * glow * Math.max(0.2, ribbonIntensity));
  const lineAlpha = Math.min(0.55, 0.24 * glow * Math.max(0.2, ribbonIntensity));

  for (let i = 0; i < innerCount; i++) {
    const a = innerPts[i];
    const b = outerPts[(i * 2) % outerCount];
    const c = outerPts[(i * 2 + 1) % outerCount];
    const d = innerPts[(i + 1) % innerCount];

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = sampleSoulAuraRgba(
      souls,
      i / innerCount + state.elapsed * 0.03,
      facetAlpha * (i % 2 === 0 ? 1 : 0.55)
    );
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.strokeStyle = sampleSoulAuraRgba(
      souls,
      i / innerCount + state.elapsed * 0.04,
      lineAlpha
    );
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }

  // Luminous vertex stars
  for (let i = 0; i < outerPts.length; i++) {
    const pt = outerPts[i];
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = sampleSoulAuraRgba(
      souls,
      i / outerPts.length + 0.12,
      Math.min(0.95, 0.55 * glow)
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawSilkWavefield(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cy: number,
  state: EnergyFieldState,
  souls: SoulNode[],
  energy: EnergyStatePreset,
  glow: number,
  ribbonIntensity: number
): void {
  if (ribbonIntensity <= 0.01) return;
  const ribbonCount = 5;
  const steps = 42;
  ctx.save();
  for (let r = 0; r < ribbonCount; r++) {
    const offsetFrac = (r - (ribbonCount - 1) / 2) * 0.11;
    const baseY = cy + height * offsetFrac;
    const amp = height * (0.045 + r * 0.008) * Math.min(1.4, ribbonIntensity);
    const freq = 1.6 + r * 0.32 + energy.waveHarmonic * 0.15;
    const phase = state.elapsed * (0.55 + r * 0.12) * energy.orbitSpeed;
    const alpha = Math.min(0.48, (0.24 - r * 0.024) * glow * ribbonIntensity);

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = u * width;
      const env = Math.sin(u * Math.PI);
      const y =
        baseY +
        Math.sin(u * Math.PI * freq + phase + r * 1.1) * amp * env +
        Math.cos(u * Math.PI * (freq * 0.6) - phase * 0.7) * (amp * 0.45);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const grad = ctx.createLinearGradient(0, baseY - amp, width, baseY + amp);
    grad.addColorStop(0, sampleSoulAuraRgba(souls, r / ribbonCount, 0));
    grad.addColorStop(0.28, sampleSoulAuraRgba(souls, r / ribbonCount + state.elapsed * 0.04, alpha));
    grad.addColorStop(0.72, sampleSoulAuraRgba(souls, r / ribbonCount + 0.5 + state.elapsed * 0.04, alpha * 1.05));
    grad.addColorStop(1, sampleSoulAuraRgba(souls, r / ribbonCount + 0.9, 0));

    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.0065 * (0.8 + ribbonIntensity * 0.3));
    ctx.stroke();
  }
  ctx.restore();
}

function drawSacredLattice(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseRadius: number,
  state: EnergyFieldState,
  souls: SoulNode[],
  energy: EnergyStatePreset,
  glow: number,
  ribbonIntensity: number
): void {
  const petals = 6;
  const rot = state.elapsed * 0.08 * energy.orbitSpeed;
  const alpha = Math.min(0.45, 0.2 * glow * Math.max(0.25, ribbonIntensity));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Outer flower-of-life interlocking circles
  const ringRad = baseRadius * 1.15;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * ringRad, Math.sin(a) * ringRad, ringRad * 0.92, 0, Math.PI * 2);
    ctx.strokeStyle = sampleSoulAuraRgba(souls, i / petals + state.elapsed * 0.03, alpha);
    ctx.lineWidth = 1.15;
    ctx.stroke();
  }

  // Counter-rotating sacred diamond lattice squares
  ctx.rotate(-rot * 2.1);
  for (let s = 0; s < 3; s++) {
    const side = baseRadius * (1.85 + s * 0.36);
    ctx.save();
    ctx.rotate((s * Math.PI) / 6);
    ctx.strokeStyle = sampleSoulAuraRgba(
      souls,
      s * 0.33 + 0.15 + state.elapsed * 0.04,
      alpha * (0.85 - s * 0.18)
    );
    ctx.lineWidth = 1.0;
    ctx.strokeRect(-side / 2, -side / 2, side, side);
    ctx.restore();
  }

  ctx.restore();
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const rad = Math.min(radius, w * 0.5, h * 0.5);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
}

function drawInterestGlyph(
  ctx: CanvasRenderingContext2D,
  id: InterestSymbolId,
  size: number
): void {
  const r = size * 0.5;
  ctx.beginPath();
  switch (id) {
    case 'music':
      // Crisp eighth note
      ctx.moveTo(-r * 0.2, r * 0.48);
      ctx.lineTo(-r * 0.2, -r * 0.55);
      ctx.lineTo(r * 0.48, -r * 0.35);
      ctx.lineTo(r * 0.48, r * 0.3);
      ctx.moveTo(-r * 0.2, r * 0.48);
      ctx.arc(-r * 0.38, r * 0.48, r * 0.2, 0, Math.PI * 2);
      ctx.moveTo(r * 0.48, r * 0.3);
      ctx.arc(r * 0.3, r * 0.3, r * 0.2, 0, Math.PI * 2);
      break;
    case 'travel':
      // Paper plane / compass dart
      ctx.moveTo(r * 0.72, -r * 0.6);
      ctx.lineTo(-r * 0.7, -r * 0.05);
      ctx.lineTo(-r * 0.05, r * 0.18);
      ctx.lineTo(r * 0.18, r * 0.72);
      ctx.closePath();
      ctx.moveTo(r * 0.72, -r * 0.6);
      ctx.lineTo(-r * 0.05, r * 0.18);
      break;
    case 'art':
      // Diamond prism brush mark
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(r * 0.62, 0);
      ctx.lineTo(0, r * 0.72);
      ctx.lineTo(-r * 0.62, 0);
      ctx.closePath();
      ctx.moveTo(0, -r * 0.32);
      ctx.lineTo(r * 0.28, 0);
      ctx.lineTo(0, r * 0.32);
      ctx.lineTo(-r * 0.28, 0);
      ctx.closePath();
      break;
    case 'nature':
      // Minimal leaf with vein
      ctx.moveTo(0, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.78, -r * 0.1, 0, r * 0.72);
      ctx.quadraticCurveTo(-r * 0.78, -r * 0.1, 0, -r * 0.72);
      ctx.moveTo(0, -r * 0.45);
      ctx.lineTo(0, r * 0.65);
      break;
    case 'books':
      // Open book pages
      ctx.moveTo(0, -r * 0.4);
      ctx.quadraticCurveTo(-r * 0.42, -r * 0.62, -r * 0.75, -r * 0.32);
      ctx.lineTo(-r * 0.75, r * 0.45);
      ctx.quadraticCurveTo(-r * 0.42, r * 0.2, 0, r * 0.45);
      ctx.quadraticCurveTo(r * 0.42, r * 0.2, r * 0.75, r * 0.45);
      ctx.lineTo(r * 0.75, -r * 0.32);
      ctx.quadraticCurveTo(r * 0.42, -r * 0.62, 0, -r * 0.4);
      ctx.lineTo(0, r * 0.45);
      break;
    case 'stars':
      // 4-point celestial star
      ctx.moveTo(0, -r * 0.8);
      ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r * 0.8, 0);
      ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r * 0.8);
      ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r * 0.8, 0);
      ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r * 0.8);
      ctx.closePath();
      break;
    case 'coffee':
      // Warm cup & rising curl
      ctx.moveTo(-r * 0.48, -r * 0.15);
      ctx.lineTo(-r * 0.38, r * 0.56);
      ctx.lineTo(r * 0.32, r * 0.56);
      ctx.lineTo(r * 0.42, -r * 0.15);
      ctx.closePath();
      ctx.moveTo(r * 0.4, 0);
      ctx.arc(r * 0.44, r * 0.18, r * 0.2, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.moveTo(-r * 0.12, -r * 0.35);
      ctx.lineTo(-r * 0.12, -r * 0.65);
      ctx.moveTo(r * 0.15, -r * 0.35);
      ctx.lineTo(r * 0.15, -r * 0.65);
      break;
    case 'camera':
      // Aperture circle & frame corners
      traceRoundedRect(ctx, -r * 0.68, -r * 0.48, r * 1.36, r * 0.96, r * 0.2);
      ctx.moveTo(r * 0.32, 0);
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      break;
    case 'fitness':
      // Steady pulse wave
      ctx.moveTo(-r * 0.78, 0);
      ctx.lineTo(-r * 0.34, 0);
      ctx.lineTo(-r * 0.14, -r * 0.62);
      ctx.lineTo(r * 0.14, r * 0.62);
      ctx.lineTo(r * 0.34, 0);
      ctx.lineTo(r * 0.78, 0);
      break;
    case 'gaming':
      // Minimal crystal controller diamond + plus
      traceRoundedRect(ctx, -r * 0.72, -r * 0.42, r * 1.44, r * 0.84, r * 0.38);
      ctx.moveTo(-r * 0.32, -r * 0.16);
      ctx.lineTo(-r * 0.32, r * 0.16);
      ctx.moveTo(-r * 0.48, 0);
      ctx.lineTo(-r * 0.16, 0);
      ctx.moveTo(r * 0.36, 0);
      ctx.arc(r * 0.3, 0, r * 0.08, 0, Math.PI * 2);
      break;
  }
  ctx.stroke();
}

function drawGeometryEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  souls: SoulNode[],
  elapsed: number,
  glow: number
): void {
  const petals = Math.max(6, souls.length * 4);
  ctx.save();
  ctx.translate(cx, cy);

  // Inner luminous orb
  const orb = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  orb.addColorStop(0, sampleSoulAuraRgba(souls, elapsed * 0.08, Math.min(0.9, 0.52 * glow)));
  orb.addColorStop(0.55, sampleSoulAuraRgba(souls, elapsed * 0.08 + 0.35, Math.min(0.5, 0.24 * glow)));
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating lotus petals
  ctx.rotate(elapsed * 0.12);
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.rotate((i / petals) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.18);
    ctx.quadraticCurveTo(radius * 0.28, -radius * 0.52, 0, -radius * 0.86);
    ctx.quadraticCurveTo(-radius * 0.28, -radius * 0.52, 0, -radius * 0.18);
    ctx.closePath();
    ctx.fillStyle = sampleSoulAuraRgba(souls, i / petals + elapsed * 0.05, Math.min(0.28, 0.14 * glow));
    ctx.fill();
    ctx.strokeStyle = sampleSoulAuraRgba(souls, i / petals + elapsed * 0.05, Math.min(0.88, 0.58 * glow));
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }

  // Counter-rotating inner star
  ctx.rotate(-elapsed * 0.28);
  const starPts = 8;
  ctx.beginPath();
  for (let i = 0; i < starPts * 2; i++) {
    const a = (i / (starPts * 2)) * Math.PI * 2;
    const rad = i % 2 === 0 ? radius * 0.5 : radius * 0.22;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Warm radiant heart point
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();

  ctx.restore();
}

export function renderEnergyFieldFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: EnergyFieldState,
  settings: WallpaperSettings,
  bond: BondProfile,
  mandalaImg: HTMLImageElement | null,
  emblemImg: HTMLImageElement | null,
  audioActive = false
): void {
  const safeBond = bond || DEFAULT_BOND_PROFILE;
  const souls =
    safeBond.souls.length > 0 ? safeBond.souls : DEFAULT_BOND_PROFILE.souls;
  const energy =
    ENERGY_STATE_MAP[settings.energyState] ??
    ENERGY_STATE_MAP[safeBond.energyState] ??
    ENERGY_STATE_MAP.harmony;
  const fieldMode = settings.fieldMode ?? safeBond.fieldMode ?? 'harmonic-rings';
  const glow = settings.glowIntensity * energy.glowMultiplier;

  const isLandscape = width > height;
  const cx = width * 0.5;
  const cy = isLandscape ? height * 0.44 : height * 0.42;
  const minDim = Math.min(width, height);
  const coreRadius =
    minDim * (isLandscape ? 0.16 : 0.2) *
    (1 + 0.018 * Math.sin(state.elapsed * 0.9 * energy.orbitSpeed));
  const driftX = Math.sin(state.driftPhase * 0.7) * (settings.mandalaDrift * minDim * 0.018);
  const driftY = Math.cos(state.driftPhase * 0.55) * (settings.mandalaDrift * minDim * 0.015);
  const coreX = cx + driftX;
  const coreY = cy + driftY;

  // 1. Cached deep obsidian gradient + aura haze + vignette
  const bg = ensureBackgroundCache(
    state,
    width,
    height,
    energy,
    souls,
    settings.horizonHaze,
    settings.vignetteDepth
  );
  if (bg) {
    ctx.drawImage(bg, 0, 0);
  } else {
    ctx.fillStyle = energy.skyTop;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Ambient luminous starfield / floating dust
  const activeParticles = Math.max(
    24,
    Math.min(MAX_PARTICLES, Math.round(MAX_PARTICLES * settings.particleDensity * 0.65))
  );
  ctx.save();
  for (let i = 0; i < activeParticles; i++) {
    const p = state.particles[i];
    const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * 1.9 + p.twinklePhase);
    const alpha = Math.min(0.9, p.alpha * twinkle * (0.65 + glow * 0.25));
    const color =
      i % 3 === 0
        ? `rgba(235,244,255,${alpha.toFixed(3)})`
        : sampleSoulAuraRgba(souls, p.huePos + state.elapsed * 0.02, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, p.radius * (minDim / 520), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Primary abstract glowing energy field geometry
  switch (fieldMode) {
    case 'prism-constellation':
      drawPrismConstellation(
        ctx,
        coreX,
        coreY,
        coreRadius,
        state,
        souls,
        energy,
        glow,
        settings.ribbonIntensity
      );
      break;
    case 'silk-wavefield':
      drawSilkWavefield(
        ctx,
        width,
        height,
        coreY,
        state,
        souls,
        energy,
        glow,
        settings.ribbonIntensity
      );
      break;
    case 'sacred-lattice':
      drawSacredLattice(
        ctx,
        coreX,
        coreY,
        coreRadius,
        state,
        souls,
        energy,
        glow,
        settings.ribbonIntensity
      );
      break;
    case 'harmonic-rings':
    default:
      drawHarmonicRings(
        ctx,
        coreX,
        coreY,
        coreRadius,
        state,
        souls,
        energy,
        glow,
        settings.ribbonIntensity
      );
      break;
  }

  // 4. Orbiting soul aura nodes + ripple proximity flare calculation
  const orbitRx = isLandscape ? width * 0.24 : width * 0.34;
  const orbitRy = isLandscape ? height * 0.25 : height * 0.19;
  const soulPositions = computeSoulNodePositions(
    souls.length,
    coreX,
    coreY,
    orbitRx,
    orbitRy,
    state.elapsed,
    energy
  );

  const soulFlare = new Float32Array(soulPositions.length);
  for (let rIdx = 0; rIdx < state.ripples.length; rIdx++) {
    const rip = state.ripples[rIdx];
    if (!rip.active) continue;
    const progress = rip.age / rip.maxAge;
    const rx = rip.x * width;
    const ry = rip.y * height;
    const curRadius = progress * rip.maxRadiusFactor * Math.max(width, height);
    const band = Math.max(24, minDim * 0.08);
    for (let sIdx = 0; sIdx < soulPositions.length; sIdx++) {
      const dist = Math.hypot(soulPositions[sIdx].x - rx, soulPositions[sIdx].y - ry);
      const diff = Math.abs(dist - curRadius);
      if (diff < band) {
        const boost = (1 - diff / band) * (1 - progress * 0.7) * rip.strength;
        if (boost > soulFlare[sIdx]) soulFlare[sIdx] = boost;
      }
    }
  }

  // 5. Connecting energy filaments between soul pairs & central core
  ctx.save();
  for (let i = 0; i < soulPositions.length; i++) {
    const pA = soulPositions[i];
    const colA = souls[i]?.color ?? '#00f5ff';
    const flareA = soulFlare[i];

    // Filament to core
    const coreGrad = ctx.createLinearGradient(pA.x, pA.y, coreX, coreY);
    coreGrad.addColorStop(
      0,
      `rgba(${hexToRgbString(colA)},${Math.min(0.85, (0.28 + flareA * 0.45) * glow).toFixed(3)})`
    );
    coreGrad.addColorStop(
      1,
      `rgba(${hexToRgbString(colA)},${Math.min(0.45, (0.08 + flareA * 0.25) * glow).toFixed(3)})`
    );
    ctx.beginPath();
    const ctrlX = (pA.x + coreX) * 0.5 + Math.sin(state.elapsed * 0.8 + i) * 26;
    const ctrlY = (pA.y + coreY) * 0.5 + Math.cos(state.elapsed * 0.7 + i) * 20;
    ctx.moveTo(pA.x, pA.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, coreX, coreY);
    ctx.strokeStyle = coreGrad;
    ctx.lineWidth = 1.2 + flareA * 2.0;
    ctx.stroke();

    // Pairwise soul bond filaments
    for (let j = i + 1; j < soulPositions.length; j++) {
      const pB = soulPositions[j];
      const colB = souls[j]?.color ?? '#ff23c3';
      const pairFlare = Math.max(flareA, soulFlare[j]);
      const pairGrad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
      pairGrad.addColorStop(
        0,
        `rgba(${hexToRgbString(colA)},${Math.min(0.92, (0.24 + pairFlare * 0.52) * glow).toFixed(3)})`
      );
      pairGrad.addColorStop(
        1,
        `rgba(${hexToRgbString(colB)},${Math.min(0.92, (0.24 + pairFlare * 0.52) * glow).toFixed(3)})`
      );
      const midX = (pA.x + pB.x) * 0.5 + (coreX - (pA.x + pB.x) * 0.5) * 0.25;
      const midY = (pA.y + pB.y) * 0.5 + (coreY - (pA.y + pB.y) * 0.5) * 0.25;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.quadraticCurveTo(midX, midY, pB.x, pB.y);
      ctx.strokeStyle = pairGrad;
      ctx.lineWidth = 1.15 + pairFlare * 2.2;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 6. Drifting Interest Symbol Glyphs
  const interests = safeBond.interests;
  if (interests.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const glyphBaseSize = Math.max(15, Math.min(28, minDim * 0.044));
    for (let i = 0; i < interests.length; i++) {
      const seed = state.glyphSeeds[i % state.glyphSeeds.length];
      const angle =
        seed.phaseOffset +
        (i / interests.length) * Math.PI * 2 +
        state.elapsed * 0.1 * seed.speedMul * energy.orbitSpeed;
      const rx = coreRadius * seed.radiusMul * (isLandscape ? 1.55 : 1.38);
      const ry = coreRadius * seed.radiusMul * (isLandscape ? 1.2 : 1.15);
      const gx = coreX + Math.cos(angle) * rx;
      const gy =
        coreY +
        Math.sin(angle) * ry +
        Math.sin(state.elapsed * 1.1 + i) * height * seed.bobAmp;
      const alpha = Math.min(0.68, (0.32 + 0.12 * Math.sin(state.elapsed * 1.3 + i)) * glow);

      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(Math.sin(state.elapsed * 0.5 + i) * 0.14);
      ctx.strokeStyle = sampleSoulAuraRgba(souls, i / interests.length + state.elapsed * 0.03, alpha);
      ctx.lineWidth = Math.max(1.2, glyphBaseSize * 0.075);
      drawInterestGlyph(ctx, interests[i], glyphBaseSize * seed.sizeMul);
      ctx.restore();
    }
    ctx.restore();
  }

  // 7. Central Emblem Core + Radial Aura Spectrum Rings
  if (settings.showMandala) {
    // Broad soft backlight behind core
    const backGlow = ctx.createRadialGradient(
      coreX,
      coreY,
      coreRadius * 0.4,
      coreX,
      coreY,
      coreRadius * 1.95
    );
    backGlow.addColorStop(
      0,
      sampleSoulAuraRgba(souls, state.elapsed * 0.05, Math.min(0.42, 0.24 * glow))
    );
    backGlow.addColorStop(
      0.55,
      sampleSoulAuraRgba(souls, state.elapsed * 0.05 + 0.45, Math.min(0.22, 0.11 * glow))
    );
    backGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = backGlow;
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreRadius * 1.95, 0, Math.PI * 2);
    ctx.fill();

    // Radial spectrum bars orbiting core edge
    if (settings.showSpectrum) {
      ctx.save();
      ctx.translate(coreX, coreY);
      const baseInner = coreRadius * 1.07;
      for (let i = 0; i < SPECTRUM_BARS; i++) {
        const a = (i / SPECTRUM_BARS) * Math.PI * 2 + state.elapsed * 0.09;
        const val = state.spectrum[i] * (audioActive ? 1.25 : 0.85);
        const len = Math.max(4, coreRadius * (0.06 + val * 0.24));
        const x1 = Math.cos(a) * baseInner;
        const y1 = Math.sin(a) * baseInner;
        const x2 = Math.cos(a) * (baseInner + len);
        const y2 = Math.sin(a) * (baseInner + len);
        ctx.strokeStyle = sampleSoulAuraRgba(
          souls,
          i / SPECTRUM_BARS + state.elapsed * 0.04,
          Math.min(0.88, (0.34 + val * 0.42) * glow)
        );
        ctx.lineWidth = Math.max(1.4, (coreRadius / 72) * 1.9);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Core inner content: Photo | Mandala | Bespoke Light Geometry
    const mode = safeBond.emblemMode;
    if (mode === 'photo' && emblemImg && emblemImg.complete && emblemImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(coreX, coreY, coreRadius * 0.96, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        emblemImg,
        coreX - coreRadius * 0.96,
        coreY - coreRadius * 0.96,
        coreRadius * 1.92,
        coreRadius * 1.92
      );
      ctx.restore();
    } else if (
      mode === 'mandala' &&
      mandalaImg &&
      mandalaImg.complete &&
      mandalaImg.naturalWidth > 0
    ) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(coreX, coreY, coreRadius * 0.96, 0, Math.PI * 2);
      ctx.clip();
      ctx.translate(coreX, coreY);
      ctx.rotate(state.elapsed * 0.045 * Math.max(0.2, settings.mandalaDrift));
      ctx.drawImage(
        mandalaImg,
        -coreRadius * 0.98,
        -coreRadius * 0.98,
        coreRadius * 1.96,
        coreRadius * 1.96
      );
      ctx.restore();
    } else {
      drawGeometryEmblem(ctx, coreX, coreY, coreRadius * 0.96, souls, state.elapsed, glow);
    }

    // Crisp luminous outer halo rim
    ctx.save();
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreRadius * 0.98, 0, Math.PI * 2);
    const rimGrad = ctx.createLinearGradient(
      coreX - coreRadius,
      coreY - coreRadius,
      coreX + coreRadius,
      coreY + coreRadius
    );
    const c0 = blendAuraRgb(souls, state.elapsed * 0.05);
    const c1 = blendAuraRgb(souls, state.elapsed * 0.05 + 0.5);
    rimGrad.addColorStop(0, `rgba(${c0.r},${c0.g},${c0.b},0.88)`);
    rimGrad.addColorStop(1, `rgba(${c1.r},${c1.g},${c1.b},0.88)`);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = Math.max(1.5, coreRadius * 0.025);
    ctx.stroke();
    ctx.restore();
  }

  // 8. Draw Soul Aura Nodes (on top of filaments for crisp jewel depth)
  ctx.save();
  for (let i = 0; i < soulPositions.length; i++) {
    const pos = soulPositions[i];
    const soul = souls[i];
    const rgbStr = hexToRgbString(soul?.color ?? '#00f5ff');
    const flare = soulFlare[i];
    const haloRadius = (minDim * 0.058 + flare * minDim * 0.045) * Math.min(1.4, Math.max(0.7, glow));

    const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, haloRadius);
    halo.addColorStop(0, `rgba(${rgbStr},${Math.min(0.95, (0.58 + flare * 0.35) * glow).toFixed(3)})`);
    halo.addColorStop(0.45, `rgba(${rgbStr},${Math.min(0.45, (0.2 + flare * 0.22) * glow).toFixed(3)})`);
    halo.addColorStop(1, `rgba(${rgbStr},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    // Jewel core dot
    const dotRad = Math.max(4, minDim * 0.0115) + flare * 2.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, dotRad, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.fill();

    // Subtle soul label below node when screen has room
    if (soul?.label && minDim >= 260) {
      ctx.font = `500 ${Math.max(10, Math.round(minDim * 0.022))}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(241,245,249,${(0.72 + flare * 0.25).toFixed(2)})`;
      ctx.fillText(soul.label, pos.x, pos.y + dotRad + Math.max(13, minDim * 0.029));
    }
  }
  ctx.restore();

  // 9. Interactive Touch Ripples (concentric luminous wave rings)
  ctx.save();
  for (let i = 0; i < state.ripples.length; i++) {
    const rip = state.ripples[i];
    if (!rip.active) continue;
    const progress = rip.age / rip.maxAge;
    const fade = Math.pow(1 - progress, 1.5);
    const rx = rip.x * width;
    const ry = rip.y * height;
    const mainR = progress * rip.maxRadiusFactor * Math.max(width, height);

    ctx.beginPath();
    ctx.arc(rx, ry, Math.max(1, mainR), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${rip.colorRgb},${Math.min(0.9, fade * 0.72 * rip.strength).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.2, (1 - progress) * 3.8);
    ctx.stroke();

    if (progress > 0.14) {
      const innerR = (progress - 0.14) * rip.maxRadiusFactor * Math.max(width, height) * 0.92;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(1, innerR), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.65, fade * 0.4).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, (1 - progress) * 1.8);
      ctx.stroke();
    }
  }
  ctx.restore();
}
