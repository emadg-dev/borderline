import React, {useState} from 'react';
import {AlertIcon, CheckIcon} from '../../components/Icons';
import type {MistakesLimit} from '../../types/game';

interface ResultsScreenProps {
  modeTitle: string;
  ruleLabel: string;
  result: 'won' | 'lost';
  heading?: string;
  score: number;
  bestScore: number;
  isNewBest?: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  mistakesUsed: number;
  mistakesAllowed: MistakesLimit;
  showMistakes?: boolean;
  didYouKnow: string;
  extraSummary?: React.ReactNode;
  playAgainLabel?: string;
  extraAction?: {label: string; onClick: () => void};
  onPlayAgain: () => void;
  onChangeMode: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  modeTitle,
  ruleLabel,
  result,
  heading,
  score,
  bestScore,
  isNewBest = false,
  isDaily = false,
  dailyShareText,
  mistakesUsed,
  mistakesAllowed,
  showMistakes = true,
  didYouKnow,
  extraSummary,
  playAgainLabel = 'Play again',
  extraAction,
  onPlayAgain,
  onChangeMode,
}) => {
  const [copiedShare, setCopiedShare] = useState(false);
  const isWin = result === 'won';
  const mistakesText =
    mistakesAllowed === 'unlimited'
      ? `${mistakesUsed}`
      : `${mistakesUsed} / ${mistakesAllowed}`;

  const handleCopyShare = () => {
    if (!dailyShareText || !navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(dailyShareText)
      .then(() => {
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1800);
      })
      .catch(() => {});
  };

  return (
    <section
      aria-labelledby="results-heading"
      className="w-full border p-5 flex flex-col gap-4"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
        borderRadius: 'var(--radius)',
        color: 'var(--text)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div
            className="text-xs font-semibold"
            style={{color: 'var(--text-muted)'}}
          >
            {isDaily ? 'Daily · ' : ''}
            {modeTitle} · {ruleLabel}
          </div>
          <h2
            id="results-heading"
            className="text-xl font-semibold tracking-tight mt-1 flex items-center gap-2"
          >
            {isWin ? (
              <CheckIcon className="w-5 h-5 shrink-0" />
            ) : (
              <AlertIcon className="w-5 h-5 shrink-0" />
            )}
            <span>
              {heading ?? (isWin ? 'Puzzle complete' : 'Out of lives')}
            </span>
          </h2>
        </div>

        {isNewBest && (
          <span
            className="px-2.5 py-1 border text-xs font-semibold shrink-0"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text)',
            }}
          >
            New best
          </span>
        )}
      </div>

      <div
        className={`grid gap-2 ${showMistakes ? 'grid-cols-3' : 'grid-cols-2'}`}
      >
        <div
          className="p-3 border"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border)',
            borderRadius: 'var(--radius)',
          }}
        >
          <div className="text-xs" style={{color: 'var(--text-muted)'}}>
            Score
          </div>
          <div className="text-base font-semibold tabular-nums mt-1">
            {score}
          </div>
        </div>

        <div
          className="p-3 border"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border)',
            borderRadius: 'var(--radius)',
          }}
        >
          <div className="text-xs" style={{color: 'var(--text-muted)'}}>
            Best
          </div>
          <div className="text-base font-semibold tabular-nums mt-1">
            {bestScore}
          </div>
        </div>

        {showMistakes && (
          <div
            className="p-3 border"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
            }}
          >
            <div className="text-xs" style={{color: 'var(--text-muted)'}}>
              Mistakes
            </div>
            <div className="text-base font-semibold tabular-nums mt-1">
              {mistakesText}
            </div>
          </div>
        )}
      </div>

      <div
        className="p-3.5 border text-xs leading-relaxed"
        style={{
          backgroundColor: 'var(--surface-muted)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius)',
          color: 'var(--text)',
        }}
      >
        <div
          className="font-semibold mb-1"
          style={{color: 'var(--text-muted)'}}
        >
          Did you know
        </div>
        <p>{didYouKnow}</p>
      </div>

      {extraSummary}

      {dailyShareText && (
        <div
          className="p-3.5 border flex flex-col gap-2.5"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border)',
            borderRadius: 'var(--radius)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-semibold"
              style={{color: 'var(--text-muted)'}}
            >
              Daily share summary
            </span>
            <button
              type="button"
              onClick={handleCopyShare}
              className="min-h-[36px] px-3 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                color: 'var(--text)',
                outlineColor: 'var(--accent)',
              }}
            >
              {copiedShare ? 'Copied' : 'Copy summary'}
            </button>
          </div>
          <pre
            className="text-xs whitespace-pre-wrap font-sans leading-relaxed"
            style={{color: 'var(--text)'}}
          >
            {dailyShareText}
          </pre>
        </div>
      )}

      <div
        className={`grid gap-2.5 pt-1 ${
          isDaily
            ? 'grid-cols-1'
            : extraAction
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          onClick={onChangeMode}
          className="min-h-[44px] px-4 py-2 border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{
            backgroundColor: isDaily ? 'var(--accent)' : 'var(--surface)',
            borderColor: isDaily ? 'var(--accent)' : 'var(--border)',
            borderRadius: 'var(--radius)',
            color: isDaily ? 'var(--accent-text)' : 'var(--text)',
            outlineColor: 'var(--accent)',
          }}
        >
          Change mode
        </button>
        {!isDaily && (
          <button
            type="button"
            onClick={onPlayAgain}
            className={`min-h-[44px] px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${
              extraAction ? 'border' : ''
            }`}
            style={{
              backgroundColor: extraAction ? 'var(--surface)' : 'var(--accent)',
              borderColor: extraAction ? 'var(--border)' : 'var(--accent)',
              borderRadius: 'var(--radius)',
              color: extraAction ? 'var(--text)' : 'var(--accent-text)',
              outlineColor: 'var(--accent)',
            }}
          >
            {playAgainLabel}
          </button>
        )}
        {!isDaily && extraAction && (
          <button
            type="button"
            onClick={extraAction.onClick}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--accent)',
              borderRadius: 'var(--radius)',
              color: 'var(--accent-text)',
              outlineColor: 'var(--accent)',
            }}
          >
            {extraAction.label}
          </button>
        )}
      </div>
    </section>
  );
};
