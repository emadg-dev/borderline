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
    pairsCardFace: 'name',
    ...overrides,
  };
}

describe('PAIRS_MODE', () => {
  it('generates 12 cards (6 map+pair pairs) and requires >= 6 countries', () => {
    const oceaniaPool = getPoolCountriesForSelection(['Oceania']);
    expect(canCreatePairsPuzzle(oceaniaPool)).toBe(false);

    const res = createValidatedPuzzle(
      PAIRS_MODE,
      makePairsConfig({pairsCardFace: 'capital'}),
      'pairs-seed-1'
    );
    expect(res.valid).toBe(true);
    expect(res.puzzle.cards).toHaveLength(PAIRS_CARD_COUNT);
    expect(res.puzzle.pairCountryIds).toHaveLength(PAIRS_PAIR_COUNT);
    expect(res.puzzle.cardFace).toBe('capital');

    for (const countryId of res.puzzle.pairCountryIds) {
      const pairCards = res.puzzle.cards.filter(
        (c) => c.countryId === countryId
      );
      expect(pairCards).toHaveLength(2);
      expect(pairCards.map((c) => c.kind).sort()).toEqual(['map', 'pair']);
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

  it('marks mismatch pending until resolveMismatch, costs a life, and loses when out of lives', () => {
    const puzzle = PAIRS_MODE.create(
      makePairsConfig({mistakesAllowed: 3}),
      createSeededRng('pairs-mismatch')
    );

    const cardA = puzzle.cards[0];
    const cardB = puzzle.cards.find((c) => c.countryId !== cardA.countryId)!;

    const r1 = PAIRS_MODE.check(puzzle, {type: 'flip', cardId: cardA.cardId});
    const r2 = PAIRS_MODE.check(r1.puzzle, {type: 'flip', cardId: cardB.cardId});
    expect(r2.valid).toBe(false);
    expect(r2.mistakeMade).toBe(true);
    expect(r2.puzzle.mistakesUsed).toBe(1);
    expect(r2.puzzle.pendingMismatch).toBe(true);

    // Locked while mismatch is pending
    const anotherCard = puzzle.cards.find(
      (c) => c.cardId !== cardA.cardId && c.cardId !== cardB.cardId
    )!;
    const blocked = PAIRS_MODE.check(r2.puzzle, {
      type: 'flip',
      cardId: anotherCard.cardId,
    });
    expect(blocked.valid).toBe(false);

    // Resolving mismatch flips cards back
    const resolved = PAIRS_MODE.check(r2.puzzle, {type: 'resolveMismatch'});
    expect(resolved.valid).toBe(true);
    expect(resolved.puzzle.pendingMismatch).toBe(false);
    expect(resolved.puzzle.flippedCardIds).toEqual([]);

    // Second mistake
    const r3 = PAIRS_MODE.check(resolved.puzzle, {
      type: 'flip',
      cardId: cardA.cardId,
    });
    const r4 = PAIRS_MODE.check(r3.puzzle, {
      type: 'flip',
      cardId: cardB.cardId,
    });
    expect(r4.puzzle.mistakesUsed).toBe(2);
    expect(r4.status).toBe('playing');
    const resolved2 = PAIRS_MODE.check(r4.puzzle, {type: 'resolveMismatch'}).puzzle;

    // Third mistake -> out of lives
    const r5 = PAIRS_MODE.check(resolved2, {
      type: 'flip',
      cardId: cardA.cardId,
    });
    const r6 = PAIRS_MODE.check(r5.puzzle, {
      type: 'flip',
      cardId: cardB.cardId,
    });
    expect(r6.status).toBe('lost');
    expect(r6.summary?.result).toBe('lost');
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
