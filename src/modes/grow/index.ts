import {
  COUNTRIES_BY_ID,
  RULES,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {compatible} from '../../rules';
import type {Country, Difficulty} from '../../types/game';
import {buildCountryBordersFact, buildCountryFact} from '../facts';
import {getCompatibilityGraph, getNeighbors} from '../graph';
import {recordMistake} from '../lives';
import type {SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export const GROW_GOAL_OPTIONS = [6, 8, 12] as const;
export type GrowGoal = (typeof GROW_GOAL_OPTIONS)[number];
export const DEFAULT_GROW_GOAL: GrowGoal = 8;

export interface GrowPuzzle extends BasePuzzle {
  modeId: 'grow';
  seedId: string;
  goalSize: GrowGoal;
  group: string[];
  difficulty: Difficulty;
  lastAddedCountryId: string | null;
  lastInvalidCountryId: string | null;
}

export type GrowAction = {type: 'pick'; countryId: string};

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
  if (poolCountries.length < goalSize) return false;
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
    const goalSize: GrowGoal = config.growGoal ?? DEFAULT_GROW_GOAL;
    const poolCountries = getPoolCountriesForSelection(
      config.selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const graph = getCompatibilityGraph(
      poolCountries,
      config.ruleId,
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
      ruleId: config.ruleId,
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
      lastAddedCountryId: null,
      lastInvalidCountryId: null,
    };
  },

  validate(puzzle: GrowPuzzle): boolean {
    if (
      puzzle.poolCountryIds.length < puzzle.goalSize ||
      !puzzle.seedId ||
      puzzle.group.length === 0
    ) {
      return false;
    }
    const poolCountries = puzzle.poolCountryIds
      .map((id) => COUNTRIES_BY_ID.get(id))
      .filter((c): c is Country => Boolean(c));
    const graph = getCompatibilityGraph(
      poolCountries,
      puzzle.ruleId,
      puzzle.ruleSettings
    );
    const compIdx = graph.componentIndexById.get(puzzle.seedId);
    if (compIdx === undefined) return false;
    return graph.components[compIdx].length >= puzzle.goalSize;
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

    const outcome = recordMistake(puzzle.mistakesUsed, puzzle.mistakesAllowed);
    const nextStatus: GrowPuzzle['status'] = outcome.outOfLives
      ? 'lost'
      : 'playing';
    const didYouKnow = outcome.outOfLives
      ? buildGrowFact(puzzle, countryId)
      : undefined;
    const pickedName = getCountryDisplayName(pickedCountry);
    const ruleLabel = RULES[puzzle.ruleId].label;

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
      feedback: `${pickedName} does not match any country in your group (${ruleLabel}).`,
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
