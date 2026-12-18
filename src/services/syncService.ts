import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {signInWithPopup, signOut} from 'firebase/auth';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import type {StoryChapter, WallpaperSettings} from '../types/wallpaper';
import {
  buildSyncablePayload,
  detectDeviceLabel,
  generateShareCode,
  isValidShareCodeFormat,
  normalizeShareCode,
} from '../utils/syncLogic';
import {clampSettings} from '../utils/wallpaperMath';

export interface SyncedWallpaperRecord {
  settings: Partial<WallpaperSettings>;
  chapters: StoryChapter[];
  deviceLabel?: string;
  updatedAtMs?: number;
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(auth, googleProvider);
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function getPersonalSyncPath(uid: string): string {
  return `users/${uid}/wallpaperSync/current`;
}

export function subscribePersonalSync(
  uid: string,
  onRemoteUpdate: (record: SyncedWallpaperRecord) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = getPersonalSyncPath(uid);
  const docRef = doc(db, 'users', uid, 'wallpaperSync', 'current');
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      const updatedAtMs =
        data.updatedAt && typeof data.updatedAt.toMillis === 'function'
          ? (data.updatedAt.toMillis() as number)
          : undefined;
      onRemoteUpdate({
        settings: clampSettings({
          moodId: data.moodId,
          scapeId: data.scapeId,
          animationSpeed: data.animationSpeed,
          snowSpeed: data.snowSpeed,
          glowIntensity: data.glowIntensity,
          mandalaDrift: data.mandalaDrift,
          soulsCount: data.soulsCount,
          showSpectrum: data.showSpectrum,
          showMandala: data.showMandala,
          storyEnabled: data.storyEnabled,
          storySeconds: data.storySeconds,
          clockOverlay: data.clockOverlay,
        }),
        chapters: Array.isArray(data.chapters) ? data.chapters : [],
        deviceLabel: typeof data.deviceLabel === 'string' ? data.deviceLabel : undefined,
        updatedAtMs,
      });
    },
    (error) => {
      onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged via handleFirestoreError; surfaced gracefully via onError
      }
    }
  );
}

export async function pushPersonalSync(
  uid: string,
  settings: WallpaperSettings,
  chapters: StoryChapter[]
): Promise<void> {
  const path = getPersonalSyncPath(uid);
  const docRef = doc(db, 'users', uid, 'wallpaperSync', 'current');
  const payload = buildSyncablePayload(settings, chapters);
  const deviceLabel = detectDeviceLabel(
    typeof navigator !== 'undefined' ? navigator.userAgent : ''
  );

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await setDoc(
        docRef,
        {
          ownerId: uid,
          ...payload,
          deviceLabel,
          createdAt: existingSnap.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        {merge: false}
      );
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...payload,
        deviceLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pullPersonalSync(
  uid: string
): Promise<SyncedWallpaperRecord | null> {
  const path = getPersonalSyncPath(uid);
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'wallpaperSync', 'current'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      settings: clampSettings({
        moodId: data.moodId,
        scapeId: data.scapeId,
        animationSpeed: data.animationSpeed,
        snowSpeed: data.snowSpeed,
        glowIntensity: data.glowIntensity,
        mandalaDrift: data.mandalaDrift,
        soulsCount: data.soulsCount,
        showSpectrum: data.showSpectrum,
        showMandala: data.showMandala,
        storyEnabled: data.storyEnabled,
        storySeconds: data.storySeconds,
        clockOverlay: data.clockOverlay,
      }),
      chapters: Array.isArray(data.chapters) ? data.chapters : [],
      deviceLabel: typeof data.deviceLabel === 'string' ? data.deviceLabel : undefined,
      updatedAtMs:
        data.updatedAt && typeof data.updatedAt.toMillis === 'function'
          ? (data.updatedAt.toMillis() as number)
          : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function publishSharedPreset(
  uid: string,
  label: string,
  settings: WallpaperSettings,
  chapters: StoryChapter[]
): Promise<string> {
  const shareCode = generateShareCode(8);
  const path = `sharedPresets/${shareCode}`;
  const payload = buildSyncablePayload(settings, chapters);
  const safeLabel = label.trim().slice(0, 48) || 'Solstice Wallpaper';

  try {
    await setDoc(doc(db, 'sharedPresets', shareCode), {
      ownerId: uid,
      label: safeLabel,
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return shareCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSharedPreset(
  rawCode: string
): Promise<(SyncedWallpaperRecord & {label: string; code: string}) | null> {
  const code = normalizeShareCode(rawCode);
  if (!isValidShareCodeFormat(code)) {
    throw new Error('Share codes must be 6–32 letters or numbers.');
  }
  const path = `sharedPresets/${code}`;
  try {
    const snap = await getDoc(doc(db, 'sharedPresets', code));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      code,
      label: typeof data.label === 'string' ? data.label : 'Shared Preset',
      settings: clampSettings({
        moodId: data.moodId,
        scapeId: data.scapeId,
        animationSpeed: data.animationSpeed,
        snowSpeed: data.snowSpeed,
        glowIntensity: data.glowIntensity,
        mandalaDrift: data.mandalaDrift,
        soulsCount: data.soulsCount,
        showSpectrum: data.showSpectrum,
        showMandala: data.showMandala,
        storyEnabled: data.storyEnabled,
        storySeconds: data.storySeconds,
        clockOverlay: data.clockOverlay,
      }),
      chapters: Array.isArray(data.chapters) ? data.chapters : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
