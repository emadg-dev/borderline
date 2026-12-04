import {
  COUNTRIES_BY_ID,
  MODE_HINTS,
  RULES,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {filterCountriesWithConnections} from '../../data/connections';
import {compatible} from '../../rules';
import type {Country, Difficulty, ModeHintLimit} from '../../types/game';
import {buildCountryBordersFact, buildCountryFact} from '../facts';
import {getCompatibilityGraph, getNeighbors} from '../graph';
import {recordMistake} from '../lives';
import {createSeededRng, type SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export const GROW_GOAL_OPTIONS: readonly number[] = MODE_HINTS.growGoals;
export type GrowGoal = number;
export const DEFAULT_GROW_GOAL: GrowGoal = GROW_GOAL_OPTIONS.includes(8)
  ? 8
  : (GROW_GOAL_OPTIONS[0] ?? 6);

export function getCappedGrowGoals(
  maxComponentSize: number,
  baseOptions: readonly number[] = GROW_GOAL_OPTIONS
): number[] {
  if (maxComponentSize < 2) return [];
  const seen = new Set<number>();
  const goals: number[] = [];
  for (const goal of baseOptions) {
    const capped = Math.min(goal, maxComponentSize);
    if (capped >= 2 && !seen.has(capped)) {
      seen.add(capped);
      goals.push(capped);
    }
  }
  return goals;
}

export interface GrowPuzzle extends BasePuzzle {
  modeId: 'grow';
  seedId: string;
  goalSize: GrowGoal;
  group: string[];
  difficulty: Difficulty;
  hintLimit: ModeHintLimit;
  activeHintCountryId: string | null;
  lastAddedCountryId: string | null;
  lastInvalidCountryId: string | null;
}

export type GrowAction =
  | {type: 'pick'; countryId: string}
  | {type: 'hint'};

export function computeGrowWinBonus(
  goalSize: GrowGoal,
  mistakesUsed: number
): number {
  const perfectBonus = mistakesUsed === 0 ? 50 : 0;
  return Math.max(0, goalSize * 15 - mistakesUsed * 20 + perfectBonus);
}

export function canCreateGrowPuzzle(
  poolCountries: readonly Country[],
  ruleId: ModeConfig['ruleId'],
  ruleSettings: ModeConfig['ruleSettings'],
  goalSize: GrowGoal = DEFAULT_GROW_GOAL
): boolean {
  if (ruleId === 'population_tier') return false;
  if (goalSize < 2 || poolCountries.length < goalSize) return false;
  const graph = getCompatibilityGraph(poolCountries, ruleId, ruleSettings);
  return graph.components.some((comp) => comp.length >= goalSize);
}

function pickSeedId(
  eligibleIds: readonly string[],
  graph: ReturnType<typeof getCompatibilityGraph>,
  difficulty: Difficulty,
  rng: SeededRng
): string {
  if (eligibleIds.length === 0) return '';
  if (difficulty === 'medium' || eligibleIds.length <= 2) {
    return rng.pick(eligibleIds);
  }

  const ranked = [...eligibleIds].sort((aId, bId) => {
    const degA = getNeighbors(graph, aId).length;
    const degB = getNeighbors(graph, bId).length;
    if (degA !== degB) {
      return difficulty === 'easy' ? degB - degA : degA - degB;
    }
    const popA = COUNTRIES_BY_ID.get(aId)?.pop ?? 0;
    const popB = COUNTRIES_BY_ID.get(bId)?.pop ?? 0;
    return difficulty === 'easy' ? popB - popA : popA - popB;
  });

  const bucketCount = Math.max(1, Math.ceil(ranked.length * 0.45));
  return rng.pick(ranked.slice(0, bucketCount));
}

function buildGrowFact(puzzle: GrowPuzzle, focusId?: string): string {
  const id = focusId ?? puzzle.lastInvalidCountryId ?? puzzle.seedId;
  if (puzzle.ruleId === 'land_border') {
    return buildCountryBordersFact(id);
  }
  return buildCountryFact(id);
}

export const GROW_MODE: ModeDefinition<GrowPuzzle, GrowAction> = {
  id: 'grow',
  title: 'Grow',
  description: 'Build a connected country group from a single seed.',
  glyph: 'grow',
  capabilities: {
    ruleSelection: 'single',
    excludedRules: ['population_tier'],
    lives: true,
    undo: 'none',
    usesMergeSettings: false,
    hintStyle: 'limited',
    daily: true,
  },

  create(config: ModeConfig, rng: SeededRng): GrowPuzzle {
    const effectiveRuleId =
      config.ruleId === 'population_tier' ? 'land_border' : config.ruleId;
    const goalSize: GrowGoal = Math.max(2, config.growGoal ?? DEFAULT_GROW_GOAL);
    const selectedPool = getPoolCountriesForSelection(
      config.selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const poolCountries = effectiveRuleId === 'land_border'
      ? filterCountriesWithConnections(selectedPool, config.ruleSettings.connectionLevel ?? 'land')
      : selectedPool;
    const graph = getCompatibilityGraph(
      poolCountries,
      effectiveRuleId,
      config.ruleSettings
    );

    const eligibleComponents = graph.components.filter(
      (comp) => comp.length >= goalSize
    );
    const eligibleIds = eligibleComponents.flat();
    const seedId = pickSeedId(eligibleIds, graph, config.difficulty, rng);

    return {
      modeId: 'grow',
      seed: rng.seed,
      ruleId: effectiveRuleId,
      ruleSettings: config.ruleSettings,
      selectedContinents: config.selectedContinents,
      poolCountryIds: [...graph.poolIds],
      status: 'playing',
      score: 0,
      mistakesUsed: 0,
      mistakesAllowed: config.mistakesAllowed,
      hintsUsed: 0,
      seedId,
      goalSize,
      group: seedId ? [seedId] : [],
      difficulty: config.difficulty,
      hintLimit: config.hintLimit ?? 'limited',
      activeHintCountryId: null,
      lastAddedCountryId: null,
      lastInvalidCountryId: null,
    };
  },

  validate(puzzle: GrowPuzzle): boolean {
    if (
      puzzle.ruleId === 'population_tier' ||
      puzzle.goalSize < 2 ||
      puzzle.poolCountryIds.length < puzzle.goalSize ||
      !puzzle.seedId ||
      puzzle.group.length === 0
    ) {
      return false;
    }
    const poolCountries = puzzle.poolCountryIds
      .map((id) => COUNTRIES_BY_ID.get(id))
      .filter((c): c is Country => Boolean(c));
    if (puzzle.ruleId === 'land_border' && filterCountriesWithConnections(poolCountries, puzzle.ruleSettings.connectionLevel ?? 'land').length !== poolCountries.length) return false;
    const graph = getCompatibilityGraph(
      poolCountries,
      puzzle.ruleId,
      puzzle.ruleSettings
    );
    const compIdx = graph.componentIndexById.get(puzzle.seedId);
    if (compIdx === undefined) return false;
    return graph.components[compIdx].length >= puzzle.goalSize;
  },

  validatePool(config: ModeConfig) {
    const nonOceania = config.selectedContinents.filter((c) => c !== 'Oceania');
    if (config.ruleId === 'population_tier') {
      return {
        ok: false,
        reason: 'Population tier is not available in Grow mode.',
        suggestion: 'Choose another rule.',
      };
    }
    const selectedPool = getPoolCountriesForSelection(
      nonOceania,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const pool = config.ruleId === 'land_border'
      ? filterCountriesWithConnections(selectedPool, config.ruleSettings.connectionLevel ?? 'land')
      : selectedPool;
    const graph = getCompatibilityGraph(
      pool,
      config.ruleId,
      config.ruleSettings
    );
    const maxComp = graph.components[0]?.length ?? 0;
    const cappedGoals = getCappedGrowGoals(maxComp);
    const goal =
      config.growGoal && cappedGoals.includes(config.growGoal)
        ? config.growGoal
        : (cappedGoals[cappedGoals.length - 1] ?? DEFAULT_GROW_GOAL);
    if (
      cappedGoals.length === 0 ||
      !canCreateGrowPuzzle(pool, config.ruleId, config.ruleSettings, goal)
    ) {
      return {
        ok: false,
        reason: `No connected group of at least 2 countries exists under ${RULES[config.ruleId].label}.`,
        suggestion: 'Add another continent or change the rule.',
      };
    }
    return {ok: true};
  },

  check(puzzle: GrowPuzzle, action: GrowAction): CheckResult<GrowPuzzle> {
    if (puzzle.status !== 'playing') {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: puzzle.status,
        scoreDelta: 0,
      };
    }

    if (action.type === 'hint') {
      if (puzzle.hintLimit === 'off') {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          feedback: 'Hints are turned off in Settings.',
          status: 'playing',
          scoreDelta: 0,
        };
      }
      if (puzzle.hintLimit === 'limited' && puzzle.hintsUsed >= 2) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          feedback: 'No hints remaining for this puzzle.',
          status: 'playing',
          scoreDelta: 0,
        };
      }

      const groupSet = new Set(puzzle.group);
      const groupMembers = puzzle.group
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is Country => Boolean(c));

      if (
        puzzle.activeHintCountryId &&
        !groupSet.has(puzzle.activeHintCountryId)
      ) {
        return {
          puzzle,
          valid: true,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }

      const validNeighbors: Country[] = [];
      for (const id of puzzle.poolCountryIds) {
        if (groupSet.has(id)) continue;
        const candidate = COUNTRIES_BY_ID.get(id);
        if (!candidate) continue;
        if (
          groupMembers.some((member) =>
            compatible(candidate, member, puzzle.ruleId, puzzle.ruleSettings)
          )
        ) {
          validNeighbors.push(candidate);
        }
      }

      if (validNeighbors.length === 0) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          feedback: 'No compatible countries remaining.',
          status: 'playing',
          scoreDelta: 0,
        };
      }

      const hintRng = createSeededRng(
        `${puzzle.seed}:grow-hint:${puzzle.group.length}:${puzzle.hintsUsed}`
      );
      const chosen = hintRng.pick(validNeighbors);
      const chosenName = getCountryDisplayName(chosen);

      return {
        puzzle: {
          ...puzzle,
          hintsUsed: puzzle.hintsUsed + 1,
          activeHintCountryId: chosen.id,
          lastInvalidCountryId: null,
        },
        valid: true,
        mistakeMade: false,
        feedback: `Hint: ${chosenName} connects to your group.`,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const {countryId} = action;
    if (!puzzle.poolCountryIds.includes(countryId)) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        feedback: 'Country is not in this puzzle pool.',
        status: 'playing',
        scoreDelta: 0,
      };
    }

    if (puzzle.group.includes(countryId)) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        feedback: 'Country is already in your group.',
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const pickedCountry = COUNTRIES_BY_ID.get(countryId);
    if (!pickedCountry) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    let matchedMember: Country | null = null;
    for (const memberId of puzzle.group) {
      const member = COUNTRIES_BY_ID.get(memberId);
      if (
        member &&
        compatible(
          pickedCountry,
          member,
          puzzle.ruleId,
          puzzle.ruleSettings
        )
      ) {
        matchedMember = member;
        break;
      }
    }

    if (matchedMember) {
      const nextGroup = [...puzzle.group, countryId];
      const won = nextGroup.length >= puzzle.goalSize;
      const stepPoints = 20;
      const winBonus = won
        ? computeGrowWinBonus(puzzle.goalSize, puzzle.mistakesUsed)
        : 0;
      const scoreDelta = stepPoints + winBonus;
      const nextScore = puzzle.score + scoreDelta;
      const nextStatus: GrowPuzzle['status'] = won ? 'won' : 'playing';
      const didYouKnow = won ? buildGrowFact(puzzle, countryId) : undefined;
      const pickedName = getCountryDisplayName(pickedCountry);
      const matchedName = getCountryDisplayName(matchedMember);

      const nextPuzzle: GrowPuzzle = {
        ...puzzle,
        group: nextGroup,
        score: nextScore,
        status: nextStatus,
        activeHintCountryId: null,
        lastAddedCountryId: countryId,
        lastInvalidCountryId: null,
        didYouKnow,
      };

      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: won
          ? `Group complete (${nextGroup.length}/${puzzle.goalSize}). Added ${pickedName} via ${matchedName}.`
          : `Added ${pickedName} (matches ${matchedName}).`,
        status: nextStatus,
        scoreDelta,
        didYouKnow,
        summary: won
          ? {
              modeId: 'grow',
              result: 'won',
              score: nextScore,
              mistakesUsed: nextPuzzle.mistakesUsed,
              mistakesAllowed: nextPuzzle.mistakesAllowed,
              didYouKnow: didYouKnow ?? '',
            }
          : undefined,
      };
    }

    // Wrong pick -> cost 1 mistake
    const outcome = recordMistake(puzzle.mistakesUsed, puzzle.mistakesAllowed);
    const nextStatus: GrowPuzzle['status'] = outcome.outOfLives
      ? 'lost'
      : 'playing';
    const didYouKnow = outcome.outOfLives
      ? buildGrowFact(puzzle, countryId)
      : undefined;
    const ruleLabel = RULES[puzzle.ruleId].label;
    const pickedName = getCountryDisplayName(pickedCountry);
    const feedback = `${pickedName} does not match any country in your group (${ruleLabel}).`;

    const nextPuzzle: GrowPuzzle = {
      ...puzzle,
      mistakesUsed: outcome.mistakesUsed,
      status: nextStatus,
      lastInvalidCountryId: countryId,
      didYouKnow,
    };

    return {
      puzzle: nextPuzzle,
      valid: false,
      mistakeMade: true,
      feedback,
      status: nextStatus,
      scoreDelta: 0,
      didYouKnow,
      summary: outcome.outOfLives
        ? {
            modeId: 'grow',
            result: 'lost',
            score: nextPuzzle.score,
            mistakesUsed: outcome.mistakesUsed,
            mistakesAllowed: nextPuzzle.mistakesAllowed,
            didYouKnow: didYouKnow ?? '',
          }
        : undefined,
    };
  },
};
