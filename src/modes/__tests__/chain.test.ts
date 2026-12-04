import {describe, expect, it} from 'vitest';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {CHAIN_MODE, computeChainScore} from '../chain';
import {
  createSeededRng,
  createValidatedPuzzle,
  getModeById,
} from '../index';
import type {ModeConfig} from '../types';

const EUROPE_CONFIG: ModeConfig = {
  selectedContinents: ['Europe'],
  ruleId: 'land_border',
  ruleSettings: DEFAULT_RULE_SETTINGS,
  mistakesAllowed: 3,
  difficulty: 'easy',
  hintLimit: 'limited',
  chainFreeUndo: true,
};

describe('Chain mode', () => {
  it('registers Chain mode and generates validated puzzles matching difficulty bands', () => {
    expect(getModeById('chain')).toBe(CHAIN_MODE);

    const easyRes = createValidatedPuzzle(CHAIN_MODE, {
      ...EUROPE_CONFIG,
      difficulty: 'easy',
    }, 'CHAIN_EASY');
    expect(easyRes.valid).toBe(true);
    expect(easyRes.puzzle.shortestSteps).toBeGreaterThanOrEqual(2);
    expect(easyRes.puzzle.shortestSteps).toBeLessThanOrEqual(3);
    expect(easyRes.puzzle.chain).toEqual([easyRes.puzzle.startId]);

    const medRes = createValidatedPuzzle(CHAIN_MODE, {
      ...EUROPE_CONFIG,
      difficulty: 'medium',
    }, 'CHAIN_MED');
    expect(medRes.valid).toBe(true);
    expect(medRes.puzzle.shortestSteps).toBeGreaterThanOrEqual(4);
    expect(medRes.puzzle.shortestSteps).toBeLessThanOrEqual(5);

    const hardRes = createValidatedPuzzle(CHAIN_MODE, {
      ...EUROPE_CONFIG,
      difficulty: 'hard',
    }, 'CHAIN_HARD');
    expect(hardRes.valid).toBe(true);
    expect(hardRes.puzzle.shortestSteps).toBeGreaterThanOrEqual(6);
  });

  it('uses the selected connection level for paths and filters zero-degree countries', async () => {
    const {COUNTRIES_BY_ID} = await import('../../data');
    const {canCreateChainPuzzle} = await import('../chain');
    const tinyPool = ['GBR', 'FRA', 'DEU'].map((id) => COUNTRIES_BY_ID.get(id)!);
    expect(canCreateChainPuzzle(tinyPool, 'easy', {...DEFAULT_RULE_SETTINGS, connectionLevel: 'land'})).toBe(false);
    expect(canCreateChainPuzzle(tinyPool, 'easy', {...DEFAULT_RULE_SETTINGS, connectionLevel: 'fixed'})).toBe(true);
    const fixedPuzzle = CHAIN_MODE.create({
      ...EUROPE_CONFIG,
      selectedContinents: ['Europe'],
      allowedCountryIds: ['GBR', 'FRA', 'DEU'],
      ruleSettings: {...DEFAULT_RULE_SETTINGS, connectionLevel: 'fixed'},
      difficulty: 'easy',
    }, createSeededRng('CHAIN_FIXED'));
    expect(fixedPuzzle.shortestSteps).toBe(2);
    const europeFixed = CHAIN_MODE.create({...EUROPE_CONFIG, ruleSettings: {...DEFAULT_RULE_SETTINGS, connectionLevel: 'fixed'}}, createSeededRng('CHAIN_FIXED_POOL'));
    expect(europeFixed.poolCountryIds).not.toContain('CYP');
    expect(europeFixed.poolCountryIds).not.toContain('ISL');
    expect(europeFixed.poolCountryIds).not.toContain('MLT');
  });

  it('wins when following the shortest path and awards optimal bonus', () => {
    const {puzzle} = createValidatedPuzzle(CHAIN_MODE, EUROPE_CONFIG, 'WIN42');
    let current = puzzle;
    for (let i = 1; i < puzzle.shortestPath.length; i++) {
      const res = CHAIN_MODE.check(current, {
        type: 'pick',
        countryId: puzzle.shortestPath[i],
      });
      expect(res.valid).toBe(true);
      expect(res.mistakeMade).toBe(false);
      current = res.puzzle;
    }

    expect(current.status).toBe('won');
    expect(current.score).toBe(150);
    expect(current.didYouKnow).toContain('Shortest path');
  });

  it('penalizes invalid picks, tracks lives, and supports free undo and hints', () => {
    const {puzzle} = createValidatedPuzzle(
      CHAIN_MODE,
      {
        ...EUROPE_CONFIG,
        mistakesAllowed: 1,
        hintLimit: 'limited',
        chainFreeUndo: true,
      },
      'HINT42'
    );

    // Request two hints (max 2)
    const hint1 = CHAIN_MODE.check(puzzle, {type: 'hint'});
    expect(hint1.valid).toBe(true);
    expect(hint1.puzzle.activeHintCountryId).toBe(puzzle.shortestPath[1]);
    expect(hint1.puzzle.hintsUsed).toBe(1);

    // Pick valid next step
    const step1 = CHAIN_MODE.check(hint1.puzzle, {
      type: 'pick',
      countryId: puzzle.shortestPath[1],
    });
    expect(step1.valid).toBe(true);
    expect(step1.puzzle.chain).toHaveLength(2);
    expect(step1.puzzle.activeHintCountryId).toBeNull();

    // Free undo pops back without costing a mistake
    const undone = CHAIN_MODE.check(step1.puzzle, {type: 'undo'});
    expect(undone.valid).toBe(true);
    expect(undone.puzzle.chain).toEqual([puzzle.startId]);
    expect(undone.puzzle.mistakesUsed).toBe(0);

    // Invalid pick costs 1 mistake and ends game when mistakesAllowed === 1
    const invalidId = puzzle.poolCountryIds.find(
      (id) => id === 'GBR' || (id !== puzzle.startId && !puzzle.shortestPath.includes(id))
    )!;
    // Use GBR (island, no land border in Europe) to guarantee invalid under land_border
    const gbrId = puzzle.poolCountryIds.includes('GBR') ? 'GBR' : invalidId;
    const wrong = CHAIN_MODE.check(undone.puzzle, {
      type: 'pick',
      countryId: gbrId,
    });
    expect(wrong.valid).toBe(false);
    expect(wrong.mistakeMade).toBe(true);
    expect(wrong.status).toBe('lost');
    expect(wrong.puzzle.mistakesUsed).toBe(1);
  });

  it('computes Chain scores accurately', () => {
    expect(computeChainScore(3, 3, 0)).toBe(150);
    expect(computeChainScore(4, 3, 1)).toBe(70);
    expect(computeChainScore(10, 3, 4)).toBe(0);
  });

  it('is deterministic with the same seed', () => {
    const p1 = CHAIN_MODE.create(EUROPE_CONFIG, createSeededRng('DET99'));
    const p2 = CHAIN_MODE.create(EUROPE_CONFIG, createSeededRng('DET99'));
    expect(p1).toEqual(p2);
  });

  it('forces land_border, restricts paths to selected continents, and detects unavailable difficulties', async () => {
    const {getPoolCountriesForSelection} = await import('../../game/poolValidation');
    const {canCreateChainPuzzle} = await import('../chain');

    const overridden = createValidatedPuzzle(
      CHAIN_MODE,
      {...EUROPE_CONFIG, ruleId: 'language'},
      'CHAIN_FORCE'
    );
    expect(overridden.valid).toBe(true);
    expect(overridden.puzzle.ruleId).toBe('land_border');
    const poolSet = new Set(overridden.puzzle.poolCountryIds);
    expect(overridden.puzzle.shortestPath.every((id) => poolSet.has(id))).toBe(true);

    const saPool = getPoolCountriesForSelection(['South America']);
    expect(canCreateChainPuzzle(saPool, 'easy')).toBe(true);
    expect(canCreateChainPuzzle(saPool, 'hard')).toBe(false);
    const saHard = createValidatedPuzzle(
      CHAIN_MODE,
      {...EUROPE_CONFIG, selectedContinents: ['South America'], difficulty: 'hard'},
      'CHAIN_SA_HARD'
    );
    expect(saHard.valid).toBe(false);
  });
});
