import {useCallback, useEffect, useRef, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {auth} from '../lib/firebase';
import {
  fetchSharedPreset,
  publishSharedPreset,
  pullPersonalSync,
  pushPersonalSync,
  signInWithGoogle,
  signOutAccount,
  subscribePersonalSync,
} from '../services/syncService';
import type {StoryChapter, WallpaperSettings} from '../types/wallpaper';
import {
  buildShareUrl,
  buildSyncablePayload,
  fingerprintSyncPayload,
  normalizeShareCode,
} from '../utils/syncLogic';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface UseCloudSyncOptions {
  settings: WallpaperSettings;
  chapters: StoryChapter[];
  onApplyRemote: (
    settings: Partial<WallpaperSettings>,
    chapters: StoryChapter[]
  ) => void;
}

export function useCloudSync({
  settings,
  chapters,
  onApplyRemote,
}: UseCloudSyncOptions) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastDeviceLabel, setLastDeviceLabel] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [busyShare, setBusyShare] = useState(false);

  const lastFingerprintRef = useRef<string>('');
  const suppressNextPushRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const didCheckUrlRef = useRef<boolean>(false);
  const settingsRef = useRef(settings);
  const chaptersRef = useRef(chapters);

  useEffect(() => {
    settingsRef.current = settings;
    chaptersRef.current = chapters;
  }, [settings, chapters]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSyncStatus('local');
        setLastSyncedAt(null);
        setLastDeviceLabel(null);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to live cross-device updates once signed in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;
    setSyncStatus('syncing');
    setSyncError(null);

    const unsubscribe = subscribePersonalSync(
      uid,
      (record) => {
        const mergedSettings = {...settingsRef.current, ...record.settings};
        const nextChapters =
          record.chapters.length > 0 ? record.chapters : chaptersRef.current;
        const fp = fingerprintSyncPayload(
          buildSyncablePayload(mergedSettings, nextChapters)
        );
        lastFingerprintRef.current = fp;
        suppressNextPushRef.current = true;
        onApplyRemote(record.settings, record.chapters);
        setLastSyncedAt(record.updatedAtMs ?? Date.now());
        setLastDeviceLabel(record.deviceLabel ?? null);
        setSyncStatus('synced');
      },
      () => {
        setSyncStatus('error');
        setSyncError('Unable to reach cloud sync right now.');
      }
    );

    return unsubscribe;
  }, [authReady, uid, onApplyRemote]);

  // Debounced auto-sync push when local wallpaper state changes while signed in
  useEffect(() => {
    if (!authReady || !uid) return;

    const payload = buildSyncablePayload(settings, chapters);
    const fp = fingerprintSyncPayload(payload);

    if (suppressNextPushRef.current) {
      suppressNextPushRef.current = false;
      lastFingerprintRef.current = fp;
      return;
    }

    if (fp === lastFingerprintRef.current) return;

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      setSyncStatus('syncing');
      pushPersonalSync(uid, settingsRef.current, chaptersRef.current)
        .then(() => {
          lastFingerprintRef.current = fp;
          setLastSyncedAt(Date.now());
          setSyncStatus('synced');
          setSyncError(null);
        })
        .catch(() => {
          setSyncStatus('error');
          setSyncError('Could not save latest changes to cloud.');
        });
    }, 1400);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [authReady, uid, settings, chapters]);

  // Check ?sync=CODE in URL on load (works on Android & iOS even before sign-in)
  useEffect(() => {
    if (didCheckUrlRef.current || typeof window === 'undefined') return;
    didCheckUrlRef.current = true;

    const param = new URLSearchParams(window.location.search).get('sync');
    if (!param) return;

    const clean = normalizeShareCode(param);
    if (clean.length < 6) return;

    fetchSharedPreset(clean)
      .then((preset) => {
        if (!preset) {
          setSyncError(`Shared preset "${clean}" was not found.`);
          return;
        }
        suppressNextPushRef.current = true;
        onApplyRemote(preset.settings, preset.chapters);
        setSyncMessage(`Loaded shared wallpaper "${preset.label}" (${preset.code}).`);
      })
      .catch(() => {
        setSyncError('Could not load the shared wallpaper link.');
      });
  }, [onApplyRemote]);

  const handleSignIn = useCallback(async () => {
    setSyncError(null);
    setSyncMessage(null);
    try {
      await signInWithGoogle();
    } catch {
      setSyncError('Sign-in was cancelled or blocked. Local mode stays active.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setSyncError(null);
    setSyncMessage(null);
    await signOutAccount();
  }, []);

  const handlePushNow = useCallback(async () => {
    if (!uid) return;
    setSyncError(null);
    setSyncMessage(null);
    setSyncStatus('syncing');
    try {
      await pushPersonalSync(uid, settingsRef.current, chaptersRef.current);
      lastFingerprintRef.current = fingerprintSyncPayload(
        buildSyncablePayload(settingsRef.current, chaptersRef.current)
      );
      setLastSyncedAt(Date.now());
      setSyncStatus('synced');
      setSyncMessage('Synced this device to the cloud.');
    } catch {
      setSyncStatus('error');
      setSyncError('Unable to push wallpaper state right now.');
    }
  }, [uid]);

  const handlePullNow = useCallback(async () => {
    if (!uid) return;
    setSyncError(null);
    setSyncMessage(null);
    setSyncStatus('syncing');
    try {
      const record = await pullPersonalSync(uid);
      if (!record) {
        setSyncStatus('synced');
        setSyncMessage('No cloud state saved yet. Push this device first.');
        return;
      }
      suppressNextPushRef.current = true;
      onApplyRemote(record.settings, record.chapters);
      setLastSyncedAt(record.updatedAtMs ?? Date.now());
      setLastDeviceLabel(record.deviceLabel ?? null);
      setSyncStatus('synced');
      setSyncMessage('Pulled latest wallpaper state from the cloud.');
    } catch {
      setSyncStatus('error');
      setSyncError('Unable to pull latest state right now.');
    }
  }, [uid, onApplyRemote]);

  const handleCreateSharePreset = useCallback(
    async (label: string) => {
      if (!uid) {
        setSyncError('Sign in with Google to create a shareable sync code.');
        return null;
      }
      setSyncError(null);
      setSyncMessage(null);
      setBusyShare(true);
      try {
        const code = await publishSharedPreset(
          uid,
          label,
          settingsRef.current,
          chaptersRef.current
        );
        const url = buildShareUrl(window.location.origin, code);
        setShareCode(code);
        setShareUrl(url);
        setSyncMessage(`Share code ${code} is ready for Android & iOS.`);
        return {code, url};
      } catch {
        setSyncError('Could not publish shareable preset.');
        return null;
      } finally {
        setBusyShare(false);
      }
    },
    [uid]
  );

  const handleApplyShareCode = useCallback(
    async (rawCode: string) => {
      setSyncError(null);
      setSyncMessage(null);
      setBusyShare(true);
      try {
        const preset = await fetchSharedPreset(rawCode);
        if (!preset) {
          setSyncError(`No preset found for code "${normalizeShareCode(rawCode)}".`);
          return false;
        }
        suppressNextPushRef.current = true;
        onApplyRemote(preset.settings, preset.chapters);
        setSyncMessage(`Applied "${preset.label}" (${preset.code}).`);
        return true;
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Unable to load share code.'
        );
        return false;
      } finally {
        setBusyShare(false);
      }
    },
    [onApplyRemote]
  );

  return {
    authReady,
    user,
    syncStatus,
    lastSyncedAt,
    lastDeviceLabel,
    syncMessage,
    syncError,
    shareCode,
    shareUrl,
    busyShare,
    signIn: handleSignIn,
    signOut: handleSignOut,
    pushNow: handlePushNow,
    pullNow: handlePullNow,
    createSharePreset: handleCreateSharePreset,
    applyShareCode: handleApplyShareCode,
  };
}
