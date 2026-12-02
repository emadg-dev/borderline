import {beforeEach, describe, expect, it} from 'vitest';
import {
  STATS_STORAGE_KEY,
  buildDailyShareText,
  createEmptyStats,
  eraseAllUserData,
  getAccuracyPercent,
  getAverageMistakes,
  getDailyResultStorageKey,
  readDailyResult,
  readStats,
  recordStatsRun,
  saveStatsRun,
  writeDailyResult,
  type DailyResult,
} from '../storage';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('stats and daily challenge storage', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
  });

  it('aggregates per-mode and per-rule stats with accuracy and average mistakes', () => {
    let stats = createEmptyStats();
    stats = recordStatsRun(stats, {
      modeId: 'chain',
      ruleId: 'land_border',
      won: true,
      score: 140,
      mistakesUsed: 1,
      correctActions: 4,
      totalActions: 5,
    });
    stats = recordStatsRun(stats, {
      modeId: 'chain',
      ruleId: 'land_border',
      won: false,
      score: 0,
      mistakesUsed: 3,
      correctActions: 2,
      totalActions: 5,
    });
    stats = recordStatsRun(stats, {
      modeId: 'locate',
      ruleId: null,
      won: true,
      score: 900,
      mistakesUsed: 2,
      correctActions: 10,
      totalActions: 12,
    });

    const chainBucket = stats.byMode.chain!;
    expect(chainBucket.plays).toBe(2);
    expect(chainBucket.wins).toBe(1);
    expect(chainBucket.bestScore).toBe(140);
    expect(getAccuracyPercent(chainBucket)).toBe(60);
    expect(getAverageMistakes(chainBucket)).toBe(2);

    const ruleBucket = stats.byRule.land_border!;
    expect(ruleBucket.plays).toBe(2);
    expect(ruleBucket.bestScore).toBe(140);

    // Mode without rule does not populate byRule
    expect(stats.byMode.locate?.plays).toBe(1);
    expect(Object.keys(stats.byRule)).toEqual(['land_border']);
  });

  it('stores daily result once per UTC date and builds a spoiler-free share summary', () => {
    const entry: DailyResult = {
      dateKey: '2026-12-02',
      modeId: 'chain',
      modeTitle: 'Chain',
      ruleLabel: 'Land border',
      result: 'won',
      score: 150,
      mistakesUsed: 0,
      mistakesAllowed: 3,
      didYouKnow: 'France borders Spain and Germany.',
      detailLine: '3 steps',
      completedAt: 123456789,
    };

    expect(readDailyResult('chain', '2026-12-02')).toBeNull();
    writeDailyResult(entry);
    const loaded = readDailyResult('chain', '2026-12-02');
    expect(loaded).toEqual(entry);
    expect(getDailyResultStorageKey('chain', '2026-12-02')).toBe(
      'borderline:daily:v1:2026-12-02:chain'
    );

    const share = buildDailyShareText(entry);
    expect(share).toContain('Borderline Daily (2026-12-02)');
    expect(share).toContain('Chain · Land border');
    expect(share).toContain('Solved');
    expect(share).toContain('Score 150');
    expect(share).toContain('Mistakes 0/3');
    // Must not leak country names from didYouKnow
    expect(share).not.toContain('France');
    expect(share).not.toContain('Spain');
  });

  it('persists and erases stats, daily results, and best scores cleanly', () => {
    saveStatsRun({
      modeId: 'pairs',
      ruleId: null,
      won: true,
      score: 250,
      mistakesUsed: 0,
      correctActions: 6,
      totalActions: 6,
    });
    writeDailyResult({
      dateKey: '2026-12-02',
      modeId: 'pairs',
      modeTitle: 'Pairs',
      result: 'won',
      score: 250,
      mistakesUsed: 0,
      mistakesAllowed: 3,
      didYouKnow: 'Fact',
      completedAt: 1000,
    });
    localStorage.setItem('borderline:best:pairs:land_border:Europe', '250');
    localStorage.setItem('borderline:settings:v1', '{"theme":"dark"}');

    expect(readStats().byMode.pairs?.plays).toBe(1);
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeTruthy();

    eraseAllUserData();

    expect(readStats().byMode.pairs).toBeUndefined();
    expect(readDailyResult('pairs', '2026-12-02')).toBeNull();
    expect(
      localStorage.getItem('borderline:best:pairs:land_border:Europe')
    ).toBeNull();
    // User preferences (settings) are preserved
    expect(localStorage.getItem('borderline:settings:v1')).toBe(
      '{"theme":"dark"}'
    );
  });
});
