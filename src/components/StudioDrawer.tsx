import React from 'react';
import {
  BookOpen,
  Cloud,
  Download,
  Heart,
  Sliders,
  X,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {SyncStatus} from '../hooks/useCloudSync';
import type {
  BondProfile,
  StoryChapter,
  WallpaperSettings,
} from '../types/wallpaper';
import {AtmosphereTab} from './AtmosphereTab';
import {BondsTab} from './BondsTab';
import {ExportTab} from './ExportTab';
import {StoryTab} from './StoryTab';
import {SyncTab} from './SyncTab';

export type StudioTabId = 'atmosphere' | 'bonds' | 'story' | 'sync' | 'export';

interface StudioDrawerProps {
  open: boolean;
  activeTab: StudioTabId;
  settings: WallpaperSettings;
  bondProfiles: BondProfile[];
  activeBond: BondProfile;
  emblemDataUrl: string | null;
  chapters: StoryChapter[];
  activeChapterIndex: number;
  accentHex: string;
  micListening: boolean;
  micError: string | null;
  syncState: {
    user: User | null;
    authReady: boolean;
    syncStatus: SyncStatus;
    lastSyncedAt: number | null;
    lastDeviceLabel: string | null;
    syncMessage: string | null;
    syncError: string | null;
    shareCode: string | null;
    shareUrl: string | null;
    instantUrl: string | null;
    busyShare: boolean;
    pendingSync: boolean;
    signIn: () => Promise<void>;
    signOut: () => Promise<void>;
    pushNow: () => Promise<void>;
    pullNow: () => Promise<void>;
    quickShare: () => Promise<{code: string; url: string; copied: boolean} | null>;
    copyInstantLink: () => Promise<{url: string; copied: boolean}>;
    shareInstantLink: () => Promise<{
      url: string;
      outcome: 'shared' | 'copied' | 'fallback';
    }>;
    applySyncInput: (raw: string) => Promise<boolean>;
  };
  onTabChange: (tab: StudioTabId) => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<WallpaperSettings>) => void;
  onResetSettings: () => void;
  onSelectBondProfile: (id: string) => void;
  onCreateBondProfile: () => void;
  onDuplicateBondProfile: () => void;
  onDeleteBondProfile: (id: string) => void;
  onUpdateBond: (patch: Partial<BondProfile>) => void;
  onSaveEmblem: (dataUrl: string) => Promise<void>;
  onRemoveEmblem: () => Promise<void>;
  onSelectChapter: (index: number) => void;
  onAddChapter: (title: string, text: string, link: string) => void;
  onUpdateChapter: (id: string, title: string, text: string, link: string) => void;
  onDeleteChapter: (id: string) => void;
  onMoveChapter: (id: string, direction: 'up' | 'down') => void;
  onResetChapters: () => void;
}

const TABS: {id: StudioTabId; label: string; icon: React.ReactNode}[] = [
  {id: 'atmosphere', label: 'Field', icon: <Sliders className="h-3.5 w-3.5" aria-hidden="true" />},
  {id: 'bonds', label: 'Bonds', icon: <Heart className="h-3.5 w-3.5" aria-hidden="true" />},
  {id: 'story', label: 'Story', icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />},
  {id: 'sync', label: 'Sync', icon: <Cloud className="h-3.5 w-3.5" aria-hidden="true" />},
  {id: 'export', label: 'Save', icon: <Download className="h-3.5 w-3.5" aria-hidden="true" />},
];

