import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {InfoRequest} from '../content/info';
import {preloadCountryFlags, scheduleCountryFlagPreload} from '../utils/flagCache';
import {CONTINENTS, COUNTRIES, GROUPS, RULES} from '../data';
import {CONNECTION_LEVEL_OPTIONS, filterCountriesWithConnections} from '../data/connections';
import {
  getPoolCountriesForSelection,
  validateCountryPool,
} from '../game/poolValidation';
import type {AtlasData} from '../maps/atlas';
import {useMotion} from '../motion';
import {MODES, getModeById, validateModePool} from '../modes';
import {
  DEFAULT_GROW_GOAL,
  type GrowGoal,
  getCappedGrowGoals,
} from '../modes/grow';
import {getOddOneOutRuleAvailability} from '../modes/odd_one_out';
import type {
  ConnectionLevel,
  Continent,
  Difficulty,
  MistakesLimit,
  ModeId,
  PairsCardFeature,
  RuleId,
  RuleSettings,
  UndoLimit,
  UserSettings,
  WinGoal,
} from '../types/game';
import {getUtcDateKey, getUtcDailySeed} from '../modes';
import {type DailyResult, readDailyResult} from '../modes/storage';
import {ModeGlyph} from '../ui/shared/ModeGlyph';
import {BrandMark, Wordmark} from '../brand/BrandMark';
import {ContinentMapSelector} from './ContinentMapSelector';
import {CalendarIcon, SettingsIcon, StatsIcon} from './Icons';
import {InfoButton} from './InfoButton';
import {InfoPopup} from './InfoPopup';
import {AccountAccess} from './AccountAccess';

export interface GameSetupConfig {
  modeId: ModeId;
  selectedContinents: Continent[];
  ruleId: RuleId;
  selectedRules?: RuleId[];
  ruleSettings: RuleSettings;
  winGoal: WinGoal;
  undoLimit: UndoLimit;
  growGoal?: GrowGoal;
  connectionLevel?: ConnectionLevel;
}

interface StartScreenProps {
  initialConfig: GameSetupConfig;
  settings: UserSettings;
  atlas: AtlasData | null;
  matchedCountryIds: string[] | null;
  atlasLoading: boolean;
  atlasError: string | null;
  onRetryAtlas: () => void;
  onOpenSettings: () => void;
  onOpenStats: () => void;
  savedGame: {modeTitle: string; score: number; savedAt: number; isDaily: boolean} | null;
  onContinueGame: () => void;
  onQuickStart: () => void;
  onViewDailyResult: (result: DailyResult) => void;
  onChangeSettings: (next: UserSettings) => void;
  onModeChange?: (modeId: ModeId) => void;
  onStart: (
    config: GameSetupConfig,
    excludedCountryIds: string[],
    customSeed?: string,
    isDaily?: boolean
  ) => void;
}

const GOAL_OPTIONS: Array<{value: WinGoal; label: string}> = [
  {value: 8, label: '8'},
  {value: 12, label: '12'},
  {value: 20, label: '20'},
  {value: 'endless', label: 'Endless'},
];

const UNDO_OPTIONS: Array<{value: UndoLimit; label: string}> = [
  {value: 0, label: '0'},
  {value: 3, label: '3'},
  {value: 'unlimited', label: 'Unlimited'},
];

const DIFFICULTY_OPTIONS: Array<{value: Difficulty; label: string}> = [
  {value: 'easy', label: 'Easy'},
  {value: 'medium', label: 'Medium'},
  {value: 'hard', label: 'Hard'},
];

const MISTAKES_OPTIONS: Array<{value: MistakesLimit; label: string}> = [
  {value: 1, label: '1'},
  {value: 3, label: '3'},
  {value: 5, label: '5'},
  {value: 'unlimited', label: '∞'},
];

const PAIRS_FEATURE_OPTIONS: Array<{value: PairsCardFeature; label: string; description: string}> = [
  {value: 'map', label: 'Map', description: 'Country outline'},
  {value: 'name', label: 'Name', description: 'Country name'},
  {value: 'flag', label: 'Flag', description: 'National flag'},
  {value: 'capital', label: 'Capital', description: 'Capital city'},
];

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

const MODE_TUTORIAL_TIPS: Record<ModeId, string[]> = {
  merge: ['Swipe the board or use the arrow keys / WASD to move all tiles.', 'When compatible countries meet, they merge into a larger group. Reach the selected country goal.'],
  chain: ['Choose countries one step at a time.', 'Each next country must connect to the previous country using the selected connection level. Complete the chain without running out of lives.'],
  odd_one_out: ['Compare the countries using the selected properties.', 'Choose the one country that does not share the hidden property with the others.'],
  neighbors: ['A target country is shown for each round.', 'Select every country connected to that target at the selected connection level, then submit your selection.'],
  grow: ['Start from the seed country shown on the board.', 'Expand your connected group by choosing a valid neighboring country until you reach the goal.'],
  locate: ['Read the name of the target country.', 'Tap or click that country on the map. Zoom and pan the map when needed.'],
  pairs: ['Each pair contains two different country clues.', 'Match each country to its corresponding map, name, flag, or capital.'],
  quartets: ['Select four countries that belong together.', 'Find all four groups by discovering their shared themes. You can deselect choices before submitting.'],
};

