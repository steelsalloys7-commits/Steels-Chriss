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
  animationSpeed: number; // 0.2 - 3.0
  snowSpeed: number; // 0.2 - 3.0
  glowIntensity: number; // 0.3 - 2.0
  mandalaDrift: number; // 0.0 - 1.5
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
