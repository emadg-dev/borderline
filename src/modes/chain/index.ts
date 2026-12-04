import {
  COUNTRIES_BY_ID,
  MODE_HINTS,
  RULES,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {filterCountriesWithConnections} from '../../data/connections';
import {DEFAULT_RULE_SETTINGS, compatible} from '../../rules';
import type {Country, Difficulty, ModeHintLimit} from '../../types/game';
import {buildShortestPathFact} from '../facts';
import {
  getCompatibilityGraph,
  getReachableDistances,
  shortestPathBfs,
} from '../graph';
import {recordMistake} from '../lives';
import type {SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export interface ChainPuzzle extends BasePuzzle {
  modeId: 'chain';
  startId: string;
  targetId: string;
  chain: string[];
  shortestPath: string[];
  shortestSteps: number;
  difficulty: Difficulty;
  freeUndoEnabled: boolean;
  hintLimit: ModeHintLimit;
  activeHintCountryId: string | null;
  lastInvalidCountryId: string | null;
}

export type ChainAction =
  | {type: 'pick'; countryId: string}
  | {type: 'undo'}
  | {type: 'hint'};

function matchesDifficulty(dist: number, difficulty: Difficulty): boolean {
  const [minDist, maxDist] = MODE_HINTS.chainDifficulty[difficulty];
  return dist >= minDist && dist <= maxDist;
}

export function computeChainScore(
  stepsTaken: number,
  shortestSteps: number,
  mistakesUsed: number
): number {
  const extraSteps = Math.max(0, stepsTaken - shortestSteps);
  const optimalBonus = stepsTaken === shortestSteps ? 50 : 0;
  const raw = 100 - extraSteps * 10 - mistakesUsed * 20 + optimalBonus;
  return Math.max(0, raw);
}

export function canCreateChainPuzzle(
  poolCountries: readonly Country[],
  difficulty: Difficulty,
  ruleSettings: ModeConfig['ruleSettings'] = DEFAULT_RULE_SETTINGS
): boolean {
  const connectedPool = filterCountriesWithConnections(poolCountries, ruleSettings.connectionLevel ?? 'land');
  if (connectedPool.length < 2) return false;
  const graph = getCompatibilityGraph(connectedPool, 'land_border', ruleSettings);
  for (const startId of graph.poolIds) {
    const compIdx = graph.componentIndexById.get(startId);
    if (compIdx === undefined || graph.components[compIdx].length < 2) {
      continue;
    }
    const distMap = getReachableDistances(graph, startId);
    for (const dist of distMap.values()) {
      if (dist > 0 && matchesDifficulty(dist, difficulty)) {
        return true;
      }
    }
  }
  return false;
}

export const CHAIN_MODE: ModeDefinition<ChainPuzzle, ChainAction> = {
  id: 'chain',
  title: 'Chain',
  description: 'Connect two countries step by step using the selected connection level.',
  glyph: 'chain',
  capabilities: {
    ruleSelection: 'none',
    fixedRule: 'land_border',
    lives: true,
    undo: 'free',
    usesMergeSettings: false,
    hintStyle: 'limited',
    daily: true,
  },

  create(config: ModeConfig, rng: SeededRng): ChainPuzzle {
    const poolCountries = getPoolCountriesForSelection(
      config.selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const connectedPool = filterCountriesWithConnections(poolCountries, config.ruleSettings.connectionLevel ?? 'land');
    const graph = getCompatibilityGraph(
      connectedPool,
      'land_border',
      config.ruleSettings
    );

    const exactPairs: Array<{startId: string; targetId: string; dist: number}> =
      [];

    for (const startId of graph.poolIds) {
      const compIdx = graph.componentIndexById.get(startId);
      if (compIdx === undefined || graph.components[compIdx].length < 2) {
        continue;
      }
      const distMap = getReachableDistances(graph, startId);
      for (const [targetId, dist] of distMap.entries()) {
        if (dist <= 0) continue;
        if (matchesDifficulty(dist, config.difficulty)) {
          exactPairs.push({startId, targetId, dist});
        }
      }
    }

    const chosen = exactPairs.length > 0 ? rng.pick(exactPairs) : null;
    const startId = chosen?.startId ?? '';
    const targetId = chosen?.targetId ?? '';
    const shortestPath =
      chosen && startId && targetId
        ? (shortestPathBfs(graph, startId, targetId) ?? [])
        : [];

    return {
      modeId: 'chain',
      seed: rng.seed,
      ruleId: 'land_border',
      ruleSettings: config.ruleSettings,
      selectedContinents: config.selectedContinents,
      poolCountryIds: [...graph.poolIds],
      status: 'playing',
      score: 0,
      mistakesUsed: 0,
      mistakesAllowed: config.mistakesAllowed,
      hintsUsed: 0,
      startId,
      targetId,
      chain: startId ? [startId] : [],
      shortestPath,
      shortestSteps: Math.max(0, shortestPath.length - 1),
      difficulty: config.difficulty,
      freeUndoEnabled: config.chainFreeUndo ?? true,
      hintLimit: config.hintLimit ?? 'limited',
      activeHintCountryId: null,
      lastInvalidCountryId: null,
    };
  },

  validate(puzzle: ChainPuzzle): boolean {
    const poolSet = new Set(puzzle.poolCountryIds);
    const poolCountries = puzzle.poolCountryIds
      .map((id) => COUNTRIES_BY_ID.get(id))
      .filter((country): country is Country => Boolean(country));
    const graph = getCompatibilityGraph(poolCountries, 'land_border', puzzle.ruleSettings);
    const actualShortestPath = shortestPathBfs(graph, puzzle.startId, puzzle.targetId);
    return (
      puzzle.ruleId === 'land_border' &&
      puzzle.poolCountryIds.length >= 2 &&
      poolCountries.length === puzzle.poolCountryIds.length &&
      filterCountriesWithConnections(poolCountries, puzzle.ruleSettings.connectionLevel ?? 'land').length === poolCountries.length &&
      Boolean(puzzle.startId) &&
      Boolean(puzzle.targetId) &&
      puzzle.startId !== puzzle.targetId &&
      poolSet.has(puzzle.startId) &&
      poolSet.has(puzzle.targetId) &&
      puzzle.shortestPath.length >= 2 &&
      puzzle.shortestPath.every((id) => poolSet.has(id)) &&
      Boolean(actualShortestPath) &&
      actualShortestPath?.join('|') === puzzle.shortestPath.join('|') &&
      matchesDifficulty(puzzle.shortestSteps, puzzle.difficulty)
    );
  },

  validatePool(config: ModeConfig) {
    const nonOceania = config.selectedContinents.filter((c) => c !== 'Oceania');
    const pool = getPoolCountriesForSelection(
      nonOceania,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    if (pool.length < 2 || !canCreateChainPuzzle(pool, config.difficulty, config.ruleSettings)) {
      return {
        ok: false,
        reason: `No valid land-border pair exists for ${config.difficulty} difficulty in these continents.`,
        suggestion: 'Try another difficulty or add another continent.',
      };
    }
    return {ok: true};
  },

  check(puzzle: ChainPuzzle, action: ChainAction): CheckResult<ChainPuzzle> {
    if (puzzle.status !== 'playing') {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: puzzle.status,
        scoreDelta: 0,
      };
    }

    if (action.type === 'undo') {
      if (!puzzle.freeUndoEnabled || puzzle.chain.length <= 1) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          feedback: !puzzle.freeUndoEnabled
            ? 'Undo is turned off in Settings.'
            : 'Cannot undo the starting country.',
          status: 'playing',
          scoreDelta: 0,
        };
      }
      const nextPuzzle: ChainPuzzle = {
        ...puzzle,
        chain: puzzle.chain.slice(0, -1),
        activeHintCountryId: null,
        lastInvalidCountryId: null,
      };
      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        status: 'playing',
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

      const poolCountries = puzzle.poolCountryIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c));
      const graph = getCompatibilityGraph(
        poolCountries,
        'land_border',
        puzzle.ruleSettings
      );
      const lastId = puzzle.chain[puzzle.chain.length - 1];
      const currentPath = shortestPathBfs(graph, lastId, puzzle.targetId);
      const nextHintId = currentPath && currentPath.length >= 2 ? currentPath[1] : null;

      if (!nextHintId) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          feedback: 'No hint available from this country.',
          status: 'playing',
          scoreDelta: 0,
        };
      }

      if (puzzle.activeHintCountryId === nextHintId) {
        return {
          puzzle,
          valid: true,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }

      const nextPuzzle: ChainPuzzle = {
        ...puzzle,
        hintsUsed: puzzle.hintsUsed + 1,
        activeHintCountryId: nextHintId,
        lastInvalidCountryId: null,
      };
      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: 'Highlighted a next country on a shortest path.',
        status: 'playing',
        scoreDelta: 0,
      };
    }

    // action.type === 'pick'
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

    if (puzzle.chain.includes(countryId)) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        feedback: 'Country is already in your chain.',
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const lastId = puzzle.chain[puzzle.chain.length - 1];
    const lastCountry = COUNTRIES_BY_ID.get(lastId);
    const pickedCountry = COUNTRIES_BY_ID.get(countryId);

    if (!lastCountry || !pickedCountry) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const isCompatible = compatible(
      lastCountry,
      pickedCountry,
      'land_border',
      puzzle.ruleSettings
    );

    if (isCompatible) {
      const nextChain = [...puzzle.chain, countryId];
      const won = countryId === puzzle.targetId;
      const stepsTaken = nextChain.length - 1;
      const nextScore = won
        ? computeChainScore(
            stepsTaken,
            puzzle.shortestSteps,
            puzzle.mistakesUsed
          )
        : 0;
      const didYouKnow = won
        ? buildShortestPathFact(puzzle.shortestPath)
        : undefined;
      const nextStatus: ChainPuzzle['status'] = won ? 'won' : 'playing';

      const nextPuzzle: ChainPuzzle = {
        ...puzzle,
        chain: nextChain,
        status: nextStatus,
        score: nextScore,
        activeHintCountryId: null,
        lastInvalidCountryId: null,
        didYouKnow,
      };

      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: won
          ? `Reached ${getCountryDisplayName(pickedCountry)} in ${stepsTaken} ${stepsTaken === 1 ? 'step' : 'steps'}.`
          : undefined,
        status: nextStatus,
        scoreDelta: nextScore - puzzle.score,
        didYouKnow,
        summary: won
          ? {
              modeId: 'chain',
              result: 'won',
              score: nextScore,
              mistakesUsed: nextPuzzle.mistakesUsed,
              mistakesAllowed: nextPuzzle.mistakesAllowed,
              didYouKnow: didYouKnow ?? '',
            }
          : undefined,
      };
    }

    // Invalid pick -> cost 1 mistake
    const outcome = recordMistake(puzzle.mistakesUsed, puzzle.mistakesAllowed);
    const nextStatus: ChainPuzzle['status'] = outcome.outOfLives
      ? 'lost'
      : 'playing';
    const didYouKnow = outcome.outOfLives
      ? buildShortestPathFact(puzzle.shortestPath)
      : undefined;
    const ruleLabel = RULES[puzzle.ruleId].label;
    const feedback = `${getCountryDisplayName(pickedCountry)} does not connect to ${getCountryDisplayName(lastCountry)} (${ruleLabel}).`;

    const nextPuzzle: ChainPuzzle = {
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
            modeId: 'chain',
            result: 'lost',
            score: 0,
            mistakesUsed: outcome.mistakesUsed,
            mistakesAllowed: nextPuzzle.mistakesAllowed,
            didYouKnow: didYouKnow ?? '',
          }
        : undefined,
    };
  },
};
