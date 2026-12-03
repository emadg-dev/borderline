import React, {useEffect, useRef, useState} from 'react';
import {version as appVersion} from '../../package.json';
import {getModeById} from '../modes';
import type {
  AnimationMode,
  HintMode,
  MistakesLimit,
  ModeHintLimit,
  ModeId,
  PairsCardFeature,
  ThemeMode,
  UserSettings,
} from '../types/game';
import {CloseIcon} from './Icons';
import {BrandMark} from '../brand/BrandMark';
import {InfoIcon} from '../ui/icons';
import {ModalSheet} from './ModalSheet';
import {isIosSafari, isStandaloneDisplay} from '../pwa/install';

interface SettingsSheetProps {
  open: boolean;
  modeId?: ModeId;
  settings: UserSettings;
  seed?: string;
  onChange: (next: UserSettings) => void;
  onRestart?: () => void;
  onChangeSetup?: () => void;
  onClose: () => void;
}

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

const PAIRS_FEATURE_OPTIONS: Array<{value: PairsCardFeature; label: string}> = [
  {value: 'map', label: 'Map'},
  {value: 'name', label: 'Name'},
  {value: 'flag', label: 'Flag'},
  {value: 'capital', label: 'Capital'},
];

const THEME_OPTIONS: Array<{value: ThemeMode; label: string}> = [
  {value: 'system', label: 'System'},
  {value: 'light', label: 'Light'},
  {value: 'dark', label: 'Dark'},
];

