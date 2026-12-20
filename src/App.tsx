import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BookOpen,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Heart,
  Sliders,
  WifiOff,
} from 'lucide-react';
import {StoryOverlay} from './components/StoryOverlay';
import {StudioDrawer, type StudioTabId} from './components/StudioDrawer';
import {WallpaperCanvas} from './components/WallpaperCanvas';
import {useAudioReactive} from './hooks/useAudioReactive';
import {useCloudSync} from './hooks/useCloudSync';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import type {
  BondProfile,
  StoryChapter,
  WallpaperSettings,
} from './types/wallpaper';
import {
  clampBondProfile,
  createNewBondProfile,
  DEFAULT_BOND_PROFILE,
  ENERGY_STATE_MAP,
  formatBondDateLabel,
  MAX_BOND_PROFILES,
} from './utils/bondLogic';
import {
  deleteLocalEmblem,
  loadLocalEmblem,
  saveLocalEmblem,
} from './utils/emblemStore';
import {
  loadActiveBondId,
  loadBondProfiles,
  loadChapters,
  loadSettings,
  saveActiveBondId,
  saveBondProfiles,
  saveChapters,
  saveSettings,
} from './utils/storage';
import type {SyncableBondMeta} from './utils/syncSchema';
import {
  advanceChapterIndex,
  clampSettings,
  moveChapter,
  reindexChapters,
} from './utils/wallpaperMath';
import {
  DEFAULT_CHAPTERS,
  DEFAULT_SETTINGS,
  MOOD_PRESETS,
} from './utils/wallpaperPresets';

