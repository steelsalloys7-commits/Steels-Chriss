import type {ExportFormatId, WallpaperSettings} from '../types/wallpaper';
import {getExportDimensions} from './wallpaperMath';
import {MOOD_PRESETS} from './wallpaperPresets';
import {
  createSceneState,
  loadMandalaImage,
  renderWallpaperFrame,
  stepSceneState,
} from './wallpaperRenderer';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportWallpaperPng(
  formatId: ExportFormatId,
  settings: WallpaperSettings
): Promise<string> {
  const spec = getExportDimensions(formatId);
  const offscreen = document.createElement('canvas');
  offscreen.width = spec.width;
  offscreen.height = spec.height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 4K canvas context.');
  }

  let mandalaImg: HTMLImageElement | null = null;
  try {
    mandalaImg = await loadMandalaImage();
  } catch {
    mandalaImg = null;
  }

  const state = createSceneState(2026);
  const mood = MOOD_PRESETS[settings.moodId];
  // Warm the phase slightly so ribbons and spectrum bars sit in a graceful composition
  stepSceneState(state, 0.05, settings, mood);
  state.elapsed = 1.85;

  renderWallpaperFrame(
    ctx,
    spec.width,
    spec.height,
    state,
    settings,
    mandalaImg,
    false
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    offscreen.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('Unable to encode PNG image.');
  }

  const filename = `solstice-bonds-${settings.scapeId}-${settings.moodId}-${spec.width}x${spec.height}.png`;
  triggerDownload(blob, filename);
  return filename;
}

function chooseVideoMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

export interface VideoExportOptions {
  formatId: ExportFormatId;
  settings: WallpaperSettings;
  durationSeconds: number;
  onProgress?: (percent: number) => void;
}

export async function exportWallpaperVideo({
  formatId,
  settings,
  durationSeconds,
  onProgress,
}: VideoExportOptions): Promise<string> {
  const mimeType = chooseVideoMimeType();
  if (!mimeType) {
    throw new Error('Video recording is not supported in this browser. Try exporting a 4K PNG instead.');
  }

  const spec = getExportDimensions(formatId);
  // Cap live recording canvas at 1080x1920 or 1920x1080 for smooth real-time encoding on phones
  const scaleFactor = Math.min(1, 1920 / Math.max(spec.width, spec.height));
  const width = Math.round((spec.width * scaleFactor) / 2) * 2;
  const height = Math.round((spec.height * scaleFactor) / 2) * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize video canvas context.');
  }

  let mandalaImg: HTMLImageElement | null = null;
  try {
    mandalaImg = await loadMandalaImage();
  } catch {
    mandalaImg = null;
  }

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const state = createSceneState(2026);
  const mood = MOOD_PRESETS[settings.moodId];

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, {type: mimeType}));
    };
    recorder.onerror = () => reject(new Error('Video recording failed.'));
  });

  recorder.start();
  const startMs = performance.now();
  let lastMs = startMs;
  const targetMs = durationSeconds * 1000;

  await new Promise<void>((resolve) => {
    const tick = (nowMs: number) => {
      const elapsedMs = nowMs - startMs;
      const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;

      stepSceneState(state, dt, settings, mood);
      renderWallpaperFrame(ctx, width, height, state, settings, mandalaImg, false);
      onProgress?.(Math.min(100, Math.round((elapsedMs / targetMs) * 100)));

      if (elapsedMs >= targetMs) {
        recorder.stop();
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const blob = await done;
  stream.getTracks().forEach((t) => t.stop());
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const filename = `solstice-bonds-${settings.scapeId}-${settings.moodId}-${durationSeconds}s.${ext}`;
  triggerDownload(blob, filename);
  return filename;
}
