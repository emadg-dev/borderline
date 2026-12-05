import React, {useMemo, useState} from 'react';
import {BrandHomeButton} from '../../../brand/BrandMark';
import {CountryFlag} from '../../../components/CountryFlag';
import {HomeIcon, SettingsIcon} from '../../../components/Icons';
import {
  getCountryShadeFill,
  getTileBackgroundColor,
} from '../../../components/MapTile';
import {
  COUNTRIES_BY_ID,
  RULES,
  getCountryDisplayName,
} from '../../../data';
import {type AtlasData, renderGroupMapPaths} from '../../../maps/atlas';
import {GROW_MODE, type GrowPuzzle} from '../../../modes/grow';
import {getCompatibilityGraph, getNeighbors} from '../../../modes/graph';
import type {Country, Tile} from '../../../types/game';
import {LivesIndicator} from '../../shared/LivesIndicator';
import {MistakeNotice} from '../../shared/MistakeNotice';
import {ResultsScreen} from '../../shared/ResultsScreen';
import {GrowMapPicker} from './GrowMapPicker';
interface GrowViewProps {
  puzzle: GrowPuzzle;
  atlas: AtlasData;
  bestScore: number;
  isNewBest: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  haptics: boolean;
  onUpdatePuzzle: (next: GrowPuzzle) => void;
  onOpenSettings: () => void;
  onInspectCountry: (tile: Tile) => void;
  onRestart: () => void;
  onChangeMode: () => void;
}
export const GrowView: React.FC<GrowViewProps> = ({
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
  const [feedbackTone, setFeedbackTone] = useState<'neutral' | 'success'>(
    'neutral'
  );
  const [shakeKey, setShakeKey] = useState(0);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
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
  const groupCountries = useMemo(
    () =>
      puzzle.group
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c)),
    [puzzle.group]
  );
  const groupSet = useMemo(() => new Set(puzzle.group), [puzzle.group]);
  const groupMapData = useMemo(() => {
    if (groupCountries.length === 0) return null;
    return renderGroupMapPaths(groupCountries, atlas, 360, 150, 8);
  }, [groupCountries, atlas]);
  const bestGrowSolution = useMemo(() => {
    const graph = getCompatibilityGraph(poolCountries, puzzle.ruleId, puzzle.ruleSettings);
    const solution = puzzle.seedId ? [puzzle.seedId] : [];
    const visited = new Set(solution);
    for (let index = 0; index < solution.length && solution.length < puzzle.goalSize; index += 1) {
      for (const neighborId of getNeighbors(graph, solution[index])) {
        if (visited.has(neighborId)) continue;
        visited.add(neighborId);
        solution.push(neighborId);
        if (solution.length >= puzzle.goalSize) break;
      }
    }
    return solution;
  }, [poolCountries, puzzle.ruleId, puzzle.ruleSettings, puzzle.seedId, puzzle.goalSize]);
  const groupBg = useMemo(
    () =>
      getTileBackgroundColor({
        uid: 'grow-group',
        countries: groupCountries,
      }),
    [groupCountries]
  );
  const filteredCandidates = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    return poolCountries.filter((c) => {
      if (groupSet.has(c.id)) return false;
      if (!trimmed) return true;
      return (
        getCountryDisplayName(c).toLowerCase().includes(trimmed) ||
        c.n.toLowerCase().includes(trimmed) ||
        c.cap.toLowerCase().includes(trimmed)
      );
    });
  }, [poolCountries, groupSet, query]);
  const handlePickCountry = (countryId: string) => {
    const res = GROW_MODE.check(puzzle, {type: 'pick', countryId});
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
    } else if (res.valid) {
      setQuery('');
      setHighlightedIndex(0);
    }
  };
  const handleHint = () => {
    const res = GROW_MODE.check(puzzle, {type: 'hint'});
    onUpdatePuzzle(res.puzzle);
    if (res.feedback) {
      setFeedback(res.feedback);
      setFeedbackTone('neutral');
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
  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-5 sm:py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="map-game-layout w-full max-w-[520px] flex flex-col gap-3.5">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            <BrandHomeButton onClick={onChangeMode} />
            Grow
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
                Group
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {puzzle.group.length}/{puzzle.goalSize}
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
                Score
              </div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">
                {puzzle.score}
              </div>
            </div>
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
            {RULES[puzzle.ruleId].label} · {puzzle.difficulty} · Goal:{' '}
            <span className="tabular-nums">{puzzle.goalSize}</span>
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
        {/* Growing combined map card while playing */}
        {puzzle.status === 'playing' && (
          <section
            aria-label="Growing country group"
            className="border p-3.5 flex flex-col gap-2.5"
            style={{
              backgroundColor: groupBg,
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius)',
              color: 'var(--text)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">Connected group</span>
              <span className="text-xs font-semibold tabular-nums">
                {puzzle.group.length} / {puzzle.goalSize} countries
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onInspectCountry({
                  uid: `grow-group-${puzzle.group.length}`,
                  countries: groupCountries,
                })
              }
              aria-label={`Inspect current group of ${groupCountries.length} countries`}
              className="w-full h-36 sm:h-40 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{outlineColor: 'var(--accent)', borderRadius: 'var(--radius)'}}
            >
              {groupMapData && groupMapData.paths.length > 0 && (
                <svg
                  viewBox={groupMapData.viewBox}
                  className="w-full h-full block"
                  preserveAspectRatio="xMidYMid meet"
                  aria-hidden="true"
                >
                  {groupMapData.paths.map((item, idx) => (
                    <path
                      key={item.countryId}
                      d={item.d}
                      transform={item.transform ?? groupMapData.transform}
                      fill={getCountryShadeFill(
                        groupBg,
                        idx,
                        groupCountries.length === 1
                      )}
                      stroke="var(--map-stroke)"
                      strokeWidth={0.75}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              )}
            </button>
            <div
              className="flex flex-wrap items-center gap-1.5 pt-2 border-t"
              style={{borderColor: 'var(--border)'}}
            >
              {groupCountries.map((country) => {
                const name = getCountryDisplayName(country);
                const isSeed = country.id === puzzle.seedId;
                return (
                  <button
                    key={country.id}
                    type="button"
                    onClick={() =>
                      onInspectCountry({
                        uid: `grow-chip-${country.id}`,
                        countries: [country],
                      })
                    }
                    className="min-h-[34px] px-2 py-1 border flex items-center gap-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: isSeed ? 'var(--accent)' : 'var(--border)',
                      borderRadius: 'var(--radius)',
                      color: 'var(--text)',
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    <CountryFlag a2={country.a2} name={name} />
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        {puzzle.status !== 'playing' ? (
          <ResultsScreen
            modeTitle="Grow"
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
              <div
                className="p-3.5 border flex flex-col gap-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-semibold"
                    style={{color: 'var(--text-muted)'}}
                  >
                    Final group
                  </span>
                  <span className="font-semibold tabular-nums">
                    {puzzle.group.length} / {puzzle.goalSize}
                  </span>
                </div>
                {groupMapData && groupMapData.paths.length > 0 && (
                  <div
                    className="w-full h-36 border p-2 flex items-center justify-center"
                    style={{
                      backgroundColor: groupBg,
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius)',
                    }}
                  >
                    <svg
                      viewBox={groupMapData.viewBox}
                      className="w-full h-full block"
                      preserveAspectRatio="xMidYMid meet"
                      aria-hidden="true"
                    >
                      {groupMapData.paths.map((item, idx) => (
                        <path
                          key={item.countryId}
                          d={item.d}
                          transform={item.transform ?? groupMapData.transform}
                          fill={getCountryShadeFill(
                            groupBg,
                            idx,
                            groupCountries.length === 1
                          )}
                          stroke="var(--map-stroke)"
                          strokeWidth={0.75}
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>
                  </div>
                )}
                {puzzle.status === 'lost' && bestGrowSolution.length === puzzle.goalSize && (
                  <div className="pt-2 border-t flex flex-col gap-2" style={{borderColor: 'var(--border)'}}>
                    <div className="font-semibold" style={{color: 'var(--text-muted)'}}>One optimal solution · {puzzle.goalSize - 1} picks</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {bestGrowSolution.map((id, index) => {
                        const country = COUNTRIES_BY_ID.get(id);
                        if (!country) return null;
                        return <React.Fragment key={id}>
                          <span className="px-2 py-1 border flex items-center gap-1.5 font-semibold" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
                            <CountryFlag a2={country.a2} name={getCountryDisplayName(country)} />
                            <span>{getCountryDisplayName(country)}</span>
                          </span>
                          {index < bestGrowSolution.length - 1 && <span style={{color: 'var(--text-muted)'}}>→</span>}
                        </React.Fragment>;
                      })}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  {groupCountries.map((country) => {
                    const name = getCountryDisplayName(country);
                    return (
                      <span
                        key={country.id}
                        className="px-2 py-1 border flex items-center gap-1.5 font-semibold"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius)',
                        }}
                      >
                        <CountryFlag a2={country.a2} name={name} />
                        <span>{name}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            }
          />
        ) : (
          <>
            <p className="text-xs" style={{color: 'var(--text-muted)'}}>
              Pick any country compatible with at least one country in your group
              under <span className="font-semibold">{RULES[puzzle.ruleId].label}</span>.
            </p>
            <GrowMapPicker
              atlas={atlas}
              groupIds={puzzle.group}
              hintCountryId={puzzle.activeHintCountryId}
              lastAddedCountryId={puzzle.lastAddedCountryId}
              invalidCountryId={puzzle.lastInvalidCountryId}
              shakeKey={shakeKey}
            />
            <MistakeNotice message={feedback} tone={feedbackTone} />
            {/* Searchable keyboard-accessible country list */}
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
                  placeholder="Search a country to add..."
                  aria-label="Search countries to add to your group"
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
                role="listbox"
                aria-label="Available countries"
                className="max-h-56 overflow-y-auto divide-y"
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
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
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
                          <span
                            className="text-xs"
                            style={{color: 'var(--text-muted)'}}
                          >
                            {country.cont}
                          </span>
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
