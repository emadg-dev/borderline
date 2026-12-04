import React, {useEffect, useMemo, useRef, useState} from 'react';
import {BrandHomeButton} from '../../../brand/BrandMark';
import {CountryFlag} from '../../../components/CountryFlag';
import {AlertIcon, CheckIcon, HomeIcon, SettingsIcon} from '../../../components/Icons';
import {getCountryShadeFill} from '../../../components/MapTile';
import {COUNTRIES_BY_ID, getCountryDisplayName} from '../../../data';
import {type AtlasData, renderGroupMapPaths} from '../../../maps/atlas';
import {
  PAIRS_MISMATCH_DELAY_MS,
  PAIRS_MODE,
  PAIRS_PAIR_COUNT,
  type PairsCard,
  type PairsPuzzle,
} from '../../../modes/pairs';
import type {Country, PairsCardFeature} from '../../../types/game';
import {ResultsScreen} from '../../shared/ResultsScreen';

interface PairsViewProps {
  puzzle: PairsPuzzle;
  atlas: AtlasData;
  bestScore: number;
  isNewBest: boolean;
  isDaily?: boolean;
  dailyShareText?: string;
  haptics: boolean;
  onUpdatePuzzle: (next: PairsPuzzle) => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onChangeMode: () => void;
}

const FEATURE_LABEL: Record<PairsCardFeature, string> = {
  map: 'Map',
  name: 'Name',
  flag: 'Flag',
  capital: 'Capital',
};

