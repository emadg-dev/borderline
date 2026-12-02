import React, {useMemo, useState} from 'react';
import {CONTINENTS, COUNTRIES, GROUPS, RULES} from '../data';
import {
  getPoolCountriesForSelection,
  validateCountryPool,
} from '../game/poolValidation';
import type {AtlasData} from '../maps/atlas';
import {MODES, getModeById} from '../modes';
import {canCreateChainPuzzle} from '../modes/chain';
import {
  DEFAULT_GROW_GOAL,
  type GrowGoal,
  canCreateGrowPuzzle,
  getCappedGrowGoals,
} from '../modes/grow';
import {canCreateLocatePuzzle} from '../modes/locate';
import {canCreateNeighborsPuzzle} from '../modes/neighbors';
import {
  canCreateOddOneOutPuzzle,
  getOddOneOutRuleAvailability,
} from '../modes/odd_one_out';
import {canCreatePairsPuzzle} from '../modes/pairs';
import type {
  Continent,
  Difficulty,
  MistakesLimit,
  ModeId,
  PairsCardFace,
  RuleId,
  RuleSettings,
  UndoLimit,
  UserSettings,
  WinGoal,
} from '../types/game';
import {getUtcDateKey, getUtcDailySeed} from '../modes';
import {type DailyResult, readDailyResult} from '../modes/storage';
import {ModeGlyph} from '../ui/shared/ModeGlyph';
import {ContinentMapSelector} from './ContinentMapSelector';
import {CalendarIcon, SettingsIcon, StatsIcon} from './Icons';

