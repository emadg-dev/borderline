import React, {useMemo, useRef, useState} from 'react';
import {CountryFlag} from '../../../components/CountryFlag';
import {CheckIcon, SettingsIcon, UndoIcon} from '../../../components/Icons';
import {MapTile} from '../../../components/MapTile';
import {
  COUNTRIES_BY_ID,
  RULES,
  getCountryDisplayName,
} from '../../../data';
import type {AtlasData} from '../../../maps/atlas';
import {CHAIN_MODE, type ChainPuzzle} from '../../../modes/chain';
import type {Country, Tile} from '../../../types/game';
import {LivesIndicator} from '../../shared/LivesIndicator';
import {MistakeNotice} from '../../shared/MistakeNotice';
import {ResultsScreen} from '../../shared/ResultsScreen';
import {ChainMapPicker} from './ChainMapPicker';

interface ChainViewProps {
  puzzle: ChainPuzzle;
  atlas: AtlasData;
  bestScore: number;
  isNewBest: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  haptics: boolean;
  onUpdatePuzzle: (next: ChainPuzzle) => void;
  onOpenSettings: () => void;
  onInspectCountry: (tile: Tile) => void;
  onRestart: () => void;
  onChangeMode: () => void;
}

export const ChainView: React.FC<ChainViewProps> = ({
  puzzle,
  atlas,
  bestScore,
  isNewBest,
  isDaily = false,
  dailyShareText,
  haptics,
  onUpdatePuzzle,
  onOpenSettings,
  onInspectCountry,
  onRestart,
  onChangeMode,
}) => {
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [showShortestPath, setShowShortestPath] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const poolCountries = useMemo(
    () =>
      puzzle.poolCountryIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c))
        .sort((a, b) =>
          getCountryDisplayName(a).localeCompare(getCountryDisplayName(b))
        ),
    [puzzle.poolCountryIds]
  );

  const startCountry = COUNTRIES_BY_ID.get(puzzle.startId);
  const targetCountry = COUNTRIES_BY_ID.get(puzzle.targetId);

  const chainCountries = useMemo(
    () =>
      puzzle.chain
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c)),
    [puzzle.chain]
  );

  const chainSet = useMemo(() => new Set(puzzle.chain), [puzzle.chain]);

  const filteredCandidates = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return poolCountries.filter((c) => {
      if (chainSet.has(c.id)) return false;
      if (!trimmed) return true;
      return (
        getCountryDisplayName(c).toLowerCase().includes(trimmed) ||
        c.n.toLowerCase().includes(trimmed) ||
        c.cap.toLowerCase().includes(trimmed)
      );
    });
  }, [poolCountries, chainSet, query]);

  const handlePickCountry = (countryId: string) => {
    const res = CHAIN_MODE.check(puzzle, {type: 'pick', countryId});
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
    } else if (res.valid) {
      setQuery('');
      setHighlightedIndex(0);
    }
  };

  const handleUndo = () => {
    const res = CHAIN_MODE.check(puzzle, {type: 'undo'});
    if (res.valid) {
      onUpdatePuzzle(res.puzzle);
      setFeedback(null);
    } else if (res.feedback) {
      setFeedback(res.feedback);
    }
  };

  const handleHint = () => {
    const res = CHAIN_MODE.check(puzzle, {type: 'hint'});
    onUpdatePuzzle(res.puzzle);
    if (res.feedback) setFeedback(res.feedback);
  };

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (filteredCandidates.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        Math.min(filteredCandidates.length - 1, prev + 1)
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const candidate = filteredCandidates[highlightedIndex];
      if (candidate) {
        handlePickCountry(candidate.id);
      }
    }
  };

  const hintsRemaining =
    puzzle.hintLimit === 'unlimited'
      ? '∞'
      : puzzle.hintLimit === 'off'
        ? 0
        : Math.max(0, 2 - puzzle.hintsUsed);

  const canUseHint =
    puzzle.status === 'playing' &&
    puzzle.hintLimit !== 'off' &&
    (puzzle.hintLimit === 'unlimited' || puzzle.hintsUsed < 2);

  const canUseUndo =
    puzzle.status === 'playing' &&
    puzzle.freeUndoEnabled &&
    puzzle.chain.length > 1;

  const stepsTaken = Math.max(0, puzzle.chain.length - 1);
  const intermediateCountries = chainCountries.slice(1, puzzle.status === 'won' ? -1 : undefined);
  const lastCountry = chainCountries[chainCountries.length - 1];

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-5 sm:py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[520px] flex flex-col gap-3.5">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            Chain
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
                Steps
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {stepsTaken}
              </div>
            </div>

            {puzzle.freeUndoEnabled && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUseUndo}
                aria-label="Undo last step"
                title="Undo last step"
                className="min-w-[44px] min-h-[44px] border flex items-center justify-center disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                <UndoIcon />
              </button>
            )}

            {puzzle.hintLimit !== 'off' && (
              <button
                type="button"
                onClick={handleHint}
                disabled={!canUseHint}
                aria-label={`Use hint (${hintsRemaining} remaining)`}
                className="min-h-[44px] px-2.5 border text-xs font-semibold tabular-nums disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                Hint ({hintsRemaining})
              </button>
            )}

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
            {RULES[puzzle.ruleId].label} · {puzzle.difficulty}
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
              className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{color: 'var(--accent)', outlineColor: 'var(--accent)'}}
            >
              Setup
            </button>
          </div>
        </div>

        {/* Start and Target end tiles + chain track */}
        <section
          aria-label="Chain track"
          className="p-3 border flex flex-col gap-3"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            borderRadius: 'var(--radius)',
          }}
        >
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
            {startCountry && (
              <div className="flex flex-col gap-1">
                <span
                  className="text-[11px] font-semibold"
                  style={{color: 'var(--text-muted)'}}
                >
                  Start
                </span>
                <div className="aspect-[5/4] w-full">
                  <MapTile
                    tile={{uid: `start-${startCountry.id}`, countries: [startCountry]}}
                    atlas={atlas}
                    isMerged={false}
                    isSpawned={false}
                    onActivate={onInspectCountry}
                  />
                </div>
              </div>
            )}

            <div
              aria-hidden="true"
              className="text-xs font-semibold pt-4"
              style={{color: 'var(--text-muted)'}}
            >
              to
            </div>

            {targetCountry && (
              <div className="flex flex-col gap-1">
                <span
                  className="text-[11px] font-semibold text-end"
                  style={{color: 'var(--text-muted)'}}
                >
                  Target
                </span>
                <div className="aspect-[5/4] w-full">
                  <MapTile
                    tile={{uid: `target-${targetCountry.id}`, countries: [targetCountry]}}
                    atlas={atlas}
                    isMerged={false}
                    isSpawned={false}
                    hintVisual={puzzle.status === 'won' ? 'match' : 'source'}
                    onActivate={onInspectCountry}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Appended chain steps */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{borderColor: 'var(--border)'}}>
            <span
              className="text-xs font-semibold me-1"
              style={{color: 'var(--text-muted)'}}
            >
              Chain:
            </span>
            {startCountry && (
              <button
                type="button"
                onClick={() =>
                  onInspectCountry({
                    uid: `chip-${startCountry.id}`,
                    countries: [startCountry],
                  })
                }
                className="min-h-[34px] px-2 py-1 border flex items-center gap-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <CountryFlag a2={startCountry.a2} name={getCountryDisplayName(startCountry)} />
                <span>{getCountryDisplayName(startCountry)}</span>
              </button>
            )}
            {intermediateCountries.map((country) => (
              <button
                key={country.id}
                type="button"
                onClick={() =>
                  onInspectCountry({
                    uid: `chip-${country.id}`,
                    countries: [country],
                  })
                }
                className="min-h-[34px] px-2 py-1 border flex items-center gap-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <CountryFlag a2={country.a2} name={getCountryDisplayName(country)} />
                <span>{getCountryDisplayName(country)}</span>
              </button>
            ))}
            {puzzle.status === 'won' && targetCountry && (
              <span
                className="min-h-[34px] px-2 py-1 border flex items-center gap-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--accent)',
                  borderColor: 'var(--accent)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--accent-text)',
                }}
              >
                <CheckIcon className="w-3.5 h-3.5" />
                <span>{getCountryDisplayName(targetCountry)}</span>
              </span>
            )}
          </div>
        </section>

        {puzzle.status !== 'playing' ? (
          <ResultsScreen
            modeTitle="Chain"
            ruleLabel={RULES[puzzle.ruleId].label}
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
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setShowShortestPath((prev) => !prev)}
                  className="min-h-[44px] px-3 border text-xs font-semibold text-start flex items-center justify-between focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                    outlineColor: 'var(--accent)',
                  }}
                >
                  <span>
                    {showShortestPath ? 'Hide shortest path' : 'Show shortest path'}
                  </span>
                  <span className="tabular-nums" style={{color: 'var(--text-muted)'}}>
                    {puzzle.shortestSteps} {puzzle.shortestSteps === 1 ? 'step' : 'steps'}
                  </span>
                </button>

                {showShortestPath && (
                  <div
                    className="p-3 border flex flex-wrap items-center gap-1.5"
                    style={{
                      backgroundColor: 'var(--surface-muted)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius)',
                    }}
                  >
                    {puzzle.shortestPath.map((id, idx) => {
                      const country = COUNTRIES_BY_ID.get(id);
                      if (!country) return null;
                      return (
                        <React.Fragment key={id}>
                          <span
                            className="px-2 py-1 border flex items-center gap-1.5 text-xs font-semibold"
                            style={{
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border)',
                              borderRadius: 'var(--radius)',
                            }}
                          >
                            <CountryFlag a2={country.a2} name={getCountryDisplayName(country)} />
                            <span>{getCountryDisplayName(country)}</span>
                          </span>
                          {idx < puzzle.shortestPath.length - 1 && (
                            <span className="text-xs" style={{color: 'var(--text-muted)'}}>
                              →
                            </span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            }
          />
        ) : (
          <>
            <ChainMapPicker
              atlas={atlas}
              poolCountries={poolCountries}
              chainIds={puzzle.chain}
              targetId={puzzle.targetId}
              hintCountryId={puzzle.activeHintCountryId}
              invalidCountryId={puzzle.lastInvalidCountryId}
              shakeKey={shakeKey}
              onPickCountry={handlePickCountry}
            />

            <MistakeNotice message={feedback} />

            {/* Searchable country list */}
            <section
              aria-label="Searchable country list"
              className="border overflow-hidden flex flex-col"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div
                className="p-2.5 border-b flex items-center gap-2"
                style={{borderColor: 'var(--border)'}}
              >
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleListKeyDown}
                  placeholder={
                    lastCountry
                      ? `Connect from ${getCountryDisplayName(lastCountry)}...`
                      : 'Search country...'
                  }
                  aria-label="Search countries to extend the chain"
                  className="w-full min-h-[44px] px-3 py-2 border text-base sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                    color: 'var(--text)',
                    outlineColor: 'var(--accent)',
                  }}
                />
              </div>

              <div
                ref={listRef}
                role="listbox"
                aria-label="Available countries"
                className="max-h-60 overflow-y-auto divide-y"
                style={{borderColor: 'var(--border)'}}
              >
                {filteredCandidates.length === 0 ? (
                  <div
                    className="p-4 text-xs text-center"
                    style={{color: 'var(--text-muted)'}}
                  >
                    No matching countries in pool.
                  </div>
                ) : (
                  filteredCandidates.map((country, idx) => {
                    const name = getCountryDisplayName(country);
                    const isHint = puzzle.activeHintCountryId === country.id;
                    const isTarget = puzzle.targetId === country.id;
                    const isActiveKeyboard = idx === highlightedIndex;
                    const isShaking =
                      shakeKey > 0 && puzzle.lastInvalidCountryId === country.id;

                    return (
                      <button
                        key={isShaking ? `${country.id}-${shakeKey}` : country.id}
                        type="button"
                        role="option"
                        aria-selected={isActiveKeyboard}
                        onClick={() => handlePickCountry(country.id)}
                        className={`w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-start focus-visible:outline-2 focus-visible:outline-inset ${
                          isShaking ? 'animate-mistake-shake' : ''
                        }`}
                        style={{
                          backgroundColor: isHint
                            ? 'var(--surface-muted)'
                            : isActiveKeyboard
                              ? 'var(--surface-muted)'
                              : 'transparent',
                          borderColor: 'var(--border)',
                          outlineColor: 'var(--accent)',
                        }}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <CountryFlag a2={country.a2} name={name} />
                          <span className="text-sm font-semibold truncate">
                            {name}
                          </span>
                          <span
                            className="text-xs truncate"
                            style={{color: 'var(--text-muted)'}}
                          >
                            {country.cont}
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5 shrink-0">
                          {isHint && (
                            <span
                              className="px-2 py-0.5 border text-[11px] font-semibold"
                              style={{
                                backgroundColor: 'var(--accent)',
                                borderColor: 'var(--accent)',
                                borderRadius: 'var(--radius)',
                                color: 'var(--accent-text)',
                              }}
                            >
                              Hint
                            </span>
                          )}
                          {isTarget && (
                            <span
                              className="px-2 py-0.5 border text-[11px] font-semibold"
                              style={{
                                backgroundColor: 'var(--surface-muted)',
                                borderColor: 'var(--border)',
                                borderRadius: 'var(--radius)',
                                color: 'var(--text)',
                              }}
                            >
                              Target
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
