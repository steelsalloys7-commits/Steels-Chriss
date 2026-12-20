import React, {useState} from 'react';
import {ChevronDown, Mic, RotateCcw} from 'lucide-react';
import type {
  EnergyStateId,
  FieldModeId,
  WallpaperSettings,
} from '../types/wallpaper';
import {
  ENERGY_STATE_MAP,
  ENERGY_STATES,
  FIELD_MODES,
} from '../utils/bondLogic';
import {MOOD_PRESETS, SPEED_PRESETS} from '../utils/wallpaperPresets';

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
  const [depthOpen, setDepthOpen] = useState(false);
  const sliderStyle = {'--slider-accent': accentHex} as React.CSSProperties;
  const activeEnergy = ENERGY_STATE_MAP[settings.energyState];
  const activeField = FIELD_MODES.find((f) => f.id === settings.fieldMode);

  const handleSelectEnergyState = (id: EnergyStateId) => {
    const preset = ENERGY_STATE_MAP[id];
    onUpdate({
      energyState: id,
      moodId: preset.linkedMoodId,
    });
  };

  return (
    <div className="space-y-5">
      {/* Light Geometry Field Modes */}
      <section aria-labelledby="field-heading">
        <div className="flex items-baseline justify-between gap-2">
          <h3 id="field-heading" className="text-xs font-medium text-slate-300">
            Field geometry
          </h3>
          <span className="truncate text-[11px] text-slate-400">
            {activeField?.name}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {FIELD_MODES.map((mode) => {
            const active = settings.fieldMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({fieldMode: mode.id as FieldModeId})}
                className={`min-h-[46px] rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap truncate focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {mode.name}
              </button>
            );
          })}
        </div>
      </section>

      {/* Relationship Energy States */}
      <section aria-labelledby="energy-heading">
        <div className="flex items-baseline justify-between">
          <h3 id="energy-heading" className="text-xs font-medium text-slate-300">
            Energy state
          </h3>
          <span className="text-[11px] text-slate-400">
            {activeEnergy?.subtitle}
          </span>
        </div>
        <div
          className="mt-2.5 grid grid-cols-5 gap-2"
          role="group"
          aria-label="Relationship energy states"
        >
          {ENERGY_STATES.map((state) => {
            const active = settings.energyState === state.id;
            const mood = MOOD_PRESETS[state.linkedMoodId];
            return (
              <button
                key={state.id}
                type="button"
                aria-pressed={active}
                aria-label={`${state.name} energy state`}
                onClick={() => handleSelectEnergyState(state.id)}
                className="group flex min-h-[60px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-1.5 transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span
                  aria-hidden="true"
                  className={`h-8 w-8 rounded-full transition-transform ${
                    active
                      ? 'scale-105 ring-2 ring-white ring-offset-2 ring-offset-[#070b1a]'
                      : 'opacity-85 group-hover:opacity-100'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${mood.accentHex}, ${mood.secondaryHex})`,
                  }}
                />
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    active ? 'font-medium text-white' : 'text-slate-400'
                  }`}
                >
                  {state.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Speed presets + master slider */}
      <section aria-labelledby="speed-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="speed-heading" className="text-xs font-medium text-slate-300">
            Pace
          </h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {settings.animationSpeed.toFixed(1)}x
          </span>
        </div>

        <div
          className="grid grid-cols-4 gap-1 rounded-xl bg-white/[0.05] p-1"
          role="group"
          aria-label="Animation speed presets"
        >
          {SPEED_PRESETS.map((preset) => {
            const active = Math.abs(settings.animationSpeed - preset.value) < 0.05;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({animationSpeed: preset.value})}
                className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <label htmlFor="slider-animation-speed" className="sr-only">
          Animation Speed
        </label>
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
          className="studio-slider"
        />
      </section>

      <p className="text-[11px] leading-relaxed text-slate-400">
        Tap or drag anywhere on the open wallpaper to send glowing ripples across your soul nodes.
      </p>

      <hr className="border-white/8" />

      {/* Collapsible Depth & Layer Controls */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={depthOpen}
            aria-controls="fine-tune-depth-panel"
            onClick={() => setDepthOpen((prev) => !prev)}
            className="flex min-h-[44px] flex-1 items-center justify-between rounded-xl bg-white/[0.05] px-3.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span>Fine-tune depth</span>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${
                depthOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Reset field settings"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {depthOpen && (
          <div id="fine-tune-depth-panel" className="space-y-4 pt-1">
            <SliderRow
              id="slider-particle-density"
              label="Star Dust Density"
              valueText={`${Math.round(settings.particleDensity * 100)}%`}
              min={0.2}
              max={2.0}
              step={0.1}
              value={settings.particleDensity}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({particleDensity: v})}
            />

            <SliderRow
              id="slider-horizon-haze"
              label="Aura Haze"
              valueText={`${Math.round(settings.horizonHaze * 100)}%`}
              min={0}
              max={1}
              step={0.05}
              value={settings.horizonHaze}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({horizonHaze: v})}
            />

            <SliderRow
              id="slider-ribbon-intensity"
              label="Field Geometry"
              valueText={
                settings.ribbonIntensity <= 0.01
                  ? 'Soft'
                  : `${Math.round(settings.ribbonIntensity * 100)}%`
              }
              min={0}
              max={1.5}
              step={0.05}
              value={settings.ribbonIntensity}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({ribbonIntensity: v})}
            />

            <SliderRow
              id="slider-vignette-depth"
              label="Edge Vignette"
              valueText={`${Math.round(settings.vignetteDepth * 100)}%`}
              min={0}
              max={1}
              step={0.05}
              value={settings.vignetteDepth}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({vignetteDepth: v})}
            />

            <SliderRow
              id="slider-snow-speed"
              label="Ambient Drift"
              valueText={`${settings.snowSpeed.toFixed(1)}x`}
              min={0.2}
              max={3.0}
              step={0.1}
              value={settings.snowSpeed}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({snowSpeed: v})}
            />

            <SliderRow
              id="slider-glow"
              label="Aura Glow"
              valueText={`${Math.round(settings.glowIntensity * 100)}%`}
              min={0.3}
              max={2.0}
              step={0.1}
              value={settings.glowIntensity}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({glowIntensity: v})}
            />

            <SliderRow
              id="slider-mandala"
              label="Core Sway"
              valueText={
                settings.mandalaDrift === 0
                  ? 'Still'
                  : settings.mandalaDrift.toFixed(2)
              }
              min={0}
              max={1.5}
              step={0.05}
              value={settings.mandalaDrift}
              sliderStyle={sliderStyle}
              onChange={(v) => onUpdate({mandalaDrift: v})}
            />

            <hr className="border-white/8" />

            <div className="space-y-1.5">
              <ToggleRow
                label="Central Emblem"
                checked={settings.showMandala}
                accentHex={accentHex}
                onChange={(v) => onUpdate({showMandala: v})}
              />
              <ToggleRow
                label="Spectrum Ring"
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
                  micListening
                    ? 'Audio Reactive (Listening)'
                    : 'Audio Reactive (Mic)'
                }
                checked={settings.audioReactive}
                accentHex={accentHex}
                icon={<Mic className="h-3.5 w-3.5" aria-hidden="true" />}
                onChange={(v) => onUpdate({audioReactive: v})}
              />
              {micError && (
                <p
                  role="status"
                  className="text-[11px] leading-snug text-amber-200/90"
                >
                  {micError}
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

interface SliderRowProps {
  id: string;
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  sliderStyle: React.CSSProperties;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  id,
  label,
  valueText,
  min,
  max,
  step,
  value,
  sliderStyle,
  onChange,
}) => (
  <div>
    <div className="flex items-center justify-between text-xs">
      <label htmlFor={id} className="text-slate-200">
        {label}
      </label>
      <span className="font-mono text-slate-400 tabular-nums">{valueText}</span>
    </div>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={sliderStyle}
      className="studio-slider mt-1"
    />
  </div>
);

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
    className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-white/[0.04] px-3.5 text-left transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
