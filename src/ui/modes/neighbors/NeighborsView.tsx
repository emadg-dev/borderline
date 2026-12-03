import React, {useMemo, useRef, useState} from 'react';
import {BrandMark} from '../../../brand/BrandMark';
import {CountryFlag} from '../../../components/CountryFlag';
import {AlertIcon, CheckIcon, HomeIcon, SettingsIcon} from '../../../components/Icons';
import {getCountryShadeFill} from '../../../components/MapTile';
import {
  COUNTRIES_BY_ID,
  RULES,
  getCountryDisplayName,
} from '../../../data';
import {type AtlasData, renderGroupMapPaths} from '../../../maps/atlas';
import {
  NEIGHBORS_MODE,
  type NeighborsPuzzle,
} from '../../../modes/neighbors';
import type {Country, Tile} from '../../../types/game';
import {LivesIndicator} from '../../shared/LivesIndicator';
import {MistakeNotice} from '../../shared/MistakeNotice';
import {ResultsScreen} from '../../shared/ResultsScreen';

interface NeighborsViewProps {
  puzzle: NeighborsPuzzle;
  atlas: AtlasData;
  bestScore: number;
  isNewBest: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  haptics: boolean;
  onUpdatePuzzle: (next: NeighborsPuzzle) => void;
  onOpenSettings: () => void;
  onInspectCountry: (tile: Tile) => void;
  onRestart: () => void;
  onChangeMode: () => void;
}

