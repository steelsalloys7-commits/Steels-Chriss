import {Capacitor, registerPlugin} from '@capacitor/core';
import type {WallpaperSettings} from '../types/wallpaper';
import {MOOD_PRESETS} from './wallpaperPresets';

export interface LiveWallpaperConfig {
  skyTop: string;
  skyHorizon: string;
  groundTop: string;
  accent: string;
  secondary: string;
  ring0: string;
  ring1: string;
  ring2: string;
  speed: number;
  glow: number;
  density: number;
  audioReactive: boolean;
}

export interface ApplyLiveWallpaperResult {
  opened: 'preview' | 'chooser';
  audioReactive: boolean;
  micDenied: boolean;
}

interface LiveWallpaperPlugin {
  saveConfig(config: LiveWallpaperConfig): Promise<void>;
  requestAudioPermission(): Promise<{granted: boolean}>;
  openPicker(): Promise<{opened: 'preview' | 'chooser'}>;
}

const LiveWallpaper = registerPlugin<LiveWallpaperPlugin>('LiveWallpaper');

export function isLiveWallpaperSupported(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function buildLiveWallpaperConfig(
  settings: WallpaperSettings,
  audioReactive = false
): LiveWallpaperConfig {
  const mood = MOOD_PRESETS[settings.moodId];
  return {
    skyTop: mood.skyTop,
    skyHorizon: mood.skyHorizon,
    groundTop: mood.groundTop,
    accent: mood.accentHex,
    secondary: mood.secondaryHex,
    ring0: mood.ringColors[0],
    ring1: mood.ringColors[1],
    ring2: mood.ringColors[2],
    speed: settings.animationSpeed,
    glow: settings.glowIntensity,
    density: settings.particleDensity,
    audioReactive,
  };
}

/**
 * Saves the current look, then opens Android's live wallpaper preview.
 * The microphone permission is requested here, only when the audio toggle is on.
 */
export async function applyLiveWallpaper(
  settings: WallpaperSettings,
  wantAudioReactive = false
): Promise<ApplyLiveWallpaperResult> {
  if (!isLiveWallpaperSupported()) {
    throw new Error('Live wallpaper is only available in the Android app.');
  }
  let audioReactive = false;
  if (wantAudioReactive) {
    try {
      const perm = await LiveWallpaper.requestAudioPermission();
      audioReactive = perm.granted === true;
    } catch {
      audioReactive = false;
    }
  }
  await LiveWallpaper.saveConfig(
    buildLiveWallpaperConfig(settings, audioReactive)
  );
  const result = await LiveWallpaper.openPicker();
  return {
    opened: result.opened,
    audioReactive,
    micDenied: wantAudioReactive && !audioReactive,
  };
}
