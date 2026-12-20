import type {
  BondProfile,
  EmblemMode,
  InterestSymbolId,
  StoryChapter,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  clampBondProfile,
  clampInterests,
  clampSouls,
  computeBondDaysCount,
} from './bondLogic';
import {clampSettings, reindexChapters, sortChapters} from './wallpaperMath';
import {DEFAULT_SETTINGS} from './wallpaperPresets';

/**
 * Versioned bidirectional ("reversed engine") sync schema allowing seamless
 * Android Oreo <-> Galaxy A14 <-> iOS compatibility across v1, v2, and v3 payloads.
 * Note: Uploaded local emblem photos NEVER enter URL tokens or Firestore documents.
 */
export const CURRENT_SYNC_SCHEMA_VERSION = 3;

export interface LegacyV1Settings {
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
}

export interface LegacyV2Settings extends LegacyV1Settings {
  particleDensity: number;
  horizonHaze: number;
  ribbonIntensity: number;
  vignetteDepth: number;
}

export interface SyncableBondMeta {
  title: string;
  date: string; // '' or YYYY-MM-DD
  vow: string;
  emblemMode: EmblemMode;
  interests: InterestSymbolId[]; // max 6
  souls: {label: string; color: string}[]; // 1..4
}

export interface DecodedSyncPayload {
  settings: WallpaperSettings;
  bond?: SyncableBondMeta;
}

export interface VersionedSyncEnvelope {
  v: 1 | 2 | 3;
  ts: number;
  rev: number;
  d: WallpaperSettings;
  b?: SyncableBondMeta;
  c?: StoryChapter[];
}

export interface OfflineQueueRecord {
  version: 2;
  settings: WallpaperSettings;
  chapters: StoryChapter[];
  bond?: SyncableBondMeta;
  updatedAtMs: number;
  revision: number;
  pendingPush: boolean;
}

/**
 * Strips photo blobs & local-only IDs so only compact, safe bond metadata
 * crosses instant share links or Firestore documents.
 */
export function sanitizeBondForSync(
  bond: Partial<BondProfile> | Partial<SyncableBondMeta> | null | undefined
): SyncableBondMeta | null {
  if (!bond || typeof bond !== 'object') return null;
  const clamped = clampBondProfile({
    title: typeof bond.title === 'string' ? bond.title : undefined,
    date: typeof bond.date === 'string' ? bond.date : '',
    vow: typeof bond.vow === 'string' ? bond.vow : '',
    emblemMode: bond.emblemMode,
    interests: Array.isArray(bond.interests)
      ? (bond.interests as InterestSymbolId[])
      : [],
    souls: Array.isArray(bond.souls)
      ? bond.souls.map((s, idx) => ({
          id: `soul-${idx + 1}`,
          label: s?.label ?? `Soul ${idx + 1}`,
          color: s?.color ?? '#00f5ff',
        }))
      : undefined,
  });

  const safeDate =
    clamped.date && computeBondDaysCount(clamped.date) !== null
      ? clamped.date
      : '';

  return {
    title: clamped.title.slice(0, 36) || 'Solstice Bond',
    date: safeDate,
    vow: clamped.vow.slice(0, 140),
    // Never force photo mode on another device that doesn't have the local photo
    emblemMode: clamped.emblemMode === 'photo' ? 'geometry' : clamped.emblemMode,
    interests: clampInterests(clamped.interests),
    souls: clampSouls(clamped.souls).map((s) => ({
      label: s.label.slice(0, 18) || 'Soul',
      color: s.color,
    })),
  };
}

/**
 * Reverses a v3 WallpaperSettings object into a legacy v1 shape.
 */
export function toLegacyV1Settings(
  settings: WallpaperSettings
): LegacyV1Settings {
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
  };
}

/**
 * Reverses a v3 WallpaperSettings object into a legacy v2 shape.
 */
