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
}

interface LiveWallpaperPlugin {
  saveConfig(config: LiveWallpaperConfig): Promise<void>;
  openPicker(): Promise<{opened: 'preview' | 'chooser'}>;
}

const LiveWallpaper = registerPlugin<LiveWallpaperPlugin>('LiveWallpaper');

export function isLiveWallpaperSupported(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function buildLiveWallpaperConfig(
  settings: WallpaperSettings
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
  };
}

/** Saves the current look, then opens Android's live wallpaper preview. */
export async function applyLiveWallpaper(
  settings: WallpaperSettings
): Promise<'preview' | 'chooser'> {
  if (!isLiveWallpaperSupported()) {
    throw new Error('Live wallpaper is only available in the Android app.');
  }
  await LiveWallpaper.saveConfig(buildLiveWallpaperConfig(settings));
  const result = await LiveWallpaper.openPicker();
  return result.opened;
}
