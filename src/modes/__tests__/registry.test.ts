import {describe, expect, it} from 'vitest';
import {getModeBestScoreStorageKey} from '../../data';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {
  MODES,
  createSeededRng,
  createValidatedPuzzle,
  getModeById,
  getRemainingLives,
  getUtcDailySeed,
  isOutOfLives,
  recordMistake,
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

  it('builds deterministic UTC daily seeds and mode best-score keys', () => {
    const date = new Date('2026-12-02T14:30:00Z');
    expect(getUtcDailySeed('chain', date)).toBe('daily-2026-12-02-chain');
    expect(getModeBestScoreStorageKey('merge', 'land_border', ['Europe', 'Asia'])).toBe(
      'borderline:best:land_border:Asia,Europe'
    );
    expect(getModeBestScoreStorageKey('chain', 'land_border', ['Europe', 'Asia'])).toBe(
      'borderline:best:chain:land_border:Asia,Europe'
    );
  });
});
