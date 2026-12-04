import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {DEFAULT_RULE_SETTINGS, compatible} from '../../rules';
import {createValidatedPuzzle, getModeById} from '../index';
import {
  NEIGHBORS_MODE,
  canCreateNeighborsPuzzle,
  getFullDatasetLandNeighbors,
} from '../neighbors';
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
  it('registers Neighbors and builds max(12, n+4) candidates using full-dataset land borders', () => {
    expect(getModeById('neighbors')).toBe(NEIGHBORS_MODE);

    const {puzzle, valid} = createValidatedPuzzle(
      NEIGHBORS_MODE,
      CONFIG,
      'NEIGHBORS42'
    );
    expect(valid).toBe(true);
    expect(puzzle.ruleId).toBe('land_border');
    expect(puzzle.totalRounds).toBe(10);
    expect(puzzle.currentRound.candidateIds).toHaveLength(
      Math.max(12, puzzle.currentRound.correctIds.length + 4)
    );
    expect(puzzle.currentRound.candidateIds).not.toContain('ISL');
    expect(puzzle.poolCountryIds).not.toContain('ISL');
    expect(puzzle.currentRound.correctIds.length).toBeGreaterThanOrEqual(1);
    expect(puzzle.currentRound.correctIds.length).toBeLessThanOrEqual(8);

    const target = COUNTRIES_BY_ID.get(puzzle.currentRound.targetId)!;
    const correctSet = new Set(puzzle.currentRound.correctIds);
    const fullDatasetNeighbors = getFullDatasetLandNeighbors(
      target.id,
      puzzle.ruleSettings
    );
    expect(new Set(fullDatasetNeighbors)).toEqual(correctSet);

    for (const candId of puzzle.currentRound.candidateIds) {
      const cand = COUNTRIES_BY_ID.get(candId)!;
      const isCompat = compatible(
        target,
        cand,
        'land_border',
        puzzle.ruleSettings
      );
      expect(isCompat).toBe(correctSet.has(candId));
    }
  });

  it('uses fixed links for neighbors and rejects targets with zero connections', () => {
    const fixedSettings = {...DEFAULT_RULE_SETTINGS, connectionLevel: 'fixed' as const};
    expect(getFullDatasetLandNeighbors('GBR', DEFAULT_RULE_SETTINGS)).not.toContain('FRA');
    expect(getFullDatasetLandNeighbors('GBR', fixedSettings)).toContain('FRA');
    const tinyPool = ['GBR', 'FRA'].map((id) => COUNTRIES_BY_ID.get(id)!);
    expect(canCreateNeighborsPuzzle(tinyPool, 'easy', fixedSettings)).toBe(true);
    const {puzzle} = createValidatedPuzzle(NEIGHBORS_MODE, {...CONFIG, ruleSettings: fixedSettings}, 'NEIGHBORS_FIXED');
    expect(NEIGHBORS_MODE.validate!({...puzzle, currentRound: {...puzzle.currentRound, targetId: 'ISL'}})).toBe(false);
  });

  it('costs at most 1 life per check regardless of how many chips are wrong or missed', () => {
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

    // Next round: select two wrong decoys and miss all true neighbors -> still costs only 1 life
    const r2 = NEIGHBORS_MODE.check(perfectRes.puzzle, {type: 'nextRound'}).puzzle;
    const decoys = r2.currentRound.candidateIds.filter(
      (id) => !r2.currentRound.correctIds.includes(id)
    );
    let toggled = NEIGHBORS_MODE.check(r2, {
      type: 'toggle',
      countryId: decoys[0],
    }).puzzle;
    toggled = NEIGHBORS_MODE.check(toggled, {
      type: 'toggle',
      countryId: decoys[1],
    }).puzzle;
    const checkR2 = NEIGHBORS_MODE.check(toggled, {type: 'check'});

    expect(checkR2.mistakeMade).toBe(true);
    expect(checkR2.puzzle.mistakesUsed).toBe(1);
    expect(checkR2.puzzle.currentRound.wrongSelectedIds).toHaveLength(2);
    expect(checkR2.puzzle.currentRound.missedIds).toEqual(
      r2.currentRound.correctIds
    );
  });

  it('restricts countries with > 8 neighbors to hard difficulty and checks pool eligibility', () => {
    const worldPool = getPoolCountriesForSelection([
      'Europe',
      'Asia',
      'Africa',
      'North America',
      'South America',
    ]);
    expect(canCreateNeighborsPuzzle(worldPool, 'easy', DEFAULT_RULE_SETTINGS)).toBe(true);
    expect(canCreateNeighborsPuzzle(worldPool, 'hard', DEFAULT_RULE_SETTINGS)).toBe(true);

    for (const diff of ['easy', 'medium'] as const) {
      const {puzzle} = createValidatedPuzzle(
        NEIGHBORS_MODE,
        {
          ...CONFIG,
          selectedContinents: ['Europe', 'Asia', 'South America'],
          difficulty: diff,
        },
        `NEIGHBORS_CAP_${diff}`
      );
      for (const id of puzzle.roundOrder) {
        const count = getFullDatasetLandNeighbors(id, DEFAULT_RULE_SETTINGS).length;
        expect(count).toBeLessThanOrEqual(8);
      }
    }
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
