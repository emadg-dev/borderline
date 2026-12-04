import {CONTINENTS} from '../data';
import {generateSeedString} from '../game/rng';
import {DEFAULT_RULE_SETTINGS} from '../rules';
import type {Continent, ModeId, RuleId} from '../types/game';
import {CHAIN_MODE} from './chain';
import {DEFAULT_GROW_GOAL, GROW_MODE} from './grow';
import {LOCATE_MODE} from './locate';
import {MERGE_MODE} from './merge';
import {NEIGHBORS_MODE} from './neighbors';
import {ODD_ONE_OUT_MODE} from './odd_one_out';
import {PAIRS_MODE} from './pairs';
import {QUARTETS_MODE} from './quartets';
import {createSeededRng, getUtcDailySeed} from './rng';
import type {
  BasePuzzle,
  ModeConfig,
  ModeDefinition,
  ModePoolValidationResult,
} from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MODES: readonly ModeDefinition<any, any>[] = [
  MERGE_MODE,
  CHAIN_MODE,
  ODD_ONE_OUT_MODE,
  NEIGHBORS_MODE,
  GROW_MODE,
  LOCATE_MODE,
  PAIRS_MODE,
  QUARTETS_MODE,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MODE_BY_ID: ReadonlyMap<ModeId, ModeDefinition<any, any>> = new Map(
  MODES.map((mode) => [mode.id, mode])
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getModeById(id: ModeId): ModeDefinition<any, any> | undefined {
  return MODE_BY_ID.get(id);
}

export function validateModePool(
  modeId: ModeId,
  config: ModeConfig
): ModePoolValidationResult {
  const mode = getModeById(modeId);
  if (!mode?.validatePool) {
    return {ok: true};
  }
  return mode.validatePool(config);
}

export interface ValidatedPuzzleResult<TPuzzle extends BasePuzzle> {
  puzzle: TPuzzle;
  valid: boolean;
  seedUsed: string;
  attempts: number;
}

export function createValidatedPuzzle<
  TPuzzle extends BasePuzzle,
  TAction = unknown,
>(
  mode: ModeDefinition<TPuzzle, TAction>,
  config: ModeConfig,
  baseSeed: string = config.seed ?? generateSeedString(),
  maxAttempts = 20
): ValidatedPuzzleResult<TPuzzle> {
  const safeMax = Math.max(1, maxAttempts);
  let lastPuzzle: TPuzzle | null = null;
  let lastSeed = baseSeed;

  for (let attempt = 0; attempt < safeMax; attempt++) {
    const candidateSeed = attempt === 0 ? baseSeed : `${baseSeed}#${attempt}`;
    const rng = createSeededRng(candidateSeed);
    const puzzle = mode.create({...config, seed: candidateSeed}, rng);
    const isValid = mode.validate ? mode.validate(puzzle) : true;
    lastPuzzle = puzzle;
    lastSeed = candidateSeed;
    if (isValid) {
      return {
        puzzle,
        valid: true,
        seedUsed: candidateSeed,
        attempts: attempt + 1,
      };
    }
  }

  return {
    puzzle: lastPuzzle!,
    valid: false,
    seedUsed: lastSeed,
    attempts: safeMax,
  };
}

export const DAILY_CONTINENTS: Continent[] = CONTINENTS.filter(
  (c) => c !== 'Oceania'
);

export const DAILY_RULES_ODD_ONE_OUT: RuleId[] = [
  'land_border',
  'language',
  'flag_colors',
  'capital_initial',
  'currency',
  'organization',
];

export function buildDailyModeConfig(
  modeId: ModeId,
  allowedCountryIds?: string[],
  date: Date = new Date()
): ModeConfig {
  return {
    selectedContinents: [...DAILY_CONTINENTS],
    ruleId: 'land_border',
    selectedRules: [...DAILY_RULES_ODD_ONE_OUT],
    ruleSettings: DEFAULT_RULE_SETTINGS,
    allowedCountryIds,
    excludedCountryIds: [],
    mistakesAllowed: 3,
    difficulty: 'medium',
    hintLimit: 'limited',
    chainFreeUndo: true,
    growGoal: DEFAULT_GROW_GOAL,
    pairsCardFeatures: ['map', 'name'],
    seed: getUtcDailySeed(modeId, date),
  };
}

export {CONNECTION_LEVEL_OPTIONS, filterCountriesWithConnections, getCountryConnectionGraph, getCountryConnectionNeighbors} from '../data/connections';
export * from './facts';
export * from './graph';
export * from './lives';
export * from './rng';
export * from './types';
