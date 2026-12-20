import React, {useRef, useState} from 'react';
import {
  Activity,
  BookOpen,
  Camera,
  Coffee,
  Compass,
  Copy,
  Gamepad2,
  Leaf,
  Music,
  Palette,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BondProfile,
  EmblemMode,
  InterestSymbolId,
  SoulNode,
} from '../types/wallpaper';
import {
  AURA_SWATCHES,
  formatBondDateLabel,
  INTEREST_SYMBOLS,
  MAX_BOND_PROFILES,
  MAX_INTERESTS,
  MAX_SOULS,
} from '../utils/bondLogic';
import {processEmblemImageFile} from '../utils/emblemStore';

interface BondsTabProps {
  profiles: BondProfile[];
  activeBond: BondProfile;
  emblemDataUrl: string | null;
  accentHex: string;
  onSelectProfile: (id: string) => void;
  onCreateProfile: () => void;
  onDuplicateProfile: () => void;
  onDeleteProfile: (id: string) => void;
  onUpdateBond: (patch: Partial<BondProfile>) => void;
  onSaveEmblem: (dataUrl: string) => Promise<void>;
  onRemoveEmblem: () => Promise<void>;
}

const INTEREST_ICON_MAP: Record<InterestSymbolId, React.ReactNode> = {
  music: <Music className="h-3.5 w-3.5" aria-hidden="true" />,
  travel: <Compass className="h-3.5 w-3.5" aria-hidden="true" />,
  art: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
  nature: <Leaf className="h-3.5 w-3.5" aria-hidden="true" />,
  books: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
  stars: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
  coffee: <Coffee className="h-3.5 w-3.5" aria-hidden="true" />,
  camera: <Camera className="h-3.5 w-3.5" aria-hidden="true" />,
  fitness: <Activity className="h-3.5 w-3.5" aria-hidden="true" />,
  gaming: <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />,
};

