import React from 'react';
import {Mic, RotateCcw} from 'lucide-react';
import type {MoodId, ScapeId, WallpaperSettings} from '../types/wallpaper';
import {MOOD_LIST, SCAPE_LIST} from '../utils/wallpaperPresets';

interface AtmosphereTabProps {
  settings: WallpaperSettings;
  accentHex: string;
  micListening: boolean;
  micError: string | null;
  onUpdate: (patch: Partial<WallpaperSettings>) => void;
  onReset: () => void;
}

export const AtmosphereTab: React.FC<AtmosphereTabProps> = ({
  settings,
  accentHex,
  micListening,
  micError,
  onUpdate,
  onReset,
}) => {
  const sliderStyle = {'--slider-accent': accentHex} as React.CSSProperties;

  return (
    <div className="space-y-6">
      {/* Travel Scapes */}
      <section aria-labelledby="scape-heading">
        <div className="flex items-baseline justify-between">
          <h3 id="scape-heading" className="text-xs font-medium text-slate-300">
            Travel Scape
          </h3>
          <span className="text-xs text-slate-400">
            {SCAPE_LIST.find((s) => s.id === settings.scapeId)?.region}
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {SCAPE_LIST.map((scape) => {
            const active = settings.scapeId === scape.id;
            return (
              <button
                key={scape.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({scapeId: scape.id as ScapeId})}
                className={`min-h-[52px] rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? 'border-white/40 bg-white/12 text-white'
                    : 'border-white/8 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <div className="text-xs font-medium leading-snug">
                  {scape.name}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {scape.region}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mood Lighting */}
      <section aria-labelledby="mood-heading">
        <h3 id="mood-heading" className="text-xs font-medium text-slate-300">
          Mood Lighting
        </h3>
        <div className="mt-2.5 space-y-1.5">
          {MOOD_LIST.map((mood) => {
            const active = settings.moodId === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({moodId: mood.id as MoodId})}
                className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? 'border-white/40 bg-white/12 text-white'
                    : 'border-white/8 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 rounded-full border border-white/20"
                  style={{
                    background: `linear-gradient(135deg, ${mood.accentHex}, ${mood.secondaryHex})`,
                  }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium">{mood.name}</span>
                  <span className="block truncate text-[11px] text-slate-400">
                    {mood.subtitle}
                  </span>
                </span>
                {active && (
                  <span
                    className="text-[11px] font-medium"
                    style={{color: mood.accentHex}}
                  >
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Motion & Lighting Sliders */}
      <section aria-labelledby="motion-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 id="motion-heading" className="text-xs font-medium text-slate-300">
            Motion & Light
          </h3>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2 text-xs text-slate-400 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-animation-speed" className="text-slate-200">
              Animation Speed
            </label>
            <span className="font-mono text-slate-400 tabular-nums">
              {settings.animationSpeed.toFixed(1)}x
            </span>
          </div>
          <input
            id="slider-animation-speed"
            type="range"
            min="0.2"
            max="3.0"
            step="0.1"
            value={settings.animationSpeed}
            onChange={(e) =>
              onUpdate({animationSpeed: parseFloat(e.target.value)})
            }
            style={sliderStyle}
            className="studio-slider mt-1"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-snow-speed" className="text-slate-200">
              Atmosphere Drift
            </label>
            <span className="font-mono text-slate-400 tabular-nums">
              {settings.snowSpeed.toFixed(1)}x
            </span>
          </div>
          <input
            id="slider-snow-speed"
            type="range"
            min="0.2"
            max="3.0"
            step="0.1"
            value={settings.snowSpeed}
            onChange={(e) => onUpdate({snowSpeed: parseFloat(e.target.value)})}
            style={sliderStyle}
            className="studio-slider mt-1"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-glow" className="text-slate-200">
              Aura Glow Intensity
            </label>
            <span className="font-mono text-slate-400 tabular-nums">
              {Math.round(settings.glowIntensity * 100)}%
            </span>
          </div>
          <input
            id="slider-glow"
            type="range"
            min="0.3"
            max="2.0"
            step="0.1"
            value={settings.glowIntensity}
            onChange={(e) =>
              onUpdate({glowIntensity: parseFloat(e.target.value)})
            }
            style={sliderStyle}
            className="studio-slider mt-1"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-mandala" className="text-slate-200">
              Mandala Sway
            </label>
            <span className="font-mono text-slate-400 tabular-nums">
              {settings.mandalaDrift === 0
                ? 'Still'
                : `${settings.mandalaDrift.toFixed(2)}`}
            </span>
          </div>
          <input
            id="slider-mandala"
            type="range"
            min="0"
            max="1.5"
            step="0.05"
            value={settings.mandalaDrift}
            onChange={(e) =>
              onUpdate({mandalaDrift: parseFloat(e.target.value)})
            }
            style={sliderStyle}
            className="studio-slider mt-1"
          />
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Blending Souls Selector */}
      <section aria-labelledby="souls-heading">
        <h3 id="souls-heading" className="text-xs font-medium text-slate-300">
          Blending Souls
        </h3>
        <div
          className="mt-2.5 grid grid-cols-4 gap-1.5 rounded-xl bg-white/[0.04] p-1"
          role="group"
          aria-label="Number of walking silhouettes"
        >
          {[1, 2, 3, 4].map((n) => {
            const active = settings.soulsCount === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({soulsCount: n})}
                className={`min-h-[40px] rounded-lg text-xs font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {n === 1 ? '1' : n === 4 ? '4+' : `${n}`}
              </button>
            );
          })}
        </div>
      </section>

      {/* Scene Layer Toggles */}
      <section aria-labelledby="layers-heading" className="space-y-2">
        <h3 id="layers-heading" className="text-xs font-medium text-slate-300">
          Visual Layers
        </h3>

        <ToggleRow
          label="Two-Bird Mandala"
          checked={settings.showMandala}
          accentHex={accentHex}
          onChange={(v) => onUpdate({showMandala: v})}
        />
        <ToggleRow
          label="Spectrum Visualiser"
          checked={settings.showSpectrum}
          accentHex={accentHex}
          onChange={(v) => onUpdate({showSpectrum: v})}
        />
        <ToggleRow
          label="Lock Screen Clock"
          checked={settings.clockOverlay}
          accentHex={accentHex}
          onChange={(v) => onUpdate({clockOverlay: v})}
        />
        <ToggleRow
          label={
            micListening ? 'Audio Reactive (Listening)' : 'Audio Reactive (Mic)'
          }
          checked={settings.audioReactive}
          accentHex={accentHex}
          icon={<Mic className="h-3.5 w-3.5" aria-hidden="true" />}
          onChange={(v) => onUpdate({audioReactive: v})}
        />
        {micError && (
          <p role="status" className="text-[11px] leading-snug text-amber-200/90">
            {micError}
          </p>
        )}
      </section>
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  checked: boolean;
  accentHex: string;
  icon?: React.ReactNode;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  checked,
  accentHex,
  icon,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3.5 text-left transition-colors hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
  >
    <span className="flex items-center gap-2 text-xs font-medium text-slate-200">
      {icon}
      <span>{label}</span>
    </span>
    <span
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
      style={{backgroundColor: checked ? accentHex : 'rgba(255,255,255,0.18)'}}
    >
      <span
        className={`h-3.5 w-3.5 transform rounded-full bg-[#040712] transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
  </button>
);