const PairMapFace: React.FC<{country: Country; atlas: AtlasData}> = ({country, atlas}) => {
  const mapData = useMemo(
    () => renderGroupMapPaths([country], atlas, 100, 74, 5),
    [country, atlas]
  );
  return (
    <div className="flex-1 min-h-0 w-full flex items-center justify-center">
      {mapData.paths.length > 0 && (
        <svg viewBox={mapData.viewBox} className="w-full h-full block" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {mapData.paths.map((item) => (
            <path
              key={item.countryId}
              d={item.d}
              transform={item.transform ?? mapData.transform}
              fill={getCountryShadeFill('var(--tile-bg)', 0, true)}
              stroke="var(--map-stroke)"
              strokeWidth={0.75}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      )}
    </div>
  );
};

export const PairsView: React.FC<PairsViewProps> = ({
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
  const latestPuzzleRef = useRef(puzzle);
  latestPuzzleRef.current = puzzle;

  useEffect(() => {
    if (!puzzle.pendingMismatch || puzzle.status !== 'playing') return;
    const timer = window.setTimeout(() => {
      const current = latestPuzzleRef.current;
      if (!current.pendingMismatch || current.status !== 'playing') return;
      const result = PAIRS_MODE.check(current, {type: 'resolveMismatch'});
      if (result.valid) onUpdatePuzzle(result.puzzle);
    }, PAIRS_MISMATCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [puzzle.pendingMismatch, puzzle.status, onUpdatePuzzle]);

  const matchedSet = useMemo(() => new Set(puzzle.matchedCountryIds), [puzzle.matchedCountryIds]);
  const flippedSet = useMemo(() => new Set(puzzle.flippedCardIds), [puzzle.flippedCardIds]);
  const mismatchSet = useMemo(() => new Set(puzzle.lastMismatchCardIds), [puzzle.lastMismatchCardIds]);
  const featureLabel = puzzle.cardFeatures.map((feature) => FEATURE_LABEL[feature]).join(' + ');

  const handleFlip = (card: PairsCard) => {
    const result = PAIRS_MODE.check(puzzle, {type: 'flip', cardId: card.cardId});
    if (result.puzzle !== puzzle) onUpdatePuzzle(result.puzzle);
    if (result.feedback) setFeedback(result.feedback);
    else if (result.valid && result.puzzle.flippedCardIds.length === 1) setFeedback(null);
    if (result.puzzle.pendingMismatch) {
      setShakeKey((value) => value + 1);
      if (haptics && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
    }
  };

  const handleCardKeyDown = (event: React.KeyboardEvent, index: number) => {
    const columns = window.innerWidth >= 640 ? 4 : 3;
    const total = puzzle.cards.length;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % total;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + total) % total;
    else if (event.key === 'ArrowDown') nextIndex = Math.min(total - 1, index + columns);
    else if (event.key === 'ArrowUp') nextIndex = Math.max(0, index - columns);
    if (nextIndex !== null && gridRef.current) {
      event.preventDefault();
      gridRef.current.querySelectorAll<HTMLButtonElement>('button[data-pair-card="true"]')[nextIndex]?.focus();
    }
  };

  const renderFeature = (feature: PairsCardFeature, country: Country, countryName: string) => {
    if (feature === 'map') return <PairMapFace country={country} atlas={atlas}/>;
    if (feature === 'flag') {
      return <div className="flex-1 flex items-center justify-center"><CountryFlag a2={country.a2} name={countryName} size="lg"/></div>;
    }
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-1 min-w-0">
        <span className="text-[10px] font-semibold uppercase tracking-wide" style={{color: 'var(--text-muted)'}}>{FEATURE_LABEL[feature]}</span>
        <span className="text-sm font-semibold leading-tight break-words line-clamp-3">{feature === 'capital' ? country.cap : countryName}</span>
      </div>
    );
  };

  return (
    <div className="min-h-dvh flex flex-col items-center px-4 py-5 sm:py-6" style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}>
      <main className="w-full max-w-[520px] flex flex-col gap-3.5">
        <header className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">
            <BrandHomeButton onClick={onChangeMode} />Pairs
          </h1>
          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 border text-end" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
              <div className="text-[11px] leading-none" style={{color: 'var(--text-muted)'}}>Pairs</div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">{puzzle.matchedCountryIds.length}/{PAIRS_PAIR_COUNT}</div>
            </div>
            <div className="px-3 py-1.5 border text-end" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
              <div className="text-[11px] leading-none" style={{color: 'var(--text-muted)'}}>Score</div>
              <div className="text-sm font-semibold tabular-nums mt-1 leading-none">{puzzle.score}</div>
            </div>
            <button type="button" onClick={onOpenSettings} aria-label="Settings" title="Settings" className="min-w-[44px] min-h-[44px] border flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', outlineColor: 'var(--accent)'}}>
              <SettingsIcon/>
            </button>
          </div>
        </header>

        <div className="flex items-center justify-between gap-2 text-xs px-0.5" style={{color: 'var(--text-muted)'}}>
          <span className="truncate">{featureLabel} · {puzzle.difficulty}</span>
          <div className="flex items-center gap-3 shrink-0">
            {!isDaily && <button type="button" onClick={onRestart} className="font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2" style={{color: 'var(--text)', outlineColor: 'var(--accent)'}}>Restart</button>}
            <button type="button" onClick={onChangeMode} className="inline-flex items-center gap-1.5 font-semibold underline-offset-2 hover:underline py-1 focus-visible:outline-2 focus-visible:outline-offset-2" style={{color: 'var(--accent)', outlineColor: 'var(--accent)'}}><HomeIcon size={16}/>Home</button>
          </div>
        </div>

        {puzzle.status !== 'playing' ? (
          <ResultsScreen
            modeTitle="Pairs"
            ruleLabel={featureLabel}
            result={puzzle.status}
            score={puzzle.score}
            bestScore={bestScore}
            isNewBest={isNewBest}
            isDaily={isDaily}
            dailyShareText={dailyShareText}
            mistakesUsed={0}
            mistakesAllowed="unlimited"
            showMistakes={false}
            didYouKnow={puzzle.didYouKnow ?? ''}
            onPlayAgain={onRestart}
            onChangeMode={onChangeMode}
            extraSummary={
              <div className="p-3.5 border flex flex-col gap-2 text-xs" style={{backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
                <span className="font-semibold" style={{color: 'var(--text-muted)'}}>Pairs in this puzzle</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {puzzle.pairCountryIds.map((id) => {
                    const country = COUNTRIES_BY_ID.get(id);
                    if (!country) return null;
                    const name = getCountryDisplayName(country);
                    const isMatched = matchedSet.has(id);
                    return (
                      <div key={id} className="px-2.5 py-1.5 border flex items-center justify-between gap-2" style={{backgroundColor: isMatched ? 'var(--state-correct)' : 'var(--surface)', borderColor: isMatched ? 'var(--state-correct)' : 'var(--border)', borderRadius: 'var(--radius)'}}>
                        <span className="flex items-center gap-1.5 min-w-0 font-semibold"><CountryFlag a2={country.a2} name={name}/><span className="truncate">{name}</span></span>
                        <span className="flex items-center gap-1 shrink-0 text-[11px] font-semibold">
                          {isMatched ? <><CheckIcon className="w-3 h-3 shrink-0"/><span>Matched</span></> : <><AlertIcon className="w-3 h-3 shrink-0"/><span>Missed</span></>}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            }
          />
        ) : (
          <>
            <p className="text-xs" style={{color: 'var(--text-muted)'}}>Match each country’s {FEATURE_LABEL[puzzle.cardFeatures[0]].toLowerCase()} with its {FEATURE_LABEL[puzzle.cardFeatures[1]].toLowerCase()}. There is no mistake limit.</p>
            <div ref={gridRef} role="group" aria-label="Memory pairs grid" className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {puzzle.cards.map((card, index) => {
                const country = COUNTRIES_BY_ID.get(card.countryId);
                if (!country) return null;
                const isMatched = matchedSet.has(card.countryId);
                const isFlipped = flippedSet.has(card.cardId);
                const isMismatched = puzzle.pendingMismatch && mismatchSet.has(card.cardId);
                const isShaking = shakeKey > 0 && isMismatched;
                const countryName = getCountryDisplayName(country);
                const cardAriaLabel = isMatched
                  ? `${countryName}, matched`
                  : !isFlipped
                    ? `Face-down card ${index + 1}`
                    : card.feature === 'capital'
                      ? `Capital: ${country.cap}`
                      : card.feature === 'flag'
                        ? `${countryName} flag`
                        : card.feature === 'map'
                          ? `${countryName} map`
                          : countryName;
                let backgroundColor = 'var(--surface)';
                if (isMatched) backgroundColor = 'var(--surface-muted)';
                else if (isMismatched) backgroundColor = 'var(--state-wrong)';
                else if (isFlipped) backgroundColor = card.feature === 'map' ? 'var(--tile-bg)' : 'var(--surface-muted)';
                return (
                  <button
                    key={isShaking ? `${card.cardId}-${shakeKey}` : card.cardId}
                    type="button"
                    data-pair-card="true"
                    disabled={isMatched || isFlipped || puzzle.pendingMismatch}
                    aria-label={cardAriaLabel}
                    onClick={() => handleFlip(card)}
                    onKeyDown={(event) => handleCardKeyDown(event, index)}
                    className={`min-h-[104px] aspect-[4/5] p-2.5 border flex flex-col items-center justify-center text-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${isShaking ? 'animate-mistake-shake' : ''}`}
                    style={{backgroundColor, borderColor: isMatched ? 'var(--border)' : isMismatched ? 'var(--state-wrong)' : isFlipped ? 'var(--accent)' : 'var(--border)', borderStyle: isMatched ? 'dashed' : 'solid', borderRadius: 'var(--radius)', color: 'var(--text)', opacity: isMatched ? 0.5 : 1, outlineColor: 'var(--accent)'}}
                  >
                    {isMatched ? (
                      <><CheckIcon className="w-5 h-5"/><span className="text-xs font-semibold leading-tight line-clamp-2">{countryName}</span></>
                    ) : !isFlipped ? (
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" style={{color: 'var(--text-muted)'}}>
                          <rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="3"/>
                        </svg>
                        <span className="text-[11px] font-semibold tabular-nums" style={{color: 'var(--text-muted)'}}>{index + 1}</span>
                      </div>
                    ) : (
                      <>
                        {renderFeature(card.feature, country, countryName)}
                        {isMismatched && <span className="text-[11px] font-semibold flex items-center gap-1"><AlertIcon className="w-3 h-3"/>No match</span>}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            {feedback && <p role="status" aria-live="polite" className="text-xs text-center" style={{color: 'var(--text-muted)'}}>{feedback}</p>}
          </>
        )}
      </main>
    </div>
  );
};
