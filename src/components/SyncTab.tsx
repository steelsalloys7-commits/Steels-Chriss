import React, {useState} from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Share2,
  Upload,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {SyncStatus} from '../hooks/useCloudSync';

interface SyncTabProps {
  user: User | null;
  authReady: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  lastDeviceLabel: string | null;
  syncMessage: string | null;
  syncError: string | null;
  shareCode: string | null;
  shareUrl: string | null;
  busyShare: boolean;
  accentHex: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onPushNow: () => Promise<void>;
  onPullNow: () => Promise<void>;
  onCreateShare: (label: string) => Promise<{code: string; url: string} | null>;
  onApplyShare: (code: string) => Promise<boolean>;
}

export const SyncTab: React.FC<SyncTabProps> = ({
  user,
  authReady,
  syncStatus,
  lastSyncedAt,
  lastDeviceLabel,
  syncMessage,
  syncError,
  shareCode,
  shareUrl,
  busyShare,
  accentHex,
  onSignIn,
  onSignOut,
  onPushNow,
  onPullNow,
  onCreateShare,
  onApplyShare,
}) => {
  const [presetLabel, setPresetLabel] = useState('Midnight London');
  const [importCode, setImportCode] = useState('');
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleCopy = async (value: string, key: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API may be unavailable on insecure contexts
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importCode.trim();
    if (!trimmed) {
      setImportError('Enter a share code first.');
      return;
    }
    setImportError(null);
    const ok = await onApplyShare(trimmed);
    if (ok) {
      setImportCode('');
    }
  };

  const statusText =
    syncStatus === 'syncing'
      ? 'Syncing...'
      : syncStatus === 'synced'
      ? 'Synced'
      : syncStatus === 'error'
      ? 'Sync paused'
      : 'Local only';

  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="space-y-6">
      {/* Live Account Sync */}
      <section aria-labelledby="cloud-sync-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            <h3 id="cloud-sync-heading">Live Cross-Device Sync</h3>
          </div>
          <span className="text-[11px] text-slate-400">{statusText}</span>
        </div>

        {!authReady ? (
          <p className="text-xs text-slate-400">Checking account status...</p>
        ) : !user ? (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs leading-relaxed text-slate-300">
              Sign in once on Android and iOS to keep your mood lighting,
              animation speed, and love story chapters synced automatically.
            </p>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-[#040712] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              style={{backgroundColor: accentHex}}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-white/12 bg-white/[0.04] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white">
                  {user.displayName || 'Connected account'}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {syncedTimeLabel
                    ? `Updated ${syncedTimeLabel}${
                        lastDeviceLabel ? ` · ${lastDeviceLabel}` : ''
                      }`
                    : 'Ready to sync across devices'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                aria-label="Sign out of cloud sync"
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onPushNow()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] text-xs font-medium text-white transition-colors hover:bg-white/12 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Push</span>
              </button>
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onPullNow()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] text-xs font-medium text-white transition-colors hover:bg-white/12 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pull</span>
              </button>
            </div>
          </div>
        )}
      </section>

      <hr className="border-white/8" />

      {/* Share a preset via code or link */}
      <section aria-labelledby="share-preset-heading" className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <h3 id="share-preset-heading">Share Wallpaper Snapshot</h3>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          Generate a short code or link to send your current scape, mood, and
          animation speed to another phone.
        </p>

        <div>
          <label
            htmlFor="share-label-input"
            className="block text-[11px] text-slate-300"
          >
            Preset name
          </label>
          <input
            id="share-label-input"
            type="text"
            value={presetLabel}
            maxLength={48}
            onChange={(e) => setPresetLabel(e.target.value)}
            placeholder="e.g. Our London Night"
            className="mt-1 w-full rounded-lg border border-white/14 bg-[#060918] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={busyShare || !user}
          onClick={() => void onCreateShare(presetLabel)}
          className="min-h-[44px] w-full rounded-xl border border-white/18 bg-white/10 px-4 text-xs font-medium text-white transition-colors hover:bg-white/16 disabled:opacity-45"
        >
          {busyShare ? 'Creating share code...' : 'Create Share Code'}
        </button>

        {!user && (
          <p className="text-[11px] text-slate-400">
            Sign in above to publish a share code. You can still load any shared
            code below without signing in.
          </p>
        )}

        {shareCode && shareUrl && (
          <div className="space-y-2 rounded-xl border border-white/14 bg-white/[0.04] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] text-slate-400">Share code</p>
                <p
                  className="font-mono text-lg font-medium tracking-wider text-white tabular-nums"
                  data-testid="generated-share-code"
                >
                  {shareCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(shareCode, 'code')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/18"
              >
                {copiedKey === 'code' ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(shareUrl, 'link')}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-[#060918] px-3 text-xs text-slate-200 hover:bg-white/8"
            >
              {copiedKey === 'link' ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy direct link</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      <hr className="border-white/8" />

      {/* Load a shared preset by code */}
      <section aria-labelledby="load-code-heading">
        <form onSubmit={handleImportSubmit} noValidate className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <h3 id="load-code-heading">Load Shared Code</h3>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="import-share-code" className="sr-only">
              Share code
            </label>
            <input
              id="import-share-code"
              type="text"
              value={importCode}
              onChange={(e) => setImportCode(e.target.value)}
              placeholder="SB48K2P9"
              maxLength={32}
              className="min-h-[44px] flex-1 rounded-xl border border-white/14 bg-[#060918] px-3 font-mono text-sm uppercase text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyShare}
              className="min-h-[44px] shrink-0 rounded-xl bg-white px-4 text-xs font-semibold text-[#040712] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              Apply
            </button>
          </div>
          {importError && (
            <p role="alert" className="text-xs text-rose-300">
              {importError}
            </p>
          )}
        </form>
      </section>

      {syncMessage && (
        <p role="status" className="text-xs leading-snug text-emerald-300">
          {syncMessage}
        </p>
      )}
      {syncError && (
        <p role="alert" className="text-xs leading-snug text-rose-300">
          {syncError}
        </p>
      )}
    </div>
  );
};
