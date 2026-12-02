import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {DEFAULT_RULE_SETTINGS, compatible} from '../../rules';
import {createValidatedPuzzle, getModeById} from '../index';
import {NEIGHBORS_MODE} from '../neighbors';
import type {ModeConfig} from '../types';

const CONFIG: ModeConfig = {
  selectedContinents: ['Europe'],
  ruleId: 'land_border',
  ruleSettings: DEFAULT_RULE_SETTINGS,
  mistakesAllowed: 3,
  difficulty: 'medium',
  neighborsShowCount: false,
};

describe('Neighbors mode', () => {
  it('registers Neighbors and builds 12-chip candidates with valid true neighbors and non-neighbor decoys', () => {
    expect(getModeById('neighbors')).toBe(NEIGHBORS_MODE);

    const {puzzle, valid} = createValidatedPuzzle(
      NEIGHBORS_MODE,
      CONFIG,
      'NEIGHBORS42'
    );
    expect(valid).toBe(true);
    expect(puzzle.totalRounds).toBe(10);
    expect(puzzle.currentRound.candidateIds).toHaveLength(12);
    expect(puzzle.currentRound.correctIds.length).toBeGreaterThanOrEqual(1);
    expect(puzzle.currentRound.correctIds.length).toBeLessThanOrEqual(8);

    const target = COUNTRIES_BY_ID.get(puzzle.currentRound.targetId)!;
    const correctSet = new Set(puzzle.currentRound.correctIds);

    for (const candId of puzzle.currentRound.candidateIds) {
      const cand = COUNTRIES_BY_ID.get(candId)!;
      const isCompat = compatible(
        target,
        cand,
        puzzle.ruleId,
        puzzle.ruleSettings
      );
      expect(isCompat).toBe(correctSet.has(candId));
    }
  });

  it('scores +10 per correct chip plus +25 bonus on perfect rounds and counts wrong/missed as mistakes', () => {
    const {puzzle} = createValidatedPuzzle(
      NEIGHBORS_MODE,
      {...CONFIG, mistakesAllowed: 5},
      'NEIGHBORS_SCORE'
    );

    let current = puzzle;
    for (const id of current.currentRound.correctIds) {
      current = NEIGHBORS_MODE.check(current, {type: 'toggle', countryId: id})
        .puzzle;
    }

    const perfectRes = NEIGHBORS_MODE.check(current, {type: 'check'});
    expect(perfectRes.mistakeMade).toBe(false);
    expect(perfectRes.scoreDelta).toBe(
      current.currentRound.correctIds.length * 10 + 25
    );
    expect(perfectRes.puzzle.mistakesUsed).toBe(0);

    // Next round: select one wrong decoy and miss all true neighbors
    const r2 = NEIGHBORS_MODE.check(perfectRes.puzzle, {type: 'nextRound'}).puzzle;
    const decoyId = r2.currentRound.candidateIds.find(
      (id) => !r2.currentRound.correctIds.includes(id)
    )!;
    const toggled = NEIGHBORS_MODE.check(r2, {
      type: 'toggle',
      countryId: decoyId,
    }).puzzle;
    const checkR2 = NEIGHBORS_MODE.check(toggled, {type: 'check'});

    const expectedMistakes = 1 + r2.currentRound.correctIds.length;
    expect(checkR2.mistakeMade).toBe(true);
    expect(checkR2.puzzle.mistakesUsed).toBe(expectedMistakes);
    expect(checkR2.puzzle.currentRound.wrongSelectedIds).toEqual([decoyId]);
    expect(checkR2.puzzle.currentRound.missedIds).toEqual(
      r2.currentRound.correctIds
    );
  });

  it('wins after completing all 10 rounds while lives remain', () => {
    const {puzzle} = createValidatedPuzzle(
      NEIGHBORS_MODE,
      {...CONFIG, mistakesAllowed: 'unlimited'},
      'NEIGHBORS_10'
    );

    let current = puzzle;
    for (let r = 1; r <= current.totalRounds; r++) {
      for (const id of current.currentRound.correctIds) {
        current = NEIGHBORS_MODE.check(current, {
          type: 'toggle',
          countryId: id,
        }).puzzle;
      }
      const checked = NEIGHBORS_MODE.check(current, {type: 'check'});
      current = checked.puzzle;
      if (r < current.totalRounds) {
        current = NEIGHBORS_MODE.check(current, {type: 'nextRound'}).puzzle;
      }
    }

    expect(current.status).toBe('won');
    expect(current.roundsCompleted).toBe(10);
    expect(current.didYouKnow).toBeTruthy();
  });
});
