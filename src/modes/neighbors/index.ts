import {
  COUNTRIES_BY_ID,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import type {Country, Difficulty} from '../../types/game';
import {buildCountryBordersFact} from '../facts';
import {getCompatibilityGraph, getNeighbors} from '../graph';
import {isOutOfLives} from '../lives';
import {createSeededRng, type SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export const NEIGHBORS_MAX_ROUNDS = 10;
export const NEIGHBORS_MAX_TRUE = 8;
export const NEIGHBORS_GRID_SIZE = 12;

export interface NeighborsRound {
  roundNumber: number;
  targetId: string;
  candidateIds: string[];
  correctIds: string[];
  selectedIds: string[];
  checked: boolean;
  wrongSelectedIds: string[];
  missedIds: string[];
  correctSelectedIds: string[];
  roundScore: number;
  roundMistakes: number;
}

export interface NeighborsPuzzle extends BasePuzzle {
  modeId: 'neighbors';
  difficulty: Difficulty;
  showCount: boolean;
  totalRounds: number;
  roundOrder: string[];
  roundsCompleted: number;
  perfectRounds: number;
  currentRound: NeighborsRound;
}

export type NeighborsAction =
  | {type: 'toggle'; countryId: string}
  | {type: 'check'}
  | {type: 'nextRound'};

function buildRound(
  targetId: string,
  roundNumber: number,
  poolCountries: readonly Country[],
  trueNeighborIds: readonly string[],
  rng: SeededRng
): NeighborsRound {
  const target = COUNTRIES_BY_ID.get(targetId);
  const gridSize = Math.min(
    NEIGHBORS_GRID_SIZE,
    Math.max(0, poolCountries.length - 1)
  );
  const trueSet = new Set(trueNeighborIds);

  const chosenTrue = rng
    .shuffle(trueNeighborIds)
    .slice(0, Math.min(NEIGHBORS_MAX_TRUE, gridSize));

  const neededDecoys = Math.max(0, gridSize - chosenTrue.length);
  const decoyPool = poolCountries.filter(
    (c) => c.id !== targetId && !trueSet.has(c.id)
  );

  const sameContDecoys = target
    ? rng.shuffle(decoyPool.filter((c) => c.cont === target.cont))
    : [];
  const otherContDecoys = target
    ? rng.shuffle(decoyPool.filter((c) => c.cont !== target.cont))
    : rng.shuffle(decoyPool);

  const chosenDecoys = [...sameContDecoys, ...otherContDecoys]
    .slice(0, neededDecoys)
    .map((c) => c.id);

  const candidateIds = rng.shuffle([...chosenTrue, ...chosenDecoys]);

  return {
    roundNumber,
    targetId,
    candidateIds,
    correctIds: chosenTrue,
    selectedIds: [],
    checked: false,
    wrongSelectedIds: [],
    missedIds: [],
    correctSelectedIds: [],
    roundScore: 0,
    roundMistakes: 0,
  };
}

export function canCreateNeighborsPuzzle(
  poolCountries: readonly Country[],
  ruleId: ModeConfig['ruleId'],
  ruleSettings: ModeConfig['ruleSettings']
): boolean {
  if (poolCountries.length < 4) return false;
  const graph = getCompatibilityGraph(poolCountries, ruleId, ruleSettings);
  return graph.poolIds.some((id) => getNeighbors(graph, id).length >= 1);
}

function buildNeighborsFact(round: NeighborsRound): string {
  const focusId =
    round.missedIds[0] ?? round.wrongSelectedIds[0] ?? round.targetId;
  return buildCountryBordersFact(focusId);
}

export const NEIGHBORS_MODE: ModeDefinition<NeighborsPuzzle, NeighborsAction> =
  {
    id: 'neighbors',
    title: 'Neighbors',
    description: 'Select every compatible country from twelve candidates.',
    glyph: 'neighbors',
    capabilities: {
      ruleSelection: 'none',
      fixedRule: 'land_border',
      lives: true,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'none',
      daily: true,
    },

    create(config: ModeConfig, rng: SeededRng): NeighborsPuzzle {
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

      const eligibleIds = graph.poolIds.filter(
        (id) => getNeighbors(graph, id).length >= 1
      );

      // Weight prompt countries slightly by difficulty (easy -> higher pop, hard -> lower pop)
      const ranked = [...eligibleIds].sort((aId, bId) => {
        const a = COUNTRIES_BY_ID.get(aId);
        const b = COUNTRIES_BY_ID.get(bId);
        const popA = a?.pop ?? 0;
        const popB = b?.pop ?? 0;
        if (config.difficulty === 'easy') return popB - popA;
        if (config.difficulty === 'hard') return popA - popB;
        return 0;
      });

      const sliceSize =
        config.difficulty === 'medium'
          ? ranked.length
          : Math.min(
              ranked.length,
              Math.max(NEIGHBORS_MAX_ROUNDS * 2, Math.ceil(ranked.length * 0.6))
            );
      const poolForPrompt = rng.shuffle(ranked.slice(0, sliceSize));
      const totalRounds = Math.min(NEIGHBORS_MAX_ROUNDS, poolForPrompt.length);
      const roundOrder = poolForPrompt.slice(0, totalRounds);

      const firstTargetId = roundOrder[0] ?? '';
      const firstRound: NeighborsRound = firstTargetId
        ? buildRound(
            firstTargetId,
            1,
            poolCountries,
            getNeighbors(graph, firstTargetId),
            rng.fork('r1')
          )
        : {
            roundNumber: 1,
            targetId: '',
            candidateIds: [],
            correctIds: [],
            selectedIds: [],
            checked: false,
            wrongSelectedIds: [],
            missedIds: [],
            correctSelectedIds: [],
            roundScore: 0,
            roundMistakes: 0,
          };

      return {
        modeId: 'neighbors',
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
        difficulty: config.difficulty,
        showCount: config.neighborsShowCount ?? false,
        totalRounds,
        roundOrder,
        roundsCompleted: 0,
        perfectRounds: 0,
        currentRound: firstRound,
      };
    },

    validate(puzzle: NeighborsPuzzle): boolean {
      return (
        puzzle.poolCountryIds.length >= 4 &&
        puzzle.totalRounds >= 1 &&
        puzzle.roundOrder.length >= 1 &&
        Boolean(puzzle.currentRound.targetId) &&
        puzzle.currentRound.candidateIds.length >= 2 &&
        puzzle.currentRound.correctIds.length >= 1
      );
    },

    check(
      puzzle: NeighborsPuzzle,
      action: NeighborsAction
    ): CheckResult<NeighborsPuzzle> {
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

      if (action.type === 'toggle') {
        if (round.checked || !round.candidateIds.includes(action.countryId)) {
          return {
            puzzle,
            valid: false,
            mistakeMade: false,
            status: 'playing',
            scoreDelta: 0,
          };
        }
        const exists = round.selectedIds.includes(action.countryId);
        const nextSelected = exists
          ? round.selectedIds.filter((id) => id !== action.countryId)
          : [...round.selectedIds, action.countryId];
        return {
          puzzle: {
            ...puzzle,
            currentRound: {
              ...round,
              selectedIds: nextSelected,
            },
          },
          valid: true,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }

      if (action.type === 'nextRound') {
        if (!round.checked || round.roundNumber >= puzzle.totalRounds) {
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
        const poolCountries = puzzle.poolCountryIds
          .map((id) => COUNTRIES_BY_ID.get(id))
          .filter((c): c is Country => Boolean(c));
        const graph = getCompatibilityGraph(
          poolCountries,
          puzzle.ruleId,
          puzzle.ruleSettings
        );
        const nextRound = buildRound(
          nextTargetId,
          nextRoundNumber,
          poolCountries,
          getNeighbors(graph, nextTargetId),
          createSeededRng(`${puzzle.seed}:r${nextRoundNumber}`)
        );
        return {
          puzzle: {
            ...puzzle,
            currentRound: nextRound,
          },
          valid: true,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }

      // action.type === 'check'
      if (round.checked) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }

      const correctSet = new Set(round.correctIds);
      const selectedSet = new Set(round.selectedIds);

      const correctSelectedIds = round.selectedIds.filter((id) =>
        correctSet.has(id)
      );
      const wrongSelectedIds = round.selectedIds.filter(
        (id) => !correctSet.has(id)
      );
      const missedIds = round.correctIds.filter((id) => !selectedSet.has(id));

      const roundMistakes = wrongSelectedIds.length + missedIds.length;
      const isPerfect = roundMistakes === 0;
      const roundScore =
        correctSelectedIds.length * 10 + (isPerfect ? 25 : 0);

      const nextMistakesUsed = puzzle.mistakesUsed + roundMistakes;
      const outOfLives = isOutOfLives(nextMistakesUsed, puzzle.mistakesAllowed);
      const nextRoundsCompleted = puzzle.roundsCompleted + 1;
      const finishedAll = !outOfLives && round.roundNumber >= puzzle.totalRounds;

      const nextStatus: NeighborsPuzzle['status'] = outOfLives
        ? 'lost'
        : finishedAll
          ? 'won'
          : 'playing';

      const checkedRound: NeighborsRound = {
        ...round,
        checked: true,
        correctSelectedIds,
        wrongSelectedIds,
        missedIds,
        roundScore,
        roundMistakes,
      };

      const nextScore = puzzle.score + roundScore;
      const didYouKnow =
        nextStatus !== 'playing' ? buildNeighborsFact(checkedRound) : undefined;

      const targetCountry = COUNTRIES_BY_ID.get(round.targetId);
      const targetName = targetCountry
        ? getCountryDisplayName(targetCountry)
        : round.targetId;
      const feedback = isPerfect
        ? `Perfect match for ${targetName} (+${roundScore} pts).`
        : `${roundMistakes} ${roundMistakes === 1 ? 'mistake' : 'mistakes'} (${wrongSelectedIds.length} wrong, ${missedIds.length} missed) · +${roundScore} pts.`;

      const nextPuzzle: NeighborsPuzzle = {
        ...puzzle,
        score: nextScore,
        mistakesUsed: nextMistakesUsed,
        roundsCompleted: nextRoundsCompleted,
        perfectRounds: puzzle.perfectRounds + (isPerfect ? 1 : 0),
        status: nextStatus,
        currentRound: checkedRound,
        didYouKnow,
      };

      return {
        puzzle: nextPuzzle,
        valid: isPerfect,
        mistakeMade: roundMistakes > 0,
        feedback,
        status: nextStatus,
        scoreDelta: roundScore,
        didYouKnow,
        summary:
          nextStatus !== 'playing'
            ? {
                modeId: 'neighbors',
                result: nextStatus,
                score: nextScore,
                mistakesUsed: nextMistakesUsed,
                mistakesAllowed: nextPuzzle.mistakesAllowed,
                didYouKnow: didYouKnow ?? '',
              }
            : undefined,
      };
    },
  };
