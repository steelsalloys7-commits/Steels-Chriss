import type {
  ChapterValidationResult,
  ExportDimensions,
  ExportFormatId,
  MoodPreset,
  RgbTuple,
  StoryChapter,
  WallpaperSettings,
} from '../types/wallpaper';
import {ENERGY_STATE_MAP, FIELD_MODE_MAP} from './bondLogic';
import {
  DEFAULT_SETTINGS,
  EXPORT_FORMATS,
  MOOD_PRESETS,
  SCAPE_PRESETS,
} from './wallpaperPresets';

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value) || !Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function normalizeUnit(val: number): number {
  return ((val % 1) + 1) % 1;
}

/**
 * Smoothly cycles through the 3 mood palette stops in a continuous loop.
 */
export function sampleMoodColor(
  mood: MoodPreset,
  position: number,
  alpha = 1
): string {
  const u = normalizeUnit(position);
  const stops = mood.paletteStops;
  const scaled = u * stops.length;
  const idxA = Math.floor(scaled) % stops.length;
  const idxB = (idxA + 1) % stops.length;
  const t = scaled - Math.floor(scaled);
  // Smooth cosine easing for gentle color transitions
  const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);

  const a = stops[idxA];
  const b = stops[idxB];
  const r = Math.round(a.r + (b.r - a.r) * ease);
  const g = Math.round(a.g + (b.g - a.g) * ease);
  const bl = Math.round(a.b + (b.b - a.b) * ease);

  return `rgba(${r},${g},${bl},${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function clampSettings(
  input: Partial<WallpaperSettings> | null | undefined
): WallpaperSettings {
  if (!input || typeof input !== 'object') {
    return {...DEFAULT_SETTINGS};
  }

  const moodId =
    input.moodId && input.moodId in MOOD_PRESETS
      ? input.moodId
      : DEFAULT_SETTINGS.moodId;

  const scapeId =
    input.scapeId && input.scapeId in SCAPE_PRESETS
      ? input.scapeId
      : DEFAULT_SETTINGS.scapeId;

  const fieldMode =
    input.fieldMode && input.fieldMode in FIELD_MODE_MAP
      ? input.fieldMode
      : DEFAULT_SETTINGS.fieldMode;

  const energyState =
    input.energyState && input.energyState in ENERGY_STATE_MAP
      ? input.energyState
      : DEFAULT_SETTINGS.energyState;

  return {
    moodId,
    scapeId,
    fieldMode,
    energyState,
    animationSpeed: Number(
      clamp(
        typeof input.animationSpeed === 'number'
          ? input.animationSpeed
          : DEFAULT_SETTINGS.animationSpeed,
        0.2,
        3.0
      ).toFixed(1)
    ),
    snowSpeed: Number(
      clamp(
        typeof input.snowSpeed === 'number'
          ? input.snowSpeed
          : DEFAULT_SETTINGS.snowSpeed,
        0.2,
        3.0
      ).toFixed(1)
    ),
    glowIntensity: Number(
      clamp(
        typeof input.glowIntensity === 'number'
          ? input.glowIntensity
          : DEFAULT_SETTINGS.glowIntensity,
        0.3,
        2.0
      ).toFixed(1)
    ),
    mandalaDrift: Number(
      clamp(
        typeof input.mandalaDrift === 'number'
          ? input.mandalaDrift
          : DEFAULT_SETTINGS.mandalaDrift,
        0,
        1.5
      ).toFixed(2)
    ),
    particleDensity: Number(
      clamp(
        typeof input.particleDensity === 'number'
          ? input.particleDensity
          : DEFAULT_SETTINGS.particleDensity,
        0.2,
        2.0
      ).toFixed(1)
    ),
    horizonHaze: Number(
      clamp(
        typeof input.horizonHaze === 'number'
          ? input.horizonHaze
          : DEFAULT_SETTINGS.horizonHaze,
        0,
        1.0
      ).toFixed(2)
    ),
    ribbonIntensity: Number(
      clamp(
        typeof input.ribbonIntensity === 'number'
          ? input.ribbonIntensity
          : DEFAULT_SETTINGS.ribbonIntensity,
        0,
        1.5
      ).toFixed(1)
    ),
    vignetteDepth: Number(
      clamp(
        typeof input.vignetteDepth === 'number'
          ? input.vignetteDepth
          : DEFAULT_SETTINGS.vignetteDepth,
        0,
        1.0
      ).toFixed(2)
    ),
    soulsCount: Math.round(
      clamp(
        typeof input.soulsCount === 'number'
          ? input.soulsCount
          : DEFAULT_SETTINGS.soulsCount,
        1,
        4
      )
    ),
    audioReactive:
      typeof input.audioReactive === 'boolean'
        ? input.audioReactive
        : DEFAULT_SETTINGS.audioReactive,
    showSpectrum:
      typeof input.showSpectrum === 'boolean'
        ? input.showSpectrum
        : DEFAULT_SETTINGS.showSpectrum,
    showMandala:
      typeof input.showMandala === 'boolean'
        ? input.showMandala
        : DEFAULT_SETTINGS.showMandala,
    storyEnabled:
      typeof input.storyEnabled === 'boolean'
        ? input.storyEnabled
        : DEFAULT_SETTINGS.storyEnabled,
    storySeconds: Math.round(
      clamp(
        typeof input.storySeconds === 'number'
          ? input.storySeconds
          : DEFAULT_SETTINGS.storySeconds,
        4,
        30
      )
    ),
    clockOverlay:
      typeof input.clockOverlay === 'boolean'
        ? input.clockOverlay
        : DEFAULT_SETTINGS.clockOverlay,
  };
}

export function sortChapters(chapters: StoryChapter[]): StoryChapter[] {
  return [...chapters].sort((a, b) => a.order - b.order);
}

export function reindexChapters(chapters: StoryChapter[]): StoryChapter[] {
  return chapters.map((ch, idx) => ({
    ...ch,
    order: idx + 1,
  }));
}

export function moveChapter(
  chapters: StoryChapter[],
  id: string,
  direction: 'up' | 'down'
): StoryChapter[] {
  const sorted = sortChapters(chapters);
  const idx = sorted.findIndex((c) => c.id === id);
  if (idx === -1) return sorted;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return sorted;
  const copy = [...sorted];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return reindexChapters(copy);
}

export function advanceChapterIndex(
  currentIndex: number,
  totalChapters: number,
  delta: 1 | -1 = 1
): number {
  if (totalChapters <= 0) return 0;
  return (((currentIndex + delta) % totalChapters) + totalChapters) % totalChapters;
}

export function calculateChapterProgress(
  elapsedSeconds: number,
  durationSeconds: number
): number {
  if (durationSeconds <= 0) return 0;
  return clamp((elapsedSeconds / durationSeconds) * 100, 0, 100);
}

export function validateChapterInput(
  title: string,
  text: string,
  link: string
): ChapterValidationResult {
  const trimmedTitle = title.trim();
  const trimmedText = text.trim();
  const trimmedLink = link.trim();

  if (!trimmedTitle) {
    return {valid: false, error: 'Please enter a chapter title.'};
  }
  if (trimmedTitle.length > 64) {
    return {valid: false, error: 'Keep the chapter title under 64 characters.'};
  }
  if (!trimmedText) {
    return {valid: false, error: 'Please write a short reflection for this chapter.'};
  }
  if (trimmedText.length > 260) {
    return {valid: false, error: 'Keep the reflection under 260 characters.'};
  }
  if (trimmedLink) {
    try {
      const parsed = new URL(trimmedLink);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return {valid: false, error: 'Links must start with https:// or http://.'};
      }
    } catch {
      return {valid: false, error: 'Please enter a valid URL or leave the link blank.'};
    }
  }
  return {valid: true};
}

export function getExportDimensions(formatId: ExportFormatId): ExportDimensions {
  return EXPORT_FORMATS.find((f) => f.id === formatId) ?? EXPORT_FORMATS[0];
}

export function computeMandalaLayout(width: number, height: number): {
  cx: number;
  cy: number;
  scale: number;
  horizonY: number;
  mandalaRadius: number;
} {
  const isLandscape = width > height;
  const scale = isLandscape
    ? Math.min(width / 920, height / 520)
    : Math.min(width, height) / 480;
  const cx = width * 0.5;
  const cy = isLandscape ? height * 0.36 : height * 0.38;
  const horizonY = isLandscape ? height * 0.72 : height * 0.69;
  const mandalaRadius = (isLandscape ? 102 : 114) * scale;
  return {cx, cy, scale, horizonY, mandalaRadius};
}

/**
 * Generates evenly spaced horizontal offsets for 1 to 4 blending soul silhouettes
 * so the group stays centered on the embankment/bridge.
 */
export function computeSoulOffsets(
  count: number,
  scale: number,
  phase: number
): number[] {
  const safeCount = Math.round(clamp(count, 1, 4));
  const spacing = safeCount === 1 ? 0 : 28 * scale;
  const start = -((safeCount - 1) * spacing) / 2;
  const sway = 8 * scale * Math.sin(phase * 0.7);
  const offsets: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    // Subtle breathing closeness between blending souls
    const closeness = Math.sin(phase * 0.9 + i * 0.8) * 2.5 * scale;
    offsets.push(start + i * spacing + sway + closeness);
  }
  return offsets;
}

/**
 * Auto RGB: maps bass/mid/treble energy to R/G/B and blends it over the mood
 * palette so colors follow the music. Returns the mood unchanged when silent.
 */
export function applyAutoRgb(mood: MoodPreset, audio: Float32Array): MoodPreset {
  const band = (from: number, to: number) => {
    let sum = 0;
    for (let i = from; i < to; i++) sum += audio[i] || 0;
    return clamp(sum / (to - from), 0, 1);
  };
  const energy = [band(0, 8), band(8, 28), band(28, 64)];
  const peak = Math.max(...energy);
  if (peak < 0.04) return mood;
  const mix = clamp(peak * 1.6, 0, 0.85);
  const rgb = energy.map((e) => Math.round(clamp((e / peak) * 255, 40, 255)));
  const tint = (c: RgbTuple): RgbTuple => ({
    r: Math.round(c.r + (rgb[0] - c.r) * mix),
    g: Math.round(c.g + (rgb[1] - c.g) * mix),
    b: Math.round(c.b + (rgb[2] - c.b) * mix),
  });
  const [a, b, c] = mood.paletteStops.map(tint) as [RgbTuple, RgbTuple, RgbTuple];
  const str = (t: RgbTuple) => `${t.r}, ${t.g}, ${t.b}`;
  return {
    ...mood,
    paletteStops: [a, b, c],
    ringColors: [str(a), str(b), str(c)],
    particleColor: str(b),
  };
}
