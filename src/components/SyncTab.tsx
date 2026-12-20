import React, {useState} from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  Link2,
  LogIn,
  LogOut,
  RefreshCw,
  Share2,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {SyncStatus} from '../hooks/useCloudSync';
import {copyTextSafely} from '../utils/platformLinks';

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
  instantUrl: string | null;
  busyShare: boolean;
  pendingSync: boolean;
  accentHex: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onPushNow: () => Promise<void>;
  onPullNow: () => Promise<void>;
  onQuickShare: () => Promise<{code: string; url: string; copied: boolean} | null>;
  onCopyInstantLink: () => Promise<{url: string; copied: boolean}>;
  onShareInstantLink: () => Promise<{
    url: string;
    outcome: 'shared' | 'copied' | 'fallback';
  }>;
  onApplySyncInput: (raw: string) => Promise<boolean>;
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
  instantUrl,
  busyShare,
  pendingSync,
  accentHex,
  onSignIn,
  onSignOut,
  onPushNow,
  onPullNow,
  onQuickShare,
  onCopyInstantLink,
  onShareInstantLink,
  onApplySyncInput,
}) => {
  const [importInput, setImportInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<'instant' | 'code' | 'link' | null>(
    null
  );
  const [importError, setImportError] = useState<string | null>(null);

  const flashCopied = (key: 'instant' | 'code' | 'link') => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleInstantLink = async () => {
    const result = await onCopyInstantLink();
    if (result.copied) {
      flashCopied('instant');
    }
  };

  const handleShareInstant = async () => {
    const result = await onShareInstantLink();
    if (result.outcome === 'copied') {
      flashCopied('instant');
    }
  };

  const handleQuickShare = async () => {
    const result = await onQuickShare();
    if (result?.copied) {
      flashCopied('link');
    }
  };

  const handleCopy = async (value: string, key: 'code' | 'link') => {
    const ok = await copyTextSafely(value);
    if (ok) {
      flashCopied(key);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importInput.trim();
    if (!trimmed) {
      setImportError('Paste a share link or code first.');
      return;
    }
    setImportError(null);
    const ok = await onApplySyncInput(trimmed);
    if (ok) {
      setImportInput('');
    }
  };

  const statusText = pendingSync
    ? 'Queued'
    : syncStatus === 'syncing'
    ? 'Syncing'
    : syncStatus === 'synced'
    ? 'Synced'
    : syncStatus === 'error'
    ? 'Offline'
    : 'Ready';

  const syncedTimeLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="space-y-5">
      {/* Zero-login Instant Link Sync (works on Android Oreo, Galaxy A14, iOS) */}
      <section aria-labelledby="instant-sync-heading" className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          <h3 id="instant-sync-heading">Instant Link</h3>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          One tap to copy or share your mood, speed, and depth — works on
          Android Oreo, Galaxy A14, and iOS with no sign-in.
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleInstantLink()}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-[#040712] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
            style={{backgroundColor: accentHex}}
          >
            {copiedKey === 'instant' ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Copied Link</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copy Instant Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleShareInstant()}
            aria-label="Share instant link"
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/[0.1] px-3.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share</span>
          </button>
        </div>

        {instantUrl && (
          <input
            type="text"
            readOnly
            aria-label="Instant sync link"
            value={instantUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-lg bg-white/[0.05] px-3 py-2 font-mono text-[11px] text-slate-300 focus:outline-2 focus:outline-white/40"
          />
        )}
      </section>

      <hr className="border-white/8" />

      {/* Live Google Auto-Sync */}
      <section aria-labelledby="cloud-sync-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            <h3 id="cloud-sync-heading">Auto-Sync Across Devices</h3>
          </div>
          {user && (
            <span className="text-[11px] text-slate-400">{statusText}</span>
          )}
        </div>

        {!authReady ? (
          <p className="text-xs text-slate-400">Checking account...</p>
        ) : !user ? (
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white/[0.08] px-4 text-xs font-medium text-white transition-colors hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Connect Google Sync</span>
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white">
                  {user.displayName || 'Connected account'}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {pendingSync
                    ? 'Offline changes queued — auto-syncing'
                    : syncedTimeLabel
                    ? `${syncedTimeLabel}${
                        lastDeviceLabel ? ` · ${lastDeviceLabel}` : ''
                      }`
                    : 'Auto-sync active'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                aria-label="Sign out of cloud sync"
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onPushNow()}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-[#040712] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sync Now</span>
              </button>
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onPullNow()}
                aria-label="Pull latest state from cloud"
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.12] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pull</span>
              </button>
            </div>

            {/* 1-tap Share Code for signed-in users (auto-named & copied) */}
            <button
              type="button"
              disabled={busyShare}
              onClick={() => void handleQuickShare()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-4 text-xs font-medium text-white transition-colors hover:bg-white/[0.12] disabled:opacity-45"
            >
              {copiedKey === 'link' ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share Link Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {busyShare
                      ? 'Creating share link...'
                      : 'Create & Copy Share Link'}
                  </span>
                </>
              )}
            </button>

            {shareCode && shareUrl && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3.5 py-2.5">
                <div>
                  <p className="text-[11px] text-slate-400">Cloud code</p>
                  <p
                    className="font-mono text-base font-medium tracking-wider text-white tabular-nums"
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
            )}
          </div>
        )}
      </section>

      <hr className="border-white/8" />

      {/* Load any pasted link (?s=, #s=, ?sync=) OR cloud code without signing in */}
      <section aria-labelledby="load-code-heading">
        <form onSubmit={handleImportSubmit} noValidate className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <h3 id="load-code-heading">Paste Link or Code</h3>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="import-share-code" className="sr-only">
              Share link or code
            </label>
            <input
              id="import-share-code"
              type="text"
              value={importInput}
              onChange={(e) => setImportInput(e.target.value)}
              placeholder="Paste link or SB48K2P9"
              maxLength={1024}
              className="min-h-[44px] flex-1 rounded-xl bg-white/[0.05] px-3 font-mono text-xs text-white placeholder:text-slate-500 focus:outline-2 focus:outline-white/40"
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
