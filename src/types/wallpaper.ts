export type MoodId =
  | 'steel-rgb'
  | 'golden-healing'
  | 'aurora-renewal'
  | 'ember-embrace'
  | 'moonlight-calm';

export type ScapeId =
  | 'midnight-london'
  | 'kyoto-bridge'
  | 'alpine-pass'
  | 'coastal-lighthouse';

export type FieldModeId =
  | 'harmonic-rings'
  | 'prism-constellation'
  | 'silk-wavefield'
  | 'sacred-lattice';

export type EnergyStateId =
  | 'harmony'
  | 'spark'
  | 'sanctuary'
  | 'rising'
  | 'stillness';

export type EmblemMode = 'geometry' | 'photo' | 'mandala';

export type InterestSymbolId =
  | 'music'
  | 'travel'
  | 'art'
  | 'nature'
  | 'books'
  | 'stars'
  | 'coffee'
  | 'camera'
  | 'fitness'
  | 'gaming';

export type ExportFormatId =
  | '4k-portrait'
  | '4k-landscape'
  | 'qhd-portrait'
  | 'hd-landscape';

export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

export interface SoulNode {
  id: string;
  label: string;
  color: string; // #rrggbb
}

export interface BondProfile {
  id: string;
  title: string;
  date: string; // optional YYYY-MM-DD
  vow: string;
  emblemMode: EmblemMode;
  energyState: EnergyStateId;
  fieldMode: FieldModeId;
  interests: InterestSymbolId[]; // max 6
  souls: SoulNode[]; // 1 to 4
  updatedAtMs: number;
}

export interface EnergyStatePreset {
  id: EnergyStateId;
  name: string;
  subtitle: string;
  orbitSpeed: number;
  waveHarmonic: number;
  rippleSpeed: number;
  glowMultiplier: number;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  linkedMoodId: MoodId;
}

export interface FieldModePreset {
  id: FieldModeId;
  name: string;
  detail: string;
}

export interface InterestSymbolDef {
  id: InterestSymbolId;
  label: string;
}

export interface MoodPreset {
  id: MoodId;
  name: string;
  subtitle: string;
  skyTop: string;
  skyHorizon: string;
  groundTop: string;
  groundBottom: string;
  silhouette: string;
  farSilhouette: string;
  accentHex: string;
  secondaryHex: string;
  ringColors: [string, string, string];
  paletteStops: [RgbTuple, RgbTuple, RgbTuple];
  particleColor: string;
  lampCore: string;
  ambientGlow: string;
  particleStyle: 'snow' | 'ember' | 'petal' | 'stardust';
}

export interface ScapePreset {
  id: ScapeId;
  name: string;
  region: string;
  description: string;
}

export interface StoryChapter {
  id: string;
  order: number;
  title: string;
  text: string;
  link: string;
}

export interface WallpaperSettings {
  moodId: MoodId;
  scapeId: ScapeId;
  fieldMode: FieldModeId;
  energyState: EnergyStateId;
  animationSpeed: number; // 0.2 - 3.0
  snowSpeed: number; // 0.2 - 3.0
  glowIntensity: number; // 0.3 - 2.0
  mandalaDrift: number; // 0.0 - 1.5
  particleDensity: number; // 0.2 - 2.0
  horizonHaze: number; // 0.0 - 1.0
  ribbonIntensity: number; // 0.0 - 1.5
  vignetteDepth: number; // 0.0 - 1.0
  soulsCount: number; // 1 - 4
  audioReactive: boolean;
  showSpectrum: boolean;
  showMandala: boolean;
  storyEnabled: boolean;
  storySeconds: number; // 4 - 30
  clockOverlay: boolean;
}

export interface ChapterValidationResult {
  valid: boolean;
  error?: string;
}

export interface ExportDimensions {
  id: ExportFormatId;
  label: string;
  detail: string;
  width: number;
  height: number;
  aspect: 'portrait' | 'landscape';
}

export interface TouchRipple {
  active: boolean;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  age: number;
  maxAge: number;
  maxRadiusFactor: number;
  colorRgb: string; // "r,g,b"
  strength: number;
}
