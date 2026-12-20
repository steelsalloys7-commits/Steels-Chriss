import type {
  BondProfile,
  StoryChapter,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  clampBondProfiles,
  DEFAULT_BOND_PROFILE,
  DEFAULT_BOND_PROFILES,
} from './bondLogic';
import {
  type OfflineQueueRecord,
  safeParseOfflineQueue,
  upgradeAnySchemaToV2,
} from './syncSchema';
import {reindexChapters, sortChapters} from './wallpaperMath';
import {DEFAULT_CHAPTERS, DEFAULT_SETTINGS} from './wallpaperPresets';

const SETTINGS_KEY = 'solstice-bonds:settings:v1';
const CHAPTERS_KEY = 'solstice-bonds:chapters:v1';
const SYNC_QUEUE_KEY = 'solstice-bonds:sync-queue:v2';
const BOND_PROFILES_KEY = 'solstice-bonds:profiles:v1';
const ACTIVE_BOND_KEY = 'solstice-bonds:active-bond:v1';

export function loadSettings(): WallpaperSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {...DEFAULT_SETTINGS};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return upgradeAnySchemaToV2(parsed);
  } catch {
    return {...DEFAULT_SETTINGS};
  }
}

export function saveSettings(settings: WallpaperSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadBondProfiles(): BondProfile[] {
  try {
    const raw = window.localStorage.getItem(BOND_PROFILES_KEY);
    if (!raw) {
      return DEFAULT_BOND_PROFILES.map((p) => ({
        ...p,
        interests: [...p.interests],
        souls: p.souls.map((s) => ({...s})),
      }));
    }
    const parsed = JSON.parse(raw);
    return clampBondProfiles(parsed);
  } catch {
    return DEFAULT_BOND_PROFILES.map((p) => ({
      ...p,
      interests: [...p.interests],
      souls: p.souls.map((s) => ({...s})),
    }));
  }
}

export function saveBondProfiles(profiles: BondProfile[]): void {
  try {
    window.localStorage.setItem(BOND_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function loadActiveBondId(profiles: BondProfile[]): string {
  try {
    const raw = window.localStorage.getItem(ACTIVE_BOND_KEY);
    if (raw && profiles.some((p) => p.id === raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return profiles[0]?.id ?? DEFAULT_BOND_PROFILE.id;
}

export function saveActiveBondId(profileId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_BOND_KEY, profileId);
  } catch {
    // Ignore storage errors
  }
}

export function loadChapters(): StoryChapter[] {
  try {
    const raw = window.localStorage.getItem(CHAPTERS_KEY);
    if (!raw) return [...DEFAULT_CHAPTERS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_CHAPTERS];
    }
    const valid = parsed.filter(
      (item): item is StoryChapter =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.text === 'string' &&
        typeof item.order === 'number'
    );
    if (valid.length === 0) return [...DEFAULT_CHAPTERS];
    return reindexChapters(
      sortChapters(
        valid.map((c) => ({
          id: c.id,
          order: c.order,
          title: c.title,
          text: c.text,
          link: typeof c.link === 'string' ? c.link : '',
        }))
      )
    );
  } catch {
    return [...DEFAULT_CHAPTERS];
  }
}

export function saveChapters(chapters: StoryChapter[]): void {
  try {
    window.localStorage.setItem(CHAPTERS_KEY, JSON.stringify(chapters));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineQueue(): OfflineQueueRecord | null {
  try {
    const raw = window.localStorage.getItem(SYNC_QUEUE_KEY);
    return safeParseOfflineQueue(raw);
  } catch {
    return null;
  }
}

export function saveOfflineQueue(record: OfflineQueueRecord): void {
  try {
    window.localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or private mode failures
  }
}
