import React, {useState} from 'react';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {CheckIcon, SettingsIcon} from '../components/Icons';
import {RULES} from '../data';
import {MODES, getUtcDateKey} from '../modes';
import {
  type BorderlineStats,
  getAccuracyPercent,
  getAverageMistakes,
  readDailyResult,
} from '../modes/storage';
import type {RuleId} from '../types/game';
import {ModeGlyph} from './shared/ModeGlyph';

interface StatsViewProps {
  stats: BorderlineStats;
  onBack: () => void;
  onOpenSettings: () => void;
  onEraseData: () => void;
}

const RULE_ORDER: RuleId[] = [
  'land_border',
  'language',
  'flag_colors',
  'continent',
  'capital_initial',
  'population_tier',
  'currency',
  'organization',
];

export const StatsView: React.FC<StatsViewProps> = ({
  stats,
  onBack,
  onOpenSettings,
  onEraseData,
}) => {
  const [confirmEraseOpen, setConfirmEraseOpen] = useState(false);
  const todayKey = getUtcDateKey();

  const totalPlays = MODES.reduce(
    (sum, mode) => sum + (stats.byMode[mode.id]?.plays ?? 0),
    0
  );

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-6 sm:py-8"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[520px] flex flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3 border text-xs font-semibold shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                color: 'var(--text)',
                outlineColor: 'var(--accent)',
              }}
            >
              Back
            </button>
            <h1 className="text-xl font-semibold tracking-tight truncate">
              Statistics
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            title="Settings"
            className="min-w-[44px] min-h-[44px] border flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text)',
              outlineColor: 'var(--accent)',
            }}
          >
            <SettingsIcon />
          </button>
        </header>

        {totalPlays === 0 && (
          <div
            className="p-4 border text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text-muted)',
            }}
          >
            No completed games recorded yet. Finish a game in any mode to see
            your scores, accuracy, and average mistakes here.
          </div>
        )}

        {/* Per-mode stats */}
        <section aria-labelledby="stats-modes-heading">
          <div className="flex items-baseline justify-between mb-2.5">
            <h2 id="stats-modes-heading" className="text-sm font-semibold">
              By mode
            </h2>
            <span
              className="text-xs tabular-nums"
              style={{color: 'var(--text-muted)'}}
            >
              Daily ({todayKey} UTC)
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {MODES.map((mode) => {
              const bucket = stats.byMode[mode.id];
              const plays = bucket?.plays ?? 0;
              const best = bucket?.bestScore ?? 0;
              const accuracy = getAccuracyPercent(bucket);
              const avgMistakes = getAverageMistakes(bucket);
              const dailyDone = mode.capabilities.daily
                ? readDailyResult(mode.id, todayKey)
                : null;

              return (
                <div
                  key={mode.id}
                  className="p-3.5 border flex flex-col gap-2.5"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 border flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--surface-muted)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius)',
                        }}
                      >
                        <ModeGlyph glyph={mode.glyph} className="w-4 h-4" />
                      </span>
                      <span className="text-sm font-semibold truncate">
                        {mode.title}
                      </span>
                    </div>

                    {dailyDone && (
                      <span
                        className="px-2 py-0.5 border text-[11px] font-semibold flex items-center gap-1 shrink-0"
                        style={{
                          backgroundColor: 'var(--surface-muted)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius)',
                        }}
                      >
                        <CheckIcon className="w-3 h-3" />
                        <span>Daily: {dailyDone.score}</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <div style={{color: 'var(--text-muted)'}}>Plays</div>
                      <div className="font-semibold tabular-nums mt-0.5">
                        {plays}
                      </div>
                    </div>
                    <div>
                      <div style={{color: 'var(--text-muted)'}}>Best</div>
                      <div className="font-semibold tabular-nums mt-0.5">
                        {best}
                      </div>
                    </div>
                    <div>
                      <div style={{color: 'var(--text-muted)'}}>Accuracy</div>
                      <div className="font-semibold tabular-nums mt-0.5">
                        {plays > 0 ? `${accuracy}%` : '—'}
                      </div>
                    </div>
                    <div>
                      <div style={{color: 'var(--text-muted)'}}>
                        Avg mistakes
                      </div>
                      <div className="font-semibold tabular-nums mt-0.5">
                        {plays > 0 ? avgMistakes : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Per-rule stats */}
        <section aria-labelledby="stats-rules-heading">
          <h2 id="stats-rules-heading" className="text-sm font-semibold mb-2.5">
            By merge rule
          </h2>

          <div
            className="border divide-y overflow-hidden"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
            }}
          >
            {RULE_ORDER.map((ruleId) => {
              const bucket = stats.byRule[ruleId];
              const plays = bucket?.plays ?? 0;
              const best = bucket?.bestScore ?? 0;
              const accuracy = getAccuracyPercent(bucket);
              const avgMistakes = getAverageMistakes(bucket);

              return (
                <div
                  key={ruleId}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  style={{borderColor: 'var(--border)'}}
                >
                  <span className="font-semibold truncate">
                    {RULES[ruleId].label}
                  </span>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <span style={{color: 'var(--text-muted)'}}>
                      {plays} {plays === 1 ? 'play' : 'plays'}
                    </span>
                    <span className="font-semibold">Best {best}</span>
                    <span style={{color: 'var(--text-muted)'}}>
                      {plays > 0 ? `${accuracy}%` : '—'}
                    </span>
                    <span style={{color: 'var(--text-muted)'}}>
                      {plays > 0 ? `${avgMistakes}m` : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Erase data */}
        <section className="pt-2">
          <button
            type="button"
            onClick={() => setConfirmEraseOpen(true)}
            className="w-full min-h-[44px] px-4 py-2.5 border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text)',
              outlineColor: 'var(--accent)',
            }}
          >
            Erase data
          </button>
        </section>
      </main>

      <ConfirmDialog
        open={confirmEraseOpen}
        title="Erase all saved data?"
        description="This permanently clears your statistics, best scores, and daily challenge results on this device."
        primaryLabel="Erase data"
        secondaryLabel="Cancel"
        onPrimary={() => {
          setConfirmEraseOpen(false);
          onEraseData();
        }}
        onSecondary={() => setConfirmEraseOpen(false)}
        onClose={() => setConfirmEraseOpen(false)}
      />
    </div>
  );
};
