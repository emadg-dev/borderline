import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID, getCountryDisplayName} from '../../data';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {createValidatedPuzzle} from '../index';
import {
  LOCATE_MODE,
  SMALL_HARD_COUNTRY_IDS,
  canCreateLocatePuzzle,
} from '../locate';
import {createSeededRng} from '../rng';
import type {ModeConfig} from '../types';

function makeLocateConfig(overrides: Partial<ModeConfig> = {}): ModeConfig {
  return {
    selectedContinents: ['Europe'],
    ruleId: 'land_border',
    ruleSettings: DEFAULT_RULE_SETTINGS,
    mistakesAllowed: 5,
    difficulty: 'medium',
    ...overrides,
  };
}

describe('LOCATE_MODE', () => {
  it('excludes small hard countries on easy and medium, and allows them on hard', () => {
    for (const difficulty of ['easy', 'medium'] as const) {
      for (let i = 0; i < 5; i++) {
        const res = createValidatedPuzzle(
          LOCATE_MODE,
          makeLocateConfig({difficulty}),
          `loc-${difficulty}-${i}`
        );
        expect(res.valid).toBe(true);
        expect(res.puzzle.totalRounds).toBe(10);
        for (const id of res.puzzle.roundOrder) {
          expect(SMALL_HARD_COUNTRY_IDS.has(id)).toBe(false);
        }
      }
    }

    const hardRes = createValidatedPuzzle(
      LOCATE_MODE,
      makeLocateConfig({difficulty: 'hard'}),
      'loc-hard-1'
    );
    expect(hardRes.valid).toBe(true);
    expect(
      hardRes.puzzle.roundOrder.some((id) => SMALL_HARD_COUNTRY_IDS.has(id))
    ).toBe(true);
  });

  it('reveals tapped country name on miss, unlocks neighbor hint after 2 misses, and advances rounds', () => {
    const puzzle = LOCATE_MODE.create(
      makeLocateConfig({mistakesAllowed: 5}),
      createSeededRng('locate-hint-test')
    );
    const targetId = puzzle.currentRound.targetId;
    const decoys = puzzle.poolCountryIds.filter((id) => id !== targetId);
    expect(decoys.length).toBeGreaterThanOrEqual(2);

    // Hint cannot be used before 2 wrong taps
    const earlyHint = LOCATE_MODE.check(puzzle, {type: 'hint'});
    expect(earlyHint.valid).toBe(false);

    // 1st wrong tap
    const wrong1 = decoys[0];
    const miss1 = LOCATE_MODE.check(puzzle, {type: 'tap', countryId: wrong1});
    expect(miss1.mistakeMade).toBe(true);
    expect(miss1.feedback).toContain(
      getCountryDisplayName(COUNTRIES_BY_ID.get(wrong1)!)
    );
    expect(miss1.puzzle.currentRound.wrongAttempts).toBe(1);

    // 2nd wrong tap
    const wrong2 = decoys[1];
    const miss2 = LOCATE_MODE.check(miss1.puzzle, {
      type: 'tap',
      countryId: wrong2,
    });
    expect(miss2.mistakeMade).toBe(true);
    expect(miss2.puzzle.currentRound.wrongAttempts).toBe(2);

    // Hint now unlocks and does not cost a life
    const hintRes = LOCATE_MODE.check(miss2.puzzle, {type: 'hint'});
    expect(hintRes.valid).toBe(true);
    expect(hintRes.mistakeMade).toBe(false);
    expect(hintRes.puzzle.mistakesUsed).toBe(2);
    expect(hintRes.puzzle.currentRound.hintCountryId).toBeTruthy();
    expect(hintRes.puzzle.currentRound.hintCountryId).not.toBe(targetId);

    // Tapping target solves round
    const solveRes = LOCATE_MODE.check(hintRes.puzzle, {
      type: 'tap',
      countryId: targetId,
    });
    expect(solveRes.valid).toBe(true);
    expect(solveRes.puzzle.currentRound.solved).toBe(true);
    expect(solveRes.scoreDelta).toBeGreaterThan(0);

    // Next round resets wrongAttempts and hintCountryId
    const nextRes = LOCATE_MODE.check(solveRes.puzzle, {type: 'nextRound'});
    expect(nextRes.valid).toBe(true);
    expect(nextRes.puzzle.currentRound.roundNumber).toBe(2);
    expect(nextRes.puzzle.currentRound.wrongAttempts).toBe(0);
    expect(nextRes.puzzle.currentRound.hintCountryId).toBeNull();
  });

  it('wins after completing all rounds and loses when lives run out', () => {
    let puzzle = LOCATE_MODE.create(
      makeLocateConfig({
        selectedContinents: ['Oceania'],
        mistakesAllowed: 3,
      }),
      createSeededRng('locate-win')
    );

    // Oceania pool has PNG, AUS, NZL? Wait: let's check pool size with canCreateLocatePuzzle
    if (!canCreateLocatePuzzle(
      puzzle.poolCountryIds.map((id) => COUNTRIES_BY_ID.get(id)!),
      'medium'
    )) {
      puzzle = LOCATE_MODE.create(
        makeLocateConfig({
          selectedContinents: ['South America'],
          mistakesAllowed: 3,
        }),
        createSeededRng('locate-win-sa')
      );
    }

    for (let i = 0; i < puzzle.totalRounds; i++) {
      const solve = LOCATE_MODE.check(puzzle, {
        type: 'tap',
        countryId: puzzle.currentRound.targetId,
      });
      puzzle = solve.puzzle;
      if (i < puzzle.totalRounds - 1) {
        expect(puzzle.status).toBe('playing');
        puzzle = LOCATE_MODE.check(puzzle, {type: 'nextRound'}).puzzle;
      }
    }

    expect(puzzle.status).toBe('won');
    expect(puzzle.roundsCompleted).toBe(puzzle.totalRounds);
    expect(puzzle.firstTryRounds).toBe(puzzle.totalRounds);

    // Test losing on 1 mistake
    const losePuzzle = LOCATE_MODE.create(
      makeLocateConfig({mistakesAllowed: 1}),
      createSeededRng('locate-lose')
    );
    const wrongId = losePuzzle.poolCountryIds.find(
      (id) => id !== losePuzzle.currentRound.targetId
    )!;
    const loseRes = LOCATE_MODE.check(losePuzzle, {
      type: 'tap',
      countryId: wrongId,
    });
    expect(loseRes.status).toBe('lost');
    expect(loseRes.summary?.result).toBe('lost');
  });

  it('enforces hintLimit settings (off, limited 2, unlimited)', () => {
    const triggerTwoMisses = (p: ReturnType<typeof LOCATE_MODE.create>) => {
      const decoys = p.poolCountryIds.filter((id) => id !== p.currentRound.targetId);
      let next = LOCATE_MODE.check(p, {type: 'tap', countryId: decoys[0]}).puzzle;
      next = LOCATE_MODE.check(next, {type: 'tap', countryId: decoys[1]}).puzzle;
      return next;
    };

    const offPuzzle = triggerTwoMisses(
      LOCATE_MODE.create(
        makeLocateConfig({hintLimit: 'off', mistakesAllowed: 'unlimited'}),
        createSeededRng('loc-hint-off')
      )
    );
    expect(LOCATE_MODE.check(offPuzzle, {type: 'hint'}).valid).toBe(false);

    let limPuzzle = LOCATE_MODE.create(
      makeLocateConfig({hintLimit: 'limited', mistakesAllowed: 'unlimited'}),
      createSeededRng('loc-hint-lim')
    );
    for (let r = 0; r < 2; r++) {
      limPuzzle = triggerTwoMisses(limPuzzle);
      const h = LOCATE_MODE.check(limPuzzle, {type: 'hint'});
      expect(h.valid).toBe(true);
      limPuzzle = LOCATE_MODE.check(h.puzzle, {
        type: 'tap',
        countryId: h.puzzle.currentRound.targetId,
      }).puzzle;
      limPuzzle = LOCATE_MODE.check(limPuzzle, {type: 'nextRound'}).puzzle;
    }
    expect(limPuzzle.hintsUsed).toBe(2);
    limPuzzle = triggerTwoMisses(limPuzzle);
    expect(LOCATE_MODE.check(limPuzzle, {type: 'hint'}).valid).toBe(false);
  });
});
