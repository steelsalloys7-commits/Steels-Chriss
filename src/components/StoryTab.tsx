import React, {useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {StoryChapter, WallpaperSettings} from '../types/wallpaper';
import {copyTextSafely, safeOpenExternalLink} from '../utils/platformLinks';
import {validateChapterInput} from '../utils/wallpaperMath';

interface StoryTabProps {
  chapters: StoryChapter[];
  activeIndex: number;
  settings: WallpaperSettings;
  accentHex: string;
  onUpdateSettings: (patch: Partial<WallpaperSettings>) => void;
  onSelectChapter: (index: number) => void;
  onAddChapter: (title: string, text: string, link: string) => void;
  onUpdateChapter: (id: string, title: string, text: string, link: string) => void;
  onDeleteChapter: (id: string) => void;
  onMoveChapter: (id: string, direction: 'up' | 'down') => void;
  onResetChapters: () => void;
}

export const StoryTab: React.FC<StoryTabProps> = ({
  chapters,
  activeIndex,
  settings,
  accentHex,
  onUpdateSettings,
  onSelectChapter,
  onAddChapter,
  onUpdateChapter,
  onDeleteChapter,
  onMoveChapter,
  onResetChapters,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedChapterId, setCopiedChapterId] = useState<string | null>(null);

  const handleCopyChapterLink = async (id: string, url: string) => {
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedChapterId(id);
      window.setTimeout(() => setCopiedChapterId(null), 1600);
    }
  };

  const openAddForm = () => {
    setEditingId(null);
    setTitle('');
    setText('');
    setLink('');
    setError(null);
    setShowForm(true);
  };

  const openEditForm = (chapter: StoryChapter) => {
    setEditingId(chapter.id);
    setTitle(chapter.title);
    setText(chapter.text);
    setLink(chapter.link);
    setError(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateChapterInput(title, text, link);
    if (!validation.valid) {
      setError(validation.error ?? 'Please review your chapter details.');
      return;
    }

    if (editingId) {
      onUpdateChapter(editingId, title.trim(), text.trim(), link.trim());
    } else {
      onAddChapter(title.trim(), text.trim(), link.trim());
    }
    closeForm();
  };

  const sliderStyle = {'--slider-accent': accentHex} as React.CSSProperties;

  return (
    <div className="space-y-5">
      {/* Overlay toggle + duration */}
      <section className="space-y-4">
        <button
          type="button"
          role="switch"
          aria-checked={settings.storyEnabled}
          onClick={() =>
            onUpdateSettings({storyEnabled: !settings.storyEnabled})
          }
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3.5 text-left transition-colors hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span className="text-xs font-medium text-slate-200">
            Show Story Overlay
          </span>
          <span
            className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
            style={{
              backgroundColor: settings.storyEnabled
                ? accentHex
                : 'rgba(255,255,255,0.18)',
            }}
          >
            <span
              className={`h-3.5 w-3.5 transform rounded-full bg-[#040712] transition-transform ${
                settings.storyEnabled
                  ? 'translate-x-[18px]'
                  : 'translate-x-[3px]'
              }`}
            />
          </span>
        </button>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="slider-story-seconds" className="text-slate-200">
              Seconds Per Chapter
            </label>
            <span className="font-mono text-slate-400 tabular-nums">
              {settings.storySeconds}s
            </span>
          </div>
          <input
            id="slider-story-seconds"
            type="range"
            min="4"
            max="30"
            step="1"
            value={settings.storySeconds}
            onChange={(e) =>
              onUpdateSettings({storySeconds: parseInt(e.target.value, 10)})
            }
            style={sliderStyle}
            className="studio-slider mt-1"
          />
        </div>
      </section>

      <hr className="border-white/8" />

      {/* Header + Add button */}
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-300">
          Chapters{' '}
          <span className="font-mono text-slate-400 tabular-nums">
            ({chapters.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onResetChapters}
            aria-label="Restore default story chapters"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs text-slate-400 transition-colors hover:bg-white/8 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Defaults</span>
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/18 focus-visible:outline-2 focus-visible:outline-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Chapter</span>
          </button>
        </div>
      </div>

      {/* Add / Edit form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3 rounded-xl border border-white/15 bg-white/[0.04] p-3.5"
        >
          <h4 className="text-xs font-medium text-white">
            {editingId ? 'Edit Chapter' : 'New Chapter'}
          </h4>

          <div>
            <label
              htmlFor="chapter-title-input"
              className="block text-[11px] text-slate-300"
            >
              Title
            </label>
            <input
              id="chapter-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lisbon Dawn"
              maxLength={64}
              className="mt-1 w-full rounded-lg border border-white/14 bg-[#060918] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="chapter-text-input"
              className="block text-[11px] text-slate-300"
            >
              Reflection
            </label>
            <textarea
              id="chapter-text-input"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write the memory or positive energy for this moment."
              maxLength={260}
              className="mt-1 w-full resize-none rounded-lg border border-white/14 bg-[#060918] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="chapter-link-input"
              className="block text-[11px] text-slate-300"
            >
              Optional link
            </label>
            <input
              id="chapter-link-input"
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-white/14 bg-[#060918] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-white/40 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={closeForm}
              className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-slate-300 hover:bg-white/8 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[38px] rounded-lg px-4 text-xs font-medium text-[#040712] transition-opacity hover:opacity-90"
              style={{backgroundColor: accentHex}}
            >
              {editingId ? 'Save Changes' : 'Save Chapter'}
            </button>
          </div>
        </form>
      )}

      {/* Chapters list */}
      <ul className="space-y-2" aria-label="Story chapters list">
        {chapters.map((chapter, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <li
              key={chapter.id}
              className={`rounded-xl border p-3 transition-colors ${
                isCurrent
                  ? 'border-white/35 bg-white/[0.08]'
                  : 'border-white/8 bg-white/[0.025]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                    <span>Chapter {idx + 1}</span>
                    {isCurrent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span style={{color: accentHex}}>Showing</span>
                      </>
                    )}
                  </div>
                  <p className="mt-0.5 truncate font-display text-lg font-semibold text-white">
                    {chapter.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-300">
                    {chapter.text}
                  </p>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-white/8 pt-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectChapter(idx)}
                    aria-label={`Play chapter '${chapter.title}'`}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Show</span>
                  </button>
                  {chapter.link && (
                    <>
                      <button
                        type="button"
                        onClick={() => void safeOpenExternalLink(chapter.link)}
                        aria-label={`Open link for '${chapter.title}'`}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        <span>Open</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyChapterLink(chapter.id, chapter.link)
                        }
                        aria-label={`Copy link for '${chapter.title}'`}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        {copiedChapterId === chapter.id ? (
                          <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveChapter(chapter.id, 'up')}
                    aria-label={`Move '${chapter.title}' up`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === chapters.length - 1}
                    onClick={() => onMoveChapter(chapter.id, 'down')}
                    aria-label={`Move '${chapter.title}' down`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(chapter)}
                    aria-label={`Edit '${chapter.title}'`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={chapters.length <= 1}
                    onClick={() => onDeleteChapter(chapter.id)}
                    aria-label={`Delete '${chapter.title}'`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
