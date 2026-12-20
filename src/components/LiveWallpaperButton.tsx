import React, {useState} from 'react';
import {Sparkles} from 'lucide-react';
import type {WallpaperSettings} from '../types/wallpaper';
import {
  applyLiveWallpaper,
  isLiveWallpaperSupported,
} from '../utils/liveWallpaper';

interface LiveWallpaperButtonProps {
  settings: WallpaperSettings;
  accentHex: string;
}

export const LiveWallpaperButton: React.FC<LiveWallpaperButtonProps> = ({
  settings,
  accentHex,
}) => {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isLiveWallpaperSupported()) {
    return null;
  }

  const handleClick = async () => {
    setBusy(true);
    setStatus(null);
    setError(null);
    try {
      const opened = await applyLiveWallpaper(settings);
      setStatus(
        opened === 'preview'
          ? 'Preview opened. Tap Set wallpaper to confirm.'
          : 'Pick Solstice from your live wallpaper list.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not open the live wallpaper menu.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section aria-labelledby="live-wallpaper-heading" className="space-y-2.5">
        <h3 id="live-wallpaper-heading" className="sr-only">
          Set as live wallpaper
        </h3>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleClick()}
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-[#040712] shadow-lg ring-2 ring-white/70 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60"
          style={{backgroundColor: accentHex}}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>{busy ? 'Opening...' : 'Set as Live Wallpaper'}</span>
        </button>
        <p className="text-[11px] leading-snug text-slate-400">
          Runs Solstice on your home and lock screen. The wallpaper is a
          simplified version of the in-app field and never uses the microphone.
        </p>
        {status && (
          <p role="status" className="text-xs leading-snug text-emerald-300">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs leading-snug text-rose-300">
            {error}
          </p>
        )}
      </section>
      <hr className="border-white/8" />
    </>
  );
};
