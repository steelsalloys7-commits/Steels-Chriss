import React, {useEffect, useRef} from 'react';
import type {BondProfile, WallpaperSettings} from '../types/wallpaper';
import {loadDataUrlImage} from '../utils/emblemStore';
import {
  createEnergyFieldState,
  loadMandalaImage,
  renderEnergyFieldFrame,
  stepEnergyFieldState,
  triggerFieldRipple,
  type EnergyFieldState,
} from '../utils/energyFieldRenderer';

interface WallpaperCanvasProps {
  settings: WallpaperSettings;
  bondProfile: BondProfile;
  emblemDataUrl: string | null;
  audioBinsRef: React.MutableRefObject<Float32Array>;
  audioActiveRef: React.MutableRefObject<boolean>;
  onTapCanvas: () => void;
  onDoubleTapCanvas?: () => void;
}

export const WallpaperCanvas: React.FC<WallpaperCanvasProps> = ({
  settings,
  bondProfile,
  emblemDataUrl,
  audioBinsRef,
  audioActiveRef,
  onTapCanvas,
  onDoubleTapCanvas,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef<WallpaperSettings>(settings);
  const bondRef = useRef<BondProfile>(bondProfile);
  const stateRef = useRef<EnergyFieldState | null>(null);
  const emblemImgRef = useRef<HTMLImageElement | null>(null);
  const pointerDownRef = useRef(false);
  const lastDragRippleRef = useRef(0);
  const lastTapTimeRef = useRef(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    bondRef.current = bondProfile;
  }, [bondProfile]);

  useEffect(() => {
    let cancelled = false;
    if (!emblemDataUrl) {
      emblemImgRef.current = null;
      return;
    }
    loadDataUrlImage(emblemDataUrl)
      .then((img) => {
        if (!cancelled) {
          emblemImgRef.current = img;
        }
      })
      .catch(() => {
        if (!cancelled) {
          emblemImgRef.current = null;
        }
      });
    return () => {
      cancelled = true;
    };
  }, [emblemDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const state = createEnergyFieldState(2026);
    stateRef.current = state;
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

    // Trigger one gentle welcome ripple at boot so the field feels alive right away
    triggerFieldRipple(
      state,
      0.5,
      0.43,
      canvas.width,
      canvas.height,
      bondRef.current,
      settingsRef.current,
      0.85
    );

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
      const currentBond = bondRef.current;
      const effectiveSettings = prefersReducedMotion
        ? {...currentSettings, animationSpeed: 0.25, snowSpeed: 0.2}
        : currentSettings;

      stepEnergyFieldState(
        state,
        dt,
        effectiveSettings,
        currentBond,
        audioBinsRef.current,
        audioActiveRef.current
      );
      renderEnergyFieldFrame(
        ctx,
        canvas.width,
        canvas.height,
        state,
        effectiveSettings,
        currentBond,
        mandalaImg,
        emblemImgRef.current,
        audioActiveRef.current
      );

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      stateRef.current = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [audioActiveRef, audioBinsRef]);

  const spawnAtEvent = (
    e: React.PointerEvent<HTMLCanvasElement>,
    strength = 1.05
  ) => {
    const canvas = canvasRef.current;
    const state = stateRef.current;
    if (!canvas || !state) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    triggerFieldRipple(
      state,
      normX,
      normY,
      canvas.width,
      canvas.height,
      bondRef.current,
      settingsRef.current,
      strength
    );
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerDownRef.current = true;
    lastDragRippleRef.current = performance.now();
    spawnAtEvent(e, 1.15);

    const now = performance.now();
    if (now - lastTapTimeRef.current < 300) {
      onDoubleTapCanvas?.();
      lastTapTimeRef.current = 0;
    } else {
      lastTapTimeRef.current = now;
      onTapCanvas();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointerDownRef.current) return;
    const now = performance.now();
    if (now - lastDragRippleRef.current < 130) return;
    lastDragRippleRef.current = now;
    spawnAtEvent(e, 0.72);
  };

  const handlePointerUp = () => {
    pointerDownRef.current = false;
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="live-wallpaper-canvas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      aria-label="Solstice Bonds interactive live wallpaper canvas. Tap or drag to send energy ripples connecting souls."
      className="fixed inset-0 block h-full w-full cursor-pointer select-none touch-none"
    />
  );
};
