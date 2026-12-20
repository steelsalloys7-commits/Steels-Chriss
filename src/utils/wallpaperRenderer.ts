import type {MoodPreset, WallpaperSettings} from '../types/wallpaper';
import {
  applyAutoRgb,
  computeMandalaLayout,
  computeSoulOffsets,
  sampleMoodColor,
} from './wallpaperMath';
import {MOOD_PRESETS} from './wallpaperPresets';

export interface ParticleItem {
  x: number;
  y: number;
  ph: number;
  spd: number;
  sizeJitter: number;
}

export interface ParticleLayer {
  count: number;
  speed: number;
  drift: number;
  radius: number;
  alpha: number;
  items: ParticleItem[];
}

export interface StarItem {
  x: number;
  y: number;
  r: number;
  ph: number;
  twinkleSpd: number;
}

export interface LanternItem {
  x: number;
  y: number;
  ph: number;
  spd: number;
  scale: number;
}

export interface SceneState {
  particles: ParticleLayer[];
  stars: StarItem[];
  lanterns: LanternItem[];
  smoothAudio: Float32Array;
  elapsed: number;
  bgCacheKey?: string;
  bgCache?: HTMLCanvasElement | null;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createSceneState(seed = 2026): SceneState {
  const rand = seededRandom(seed);

  const layersConfig = [
    {count: 72, speed: 0.055, drift: 0.018, radius: 1.25, alpha: 0.36},
    {count: 58, speed: 0.115, drift: 0.032, radius: 1.9, alpha: 0.62},
    {count: 40, speed: 0.195, drift: 0.052, radius: 2.75, alpha: 0.88},
  ];

  const particles: ParticleLayer[] = layersConfig.map((cfg) => ({
    ...cfg,
    items: Array.from({length: cfg.count}, () => ({
      x: rand(),
      y: rand(),
      ph: rand() * Math.PI * 2,
      spd: 0.72 + rand() * 0.56,
      sizeJitter: 0.75 + rand() * 0.5,
    })),
  }));

  const stars: StarItem[] = Array.from({length: 72}, () => ({
    x: rand(),
    y: rand() * 0.66,
    r: 0.6 + rand() * 1.35,
    ph: rand() * Math.PI * 2,
    twinkleSpd: 0.6 + rand() * 1.8,
  }));

  const lanterns: LanternItem[] = Array.from({length: 12}, () => ({
    x: 0.08 + rand() * 0.84,
    y: 0.12 + rand() * 0.55,
    ph: rand() * Math.PI * 2,
    spd: 0.016 + rand() * 0.022,
    scale: 0.65 + rand() * 0.7,
  }));

  return {
    particles,
    stars,
    lanterns,
    smoothAudio: new Float32Array(64),
    elapsed: 0,
    bgCacheKey: '',
    bgCache: null,
  };
}

export function stepSceneState(
  state: SceneState,
  dt: number,
  settings: WallpaperSettings,
  mood: MoodPreset,
  audioBins?: Float32Array | null,
  hasAudio?: boolean
): void {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  state.elapsed += safeDt * settings.animationSpeed;

  const isRising = mood.particleStyle === 'ember';
  const speedMul = settings.snowSpeed * (0.45 + settings.animationSpeed * 0.55);

  for (const layer of state.particles) {
    for (const p of layer.items) {
      const dy = layer.speed * p.spd * speedMul * safeDt * (isRising ? -0.65 : 1);
      p.y = (((p.y + dy) % 1) + 1) % 1;
      const dx =
        layer.drift * p.spd * speedMul * safeDt +
        0.0022 * Math.sin(state.elapsed * 1.6 + p.ph);
      p.x = (((p.x + dx) % 1) + 1) % 1;
    }
  }

  for (const l of state.lanterns) {
    l.y -= l.spd * settings.animationSpeed * safeDt;
    if (l.y < -0.06) {
      l.y = 0.74;
    }
  }

  const audioLerp = Math.min(1, safeDt * 12);
  for (let i = 0; i < 64; i++) {
    const target =
      settings.audioReactive && hasAudio && audioBins ? audioBins[i] : 0;
    state.smoothAudio[i] += (target - state.smoothAudio[i]) * audioLerp;
  }
}

function getOrBuildBackground(
  state: SceneState,
  width: number,
  height: number,
  cx: number,
  cy: number,
  horizonY: number,
  mandalaRadius: number,
  mood: MoodPreset,
  glow: number,
  horizonHaze: number,
  vignetteDepth: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${width}x${height}:${mood.id}:${glow.toFixed(1)}:${horizonHaze.toFixed(2)}:${vignetteDepth.toFixed(2)}`;
  if (state.bgCache && state.bgCacheKey === key) {
    return state.bgCache;
  }

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const skyGrad = octx.createLinearGradient(0, 0, 0, height);
  const horizonStop = horizonY / height;
  skyGrad.addColorStop(0, mood.skyTop);
  skyGrad.addColorStop(Math.max(0.1, horizonStop - 0.005), mood.skyHorizon);
  skyGrad.addColorStop(Math.min(0.99, horizonStop + 0.005), mood.groundTop);
  skyGrad.addColorStop(1, mood.groundBottom);
  octx.fillStyle = skyGrad;
  octx.fillRect(0, 0, width, height);

  const atmo = octx.createRadialGradient(
    cx,
    cy,
    mandalaRadius * 0.2,
    cx,
    cy,
    Math.max(width, height) * 0.52
  );
  atmo.addColorStop(0, sampleMoodColor(mood, 0, 0.16 * glow));
  atmo.addColorStop(0.5, sampleMoodColor(mood, 0.35, 0.08 * glow));
  atmo.addColorStop(1, 'rgba(0,0,0,0)');
  octx.fillStyle = atmo;
  octx.fillRect(0, 0, width, height);

  if (horizonHaze > 0.01) {
    const bandHalf = Math.max(60, height * 0.18);
    const haze = octx.createLinearGradient(
      0,
      horizonY - bandHalf,
      0,
      horizonY + bandHalf * 0.75
    );
    haze.addColorStop(0, 'rgba(0,0,0,0)');
    haze.addColorStop(
      0.56,
      sampleMoodColor(mood, 0.18, Math.min(0.45, 0.34 * horizonHaze))
    );
    haze.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = haze;
    octx.fillRect(0, horizonY - bandHalf, width, bandHalf * 1.75);
  }

  if (vignetteDepth > 0.01) {
    const vig = octx.createRadialGradient(
      cx,
      height * 0.48,
      Math.min(width, height) * 0.26,
      cx,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    vig.addColorStop(0, 'rgba(2,3,10,0)');
    vig.addColorStop(1, `rgba(2,3,10,${Math.min(0.92, vignetteDepth * 0.92).toFixed(3)})`);
    octx.fillStyle = vig;
    octx.fillRect(0, 0, width, height);
  }

  state.bgCache = off;
  state.bgCacheKey = key;
  return off;
}

export function renderWallpaperFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SceneState,
  settings: WallpaperSettings,
  mandalaImg: HTMLImageElement | null,
  hasAudio = false
): void {
  const baseMood = MOOD_PRESETS[settings.moodId];
  const mood =
    settings.audioReactive && hasAudio
      ? applyAutoRgb(baseMood, state.smoothAudio)
      : baseMood;
  const {cx, cy, scale, horizonY, mandalaRadius} = computeMandalaLayout(
    width,
    height
  );

  const elapsed = state.elapsed;
  const t = (elapsed * 0.09) % 1;
  const phase = elapsed * 1.15;
  const glow = settings.glowIntensity;
  const isLandscape = width > height;

  // 1. Blit cached sky & ground base gradient
  const cachedBg = getOrBuildBackground(
    state,
    width,
    height,
    cx,
    cy,
    horizonY,
    mandalaRadius,
    mood,
    glow,
    settings.horizonHaze,
    settings.vignetteDepth
  );
  if (cachedBg) {
    ctx.drawImage(cachedBg, 0, 0);
  } else {
    ctx.fillStyle = mood.skyTop;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Crisp twinkling starfield
  for (const s of state.stars) {
    const twinkle =
      0.34 + 0.66 * (0.5 + 0.5 * Math.sin(elapsed * s.twinkleSpd + s.ph));
    ctx.fillStyle = `rgba(${mood.particleColor}, ${(twinkle * 0.7).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.r * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Far scape silhouette layer
  if (settings.scapeId === 'midnight-london') {
    drawFarLondonSkyline(ctx, width, horizonY, scale, mood);
  } else if (settings.scapeId === 'alpine-pass') {
    drawFarAlpinePeaks(ctx, width, horizonY, scale, mood, phase, glow, t);
  } else if (settings.scapeId === 'kyoto-bridge') {
    drawFarKyotoHills(ctx, width, horizonY, scale, mood, state, elapsed, glow);
  } else if (settings.scapeId === 'coastal-lighthouse') {
    drawFarCoastalHorizon(ctx, width, horizonY, scale, mood, phase, glow, t);
  }

  // 4. Far particle layer
  drawParticleLayer(
    ctx,
    state.particles[0],
    width,
    height,
    scale,
    mood,
    elapsed,
    settings.particleDensity
  );

  // 5. Flowing sky energy ribbons
  drawSkyRibbons(
    ctx,
    width,
    horizonY,
    scale,
    mood,
    phase,
    t,
    glow,
    settings.ribbonIntensity
  );

  // 6. Central aura rings, radial spectrum, and two-bird mandala
  drawAuraAndMandala(
    ctx,
    cx,
    cy,
    mandalaRadius,
    scale,
    mood,
    settings,
    state,
    mandalaImg,
    phase,
    t,
    glow,
    hasAudio
  );

  // 7. Midground landmarks per travel scape
  if (settings.scapeId === 'midnight-london') {
    drawLondonMidground(ctx, cx, width, height, horizonY, scale, mood, isLandscape);
  } else if (settings.scapeId === 'kyoto-bridge') {
    drawKyotoMidground(ctx, cx, width, height, horizonY, scale, mood, glow, t);
  } else if (settings.scapeId === 'alpine-pass') {
    drawAlpineMidground(ctx, cx, width, height, horizonY, scale, mood);
  } else if (settings.scapeId === 'coastal-lighthouse') {
    drawCoastalMidground(ctx, cx, width, height, horizonY, scale, mood, phase, glow, t);
  }

  // 8. Horizon mirrored spectrum visualiser
  if (settings.showSpectrum) {
    drawHorizonSpectrum(
      ctx,
      width,
      horizonY,
      scale,
      mood,
      settings,
      state,
      phase,
      t,
      glow,
      hasAudio
    );
  }

  // 9. Wet pavement / water reflections
  drawForegroundReflections(
    ctx,
    cx,
    width,
    height,
    horizonY,
    scale,
    mood,
    phase,
    t,
    glow
  );

  // 10. Mid particle layer
  drawParticleLayer(
    ctx,
    state.particles[1],
    width,
    height,
    scale,
    mood,
    elapsed,
    settings.particleDensity
  );

  // 11. Streetlamps / lanterns and blending soul silhouettes
  drawForegroundElements(
    ctx,
    cx,
    horizonY,
    scale,
    mood,
    settings,
    phase,
    t,
    glow
  );

  // 12. Near particle layer
  drawParticleLayer(
    ctx,
    state.particles[2],
    width,
    height,
    scale,
    mood,
    elapsed,
    settings.particleDensity
  );
}

function drawSkyRibbons(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  phase: number,
  t: number,
  glow: number,
  ribbonIntensity: number
): void {
  if (ribbonIntensity <= 0.01) return;
  const ribbonBaseY = horizonY * 0.79;
  const step = Math.max(24, Math.round(width / 32));
  const strength = Math.min(1.5, ribbonIntensity);

  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = sampleMoodColor(
      mood,
      t + k / 3,
      Math.min(0.75, 0.22 * glow * strength)
    );
    ctx.lineWidth = (5.2 + 2.4 * strength) * scale;
    ctx.beginPath();
    for (let x = 0; x <= width + step; x += step) {
      const y =
        ribbonBaseY +
        (24 * Math.sin(x * (0.015 / scale) + phase * 0.85 + k * 1.9) +
          11 * Math.cos(x * (0.026 / scale) - phase * 0.65)) *
          scale;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawAuraAndMandala(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  mandalaRadius: number,
  scale: number,
  mood: MoodPreset,
  settings: WallpaperSettings,
  state: SceneState,
  mandalaImg: HTMLImageElement | null,
  phase: number,
  t: number,
  glow: number,
  hasAudio: boolean
): void {
  const breathe = 1 + 0.016 * Math.sin(phase * 0.9);
  const ringR = mandalaRadius * 1.06 * breathe;

  // Single soft radial aura halo behind mandala
  const halo = ctx.createRadialGradient(
    cx,
    cy,
    mandalaRadius * 0.9,
    cx,
    cy,
    mandalaRadius * 1.48
  );
  halo.addColorStop(0, sampleMoodColor(mood, t, 0.34 * glow));
  halo.addColorStop(0.5, sampleMoodColor(mood, t + 0.35, 0.14 * glow));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, mandalaRadius * 1.48, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting luminous thin rings
  for (let k = 0; k < 3; k++) {
    const ang = phase * 0.65 + k * ((Math.PI * 2) / 3);
    const ox = Math.cos(ang) * 6 * scale;
    const oy = Math.sin(ang) * 6 * scale;
    const r = ringR + 4 * scale * Math.sin(phase + k);

    ctx.strokeStyle = `rgba(${mood.ringColors[k]}, ${(0.52 * glow).toFixed(3)})`;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Radial spectrum bars orbiting the mandala
  if (settings.showSpectrum) {
    const nBars = 48;
    const baseR = mandalaRadius * 1.09;
    for (let b = 0; b < nBars; b++) {
      const ang = (b / nBars) * Math.PI * 2;
      const wave =
        0.4 +
        0.6 *
          Math.abs(
            Math.sin(ang * 3 + phase * 1.6) * Math.cos(ang * 2 - phase * 0.9)
          );
      const aud = state.smoothAudio[b % 64];
      const amp = settings.audioReactive && hasAudio ? 0.25 + aud * 1.15 : wave;
      const barLen = (8 + 36 * amp) * scale;

      ctx.strokeStyle = sampleMoodColor(mood, t + b / nBars, 0.85 * glow);
      ctx.lineWidth = 2.4 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + baseR * Math.cos(ang), cy + baseR * Math.sin(ang));
      ctx.lineTo(
        cx + (baseR + barLen) * Math.cos(ang),
        cy + (baseR + barLen) * Math.sin(ang)
      );
      ctx.stroke();
    }
  }

  if (!settings.showMandala) return;

  // Soft dark backdrop cushion behind mandala
  const shadowGrad = ctx.createRadialGradient(
    cx,
    cy + 4 * scale,
    mandalaRadius * 0.8,
    cx,
    cy + 4 * scale,
    mandalaRadius * 1.18
  );
  shadowGrad.addColorStop(0, 'rgba(2, 4, 12, 0.82)');
  shadowGrad.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(cx, cy + 4 * scale, mandalaRadius * 1.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  const rotation =
    settings.mandalaDrift > 0
      ? Math.sin(state.elapsed * 0.28) * 0.08 * settings.mandalaDrift
      : 0;
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.arc(0, 0, mandalaRadius * breathe, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (mandalaImg && mandalaImg.complete && mandalaImg.naturalWidth > 0) {
    const drawR = mandalaRadius * breathe * 1.03;
    ctx.drawImage(mandalaImg, -drawR, -drawR, drawR * 2, drawR * 2);
  } else {
    // Clean geometric fallback emblem while image loads
    const innerG = ctx.createRadialGradient(0, 0, 0, 0, 0, mandalaRadius);
    innerG.addColorStop(0, sampleMoodColor(mood, t, 0.65));
    innerG.addColorStop(0.6, sampleMoodColor(mood, t + 0.35, 0.4));
    innerG.addColorStop(1, mood.skyTop);
    ctx.fillStyle = innerG;
    ctx.fillRect(-mandalaRadius, -mandalaRadius, mandalaRadius * 2, mandalaRadius * 2);
  }
  ctx.restore();

  // Delicate inner rim light unifying mandala with current mood lighting
  ctx.save();
  ctx.strokeStyle = sampleMoodColor(mood, t + 0.15, 0.42 * glow);
  ctx.lineWidth = 1.6 * scale;
  ctx.beginPath();
  ctx.arc(cx, cy, mandalaRadius * breathe, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawFarLondonSkyline(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset
): void {
  ctx.save();
  ctx.fillStyle = mood.farSilhouette;
  const count = Math.ceil(width / (46 * scale)) + 2;
  for (let i = 0; i < count; i++) {
    const bx = i * 44 * scale - 10 * scale;
    const bw = (32 + ((i * 19) % 24)) * scale;
    const bh = (38 + ((i * 37) % 52)) * scale;
    ctx.fillRect(bx, horizonY - bh, bw, bh);
  }
  ctx.restore();
}

function drawLondonMidground(
  ctx: CanvasRenderingContext2D,
  cx: number,
  width: number,
  height: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  isLandscape: boolean
): void {
  // Subtle perspective walkway stones
  ctx.save();
  ctx.strokeStyle = 'rgba(200, 220, 255, 0.08)';
  ctx.lineWidth = Math.max(1, scale * 0.9);
  const spread = isLandscape ? width * 0.72 : width * 0.95;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 8 * scale, horizonY);
    ctx.lineTo(cx + (i / 4) * spread, height);
    ctx.stroke();
  }
  ctx.restore();

  const landmarkOffset = isLandscape ? 235 * scale : 152 * scale;

  // Big Ben (left landmark)
  const bbX = Math.max(42 * scale, cx - landmarkOffset);
  ctx.fillStyle = mood.silhouette;
  ctx.fillRect(bbX - 18 * scale, horizonY - 165 * scale, 36 * scale, 165 * scale);
  ctx.beginPath();
  ctx.moveTo(bbX - 20 * scale, horizonY - 165 * scale);
  ctx.lineTo(bbX, horizonY - 220 * scale);
  ctx.lineTo(bbX + 20 * scale, horizonY - 165 * scale);
  ctx.closePath();
  ctx.fill();

  // Warm clockface showing live local time hands
  const clockY = horizonY - 144 * scale;
  const clockR = 10.5 * scale;
  const clockGlow = ctx.createRadialGradient(bbX, clockY, clockR * 0.5, bbX, clockY, clockR * 2.4);
  clockGlow.addColorStop(0, 'rgba(255, 224, 148, 0.45)');
  clockGlow.addColorStop(1, 'rgba(255, 224, 148, 0)');
  ctx.fillStyle = clockGlow;
  ctx.beginPath();
  ctx.arc(bbX, clockY, clockR * 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 228, 160, 0.94)';
  ctx.beginPath();
  ctx.arc(bbX, clockY, clockR, 0, Math.PI * 2);
  ctx.fill();

  const now = new Date();
  const minAng = ((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2 - Math.PI / 2;
  const hrAng = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#181410';
  ctx.lineWidth = Math.max(1.2, 1.4 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bbX, clockY);
  ctx.lineTo(bbX + Math.cos(hrAng) * clockR * 0.52, clockY + Math.sin(hrAng) * clockR * 0.52);
  ctx.moveTo(bbX, clockY);
  ctx.lineTo(bbX + Math.cos(minAng) * clockR * 0.78, clockY + Math.sin(minAng) * clockR * 0.78);
  ctx.stroke();

  // Tower Bridge (right landmark)
  const tbX = Math.min(width - 96 * scale, cx + landmarkOffset - 30 * scale);
  ctx.fillStyle = mood.silhouette;
  [0, 62 * scale].forEach((dx) => {
    ctx.fillRect(tbX + dx - 10 * scale, horizonY - 122 * scale, 20 * scale, 122 * scale);
    ctx.beginPath();
    ctx.moveTo(tbX + dx - 11 * scale, horizonY - 122 * scale);
    ctx.lineTo(tbX + dx, horizonY - 150 * scale);
    ctx.lineTo(tbX + dx + 11 * scale, horizonY - 122 * scale);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillRect(tbX + 10 * scale, horizonY - 94 * scale, 42 * scale, 9 * scale);
  ctx.fillRect(tbX + 10 * scale, horizonY - 36 * scale, 42 * scale, 6 * scale);
  // Suspension cables
  ctx.strokeStyle = mood.silhouette;
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.moveTo(tbX - 42 * scale, horizonY - 34 * scale);
  ctx.quadraticCurveTo(tbX - 18 * scale, horizonY - 56 * scale, tbX - 8 * scale, horizonY - 92 * scale);
  ctx.moveTo(tbX + 70 * scale, horizonY - 92 * scale);
  ctx.quadraticCurveTo(tbX + 82 * scale, horizonY - 56 * scale, tbX + 108 * scale, horizonY - 34 * scale);
  ctx.stroke();
}

function drawFarKyotoHills(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  state: SceneState,
  elapsed: number,
  glow: number
): void {
  ctx.fillStyle = mood.farSilhouette;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.quadraticCurveTo(width * 0.22, horizonY - 105 * scale, width * 0.45, horizonY - 40 * scale);
  ctx.quadraticCurveTo(width * 0.72, horizonY - 125 * scale, width, horizonY - 50 * scale);
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();

  // Floating sky lanterns
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of state.lanterns) {
    const lx = l.x * width + Math.sin(elapsed * 0.9 + l.ph) * 14 * scale;
    const ly = l.y * horizonY;
    const r = 6 * scale * l.scale;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 3.4);
    g.addColorStop(0, `rgba(255, 224, 150, ${(0.85 * glow).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(255, 148, 86, ${(0.35 * glow).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 120, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    // Rounded paper lantern body with soft tapered rim
    ctx.fillStyle = 'rgba(255, 240, 200, 0.96)';
    ctx.beginPath();
    ctx.ellipse(lx, ly, r * 0.62, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(195, 92, 48, 0.72)';
    ctx.fillRect(lx - r * 0.42, ly - r * 0.9, r * 0.84, r * 0.2);
    ctx.fillRect(lx - r * 0.36, ly + r * 0.72, r * 0.72, r * 0.18);
  }
  ctx.restore();
}

function drawKyotoMidground(
  ctx: CanvasRenderingContext2D,
  cx: number,
  width: number,
  _height: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  glow: number,
  t: number
): void {
  // Multi-tier pagoda on the left bank
  const px = Math.max(58 * scale, cx - 155 * scale);
  ctx.fillStyle = mood.silhouette;
  for (let tier = 0; tier < 4; tier++) {
    const y = horizonY - tier * 34 * scale - 22 * scale;
    const tw = (48 - tier * 7) * scale;
    ctx.fillRect(px - tw * 0.35, y, tw * 0.7, 26 * scale);
    ctx.beginPath();
    ctx.moveTo(px - tw * 0.72, y + 6 * scale);
    ctx.lineTo(px, y - 10 * scale);
    ctx.lineTo(px + tw * 0.72, y + 6 * scale);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(px - 2 * scale, horizonY - 175 * scale, 4 * scale, 40 * scale);

  // Arched wooden bridge across the river
  ctx.strokeStyle = mood.silhouette;
  ctx.lineWidth = 10 * scale;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 8 * scale);
  ctx.quadraticCurveTo(cx, horizonY - 38 * scale, width, horizonY + 8 * scale);
  ctx.stroke();

  // Warm railing rim glow
  ctx.strokeStyle = sampleMoodColor(mood, t, 0.48 * glow);
  ctx.lineWidth = 2.2 * scale;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 2 * scale);
  ctx.quadraticCurveTo(cx, horizonY - 44 * scale, width, horizonY + 2 * scale);
  ctx.stroke();

  // Water shimmer lines
  ctx.fillStyle = 'rgba(255, 210, 150, 0.14)';
  for (let i = 0; i < 6; i++) {
    const wy = horizonY + (16 + i * 22) * scale;
    ctx.fillRect(cx - (110 - i * 12) * scale, wy, (220 - i * 24) * scale, 1.8 * scale);
  }
}

function drawFarAlpinePeaks(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  phase: number,
  glow: number,
  t: number
): void {
  // Subtle northern aurora veil sweeping above the ridges
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ag = ctx.createLinearGradient(0, horizonY - 210 * scale, 0, horizonY);
  ag.addColorStop(0, 'rgba(0,0,0,0)');
  ag.addColorStop(0.45, sampleMoodColor(mood, t + 0.1, 0.18 * glow));
  ag.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let x = 0; x <= width; x += Math.max(16, width / 30)) {
    const wave =
      140 * scale +
      28 * scale * Math.sin(x * (0.008 / scale) + phase * 0.4) +
      16 * scale * Math.cos(x * (0.015 / scale) - phase * 0.3);
    ctx.lineTo(x, horizonY - wave);
  }
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Distant mountain range
  ctx.fillStyle = mood.farSilhouette;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width * 0.12, horizonY - 120 * scale);
  ctx.lineTo(width * 0.28, horizonY - 68 * scale);
  ctx.lineTo(width * 0.46, horizonY - 148 * scale);
  ctx.lineTo(width * 0.68, horizonY - 82 * scale);
  ctx.lineTo(width * 0.85, horizonY - 134 * scale);
  ctx.lineTo(width, horizonY - 76 * scale);
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();
}

function drawAlpineMidground(
  ctx: CanvasRenderingContext2D,
  _cx: number,
  width: number,
  _height: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset
): void {
  // Foreground darker twin slopes & pine silhouettes framing the lake
  ctx.fillStyle = mood.silhouette;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 8 * scale);
  ctx.lineTo(0, horizonY - 62 * scale);
  ctx.lineTo(width * 0.3, horizonY - 16 * scale);
  ctx.lineTo(width * 0.5, horizonY + 8 * scale);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(width, horizonY + 8 * scale);
  ctx.lineTo(width, horizonY - 72 * scale);
  ctx.lineTo(width * 0.72, horizonY - 14 * scale);
  ctx.lineTo(width * 0.5, horizonY + 8 * scale);
  ctx.closePath();
  ctx.fill();

  // Crisp pine trees on left and right banks
  const treePositions = [0.07, 0.13, 0.19, 0.81, 0.87, 0.93];
  for (let i = 0; i < treePositions.length; i++) {
    const tx = width * treePositions[i];
    const th = (36 + (i % 3) * 14) * scale;
    ctx.beginPath();
    ctx.moveTo(tx, horizonY - th);
    ctx.lineTo(tx - 11 * scale, horizonY + 4 * scale);
    ctx.lineTo(tx + 11 * scale, horizonY + 4 * scale);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFarCoastalHorizon(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  phase: number,
  glow: number,
  t: number
): void {
  // Gentle horizon mist band
  const mist = ctx.createLinearGradient(0, horizonY - 50 * scale, 0, horizonY + 25 * scale);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(0.5, sampleMoodColor(mood, t, 0.18 * glow));
  mist.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizonY - 50 * scale, width, 75 * scale);

  // Rolling tide highlights
  ctx.strokeStyle = sampleMoodColor(mood, t + 0.25, 0.2 * glow);
  ctx.lineWidth = 2 * scale;
  for (let row = 0; row < 4; row++) {
    const ry = horizonY + (14 + row * 24) * scale;
    ctx.beginPath();
    for (let x = 0; x <= width; x += Math.max(18, width / 26)) {
      const y = ry + Math.sin(x * (0.014 / scale) + phase + row * 1.4) * 3.5 * scale;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawCoastalMidground(
  ctx: CanvasRenderingContext2D,
  cx: number,
  width: number,
  _height: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  phase: number,
  glow: number,
  t: number
): void {
  // Rocky cliff & lighthouse on the right headland
  const lx = Math.min(width - 64 * scale, cx + 150 * scale);
  ctx.fillStyle = mood.silhouette;
  ctx.beginPath();
  ctx.moveTo(lx - 72 * scale, horizonY + 4 * scale);
  ctx.quadraticCurveTo(lx - 18 * scale, horizonY - 56 * scale, width, horizonY - 38 * scale);
  ctx.lineTo(width, horizonY + 6 * scale);
  ctx.closePath();
  ctx.fill();

  const towerBaseY = horizonY - 40 * scale;
  ctx.beginPath();
  ctx.moveTo(lx - 11 * scale, towerBaseY);
  ctx.lineTo(lx - 7 * scale, towerBaseY - 76 * scale);
  ctx.lineTo(lx + 7 * scale, towerBaseY - 76 * scale);
  ctx.lineTo(lx + 11 * scale, towerBaseY);
  ctx.closePath();
  ctx.fill();

  const lampY = towerBaseY - 79 * scale;
  // Sweeping luminous beam
  const beamSwing = Math.sin(phase * 0.45) * 0.22;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beamLen = 280 * scale;
  const beamGrad = ctx.createLinearGradient(
    lx,
    lampY,
    lx - Math.cos(beamSwing) * beamLen,
    lampY + Math.sin(beamSwing) * beamLen
  );
  beamGrad.addColorStop(0, `rgba(255, 244, 210, ${(0.52 * glow).toFixed(3)})`);
  beamGrad.addColorStop(0.5, sampleMoodColor(mood, t, 0.16 * glow));
  beamGrad.addColorStop(1, 'rgba(255, 244, 210, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(lx, lampY);
  ctx.lineTo(
    lx - Math.cos(beamSwing - 0.14) * beamLen,
    lampY + Math.sin(beamSwing - 0.14) * beamLen
  );
  ctx.lineTo(
    lx - Math.cos(beamSwing + 0.14) * beamLen,
    lampY + Math.sin(beamSwing + 0.14) * beamLen
  );
  ctx.closePath();
  ctx.fill();

  // Beacon core
  ctx.fillStyle = 'rgba(255, 246, 215, 0.96)';
  ctx.beginPath();
  ctx.arc(lx, lampY, 6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHorizonSpectrum(
  ctx: CanvasRenderingContext2D,
  width: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  settings: WallpaperSettings,
  state: SceneState,
  phase: number,
  t: number,
  glow: number,
  hasAudio: boolean
): void {
  const nH = width > 1000 ? 52 : 40;
  const gap = width / nH;
  const bw = Math.min(8 * scale, gap * 0.56);

  for (let hb = 0; hb < nH; hb++) {
    const bx = (hb + 0.5) * gap;
    const nx = hb / nH;
    const wave =
      0.28 +
      0.72 * Math.abs(Math.sin(nx * 9 + phase * 1.7) * Math.cos(nx * 5 - phase * 0.8));
    const aud = state.smoothAudio[Math.floor(nx * 63)];
    const amp = settings.audioReactive && hasAudio ? 0.2 + aud * 1.15 : wave;
    const bh = (7 + 36 * amp) * scale;

    ctx.fillStyle = sampleMoodColor(mood, t + nx * 0.85, 0.58 * glow);
    ctx.fillRect(bx - bw / 2, horizonY - bh, bw, bh);
    ctx.fillStyle = sampleMoodColor(mood, t + nx * 0.85, 0.26 * glow);
    ctx.fillRect(bx - bw / 2, horizonY + 2, bw, bh * 0.62);
  }
}

function drawForegroundReflections(
  ctx: CanvasRenderingContext2D,
  cx: number,
  _width: number,
  height: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  phase: number,
  t: number,
  glow: number
): void {
  const reflEnd = height * 0.94;
  const step = Math.max(8, Math.round(11 * scale));
  for (let row = horizonY + step; row < reflEnd; row += step) {
    const depth = (row - horizonY) / (reflEnd - horizonY);
    const wSpan =
      (56 + 108 * depth + 16 * Math.sin(phase * 1.6 + row * (0.11 / scale))) *
      scale;
    const xShift = 16 * scale * Math.sin(phase * 0.8 + row * (0.075 / scale));
    ctx.strokeStyle = sampleMoodColor(
      mood,
      t + depth * 0.55,
      0.24 * (1 - 0.52 * depth) * glow
    );
    ctx.lineWidth = Math.max(1.5, 2.2 * scale);
    ctx.beginPath();
    ctx.moveTo(cx + xShift - wSpan, row);
    ctx.lineTo(cx + xShift + wSpan, row);
    ctx.stroke();
  }
}

function drawForegroundElements(
  ctx: CanvasRenderingContext2D,
  cx: number,
  horizonY: number,
  scale: number,
  mood: MoodPreset,
  settings: WallpaperSettings,
  phase: number,
  t: number,
  glow: number
): void {
  const lampBot = horizonY + 38 * scale;
  const lampTop = horizonY - 46 * scale;
  const lampOffsets = [-112 * scale, 112 * scale];

  // Ground contact shadows under streetlamps
  ctx.fillStyle = 'rgba(2, 4, 12, 0.45)';
  for (const dx of lampOffsets) {
    const lx = cx + dx;
    ctx.beginPath();
    ctx.ellipse(lx, lampBot, 24 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Twin streetlamps matching reference aesthetic
  lampOffsets.forEach((dx, idx) => {
    const lx = cx + dx;
    ctx.strokeStyle = mood.silhouette;
    ctx.lineWidth = 3.6 * scale;
    ctx.beginPath();
    ctx.moveTo(lx, lampTop + 14 * scale);
    ctx.lineTo(lx, lampBot);
    ctx.stroke();

    const orbR = 26 * scale;
    const orbGrad = ctx.createRadialGradient(
      lx,
      lampTop,
      2 * scale,
      lx,
      lampTop,
      orbR * 1.65
    );
    orbGrad.addColorStop(0, sampleMoodColor(mood, t + idx * 0.45, 0.72 * glow));
    orbGrad.addColorStop(0.42, sampleMoodColor(mood, t + idx * 0.45, 0.34 * glow));
    orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(lx, lampTop, orbR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Soft glass orb silhouette
    ctx.fillStyle = sampleMoodColor(mood, t + idx * 0.45, 0.56);
    ctx.beginPath();
    ctx.arc(lx, lampTop, 17 * scale, 0, Math.PI * 2);
    ctx.fill();
  });

  // Blending souls silhouettes (1–4 figures walking together)
  const soulOffsets = computeSoulOffsets(settings.soulsCount, scale, phase);
  const baseY = horizonY + 32 * scale;

  // Soft bonding thread arcing between adjacent souls
  if (soulOffsets.length >= 2) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < soulOffsets.length - 1; i++) {
      const x1 = cx + soulOffsets[i];
      const x2 = cx + soulOffsets[i + 1];
      const midX = (x1 + x2) / 2;
      const lift = 10 * scale + 3 * scale * Math.sin(phase * 1.8 + i);
      ctx.strokeStyle = sampleMoodColor(mood, t + i * 0.25, 0.55 * glow);
      ctx.lineWidth = 2.2 * scale;
      ctx.beginPath();
      ctx.moveTo(x1, baseY - 12 * scale);
      ctx.quadraticCurveTo(midX, baseY - 12 * scale - lift, x2, baseY - 12 * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  soulOffsets.forEach((dx, i) => {
    const sx = cx + dx;
    const heightScale = i % 2 === 0 ? 1 : 0.94;
    const sy = baseY + (1 - heightScale) * 2 * scale;
    const stride = 4.5 * scale * Math.sin(phase * 1.7 + i * 1.2);

    // Long ambient ground shadow
    ctx.fillStyle = 'rgba(2, 4, 12, 0.48)';
    ctx.beginPath();
    ctx.moveTo(sx - 8 * scale, sy + 14 * scale);
    ctx.lineTo(sx + 8 * scale, sy + 14 * scale);
    ctx.lineTo(sx - 2 * scale, sy + 44 * scale);
    ctx.lineTo(sx - 20 * scale, sy + 44 * scale);
    ctx.closePath();
    ctx.fill();

    // Head + softly draped coat silhouette
    ctx.fillStyle = '#05070e';
    ctx.beginPath();
    ctx.arc(sx, sy - 27 * scale * heightScale, 5.2 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(sx - 7.5 * scale, sy - 20 * scale * heightScale);
    ctx.quadraticCurveTo(
      sx,
      sy - 23.5 * scale * heightScale,
      sx + 7.5 * scale,
      sy - 20 * scale * heightScale
    );
    ctx.lineTo(sx + 10 * scale, sy - 1 * scale);
    ctx.lineTo(sx - 10 * scale, sy - 1 * scale);
    ctx.closePath();
    ctx.fill();

    // Walking legs
    ctx.strokeStyle = '#05070e';
    ctx.lineWidth = 3.2 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 2.6 * scale, sy - 1 * scale);
    ctx.lineTo(sx - 2.6 * scale - stride * 0.6, sy + 14 * scale);
    ctx.moveTo(sx + 2.6 * scale, sy - 1 * scale);
    ctx.lineTo(sx + 2.6 * scale + stride * 0.6, sy + 14 * scale);
    ctx.stroke();

    // Hugged luminous rim light hugging the coat shoulders
    ctx.strokeStyle = sampleMoodColor(mood, t + i * 0.3, 0.76);
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(sx - 7.3 * scale, sy - 19.8 * scale * heightScale);
    ctx.quadraticCurveTo(
      sx,
      sy - 23.3 * scale * heightScale,
      sx + 7.3 * scale,
      sy - 19.8 * scale * heightScale
    );
    ctx.stroke();
  });
}

function drawParticleLayer(
  ctx: CanvasRenderingContext2D,
  layer: ParticleLayer,
  width: number,
  height: number,
  scale: number,
  mood: MoodPreset,
  elapsed: number,
  density: number
): void {
  const isPetal = mood.particleStyle === 'petal';
  const isEmber = mood.particleStyle === 'ember';
  const isStardust = mood.particleStyle === 'stardust';
  const activeCount = Math.max(
    1,
    Math.min(layer.items.length, Math.round(layer.items.length * (density / 2)))
  );

  for (let i = 0; i < activeCount; i++) {
    const p = layer.items[i];
    const px = p.x * width;
    const py = p.y * height;
    const r = layer.radius * p.sizeJitter * scale;

    if (isStardust) {
      const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 3 + p.ph);
      ctx.fillStyle = `rgba(${mood.particleColor}, ${(layer.alpha * shimmer).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (isEmber) {
      ctx.fillStyle = `rgba(${mood.particleColor}, ${(layer.alpha * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (isPetal) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(elapsed * 0.7 + p.ph);
      ctx.fillStyle = `rgba(${mood.particleColor}, ${(layer.alpha * 0.82).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = `rgba(${mood.particleColor}, ${layer.alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function loadMandalaImage(): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      const fallback = new Image();
      fallback.crossOrigin = 'anonymous';
      fallback.onload = () => resolve(fallback);
      fallback.onerror = (err) => reject(err);
      fallback.src = '/mandala.png';
    };
    img.src = '/mandala-hq.png';
  });
}
