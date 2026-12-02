import {
  COUNTRIES_BY_ID,
  MODE_HINTS,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import type {Country, Difficulty, ModeHintLimit} from '../../types/game';
import {buildCountryBordersFact} from '../facts';
import {getCompatibilityGraph, getNeighbors} from '../graph';
import {recordMistake} from '../lives';
import {createSeededRng, type SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export const LOCATE_MAX_ROUNDS = 10;

export const SMALL_HARD_COUNTRY_IDS: ReadonlySet<string> = new Set(
  MODE_HINTS.tinyCountries
);

export function isSmallHardCountry(countryId: string): boolean {
  return SMALL_HARD_COUNTRY_IDS.has(countryId);
}

export function getLocateEligibleCountries(
  poolCountries: readonly Country[],
  difficulty: Difficulty
): Country[] {
  if (difficulty === 'hard') {
    return [...poolCountries];
  }
  return poolCountries.filter((c) => !SMALL_HARD_COUNTRY_IDS.has(c.id));
}

export function canCreateLocatePuzzle(
  poolCountries: readonly Country[],
  difficulty: Difficulty = 'medium'
): boolean {
  return (
    poolCountries.length >= 2 &&
    getLocateEligibleCountries(poolCountries, difficulty).length >= 1
  );
}

export interface LocateRound {
  roundNumber: number;
  targetId: string;
  solved: boolean;
  wrongAttempts: number;
  wrongTappedIds: string[];
  lastWrongId: string | null;
  hintCountryId: string | null;
  roundScore: number;
}

export interface LocatePuzzle extends BasePuzzle {
  modeId: 'locate';
  difficulty: Difficulty;
  hintLimit: ModeHintLimit;
  totalRounds: number;
  roundOrder: string[];
  roundsCompleted: number;
  firstTryRounds: number;
  currentRound: LocateRound;
}

export type LocateAction =
  | {type: 'tap'; countryId: string}
  | {type: 'hint'}
  | {type: 'nextRound'};

function createEmptyRound(roundNumber: number, targetId: string): LocateRound {
  return {
    roundNumber,
    targetId,
    solved: false,
    wrongAttempts: 0,
    wrongTappedIds: [],
    lastWrongId: null,
    hintCountryId: null,
    roundScore: 0,
  };
}

function selectRoundOrder(
  eligibleCountries: readonly Country[],
  difficulty: Difficulty,
  rng: SeededRng
): string[] {
  const totalRounds = Math.min(LOCATE_MAX_ROUNDS, eligibleCountries.length);
  if (totalRounds === 0) return [];

  if (difficulty === 'easy') {
    const byPopDesc = [...eligibleCountries].sort((a, b) => b.pop - a.pop);
    const bucketSize = Math.min(
      byPopDesc.length,
      Math.max(totalRounds * 2, Math.ceil(byPopDesc.length * 0.6))
    );
    return rng
      .shuffle(byPopDesc.slice(0, bucketSize))
      .slice(0, totalRounds)
      .map((c) => c.id);
  }

  if (difficulty === 'hard') {
    const smallHard = eligibleCountries.filter((c) =>
      SMALL_HARD_COUNTRY_IDS.has(c.id)
    );
    const othersAsc = eligibleCountries
      .filter((c) => !SMALL_HARD_COUNTRY_IDS.has(c.id))
      .sort((a, b) => a.pop - b.pop);
    const lowPopSlice = othersAsc.slice(
      0,
      Math.min(othersAsc.length, Math.max(totalRounds * 2, Math.ceil(othersAsc.length * 0.65)))
    );
    const prioritized = rng.shuffle([...smallHard, ...lowPopSlice]);
    const prioritizedIds = new Set(prioritized.map((c) => c.id));
    const rest = rng.shuffle(
      othersAsc.filter((c) => !prioritizedIds.has(c.id))
    );
    return [...prioritized, ...rest].slice(0, totalRounds).map((c) => c.id);
  }

  return rng
    .shuffle(eligibleCountries)
    .slice(0, totalRounds)
    .map((c) => c.id);
}

function findNeighborHintId(puzzle: LocatePuzzle, targetId: string): string | null {
  const target = COUNTRIES_BY_ID.get(targetId);
  const poolSet = new Set(puzzle.poolCountryIds);
  const rng = createSeededRng(`${puzzle.seed}:hint:${puzzle.currentRound.roundNumber}`);

  if (target) {
    const borderInPool = target.b.filter(
      (id) => id !== targetId && poolSet.has(id)
    );
    if (borderInPool.length > 0) {
      return rng.pick(borderInPool);
    }
  }

  const poolCountries = puzzle.poolCountryIds
    .map((id) => COUNTRIES_BY_ID.get(id))
    .filter((c): c is Country => Boolean(c));
  const graph = getCompatibilityGraph(
    poolCountries,
    puzzle.ruleId,
    puzzle.ruleSettings
  );
  const compatNeighbors = getNeighbors(graph, targetId).filter(
    (id) => id !== targetId
  );
  if (compatNeighbors.length > 0) {
    return rng.pick(compatNeighbors);
  }

  if (target) {
    const sameCont = poolCountries.filter(
      (c) => c.id !== targetId && c.cont === target.cont
    );
    if (sameCont.length > 0) {
      return rng.pick(sameCont).id;
    }
  }

  const fallback = puzzle.poolCountryIds.filter((id) => id !== targetId);
  return fallback.length > 0 ? rng.pick(fallback) : null;
}

export const LOCATE_MODE: ModeDefinition<LocatePuzzle, LocateAction> = {
  id: 'locate',
  title: 'Locate',
  description: 'Find each named country on the unlabeled map.',
  glyph: 'locate',
  capabilities: {
    ruleSelection: 'none',
    lives: true,
    undo: 'none',
    usesMergeSettings: false,
    hintStyle: 'limited',
    daily: true,
  },

  create(config: ModeConfig, rng: SeededRng): LocatePuzzle {
    const poolCountries = getPoolCountriesForSelection(
      config.selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const eligible = getLocateEligibleCountries(poolCountries, config.difficulty);
    const roundOrder = selectRoundOrder(eligible, config.difficulty, rng);
    const firstTargetId = roundOrder[0] ?? '';

    return {
      modeId: 'locate',
      seed: rng.seed,
      ruleId: config.ruleId,
      ruleSettings: config.ruleSettings,
      selectedContinents: config.selectedContinents,
      poolCountryIds: poolCountries.map((c) => c.id).sort(),
      status: 'playing',
      score: 0,
      mistakesUsed: 0,
      mistakesAllowed: config.mistakesAllowed,
      hintsUsed: 0,
      hintLimit: config.hintLimit ?? 'limited',
      difficulty: config.difficulty,
      totalRounds: roundOrder.length,
      roundOrder,
      roundsCompleted: 0,
      firstTryRounds: 0,
      currentRound: createEmptyRound(1, firstTargetId),
    };
  },

  validate(puzzle: LocatePuzzle): boolean {
    if (
      puzzle.poolCountryIds.length < 2 ||
      puzzle.totalRounds < 1 ||
      puzzle.roundOrder.length < 1 ||
      !puzzle.currentRound.targetId
    ) {
      return false;
    }
    if (
      puzzle.difficulty !== 'hard' &&
      puzzle.roundOrder.some((id) => SMALL_HARD_COUNTRY_IDS.has(id))
    ) {
      return false;
    }
    return true;
  },

  validatePool(config: ModeConfig) {
    const nonOceania = config.selectedContinents.filter((c) => c !== 'Oceania');
    const pool = getPoolCountriesForSelection(
      nonOceania,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    if (!canCreateLocatePuzzle(pool, config.difficulty)) {
      return {
        ok: false,
        reason:
          'Select at least 2 countries in your chosen continents to play Locate.',
        suggestion: 'Select at least one continent on the map.',
      };
    }
    return {ok: true};
  },

  check(puzzle: LocatePuzzle, action: LocateAction): CheckResult<LocatePuzzle> {
    if (puzzle.status !== 'playing') {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: puzzle.status,
        scoreDelta: 0,
      };
    }

    const round = puzzle.currentRound;

    if (action.type === 'nextRound') {
      if (!round.solved || round.roundNumber >= puzzle.totalRounds) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }
      const nextRoundNumber = round.roundNumber + 1;
      const nextTargetId = puzzle.roundOrder[nextRoundNumber - 1];
      return {
        puzzle: {
          ...puzzle,
          currentRound: createEmptyRound(nextRoundNumber, nextTargetId),
        },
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
          feedback: 'No hints remaining for this game.',
          status: 'playing',
          scoreDelta: 0,
        };
      }
      if (round.solved || round.wrongAttempts < 2 || round.hintCountryId) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }
      const hintId = findNeighborHintId(puzzle, round.targetId);
      if (!hintId) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          feedback: 'No neighbor hint available in this pool.',
          status: 'playing',
          scoreDelta: 0,
        };
      }

      const targetCountry = COUNTRIES_BY_ID.get(round.targetId);
      const neighborCountry = COUNTRIES_BY_ID.get(hintId);
      const targetName = targetCountry
        ? getCountryDisplayName(targetCountry)
        : round.targetId;
      const neighborName = neighborCountry
        ? getCountryDisplayName(neighborCountry)
        : hintId;

      return {
        puzzle: {
          ...puzzle,
          hintsUsed: puzzle.hintsUsed + 1,
          currentRound: {
            ...round,
            hintCountryId: hintId,
          },
        },
        valid: true,
        mistakeMade: false,
        feedback: `Hint: ${neighborName} is highlighted near ${targetName}.`,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    // action.type === 'tap'
    const {countryId} = action;
    if (round.solved || !puzzle.poolCountryIds.includes(countryId)) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    if (countryId === round.targetId) {
      const roundScore =
        Math.max(20, 100 - round.wrongAttempts * 20) +
        (round.wrongAttempts === 0 ? 25 : 0);
      const nextScore = puzzle.score + roundScore;
      const nextRoundsCompleted = puzzle.roundsCompleted + 1;
      const nextFirstTry =
        puzzle.firstTryRounds + (round.wrongAttempts === 0 ? 1 : 0);
      const finishedAll = round.roundNumber >= puzzle.totalRounds;
      const nextStatus: LocatePuzzle['status'] = finishedAll
        ? 'won'
        : 'playing';
      const didYouKnow = finishedAll
        ? buildCountryBordersFact(round.targetId)
        : undefined;

      const targetCountry = COUNTRIES_BY_ID.get(round.targetId);
      const targetName = targetCountry
        ? getCountryDisplayName(targetCountry)
        : round.targetId;

      const nextPuzzle: LocatePuzzle = {
        ...puzzle,
        score: nextScore,
        roundsCompleted: nextRoundsCompleted,
        firstTryRounds: nextFirstTry,
        status: nextStatus,
        didYouKnow,
        currentRound: {
          ...round,
          solved: true,
          roundScore,
          lastWrongId: null,
        },
      };

      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: `Found ${targetName} (+${roundScore} pts).`,
        status: nextStatus,
        scoreDelta: roundScore,
        didYouKnow,
        summary: finishedAll
          ? {
              modeId: 'locate',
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
    const nextStatus: LocatePuzzle['status'] = outcome.outOfLives
      ? 'lost'
      : 'playing';
    const didYouKnow = outcome.outOfLives
      ? buildCountryBordersFact(round.targetId)
      : undefined;

    const tappedCountry = COUNTRIES_BY_ID.get(countryId);
    const tappedName = tappedCountry
      ? getCountryDisplayName(tappedCountry)
      : countryId;
    const nextWrongTappedIds = round.wrongTappedIds.includes(countryId)
      ? round.wrongTappedIds
      : [...round.wrongTappedIds, countryId];

    const nextPuzzle: LocatePuzzle = {
      ...puzzle,
      mistakesUsed: outcome.mistakesUsed,
      status: nextStatus,
      didYouKnow,
      currentRound: {
        ...round,
        wrongAttempts: round.wrongAttempts + 1,
        wrongTappedIds: nextWrongTappedIds,
        lastWrongId: countryId,
      },
    };

    return {
      puzzle: nextPuzzle,
      valid: false,
      mistakeMade: true,
      feedback: `That was ${tappedName}.`,
      status: nextStatus,
      scoreDelta: 0,
      didYouKnow,
      summary: outcome.outOfLives
        ? {
            modeId: 'locate',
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
