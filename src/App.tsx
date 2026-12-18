import {useCallback, useEffect, useState} from 'react';
import {
  BookOpen,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Sliders,
  WifiOff,
} from 'lucide-react';
import {StoryOverlay} from './components/StoryOverlay';
import {StudioDrawer, type StudioTabId} from './components/StudioDrawer';
import {WallpaperCanvas} from './components/WallpaperCanvas';
import {useAudioReactive} from './hooks/useAudioReactive';
import {useCloudSync} from './hooks/useCloudSync';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import type {StoryChapter, WallpaperSettings} from './types/wallpaper';
import {
  loadChapters,
  loadSettings,
  saveChapters,
  saveSettings,
} from './utils/storage';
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
  SCAPE_PRESETS,
} from './utils/wallpaperPresets';

export default function App() {
  const [settings, setSettings] = useState<WallpaperSettings>(() =>
    loadSettings()
  );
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

  const isOnline = useOnlineStatus();
  const {binsRef, activeRef, isListening, micError} = useAudioReactive(
    settings.audioReactive
  );

  const handleApplyRemote = useCallback(
    (remoteSettings: Partial<WallpaperSettings>, remoteChapters: StoryChapter[]) => {
      setSettings((prev) => clampSettings({...prev, ...remoteSettings}));
      if (remoteChapters.length > 0) {
        setChapters(reindexChapters(remoteChapters));
        setActiveChapterIndex(0);
      }
    },
    []
  );

  const cloudSync = useCloudSync({
    settings,
    chapters,
    onApplyRemote: handleApplyRemote,
  });

  const currentMood = MOOD_PRESETS[settings.moodId];
  const currentScape = SCAPE_PRESETS[settings.scapeId];

  useEffect(() => {
    saveSettings(settings);
    document.body.dataset.mood = settings.moodId;
    document.body.dataset.scape = settings.scapeId;
    document.body.dataset.souls = String(settings.soulsCount);
    document.body.dataset.zen = zenMode ? 'true' : 'false';
  }, [settings, zenMode]);

  useEffect(() => {
    saveChapters(chapters);
    if (activeChapterIndex >= chapters.length && chapters.length > 0) {
      setActiveChapterIndex(0);
    }
  }, [chapters, activeChapterIndex]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<WallpaperSettings>) => {
      setSettings((prev) => clampSettings({...prev, ...patch}));
    },
    []
  );

  const handleResetSettings = useCallback(() => {
    setSettings({...DEFAULT_SETTINGS});
  }, []);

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

  const handleTapCanvas = useCallback(() => {
    if (drawerOpen) {
      setDrawerOpen(false);
      return;
    }
    setZenMode((prev) => !prev);
  }, [drawerOpen]);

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
      {/* Full-bleed 4K live wallpaper canvas */}
      <WallpaperCanvas
        settings={settings}
        audioBinsRef={binsRef}
        audioActiveRef={activeRef}
        onTapCanvas={handleTapCanvas}
      />

      {/* Minimal top bar (hidden in zen mode) */}
      <header
        className={`fixed left-0 right-0 top-0 z-20 flex items-center justify-between px-5 pt-safe pb-2 transition-opacity duration-300 ${
          zenMode ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <div className="pointer-events-auto">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] whitespace-nowrap">
            Solstice Bonds
          </h1>
          <p className="text-[11px] text-slate-300/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">
            {currentScape.name}{' '}
            <span aria-hidden="true" className="mx-1">
              ·
            </span>{' '}
            {currentMood.name}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setZenMode(true);
          }}
          aria-label="Hide controls for pure wallpaper view"
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#040712]/72 px-3.5 text-xs font-medium text-slate-100 transition-colors hover:bg-[#040712]/90 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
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

      {/* Love story narrative overlay + optional clock */}
      <StoryOverlay
        chapters={chapters}
        activeIndex={activeChapterIndex}
        visible={settings.storyEnabled}
        secondsPerChapter={settings.storySeconds}
        mood={currentMood}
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

      {/* Compact thumb-friendly bottom dock */}
      {!zenMode && (
        <nav
          aria-label="Wallpaper studio navigation"
          className={`fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-white/14 bg-[#070b1a]/88 p-1.5 shadow-xl transition-opacity duration-200 ${
            drawerOpen
              ? 'pointer-events-none opacity-0 sm:pointer-events-auto sm:left-8 sm:translate-x-0 sm:opacity-100'
              : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={() => openStudioTab('atmosphere')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white ${
              drawerOpen && activeTab === 'atmosphere'
                ? 'bg-white text-[#040712]'
                : 'text-slate-100 hover:bg-white/10'
            }`}
          >
            <Sliders className="h-4 w-4" aria-hidden="true" />
            <span>Mood</span>
          </button>

          <button
            type="button"
            onClick={() => openStudioTab('story')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white ${
              drawerOpen && activeTab === 'story'
                ? 'bg-white text-[#040712]'
                : 'text-slate-100 hover:bg-white/10'
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Story</span>
          </button>

          <button
            type="button"
            onClick={() => openStudioTab('sync')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white ${
              drawerOpen && activeTab === 'sync'
                ? 'bg-white text-[#040712]'
                : 'text-slate-100 hover:bg-white/10'
            }`}
          >
            <Cloud className="h-4 w-4" aria-hidden="true" />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={() => openStudioTab('export')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white ${
              drawerOpen && activeTab === 'export'
                ? 'bg-white text-[#040712]'
                : 'text-slate-100 hover:bg-white/10'
            }`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Save</span>
          </button>
        </nav>
      )}

      {/* Customization Drawer / Mobile Bottom Sheet */}
      <StudioDrawer
        open={drawerOpen}
        activeTab={activeTab}
        settings={settings}
        chapters={chapters}
        activeChapterIndex={activeChapterIndex}
        accentHex={currentMood.accentHex}
        micListening={isListening}
        micError={micError}
        syncState={cloudSync}
        onTabChange={setActiveTab}
        onClose={() => setDrawerOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onResetSettings={handleResetSettings}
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
