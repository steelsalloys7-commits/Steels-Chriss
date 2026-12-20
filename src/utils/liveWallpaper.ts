import {Capacitor, registerPlugin} from '@capacitor/core';
import type {BondProfile, WallpaperSettings} from '../types/wallpaper';
import {DEFAULT_BOND_PROFILE, ENERGY_STATE_MAP} from './bondLogic';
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
  fieldMode: string;
  energyState: string;
  emblemMode: string;
  soulsJson: string;
  subliminalResonance: boolean;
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
  bond: BondProfile = DEFAULT_BOND_PROFILE,
  audioReactive = false,
  subliminalResonance = true
): LiveWallpaperConfig {
  const mood = MOOD_PRESETS[settings.moodId];
  const energy = ENERGY_STATE_MAP[settings.energyState] ?? ENERGY_STATE_MAP.harmony;
  const safeSouls = bond.souls && bond.souls.length > 0 ? bond.souls : DEFAULT_BOND_PROFILE.souls;

  return {
    skyTop: energy.skyTop || mood.skyTop,
    skyHorizon: energy.skyMid || mood.skyHorizon,
    groundTop: energy.skyBottom || mood.groundTop,
    accent: safeSouls[0]?.color || mood.accentHex,
    secondary: safeSouls[1]?.color || mood.secondaryHex,
    ring0: mood.ringColors[0] || safeSouls[0]?.color,
    ring1: mood.ringColors[1] || safeSouls[1]?.color || mood.secondaryHex,
    ring2: mood.ringColors[2] || mood.accentHex,
    speed: settings.animationSpeed,
    glow: settings.glowIntensity * energy.glowMultiplier,
    density: settings.particleDensity,
    fieldMode: settings.fieldMode || bond.fieldMode || 'harmonic-rings',
    energyState: settings.energyState || bond.energyState || 'harmony',
    emblemMode: bond.emblemMode || 'geometry',
    soulsJson: JSON.stringify(safeSouls),
    subliminalResonance,
    audioReactive,
  };
}

/**
 * Saves complete sanitized bond & field parameters, verifies microphone permissions if toggled,
 * and launches Android's live wallpaper preview.
 */
export async function applyLiveWallpaper(
  settings: WallpaperSettings,
  bond: BondProfile = DEFAULT_BOND_PROFILE,
  wantAudioReactive = false,
  subliminalResonance = true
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
    buildLiveWallpaperConfig(settings, bond, audioReactive, subliminalResonance)
  );
  const result = await LiveWallpaper.openPicker();
  return {
    opened: result.opened,
    audioReactive,
    micDenied: wantAudioReactive && !audioReactive,
  };
}