export const StudioDrawer: React.FC<StudioDrawerProps> = ({
  open,
  activeTab,
  settings,
  bondProfiles,
  activeBond,
  emblemDataUrl,
  chapters,
  activeChapterIndex,
  accentHex,
  micListening,
  micError,
  syncState,
  onTabChange,
  onClose,
  onUpdateSettings,
  onResetSettings,
  onSelectBondProfile,
  onCreateBondProfile,
  onDuplicateBondProfile,
  onDeleteBondProfile,
  onUpdateBond,
  onSaveEmblem,
  onRemoveEmblem,
  onSelectChapter,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
  onMoveChapter,
  onResetChapters,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Wallpaper customization studio"
      className="fixed inset-x-0 bottom-0 z-30 flex max-h-[78vh] flex-col rounded-t-3xl border-t border-white/14 bg-[#070b1a]/96 text-slate-100 shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:top-6 sm:max-h-none sm:w-[378px] sm:rounded-2xl sm:border"
    >
      {/* Mobile drag grab handle */}
      <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/25 sm:hidden" />

      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-3 pt-3 sm:px-5 sm:pt-4">
        <h2 className="font-display text-2xl font-semibold leading-none text-white">
          Wallpaper Studio
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close wallpaper studio"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 5-tab segmented bar */}
      <div className="px-4 pb-3 sm:px-5">
        <div
          role="tablist"
          aria-label="Studio sections"
          className="grid grid-cols-5 gap-1 rounded-xl bg-white/[0.05] p-1"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712] shadow-sm'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable panel body */}
      <div className="studio-scroll flex-1 overflow-y-auto px-4 pb-6 pt-2 pb-safe sm:px-5">
        {activeTab === 'atmosphere' && (
          <AtmosphereTab
            settings={settings}
            accentHex={accentHex}
            micListening={micListening}
            micError={micError}
            onUpdate={onUpdateSettings}
            onReset={onResetSettings}
          />
        )}

        {activeTab === 'bonds' && (
          <BondsTab
            profiles={bondProfiles}
            activeBond={activeBond}
            emblemDataUrl={emblemDataUrl}
            accentHex={accentHex}
            onSelectProfile={onSelectBondProfile}
            onCreateProfile={onCreateBondProfile}
            onDuplicateProfile={onDuplicateBondProfile}
            onDeleteProfile={onDeleteBondProfile}
            onUpdateBond={onUpdateBond}
            onSaveEmblem={onSaveEmblem}
            onRemoveEmblem={onRemoveEmblem}
          />
        )}

        {activeTab === 'story' && (
          <StoryTab
            chapters={chapters}
            activeIndex={activeChapterIndex}
            settings={settings}
            accentHex={accentHex}
            onUpdateSettings={onUpdateSettings}
            onSelectChapter={onSelectChapter}
            onAddChapter={onAddChapter}
            onUpdateChapter={onUpdateChapter}
            onDeleteChapter={onDeleteChapter}
            onMoveChapter={onMoveChapter}
            onResetChapters={onResetChapters}
          />
        )}

        {activeTab === 'sync' && (
          <SyncTab
            user={syncState.user}
            authReady={syncState.authReady}
            syncStatus={syncState.syncStatus}
            lastSyncedAt={syncState.lastSyncedAt}
            lastDeviceLabel={syncState.lastDeviceLabel}
            syncMessage={syncState.syncMessage}
            syncError={syncState.syncError}
            shareCode={syncState.shareCode}
            shareUrl={syncState.shareUrl}
            instantUrl={syncState.instantUrl}
            busyShare={syncState.busyShare}
            pendingSync={syncState.pendingSync}
            accentHex={accentHex}
            onSignIn={syncState.signIn}
            onSignOut={syncState.signOut}
            onPushNow={syncState.pushNow}
            onPullNow={syncState.pullNow}
            onQuickShare={syncState.quickShare}
            onCopyInstantLink={syncState.copyInstantLink}
            onShareInstantLink={syncState.shareInstantLink}
            onApplySyncInput={syncState.applySyncInput}
          />
        )}

        {activeTab === 'export' && (
          <ExportTab
            settings={settings}
            bondProfile={activeBond}
            emblemDataUrl={emblemDataUrl}
            accentHex={accentHex}
          />
        )}
      </div>
    </div>
  );
};
