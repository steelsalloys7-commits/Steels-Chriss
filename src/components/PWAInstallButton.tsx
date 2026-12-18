import React, {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  accentHex: string;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  accentHex,
  compact = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <p className="text-xs text-slate-300/80">
        Installed on this device — works offline.
      </p>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-[#040712] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0 ${
          compact ? 'px-3 text-xs' : 'w-full'
        }`}
        style={{backgroundColor: accentHex}}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0 ${
            compact ? 'px-3 text-xs' : 'w-full'
          }`}
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          <span>Add to iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#090e20] p-6 text-slate-100 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3
                  id="ios-install-title"
                  className="font-display text-2xl font-semibold text-white"
                >
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation instructions"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
                <li className="flex items-start gap-3">
                  <Share
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{color: accentHex}}
                    aria-hidden="true"
                  />
                  <span>
                    Tap the <strong className="text-white">Share</strong> button
                    in the Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Smartphone
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{color: accentHex}}
                    aria-hidden="true"
                  />
                  <span>
                    Scroll down and select{' '}
                    <strong className="text-white">Add to Home Screen</strong>{' '}
                    for full-screen offline use.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-[44px] w-full rounded-lg bg-white/10 py-2 text-sm font-medium text-white transition-colors hover:bg-white/16"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <p className="text-xs leading-relaxed text-slate-400">
      Open this page on Android Chrome or iOS Safari to install free offline to
      your home screen.
    </p>
  );
};
