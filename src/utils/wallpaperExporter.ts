import type {
  BondProfile,
  ExportFormatId,
  WallpaperSettings,
} from '../types/wallpaper';
import {DEFAULT_BOND_PROFILE} from './bondLogic';
import {loadDataUrlImage} from './emblemStore';
import {
  createEnergyFieldState,
  loadMandalaImage,
  renderEnergyFieldFrame,
  stepEnergyFieldState,
  triggerFieldRipple,
} from './energyFieldRenderer';
import {getExportDimensions} from './wallpaperMath';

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

async function resolveImages(
  bond: BondProfile,
  emblemDataUrl: string | null
): Promise<{
  mandalaImg: HTMLImageElement | null;
  emblemImg: HTMLImageElement | null;
}> {
  let mandalaImg: HTMLImageElement | null = null;
  let emblemImg: HTMLImageElement | null = null;
  if (bond.emblemMode === 'mandala') {
    try {
      mandalaImg = await loadMandalaImage();
    } catch {
      mandalaImg = null;
    }
  }
  if (bond.emblemMode === 'photo' && emblemDataUrl) {
    try {
      emblemImg = await loadDataUrlImage(emblemDataUrl);
    } catch {
      emblemImg = null;
    }
  }
  return {mandalaImg, emblemImg};
}

function safeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'bond'
  );
}

export async function exportWallpaperPng(
  formatId: ExportFormatId,
  settings: WallpaperSettings,
  bondProfile: BondProfile = DEFAULT_BOND_PROFILE,
  emblemDataUrl: string | null = null
): Promise<string> {
  const spec = getExportDimensions(formatId);
  const offscreen = document.createElement('canvas');
  offscreen.width = spec.width;
  offscreen.height = spec.height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 4K canvas context.');
  }

  const {mandalaImg, emblemImg} = await resolveImages(
    bondProfile,
    emblemDataUrl
  );

  const state = createEnergyFieldState(2026);
  stepEnergyFieldState(state, 0.05, settings, bondProfile);
  state.elapsed = 1.85;
  triggerFieldRipple(
    state,
    0.5,
    0.43,
    spec.width,
    spec.height,
    bondProfile,
    settings,
    0.95
  );
  stepEnergyFieldState(state, 0.35, settings, bondProfile);

  renderEnergyFieldFrame(
    ctx,
    spec.width,
    spec.height,
    state,
    settings,
    bondProfile,
    mandalaImg,
    emblemImg,
    false
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    offscreen.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('Unable to encode PNG image.');
  }

  const filename = `solstice-${safeSlug(bondProfile.title)}-${settings.fieldMode}-${spec.width}x${spec.height}.png`;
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
  bondProfile?: BondProfile;
  emblemDataUrl?: string | null;
  durationSeconds: number;
  onProgress?: (percent: number) => void;
}

export async function exportWallpaperVideo({
  formatId,
  settings,
  bondProfile = DEFAULT_BOND_PROFILE,
  emblemDataUrl = null,
  durationSeconds,
  onProgress,
}: VideoExportOptions): Promise<string> {
  const mimeType = chooseVideoMimeType();
  if (!mimeType) {
    throw new Error(
      'Video recording is not supported in this browser. Try exporting a 4K PNG instead.'
    );
  }

  const spec = getExportDimensions(formatId);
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

  const {mandalaImg, emblemImg} = await resolveImages(
    bondProfile,
    emblemDataUrl
  );

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const state = createEnergyFieldState(2026);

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

      stepEnergyFieldState(state, dt, settings, bondProfile);
      renderEnergyFieldFrame(
        ctx,
        width,
        height,
        state,
        settings,
        bondProfile,
        mandalaImg,
        emblemImg,
        false
      );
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
  const filename = `solstice-${safeSlug(bondProfile.title)}-${settings.fieldMode}-${durationSeconds}s.${ext}`;
  triggerDownload(blob, filename);
  return filename;
}
