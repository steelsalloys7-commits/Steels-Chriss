import type {StoryChapter, WallpaperSettings} from '../types/wallpaper';
import {clampSettings, reindexChapters, sortChapters} from './wallpaperMath';

const SHARE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface SyncablePayload {
  moodId: WallpaperSettings['moodId'];
  scapeId: WallpaperSettings['scapeId'];
  animationSpeed: number;
  snowSpeed: number;
  glowIntensity: number;
  mandalaDrift: number;
  soulsCount: number;
  showSpectrum: boolean;
  showMandala: boolean;
  storyEnabled: boolean;
  storySeconds: number;
  clockOverlay: boolean;
  chapters: StoryChapter[];
}

export function generateShareCode(length = 8): string {
  const safeLen = Math.min(16, Math.max(6, Math.round(length)));
  let code = '';
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint8Array(safeLen);
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < safeLen; i++) {
      code += SHARE_ALPHABET[buf[i] % SHARE_ALPHABET.length];
    }
    return code;
  }
  for (let i = 0; i < safeLen; i++) {
    code += SHARE_ALPHABET[Math.floor(Math.random() * SHARE_ALPHABET.length)];
  }
  return code;
}

export function normalizeShareCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

export function isValidShareCodeFormat(raw: string): boolean {
  const clean = normalizeShareCode(raw);
  return clean.length >= 6 && clean.length <= 32 && /^[A-Z0-9_-]+$/.test(clean);
}

export function detectDeviceLabel(userAgent = ''): string {
  const ua = userAgent.toLowerCase();
  if (/android/.test(ua)) return 'Android';
  if (/iphone/.test(ua)) return 'iPhone';
  if (/ipad/.test(ua)) return 'iPad';
  if (/macintosh|mac os x/.test(ua)) return 'Mac';
  if (/windows/.test(ua)) return 'Windows';
  return 'Web Device';
}

export function sanitizeChaptersForCloud(chapters: StoryChapter[]): StoryChapter[] {
  return reindexChapters(sortChapters(chapters))
    .slice(0, 12)
    .map((ch, idx) => {
      const safeLink = (ch.link || '').trim().slice(0, 200);
      let validLink = '';
      if (safeLink) {
        try {
          const parsed = new URL(safeLink);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            validLink = safeLink;
          }
        } catch {
          validLink = '';
        }
      }
      return {
        id: (ch.id || `ch-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `ch-${idx + 1}`,
        order: idx + 1,
        title: (ch.title || 'Untitled').trim().slice(0, 64) || 'Untitled',
        text: (ch.text || '').trim().slice(0, 260),
        link: validLink,
      };
    });
}

export function buildSyncablePayload(
  settings: WallpaperSettings,
  chapters: StoryChapter[]
): SyncablePayload {
  const safe = clampSettings(settings);
  return {
    moodId: safe.moodId,
    scapeId: safe.scapeId,
    animationSpeed: safe.animationSpeed,
    snowSpeed: safe.snowSpeed,
    glowIntensity: safe.glowIntensity,
    mandalaDrift: safe.mandalaDrift,
    soulsCount: safe.soulsCount,
    showSpectrum: safe.showSpectrum,
    showMandala: safe.showMandala,
    storyEnabled: safe.storyEnabled,
    storySeconds: safe.storySeconds,
    clockOverlay: safe.clockOverlay,
    chapters: sanitizeChaptersForCloud(chapters),
  };
}

export function fingerprintSyncPayload(payload: SyncablePayload): string {
  return JSON.stringify(payload);
}

export function buildShareUrl(origin: string, code: string): string {
  const cleanCode = normalizeShareCode(code);
  const base = origin.replace(/\/$/, '');
  return `${base}/?sync=${encodeURIComponent(cleanCode)}`;
}
