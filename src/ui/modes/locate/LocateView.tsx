import React, {useMemo, useState} from 'react';
import {BrandMark} from '../../../brand/BrandMark';
import {CountryFlag} from '../../../components/CountryFlag';
import {HomeIcon, SettingsIcon} from '../../../components/Icons';
import {
  COUNTRIES_BY_ID,
  getCountryDisplayName,
} from '../../../data';
import type {AtlasData} from '../../../maps/atlas';
import {LOCATE_MODE, type LocatePuzzle} from '../../../modes/locate';
import type {Country} from '../../../types/game';
import {LivesIndicator} from '../../shared/LivesIndicator';
import {MistakeNotice} from '../../shared/MistakeNotice';
import {ResultsScreen} from '../../shared/ResultsScreen';
import {LocateMap} from './LocateMap';

interface LocateViewProps {
  puzzle: LocatePuzzle;
  atlas: AtlasData;
  bestScore: number;
  isNewBest: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  haptics: boolean;
  onUpdatePuzzle: (next: LocatePuzzle) => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onChangeMode: () => void;
}

export const LocateView: React.FC<LocateViewProps> = ({
  puzzle,
  atlas,
  bestScore,
  isNewBest,
  isDaily = false,
  dailyShareText,
  haptics,
  onUpdatePuzzle,
  onOpenSettings,
  onRestart,
  onChangeMode,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<'neutral' | 'success'>(
    'neutral'
  );
  const [shakeKey, setShakeKey] = useState(0);

  const round = puzzle.currentRound;
  const targetCountry = COUNTRIES_BY_ID.get(round.targetId);

  const poolCountries = useMemo(
    () =>
      puzzle.poolCountryIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c)),
    [puzzle.poolCountryIds]
  );

  const handleTapCountry = (countryId: string) => {
    const res = LOCATE_MODE.check(puzzle, {type: 'tap', countryId});
    onUpdatePuzzle(res.puzzle);
    setFeedback(res.feedback ?? null);
    setFeedbackTone(res.valid ? 'success' : 'neutral');

    if (res.mistakeMade) {
      setShakeKey((k) => k + 1);
      if (
        haptics &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        navigator.vibrate(15);
      }
    }
  };

  const handleHint = () => {
    const res = LOCATE_MODE.check(puzzle, {type: 'hint'});
    if (res.valid) {
      onUpdatePuzzle(res.puzzle);
      setFeedback(res.feedback ?? null);
      setFeedbackTone('neutral');
    } else if (res.feedback) {
      setFeedback(res.feedback);
      setFeedbackTone('neutral');
    }
  };

  const handleNextRound = () => {
    const res = LOCATE_MODE.check(puzzle, {type: 'nextRound'});
    if (res.valid) {
      onUpdatePuzzle(res.puzzle);
      setFeedback(null);
      setFeedbackTone('neutral');
    }
  };

  const hintsRemaining =
    puzzle.hintLimit === 'unlimited'
      ? null
      : puzzle.hintLimit === 'limited'
        ? Math.max(0, 2 - puzzle.hintsUsed)
        : 0;
  const canOfferHint =
    puzzle.status === 'playing' &&
    !round.solved &&
    round.wrongAttempts >= 2 &&
    !round.hintCountryId &&
    (puzzle.hintLimit === 'unlimited' ||
      (puzzle.hintLimit === 'limited' && puzzle.hintsUsed < 2));

  const continentSummary =
    puzzle.selectedContinents.length === 1
      ? puzzle.selectedContinents[0]
      : `${puzzle.selectedContinents.length} continents`;

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-5 sm:py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[520px] flex flex-col gap-3.5">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            <BrandMark size={20} className="inline-block align-middle me-2" />
            Locate
          </h1>

          <div className="flex items-center gap-2">
            <LivesIndicator
              mistakesUsed={puzzle.mistakesUsed}
              mistakesAllowed={puzzle.mistakesAllowed}
            />

            <div
              className="px-3 py-1.5 border text-end"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div
                className="text-[11px] leading-none"
                style={{color: 'var(--text-muted)'}}
              >
                Score
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {puzzle.score}
              </div>
            </div>

            <div
              className="px-3 py-1.5 border text-end"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div
                className="text-[11px] leading-none"
                style={{color: 'var(--text-muted)'}}
              >
                Best
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {bestScore}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              title="Settings"
              className="min-w-[44px] min-h-[44px] border flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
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
          </div>
        </header>

        <div
          className="flex items-center justify-between gap-2 text-xs px-0.5"
          style={{color: 'var(--text-muted)'}}
        >
          <span className="truncate">
            Round{' '}
            <span className="tabular-nums">
              {round.roundNumber}/{puzzle.totalRounds}
            </span>{' '}
            · {puzzle.difficulty} · {continentSummary}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            {!isDaily && (
              <button
                type="button"
                onClick={onRestart}
                className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{color: 'var(--text)', outlineColor: 'var(--accent)'}}
              >
                Restart
              </button>
            )}
            <button
              type="button"
              onClick={onChangeMode}
              className="inline-flex items-center gap-1.5 font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{color: 'var(--accent)', outlineColor: 'var(--accent)'}}
            >
              <HomeIcon size={16} />Home
            </button>
          </div>
        </div>

        {puzzle.status !== 'playing' ? (
          <ResultsScreen
            modeTitle="Locate"
            ruleLabel={continentSummary}
            result={puzzle.status}
            score={puzzle.score}
            bestScore={bestScore}
            isNewBest={isNewBest}
            isDaily={isDaily}
            dailyShareText={dailyShareText}
            mistakesUsed={puzzle.mistakesUsed}
            mistakesAllowed={puzzle.mistakesAllowed}
            didYouKnow={puzzle.didYouKnow ?? ''}
            onPlayAgain={onRestart}
            onChangeMode={onChangeMode}
            extraSummary={
              <div className="flex flex-col gap-2.5 text-xs">
                <div
                  className="p-3 border flex items-center justify-between"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  <span style={{color: 'var(--text-muted)'}}>
                    Rounds found
                  </span>
                  <span className="font-semibold tabular-nums">
                    {puzzle.roundsCompleted}/{puzzle.totalRounds} (
                    {puzzle.firstTryRounds} first try)
                  </span>
                </div>

                {targetCountry && (
                  <div className="flex flex-col gap-2">
                    <div
                      className="p-3 border flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--surface-muted)',
                        borderColor: 'var(--border)',
                        borderRadius: 'var(--radius)',
                      }}
                    >
                      <span style={{color: 'var(--text-muted)'}}>
                        Target country
                      </span>
                      <span className="flex items-center gap-1.5 font-semibold">
                        <CountryFlag
                          a2={targetCountry.a2}
                          name={getCountryDisplayName(targetCountry)}
                        />
                        <span>{getCountryDisplayName(targetCountry)}</span>
                      </span>
                    </div>
                    <LocateMap
                      atlas={atlas}
                      poolCountries={poolCountries}
                      targetId={round.targetId}
                      solved
                      hintCountryId={round.hintCountryId}
                      wrongTappedIds={round.wrongTappedIds}
                      lastWrongId={round.lastWrongId}
                      shakeKey={0}
                      onTapCountry={() => {}}
                    />
                  </div>
                )}
              </div>
            }
          />
        ) : (
          <>
            {/* Target prompt */}
            {targetCountry && (
              <section
                aria-label="Target country to locate"
                className="p-3.5 border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CountryFlag
                    a2={targetCountry.a2}
                    name={getCountryDisplayName(targetCountry)}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs"
                      style={{color: 'var(--text-muted)'}}
                    >
                      Find on the map
                    </div>
                    <div className="text-base font-semibold truncate">
                      {getCountryDisplayName(targetCountry)}
                    </div>
                  </div>
                </div>

                {canOfferHint && (
                  <button
                    type="button"
                    onClick={handleHint}
                    className="min-h-[44px] px-3 border text-xs font-semibold shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--accent)',
                      borderRadius: 'var(--radius)',
                      color: 'var(--text)',
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    {hintsRemaining !== null
                      ? `Neighbor hint (${hintsRemaining})`
                      : 'Neighbor hint'}
                  </button>
                )}
              </section>
            )}

            <LocateMap
              atlas={atlas}
              poolCountries={poolCountries}
              targetId={round.targetId}
              solved={round.solved}
              hintCountryId={round.hintCountryId}
              wrongTappedIds={round.wrongTappedIds}
              lastWrongId={round.lastWrongId}
              shakeKey={shakeKey}
              onTapCountry={handleTapCountry}
            />

            <MistakeNotice message={feedback} tone={feedbackTone} />

            {round.solved && (
              <button
                type="button"
                onClick={handleNextRound}
                className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--accent)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--accent-text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                Next round
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
};
