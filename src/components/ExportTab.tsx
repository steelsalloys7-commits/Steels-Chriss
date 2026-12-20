import React, {useState} from 'react';
import {Download, Film, Image as ImageIcon, Smartphone} from 'lucide-react';
import type {
  BondProfile,
  ExportFormatId,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  exportWallpaperPng,
  exportWallpaperVideo,
} from '../utils/wallpaperExporter';
import {EXPORT_FORMATS} from '../utils/wallpaperPresets';
import {LiveWallpaperButton} from './LiveWallpaperButton';
import {PWAInstallButton} from './PWAInstallButton';

interface ExportTabProps {
  settings: WallpaperSettings;
  bondProfile: BondProfile;
  emblemDataUrl: string | null;
  accentHex: string;
}

export const ExportTab: React.FC<ExportTabProps> = ({
  settings,
  bondProfile,
  emblemDataUrl,
  accentHex,
}) => {
  const [exportingPng, setExportingPng] = useState<ExportFormatId | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [videoDuration, setVideoDuration] = useState<6 | 10>(6);
  const [videoAspect, setVideoAspect] = useState<'qhd-portrait' | 'hd-landscape'>(
    'qhd-portrait'
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDownloadPng = async (formatId: ExportFormatId) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setExportingPng(formatId);
    try {
      const filename = await exportWallpaperPng(
        formatId,
        settings,
        bondProfile,
        emblemDataUrl
      );
      setStatusMessage(`Saved ${filename}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to export PNG right now.'
      );
    } finally {
      setExportingPng(null);
    }
  };

  const handleRecordVideo = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setRecording(true);
    setRecordProgress(0);
    try {
      const filename = await exportWallpaperVideo({
        formatId: videoAspect,
        settings,
        bondProfile,
        emblemDataUrl,
        durationSeconds: videoDuration,
        onProgress: setRecordProgress,
      });
      setStatusMessage(`Saved live loop ${filename}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Live video recording is unavailable in this browser.'
      );
    } finally {
      setRecording(false);
      setRecordProgress(0);
    }
  };

  const pngFormats = EXPORT_FORMATS.filter(
    (f) => f.id === '4k-portrait' || f.id === '4k-landscape'
  );

  return (
    <div className="space-y-6">
      {/* Native Android live wallpaper */}
      <LiveWallpaperButton
        settings={settings}
        bondProfile={bondProfile}
        accentHex={accentHex}
      />

      {/* Free-forever PWA install */}
      <section aria-labelledby="install-heading" className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
          <h3 id="install-heading">Free Forever on Android & iOS</h3>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          Save this app directly to your phone for offline full-screen playback
          with no watermarks, no subscriptions, and no account needed.
        </p>
        <PWAInstallButton accentHex={accentHex} />
      </section>

      <hr className="border-white/8" />

      {/* 4K Still Wallpaper Download */}
      <section aria-labelledby="png-heading" className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <h3 id="png-heading">Download 4K Still Wallpaper</h3>
        </div>
        <div className="space-y-2">
          {pngFormats.map((fmt) => {
            const busy = exportingPng === fmt.id;
            return (
              <button
                key={fmt.id}
                type="button"
                disabled={busy || recording}
                onClick={() => void handleDownloadPng(fmt.id)}
                className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-white">
                    {fmt.label}
                  </span>
                  <span className="block text-[11px] text-slate-400 tabular-nums">
                    {fmt.detail}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-200">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busy ? 'Rendering...' : 'PNG'}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Live Video Loop Export */}
      <section aria-labelledby="video-heading" className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Film className="h-3.5 w-3.5" aria-hidden="true" />
          <h3 id="video-heading">Record Live Wallpaper Loop</h3>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.04] p-1">
          <button
            type="button"
            aria-pressed={videoAspect === 'qhd-portrait'}
            onClick={() => setVideoAspect('qhd-portrait')}
            className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
              videoAspect === 'qhd-portrait'
                ? 'bg-white text-[#040712]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Phone (9:16)
          </button>
          <button
            type="button"
            aria-pressed={videoAspect === 'hd-landscape'}
            onClick={() => setVideoAspect('hd-landscape')}
            className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
              videoAspect === 'hd-landscape'
                ? 'bg-white text-[#040712]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Wide (16:9)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.04] p-1">
          {([6, 10] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              aria-pressed={videoDuration === sec}
              onClick={() => setVideoDuration(sec)}
              className={`min-h-[38px] rounded-lg text-xs font-medium tabular-nums transition-colors ${
                videoDuration === sec
                  ? 'bg-white text-[#040712]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {sec}s Loop
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={recording || exportingPng !== null}
          onClick={() => void handleRecordVideo()}
          className="min-h-[44px] w-full rounded-xl px-4 text-xs font-semibold text-[#040712] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60"
          style={{backgroundColor: accentHex}}
        >
          {recording
            ? `Recording loop... ${recordProgress}%`
            : 'Record & Download Video'}
        </button>

        {recording && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full transition-[width] duration-150"
              style={{
                width: `${recordProgress}%`,
                backgroundColor: accentHex,
              }}
            />
          </div>
        )}

        {statusMessage && (
          <p role="status" className="text-xs leading-snug text-emerald-300">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p role="alert" className="text-xs leading-snug text-rose-300">
            {errorMessage}
          </p>
        )}
      </section>

      <hr className="border-white/8" />

      {/* Quick device setup instructions */}
      <section aria-labelledby="guide-heading" className="space-y-3 text-xs leading-relaxed text-slate-300">
        <h3 id="guide-heading" className="font-medium text-slate-200">
          Set as Live Wallpaper
        </h3>
        <div>
          <p className="font-medium text-white">Android</p>
          <p className="mt-0.5 text-slate-400">
            Use the Set as Live Wallpaper button above, or download the 9:16
            video loop, open Gallery, tap More → Set as wallpaper → Video
            wallpaper (or use your phone’s native live video picker).
          </p>
        </div>
        <div>
          <p className="font-medium text-white">iPhone (iOS)</p>
          <p className="mt-0.5 text-slate-400">
            Download the 9:16 loop and convert it to a Live Photo (via Photos /
            intoLive) to set on your Lock Screen, or save the 4K PNG for crisp
            instant display.
          </p>
        </div>
      </section>
    </div>
  );
};