export default function App() {
  const [settings, setSettings] = useState<WallpaperSettings>(() =>
    loadSettings()
  );
  const [bondProfiles, setBondProfiles] = useState<BondProfile[]>(() =>
    loadBondProfiles()
  );
  const [activeBondId, setActiveBondId] = useState<string>(() =>
    loadActiveBondId(loadBondProfiles())
  );
  const [emblemDataUrl, setEmblemDataUrl] = useState<string | null>(null);
  const [chapters, setChapters] = useState<StoryChapter[]>(() =>
    loadChapters()
  );
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTabId>('atmosphere');
  const [zenMode, setZenMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });

  const activeBond = useMemo<BondProfile>(() => {
    return (
      bondProfiles.find((p) => p.id === activeBondId) ??
      bondProfiles[0] ??
      DEFAULT_BOND_PROFILE
    );
  }, [bondProfiles, activeBondId]);

  // Load private on-device emblem photo whenever active profile changes
  useEffect(() => {
    let cancelled = false;
    loadLocalEmblem(activeBond.id)
      .then((data) => {
        if (!cancelled) {
          setEmblemDataUrl(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEmblemDataUrl(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeBond.id]);

  const isOnline = useOnlineStatus();
  const {binsRef, activeRef, isListening, micError} = useAudioReactive(
    settings.audioReactive
  );

  const handleApplyRemote = useCallback(
    (
      remoteSettings: Partial<WallpaperSettings>,
      remoteChapters: StoryChapter[],
      remoteBond?: SyncableBondMeta
    ) => {
      setSettings((prev) => clampSettings({...prev, ...remoteSettings}));
      if (remoteChapters.length > 0) {
        setChapters(reindexChapters(remoteChapters));
        setActiveChapterIndex(0);
      }
      if (remoteBond) {
        setBondProfiles((prev) =>
          prev.map((p, idx) => {
            const isTarget = p.id === activeBondId || (idx === 0 && !prev.some((x) => x.id === activeBondId));
            if (!isTarget) return p;
            return clampBondProfile({
              ...p,
              title: remoteBond.title,
              date: remoteBond.date,
              vow: remoteBond.vow,
              // Never overwrite a local photo if this device has one already unless user picks otherwise
              emblemMode:
                p.emblemMode === 'photo' ? 'photo' : remoteBond.emblemMode,
              interests: remoteBond.interests,
              souls: remoteBond.souls.map((s, sIdx) => ({
                id: `soul-${sIdx + 1}`,
                label: s.label,
                color: s.color,
              })),
              updatedAtMs: Date.now(),
            });
          })
        );
      }
    },
    [activeBondId]
  );

  const cloudSync = useCloudSync({
    settings,
    chapters,
    activeBond,
    onApplyRemote: handleApplyRemote,
  });

  const currentMood = MOOD_PRESETS[settings.moodId];
  const currentEnergy = ENERGY_STATE_MAP[settings.energyState];
  const accentHex = activeBond.souls[0]?.color ?? currentMood.accentHex;
  const bondDateLabel = formatBondDateLabel(activeBond.date);

  useEffect(() => {
    saveSettings(settings);
    document.body.dataset.mood = settings.moodId;
    document.body.dataset.scape = settings.scapeId;
    document.body.dataset.field = settings.fieldMode;
    document.body.dataset.energy = settings.energyState;
    document.body.dataset.speed = settings.animationSpeed.toFixed(1);
    document.body.dataset.density = settings.particleDensity.toFixed(1);
    document.body.dataset.haze = settings.horizonHaze.toFixed(2);
    document.body.dataset.ribbons = settings.ribbonIntensity.toFixed(2);
    document.body.dataset.vignette = settings.vignetteDepth.toFixed(2);
    document.body.dataset.zen = zenMode ? 'true' : 'false';
  }, [settings, zenMode]);

  useEffect(() => {
    saveBondProfiles(bondProfiles);
    document.body.dataset.bond = activeBond.title;
    document.body.dataset.souls = String(activeBond.souls.length);
    document.body.dataset.emblem = activeBond.emblemMode;
  }, [bondProfiles, activeBond]);

  useEffect(() => {
    saveActiveBondId(activeBondId);
  }, [activeBondId]);

  useEffect(() => {
    saveChapters(chapters);
    if (activeChapterIndex >= chapters.length && chapters.length > 0) {
      setActiveChapterIndex(0);
    }
  }, [chapters, activeChapterIndex]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<WallpaperSettings>) => {
      setSettings((prev) => clampSettings({...prev, ...patch}));
      if (patch.fieldMode || patch.energyState) {
        setBondProfiles((prev) =>
          prev.map((p) =>
            p.id === activeBondId
              ? {
                  ...p,
                  ...(patch.fieldMode ? {fieldMode: patch.fieldMode} : {}),
                  ...(patch.energyState ? {energyState: patch.energyState} : {}),
                  updatedAtMs: Date.now(),
                }
              : p
          )
        );
      }
    },
    [activeBondId]
  );

  const handleResetSettings = useCallback(() => {
    setSettings({...DEFAULT_SETTINGS});
  }, []);

  const handleSelectBondProfile = useCallback(
    (id: string) => {
      const target = bondProfiles.find((p) => p.id === id);
      if (!target) return;
      setActiveBondId(target.id);
      const linkedEnergy = ENERGY_STATE_MAP[target.energyState];
      setSettings((prev) =>
        clampSettings({
          ...prev,
          fieldMode: target.fieldMode,
          energyState: target.energyState,
          moodId: linkedEnergy.linkedMoodId,
          soulsCount: target.souls.length,
        })
      );
    },
    [bondProfiles]
  );

  const handleCreateBondProfile = useCallback(() => {
    if (bondProfiles.length >= MAX_BOND_PROFILES) return;
    const created = createNewBondProfile();
    setBondProfiles((prev) => [...prev, created]);
    setActiveBondId(created.id);
    setSettings((prev) =>
      clampSettings({
        ...prev,
        fieldMode: created.fieldMode,
        energyState: created.energyState,
        moodId: ENERGY_STATE_MAP[created.energyState].linkedMoodId,
        soulsCount: created.souls.length,
      })
    );
  }, [bondProfiles.length]);

  const handleDuplicateBondProfile = useCallback(() => {
    if (bondProfiles.length >= MAX_BOND_PROFILES) return;
    const copy = createNewBondProfile(activeBond);
    setBondProfiles((prev) => [...prev, copy]);
    setActiveBondId(copy.id);
  }, [activeBond, bondProfiles.length]);

  const handleDeleteBondProfile = useCallback(
    (id: string) => {
      if (bondProfiles.length <= 1) return;
      void deleteLocalEmblem(id);
      const remaining = bondProfiles.filter((p) => p.id !== id);
      setBondProfiles(remaining);
      if (activeBondId === id && remaining[0]) {
        setActiveBondId(remaining[0].id);
      }
    },
    [activeBondId, bondProfiles]
  );

  const handleUpdateBond = useCallback(
    (patch: Partial<BondProfile>) => {
      setBondProfiles((prev) =>
        prev.map((p) => {
          if (p.id !== activeBondId) return p;
          const next = clampBondProfile(
            {...p, ...patch, updatedAtMs: Date.now()},
            p.id
          );
          if (patch.souls) {
            setSettings((s) =>
              clampSettings({...s, soulsCount: next.souls.length})
            );
          }
          return next;
        })
      );
    },
    [activeBondId]
  );

  const handleSaveEmblem = useCallback(
    async (dataUrl: string) => {
      await saveLocalEmblem(activeBond.id, dataUrl);
      setEmblemDataUrl(dataUrl);
    },
    [activeBond.id]
  );

  const handleRemoveEmblem = useCallback(async () => {
    await deleteLocalEmblem(activeBond.id);
    setEmblemDataUrl(null);
    handleUpdateBond({emblemMode: 'geometry'});
  }, [activeBond.id, handleUpdateBond]);

  const handleAdvanceChapter = useCallback(
    (delta: 1 | -1) => {
      setActiveChapterIndex((prev) =>
        advanceChapterIndex(prev, chapters.length, delta)
      );
    },
    [chapters.length]
  );

  const handleAddChapter = useCallback(
    (title: string, text: string, link: string) => {
      setChapters((prev) => {
        const next: StoryChapter[] = [
          ...prev,
          {
            id: `ch-${Date.now()}`,
            order: prev.length + 1,
            title,
            text,
            link,
          },
        ];
        setActiveChapterIndex(next.length - 1);
        return next;
      });
    },
    []
  );

  const handleUpdateChapter = useCallback(
    (id: string, title: string, text: string, link: string) => {
      setChapters((prev) =>
        prev.map((ch) => (ch.id === id ? {...ch, title, text, link} : ch))
      );
    },
    []
  );

  const handleDeleteChapter = useCallback((id: string) => {
    setChapters((prev) => {
      if (prev.length <= 1) return prev;
      return reindexChapters(prev.filter((ch) => ch.id !== id));
    });
  }, []);

  const handleMoveChapter = useCallback(
    (id: string, direction: 'up' | 'down') => {
      setChapters((prev) => moveChapter(prev, id, direction));
    },
    []
  );

  const handleResetChapters = useCallback(() => {
    setChapters([...DEFAULT_CHAPTERS]);
    setActiveChapterIndex(0);
  }, []);

  const openStudioTab = (tab: StudioTabId) => {
    setZenMode(false);
    setActiveTab(tab);
    setDrawerOpen(true);
  };

  // Single tap closes drawer if open; double tap toggles zen mode so users can
  // freely tap anywhere to emit glowing touch ripples without hiding controls.
  const handleTapCanvas = useCallback(() => {
    if (drawerOpen) {
      setDrawerOpen(false);
    }
  }, [drawerOpen]);

  const handleDoubleTapCanvas = useCallback(() => {
    setZenMode((prev) => !prev);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setZenMode((prev) => !prev);
        setDrawerOpen(false);
      } else if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      } else if (e.key === 'ArrowRight') {
        handleAdvanceChapter(1);
      } else if (e.key === 'ArrowLeft') {
        handleAdvanceChapter(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, handleAdvanceChapter]);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#030510]">
      {/* Full-bleed interactive abstract energy field canvas */}
      <WallpaperCanvas
        settings={settings}
        bondProfile={activeBond}
        emblemDataUrl={emblemDataUrl}
        audioBinsRef={binsRef}
        audioActiveRef={activeRef}
        onTapCanvas={handleTapCanvas}
        onDoubleTapCanvas={handleDoubleTapCanvas}
      />

      {/* Minimal top bar (hidden in zen mode) */}
      <header
        className={`fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-5 pt-safe pb-2 transition-opacity duration-300 ${
          zenMode ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <div className="pointer-events-auto min-w-0 pr-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] whitespace-nowrap">
            Solstice Bonds
          </h1>
          <p className="truncate text-[11px] text-slate-300/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">
            {activeBond.title}
            <span aria-hidden="true" className="mx-1">
              ·
            </span>
            {currentEnergy.name}
            {bondDateLabel && (
              <>
                <span aria-hidden="true" className="mx-1">
                  ·
                </span>
                <span className="tabular-nums">{bondDateLabel}</span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setZenMode(true);
          }}
          aria-label="Hide controls for pure wallpaper view"
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#040712]/72 px-3.5 text-xs font-medium text-slate-100 transition-colors hover:bg-[#040712]/90 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap"
        >
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Hide UI</span>
        </button>
      </header>

      {/* Subtle restore button in zen mode */}
      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          aria-label="Show wallpaper controls"
          className="fixed right-5 top-5 z-20 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#040712]/68 px-3.5 text-xs font-medium text-white/95 transition-colors hover:bg-[#040712]/90 focus-visible:outline-2 focus-visible:outline-white"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Controls</span>
        </button>
      )}

      {/* Love story narrative overlay + bond vow + optional clock */}
      <StoryOverlay
        chapters={chapters}
        activeIndex={activeChapterIndex}
        visible={settings.storyEnabled}
        secondsPerChapter={settings.storySeconds}
        mood={currentMood}
        bondProfile={activeBond}
        showClock={settings.clockOverlay}
        drawerOpen={drawerOpen}
        zenMode={zenMode}
        onAdvance={handleAdvanceChapter}
      />

      {/* Offline indicator when network is unavailable */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 left-5 z-40 inline-flex items-center gap-2 rounded-lg bg-[#1b2136]/95 px-3 py-1.5 text-xs font-medium text-amber-200"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Offline — running saved wallpaper</span>
        </div>
      )}

      {/* Compact thumb-friendly 5-tab bottom dock */}
      {!zenMode && (
        <nav
          aria-label="Wallpaper studio navigation"
          className={`fixed bottom-4 left-1/2 z-20 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-0.5 rounded-2xl border border-white/14 bg-[#070b1a]/88 p-1 shadow-xl transition-opacity duration-200 sm:gap-1 sm:p-1.5 ${
            drawerOpen
              ? 'pointer-events-none opacity-0 sm:pointer-events-auto sm:left-8 sm:translate-x-0 sm:opacity-100'
              : 'opacity-100'
          }`}
        >
          {(
            [
              {id: 'atmosphere', label: 'Field', icon: <Sliders className="h-4 w-4" aria-hidden="true" />},
              {id: 'bonds', label: 'Bonds', icon: <Heart className="h-4 w-4" aria-hidden="true" />},
              {id: 'story', label: 'Story', icon: <BookOpen className="h-4 w-4" aria-hidden="true" />},
              {id: 'sync', label: 'Sync', icon: <Cloud className="h-4 w-4" aria-hidden="true" />},
              {id: 'export', label: 'Save', icon: <Download className="h-4 w-4" aria-hidden="true" />},
            ] as {id: StudioTabId; label: string; icon: React.ReactNode}[]
          ).map((item) => {
            const active = drawerOpen && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openStudioTab(item.id)}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Customization Drawer / Mobile Bottom Sheet */}
      <StudioDrawer
        open={drawerOpen}
        activeTab={activeTab}
        settings={settings}
        bondProfiles={bondProfiles}
        activeBond={activeBond}
        emblemDataUrl={emblemDataUrl}
        chapters={chapters}
        activeChapterIndex={activeChapterIndex}
        accentHex={accentHex}
        micListening={isListening}
        micError={micError}
        syncState={cloudSync}
        onTabChange={setActiveTab}
        onClose={() => setDrawerOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onResetSettings={handleResetSettings}
        onSelectBondProfile={handleSelectBondProfile}
        onCreateBondProfile={handleCreateBondProfile}
        onDuplicateBondProfile={handleDuplicateBondProfile}
        onDeleteBondProfile={handleDeleteBondProfile}
        onUpdateBond={handleUpdateBond}
        onSaveEmblem={handleSaveEmblem}
        onRemoveEmblem={handleRemoveEmblem}
        onSelectChapter={setActiveChapterIndex}
        onAddChapter={handleAddChapter}
        onUpdateChapter={handleUpdateChapter}
        onDeleteChapter={handleDeleteChapter}
        onMoveChapter={handleMoveChapter}
        onResetChapters={handleResetChapters}
      />
    </main>
  );
}