export const StartScreen: React.FC<StartScreenProps> = ({
  initialConfig,
  settings,
  atlas,
  matchedCountryIds,
  atlasLoading,
  atlasError,
  onRetryAtlas,
  onOpenSettings,
  onOpenStats,
  savedGame,
  onContinueGame,
  onQuickStart,
  onViewDailyResult,
  onChangeSettings,
  onModeChange,
  onStart,
}) => {
  const [modeId, setModeId] = useState<ModeId>(initialConfig.modeId);
  const [isDesktopLayout, setIsDesktopLayout] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 900px)');
    const updateLayout = () => setIsDesktopLayout(media.matches);
    updateLayout();
    media.addEventListener('change', updateLayout);
    return () => media.removeEventListener('change', updateLayout);
  }, []);
  const [selectedContinents, setSelectedContinents] = useState<Continent[]>(
    () => {
      const filtered = initialConfig.selectedContinents.filter(
        (c) => c !== 'Oceania'
      );
      return filtered.length > 0
        ? filtered
        : CONTINENTS.filter((c) => c !== 'Oceania');
    }
  );
  const [ruleId, setRuleId] = useState<RuleId>(initialConfig.ruleId);
  const [selectedRules, setSelectedRules] = useState<RuleId[]>(() =>
    initialConfig.selectedRules && initialConfig.selectedRules.length > 0
      ? initialConfig.selectedRules
      : RULE_ORDER.filter((r) => r !== 'continent' && r !== 'population_tier')
  );
  const [ruleSettings, setRuleSettings] = useState<RuleSettings>(
    initialConfig.ruleSettings
  );
  const [winGoal, setWinGoal] = useState<WinGoal>(initialConfig.winGoal);
  const [undoLimit, setUndoLimit] = useState<UndoLimit>(initialConfig.undoLimit);
  const [growGoal, setGrowGoal] = useState<GrowGoal>(
    initialConfig.growGoal ?? DEFAULT_GROW_GOAL
  );
  const [connectionLevel, setConnectionLevel] = useState<ConnectionLevel>(
    initialConfig.connectionLevel ?? initialConfig.ruleSettings.connectionLevel ?? 'land'
  );
  const [removeIsolated, setRemoveIsolated] = useState(false);
  const [customSeed, setCustomSeed] = useState('');
  const [isDaily, setIsDaily] = useState(false);
  const [isPreparingFlags, setIsPreparingFlags] = useState(false);
  const [infoRequest, setInfoRequest] = useState<InfoRequest | null>(null);
  const infoReturnFocusRef = useRef<HTMLElement | null>(null);
  const modesGridRef = useRef<HTMLDivElement>(null);
  const rulesListRef = useRef<HTMLDivElement>(null);
  const {mode: motionMode, tokens, animate, finishAll} = useMotion();

  const openInfo = (request: InfoRequest, triggerEl: HTMLElement) => {
    infoReturnFocusRef.current = triggerEl;
    setInfoRequest(request);
  };

  useEffect(() => {
    try {
      localStorage.setItem('borderline:setup:v1', JSON.stringify({
        modeId,
        selectedContinents,
        ruleId,
        selectedRules,
        ruleSettings,
        winGoal,
        undoLimit,
        growGoal,
        connectionLevel,
      }));
    } catch {
      // Keep setup usable when browser storage is unavailable.
    }
  }, [modeId, selectedContinents, ruleId, selectedRules, ruleSettings, winGoal, undoLimit, growGoal, connectionLevel]);
  const activeMode = getModeById(modeId) ?? MODES[0];
  const caps = activeMode.capabilities;

  useLayoutEffect(() => {
    const container = modesGridRef.current;
    if (!container || motionMode === 'off') return;
    const items = Array.from(container.children) as HTMLElement[];
    items.forEach((item, idx) => {
      finishAll(item);
      const delay = motionMode === 'full' && idx < 6 ? idx * 20 : motionMode === 'full' ? 100 : 0;
      animate(item, [
        {opacity: 0, transform: 'translate3d(0, 6px, 0)'},
        {opacity: 1, transform: 'translate3d(0, 0, 0)'},
      ], {
        duration: tokens.dFast,
        delay,
        easing: tokens.easeOut,
        fill: 'backwards',
        reducedKeyframes: [{opacity: 0}, {opacity: 1}],
        reducedDuration: tokens.dFast,
      });
    });
  }, [motionMode, tokens, animate, finishAll]);

  useLayoutEffect(() => {
    const container = rulesListRef.current;
    if (!container || motionMode === 'off') return;
    const items = Array.from(container.children) as HTMLElement[];
    items.forEach((item, idx) => {
      finishAll(item);
      const delay = motionMode === 'full' && idx < 6 ? idx * 20 : motionMode === 'full' ? 100 : 0;
      animate(item, [
        {opacity: 0, transform: 'translate3d(0, 6px, 0)'},
        {opacity: 1, transform: 'translate3d(0, 0, 0)'},
      ], {
        duration: tokens.dFast,
        delay,
        easing: tokens.easeOut,
        fill: 'backwards',
        reducedKeyframes: [{opacity: 0}, {opacity: 1}],
        reducedDuration: tokens.dFast,
      });
    });
  }, [modeId, caps.ruleSelection, motionMode, tokens, animate, finishAll]);
  const effectiveContinents = modeId === 'quartets' ? CONTINENTS.filter((c) => c !== 'Oceania') : selectedContinents;
  const availableRules = useMemo(
    () => RULE_ORDER.filter((id) => !(caps.excludedRules ?? []).includes(id)),
    [caps.excludedRules]
  );
  const candidateRuleId: RuleId =
    caps.fixedRule ??
    (availableRules.includes(ruleId) ? ruleId : (availableRules[0] ?? 'land_border'));
  const effectiveRuleId: RuleId =
    modeId === 'merge' &&
    effectiveContinents.length <= 1 &&
    candidateRuleId === 'continent'
      ? 'land_border'
      : candidateRuleId;
  const showConnections = !isDaily && (modeId === 'chain' || modeId === 'neighbors' ||
    ((modeId === 'merge' || modeId === 'grow') && effectiveRuleId === 'land_border'));
  const effectiveRuleSettings = useMemo<RuleSettings>(() => ({
    ...ruleSettings,
    connectionLevel: showConnections ? connectionLevel : 'land',
  }), [ruleSettings, showConnections, connectionLevel]);

  const todayKey = getUtcDateKey();
  const dailySeed = getUtcDailySeed(modeId);
  const todayDailyResult =
    caps.daily && isDaily ? readDailyResult(modeId, todayKey) : null;

  const matchedSet = useMemo(
    () => (matchedCountryIds ? new Set(matchedCountryIds) : null),
    [matchedCountryIds]
  );

  const countsByContinent = useMemo(() => {
    const counts = Object.fromEntries(
      CONTINENTS.map((continent) => [continent, 0])
    ) as Record<Continent, number>;
    for (const country of COUNTRIES) {
      if (matchedSet && !matchedSet.has(country.id)) continue;
      if (!CONTINENTS.includes(country.cont)) continue;
      counts[country.cont] += 1;
    }
    return counts;
  }, [matchedSet]);

  const basePoolCountries = useMemo(
    () =>
      getPoolCountriesForSelection(
        effectiveContinents,
        matchedCountryIds ?? undefined
      ),
    [effectiveContinents, matchedCountryIds]
  );

  useEffect(() => {
    scheduleCountryFlagPreload(basePoolCountries);
  }, [basePoolCountries]);

  const baseValidation = useMemo(
    () => validateCountryPool(basePoolCountries, effectiveRuleId, effectiveRuleSettings),
    [basePoolCountries, effectiveRuleId, effectiveRuleSettings]
  );

  const connectionEligibleCountries = useMemo(
    () => filterCountriesWithConnections(basePoolCountries, connectionLevel),
    [basePoolCountries, connectionLevel]
  );
  const zeroConnectionIds = useMemo(() => {
    const eligible = new Set(connectionEligibleCountries.map((country) => country.id));
    return basePoolCountries.filter((country) => !eligible.has(country.id)).map((country) => country.id);
  }, [basePoolCountries, connectionEligibleCountries]);
  const zeroConnectionCount = zeroConnectionIds.length;

  const isolatedIds = useMemo(
    () =>
      caps.usesMergeSettings
        ? baseValidation.isolatedCountries.map((c) => c.id)
        : [],
    [caps.usesMergeSettings, baseValidation.isolatedCountries]
  );

  const effectiveExcludedIds = useMemo(() => [...new Set([
    ...(showConnections ? zeroConnectionIds : []),
    ...(removeIsolated ? isolatedIds : []),
  ])], [showConnections, zeroConnectionIds, removeIsolated, isolatedIds]);
  const activePoolCount = Math.max(0, baseValidation.totalCount - effectiveExcludedIds.length);

  const handleModeChange = (nextId: ModeId) => {
    setModeId(nextId);
    onModeChange?.(nextId);
    setRemoveIsolated(false);
    const nextMode = getModeById(nextId);
    if (nextMode) {
      if (!nextMode.capabilities.daily) {
        setIsDaily(false);
      }
      if (
        nextMode.capabilities.ruleSelection === 'single' &&
        nextMode.capabilities.excludedRules?.includes(ruleId)
      ) {
        setRuleId('land_border');
      }
    }
  };

  const toggleContinent = (continent: Continent) => {
    setRemoveIsolated(false);
    setSelectedContinents((prev) =>
      prev.includes(continent)
        ? prev.filter((item) => item !== continent)
        : [...prev, continent]
    );
  };

  const handleRuleChange = (nextRule: RuleId) => {
    if (
      modeId === 'merge' &&
      nextRule === 'continent' &&
      effectiveContinents.length <= 1
    ) {
      return;
    }
    setRuleId(nextRule);
    setRemoveIsolated(false);
  };

  const toggleMultiRule = (targetRule: RuleId) => {
    setRemoveIsolated(false);
    setSelectedRules((prev) =>
      prev.includes(targetRule)
        ? prev.filter((id) => id !== targetRule)
        : [...prev, targetRule]
    );
  };

  const toggleOrganization = (orgId: string) => {
    setRemoveIsolated(false);
    setRuleSettings((prev) => {
      const exists = prev.activeOrganizations.includes(orgId);
      const nextOrgs = exists
        ? prev.activeOrganizations.filter((id) => id !== orgId)
        : [...prev.activeOrganizations, orgId];
      return {...prev, activeOrganizations: nextOrgs};
    });
  };

  const oddOneOutAvailability = useMemo(() => {
    const map = {} as Record<
      RuleId,
      ReturnType<typeof getOddOneOutRuleAvailability>
    >;
    for (const id of RULE_ORDER) {
      map[id] = getOddOneOutRuleAvailability(
        basePoolCountries,
        effectiveContinents,
        id,
        effectiveRuleSettings
      );
    }
    return map;
  }, [basePoolCountries, effectiveContinents, effectiveRuleSettings]);

  const enabledSelectedRules = useMemo(
    () =>
      selectedRules.filter(
        (id) => availableRules.includes(id) && oddOneOutAvailability[id]?.enabled
      ),
    [selectedRules, availableRules, oddOneOutAvailability]
  );

  const cappedGrowGoals = useMemo(
    () => getCappedGrowGoals(baseValidation.largestComponentSize),
    [baseValidation.largestComponentSize]
  );

  const effectiveGrowGoal: GrowGoal = cappedGrowGoals.includes(growGoal)
    ? growGoal
    : (cappedGrowGoals[cappedGrowGoals.length - 1] ?? DEFAULT_GROW_GOAL);

  const poolValidation = useMemo(
    () =>
      validateModePool(modeId, {
        selectedContinents: effectiveContinents,
        ruleId: effectiveRuleId,
        selectedRules:
          modeId === 'odd_one_out' ? enabledSelectedRules : selectedRules,
        ruleSettings: effectiveRuleSettings,
        allowedCountryIds: matchedCountryIds ?? undefined,
        excludedCountryIds: effectiveExcludedIds,
        mistakesAllowed: settings.mistakesAllowed,
        difficulty: settings.difficulty,
        growGoal: effectiveGrowGoal,
      }),
    [
      modeId,
      effectiveContinents,
      effectiveRuleId,
      enabledSelectedRules,
      selectedRules,
      effectiveRuleSettings,
      matchedCountryIds,
      removeIsolated,
      isolatedIds,
      effectiveExcludedIds,
      settings.mistakesAllowed,
      settings.difficulty,
      effectiveGrowGoal,
    ]
  );

  const useDaily = caps.daily && isDaily;
  const pairsFeaturesValid = modeId !== 'pairs' || settings.pairsCardFeatures.length === 2;
  const canStart = useDaily
    ? !atlasLoading && !atlasError && pairsFeaturesValid
    : !atlasLoading && !atlasError && poolValidation.ok && pairsFeaturesValid;

  const dailyCompleted = useDaily && Boolean(todayDailyResult);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canStart || dailyCompleted) return;
    const trimmedSeed = customSeed.trim();
    const seedToUse = useDaily
      ? dailySeed
      : trimmedSeed.length > 0
        ? trimmedSeed
        : undefined;
    setIsPreparingFlags(true);
    try {
      await preloadCountryFlags(
        useDaily ? COUNTRIES : basePoolCountries
      );
    } finally {
      setIsPreparingFlags(false);
    }
    onStart(
      {
        modeId,
        selectedContinents: effectiveContinents,
        ruleId: effectiveRuleId,
        selectedRules:
          modeId === 'odd_one_out' ? enabledSelectedRules : selectedRules,
        ruleSettings: effectiveRuleSettings,
        winGoal,
        undoLimit,
        growGoal: effectiveGrowGoal,
        connectionLevel,
      },
      useDaily ? [] : effectiveExcludedIds,
      seedToUse,
      useDaily
    );
  };

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 pt-6 pb-32 sm:py-8 sm:pb-32"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[1480px]">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark size={38} />
              <h1 className="text-2xl font-semibold tracking-tight"><Wordmark /></h1>
            </div>
            <p className="text-sm mt-1" style={{color: 'var(--text-muted)'}}>
              {modeId === 'quartets' ? activeMode.description : 'Slide and merge countries that share a geographic or cultural link.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <AccountAccess />
            <button
              type="button"
              onClick={onOpenStats}
              aria-label="Open statistics"
              title="Statistics"
              className="min-w-[44px] min-h-[44px] border flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
                color: 'var(--text)',
                outlineColor: 'var(--accent)',
              }}
            >
              <StatsIcon />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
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

        <div className="mb-4 flex justify-end">
          <button type="button" onClick={onQuickStart} disabled={atlasLoading || Boolean(atlasError) || !atlas} className="w-full sm:w-auto min-h-[44px] px-4 border text-xs font-semibold disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', borderRadius: 'var(--radius)', color: 'var(--accent-text)', outlineColor: 'var(--accent)'}}>
            Quick start · Merge defaults
          </button>
        </div>

        {savedGame && (
          <section aria-label="Saved game" className="mb-5 p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--accent)', borderRadius: 'var(--radius)'}}>
            <div className="min-w-0">
              <div className="text-sm font-semibold">Continue your game</div>
              <p className="text-xs mt-1" style={{color: 'var(--text-muted)'}}>
                {savedGame.modeTitle}{savedGame.isDaily ? ' · Daily challenge' : ''} · Score {savedGame.score}
              </p>
            </div>
            <button type="button" onClick={onContinueGame} disabled={atlasLoading || Boolean(atlasError) || !atlas} className="min-h-[44px] px-4 border text-sm font-semibold shrink-0 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', borderRadius: 'var(--radius)', color: 'var(--accent-text)', outlineColor: 'var(--accent)'}}>
              Continue game
            </button>
          </section>
        )}

        <details className="mb-5 p-3.5 border" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}>
          <summary className="min-h-[40px] flex items-center cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2" style={{outlineColor: 'var(--accent)'}}>How to play {activeMode.title}</summary>
          <p className="text-xs leading-relaxed mt-2" style={{color: 'var(--text-muted)'}}>{activeMode.description}</p>
          <ol className="mt-2 ps-5 list-decimal flex flex-col gap-1.5 text-xs leading-relaxed">
            {MODE_TUTORIAL_TIPS[modeId].map((tip) => <li key={tip}>{tip}</li>)}
          </ol>
        </details>

        <form id="borderline-setup-form" onSubmit={handleSubmit} className="setup-layout grid grid-cols-1 gap-6">
          {/* Mode cards */}
          <section aria-labelledby="modes-heading" className="setup-modes">
            <h2 id="modes-heading" className="text-sm font-semibold mb-2.5">
              Game mode
            </h2>
            <div ref={modesGridRef} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MODES.map((mode) => {
                const active = mode.id === modeId;
                return (
                  <div key={mode.id} className="relative">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleModeChange(mode.id)}
                    className="w-full min-h-[96px] sm:min-h-[104px] p-3 border text-center flex flex-col items-center justify-center gap-2 transition-all focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: active
                        ? 'var(--surface-muted)'
                        : 'var(--surface)',
                      borderColor: active ? 'var(--accent)' : 'var(--border)',
                      borderRadius: 'var(--radius)',
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    <span
                      className="w-11 h-11 border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--surface-muted)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        borderRadius: 'var(--radius)',
                        color: active ? 'var(--accent-text)' : 'var(--text)',
                      }}
                    >
                      <ModeGlyph glyph={mode.glyph} className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 flex flex-col items-center">
                      <span className="text-sm font-semibold leading-snug">
                        {mode.title}
                      </span>
                    </span>
                  </button>
                  {active && <span aria-hidden="true" className="absolute left-2 top-2 text-[10px] font-semibold" style={{color: 'var(--accent)'}}>✓ Selected</span>}
                  <InfoButton title={mode.title}
                    className="absolute right-1 top-1"
                    onOpen={(el) => openInfo({kind: 'mode', id: mode.id}, el)}
                  />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Continents */}
          {modeId !== 'quartets' && <section aria-labelledby="continents-heading" className="setup-continents">
            <div className="flex items-baseline justify-between mb-2.5">
              <h2 id="continents-heading" className="text-sm font-semibold">
                Continents
              </h2>
              <span
                className="text-xs tabular-nums"
                style={{color: 'var(--text-muted)'}}
              >
                {activePoolCount} countries selected
              </span>
            </div>

            <details className="setup-continent-details" open={isDesktopLayout}>
              <summary className="min-h-[48px] px-3 py-2 border flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)', outlineColor: 'var(--accent)'}}>
                <span className="min-w-0">
                  <span className="block">Adjust continents</span>
                  <span className="block text-xs font-normal mt-0.5 truncate" style={{color: 'var(--text-muted)'}}>{effectiveContinents.join(' · ') || 'No continents selected'}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums" style={{color: 'var(--text-muted)'}}>{effectiveContinents.length} / {CONTINENTS.length}</span>
              </summary>
              <div className="pt-2"><ContinentMapSelector
              atlas={atlas}
              atlasLoading={atlasLoading}
              atlasError={atlasError}
              onRetryAtlas={onRetryAtlas}
              selectedContinents={effectiveContinents}
              countsByContinent={countsByContinent}
              onToggle={toggleContinent}
              onSelectAll={() => {
                setRemoveIsolated(false);
                setSelectedContinents(CONTINENTS);
              }}
              onClearAll={() => {
                setRemoveIsolated(false);
                setSelectedContinents([]);
              }}
            />
              </div>
            </details>

           </section>}

          {showConnections && (
            <section aria-labelledby="connections-heading" className="setup-connections">
              <div className="flex items-center gap-1.5 mb-2.5">
                <h2 id="connections-heading" className="text-sm font-semibold">Connections</h2>
                <InfoButton title="Connections" onOpen={(el) => openInfo({kind: 'connection', zeroCount: zeroConnectionCount}, el)} />
              </div>
              <div role="radiogroup" aria-labelledby="connections-heading" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CONNECTION_LEVEL_OPTIONS.map((option) => {
                  const active = connectionLevel === option.value;
                  return (
                    <button key={option.value} type="button" role="radio" aria-checked={active}
                      onClick={() => { setConnectionLevel(option.value); setRemoveIsolated(false); }}
                      className="min-h-[64px] px-3 py-2.5 border text-left text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{backgroundColor: active ? 'var(--surface-muted)' : 'var(--surface)', borderColor: active ? 'var(--accent)' : 'var(--border)', borderRadius: 'var(--radius)', outlineColor: 'var(--accent)'}}>
                      <span className="flex items-start gap-2">
                        <span aria-hidden="true" className="mt-0.5 w-3.5 h-3.5 rounded-full border shrink-0 flex items-center justify-center" style={{borderColor: active ? 'var(--accent)' : 'var(--border)'}}>
                          {active && <span className="w-1.5 h-1.5 rounded-full" style={{backgroundColor: 'var(--accent)'}} />}
                        </span>
                        {option.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Rules (single or multi-select when declared by mode capabilities) */}
          {caps.ruleSelection !== 'none' && (
            <section aria-labelledby="rule-heading" className="setup-rules">
              <div className="flex items-baseline justify-between mb-2.5">
                <h2 id="rule-heading" className="text-sm font-semibold">
                  {caps.usesMergeSettings
                    ? 'Merge rule'
                    : caps.ruleSelection === 'multi'
                      ? 'Rules'
                      : 'Rule'}
                </h2>
                {caps.ruleSelection === 'multi' && (
                  <div className="flex items-center gap-3 text-xs">
                    <span
                      className="tabular-nums"
                      style={{color: 'var(--text-muted)'}}
                    >
                      {enabledSelectedRules.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveIsolated(false);
                        setSelectedRules(
                          availableRules.filter(
                            (id) => oddOneOutAvailability[id]?.enabled
                          )
                        );
                      }}
                      className="font-semibold underline-offset-2 hover:underline"
                      style={{color: 'var(--accent)'}}
                    >
                      All
                    </button>
                  </div>
                )}
              </div>

              {caps.ruleSelection === 'single' ? (
                <div
                  ref={rulesListRef}
                  role="radiogroup"
                  aria-labelledby="rule-heading"
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                >
                  {availableRules.map((id) => {
                    const def = RULES[id];
                    const ruleDisabled =
                      modeId === 'merge' &&
                      id === 'continent' &&
                      effectiveContinents.length <= 1;
                    const active = !ruleDisabled && effectiveRuleId === id;
                    return (
                      <div
                        key={id}
                        className="relative min-w-0 overflow-hidden rounded-xl border transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--surface-muted)' : 'var(--surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                          opacity: ruleDisabled ? 0.55 : 1,
                        }}
                      >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={ruleDisabled}
                        onClick={() => handleRuleChange(id)}
                        className="w-full min-h-[76px] px-3 py-3 pe-9 flex items-center gap-2 text-start transition-colors focus-visible:outline-2 focus-visible:outline-inset disabled:cursor-not-allowed"
                        style={{outlineColor: 'var(--accent)'}}
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1 w-4 h-4 rounded-full border shrink-0 flex items-center justify-center"
                          style={{
                            borderColor: active
                              ? 'var(--accent)'
                              : 'var(--border)',
                          }}
                        >
                          {active && (
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{backgroundColor: 'var(--accent)'}}
                            />
                          )}
                        </span>
                        <span className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold leading-snug">
                            {def.label}
                          </span>
                        </span>
                      </button>
                      <InfoButton
                        title={def.label}
                        className="absolute right-1 top-1"
                        onOpen={(el) => openInfo({kind: 'rule', id, unavailableReason: ruleDisabled ? 'Select at least 2 continents.' : undefined}, el)}
                      />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  ref={rulesListRef}
                  role="group"
                  aria-labelledby="rule-heading"
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                >
                  {availableRules.map((id) => {
                    const def = RULES[id];
                    const avail = oddOneOutAvailability[id];
                    const isDisabled = !avail.enabled;
                    const checked = !isDisabled && selectedRules.includes(id);
                    return (
                      <div
                        key={id}
                        className="relative min-w-0 overflow-hidden rounded-xl border transition-colors"
                        style={{
                          backgroundColor: checked ? 'var(--surface-muted)' : 'var(--surface)',
                          borderColor: checked ? 'var(--accent)' : 'var(--border)',
                          opacity: isDisabled ? 0.55 : 1,
                        }}
                      >
                      <label
                        className="w-full min-h-[76px] pe-9 px-3 py-3 flex items-center gap-2 text-start transition-colors"
                        style={{cursor: isDisabled ? 'not-allowed' : 'pointer'}}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isDisabled}
                          onChange={() => {
                            if (!isDisabled) toggleMultiRule(id);
                          }}
                          className="mt-1 w-4 h-4 shrink-0"
                          style={{accentColor: 'var(--accent)'}}
                        />
                        <span className="flex flex-col min-w-0 flex-1">
                          <span className="text-sm font-semibold leading-snug">
                            {def.label}
                          </span>
                        </span>
                      </label>
                      <InfoButton
                        title={def.label}
                        className="absolute right-1 top-1"
                        onOpen={(el) => openInfo({kind: 'rule', id, unavailableReason: isDisabled ? avail.reason : undefined}, el)}
                      />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Per-rule options */}
              {caps.ruleSelection === 'single' &&
                effectiveRuleId === 'flag_colors' && (
                  <div
                    className="mt-3 p-3.5 border flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius)',
                    }}
                  >
                    <span className="text-sm font-semibold">
                      Min shared colors
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3].map((val) => {
                        const active = ruleSettings.minSharedColors === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setRemoveIsolated(false);
                              setRuleSettings((prev) => ({
                                ...prev,
                                minSharedColors: val,
                              }));
                            }}
                            className="min-w-[44px] min-h-[44px] px-3 border text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2"
                            style={{
                              backgroundColor: active
                                ? 'var(--accent)'
                                : 'var(--surface-muted)',
                              borderColor: active
                                ? 'var(--accent)'
                                : 'var(--border)',
                              borderRadius: 'var(--radius)',
                              color: active
                                ? 'var(--accent-text)'
                                : 'var(--text)',
                              outlineColor: 'var(--accent)',
                            }}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {(caps.ruleSelection === 'single'
                ? effectiveRuleId === 'currency'
                : selectedRules.includes('currency')) && (
                <div
                  className="mt-3 p-3.5 border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <div className="text-sm font-semibold">Use currency families</div>
                      <InfoButton title="Currency families" onOpen={(el) => openInfo({kind: 'setting', id: 'currency_families'}, el)} />
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ruleSettings.useCurrencyFamilies}
                    aria-label="Use currency families"
                    onClick={() => {
                      setRemoveIsolated(false);
                      setRuleSettings((prev) => ({
                        ...prev,
                        useCurrencyFamilies: !prev.useCurrencyFamilies,
                      }));
                    }}
                    className="min-w-[48px] min-h-[44px] flex items-center justify-end shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{outlineColor: 'var(--accent)'}}
                  >
                    <span
                      className="w-11 h-6 rounded-full border p-0.5 flex items-center transition-colors"
                      style={{
                        backgroundColor: ruleSettings.useCurrencyFamilies
                          ? 'var(--accent)'
                          : 'var(--surface-muted)',
                        borderColor: ruleSettings.useCurrencyFamilies
                          ? 'var(--accent)'
                          : 'var(--border)',
                        justifyContent: ruleSettings.useCurrencyFamilies
                          ? 'flex-end'
                          : 'flex-start',
                      }}
                    >
                      <span
                        className="w-4 h-4 rounded-full"
                        style={{
                          backgroundColor: ruleSettings.useCurrencyFamilies
                            ? 'var(--accent-text)'
                            : 'var(--text-muted)',
                        }}
                      />
                    </span>
                  </button>
                </div>
              )}

              {(caps.ruleSelection === 'single'
                ? effectiveRuleId === 'organization'
                : selectedRules.includes('organization')) && (
              <div
                className="mt-3 p-3.5 border flex flex-col gap-2.5"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    Active organizations
                  </span>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveIsolated(false);
                        setRuleSettings((prev) => ({
                          ...prev,
                          activeOrganizations: Object.keys(GROUPS.organization),
                        }));
                      }}
                      className="min-h-[36px] px-2 font-semibold underline-offset-2 hover:underline"
                      style={{color: 'var(--accent)'}}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveIsolated(false);
                        setRuleSettings((prev) => ({
                          ...prev,
                          activeOrganizations: [],
                        }));
                      }}
                      className="min-h-[36px] px-2 font-semibold underline-offset-2 hover:underline"
                      style={{color: 'var(--text-muted)'}}
                    >
                      None
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {Object.entries(GROUPS.organization).map(([orgId, org]) => {
                    const checked =
                      ruleSettings.activeOrganizations.includes(orgId);
                    return (
                      <label
                        key={orgId}
                        className="min-h-[44px] px-2.5 py-1.5 border flex items-center gap-2.5 cursor-pointer text-sm"
                        style={{
                          backgroundColor: checked
                            ? 'var(--surface-muted)'
                            : 'transparent',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOrganization(orgId)}
                          className="w-4 h-4 shrink-0"
                          style={{accentColor: 'var(--accent)'}}
                        />
                        <span className="truncate text-xs font-semibold">
                          {org.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
          )}

          {/* Mode-specific options driven by capabilities */}
          <section className="setup-options grid grid-cols-1 sm:grid-cols-2 gap-4">
            {caps.usesMergeSettings && (
              <div>
                <h2 className="text-sm font-semibold mb-2">
                  Win goal (countries)
                </h2>
                <div className="grid grid-cols-4 gap-1.5">
                  {GOAL_OPTIONS.map((opt) => {
                    const active = winGoal === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setWinGoal(opt.value)}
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

            {caps.undo === 'limited' && (
              <div>
                <h2 className="text-sm font-semibold mb-2">Undos per game</h2>
                <div className="grid grid-cols-3 gap-1.5">
                  {UNDO_OPTIONS.map((opt) => {
                    const active = undoLimit === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setUndoLimit(opt.value)}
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

            {caps.lives && (
              <>
                {modeId !== 'quartets' && <div>
                  <h2 className="text-sm font-semibold mb-2">Difficulty</h2>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DIFFICULTY_OPTIONS.map((opt) => {
                      const active = settings.difficulty === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onChangeSettings({...settings, difficulty: opt.value})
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
                </div>}

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2 className="text-sm font-semibold">Mistakes allowed</h2>
                    <InfoButton
                      title="Mistakes allowed"
                      onOpen={(el) => openInfo({kind: 'setting', id: 'mistakes_allowed'}, el)}
                      className="-me-2"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MISTAKES_OPTIONS.map((opt) => {
                      const active = settings.mistakesAllowed === opt.value;
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onChangeSettings({
                              ...settings,
                              mistakesAllowed: opt.value,
                            })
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
              </>
            )}

            {caps.undo === 'free' && (
              <div
                className="sm:col-span-2 p-3.5 border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Free undo</div>
                  <div
                    className="text-xs mt-0.5"
                    style={{color: 'var(--text-muted)'}}
                  >
                    Allow stepping back in the chain without losing a life
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.chainFreeUndo}
                  aria-label="Free undo"
                  onClick={() =>
                    onChangeSettings({
                      ...settings,
                      chainFreeUndo: !settings.chainFreeUndo,
                    })
                  }
                  className="min-w-[48px] min-h-[44px] flex items-center justify-end shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{outlineColor: 'var(--accent)'}}
                >
                  <span
                    className="w-11 h-6 rounded-full border p-0.5 flex items-center transition-colors"
                    style={{
                      backgroundColor: settings.chainFreeUndo
                        ? 'var(--accent)'
                        : 'var(--surface-muted)',
                      borderColor: settings.chainFreeUndo
                        ? 'var(--accent)'
                        : 'var(--border)',
                      justifyContent: settings.chainFreeUndo
                        ? 'flex-end'
                        : 'flex-start',
                    }}
                  >
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{
                        backgroundColor: settings.chainFreeUndo
                          ? 'var(--accent-text)'
                          : 'var(--text-muted)',
                      }}
                    />
                  </span>
                </button>
              </div>
            )}

            {modeId === 'grow' && cappedGrowGoals.length > 0 && (
              <div className="sm:col-span-2">
                <h2 className="text-sm font-semibold mb-2">
                  Group goal size (countries)
                </h2>
                <div className="grid grid-cols-3 gap-1.5">
                  {cappedGrowGoals.map((goal) => {
                    const active = effectiveGrowGoal === goal;
                    return (
                      <button
                        key={goal}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setGrowGoal(goal)}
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
                        {goal} countries
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {modeId === 'pairs' && (
              <div className="sm:col-span-2">
                <h2 className="text-sm font-semibold mb-1">Choose two card features</h2>
                <p className="text-xs mb-2" style={{color: 'var(--text-muted)'}}>Match any two different features. Select exactly two.</p>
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
                          onChangeSettings({...settings, pairsCardFeatures: next});
                        }}
                        className="min-h-[56px] px-2 py-2 border text-xs font-semibold flex flex-col items-center justify-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40"
                        style={{backgroundColor: selected ? 'var(--accent)' : 'var(--surface)', borderColor: selected ? 'var(--accent)' : 'var(--border)', borderRadius: 'var(--radius)', color: selected ? 'var(--accent-text)' : 'var(--text)', outlineColor: 'var(--accent)'}}
                      >
                        <span>{opt.label}</span><span className="text-[10px] font-normal opacity-80">{opt.description}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {modeId === 'pairs' && !pairsFeaturesValid && (
            <p className="text-xs" role="status" style={{color: 'var(--state-wrong)'}}>Choose exactly two card features to start Pairs.</p>
          )}

          {/* Pool validation warning / status */}
          {!useDaily &&
            (!poolValidation.ok ||
              Boolean(poolValidation.reason) ||
              (caps.usesMergeSettings &&
                (baseValidation.isolatedCountries.length > 0 ||
                  removeIsolated))) && (
              <div
                role="status"
                className="p-3.5 border flex flex-col gap-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                {poolValidation.reason && (
                  <p>
                    {poolValidation.reason}
                    {poolValidation.suggestion
                      ? ` ${poolValidation.suggestion}`
                      : ''}
                  </p>
                )}

                {caps.usesMergeSettings &&
                  baseValidation.isolatedCountries.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span style={{color: 'var(--text-muted)'}}>
                        {removeIsolated
                          ? `Excluded ${isolatedIds.length} isolated ${isolatedIds.length === 1 ? 'country' : 'countries'}.`
                          : `${isolatedIds.length} ${isolatedIds.length === 1 ? 'country has' : 'countries have'} no compatible partner in this pool.`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRemoveIsolated((prev) => !prev)}
                        className="min-h-[40px] px-3 border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--radius)',
                          color: 'var(--text)',
                          outlineColor: 'var(--accent)',
                        }}
                      >
                        {removeIsolated
                          ? 'Restore isolated'
                          : `Auto-remove (${isolatedIds.length})`}
                      </button>
                    </div>
                  )}
              </div>
            )}

          {atlasError && (
            <div
              className="p-3.5 border flex items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <span>Could not load world map data.</span>
              <button
                type="button"
                onClick={onRetryAtlas}
                className="min-h-[40px] px-3 font-semibold border"
                style={{
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                }}
              >
                Retry
              </button>
            </div>
          )}

          {/* Daily challenge toggle */}
          {caps.daily && (
            <section
              aria-labelledby="daily-heading"
              className="setup-daily p-3.5 border flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: isDaily ? 'var(--accent)' : 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 border flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: isDaily
                        ? 'var(--accent)'
                        : 'var(--surface-muted)',
                      borderColor: isDaily ? 'var(--accent)' : 'var(--border)',
                      borderRadius: 'var(--radius)',
                      color: isDaily ? 'var(--accent-text)' : 'var(--text)',
                    }}
                  >
                    <CalendarIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="daily-heading" className="text-sm font-semibold">
                      Daily challenge
                    </h2>
                    <p
                      className="text-xs mt-0.5"
                      style={{color: 'var(--text-muted)'}}
                    >
                      {todayKey} UTC · One attempt per mode each day
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isDaily}
                  aria-label="Daily challenge"
                  onClick={() => setIsDaily((prev) => !prev)}
                  className="min-w-[48px] min-h-[44px] flex items-center justify-end shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{outlineColor: 'var(--accent)'}}
                >
                  <span
                    className="w-11 h-6 rounded-full border p-0.5 flex items-center transition-colors"
                    style={{
                      backgroundColor: isDaily
                        ? 'var(--accent)'
                        : 'var(--surface-muted)',
                      borderColor: isDaily ? 'var(--accent)' : 'var(--border)',
                      justifyContent: isDaily ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{
                        backgroundColor: isDaily
                          ? 'var(--accent-text)'
                          : 'var(--text-muted)',
                      }}
                    />
                  </span>
                </button>
              </div>

              {isDaily && !todayDailyResult && (
                <p
                  className="text-xs px-3 py-2 border"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {modeId === 'pairs'
                    ? 'Daily uses a fixed feature pair and all eligible countries. There is no mistake limit.'
                    : <>Daily uses fixed settings: all available continents, 3 lives, medium difficulty{modeId === 'odd_one_out'
                    ? ', and 6 rules (excluding Continent & Population).'
                    : modeId === 'grow'
                      ? ', and Land border (goal 6).'
                      : '.'}</>}
                </p>
              )}

              {isDaily && todayDailyResult && (
                <div
                  className="p-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--surface-muted)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold">
                      Today&apos;s {activeMode.title} Daily:{' '}
                      {todayDailyResult.result === 'won'
                        ? 'Solved'
                        : 'Out of lives'}
                    </div>
                    <div
                      className="mt-0.5 tabular-nums"
                      style={{color: 'var(--text-muted)'}}
                    >
                      Score {todayDailyResult.score} · Mistakes{' '}
                      {todayDailyResult.mistakesAllowed === 'unlimited'
                        ? todayDailyResult.mistakesUsed
                        : `${todayDailyResult.mistakesUsed}/${todayDailyResult.mistakesAllowed}`}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewDailyResult(todayDailyResult)}
                    className="min-h-[44px] px-3 border text-xs font-semibold shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--radius)',
                      color: 'var(--text)',
                      outlineColor: 'var(--accent)',
                    }}
                  >
                    View daily summary
                  </button>
                </div>
              )}
            </section>
          )}

          {!(caps.daily && isDaily) && (
            <details className="setup-advanced border p-3.5" style={{backgroundColor: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 'var(--radius)'}}><summary className="min-h-[40px] flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2" style={{outlineColor: 'var(--accent)'}}><span>Advanced settings</span><span className="text-xs font-normal" style={{color: 'var(--text-muted)'}}>Seed (optional)</span></summary><div className="pt-3">
              <label
                htmlFor="seed-input"
                className="block text-xs font-semibold mb-1.5"
                style={{color: 'var(--text-muted)'}}
              >
                Seed (optional)
              </label>
              <input
                id="seed-input"
                type="text"
                value={customSeed}
                onChange={(e) => setCustomSeed(e.target.value)}
                placeholder="Leave blank for random seed"
                className="w-full min-h-[44px] px-3 py-2 border text-base sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius)',
                  color: 'var(--text)',
                  outlineColor: 'var(--accent)',
                }}
              />
            </div></details>
          )}

                  </form>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t px-4 pt-3 backdrop-blur-xl" style={{backgroundColor: 'color-mix(in srgb, var(--bg) 92%, transparent)', borderColor: 'var(--border)', paddingBottom: 'max(12px, env(safe-area-inset-bottom))'}}>
        <div className="mx-auto w-full max-w-[1120px] flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">{activePoolCount} countries · {activeMode.title}</div>
            <div className="text-[11px] mt-0.5 truncate" style={{color: 'var(--text-muted)'}}>
              {dailyCompleted ? 'Daily challenge already completed' : atlasError ? 'Map data unavailable' : !poolValidation.ok && !(caps.daily && isDaily) ? 'Review setup to continue' : 'Ready when you are'}
            </div>
          </div>
          <button type="submit" form="borderline-setup-form" disabled={!canStart || dailyCompleted || isPreparingFlags} className="min-h-[50px] min-w-[148px] px-5 py-3 text-sm font-semibold disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2" style={{backgroundColor: 'var(--accent)', borderRadius: 'var(--radius)', color: 'var(--accent-text)', outlineColor: 'var(--accent)'}}>
            {isPreparingFlags ? 'Preparing...' : atlasLoading ? 'Loading map...' : dailyCompleted ? 'Completed' : caps.daily && isDaily ? 'Start Daily' : `Start ${activeMode.title}`}
          </button>
        </div>
      </div>
      <InfoPopup
        request={infoRequest}
        returnFocusRef={infoReturnFocusRef}
        onClose={() => setInfoRequest(null)}
      />
    </div>
  );
};