export function toLegacyV2Settings(
  settings: WallpaperSettings
): LegacyV2Settings {
  const safe = clampSettings(settings);
  return {
    ...toLegacyV1Settings(safe),
    particleDensity: safe.particleDensity,
    horizonHaze: safe.horizonHaze,
    ribbonIntensity: safe.ribbonIntensity,
    vignetteDepth: safe.vignetteDepth,
  };
}

/**
 * Upgrades any partial, legacy v1, v2, v3, or reversed object into a strictly bounded
 * WallpaperSettings state so unknown or missing fields never crash the app.
 */
export function upgradeAnySchemaToV2(
  raw: Record<string, unknown> | null | undefined
): WallpaperSettings {
  if (!raw || typeof raw !== 'object') {
    return {...DEFAULT_SETTINGS};
  }
  const candidate =
    raw.d && typeof raw.d === 'object'
      ? (raw.d as Partial<WallpaperSettings>)
      : (raw as Partial<WallpaperSettings>);

  return clampSettings({
    moodId: candidate.moodId,
    scapeId: candidate.scapeId,
    fieldMode: candidate.fieldMode,
    energyState: candidate.energyState,
    animationSpeed:
      typeof candidate.animationSpeed === 'string'
        ? Number(candidate.animationSpeed)
        : candidate.animationSpeed,
    snowSpeed:
      typeof candidate.snowSpeed === 'string'
        ? Number(candidate.snowSpeed)
        : candidate.snowSpeed,
    glowIntensity:
      typeof candidate.glowIntensity === 'string'
        ? Number(candidate.glowIntensity)
        : candidate.glowIntensity,
    mandalaDrift:
      typeof candidate.mandalaDrift === 'string'
        ? Number(candidate.mandalaDrift)
        : candidate.mandalaDrift,
    particleDensity:
      typeof candidate.particleDensity === 'string'
        ? Number(candidate.particleDensity)
        : candidate.particleDensity,
    horizonHaze:
      typeof candidate.horizonHaze === 'string'
        ? Number(candidate.horizonHaze)
        : candidate.horizonHaze,
    ribbonIntensity:
      typeof candidate.ribbonIntensity === 'string'
        ? Number(candidate.ribbonIntensity)
        : candidate.ribbonIntensity,
    vignetteDepth:
      typeof candidate.vignetteDepth === 'string'
        ? Number(candidate.vignetteDepth)
        : candidate.vignetteDepth,
    soulsCount:
      typeof candidate.soulsCount === 'string'
        ? Number(candidate.soulsCount)
        : candidate.soulsCount,
    showSpectrum: candidate.showSpectrum,
    showMandala: candidate.showMandala,
    storyEnabled: candidate.storyEnabled,
    storySeconds:
      typeof candidate.storySeconds === 'string'
        ? Number(candidate.storySeconds)
        : candidate.storySeconds,
    clockOverlay: candidate.clockOverlay,
    audioReactive: candidate.audioReactive,
  });
}

/**
 * Pure UTF-8 base64url encoder that works even on Android Oreo WebViews where
 * TextEncoder/TextDecoder may be missing or restricted.
 */
