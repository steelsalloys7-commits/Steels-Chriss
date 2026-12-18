import React, {useEffect, useRef} from 'react';
import type {WallpaperSettings} from '../types/wallpaper';
import {MOOD_PRESETS} from '../utils/wallpaperPresets';
import {
  createSceneState,
  loadMandalaImage,
  renderWallpaperFrame,
  stepSceneState,
} from '../utils/wallpaperRenderer';

interface WallpaperCanvasProps {
  settings: WallpaperSettings;
  audioBinsRef: React.MutableRefObject<Float32Array>;
  audioActiveRef: React.MutableRefObject<boolean>;
  onTapCanvas: () => void;
}

export const WallpaperCanvas: React.FC<WallpaperCanvasProps> = ({
  settings,
  audioBinsRef,
  audioActiveRef,
  onTapCanvas,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef<WallpaperSettings>(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const state = createSceneState(2026);
    let mandalaImg: HTMLImageElement | null = null;
    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    loadMandalaImage()
      .then((img) => {
        if (!disposed) {
          mandalaImg = img;
        }
      })
      .catch(() => {
        // Fallback geometric emblem renders automatically
      });

    const loop = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const currentSettings = settingsRef.current;
      const mood = MOOD_PRESETS[currentSettings.moodId];
      const effectiveSettings = prefersReducedMotion
        ? {...currentSettings, animationSpeed: 0.25, snowSpeed: 0.2}
        : currentSettings;

      stepSceneState(
        state,
        dt,
        effectiveSettings,
        mood,
        audioBinsRef.current,
        audioActiveRef.current
      );
      renderWallpaperFrame(
        ctx,
        canvas.width,
        canvas.height,
        state,
        effectiveSettings,
        mandalaImg,
        audioActiveRef.current
      );

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [audioActiveRef, audioBinsRef]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="live-wallpaper-canvas"
      onClick={onTapCanvas}
      aria-label="Solstice Bonds live wallpaper canvas"
      className="fixed inset-0 block h-full w-full cursor-pointer select-none touch-manipulation"
    />
  );
};
