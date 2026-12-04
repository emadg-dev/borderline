import {
  COUNTRIES,
  COUNTRIES_BY_ID,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {filterCountriesWithConnections, getCountryConnectionNeighbors} from '../../data/connections';
import {compatible} from '../../rules';
import type {Country, Difficulty, RuleSettings} from '../../types/game';
import {buildCountryBordersFact} from '../facts';
import {isOutOfLives} from '../lives';
import {createSeededRng, type SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export const NEIGHBORS_MAX_ROUNDS = 10;
export const NEIGHBORS_EASY_MED_MAX_NEIGHBORS = 8;
export const NEIGHBORS_MIN_CHIPS = 12;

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

export function getFullDatasetLandNeighbors(
  targetId: string,
  ruleSettings: RuleSettings
): string[] {
  const target = COUNTRIES_BY_ID.get(targetId);
  if (!target) return [];
  const ids: string[] = [];
  for (const country of COUNTRIES) {
    if (country.id === targetId) continue;
    if (compatible(target, country, 'land_border', ruleSettings)) {
      ids.push(country.id);
    }
  }
  return ids;
}

function buildRound(
  targetId: string,
  roundNumber: number,
  poolCountries: readonly Country[],
  trueNeighborIds: readonly string[],
  ruleSettings: RuleSettings,
  rng: SeededRng
): NeighborsRound {
  const trueSet = new Set(trueNeighborIds);
  const poolIdSet = new Set(poolCountries.map((c) => c.id));
  const desiredCount = Math.max(NEIGHBORS_MIN_CHIPS, trueNeighborIds.length + 4);
  const gridSize = Math.min(desiredCount, Math.max(0, COUNTRIES.length - 1));

  const chosenTrue = [...trueNeighborIds];
  const neededDecoys = Math.max(0, gridSize - chosenTrue.length);

  // Decoys come from the selected continents first, then random from the whole dataset.
  const selectedContinentDecoys = rng.shuffle(
    poolCountries.filter((c) => c.id !== targetId && !trueSet.has(c.id))
  );
  const globalFallbackDecoys = rng.shuffle(
    COUNTRIES.filter(
      (c) => !poolIdSet.has(c.id) && c.id !== targetId && !trueSet.has(c.id) && getCountryConnectionNeighbors(c.id, ruleSettings.connectionLevel ?? 'land').length > 0
    )
  );

  const chosenDecoys = [...selectedContinentDecoys, ...globalFallbackDecoys]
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
  difficulty: Difficulty = 'medium',
  ruleSettings?: RuleSettings
): boolean {
  if (poolCountries.length < 2) return false;
  const settings = ruleSettings ?? {
    minSharedColors: 2,
    useCurrencyFamilies: false,
    activeOrganizations: [],
  };
  const connectedPool = filterCountriesWithConnections(poolCountries, settings.connectionLevel ?? 'land');
  return connectedPool.some((country) => {
    const neighborCount = getFullDatasetLandNeighbors(country.id, settings).length;
    if (neighborCount < 1) return false;
    return difficulty === 'hard' || neighborCount <= NEIGHBORS_EASY_MED_MAX_NEIGHBORS;
  });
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
    description: 'Select every connected neighbor of each target country.',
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
      const selectedPool = getPoolCountriesForSelection(
        config.selectedContinents,
        config.allowedCountryIds,
        config.excludedCountryIds
      );
      const poolCountries = filterCountriesWithConnections(selectedPool, config.ruleSettings.connectionLevel ?? 'land');

      const eligibleIds = poolCountries
        .filter((country) => {
          const count = getFullDatasetLandNeighbors(
            country.id,
            config.ruleSettings
          ).length;
          if (count < 1) return false;
          return (
            config.difficulty === 'hard' ||
            count <= NEIGHBORS_EASY_MED_MAX_NEIGHBORS
          );
        })
        .map((c) => c.id);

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
            getFullDatasetLandNeighbors(firstTargetId, config.ruleSettings),
            config.ruleSettings,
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
        ruleId: 'land_border',
        ruleSettings: config.ruleSettings,
        selectedContinents: config.selectedContinents,
        poolCountryIds: poolCountries.map((c) => c.id).sort(),
        status: 'playing',
        score: 0,
        mistakesUsed: 0,
        mistakesAllowed: config.mistakesAllowed,
        hintsUsed: 0,
        difficulty: config.difficulty,
        showCount: false,
        totalRounds,
        roundOrder,
        roundsCompleted: 0,
        perfectRounds: 0,
        currentRound: firstRound,
      };
    },

    validate(puzzle: NeighborsPuzzle): boolean {
      const round = puzzle.currentRound;
      const targetNeighbors = getFullDatasetLandNeighbors(round.targetId, puzzle.ruleSettings);
      const correctSet = new Set(round.correctIds);
      const candidateSet = new Set(round.candidateIds);
      const poolCountries = puzzle.poolCountryIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((country): country is Country => Boolean(country));
      return (
        puzzle.ruleId === 'land_border' &&
        puzzle.poolCountryIds.length >= 2 &&
        poolCountries.length === puzzle.poolCountryIds.length &&
        filterCountriesWithConnections(poolCountries, puzzle.ruleSettings.connectionLevel ?? 'land').length === poolCountries.length &&
        puzzle.totalRounds >= 1 &&
        puzzle.roundOrder.length >= 1 &&
        puzzle.roundOrder.includes(round.targetId) &&
        Boolean(round.targetId) &&
        targetNeighbors.length > 0 &&
        correctSet.size === round.correctIds.length &&
        targetNeighbors.length === round.correctIds.length &&
        targetNeighbors.every((id) => correctSet.has(id)) &&
        candidateSet.size === round.candidateIds.length &&
        round.correctIds.every((id) => candidateSet.has(id)) &&
        round.candidateIds.length >=
          Math.max(NEIGHBORS_MIN_CHIPS, round.correctIds.length + 4) &&
        round.correctIds.length >= 1 &&
        (puzzle.difficulty === 'hard' ||
          round.correctIds.length <= NEIGHBORS_EASY_MED_MAX_NEIGHBORS)
      );
    },

    validatePool(config: ModeConfig) {
      const nonOceania = config.selectedContinents.filter(
        (c) => c !== 'Oceania'
      );
      const pool = getPoolCountriesForSelection(
        nonOceania,
        config.allowedCountryIds,
        config.excludedCountryIds
      );
      if (
        !canCreateNeighborsPuzzle(
          pool,
          config.difficulty,
          config.ruleSettings
        )
      ) {
        return {
          ok: false,
          reason: `No eligible country with land borders exists for ${config.difficulty} difficulty in this selection.`,
          suggestion: 'Try another difficulty or add another continent.',
        };
      }
      return {ok: true};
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
        const nextRound = buildRound(
          nextTargetId,
          nextRoundNumber,
          poolCountries,
          getFullDatasetLandNeighbors(nextTargetId, puzzle.ruleSettings),
          puzzle.ruleSettings,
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
      const lifeCost = isPerfect ? 0 : 1;
      const roundScore =
        correctSelectedIds.length * 10 + (isPerfect ? 25 : 0);

      const nextMistakesUsed = puzzle.mistakesUsed + lifeCost;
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
        ? `Perfect! Found all ${round.correctIds.length} ${round.correctIds.length === 1 ? 'neighbor' : 'neighbors'} of ${targetName} (+${roundScore} pts).`
        : `${correctSelectedIds.length} of ${round.correctIds.length} ${round.correctIds.length === 1 ? 'neighbor' : 'neighbors'} found (${wrongSelectedIds.length} wrong, ${missedIds.length} missed) · +${roundScore} pts.`;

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
        mistakeMade: lifeCost > 0,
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
