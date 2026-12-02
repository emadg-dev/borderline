import {generateSeedString} from '../game/rng';
import type {ModeId} from '../types/game';
import {CHAIN_MODE} from './chain';
import {GROW_MODE} from './grow';
import {LOCATE_MODE} from './locate';
import {MERGE_MODE} from './merge';
import {NEIGHBORS_MODE} from './neighbors';
import {ODD_ONE_OUT_MODE} from './odd_one_out';
import {PAIRS_MODE} from './pairs';
import {createSeededRng} from './rng';
import type {BasePuzzle, ModeConfig, ModeDefinition} from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MODES: readonly ModeDefinition<any, any>[] = [
  MERGE_MODE,
  CHAIN_MODE,
  ODD_ONE_OUT_MODE,
  NEIGHBORS_MODE,
  GROW_MODE,
  LOCATE_MODE,
  PAIRS_MODE,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MODE_BY_ID: ReadonlyMap<ModeId, ModeDefinition<any, any>> = new Map(
  MODES.map((mode) => [mode.id, mode])
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getModeById(id: ModeId): ModeDefinition<any, any> | undefined {
  return MODE_BY_ID.get(id);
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

export * from './facts';
export * from './graph';
export * from './lives';
export * from './rng';
export * from './types';
