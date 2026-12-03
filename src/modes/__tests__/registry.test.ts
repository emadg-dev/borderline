import {describe, expect, it} from 'vitest';
import {
  CONTINENTS,
  COUNTRIES,
  COUNTRIES_BY_ID,
  MODE_HINTS,
  getDailyBestScoreStorageKey,
  getModeBestScoreStorageKey,
} from '../../data';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {
  DAILY_CONTINENTS,
  DAILY_RULES_ODD_ONE_OUT,
  MODES,
  buildDailyModeConfig,
  createSeededRng,
  createValidatedPuzzle,
  getModeById,
  getRemainingLives,
  getUtcDailySeed,
  isOutOfLives,
  recordMistake,
  validateModePool,
} from '../index';
import type {BasePuzzle, ModeConfig, ModeDefinition} from '../types';

const BASE_CONFIG: ModeConfig = {
  selectedContinents: ['Europe'],
  ruleId: 'land_border',
  ruleSettings: DEFAULT_RULE_SETTINGS,
  mistakesAllowed: 3,
  difficulty: 'medium',
  winGoal: 12,
  undoLimit: 3,
};

describe('mode registry, lives, and validation', () => {
  it('excludes Oceania and recalculates the playable country and border pools', () => {
    expect(CONTINENTS).not.toContain('Oceania');
    expect(COUNTRIES).toHaveLength(154);
    expect(COUNTRIES.every((country) => country.cont !== 'Oceania')).toBe(true);
    expect(COUNTRIES_BY_ID.has('PNG')).toBe(false);
    expect(COUNTRIES_BY_ID.get('IDN')?.b).not.toContain('PNG');
  });

  it('registers Merge mode in MODES and resolves by id', () => {
    expect(MODES.length).toBeGreaterThanOrEqual(1);
    const merge = getModeById('merge');
    expect(merge).toBeDefined();
    expect(merge?.title).toBe('Merge');

    const puzzle = merge!.create(BASE_CONFIG, createSeededRng('MERGE42'));
    expect(puzzle.modeId).toBe('merge');
    expect(puzzle.status).toBe('playing');

    const res = merge!.check(puzzle, {type: 'move', direction: 'left'});
    expect(res.puzzle.modeId).toBe('merge');
  });

  it('declares expected capabilities on all registered modes', () => {
    expect(getModeById('merge')?.capabilities).toEqual({
      ruleSelection: 'single',
      lives: false,
      undo: 'limited',
      usesMergeSettings: true,
      hintStyle: 'hold',
      daily: false,
    });
    expect(getModeById('chain')?.capabilities).toEqual({
      ruleSelection: 'none',
      fixedRule: 'land_border',
      lives: true,
      undo: 'free',
      usesMergeSettings: false,
      hintStyle: 'limited',
      daily: true,
    });
    expect(getModeById('neighbors')?.capabilities).toEqual({
      ruleSelection: 'none',
      fixedRule: 'land_border',
      lives: true,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'none',
      daily: true,
    });
    expect(getModeById('odd_one_out')?.capabilities).toEqual({
      ruleSelection: 'multi',
      lives: true,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'none',
      daily: true,
    });
    expect(getModeById('grow')?.capabilities).toEqual({
      ruleSelection: 'single',
      excludedRules: ['population_tier'],
      lives: true,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'limited',
      daily: true,
    });
    expect(getModeById('locate')?.capabilities).toEqual({
      ruleSelection: 'none',
      lives: true,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'limited',
      daily: true,
    });
    expect(getModeById('pairs')?.capabilities).toEqual({
      ruleSelection: 'none',
      lives: false,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'none',
      daily: true,
    });
    expect(getModeById('quartets')?.capabilities).toEqual({
      ruleSelection: 'none',
      lives: true,
      undo: 'none',
      usesMergeSettings: false,
      hintStyle: 'none',
      daily: true,
    });
  });

  it('regenerates with the next seed when puzzle validation fails', () => {
    interface DummyPuzzle extends BasePuzzle {
      attemptSeed: string;
    }

    const dummyMode: ModeDefinition<DummyPuzzle, {type: 'noop'}> = {
      id: 'chain',
      title: 'Dummy',
      description: 'Test validation retries',
      glyph: 'chain',
      capabilities: {
        ruleSelection: 'none',
        fixedRule: 'land_border',
        lives: true,
        undo: 'free',
        usesMergeSettings: false,
        hintStyle: 'limited',
        daily: true,
      },
      create(config, rng) {
        return {
          modeId: 'chain',
          seed: rng.seed,
          ruleId: config.ruleId,
          ruleSettings: config.ruleSettings,
          selectedContinents: config.selectedContinents,
          poolCountryIds: [],
          status: 'playing',
          score: 0,
          mistakesUsed: 0,
          mistakesAllowed: config.mistakesAllowed,
          hintsUsed: 0,
          attemptSeed: rng.seed,
        };
      },
      validate(puzzle) {
        return puzzle.attemptSeed.endsWith('#3');
      },
      check(puzzle) {
        return {
          puzzle,
          valid: true,
          mistakeMade: false,
          status: puzzle.status,
          scoreDelta: 0,
        };
      },
    };

    const result = createValidatedPuzzle(dummyMode, BASE_CONFIG, 'SEED1', 10);
    expect(result.valid).toBe(true);
    expect(result.attempts).toBe(4);
    expect(result.seedUsed).toBe('SEED1#3');
  });

  it('tracks lives and unlimited mistakes accurately', () => {
    expect(getRemainingLives(0, 3)).toBe(3);
    expect(isOutOfLives(2, 3)).toBe(false);
    expect(recordMistake(2, 3)).toEqual({
      mistakesUsed: 3,
      remainingLives: 0,
      outOfLives: true,
    });

    expect(getRemainingLives(10, 'unlimited')).toBe('unlimited');
    expect(isOutOfLives(10, 'unlimited')).toBe(false);
    expect(recordMistake(10, 'unlimited')).toEqual({
      mistakesUsed: 11,
      remainingLives: 'unlimited',
      outOfLives: false,
    });
  });

  it('builds deterministic UTC daily seeds, mode best-score keys, and fixed daily configs', () => {
    const date = new Date('2026-12-02T14:30:00Z');
    expect(getUtcDailySeed('chain', date)).toBe('daily-2026-12-02-chain');
    expect(
      getModeBestScoreStorageKey('merge', 'land_border', ['Europe', 'Asia'])
    ).toBe('borderline:best:land_border:Asia,Europe');
    expect(
      getModeBestScoreStorageKey('chain', 'land_border', ['Europe', 'Asia'])
    ).toBe('borderline:best:chain:land_border:Asia,Europe');
    expect(
      getModeBestScoreStorageKey(
        'odd_one_out',
        ['language', 'currency', 'land_border'],
        ['Europe', 'Asia']
      )
    ).toBe('borderline:best:odd_one_out:currency,land_border,language:Asia,Europe');
    expect(getModeBestScoreStorageKey('locate', 'none', ['Europe'])).toBe(
      'borderline:best:locate:none:Europe'
    );
    expect(getDailyBestScoreStorageKey('chain')).toBe(
      'borderline:best:daily:chain'
    );

    expect(DAILY_CONTINENTS).toEqual(
      CONTINENTS.filter((c) => c !== 'Oceania')
    );
    expect(DAILY_RULES_ODD_ONE_OUT).not.toContain('continent');
    expect(DAILY_RULES_ODD_ONE_OUT).not.toContain('population_tier');

    const dailyChain = buildDailyModeConfig('chain', undefined, date);
    expect(dailyChain.selectedContinents).toEqual(DAILY_CONTINENTS);
    expect(dailyChain.ruleId).toBe('land_border');
    expect(dailyChain.mistakesAllowed).toBe(3);
    expect(dailyChain.difficulty).toBe('medium');
    expect(dailyChain.hintLimit).toBe('limited');
    expect(dailyChain.seed).toBe('daily-2026-12-02-chain');

    const dailyOdd = buildDailyModeConfig('odd_one_out', undefined, date);
    expect(dailyOdd.selectedRules).toEqual(DAILY_RULES_ODD_ONE_OUT);
    expect(dailyOdd.mistakesAllowed).toBe(3);
    expect(dailyOdd.difficulty).toBe('medium');

    expect(getModeById('merge')?.capabilities.daily).toBe(false);
  });

  it('exposes modeHints metadata and validates pools consistently per mode', () => {
    expect(MODE_HINTS.tinyCountries).toEqual(['AND', 'LIE', 'MCO', 'SMR', 'VAT']);
    expect(MODE_HINTS.chainDifficulty).toEqual({
      easy: [2, 3],
      medium: [4, 5],
      hard: [6, 99],
    });
    expect(MODE_HINTS.growGoals).toEqual([6, 8, 12]);

    // Oceania alone is disabled in every mode that uses continent selection.
    for (const mode of MODES.filter((item) => item.id !== 'quartets')) {
      const res = validateModePool(mode.id, {
        ...BASE_CONFIG,
        selectedContinents: ['Oceania'],
        selectedRules: ['land_border', 'language'],
        growGoal: 6,
      });
      expect(res.ok).toBe(false);
      expect(res.reason).toBeTruthy();
    }

    // Merge: single continent + continent rule is invalid
    const mergeSingleCont = validateModePool('merge', {
      ...BASE_CONFIG,
      selectedContinents: ['Europe'],
      ruleId: 'continent',
    });
    expect(mergeSingleCont.ok).toBe(false);
    expect(mergeSingleCont.suggestion).toBeTruthy();

    const mergeValid = validateModePool('merge', BASE_CONFIG);
    expect(mergeValid.ok).toBe(true);

    // Chain, Neighbors, Locate, Grow, Pairs, Odd One Out on Europe
    expect(validateModePool('chain', BASE_CONFIG).ok).toBe(true);
    expect(validateModePool('neighbors', BASE_CONFIG).ok).toBe(true);
    expect(validateModePool('locate', BASE_CONFIG).ok).toBe(true);
    expect(validateModePool('grow', {...BASE_CONFIG, growGoal: 6}).ok).toBe(true);
    expect(validateModePool('pairs', BASE_CONFIG).ok).toBe(true);
    expect(validateModePool('quartets', {...BASE_CONFIG, selectedContinents: ['Oceania'], excludedCountryIds: COUNTRIES.map((country) => country.id)}).ok).toBe(true);
    expect(
      validateModePool('odd_one_out', {
        ...BASE_CONFIG,
        selectedRules: ['land_border', 'language'],
      }).ok
    ).toBe(true);

    // Odd One Out with no enabled rules fails
    expect(
      validateModePool('odd_one_out', {
        ...BASE_CONFIG,
        selectedRules: [],
      }).ok
    ).toBe(false);

    // Pairs requires at least 6 non-microstate countries
    const pairsTooSmall = validateModePool('pairs', {
      ...BASE_CONFIG,
      selectedContinents: ['Europe'],
      allowedCountryIds: ['FRA', 'DEU', 'ITA', 'ESP'],
    });
    expect(pairsTooSmall.ok).toBe(false);

    // Grow rejects disconnected pools (largest connected group < 2) and excluded rules
    const growDisconnected = validateModePool('grow', {
      ...BASE_CONFIG,
      selectedContinents: ['South America'],
      allowedCountryIds: ['BRA', 'CHL'],
      ruleId: 'land_border',
      growGoal: 6,
    });
    expect(growDisconnected.ok).toBe(false);
    expect(
      validateModePool('grow', {
        ...BASE_CONFIG,
        ruleId: 'population_tier',
      }).ok
    ).toBe(false);
  });
});
