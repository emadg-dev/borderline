import {
  COUNTRIES_BY_ID,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import type {Country, Difficulty, PairsCardFace} from '../../types/game';
import {buildCountryFact} from '../facts';
import {recordMistake} from '../lives';
import {SMALL_HARD_COUNTRY_IDS} from '../locate';
import type {SeededRng} from '../rng';
import type {
  BasePuzzle,
  CheckResult,
  ModeConfig,
  ModeDefinition,
} from '../types';

export const PAIRS_PAIR_COUNT = 6;
export const PAIRS_CARD_COUNT = PAIRS_PAIR_COUNT * 2;
export const PAIRS_MISMATCH_DELAY_MS = 700;

export interface PairsCard {
  cardId: string;
  countryId: string;
  kind: 'map' | 'pair';
}

export interface PairsPuzzle extends BasePuzzle {
  modeId: 'pairs';
  difficulty: Difficulty;
  cardFace: PairsCardFace;
  cards: PairsCard[];
  pairCountryIds: string[];
  flippedCardIds: string[];
  matchedCountryIds: string[];
  pendingMismatch: boolean;
  lastMismatchCardIds: string[];
  attempts: number;
}

export type PairsAction =
  | {type: 'flip'; cardId: string}
  | {type: 'resolveMismatch'};

export function getEligiblePairsCountries(
  poolCountries: readonly Country[]
): Country[] {
  return poolCountries.filter((c) => !SMALL_HARD_COUNTRY_IDS.has(c.id));
}

export function canCreatePairsPuzzle(
  poolCountries: readonly Country[]
): boolean {
  return getEligiblePairsCountries(poolCountries).length >= PAIRS_PAIR_COUNT;
}

function selectPairCountries(
  poolCountries: readonly Country[],
  difficulty: Difficulty,
  rng: SeededRng
): Country[] {
  if (poolCountries.length <= PAIRS_PAIR_COUNT) {
    return rng.shuffle(poolCountries);
  }

  if (difficulty === 'easy') {
    const byPopDesc = [...poolCountries].sort((a, b) => b.pop - a.pop);
    const slice = byPopDesc.slice(
      0,
      Math.min(byPopDesc.length, Math.max(PAIRS_PAIR_COUNT * 2, Math.ceil(byPopDesc.length * 0.55)))
    );
    return rng.shuffle(slice).slice(0, PAIRS_PAIR_COUNT);
  }

  if (difficulty === 'hard') {
    const byPopAsc = [...poolCountries].sort((a, b) => a.pop - b.pop);
    const slice = byPopAsc.slice(
      0,
      Math.min(byPopAsc.length, Math.max(PAIRS_PAIR_COUNT * 2, Math.ceil(byPopAsc.length * 0.55)))
    );
    return rng.shuffle(slice).slice(0, PAIRS_PAIR_COUNT);
  }

  return rng.shuffle(poolCountries).slice(0, PAIRS_PAIR_COUNT);
}

export function computePairsWinBonus(mistakesUsed: number): number {
  const perfectBonus = mistakesUsed === 0 ? 50 : 0;
  return Math.max(0, 100 - mistakesUsed * 15 + perfectBonus);
}

export const PAIRS_MODE: ModeDefinition<PairsPuzzle, PairsAction> = {
  id: 'pairs',
  title: 'Pairs',
  description: 'Match six country maps to their flags, names, or capitals.',
  glyph: 'pairs',
  capabilities: {
    ruleSelection: 'none',
    lives: true,
    undo: 'none',
    usesMergeSettings: false,
    hintStyle: 'none',
    daily: true,
  },

  create(config: ModeConfig, rng: SeededRng): PairsPuzzle {
    const poolCountries = getPoolCountriesForSelection(
      config.selectedContinents,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const eligibleCountries = getEligiblePairsCountries(poolCountries);
    const chosenCountries = selectPairCountries(
      eligibleCountries,
      config.difficulty,
      rng
    );
    const pairCountryIds = chosenCountries.map((c) => c.id);

    const rawCards: PairsCard[] = [];
    for (const country of chosenCountries) {
      rawCards.push({
        cardId: `${country.id}:map`,
        countryId: country.id,
        kind: 'map',
      });
      rawCards.push({
        cardId: `${country.id}:pair`,
        countryId: country.id,
        kind: 'pair',
      });
    }

    const cards = rng.shuffle(rawCards);

    return {
      modeId: 'pairs',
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
      difficulty: config.difficulty,
      cardFace: config.pairsCardFace ?? 'name',
      cards,
      pairCountryIds,
      flippedCardIds: [],
      matchedCountryIds: [],
      pendingMismatch: false,
      lastMismatchCardIds: [],
      attempts: 0,
    };
  },

  validate(puzzle: PairsPuzzle): boolean {
    const eligibleCount = puzzle.poolCountryIds.filter(
      (id) => !SMALL_HARD_COUNTRY_IDS.has(id)
    ).length;
    return (
      eligibleCount >= PAIRS_PAIR_COUNT &&
      puzzle.pairCountryIds.length === PAIRS_PAIR_COUNT &&
      puzzle.pairCountryIds.every((id) => !SMALL_HARD_COUNTRY_IDS.has(id)) &&
      puzzle.cards.length === PAIRS_CARD_COUNT
    );
  },

  validatePool(config: ModeConfig) {
    const nonOceania = config.selectedContinents.filter((c) => c !== 'Oceania');
    const pool = getPoolCountriesForSelection(
      nonOceania,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    if (!canCreatePairsPuzzle(pool)) {
      return {
        ok: false,
        reason:
          'Select at least 6 non-microstate countries in your chosen continents to play Pairs.',
        suggestion: 'Add another continent.',
      };
    }
    return {ok: true};
  },

  check(puzzle: PairsPuzzle, action: PairsAction): CheckResult<PairsPuzzle> {
    if (puzzle.status !== 'playing') {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: puzzle.status,
        scoreDelta: 0,
      };
    }

    if (action.type === 'resolveMismatch') {
      if (!puzzle.pendingMismatch) {
        return {
          puzzle,
          valid: false,
          mistakeMade: false,
          status: 'playing',
          scoreDelta: 0,
        };
      }
      return {
        puzzle: {
          ...puzzle,
          flippedCardIds: [],
          pendingMismatch: false,
          lastMismatchCardIds: [],
        },
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    // action.type === 'flip'
    if (puzzle.pendingMismatch) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const card = puzzle.cards.find((c) => c.cardId === action.cardId);
    if (
      !card ||
      puzzle.matchedCountryIds.includes(card.countryId) ||
      puzzle.flippedCardIds.includes(card.cardId)
    ) {
      return {
        puzzle,
        valid: false,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    if (puzzle.flippedCardIds.length === 0) {
      return {
        puzzle: {
          ...puzzle,
          flippedCardIds: [card.cardId],
          lastMismatchCardIds: [],
        },
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const firstCardId = puzzle.flippedCardIds[0];
    const firstCard = puzzle.cards.find((c) => c.cardId === firstCardId);
    if (!firstCard) {
      return {
        puzzle: {
          ...puzzle,
          flippedCardIds: [card.cardId],
        },
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const nextAttempts = puzzle.attempts + 1;

    if (firstCard.countryId === card.countryId) {
      const nextMatched = [...puzzle.matchedCountryIds, card.countryId];
      const won = nextMatched.length >= PAIRS_PAIR_COUNT;
      const winBonus = won ? computePairsWinBonus(puzzle.mistakesUsed) : 0;
      const scoreDelta = 25 + winBonus;
      const nextScore = puzzle.score + scoreDelta;
      const nextStatus: PairsPuzzle['status'] = won ? 'won' : 'playing';
      const didYouKnow = won ? buildCountryFact(card.countryId) : undefined;

      const matchedCountry = COUNTRIES_BY_ID.get(card.countryId);
      const countryName = matchedCountry
        ? getCountryDisplayName(matchedCountry)
        : card.countryId;

      const nextPuzzle: PairsPuzzle = {
        ...puzzle,
        matchedCountryIds: nextMatched,
        flippedCardIds: [],
        pendingMismatch: false,
        lastMismatchCardIds: [],
        attempts: nextAttempts,
        score: nextScore,
        status: nextStatus,
        didYouKnow,
      };

      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: won
          ? `All 6 pairs matched! Final match: ${countryName}.`
          : `Matched ${countryName} (+${scoreDelta} pts).`,
        status: nextStatus,
        scoreDelta,
        didYouKnow,
        summary: won
          ? {
              modeId: 'pairs',
              result: 'won',
              score: nextScore,
              mistakesUsed: nextPuzzle.mistakesUsed,
              mistakesAllowed: nextPuzzle.mistakesAllowed,
              didYouKnow: didYouKnow ?? '',
            }
          : undefined,
      };
    }

    // Mismatch
    const outcome = recordMistake(puzzle.mistakesUsed, puzzle.mistakesAllowed);
    const nextStatus: PairsPuzzle['status'] = outcome.outOfLives
      ? 'lost'
      : 'playing';
    const didYouKnow = outcome.outOfLives
      ? buildCountryFact(card.countryId)
      : undefined;

    const firstCountry = COUNTRIES_BY_ID.get(firstCard.countryId);
    const secondCountry = COUNTRIES_BY_ID.get(card.countryId);
    const firstName = firstCountry
      ? getCountryDisplayName(firstCountry)
      : firstCard.countryId;
    const secondName = secondCountry
      ? getCountryDisplayName(secondCountry)
      : card.countryId;

    const nextPuzzle: PairsPuzzle = {
      ...puzzle,
      mistakesUsed: outcome.mistakesUsed,
      flippedCardIds: [firstCard.cardId, card.cardId],
      pendingMismatch: !outcome.outOfLives,
      lastMismatchCardIds: [firstCard.cardId, card.cardId],
      attempts: nextAttempts,
      status: nextStatus,
      didYouKnow,
    };

    return {
      puzzle: nextPuzzle,
      valid: false,
      mistakeMade: true,
      feedback: `${firstName} and ${secondName} do not match.`,
      status: nextStatus,
      scoreDelta: 0,
      didYouKnow,
      summary: outcome.outOfLives
        ? {
            modeId: 'pairs',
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
