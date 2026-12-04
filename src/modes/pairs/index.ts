import {
  COUNTRIES_BY_ID,
  getCountryDisplayName,
} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import type {Country, Difficulty, PairsCardFeature} from '../../types/game';
import {buildCountryFact} from '../facts';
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
export const PAIRS_FEATURE_OPTIONS: readonly {value: PairsCardFeature; label: string}[] = [
  {value: 'map', label: 'Map'},
  {value: 'name', label: 'Name'},
  {value: 'flag', label: 'Flag'},
  {value: 'capital', label: 'Capital'},
];

export interface PairsCard {
  cardId: string;
  countryId: string;
  kind: 'first' | 'second';
  feature: PairsCardFeature;
}

export interface PairsPuzzle extends BasePuzzle {
  modeId: 'pairs';
  difficulty: Difficulty;
  cardFeatures: [PairsCardFeature, PairsCardFeature];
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

export function normalizePairsFeatures(
  features?: readonly PairsCardFeature[]
): [PairsCardFeature, PairsCardFeature] {
  const valid = (features ?? []).filter((feature): feature is PairsCardFeature =>
    PAIRS_FEATURE_OPTIONS.some((option) => option.value === feature)
  );
  const unique = [...new Set(valid)];
  if (unique.length >= 2) return [unique[0], unique[1]];
  if (unique.length === 1) {
    const fallback = PAIRS_FEATURE_OPTIONS.find((option) => option.value !== unique[0])!.value;
    return [unique[0], fallback];
  }
  return ['map', 'name'];
}

export function getEligiblePairsCountries(
  poolCountries: readonly Country[],
  hasMapFace = true
): Country[] {
  return hasMapFace
    ? poolCountries.filter((country) => !SMALL_HARD_COUNTRY_IDS.has(country.id))
    : [...poolCountries];
}

export function canCreatePairsPuzzle(poolCountries: readonly Country[]): boolean {
  return getEligiblePairsCountries(poolCountries).length >= PAIRS_PAIR_COUNT;
}

function selectPairCountries(
  poolCountries: readonly Country[],
  difficulty: Difficulty,
  rng: SeededRng
): Country[] {
  if (poolCountries.length <= PAIRS_PAIR_COUNT) return rng.shuffle(poolCountries);
  if (difficulty === 'easy') {
    const sorted = [...poolCountries].sort((a, b) => b.pop - a.pop);
    const slice = sorted.slice(0, Math.max(PAIRS_PAIR_COUNT * 2, Math.ceil(sorted.length * 0.55)));
    return rng.shuffle(slice).slice(0, PAIRS_PAIR_COUNT);
  }
  if (difficulty === 'hard') {
    const sorted = [...poolCountries].sort((a, b) => a.pop - b.pop);
    const slice = sorted.slice(0, Math.max(PAIRS_PAIR_COUNT * 2, Math.ceil(sorted.length * 0.55)));
    return rng.shuffle(slice).slice(0, PAIRS_PAIR_COUNT);
  }
  return rng.shuffle(poolCountries).slice(0, PAIRS_PAIR_COUNT);
}

export const PAIRS_MODE: ModeDefinition<PairsPuzzle, PairsAction> = {
  id: 'pairs',
  title: 'Pairs',
  description: 'Match two different country features: maps, names, flags, and capitals.',
  glyph: 'pairs',
  capabilities: {
    ruleSelection: 'none',
    lives: false,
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
    const cardFeatures = normalizePairsFeatures(config.pairsCardFeatures);
    const chosenCountries = selectPairCountries(
      getEligiblePairsCountries(poolCountries, cardFeatures.includes('map')),
      config.difficulty,
      rng
    );
    const pairCountryIds = chosenCountries.map((country) => country.id);
    const rawCards: PairsCard[] = [];
    for (const country of chosenCountries) {
      rawCards.push({
        cardId: `${country.id}:first`,
        countryId: country.id,
        kind: 'first',
        feature: cardFeatures[0],
      });
      rawCards.push({
        cardId: `${country.id}:second`,
        countryId: country.id,
        kind: 'second',
        feature: cardFeatures[1],
      });
    }

    return {
      modeId: 'pairs',
      seed: rng.seed,
      ruleId: config.ruleId,
      ruleSettings: config.ruleSettings,
      selectedContinents: config.selectedContinents,
      poolCountryIds: poolCountries.map((country) => country.id).sort(),
      status: 'playing',
      score: 0,
      mistakesUsed: 0,
      mistakesAllowed: 'unlimited',
      hintsUsed: 0,
      difficulty: config.difficulty,
      cardFeatures,
      cards: rng.shuffle(rawCards),
      pairCountryIds,
      flippedCardIds: [],
      matchedCountryIds: [],
      pendingMismatch: false,
      lastMismatchCardIds: [],
      attempts: 0,
    };
  },

  validate(puzzle: PairsPuzzle): boolean {
    const eligibleCount = puzzle.cardFeatures.includes('map')
      ? puzzle.poolCountryIds.filter((id) => !SMALL_HARD_COUNTRY_IDS.has(id)).length
      : puzzle.poolCountryIds.length;
    return (
      eligibleCount >= PAIRS_PAIR_COUNT &&
      puzzle.pairCountryIds.length === PAIRS_PAIR_COUNT &&
      (!puzzle.cardFeatures.includes('map') || puzzle.pairCountryIds.every((id) => !SMALL_HARD_COUNTRY_IDS.has(id))) &&
      puzzle.cards.length === PAIRS_CARD_COUNT &&
      puzzle.cardFeatures.length === 2 &&
      puzzle.cardFeatures[0] !== puzzle.cardFeatures[1] &&
      puzzle.cards.every((card) =>
        puzzle.cardFeatures.includes(card.feature)
      )
    );
  },

  validatePool(config: ModeConfig) {
    const nonOceania = config.selectedContinents.filter((continent) => continent !== 'Oceania');
    const pool = getPoolCountriesForSelection(
      nonOceania,
      config.allowedCountryIds,
      config.excludedCountryIds
    );
    const hasMapFace = normalizePairsFeatures(config.pairsCardFeatures).includes('map');
    if (!canCreatePairsPuzzle(getEligiblePairsCountries(pool, hasMapFace))) {
      return {
        ok: false,
        reason: 'Select at least 6 non-microstate countries in your chosen continents to play Pairs.',
        suggestion: 'Add another continent.',
      };
    }
    return {ok: true};
  },

  check(puzzle: PairsPuzzle, action: PairsAction): CheckResult<PairsPuzzle> {
    if (puzzle.status !== 'playing') {
      return {puzzle, valid: false, mistakeMade: false, status: puzzle.status, scoreDelta: 0};
    }

    if (action.type === 'resolveMismatch') {
      if (!puzzle.pendingMismatch) {
        return {puzzle, valid: false, mistakeMade: false, status: 'playing', scoreDelta: 0};
      }
      return {
        puzzle: {...puzzle, flippedCardIds: [], pendingMismatch: false, lastMismatchCardIds: []},
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    if (puzzle.pendingMismatch) {
      return {puzzle, valid: false, mistakeMade: false, status: 'playing', scoreDelta: 0};
    }

    const card = puzzle.cards.find((item) => item.cardId === action.cardId);
    if (!card || puzzle.matchedCountryIds.includes(card.countryId) || puzzle.flippedCardIds.includes(card.cardId)) {
      return {puzzle, valid: false, mistakeMade: false, status: 'playing', scoreDelta: 0};
    }

    if (puzzle.flippedCardIds.length === 0) {
      return {
        puzzle: {...puzzle, flippedCardIds: [card.cardId], lastMismatchCardIds: []},
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const firstCard = puzzle.cards.find((item) => item.cardId === puzzle.flippedCardIds[0]);
    if (!firstCard) {
      return {
        puzzle: {...puzzle, flippedCardIds: [card.cardId]},
        valid: true,
        mistakeMade: false,
        status: 'playing',
        scoreDelta: 0,
      };
    }

    const nextAttempts = puzzle.attempts + 1;
    if (firstCard.countryId === card.countryId) {
      const matchedCountryIds = [...puzzle.matchedCountryIds, card.countryId];
      const won = matchedCountryIds.length === PAIRS_PAIR_COUNT;
      const scoreDelta = 25;
      const score = puzzle.score + scoreDelta;
      const didYouKnow = won ? buildCountryFact(card.countryId) : undefined;
      const nextPuzzle: PairsPuzzle = {
        ...puzzle,
        matchedCountryIds,
        flippedCardIds: [],
        pendingMismatch: false,
        lastMismatchCardIds: [],
        attempts: nextAttempts,
        score,
        status: won ? 'won' : 'playing',
        didYouKnow,
      };
      const country = COUNTRIES_BY_ID.get(card.countryId);
      const countryName = country ? getCountryDisplayName(country) : card.countryId;
      return {
        puzzle: nextPuzzle,
        valid: true,
        mistakeMade: false,
        feedback: won ? 'All 6 pairs matched!' : `Matched ${countryName} (+25 pts).`,
        status: nextPuzzle.status,
        scoreDelta,
        didYouKnow,
        summary: won ? {
          modeId: 'pairs',
          result: 'won',
          score,
          mistakesUsed: 0,
          mistakesAllowed: 'unlimited',
          didYouKnow: didYouKnow ?? '',
        } : undefined,
      };
    }

    const firstCountry = COUNTRIES_BY_ID.get(firstCard.countryId);
    const secondCountry = COUNTRIES_BY_ID.get(card.countryId);
    const firstName = firstCountry ? getCountryDisplayName(firstCountry) : firstCard.countryId;
    const secondName = secondCountry ? getCountryDisplayName(secondCountry) : card.countryId;
    const nextPuzzle: PairsPuzzle = {
      ...puzzle,
      mistakesUsed: 0,
      flippedCardIds: [firstCard.cardId, card.cardId],
      pendingMismatch: true,
      lastMismatchCardIds: [firstCard.cardId, card.cardId],
      attempts: nextAttempts,
    };
    return {
      puzzle: nextPuzzle,
      valid: false,
      mistakeMade: false,
      feedback: `${firstName} and ${secondName} do not match. Try again.`,
      status: 'playing',
      scoreDelta: 0,
    };
  },
};