export const BondsTab: React.FC<BondsTabProps> = ({
  profiles,
  activeBond,
  emblemDataUrl,
  accentHex,
  onSelectProfile,
  onCreateProfile,
  onDuplicateProfile,
  onDeleteProfile,
  onUpdateBond,
  onSaveEmblem,
  onRemoveEmblem,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const dateLabel = formatBondDateLabel(activeBond.date);

  const handleToggleInterest = (id: InterestSymbolId) => {
    const exists = activeBond.interests.includes(id);
    if (exists) {
      onUpdateBond({
        interests: activeBond.interests.filter((item) => item !== id),
      });
      return;
    }
    if (activeBond.interests.length >= MAX_INTERESTS) return;
    onUpdateBond({interests: [...activeBond.interests, id]});
  };

  const handleSoulChange = (idx: number, patch: Partial<SoulNode>) => {
    const next = activeBond.souls.map((s, i) =>
      i === idx ? {...s, ...patch} : s
    );
    onUpdateBond({souls: next});
  };

  const handleAddSoul = () => {
    if (activeBond.souls.length >= MAX_SOULS) return;
    const nextIdx = activeBond.souls.length;
    onUpdateBond({
      souls: [
        ...activeBond.souls,
        {
          id: `soul-${Date.now().toString(36)}`,
          label: `Soul ${nextIdx + 1}`,
          color: AURA_SWATCHES[nextIdx % AURA_SWATCHES.length],
        },
      ],
    });
  };

  const handleRemoveSoul = (idx: number) => {
    if (activeBond.souls.length <= 1) return;
    onUpdateBond({souls: activeBond.souls.filter((_, i) => i !== idx)});
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await processEmblemImageFile(file);
      await onSaveEmblem(dataUrl);
      onUpdateBond({emblemMode: 'photo'});
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not load that photo.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Local Bond Profiles Switcher */}
      <section aria-labelledby="profiles-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="profiles-heading" className="text-xs font-medium text-slate-300">
            Local profiles
          </h3>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {profiles.length}/{MAX_BOND_PROFILES}
          </span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {profiles.map((profile) => {
            const active = profile.id === activeBond.id;
            const c0 = profile.souls[0]?.color ?? '#00f5ff';
            const c1 =
              profile.souls[profile.souls.length - 1]?.color ?? '#ff23c3';
            return (
              <button
                key={profile.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectProfile(profile.id)}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-3 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 rounded-full"
                  style={{
                    background: `linear-gradient(135deg, ${c0}, ${c1})`,
                  }}
                />
                <span>{profile.title}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={profiles.length >= MAX_BOND_PROFILES}
            onClick={onCreateProfile}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-2.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.12] disabled:opacity-40 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
          <button
            type="button"
            disabled={profiles.length >= MAX_BOND_PROFILES}
            onClick={onDuplicateProfile}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] px-2.5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.12] disabled:opacity-40 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            disabled={profiles.length <= 1}
            onClick={() => onDeleteProfile(activeBond.id)}
            aria-label="Delete active bond profile"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-white/[0.05] text-slate-300 transition-colors hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Bond Name, Date, and Vow */}
      <section aria-labelledby="identity-heading" className="space-y-3">
        <h3 id="identity-heading" className="text-xs font-medium text-slate-300">
          Bond identity
        </h3>

        <div>
          <label
            htmlFor="bond-title-input"
            className="block text-[11px] text-slate-400"
          >
            Bond name
          </label>
          <input
            id="bond-title-input"
            type="text"
            maxLength={36}
            value={activeBond.title}
            onChange={(e) => onUpdateBond({title: e.target.value})}
            placeholder="Solstice Bond"
            className="mt-1 min-h-[42px] w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs text-white placeholder-slate-500 focus:border-white/40 focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="bond-date-input"
              className="block text-[11px] text-slate-400"
            >
              Bond date (optional)
            </label>
            {dateLabel && (
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                {dateLabel}
              </span>
            )}
          </div>
          <input
            id="bond-date-input"
            type="date"
            value={activeBond.date}
            onChange={(e) => onUpdateBond({date: e.target.value})}
            className="mt-1 min-h-[42px] w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs text-white focus:border-white/40 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="bond-vow-input"
            className="block text-[11px] text-slate-400"
          >
            Quiet vow
          </label>
          <textarea
            id="bond-vow-input"
            rows={2}
            maxLength={140}
            value={activeBond.vow}
            onChange={(e) => onUpdateBond({vow: e.target.value})}
            placeholder="A line that reflects your bond..."
            className="mt-1 w-full resize-none rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-white placeholder-slate-500 focus:border-white/40 focus:outline-none"
          />
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Central Emblem: Geometry / Photo / Mandala */}
      <section aria-labelledby="emblem-heading" className="space-y-3">
        <h3 id="emblem-heading" className="text-xs font-medium text-slate-300">
          Central emblem
        </h3>

        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.05] p-1"
          role="group"
          aria-label="Central emblem mode"
        >
          {(
            [
              {id: 'geometry', label: 'Geometry'},
              {id: 'photo', label: 'Photo'},
              {id: 'mandala', label: 'Mandala'},
            ] as {id: EmblemMode; label: string}[]
          ).map((mode) => {
            const active = activeBond.emblemMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateBond({emblemMode: mode.id})}
                className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/20 bg-[#040712]">
            {emblemDataUrl ? (
              <img
                src={emblemDataUrl}
                alt="Uploaded bond emblem preview"
                className="h-full w-full object-cover"
              />
            ) : activeBond.emblemMode === 'mandala' ? (
              <img
                src="/mandala.png"
                alt="Two-bird mandala emblem preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="h-full w-full"
                style={{
                  background: `radial-gradient(circle, ${
                    activeBond.souls[0]?.color ?? accentHex
                  } 0%, ${
                    activeBond.souls[activeBond.souls.length - 1]?.color ??
                    '#0a1026'
                  } 70%, #040712 100%)`,
                }}
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
                aria-label="Upload local photo emblem"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/12 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{uploading ? 'Saving...' : 'Upload photo'}</span>
              </button>

              {emblemDataUrl && (
                <button
                  type="button"
                  onClick={() => void onRemoveEmblem()}
                  aria-label="Remove uploaded photo"
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 transition-colors hover:bg-rose-500/20 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="text-[11px] leading-snug text-slate-400">
              Photos stay private on this device and are excluded from sync links.
            </p>
          </div>
        </div>

        {uploadError && (
          <p role="alert" className="text-[11px] text-rose-300">
            {uploadError}
          </p>
        )}
      </section>

      <hr className="border-white/8" />

      {/* Souls & Custom Aura Colors */}
      <section aria-labelledby="auras-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 id="auras-heading" className="text-xs font-medium text-slate-300">
            Souls & auras
          </h3>
          <button
            type="button"
            disabled={activeBond.souls.length >= MAX_SOULS}
            onClick={handleAddSoul}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 text-[11px] font-medium text-slate-100 transition-colors hover:bg-white/[0.12] disabled:opacity-40 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            <span>Add soul</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {activeBond.souls.map((soul, idx) => (
            <div
              key={soul.id}
              className="space-y-2 rounded-xl bg-white/[0.04] p-2.5"
            >
              <div className="flex items-center gap-2">
                <label className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-white/25">
                  <span
                    aria-hidden="true"
                    className="h-full w-full"
                    style={{backgroundColor: soul.color}}
                  />
                  <input
                    type="color"
                    aria-label={`Choose aura color for ${soul.label}`}
                    value={soul.color}
                    onChange={(e) =>
                      handleSoulChange(idx, {color: e.target.value})
                    }
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>

                <input
                  type="text"
                  maxLength={18}
                  aria-label={`Soul ${idx + 1} name`}
                  value={soul.label}
                  onChange={(e) =>
                    handleSoulChange(idx, {label: e.target.value})
                  }
                  placeholder={`Soul ${idx + 1}`}
                  className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#040712]/60 px-2.5 text-xs text-white placeholder-slate-500 focus:border-white/35 focus:outline-none"
                />

                {activeBond.souls.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSoul(idx)}
                    aria-label={`Remove ${soul.label}`}
                    className="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-500/20 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {AURA_SWATCHES.map((hex) => {
                  const selected = soul.color.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set ${soul.label} aura to ${hex}`}
                      aria-pressed={selected}
                      onClick={() => handleSoulChange(idx, {color: hex})}
                      className={`h-6 w-6 rounded-full transition-transform focus-visible:outline-2 focus-visible:outline-white ${
                        selected
                          ? 'scale-110 ring-2 ring-white ring-offset-1 ring-offset-[#070b1a]'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{backgroundColor: hex}}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Drifting Interest Symbols */}
      <section aria-labelledby="interests-heading" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 id="interests-heading" className="text-xs font-medium text-slate-300">
            Interest symbols
          </h3>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {activeBond.interests.length}/{MAX_INTERESTS}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {INTEREST_SYMBOLS.map((sym) => {
            const active = activeBond.interests.includes(sym.id);
            const disabled =
              !active && activeBond.interests.length >= MAX_INTERESTS;
            return (
              <button
                key={sym.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => handleToggleInterest(sym.id)}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-3 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-white ${
                  active
                    ? 'bg-white text-[#040712]'
                    : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]'
                }`}
              >
                {INTEREST_ICON_MAP[sym.id]}
                <span>{sym.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
