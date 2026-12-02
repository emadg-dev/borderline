import React, {useEffect, useRef, useState} from 'react';
import type {
  Difficulty,
  HintMode,
  MistakesLimit,
  ModeHintLimit,
  PairsCardFace,
  ThemeMode,
  UserSettings,
} from '../types/game';
import {CloseIcon} from './Icons';

interface SettingsSheetProps {
  open: boolean;
  settings: UserSettings;
  seed?: string;
  onChange: (next: UserSettings) => void;
  onRestart?: () => void;
  onChangeSetup?: () => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const HINT_OPTIONS: Array<{value: HintMode; label: string}> = [
  {value: 'off', label: 'Off'},
  {value: 'on-hold', label: 'On hold'},
  {value: 'always', label: 'Always'},
];

const MODE_HINT_OPTIONS: Array<{value: ModeHintLimit; label: string}> = [
  {value: 'off', label: 'Off'},
  {value: 'limited', label: 'Limited (2)'},
  {value: 'unlimited', label: 'Unlimited'},
];

const MISTAKES_OPTIONS: Array<{value: MistakesLimit; label: string}> = [
  {value: 1, label: '1'},
  {value: 3, label: '3'},
  {value: 5, label: '5'},
  {value: 'unlimited', label: '∞'},
];

const DIFFICULTY_OPTIONS: Array<{value: Difficulty; label: string}> = [
  {value: 'easy', label: 'Easy'},
  {value: 'medium', label: 'Medium'},
  {value: 'hard', label: 'Hard'},
];

const PAIRS_FACE_OPTIONS: Array<{value: PairsCardFace; label: string}> = [
  {value: 'flag', label: 'Flag'},
  {value: 'name', label: 'Name'},
  {value: 'capital', label: 'Capital'},
];

const THEME_OPTIONS: Array<{value: ThemeMode; label: string}> = [
  {value: 'system', label: 'System'},
  {value: 'light', label: 'Light'},
  {value: 'dark', label: 'Dark'},
];

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onToggle,
}) => (
  <div className="flex items-center justify-between gap-3 py-2.5">
    <div className="min-w-0">
      <div className="text-sm font-semibold">{label}</div>
      <div className="text-xs mt-0.5 leading-snug" style={{color: 'var(--text-muted)'}}>
        {description}
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="min-w-[48px] min-h-[44px] flex items-center justify-end shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
      style={{outlineColor: 'var(--accent)'}}
    >
      <span
        className="w-11 h-6 rounded-full border p-0.5 flex items-center transition-colors"
        style={{
          backgroundColor: checked ? 'var(--accent)' : 'var(--surface-muted)',
          borderColor: checked ? 'var(--accent)' : 'var(--border)',
          justifyContent: checked ? 'flex-end' : 'flex-start',
        }}
      >
        <span
          className="w-4 h-4 rounded-full"
          style={{
            backgroundColor: checked ? 'var(--accent-text)' : 'var(--text-muted)',
          }}
        />
      </span>
    </button>
  </div>
);

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  open,
  settings,
  seed,
  onChange,
  onRestart,
  onChangeSetup,
  onClose,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopiedSeed(false);
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (active === first || !sheetRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !sheetRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCopySeed = () => {
    if (!seed) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(seed).then(() => {
        setCopiedSeed(true);
        window.setTimeout(() => setCopiedSeed(false), 1800);
      }).catch(() => {});
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      style={{backgroundColor: 'rgba(29, 28, 26, 0.48)'}}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col border overflow-hidden rounded-t-[10px] sm:rounded-[10px]"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0"
          style={{borderColor: 'var(--border)'}}
        >
          <h2 id="settings-title" className="text-base font-semibold">
            Settings
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[44px] min-h-[44px] -my-1.5 -me-2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              borderRadius: 'var(--radius)',
              color: 'var(--text-muted)',
              outlineColor: 'var(--accent)',
            }}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          {/* Puzzle modes */}
          <div
            className="p-3 border flex flex-col gap-3"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
            }}
          >
            <div className="text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
              Puzzle modes
            </div>

            <div>
              <div className="text-sm font-semibold mb-1.5">Mistakes allowed</div>
              <div className="grid grid-cols-4 gap-1.5">
                {MISTAKES_OPTIONS.map((opt) => {
                  const active = settings.mistakesAllowed === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({...settings, mistakesAllowed: opt.value})
                      }
                      className="min-h-[44px] px-2 border text-xs font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        borderRadius: 'var(--radius)',
                        color: active ? 'var(--accent-text)' : 'var(--text)',
                        outlineColor: 'var(--accent)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1.5">Difficulty</div>
              <div className="grid grid-cols-3 gap-1.5">
                {DIFFICULTY_OPTIONS.map((opt) => {
                  const active = settings.difficulty === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({...settings, difficulty: opt.value})
                      }
                      className="min-h-[44px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        borderRadius: 'var(--radius)',
                        color: active ? 'var(--accent-text)' : 'var(--text)',
                        outlineColor: 'var(--accent)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1.5">Mode hints</div>
              <div className="grid grid-cols-3 gap-1.5">
                {MODE_HINT_OPTIONS.map((opt) => {
                  const active = settings.modeHints === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({...settings, modeHints: opt.value})
                      }
                      className="min-h-[44px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        borderRadius: 'var(--radius)',
                        color: active ? 'var(--accent-text)' : 'var(--text)',
                        outlineColor: 'var(--accent)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold mb-1.5">Pairs card face</div>
              <div className="grid grid-cols-3 gap-1.5">
                {PAIRS_FACE_OPTIONS.map((opt) => {
                  const active = settings.pairsCardFace === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({...settings, pairsCardFace: opt.value})
                      }
                      className="min-h-[44px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        borderRadius: 'var(--radius)',
                        color: active ? 'var(--accent-text)' : 'var(--text)',
                        outlineColor: 'var(--accent)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="border-t pt-1 divide-y"
              style={{borderColor: 'var(--border)'}}
            >
              <ToggleRow
                label="Free undo in Chain"
                description="Remove the last country from your chain without costing a life."
                checked={settings.chainFreeUndo}
                onToggle={() =>
                  onChange({
                    ...settings,
                    chainFreeUndo: !settings.chainFreeUndo,
                  })
                }
              />
              <ToggleRow
                label="Show count in Neighbors"
                description="Display how many compatible countries to select in each round."
                checked={settings.neighborsShowCount}
                onToggle={() =>
                  onChange({
                    ...settings,
                    neighborsShowCount: !settings.neighborsShowCount,
                  })
                }
              />
            </div>
          </div>

          {/* Merge mode Hints */}
          <div>
            <div className="text-sm font-semibold">Merge hints</div>
            <p className="text-xs mt-0.5 mb-2" style={{color: 'var(--text-muted)'}}>
              {settings.hints === 'on-hold'
                ? 'Press and hold 300ms (or hover) on a tile to highlight valid merges.'
                : settings.hints === 'always'
                  ? 'Outlines every tile that currently has a valid partner.'
                  : 'No visual merge hints shown.'}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {HINT_OPTIONS.map((opt) => {
                const active = settings.hints === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({...settings, hints: opt.value})}
                    className="min-h-[44px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent)'
                        : 'var(--surface-muted)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      borderRadius: 'var(--radius)',
                      color: active ? 'var(--accent-text)' : 'var(--text)',
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y border-y" style={{borderColor: 'var(--border)'}}>
            <ToggleRow
              label="Strict rule"
              description="Off allows any collision to merge (25% score for off-rule merges)."
              checked={settings.strictRule}
              onToggle={() =>
                onChange({...settings, strictRule: !settings.strictRule})
              }
            />
            <ToggleRow
              label="Wildcard tiles"
              description="4% of spawns are a Sea tile that merges with any country."
              checked={settings.wildcardEnabled}
              onToggle={() =>
                onChange({
                  ...settings,
                  wildcardEnabled: !settings.wildcardEnabled,
                })
              }
            />
            <ToggleRow
              label="Smart spawn"
              description="60% of new countries match at least one tile on the board."
              checked={settings.smartSpawn}
              onToggle={() =>
                onChange({...settings, smartSpawn: !settings.smartSpawn})
              }
            />
            <ToggleRow
              label="Haptics"
              description="Subtle vibration on merges and mistakes on supported devices."
              checked={settings.haptics}
              onToggle={() =>
                onChange({...settings, haptics: !settings.haptics})
              }
            />
            <ToggleRow
              label="Reduced motion"
              description="Disables slide, merge, and mistake animations."
              checked={settings.reducedMotion}
              onToggle={() =>
                onChange({...settings, reducedMotion: !settings.reducedMotion})
              }
            />
          </div>

          {/* Theme */}
          <div>
            <div className="text-sm font-semibold mb-2">Theme</div>
            <div className="grid grid-cols-3 gap-1.5">
              {THEME_OPTIONS.map((opt) => {
                const active = settings.theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({...settings, theme: opt.value})}
                    className="min-h-[44px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent)'
                        : 'var(--surface-muted)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      borderRadius: 'var(--radius)',
                      color: active ? 'var(--accent-text)' : 'var(--text)',
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {seed && (
            <div
              className="p-3 border flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div className="min-w-0">
                <div className="text-xs" style={{color: 'var(--text-muted)'}}>
                  Game seed
                </div>
                <div className="text-sm font-semibold tabular-nums truncate">
                  {seed}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopySeed}
                className="min-h-[40px] px-3 border text-xs font-semibold shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                {copiedSeed ? 'Copied' : 'Copy seed'}
              </button>
            </div>
          )}

          {(onRestart || onChangeSetup) && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {onRestart && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="min-h-[44px] px-3 border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                    color: 'var(--text)',
                    outlineColor: 'var(--accent)',
                  }}
                >
                  Restart game
                </button>
              )}
              {onChangeSetup && (
                <button
                  type="button"
                  onClick={onChangeSetup}
                  className="min-h-[44px] px-3 border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                    color: 'var(--text)',
                    outlineColor: 'var(--accent)',
                  }}
                >
                  Change setup
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