export function utf8ToBase64Url(input: string): string {
  let binary = '';
  if (typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(input);
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
  } else {
    binary = unescape(encodeURIComponent(input));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToUtf8(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  if (typeof TextDecoder !== 'undefined') {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return decodeURIComponent(escape(binary));
}

function toCompactV2Array(safe: WallpaperSettings): (string | number)[] {
  return [
    safe.moodId,
    safe.scapeId,
    safe.animationSpeed,
    safe.snowSpeed,
    safe.glowIntensity,
    safe.mandalaDrift,
    safe.particleDensity,
    safe.horizonHaze,
    safe.ribbonIntensity,
    safe.vignetteDepth,
    safe.soulsCount,
    safe.showSpectrum ? 1 : 0,
    safe.showMandala ? 1 : 0,
    safe.storyEnabled ? 1 : 0,
    safe.storySeconds,
    safe.clockOverlay ? 1 : 0,
  ];
}

/**
 * Encodes a v1, v2, or v3 compact token. v3 carries fieldMode, energyState, and
 * compact bond metadata (never photo data!) in a compact `sb:3:` envelope.
 */
export function encodeCompactSchemaToken(
  settings: WallpaperSettings,
  version: 1 | 2 | 3 = 2,
  bond?: Partial<BondProfile> | Partial<SyncableBondMeta> | null
): string {
  const safe = clampSettings(settings);
  if (version === 1) {
    const legacy = [
      safe.moodId,
      safe.scapeId,
      safe.animationSpeed,
      safe.snowSpeed,
      safe.glowIntensity,
      safe.mandalaDrift,
      safe.soulsCount,
      safe.showSpectrum ? 1 : 0,
      safe.showMandala ? 1 : 0,
      safe.storyEnabled ? 1 : 0,
      safe.storySeconds,
      safe.clockOverlay ? 1 : 0,
    ];
    return utf8ToBase64Url(JSON.stringify(legacy));
  }

  if (version === 2) {
    return utf8ToBase64Url(JSON.stringify(toCompactV2Array(safe)));
  }

  const safeBond = sanitizeBondForSync(bond);
  const envelope: {
    v: 3;
    s: (string | number)[];
    f: string;
    e: string;
    b?: SyncableBondMeta;
  } = {
    v: 3,
    s: toCompactV2Array(safe),
    f: safe.fieldMode,
    e: safe.energyState,
  };
  if (safeBond) {
    envelope.b = safeBond;
  }
  return `sb:3:${utf8ToBase64Url(JSON.stringify(envelope))}`;
}

function decodeArrayToken(parsed: unknown[]): WallpaperSettings | null {
  if (parsed.length >= 16) {
    return clampSettings({
      moodId: parsed[0] as WallpaperSettings['moodId'],
      scapeId: parsed[1] as WallpaperSettings['scapeId'],
      animationSpeed: Number(parsed[2]),
      snowSpeed: Number(parsed[3]),
      glowIntensity: Number(parsed[4]),
      mandalaDrift: Number(parsed[5]),
      particleDensity: Number(parsed[6]),
      horizonHaze: Number(parsed[7]),
      ribbonIntensity: Number(parsed[8]),
      vignetteDepth: Number(parsed[9]),
      soulsCount: Number(parsed[10]),
      showSpectrum: Boolean(parsed[11]),
      showMandala: Boolean(parsed[12]),
      storyEnabled: Boolean(parsed[13]),
      storySeconds: Number(parsed[14]),
      clockOverlay: Boolean(parsed[15]),
    });
  }
  if (parsed.length === 12) {
    return clampSettings({
      moodId: parsed[0] as WallpaperSettings['moodId'],
      scapeId: parsed[1] as WallpaperSettings['scapeId'],
      animationSpeed: Number(parsed[2]),
      snowSpeed: Number(parsed[3]),
      glowIntensity: Number(parsed[4]),
      mandalaDrift: Number(parsed[5]),
      soulsCount: Number(parsed[6]),
      showSpectrum: Boolean(parsed[7]),
      showMandala: Boolean(parsed[8]),
      storyEnabled: Boolean(parsed[9]),
      storySeconds: Number(parsed[10]),
      clockOverlay: Boolean(parsed[11]),
    });
  }
  return null;
}

/**
 * Decodes ANY supported token format (v1, v2, or v3 with optional bond metadata).
 */
export function decodeAnySyncPayload(token: string): DecodedSyncPayload | null {
  try {
    if (!token || token.length > 2048) return null;
    const stripped = token.replace(/^sb:[123]:/i, '').trim();
    const parsed = JSON.parse(base64UrlToUtf8(stripped));

    if (Array.isArray(parsed)) {
      const settings = decodeArrayToken(parsed);
      return settings ? {settings} : null;
    }

    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      // v3 compact envelope: { v: 3, s: [...], f: fieldMode, e: energyState, b?: bond }
      if (Array.isArray(obj.s)) {
        const base = decodeArrayToken(obj.s);
        if (!base) return null;
        const settings = clampSettings({
          ...base,
          fieldMode: obj.f as WallpaperSettings['fieldMode'],
          energyState: obj.e as WallpaperSettings['energyState'],
        });
        const bond = sanitizeBondForSync(
          obj.b as Partial<SyncableBondMeta> | undefined
        );
        return bond ? {settings, bond} : {settings};
      }

      const settings = upgradeAnySchemaToV2(obj);
      const bond = sanitizeBondForSync(
        (obj.b || obj.bond) as Partial<SyncableBondMeta> | undefined
      );
      return bond ? {settings, bond} : {settings};
    }

    return null;
  } catch {
    return null;
  }
}

export function decodeAnySchemaToken(token: string): WallpaperSettings | null {
  const decoded = decodeAnySyncPayload(token);
  return decoded ? decoded.settings : null;
}

export interface SyncCandidateState {
  settings: WallpaperSettings;
  chapters: StoryChapter[];
  bond?: SyncableBondMeta;
  updatedAtMs: number;
  revision?: number;
}

export function resolveSyncConflict(
  localState: SyncCandidateState,
  remoteState: SyncCandidateState
): {winner: 'local' | 'remote'; merged: SyncCandidateState} {
  const localTs = Number.isFinite(localState.updatedAtMs)
    ? localState.updatedAtMs
    : 0;
  const remoteTs = Number.isFinite(remoteState.updatedAtMs)
    ? remoteState.updatedAtMs
    : 0;

  let winner: 'local' | 'remote' = 'remote';
  if (localTs > remoteTs) {
    winner = 'local';
  } else if (localTs === remoteTs) {
    const localRev = localState.revision || 0;
    const remoteRev = remoteState.revision || 0;
    winner = localRev >= remoteRev ? 'local' : 'remote';
  }

  const primary = winner === 'local' ? localState : remoteState;
  const fallback = winner === 'local' ? remoteState : localState;
  const mergedChapters =
    primary.chapters && primary.chapters.length > 0
      ? reindexChapters(sortChapters(primary.chapters))
      : reindexChapters(sortChapters(fallback.chapters || []));

  return {
    winner,
    merged: {
      settings: clampSettings(primary.settings),
      chapters: mergedChapters,
      bond: primary.bond ?? fallback.bond,
      updatedAtMs: Math.max(localTs, remoteTs),
      revision: Math.max(localState.revision || 0, remoteState.revision || 0),
    },
  };
}

export function computeRetryDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(6, Math.round(attempt)));
  return Math.min(15000, 1500 * Math.pow(2, safeAttempt));
}

export function safeParseOfflineQueue(
  raw: string | null | undefined
): OfflineQueueRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const settings = upgradeAnySchemaToV2(parsed.settings || parsed);
    const bond = sanitizeBondForSync(parsed.bond);
    const chapters = Array.isArray(parsed.chapters)
      ? reindexChapters(
          sortChapters(
            parsed.chapters.filter(
              (c: unknown): c is StoryChapter =>
                Boolean(c) &&
                typeof c === 'object' &&
                typeof (c as StoryChapter).title === 'string' &&
                typeof (c as StoryChapter).text === 'string'
            )
          )
        )
      : [];
    return {
      version: 2,
      settings,
      chapters,
      ...(bond ? {bond} : {}),
      updatedAtMs:
        typeof parsed.updatedAtMs === 'number' && Number.isFinite(parsed.updatedAtMs)
          ? parsed.updatedAtMs
          : 0,
      revision:
        typeof parsed.revision === 'number' && Number.isFinite(parsed.revision)
          ? Math.max(0, Math.round(parsed.revision))
          : 0,
      pendingPush: Boolean(parsed.pendingPush),
    };
  } catch {
    return null;
  }
}
