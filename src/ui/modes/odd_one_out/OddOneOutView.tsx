import React, {useRef, useState} from 'react';
import {BrandMark} from '../../../brand/BrandMark';
import {CountryFlag} from '../../../components/CountryFlag';
import {AlertIcon, CheckIcon, HomeIcon, SettingsIcon} from '../../../components/Icons';
import {MapTile} from '../../../components/MapTile';
import {
  COUNTRIES_BY_ID,
  RULES,
  getCountryDisplayName,
} from '../../../data';
import type {AtlasData} from '../../../maps/atlas';
import {
  ODD_ONE_OUT_MODE,
  type OddOneOutPuzzle,
} from '../../../modes/odd_one_out';
import type {Country} from '../../../types/game';
import {LivesIndicator} from '../../shared/LivesIndicator';
import {MistakeNotice} from '../../shared/MistakeNotice';
import {ResultsScreen} from '../../shared/ResultsScreen';

interface OddOneOutViewProps {
  puzzle: OddOneOutPuzzle;
  atlas: AtlasData;
  bestScore: number;
  isNewBest: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  haptics: boolean;
  onUpdatePuzzle: (next: OddOneOutPuzzle) => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onChangeMode: () => void;
}

export const OddOneOutView: React.FC<OddOneOutViewProps> = ({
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
  const [shakeKey, setShakeKey] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const round = puzzle.currentRound;
  const tileCountries = round.tileIds
    .map((id) => COUNTRIES_BY_ID.get(id))
    .filter((c): c is Country => Boolean(c));

  const groupMembers = round.memberIds
    .map((id) => COUNTRIES_BY_ID.get(id))
    .filter((c): c is Country => Boolean(c));

  const handlePick = (countryId: string) => {
    const res = ODD_ONE_OUT_MODE.check(puzzle, {type: 'pick', countryId});
    onUpdatePuzzle(res.puzzle);
    setFeedback(res.feedback ?? null);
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

  const handleNextRound = () => {
    const res = ODD_ONE_OUT_MODE.check(puzzle, {type: 'nextRound'});
    onUpdatePuzzle(res.puzzle);
    setFeedback(null);
  };

  const handleFinish = () => {
    const res = ODD_ONE_OUT_MODE.check(puzzle, {type: 'finish'});
    onUpdatePuzzle(res.puzzle);
    setFeedback(null);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tileCountries.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + tileCountries.length) % tileCountries.length;
    else if (e.key === 'ArrowDown') nextIdx = (idx + 2) % tileCountries.length;
    else if (e.key === 'ArrowUp')
      nextIdx = (idx - 2 + tileCountries.length) % tileCountries.length;

    if (nextIdx !== null && gridRef.current) {
      e.preventDefault();
      const buttons = gridRef.current.querySelectorAll<HTMLElement>(
        '[data-odd-tile="true"]'
      );
      buttons[nextIdx]?.focus();
    }
  };

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-5 sm:py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[480px] flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            <BrandMark size={20} className="inline-block align-middle me-2" />
            Odd One Out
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
            Round <span className="tabular-nums">{round.roundNumber}</span> ·{' '}
            <span className="tabular-nums">{puzzle.selectedRules.length}</span>{' '}
            {puzzle.selectedRules.length === 1 ? 'rule' : 'rules'}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            {puzzle.status === 'playing' && puzzle.roundsCompleted > 0 && (
              <button
                type="button"
                onClick={handleFinish}
                className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{color: 'var(--text)', outlineColor: 'var(--accent)'}}
              >
                Finish
              </button>
            )}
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
            modeTitle="Odd One Out"
            ruleLabel={
              puzzle.selectedRules.length === 1
                ? RULES[puzzle.selectedRules[0]].label
                : `${puzzle.selectedRules.length} rules`
            }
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
                    Rounds solved
                  </span>
                  <span className="font-semibold tabular-nums">
                    {puzzle.roundsCompleted}
                  </span>
                </div>

                <div
                  className="p-3.5 border flex flex-col gap-2.5"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  <div>
                    <div
                      className="font-semibold"
                      style={{color: 'var(--text-muted)'}}
                    >
                      Rule: {RULES[round.ruleId].label}
                    </div>
                    <div className="text-sm font-semibold mt-0.5">
                      {round.propertyLabel}
                    </div>
                    <p className="mt-0.5" style={{color: 'var(--text-muted)'}}>
                      {round.explanation}
                    </p>
                  </div>

                  {round.hubId && COUNTRIES_BY_ID.get(round.hubId) && (
                    <div className="flex items-center gap-2">
                      <span style={{color: 'var(--text-muted)'}}>Hub:</span>
                      {(() => {
                        const hub = COUNTRIES_BY_ID.get(round.hubId!)!;
                        const hubName = getCountryDisplayName(hub);
                        return (
                          <span
                            className="px-2 py-1 border flex items-center gap-1.5 font-semibold"
                            style={{
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--accent)',
                              borderRadius: 'var(--radius)',
                            }}
                          >
                            <CountryFlag a2={hub.a2} name={hubName} />
                            <span>{hubName}</span>
                          </span>
                        );
                      })()}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {groupMembers.map((member) => {
                      const mName = getCountryDisplayName(member);
                      return (
                        <span
                          key={member.id}
                          className="px-2 py-1 border flex items-center gap-1.5 font-semibold"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: 'var(--border)',
                            borderRadius: 'var(--radius)',
                          }}
                        >
                          <CountryFlag a2={member.a2} name={mName} />
                          <span>{mName}</span>
                        </span>
                      );
                    })}
                    {COUNTRIES_BY_ID.get(round.oddId) && (() => {
                      const oddCountry = COUNTRIES_BY_ID.get(round.oddId)!;
                      const oddName = getCountryDisplayName(oddCountry);
                      return (
                        <span
                          className="px-2 py-1 border flex items-center gap-1.5 font-semibold"
                          style={{
                            backgroundColor: 'var(--state-correct)',
                            borderColor: 'var(--state-correct)',
                            borderRadius: 'var(--radius)',
                          }}
                        >
                          <CheckIcon className="w-3.5 h-3.5 shrink-0" />
                          <CountryFlag a2={oddCountry.a2} name={oddName} />
                          <span>{oddName} (Odd)</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>
            }
          />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <p className="text-sm" style={{color: 'var(--text-muted)'}}>
                Three countries share a hidden property from one of these rules.
                Tap the odd one out.
              </p>
              <div
                aria-label="Possible rules"
                className="flex flex-wrap gap-1.5"
              >
                {puzzle.selectedRules.map((rId) => (
                  <span
                    key={rId}
                    className="px-2.5 py-1 border text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {RULES[rId].label}
                  </span>
                ))}
              </div>
            </div>

            <div
              ref={gridRef}
              role="group"
              aria-label="Four country options"
              className="grid grid-cols-2 gap-3"
            >
              {tileCountries.map((country, idx) => {
                const isEliminated = round.eliminatedIds.includes(country.id);
                const isOddSolved =
                  round.answeredCorrectly && country.id === round.oddId;
                const isShaking =
                  shakeKey > 0 && puzzle.lastInvalidCountryId === country.id;
                const name = getCountryDisplayName(country);

                return (
                  <div
                    key={isShaking ? `${country.id}-${shakeKey}` : country.id}
                    onKeyDown={(e) => handleGridKeyDown(e, idx)}
                    className={`flex flex-col gap-1.5 ${
                      isShaking ? 'animate-mistake-shake' : ''
                    }`}
                  >
                    <div
                      data-odd-tile="true"
                      className="aspect-[5/4] w-full"
                      style={{
                        opacity:
                          isEliminated ||
                          (round.answeredCorrectly && !isOddSolved)
                            ? 0.55
                            : 1,
                      }}
                    >
                      <MapTile
                        tile={{uid: `odd-${country.id}`, countries: [country]}}
                        atlas={atlas}
                        isMerged={isOddSolved}
                        isSpawned={false}
                        hintVisual={isOddSolved ? 'match' : 'none'}
                        disabled={isEliminated || round.answeredCorrectly}
                        ariaLabel={`${name}${isEliminated ? ', belongs to the group' : ''}${isOddSolved ? ', correct odd one out' : ''}`}
                        onClick={() => handlePick(country.id)}
                      />
                    </div>

                    {isEliminated && (
                      <div
                        className="px-2 py-1 border flex items-center justify-center gap-1.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--state-wrong)',
                          borderColor: 'var(--state-wrong)',
                          borderRadius: 'var(--radius)',
                          color: 'var(--text)',
                        }}
                      >
                        <AlertIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>In group</span>
                      </div>
                    )}

                    {isOddSolved && (
                      <div
                        className="px-2 py-1 border flex items-center justify-center gap-1.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--state-correct)',
                          borderColor: 'var(--state-correct)',
                          borderRadius: 'var(--radius)',
                          color: 'var(--text)',
                        }}
                      >
                        <CheckIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>Odd one out</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!round.answeredCorrectly && <MistakeNotice message={feedback} />}

            {round.answeredCorrectly && (
              <section
                aria-live="polite"
                className="p-4 border flex flex-col gap-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <div className="flex items-start gap-2.5">
                  <CheckIcon className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div
                      className="text-xs font-semibold"
                      style={{color: 'var(--text-muted)'}}
                    >
                      Rule: {RULES[round.ruleId].label}
                    </div>
                    <div className="text-sm font-semibold mt-0.5">
                      {round.propertyLabel}
                    </div>
                    <p
                      className="text-xs mt-0.5"
                      style={{color: 'var(--text-muted)'}}
                    >
                      {round.explanation}
                    </p>
                  </div>
                </div>

                {round.hubId && COUNTRIES_BY_ID.get(round.hubId) && (
                  <div className="flex items-center gap-2 text-xs">
                    <span style={{color: 'var(--text-muted)'}}>Hub:</span>
                    {(() => {
                      const hub = COUNTRIES_BY_ID.get(round.hubId!)!;
                      const hubName = getCountryDisplayName(hub);
                      return (
                        <span
                          className="px-2.5 py-1 border flex items-center gap-1.5 font-semibold"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: 'var(--accent)',
                            borderRadius: 'var(--radius)',
                          }}
                        >
                          <CountryFlag a2={hub.a2} name={hubName} />
                          <span>{hubName}</span>
                        </span>
                      );
                    })()}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {groupMembers.map((member) => {
                    const mName = getCountryDisplayName(member);
                    return (
                      <span
                        key={member.id}
                        className="px-2.5 py-1 border flex items-center gap-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--surface-muted)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius)',
                        }}
                      >
                        <CountryFlag a2={member.a2} name={mName} />
                        <span>{mName}</span>
                      </span>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleNextRound}
                  className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: 'var(--accent)',
                    borderRadius: 'var(--radius)',
                    color: 'var(--accent-text)',
                    outlineColor: 'var(--accent)',
                  }}
                >
                  Next round
                </button>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
