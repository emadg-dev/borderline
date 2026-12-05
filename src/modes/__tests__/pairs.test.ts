import {describe, expect, it} from 'vitest';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {createValidatedPuzzle} from '../index';
import {
  PAIRS_CARD_COUNT,
  PAIRS_MODE,
  PAIRS_PAIR_COUNT,
  canCreatePairsPuzzle,
} from '../pairs';
import {createSeededRng} from '../rng';
import type {ModeConfig} from '../types';

function makePairsConfig(overrides: Partial<ModeConfig> = {}): ModeConfig {
  return {
    selectedContinents: ['Europe'],
    ruleId: 'land_border',
    ruleSettings: DEFAULT_RULE_SETTINGS,
    mistakesAllowed: 3,
    difficulty: 'medium',
    pairsCardFeatures: ['map', 'name'],
    ...overrides,
  };
}

describe('PAIRS_MODE', () => {
  it('generates 12 cards (6 map+pair pairs) and requires >= 6 countries', () => {
    const australiaPool = getPoolCountriesForSelection(['Australia']);
    expect(canCreatePairsPuzzle(australiaPool)).toBe(true);

    const res = createValidatedPuzzle(
      PAIRS_MODE,
      makePairsConfig({pairsCardFeatures: ['flag', 'capital']}),
      'pairs-seed-1'
    );
    expect(res.valid).toBe(true);
    expect(res.puzzle.cards).toHaveLength(PAIRS_CARD_COUNT);
    expect(res.puzzle.pairCountryIds).toHaveLength(PAIRS_PAIR_COUNT);
    expect(res.puzzle.cardFeatures).toEqual(['flag', 'capital']);

    for (const countryId of res.puzzle.pairCountryIds) {
      const pairCards = res.puzzle.cards.filter(
        (c) => c.countryId === countryId
      );
      expect(pairCards).toHaveLength(2);
      expect(pairCards.map((c) => c.kind).sort()).toEqual(['first', 'second']);
      expect(pairCards.map((c) => c.feature).sort()).toEqual(['capital', 'flag']);
    }
  });

  it('supports every distinct pair of card features', () => {
    const features = ['map', 'name', 'flag', 'capital'] as const;
    for (let first = 0; first < features.length; first++) {
      for (let second = first + 1; second < features.length; second++) {
        const puzzle = PAIRS_MODE.create(
          makePairsConfig({pairsCardFeatures: [features[first], features[second]]}),
          createSeededRng(`feature-pair-${features[first]}-${features[second]}`)
        );
        expect(puzzle.cardFeatures).toEqual([features[first], features[second]]);
        expect(new Set(puzzle.cards.map((card) => card.feature))).toEqual(new Set([features[first], features[second]]));
      }
    }
  });

  it('clears matching pairs and wins when all 6 pairs are matched', () => {
    let puzzle = PAIRS_MODE.create(
      makePairsConfig(),
      createSeededRng('pairs-win')
    );

    for (const countryId of puzzle.pairCountryIds) {
      const [first, second] = puzzle.cards.filter(
        (c) => c.countryId === countryId
      );
      const r1 = PAIRS_MODE.check(puzzle, {type: 'flip', cardId: first.cardId});
      expect(r1.valid).toBe(true);
      expect(r1.puzzle.flippedCardIds).toEqual([first.cardId]);

      const r2 = PAIRS_MODE.check(r1.puzzle, {
        type: 'flip',
        cardId: second.cardId,
      });
      expect(r2.valid).toBe(true);
      expect(r2.mistakeMade).toBe(false);
      expect(r2.scoreDelta).toBeGreaterThan(0);
      expect(r2.puzzle.matchedCountryIds).toContain(countryId);
      puzzle = r2.puzzle;
    }

    expect(puzzle.status).toBe('won');
    expect(puzzle.matchedCountryIds).toHaveLength(PAIRS_PAIR_COUNT);
    expect(puzzle.didYouKnow).toBeTruthy();
  });

  it('allows unlimited mismatches without consuming lives or ending the game', () => {
    const puzzle = PAIRS_MODE.create(
      makePairsConfig({mistakesAllowed: 1}),
      createSeededRng('pairs-mismatch')
    );
    const cardA = puzzle.cards[0];
    const cardB = puzzle.cards.find((card) => card.countryId !== cardA.countryId)!;

    let current = puzzle;
    for (let attempt = 0; attempt < 12; attempt++) {
      const first = PAIRS_MODE.check(current, {type: 'flip', cardId: cardA.cardId});
      const mismatch = PAIRS_MODE.check(first.puzzle, {type: 'flip', cardId: cardB.cardId});
      expect(mismatch.valid).toBe(false);
      expect(mismatch.mistakeMade).toBe(false);
      expect(mismatch.puzzle.mistakesUsed).toBe(0);
      expect(mismatch.puzzle.mistakesAllowed).toBe('unlimited');
      expect(mismatch.puzzle.status).toBe('playing');
      expect(mismatch.puzzle.pendingMismatch).toBe(true);

      const blocked = PAIRS_MODE.check(mismatch.puzzle, {type: 'flip', cardId: puzzle.cards[2].cardId});
      expect(blocked.valid).toBe(false);
      const resolved = PAIRS_MODE.check(mismatch.puzzle, {type: 'resolveMismatch'});
      expect(resolved.valid).toBe(true);
      current = resolved.puzzle;
    }
  });

  it('excludes tiny countries even on hard difficulty', async () => {
    const {SMALL_HARD_COUNTRY_IDS} = await import('../locate');
    const tinyOnly = getPoolCountriesForSelection(['Europe']).filter((c) =>
      SMALL_HARD_COUNTRY_IDS.has(c.id)
    );
    expect(canCreatePairsPuzzle(tinyOnly)).toBe(false);

    for (let i = 0; i < 6; i++) {
      const {puzzle, valid} = createValidatedPuzzle(
        PAIRS_MODE,
        makePairsConfig({difficulty: 'hard'}),
        `pairs-hard-${i}`
      );
      expect(valid).toBe(true);
      for (const id of puzzle.pairCountryIds) {
        expect(SMALL_HARD_COUNTRY_IDS.has(id)).toBe(false);
      }
    }
  });
});
