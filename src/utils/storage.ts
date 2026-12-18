import type {StoryChapter, WallpaperSettings} from '../types/wallpaper';
import {clampSettings, reindexChapters, sortChapters} from './wallpaperMath';
import {DEFAULT_CHAPTERS, DEFAULT_SETTINGS} from './wallpaperPresets';

const SETTINGS_KEY = 'solstice-bonds:settings:v1';
const CHAPTERS_KEY = 'solstice-bonds:chapters:v1';

export function loadSettings(): WallpaperSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {...DEFAULT_SETTINGS};
    const parsed = JSON.parse(raw) as Partial<WallpaperSettings>;
    return clampSettings(parsed);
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
        item &&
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