const ANIMATION_OPTIONS: Array<{value: AnimationMode; label: string}> = [
  {value: 'system', label: 'System'},
  {value: 'full', label: 'Full'},
  {value: 'reduced', label: 'Reduced'},
  {value: 'off', label: 'Off'},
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
  modeId,
  settings,
  seed,
  onChange,
  onRestart,
  onChangeSetup,
  onClose,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Window['__borderlineInstallPrompt']>(undefined);
  const [showIosInstallHelp, setShowIosInstallHelp] = useState(false);
  const [showIosInstallRow, setShowIosInstallRow] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  const modeDef = modeId ? getModeById(modeId) : undefined;
  const caps = modeDef?.capabilities;
  const showMergeSettings = Boolean(caps?.usesMergeSettings);
  const showHoldHints = caps?.hintStyle === 'hold';
  const showLimitedHints = caps?.hintStyle === 'limited';
  const showLives = Boolean(caps?.lives);
  const showFreeUndo = caps?.undo === 'free';
  const showPairsFace = modeId === 'pairs';
  const showModeSettingsBox =
    showLives || showLimitedHints || showFreeUndo || showPairsFace;

  useEffect(() => {
    if (open) {
      setCopiedSeed(false);
    }
  }, [open]);

  useEffect(() => {
    const syncInstallState = () => {
      setInstallPrompt(window.__borderlineInstallPrompt);
      setShowIosInstallRow(!isStandaloneDisplay() && isIosSafari());
      if (isStandaloneDisplay()) setShowIosInstallHelp(false);
    };
    syncInstallState();
    window.addEventListener('borderline-install-available', syncInstallState);
    window.addEventListener('appinstalled', syncInstallState);
    return () => {
      window.removeEventListener('borderline-install-available', syncInstallState);
      window.removeEventListener('appinstalled', syncInstallState);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(undefined);
    delete window.__borderlineInstallPrompt;
  };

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
    <>
    <ModalSheet
      open={open && !aboutOpen}
      onClose={onClose}
      labelledBy="settings-title"
      variant="sheet"
      maxWidthClass="sm:max-w-md"
      initialFocusRef={closeBtnRef}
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
            className="ui-control min-w-[44px] min-h-[44px] -my-1.5 -me-2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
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
          {showModeSettingsBox && (
            <div
              className="p-3 border flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div className="text-xs font-semibold" style={{color: 'var(--text-muted)'}}>
                {modeDef ? `${modeDef.title} settings` : 'Mode settings'}
              </div>

              {showLives && (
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
              )}

              {showLimitedHints && (
                <div>
                  <div className="text-sm font-semibold mb-1.5">Hints</div>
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
              )}

              {showPairsFace && (
                <div>
                  <div className="text-sm font-semibold mb-1">Choose two card features</div>
                  <p className="text-xs mb-2" style={{color: 'var(--text-muted)'}}>Select exactly two different features to match.</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {PAIRS_FEATURE_OPTIONS.map((opt) => {
                      const selected = settings.pairsCardFeatures.includes(opt.value);
                      const locked = !selected && settings.pairsCardFeatures.length >= 2;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={selected}
                          disabled={locked}
                          onClick={() => {
                            const next = selected
                              ? settings.pairsCardFeatures.filter((feature) => feature !== opt.value)
                              : [...settings.pairsCardFeatures, opt.value];
                            onChange({...settings, pairsCardFeatures: next});
                          }}
                          className="min-h-[44px] px-2 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40"
                          style={{backgroundColor: selected ? 'var(--accent)' : 'var(--surface)', borderColor: selected ? 'var(--accent)' : 'var(--border)', borderRadius: 'var(--radius)', color: selected ? 'var(--accent-text)' : 'var(--text)', outlineColor: 'var(--accent)'}}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {showFreeUndo && (
                <div
                  className="border-t pt-1"
                  style={{borderColor: 'var(--border)'}}
                >
                  <ToggleRow
                    label="Free undo"
                    description="Remove the last country from your chain without costing a life."
                    checked={settings.chainFreeUndo}
                    onToggle={() =>
                      onChange({
                        ...settings,
                        chainFreeUndo: !settings.chainFreeUndo,
                      })
                    }
                  />
                </div>
              )}
            </div>
          )}

          {showHoldHints && (
            <div>
              <div className="text-sm font-semibold">Highlight compatible tiles</div>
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
          )}

          <div className="divide-y border-y" style={{borderColor: 'var(--border)'}}>
            {showMergeSettings && (
              <>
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
              </>
            )}
            <ToggleRow
              label="Haptics"
              description="Subtle vibration on merges and mistakes on supported devices."
              checked={settings.haptics}
              onToggle={() =>
                onChange({...settings, haptics: !settings.haptics})
              }
            />
          </div>

          {/* Animations */}
          <div>
            <div className="text-sm font-semibold mb-2">Animations</div>
            <div className="grid grid-cols-4 gap-1.5">
              {ANIMATION_OPTIONS.map((opt) => {
                const active = settings.animations === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({...settings, animations: opt.value})}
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

          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="w-full min-h-[48px] px-3 border flex items-center justify-between gap-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text)',
              outlineColor: 'var(--accent)',
            }}
          >
            <span>About Borderline</span>
            <InfoIcon size={20} />
          </button>

          {(installPrompt || showIosInstallRow) && (
            <div className="border-y py-2" style={{borderColor: 'var(--border)'}}>
              <div className="flex items-center justify-between gap-3 min-h-[44px]">
                <div className="text-sm font-semibold">Install app</div>
                {installPrompt ? (
                  <button type="button" onClick={() => void handleInstallApp()} className="min-h-[40px] px-3 border text-xs font-semibold" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)'}}>Install</button>
                ) : (
                  <button type="button" aria-label="How to install Borderline" onClick={() => setShowIosInstallHelp((value) => !value)} className="min-w-[36px] min-h-[36px] border text-sm font-semibold" style={{borderColor: 'var(--border)', borderRadius: '999px', color: 'var(--text-muted)'}}>i</button>
                )}
              </div>
              {showIosInstallHelp && showIosInstallRow && (
                <div className="mt-2 p-3 border text-xs leading-relaxed" style={{backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)', borderRadius: 'var(--radius)', color: 'var(--text-muted)'}} role="note">
                  In Safari, tap Share, then choose Add to Home Screen.
                </div>
              )}
            </div>
          )}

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
    </ModalSheet>
    <ModalSheet
      open={aboutOpen}
      onClose={() => setAboutOpen(false)}
      labelledBy="about-title"
      variant="sheet"
      maxWidthClass="sm:max-w-sm"
    >
      <div className="p-6 flex flex-col items-center text-center gap-3">
        <BrandMark size={56} />
        <div className="flex flex-col items-center gap-1">
          <h2 id="about-title" className="text-lg font-semibold">Borderline</h2>
          <p className="text-xs" style={{color: 'var(--text-muted)'}}>Version {appVersion}</p>
        </div>
        <p className="text-sm leading-relaxed" style={{color: 'var(--text-muted)'}}>
          A geography puzzle game about borders, languages and neighbors.
        </p>
        <div className="w-full border-t pt-4 text-left" style={{borderColor: 'var(--border)'}}>
          <h3 className="text-xs font-semibold mb-2">Data sources</h3>
          <ul className="text-xs leading-relaxed flex flex-col gap-1.5" style={{color: 'var(--text-muted)'}}>
            <li>Natural Earth via world-atlas — country boundaries and map geometry</li>
            <li>flag-icons — country flag artwork</li>
            <li>Wikimedia Commons — Lion and Sun flag reference</li>
          </ul>
        </div>
        <button
          type="button"
          onClick={() => setAboutOpen(false)}
          className="w-full min-h-[44px] mt-1 border text-sm font-semibold"
          style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)'}}
        >
          Close
        </button>
      </div>
    </ModalSheet>
    </>
  );
};
