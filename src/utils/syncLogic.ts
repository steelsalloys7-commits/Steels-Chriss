import type {
  BondProfile,
  StoryChapter,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  decodeAnySchemaToken,
  decodeAnySyncPayload,
  encodeCompactSchemaToken,
  sanitizeBondForSync,
  type DecodedSyncPayload,
  type SyncableBondMeta,
} from './syncSchema';
import {clampSettings, reindexChapters, sortChapters} from './wallpaperMath';

const SHARE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface SyncablePayload {
  moodId: WallpaperSettings['moodId'];
  scapeId: WallpaperSettings['scapeId'];
  animationSpeed: number;
  snowSpeed: number;
  glowIntensity: number;
  mandalaDrift: number;
  particleDensity: number;
  horizonHaze: number;
  ribbonIntensity: number;
  vignetteDepth: number;
  soulsCount: number;
  showSpectrum: boolean;
  showMandala: boolean;
  storyEnabled: boolean;
  storySeconds: number;
  clockOverlay: boolean;
  chapters: StoryChapter[];
  bond?: SyncableBondMeta;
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
        id:
          (ch.id || `ch-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) ||
          `ch-${idx + 1}`,
        order: idx + 1,
        title: (ch.title || 'Untitled').trim().slice(0, 64) || 'Untitled',
        text: (ch.text || '').trim().slice(0, 260),
        link: validLink,
      };
    });
}

export function buildSyncablePayload(
  settings: WallpaperSettings,
  chapters: StoryChapter[],
  bond?: Partial<BondProfile> | Partial<SyncableBondMeta> | null
): SyncablePayload {
  const safe = clampSettings(settings);
  const safeBond = sanitizeBondForSync(bond);
  const payload: SyncablePayload = {
    moodId: safe.moodId,
    scapeId: safe.scapeId,
    animationSpeed: safe.animationSpeed,
    snowSpeed: safe.snowSpeed,
    glowIntensity: safe.glowIntensity,
    mandalaDrift: safe.mandalaDrift,
    particleDensity: safe.particleDensity,
    horizonHaze: safe.horizonHaze,
    ribbonIntensity: safe.ribbonIntensity,
    vignetteDepth: safe.vignetteDepth,
    soulsCount: safeBond ? safeBond.souls.length : safe.soulsCount,
    showSpectrum: safe.showSpectrum,
    showMandala: safe.showMandala,
    storyEnabled: safe.storyEnabled,
    storySeconds: safe.storySeconds,
    clockOverlay: safe.clockOverlay,
    chapters: sanitizeChaptersForCloud(chapters),
  };
  if (safeBond) {
    payload.bond = {
      ...safeBond,
      // Embed fieldMode/energyState cleanly inside existing rules-safe document fields?
      // Wait: keep bond keys strictly matching firestore.rules allowlist!
    };
  }
  return payload;
}

export function fingerprintSyncPayload(payload: SyncablePayload): string {
  return JSON.stringify(payload);
}

export function buildShareUrl(origin: string, code: string): string {
  const cleanCode = normalizeShareCode(code);
  const base = origin.replace(/\/$/, '');
  return `${base}/?sync=${encodeURIComponent(cleanCode)}`;
}

/**
 * Compact URL-safe token allowing instant zero-login sync between Android Oreo,
 * Samsung Galaxy A14, and iOS via a single shareable link (e.g. `?s=...` or `#s=...`).
 * Encodes v3 with field geometry, energy state, and bond metadata when provided.
 */
export function encodeInstantSyncToken(
  settings: WallpaperSettings,
  bond?: Partial<BondProfile> | Partial<SyncableBondMeta> | null
): string {
  return encodeCompactSchemaToken(settings, bond ? 3 : 2, bond);
}

export function decodeInstantSyncToken(
  token: string
): Partial<WallpaperSettings> | null {
  return decodeAnySchemaToken(token);
}

export function decodeInstantSyncPayload(
  token: string
): DecodedSyncPayload | null {
  return decodeAnySyncPayload(token);
}

export function buildInstantSyncUrl(
  origin: string,
  settings: WallpaperSettings,
  bond?: Partial<BondProfile> | Partial<SyncableBondMeta> | null
): string {
  const base = origin.replace(/\/$/, '');
  return `${base}/?s=${encodeURIComponent(encodeInstantSyncToken(settings, bond))}`;
}
