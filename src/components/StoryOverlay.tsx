import React, {useEffect, useState} from 'react';
import {ExternalLink} from 'lucide-react';
import type {MoodPreset, StoryChapter} from '../types/wallpaper';
import {calculateChapterProgress} from '../utils/wallpaperMath';

interface StoryOverlayProps {
  chapters: StoryChapter[];
  activeIndex: number;
  visible: boolean;
  secondsPerChapter: number;
  mood: MoodPreset;
  showClock: boolean;
  drawerOpen: boolean;
  zenMode: boolean;
  onAdvance: (delta: 1 | -1) => void;
}

export const StoryOverlay: React.FC<StoryOverlayProps> = ({
  chapters,
  activeIndex,
  visible,
  secondsPerChapter,
  mood,
  showClock,
  drawerOpen,
  zenMode,
  onAdvance,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [nowText, setNowText] = useState('');

  useEffect(() => {
    setElapsed(0);
  }, [activeIndex, secondsPerChapter, visible]);

  useEffect(() => {
    if (!visible || chapters.length === 0) return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const sec = (performance.now() - started) / 1000;
      setElapsed(sec);
      if (sec >= secondsPerChapter) {
        onAdvance(1);
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [activeIndex, chapters.length, onAdvance, secondsPerChapter, visible]);

  useEffect(() => {
    if (!showClock) return;
    const updateClock = () => {
      const now = new Date();
      setNowText(
        now.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
      );
    };
    updateClock();
    const t = window.setInterval(updateClock, 10000);
    return () => window.clearInterval(t);
  }, [showClock]);

  const chapter = chapters[activeIndex];
  const progress = calculateChapterProgress(elapsed, secondsPerChapter);

  return (
    <>
      {showClock && (
        <div
          className={`pointer-events-none fixed left-1/2 top-[max(3.5rem,env(safe-area-inset-top))] z-10 -translate-x-1/2 text-center transition-opacity duration-300 ${
            zenMode ? 'top-[max(4.5rem,env(safe-area-inset-top))]' : ''
          }`}
        >
          <p className="font-display text-5xl font-medium tracking-tight text-white/95 drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)] sm:text-6xl tabular-nums">
            {nowText}
          </p>
        </div>
      )}

      {visible && chapter && (
        <aside
          aria-label="Love story chapter overlay"
          className={`pointer-events-none fixed z-10 transition-all duration-500 ease-out ${
            drawerOpen
              ? 'bottom-24 left-6 right-6 sm:bottom-10 sm:left-8 sm:right-[410px]'
              : zenMode
              ? 'bottom-10 left-6 right-6 sm:bottom-12 sm:left-10 sm:right-auto sm:max-w-xl'
              : 'bottom-24 left-6 right-6 sm:bottom-10 sm:left-10 sm:right-auto sm:max-w-xl'
          }`}
        >
          <div className="rounded-xl bg-[#040712]/66 px-5 py-4 shadow-lg">
            <div className="flex items-center gap-2 text-xs text-slate-300/90 tabular-nums">
              <span>
                Chapter {activeIndex + 1} of {chapters.length}
              </span>
              <span aria-hidden="true">·</span>
              <span style={{color: mood.accentHex}}>Solstice Story</span>
            </div>

            <h2
              className="mt-1.5 font-display text-3xl font-semibold leading-tight tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.75)] sm:text-4xl"
              style={{textWrap: 'balance'}}
            >
              {chapter.title}
            </h2>

            <p className="mt-1.5 max-w-[46ch] text-sm leading-relaxed text-slate-100/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] sm:text-[15px]">
              {chapter.text}
            </p>

            {chapter.link && (
              <a
                href={chapter.link}
                target="_blank"
                rel="noopener noreferrer"
                className="pointer-events-auto mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 underline decoration-white/30 underline-offset-4 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>Read note</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}

            <div className="mt-3.5 h-[2px] w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full transition-[width] duration-150 ease-linear"
                style={{
                  width: `${progress}%`,
                  background: `linear-gradient(90deg, ${mood.accentHex}, ${mood.secondaryHex})`,
                }}
              />
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