export interface GameSetupConfig {
  modeId: ModeId;
  selectedContinents: Continent[];
  ruleId: RuleId;
  selectedRules?: RuleId[];
  ruleSettings: RuleSettings;
  winGoal: WinGoal;
  undoLimit: UndoLimit;
  growGoal?: GrowGoal;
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

const PAIRS_FACE_OPTIONS: Array<{value: PairsCardFace; label: string}> = [
  {value: 'flag', label: 'Flag'},
  {value: 'name', label: 'Name'},
  {value: 'capital', label: 'Capital'},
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
  onViewDailyResult,
  onChangeSettings,
  onModeChange,
  onStart,
}) => {
  const [modeId, setModeId] = useState<ModeId>(initialConfig.modeId);
  const [selectedContinents, setSelectedContinents] = useState<Continent[]>(
    initialConfig.selectedContinents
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
  const [removeIsolated, setRemoveIsolated] = useState(false);
  const [customSeed, setCustomSeed] = useState('');
  const [isDaily, setIsDaily] = useState(false);

  const activeMode = getModeById(modeId) ?? MODES[0];
  const caps = activeMode.capabilities;
  const availableRules = useMemo(
    () => RULE_ORDER.filter((id) => !(caps.excludedRules ?? []).includes(id)),
    [caps.excludedRules]
  );
  const effectiveRuleId: RuleId =
    caps.fixedRule ??
    (availableRules.includes(ruleId) ? ruleId : (availableRules[0] ?? 'land_border'));
  const isLandBorderConstrained =
    caps.fixedRule === 'land_border' ||
    (caps.ruleSelection === 'single' && effectiveRuleId === 'land_border');

  const todayKey = getUtcDateKey();
  const dailySeed = getUtcDailySeed(modeId);
  const todayDailyResult =
    caps.daily && isDaily ? readDailyResult(modeId, todayKey) : null;

  const matchedSet = useMemo(
    () => (matchedCountryIds ? new Set(matchedCountryIds) : null),
    [matchedCountryIds]
  );

  const countsByContinent = useMemo(() => {
    const counts: Record<Continent, number> = {
      Africa: 0,
      Asia: 0,
      Europe: 0,
      'North America': 0,
      'South America': 0,
      Oceania: 0,
    };
    for (const country of COUNTRIES) {
      if (matchedSet && !matchedSet.has(country.id)) continue;
      counts[country.cont] += 1;
    }
    return counts;
  }, [matchedSet]);

  const effectiveContinents = useMemo(
    () =>
      isLandBorderConstrained
        ? selectedContinents.filter((c) => c !== 'Oceania')
        : selectedContinents,
    [isLandBorderConstrained, selectedContinents]
  );

  const basePoolCountries = useMemo(
    () =>
      getPoolCountriesForSelection(
        effectiveContinents,
        matchedCountryIds ?? undefined
      ),
    [effectiveContinents, matchedCountryIds]
  );

  const baseValidation = useMemo(
    () => validateCountryPool(basePoolCountries, effectiveRuleId, ruleSettings),
    [basePoolCountries, effectiveRuleId, ruleSettings]
  );

  const isolatedIds = useMemo(
    () =>
      caps.usesMergeSettings
        ? baseValidation.isolatedCountries.map((c) => c.id)
        : [],
    [caps.usesMergeSettings, baseValidation.isolatedCountries]
  );

  const activePoolCount = removeIsolated
    ? baseValidation.totalCount - isolatedIds.length
    : baseValidation.totalCount;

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
    if (isLandBorderConstrained && continent === 'Oceania') {
      return;
    }
    setRemoveIsolated(false);
    setSelectedContinents((prev) =>
      prev.includes(continent)
        ? prev.filter((item) => item !== continent)
        : [...prev, continent]
    );
  };

  const handleRuleChange = (nextRule: RuleId) => {
    setRuleId(nextRule);
    setRemoveIsolated(false);
    if (nextRule === 'land_border') {
      setSelectedContinents((prev) => prev.filter((c) => c !== 'Oceania'));
    }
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
        ruleSettings
      );
    }
    return map;
  }, [basePoolCountries, effectiveContinents, ruleSettings]);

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

  const oddOneOutUnavailable =
    modeId === 'odd_one_out' &&
    (enabledSelectedRules.length === 0 ||
      !canCreateOddOneOutPuzzle(
        basePoolCountries,
        enabledSelectedRules,
        ruleSettings,
        effectiveContinents
      ));
  const neighborsUnavailable =
    modeId === 'neighbors' &&
    !canCreateNeighborsPuzzle(
      basePoolCountries,
      settings.difficulty,
      ruleSettings
    );
  const growUnavailable =
    modeId === 'grow' &&
    (cappedGrowGoals.length === 0 ||
      !canCreateGrowPuzzle(
        basePoolCountries,
        effectiveRuleId,
        ruleSettings,
        effectiveGrowGoal
      ));
  const locateUnavailable =
    modeId === 'locate' &&
    !canCreateLocatePuzzle(basePoolCountries, settings.difficulty);
  const pairsUnavailable =
    modeId === 'pairs' && !canCreatePairsPuzzle(basePoolCountries);
  const noConnectedPair =
    modeId === 'chain' &&
    !canCreateChainPuzzle(basePoolCountries, settings.difficulty);
  const useDaily = caps.daily && isDaily;
  const canStart = useDaily
    ? !atlasLoading && !atlasError
    : !atlasLoading &&
      !atlasError &&
      activePoolCount >= 2 &&
      !noConnectedPair &&
      !oddOneOutUnavailable &&
      !neighborsUnavailable &&
      !growUnavailable &&
      !locateUnavailable &&
      !pairsUnavailable;

  const dailyCompleted = useDaily && Boolean(todayDailyResult);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canStart || dailyCompleted) return;
    const trimmedSeed = customSeed.trim();
    const seedToUse = useDaily
      ? dailySeed
      : trimmedSeed.length > 0
        ? trimmedSeed
        : undefined;
    onStart(
      {
        modeId,
        selectedContinents: effectiveContinents,
        ruleId: effectiveRuleId,
        selectedRules:
          modeId === 'odd_one_out' ? enabledSelectedRules : selectedRules,
        ruleSettings,
        winGoal,
        undoLimit,
        growGoal: effectiveGrowGoal,
      },
      useDaily ? [] : removeIsolated ? isolatedIds : [],
      seedToUse,
      useDaily
    );
  };

  return (
    <div
      className="min-h-dvh flex flex-col items-center px-4 py-6 sm:py-8"
      style={{backgroundColor: 'var(--bg)', color: 'var(--text)'}}
    >
      <main className="w-full max-w-[520px]">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Borderline</h1>
            <p className="text-sm mt-1" style={{color: 'var(--text-muted)'}}>
              Slide and merge countries that share a geographic or cultural link.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Mode cards */}
          <section aria-labelledby="modes-heading">
            <h2 id="modes-heading" className="text-sm font-semibold mb-2.5">
              Game mode
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MODES.map((mode) => {
                const active = mode.id === modeId;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleModeChange(mode.id)}
                    className="min-h-[68px] p-3 border text-start flex items-start gap-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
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
                      className="w-9 h-9 border flex items-center justify-center shrink-0"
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
                    <span className="min-w-0 flex flex-col">
                      <span className="text-sm font-semibold leading-snug">
                        {mode.title}
                      </span>
                      <span
                        className="text-xs leading-snug mt-0.5"
                        style={{color: 'var(--text-muted)'}}
                      >
                        {mode.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Continents */}
          <section aria-labelledby="continents-heading">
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

            <ContinentMapSelector
              atlas={atlas}
              atlasLoading={atlasLoading}
              atlasError={atlasError}
              onRetryAtlas={onRetryAtlas}
              selectedContinents={effectiveContinents}
              countsByContinent={countsByContinent}
              ruleId={isLandBorderConstrained ? 'land_border' : 'continent'}
              onToggle={toggleContinent}
              onSelectAll={() => {
                setRemoveIsolated(false);
                setSelectedContinents(
                  isLandBorderConstrained
                    ? CONTINENTS.filter((c) => c !== 'Oceania')
                    : [...CONTINENTS]
                );
              }}
              onClearAll={() => {
                setRemoveIsolated(false);
                setSelectedContinents([]);
              }}
            />

            {isLandBorderConstrained && (
              <p
                className="text-xs mt-2"
                style={{color: 'var(--text-muted)'}}
              >
                Oceania is disabled in Land border mode (only Papua New Guinea
                has a land border, to Asia).
              </p>
            )}
          </section>

          {/* Rules (single or multi-select when declared by mode capabilities) */}
          {caps.ruleSelection !== 'none' && (
            <section aria-labelledby="rule-heading">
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
                  role="radiogroup"
                  aria-labelledby="rule-heading"
                  className="border divide-y overflow-hidden"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  {availableRules.map((id) => {
                    const def = RULES[id];
                    const active = effectiveRuleId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleRuleChange(id)}
                        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-start gap-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-inset"
                        style={{
                          backgroundColor: active
                            ? 'var(--surface-muted)'
                            : 'transparent',
                          borderColor: 'var(--border)',
                          outlineColor: 'var(--accent)',
                        }}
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
                          <span
                            className="text-xs leading-snug mt-0.5"
                            style={{color: 'var(--text-muted)'}}
                          >
                            {def.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  role="group"
                  aria-labelledby="rule-heading"
                  className="border divide-y overflow-hidden"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--radius)',
                  }}
                >
                  {availableRules.map((id) => {
                    const def = RULES[id];
                    const avail = oddOneOutAvailability[id];
                    const isDisabled = !avail.enabled;
                    const checked = !isDisabled && selectedRules.includes(id);
                    return (
                      <label
                        key={id}
                        className="w-full min-h-[48px] px-3.5 py-2.5 flex items-start gap-3 text-start transition-colors"
                        style={{
                          backgroundColor: checked
                            ? 'var(--surface-muted)'
                            : 'transparent',
                          borderColor: 'var(--border)',
                          opacity: isDisabled ? 0.55 : 1,
                          cursor: isDisabled ? 'not-allowed' : 'pointer',
                        }}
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
                          <span
                            className="text-xs leading-snug mt-0.5"
                            style={{color: 'var(--text-muted)'}}
                          >
                            {isDisabled && avail.reason
                              ? avail.reason
                              : def.description}
                          </span>
                        </span>
                      </label>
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
                    <div className="text-sm font-semibold">
                      Use currency families
                    </div>
                    <div
                      className="text-xs mt-0.5"
                      style={{color: 'var(--text-muted)'}}
                    >
                      Also match shared names like franc, dinar, peso, dollar,
                      rupee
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
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                <div>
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
                </div>

                <div>
                  <h2 className="text-sm font-semibold mb-2">Mistakes allowed</h2>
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
                <h2 className="text-sm font-semibold mb-2">Pairs card face</h2>
                <div className="grid grid-cols-3 gap-1.5">
                  {PAIRS_FACE_OPTIONS.map((opt) => {
                    const active = settings.pairsCardFace === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onChangeSettings({
                            ...settings,
                            pairsCardFace: opt.value,
                          })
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
          </section>

          {/* Pool validation warning / status */}
          {((caps.usesMergeSettings &&
            (baseValidation.hasWarning || removeIsolated)) ||
            ((modeId === 'chain' || modeId === 'grow') &&
              baseValidation.hasWarning) ||
            oddOneOutUnavailable ||
            neighborsUnavailable ||
            growUnavailable ||
            locateUnavailable ||
            pairsUnavailable) && (
            <div
              role="status"
              className="p-3.5 border flex flex-col gap-2.5 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--surface-muted)',
                borderColor: 'var(--border)',
                borderRadius: 'var(--radius)',
              }}
            >
              {pairsUnavailable && (
                <p>
                  Select at least 6 non-microstate countries in your chosen
                  continents to play Pairs.
                </p>
              )}

              {locateUnavailable && (
                <p>
                  Select at least 2 countries in your chosen continents to play
                  Locate.
                </p>
              )}

              {growUnavailable && (
                <p>
                  No connected group of at least 2 countries exists under{' '}
                  <span className="font-semibold">
                    {RULES[effectiveRuleId].label}
                  </span>
                  . Add another continent or change the rule.
                </p>
              )}

              {neighborsUnavailable && (
                <p>
                  No eligible country with land borders exists for{' '}
                  <span className="font-semibold">{settings.difficulty}</span>{' '}
                  difficulty in this selection. Try another difficulty or add
                  another continent.
                </p>
              )}

              {oddOneOutUnavailable && (
                <p>
                  {enabledSelectedRules.length === 0
                    ? 'Select at least one available rule to play Odd One Out.'
                    : 'Not enough countries form a unique group of 3 with an odd decoy for the selected rules. Add another continent or rule.'}
                </p>
              )}

              {noConnectedPair && (
                <p>
                  No valid land-border pair exists for{' '}
                  <span className="font-semibold">{settings.difficulty}</span>{' '}
                  difficulty in these continents. Try another difficulty or add
                  another continent.
                </p>
              )}

              {caps.usesMergeSettings && baseValidation.tooSmall && (
                <p>
                  Pool is small: only{' '}
                  <span className="font-semibold tabular-nums">
                    {activePoolCount}
                  </span>{' '}
                  countries selected (10 or more recommended).
                </p>
              )}

              {caps.usesMergeSettings &&
                !baseValidation.tooSmall &&
                baseValidation.tooFragmented && (
                  <p>
                    Pool is fragmented: largest connected group has{' '}
                    <span className="font-semibold tabular-nums">
                      {baseValidation.largestComponentSize}
                    </span>{' '}
                    countries (10 or more recommended).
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
              className="p-3.5 border flex flex-col gap-3"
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
                  Daily uses fixed settings: all non-Oceania continents, 3
                  lives, medium difficulty
                  {modeId === 'odd_one_out'
                    ? ', and 6 rules (excluding Continent & Population).'
                    : modeId === 'grow'
                      ? ', and Land border (goal 6).'
                      : '.'}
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
            <div>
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
            </div>
          )}

          <button
            type="submit"
            disabled={!canStart || dailyCompleted}
            className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: 'var(--accent)',
              borderRadius: 'var(--radius)',
              color: 'var(--accent-text)',
              outlineColor: 'var(--accent)',
            }}
          >
            {atlasLoading
              ? 'Loading world map...'
              : dailyCompleted
                ? 'Daily completed today'
                : caps.daily && isDaily
                  ? `Start Daily ${activeMode.title}`
                  : `Start ${activeMode.title}`}
          </button>
        </form>
      </main>
    </div>
  );
};
