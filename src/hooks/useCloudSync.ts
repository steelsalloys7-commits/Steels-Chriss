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
import type {
  BondProfile,
  StoryChapter,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  ENERGY_STATE_MAP,
  FIELD_MODE_MAP,
} from '../utils/bondLogic';
import {
  copyTextSafely,
  extractSyncFromWindowLocation,
  parseSyncInput,
  shareOrCopyLink,
} from '../utils/platformLinks';
import {loadOfflineQueue, saveOfflineQueue} from '../utils/storage';
import {
  buildInstantSyncUrl,
  buildShareUrl,
  buildSyncablePayload,
  decodeInstantSyncPayload,
  fingerprintSyncPayload,
  normalizeShareCode,
} from '../utils/syncLogic';
import {
  computeRetryDelayMs,
  resolveSyncConflict,
  sanitizeBondForSync,
  type SyncableBondMeta,
} from '../utils/syncSchema';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface UseCloudSyncOptions {
  settings: WallpaperSettings;
  chapters: StoryChapter[];
  activeBond: BondProfile;
  onApplyRemote: (
    settings: Partial<WallpaperSettings>,
    chapters: StoryChapter[],
    bond?: SyncableBondMeta
  ) => void;
}

export function useCloudSync({
  settings,
  chapters,
  activeBond,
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
  const [instantUrl, setInstantUrl] = useState<string | null>(null);
  const [busyShare, setBusyShare] = useState(false);
  const [pendingSync, setPendingSync] = useState<boolean>(() => {
    const q = loadOfflineQueue();
    return Boolean(q && q.pendingPush);
  });

  const lastFingerprintRef = useRef<string>('');
  const suppressNextPushRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef<number>(0);
  const didCheckUrlRef = useRef<boolean>(false);
  const didInitialQueueFlushRef = useRef<boolean>(false);

  const initialQueue = loadOfflineQueue();
  const localUpdatedAtRef = useRef<number>(initialQueue?.updatedAtMs || 0);
  const localRevisionRef = useRef<number>(initialQueue?.revision || 0);
  const settingsRef = useRef(settings);
  const chaptersRef = useRef(chapters);
  const bondRef = useRef(activeBond);

  useEffect(() => {
    settingsRef.current = settings;
    chaptersRef.current = chapters;
    bondRef.current = activeBond;
  }, [settings, chapters, activeBond]);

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

  const uid = user?.uid ?? null;

  const flushQueueToCloud = useCallback(async (targetUid: string) => {
    const currentSettings = settingsRef.current;
    const currentChapters = chaptersRef.current;
    const currentBond = bondRef.current;
    const fp = fingerprintSyncPayload(
      buildSyncablePayload(currentSettings, currentChapters, currentBond)
    );

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setPendingSync(true);
      return;
    }

    setSyncStatus('syncing');
    try {
      await pushPersonalSync(
        targetUid,
        currentSettings,
        currentChapters,
        currentBond
      );
      lastFingerprintRef.current = fp;
      retryAttemptRef.current = 0;
      const now = Date.now();
      localUpdatedAtRef.current = now;
      saveOfflineQueue({
        version: 2,
        settings: currentSettings,
        chapters: currentChapters,
        bond: sanitizeBondForSync(currentBond) ?? undefined,
        updatedAtMs: now,
        revision: localRevisionRef.current,
        pendingPush: false,
      });
      setPendingSync(false);
      setLastSyncedAt(now);
      setSyncStatus('synced');
      setSyncError(null);
    } catch {
      setSyncStatus('error');
      setPendingSync(true);
      setSyncError('Saved offline — will retry syncing automatically.');
      const delay = computeRetryDelayMs(retryAttemptRef.current);
      retryAttemptRef.current += 1;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      retryTimerRef.current = window.setTimeout(() => {
        if (auth.currentUser?.uid) {
          void flushQueueToCloud(auth.currentUser.uid);
        }
      }, delay);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !uid) return;
    setSyncStatus('syncing');
    setSyncError(null);

    const unsubscribe = subscribePersonalSync(
      uid,
      (record) => {
        const remoteSettings = {...settingsRef.current, ...record.settings};
        const remoteChapters =
          record.chapters.length > 0 ? record.chapters : chaptersRef.current;
        const remoteTs = record.updatedAtMs ?? 0;

        const queued = loadOfflineQueue();
        if (queued && queued.pendingPush) {
          const {winner} = resolveSyncConflict(
            {
              settings: settingsRef.current,
              chapters: chaptersRef.current,
              bond: sanitizeBondForSync(bondRef.current) ?? undefined,
              updatedAtMs: localUpdatedAtRef.current,
              revision: localRevisionRef.current,
            },
            {
              settings: remoteSettings,
              chapters: remoteChapters,
              bond: record.bond,
              updatedAtMs: remoteTs,
              revision: 0,
            }
          );
          if (winner === 'local') {
            void flushQueueToCloud(uid);
            return;
          }
        }

        const fp = fingerprintSyncPayload(
          buildSyncablePayload(
            remoteSettings,
            remoteChapters,
            record.bond ?? bondRef.current
          )
        );
        lastFingerprintRef.current = fp;
        suppressNextPushRef.current = true;
        localUpdatedAtRef.current = Math.max(localUpdatedAtRef.current, remoteTs);
        saveOfflineQueue({
          version: 2,
          settings: remoteSettings,
          chapters: remoteChapters,
          bond: record.bond ?? sanitizeBondForSync(bondRef.current) ?? undefined,
          updatedAtMs: localUpdatedAtRef.current,
          revision: localRevisionRef.current,
          pendingPush: false,
        });
        setPendingSync(false);
        onApplyRemote(record.settings, record.chapters, record.bond);
        setLastSyncedAt(record.updatedAtMs ?? Date.now());
        setLastDeviceLabel(record.deviceLabel ?? null);
        setSyncStatus('synced');
      },
      () => {
        setSyncStatus('error');
        setSyncError('Offline mode active — changes stay saved safely here.');
      }
    );

    return unsubscribe;
  }, [authReady, uid, onApplyRemote, flushQueueToCloud]);

  useEffect(() => {
    if (!authReady || !uid) return;

    if (!didInitialQueueFlushRef.current) {
      didInitialQueueFlushRef.current = true;
      const queued = loadOfflineQueue();
      if (queued && queued.pendingPush) {
        void flushQueueToCloud(uid);
      }
    }

    const handleReconnect = () => {
      const queued = loadOfflineQueue();
      if (queued && queued.pendingPush) {
        void flushQueueToCloud(uid);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleReconnect();
      }
    };

    window.addEventListener('online', handleReconnect);
    window.addEventListener('focus', handleReconnect);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleReconnect);
      window.removeEventListener('focus', handleReconnect);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authReady, uid, flushQueueToCloud]);

  useEffect(() => {
    const payload = buildSyncablePayload(settings, chapters, activeBond);
    const fp = fingerprintSyncPayload(payload);

    if (suppressNextPushRef.current) {
      suppressNextPushRef.current = false;
      lastFingerprintRef.current = fp;
      return;
    }

    if (fp === lastFingerprintRef.current) return;

    const now = Date.now();
    localUpdatedAtRef.current = now;
    localRevisionRef.current += 1;

    saveOfflineQueue({
      version: 2,
      settings,
      chapters,
      bond: payload.bond,
      updatedAtMs: now,
      revision: localRevisionRef.current,
      pendingPush: true,
    });

    if (!authReady || !uid) {
      lastFingerprintRef.current = fp;
      return;
    }

    setPendingSync(true);

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      void flushQueueToCloud(uid);
    }, 1200);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [authReady, uid, settings, chapters, activeBond, flushQueueToCloud]);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (didCheckUrlRef.current || typeof window === 'undefined') return;
    didCheckUrlRef.current = true;

    const parsed = extractSyncFromWindowLocation();
    if (!parsed) return;

    if (parsed.kind === 'instant') {
      const decoded = decodeInstantSyncPayload(parsed.value);
      if (decoded) {
        suppressNextPushRef.current = true;
        onApplyRemote(decoded.settings, [], decoded.bond);
        setSyncMessage(
          decoded.bond
            ? `Loaded "${decoded.bond.title}".`
            : 'Loaded shared wallpaper look.'
        );
        return;
      }
      setSyncError('Shared instant link could not be read.');
      return;
    }

    if (parsed.kind === 'code') {
      fetchSharedPreset(parsed.value)
        .then((preset) => {
          if (!preset) {
            setSyncError(`Shared preset "${parsed.value}" was not found.`);
            return;
          }
          suppressNextPushRef.current = true;
          onApplyRemote(preset.settings, preset.chapters, preset.bond);
          setSyncMessage(
            `Loaded shared wallpaper "${preset.label}" (${preset.code}).`
          );
        })
        .catch(() => {
          setSyncError('Could not load the shared wallpaper link.');
        });
    }
  }, [onApplyRemote]);

  const handleSignIn = useCallback(async () => {
    setSyncError(null);
    setSyncMessage(null);
    try {
      await signInWithGoogle();
    } catch {
      setSyncError(
        'Sign-in popup was blocked in this browser. Use Instant Link or paste a Share Link anytime.'
      );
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
    await flushQueueToCloud(uid);
    setSyncMessage('Synced this device to the cloud.');
  }, [uid, flushQueueToCloud]);

  const handlePullNow = useCallback(async () => {
    if (!uid) return;
    setSyncError(null);
    setSyncMessage(null);
    setSyncStatus('syncing');
    try {
      const record = await pullPersonalSync(uid);
      if (!record) {
        setSyncStatus('synced');
        setSyncMessage('No cloud state saved yet. Tap Sync Now first.');
        return;
      }
      suppressNextPushRef.current = true;
      localUpdatedAtRef.current = record.updatedAtMs ?? Date.now();
      onApplyRemote(record.settings, record.chapters, record.bond);
      setPendingSync(false);
      setLastSyncedAt(record.updatedAtMs ?? Date.now());
      setLastDeviceLabel(record.deviceLabel ?? null);
      setSyncStatus('synced');
      setSyncMessage('Pulled latest wallpaper state.');
    } catch {
      setSyncStatus('error');
      setSyncError('Unable to reach cloud sync right now.');
    }
  }, [uid, onApplyRemote]);

  const handleCreateSharePreset = useCallback(
    async (label: string) => {
      if (!uid) {
        setSyncError('Connect Google sync to create a cloud code.');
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
          chaptersRef.current,
          bondRef.current
        );
        const url = buildShareUrl(window.location.origin, code);
        setShareCode(code);
        setShareUrl(url);
        setSyncMessage(`Share code ${code} is ready.`);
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
          setSyncError(
            `No preset found for code "${normalizeShareCode(rawCode)}".`
          );
          return false;
        }
        suppressNextPushRef.current = true;
        onApplyRemote(preset.settings, preset.chapters, preset.bond);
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

  const handleApplySyncInput = useCallback(
    async (rawInput: string) => {
      setSyncError(null);
      setSyncMessage(null);
      const parsed = parseSyncInput(rawInput);
      if (parsed.kind === 'instant') {
        const decoded = decodeInstantSyncPayload(parsed.value);
        if (!decoded) {
          setSyncError('That sync link could not be decoded.');
          return false;
        }
        suppressNextPushRef.current = true;
        onApplyRemote(decoded.settings, [], decoded.bond);
        setSyncMessage(
          decoded.bond
            ? `Loaded "${decoded.bond.title}".`
            : 'Loaded shared wallpaper look.'
        );
        return true;
      }
      if (parsed.kind === 'code') {
        return handleApplyShareCode(parsed.value);
      }
      setSyncError('Paste a Solstice share link or a 6–32 character code.');
      return false;
    },
    [onApplyRemote, handleApplyShareCode]
  );

  const handleCopyInstantLink = useCallback(async () => {
    setSyncError(null);
    const url = buildInstantSyncUrl(
      window.location.origin,
      settingsRef.current,
      bondRef.current
    );
    setInstantUrl(url);
    const copied = await copyTextSafely(url);
    setSyncMessage(
      copied
        ? 'Instant link copied — open on your other phone.'
        : 'Link ready below — tap and hold to copy.'
    );
    return {url, copied};
  }, []);

  const handleShareInstantLink = useCallback(async () => {
    setSyncError(null);
    const url = buildInstantSyncUrl(
      window.location.origin,
      settingsRef.current,
      bondRef.current
    );
    setInstantUrl(url);
    const outcome = await shareOrCopyLink(
      'Solstice Bonds Wallpaper',
      'Open this link on Android or iOS to load my live bond wallpaper.',
      url
    );
    if (outcome === 'copied') {
      setSyncMessage('Instant link copied — paste it into any chat.');
    } else if (outcome === 'fallback') {
      setSyncMessage('Link ready below — tap and hold to copy.');
    }
    return {url, outcome};
  }, []);

  const handleQuickShare = useCallback(async () => {
    if (!uid) {
      setSyncError('Connect Google sync to create a cloud code.');
      return null;
    }
    const current = settingsRef.current;
    const fieldName = FIELD_MODE_MAP[current.fieldMode]?.name ?? 'Field';
    const energyName = ENERGY_STATE_MAP[current.energyState]?.name ?? 'Harmony';
    const autoLabel = `${bondRef.current.title || fieldName} · ${energyName}`.slice(
      0,
      48
    );

    setSyncError(null);
    setSyncMessage(null);
    setBusyShare(true);
    try {
      const code = await publishSharedPreset(
        uid,
        autoLabel,
        current,
        chaptersRef.current,
        bondRef.current
      );
      const url = buildShareUrl(window.location.origin, code);
      setShareCode(code);
      setShareUrl(url);
      const copied = await copyTextSafely(url);
      setSyncMessage(
        copied
          ? `Share link copied (${code}).`
          : `Share code ${code} is ready.`
      );
      return {code, url, copied};
    } catch {
      setSyncError('Could not publish share code.');
      return null;
    } finally {
      setBusyShare(false);
    }
  }, [uid]);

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
    instantUrl,
    busyShare,
    pendingSync,
    signIn: handleSignIn,
    signOut: handleSignOut,
    pushNow: handlePushNow,
    pullNow: handlePullNow,
    createSharePreset: handleCreateSharePreset,
    quickShare: handleQuickShare,
    copyInstantLink: handleCopyInstantLink,
    shareInstantLink: handleShareInstantLink,
    applyShareCode: handleApplyShareCode,
    applySyncInput: handleApplySyncInput,
  };
}