export const NeighborsView: React.FC<NeighborsViewProps> = ({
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
  const [feedback, setFeedback] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const round = puzzle.currentRound;
  const targetCountry = COUNTRIES_BY_ID.get(round.targetId);

  const mapData = useMemo(() => {
    if (!targetCountry) return null;
    return renderGroupMapPaths([targetCountry], atlas, 280, 150, 8);
  }, [targetCountry, atlas]);

  const candidates = useMemo(
    () =>
      round.candidateIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c)),
    [round.candidateIds]
  );

  const selectedSet = useMemo(() => new Set(round.selectedIds), [round.selectedIds]);
  const correctSelectedSet = useMemo(
    () => new Set(round.correctSelectedIds),
    [round.correctSelectedIds]
  );
  const wrongSelectedSet = useMemo(
    () => new Set(round.wrongSelectedIds),
    [round.wrongSelectedIds]
  );
  const missedSet = useMemo(() => new Set(round.missedIds), [round.missedIds]);

  const handleToggle = (countryId: string) => {
    const res = NEIGHBORS_MODE.check(puzzle, {type: 'toggle', countryId});
    if (res.valid) {
      onUpdatePuzzle(res.puzzle);
    }
  };

  const handleCheck = () => {
    const res = NEIGHBORS_MODE.check(puzzle, {type: 'check'});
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
    const res = NEIGHBORS_MODE.check(puzzle, {type: 'nextRound'});
    if (res.valid) {
      onUpdatePuzzle(res.puzzle);
      setFeedback(null);
    }
  };

  const handleChipKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const cols = window.innerWidth >= 640 ? 3 : 2;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % candidates.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + candidates.length) % candidates.length;
    else if (e.key === 'ArrowDown')
      nextIdx = Math.min(candidates.length - 1, idx + cols);
    else if (e.key === 'ArrowUp') nextIdx = Math.max(0, idx - cols);

    if (nextIdx !== null && gridRef.current) {
      e.preventDefault();
      const buttons = gridRef.current.querySelectorAll<HTMLButtonElement>(
        'button[data-chip="true"]'
      );
      buttons[nextIdx]?.focus();
    }
  };

  const targetBg = 'var(--tile-bg)';

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-5 sm:py-6"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[520px] flex flex-col gap-3.5">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            <BrandMark size={20} className="inline-block align-middle me-2" />
            Neighbors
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
            {RULES[puzzle.ruleId].label} · Round{' '}
            <span className="tabular-nums">
              {round.roundNumber}/{puzzle.totalRounds}
            </span>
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
            modeTitle="Neighbors"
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
                    Rounds completed
                  </span>
                  <span className="font-semibold tabular-nums">
                    {puzzle.roundsCompleted}/{puzzle.totalRounds} (
                    {puzzle.perfectRounds} perfect)
                  </span>
                </div>

                {targetCountry && (
                  <div
                    className="p-3.5 border flex flex-col gap-2"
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
                        Neighbors of {getCountryDisplayName(targetCountry)}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {round.correctIds.length}
                      </span>
                    </div>

                    {round.correctIds.length === 0 ? (
                      <p style={{color: 'var(--text-muted)'}}>No land borders.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {round.correctIds.map((id) => {
                          const neighbor = COUNTRIES_BY_ID.get(id);
                          if (!neighbor) return null;
                          const nName = getCountryDisplayName(neighbor);
                          const wasMatched =
                            round.checked && correctSelectedSet.has(id);
                          const wasMissed = round.checked && missedSet.has(id);
                          return (
                            <span
                              key={id}
                              className="px-2 py-1 border flex items-center gap-1.5 font-semibold"
                              style={{
                                backgroundColor: wasMatched
                                  ? 'var(--state-correct)'
                                  : 'var(--surface)',
                                borderColor: wasMatched
                                  ? 'var(--state-correct)'
                                  : wasMissed
                                    ? 'var(--accent)'
                                    : 'var(--border)',
                                borderRadius: 'var(--radius)',
                              }}
                            >
                              <CountryFlag a2={neighbor.a2} name={nName} />
                              <span>{nName}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            }
          />
        ) : (
          <>
            {/* Large target country map card */}
            {targetCountry && (
              <button
                type="button"
                onClick={() =>
                  onInspectCountry({
                    uid: `neighbors-target-${targetCountry.id}`,
                    countries: [targetCountry],
                  })
                }
                aria-label={`${getCountryDisplayName(targetCountry)}. Tap to inspect country details`}
                className="w-full border p-3.5 flex flex-col gap-2.5 text-start focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: targetBg,
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                <div className="w-full h-36 sm:h-44 flex items-center justify-center">
                  {mapData && mapData.paths.length > 0 && (
                    <svg
                      viewBox={mapData.viewBox}
                      className="w-full h-full block"
                      preserveAspectRatio="xMidYMid meet"
                      aria-hidden="true"
                    >
                      {mapData.paths.map((item) => (
                        <path
                          key={item.countryId}
                          d={item.d}
                          transform={mapData.transform}
                          fill={getCountryShadeFill(targetBg, 0, true)}
                          stroke="var(--map-stroke)"
                          strokeWidth={0.75}
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <CountryFlag
                      a2={targetCountry.a2}
                      name={getCountryDisplayName(targetCountry)}
                    />
                    <span className="text-base font-semibold truncate">
                      {getCountryDisplayName(targetCountry)}
                    </span>
                  </div>
                  <span
                    className="text-xs font-semibold tabular-nums shrink-0"
                    style={{color: 'var(--text)'}}
                  >
                    {round.checked
                      ? `${round.correctIds.length} ${round.correctIds.length === 1 ? 'neighbor' : 'neighbors'}`
                      : `Selected: ${round.selectedIds.length}`}
                  </span>
                </div>
              </button>
            )}

            <p className="text-xs" style={{color: 'var(--text-muted)'}}>
              {round.checked
                ? `Answer count: ${round.correctIds.length} land-border ${round.correctIds.length === 1 ? 'neighbor' : 'neighbors'}.`
                : 'Select every land-border neighbor, then tap Check.'}
            </p>

            {/* Chip grid (scrolls when > 12 candidates) */}
            <div
              ref={gridRef}
              role="group"
              aria-label="Candidate countries"
              className={`grid grid-cols-2 sm:grid-cols-3 gap-2 ${
                candidates.length > 12 ? 'max-h-[300px] overflow-y-auto pr-1' : ''
              }`}
            >
              {candidates.map((country, idx) => {
                const name = getCountryDisplayName(country);
                const isSelected = selectedSet.has(country.id);
                const isMatched = round.checked && correctSelectedSet.has(country.id);
                const isWrong = round.checked && wrongSelectedSet.has(country.id);
                const isMissed = round.checked && missedSet.has(country.id);
                const isShaking = shakeKey > 0 && isWrong;

                let bg = 'var(--surface)';
                let borderColor = 'var(--border)';
                let statusText: string | null = null;

                if (!round.checked && isSelected) {
                  bg = 'var(--surface-muted)';
                  borderColor = 'var(--accent)';
                } else if (isMatched) {
                  bg = 'var(--state-correct)';
                  borderColor = 'var(--state-correct)';
                  statusText = 'Match';
                } else if (isWrong) {
                  bg = 'var(--state-wrong)';
                  borderColor = 'var(--state-wrong)';
                  statusText = 'Wrong';
                } else if (isMissed) {
                  bg = 'var(--surface-muted)';
                  borderColor = 'var(--accent)';
                  statusText = 'Missed';
                }

                return (
                  <button
                    key={isShaking ? `${country.id}-${shakeKey}` : country.id}
                    type="button"
                    data-chip="true"
                    aria-pressed={!round.checked ? isSelected : undefined}
                    disabled={round.checked}
                    onClick={() => handleToggle(country.id)}
                    onKeyDown={(e) => handleChipKeyDown(e, idx)}
                    className={`min-h-[48px] px-2.5 py-2 border flex items-center justify-between gap-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 ${
                      isShaking ? 'animate-mistake-shake' : ''
                    }`}
                    style={{
                      backgroundColor: bg,
                      borderColor,
                      borderStyle: isMissed ? 'dashed' : 'solid',
                      borderRadius: 'var(--radius)',
                      color: 'var(--text)',
                      opacity:
                        round.checked && !isMatched && !isWrong && !isMissed
                          ? 0.5
                          : 1,
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <CountryFlag a2={country.a2} name={name} />
                      <span className="text-xs font-semibold leading-tight line-clamp-2 break-words">
                        {name}
                      </span>
                    </span>

                    <span className="shrink-0 flex items-center gap-1">
                      {!round.checked && isSelected && (
                        <CheckIcon className="w-4 h-4" />
                      )}
                      {isMatched && (
                        <span className="flex items-center gap-0.5 text-[10px] font-semibold">
                          <CheckIcon className="w-3.5 h-3.5" />
                          <span>{statusText}</span>
                        </span>
                      )}
                      {(isWrong || isMissed) && (
                        <span className="flex items-center gap-0.5 text-[10px] font-semibold">
                          <AlertIcon className="w-3.5 h-3.5" />
                          <span>{statusText}</span>
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <MistakeNotice
              message={feedback}
              tone={
                round.checked && round.roundMistakes === 0
                  ? 'success'
                  : 'neutral'
              }
            />

            {!round.checked ? (
              <button
                type="button"
                onClick={handleCheck}
                className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--accent)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--accent-text)',
                  outlineColor: 'var(--accent)',
                }}
              >
                Check ({round.selectedIds.length} selected)
              </button>
            ) : (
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
