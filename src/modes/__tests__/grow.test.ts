import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {DEFAULT_RULE_SETTINGS, compatible} from '../../rules';
import {createValidatedPuzzle} from '../index';
import {getCompatibilityGraph, getNeighbors} from '../graph';
import {
  GROW_MODE,
  canCreateGrowPuzzle,
  getCappedGrowGoals,
} from '../grow';
import {createSeededRng} from '../rng';
import type {ModeConfig} from '../types';

function makeGrowConfig(overrides: Partial<ModeConfig> = {}): ModeConfig {
  return {
    selectedContinents: ['Europe'],
    ruleId: 'land_border',
    ruleSettings: DEFAULT_RULE_SETTINGS,
    mistakesAllowed: 3,
    difficulty: 'medium',
    growGoal: 6,
    ...overrides,
  };
}

describe('GROW_MODE', () => {
  it('generates a solvable puzzle whose seed belongs to a component >= goalSize', () => {
    for (const goal of [6, 8, 12] as const) {
      const config = makeGrowConfig({growGoal: goal});
      const result = createValidatedPuzzle(GROW_MODE, config, `grow-${goal}`);
      expect(result.valid).toBe(true);
      expect(result.puzzle.goalSize).toBe(goal);
      expect(result.puzzle.group).toEqual([result.puzzle.seedId]);

      const poolCountries = getPoolCountriesForSelection(config.selectedContinents);
      const graph = getCompatibilityGraph(
        poolCountries,
        config.ruleId,
        config.ruleSettings
      );
      const compIdx = graph.componentIndexById.get(result.puzzle.seedId);
      expect(compIdx).toBeDefined();
      expect(graph.components[compIdx!].length).toBeGreaterThanOrEqual(goal);
    }
  });

  it('uses the selected connection level for land-border Grow pools', () => {
    const fixedConfig = makeGrowConfig({
      selectedContinents: ['Europe'],
      allowedCountryIds: ['GBR', 'FRA', 'DEU'],
      ruleSettings: {...DEFAULT_RULE_SETTINGS, connectionLevel: 'fixed'},
      growGoal: 3,
    });
    const puzzle = GROW_MODE.create(fixedConfig, createSeededRng('grow-fixed-links'));
    expect(puzzle.poolCountryIds.sort()).toEqual(['DEU', 'FRA', 'GBR']);
    expect(GROW_MODE.validate?.(puzzle)).toBe(true);
    expect(GROW_MODE.create({...fixedConfig, ruleSettings: DEFAULT_RULE_SETTINGS}, createSeededRng('grow-land-only')).poolCountryIds).not.toContain('GBR');
  });

  it('rejects impossible goal sizes in canCreateGrowPuzzle', () => {
    const australiaPool = getPoolCountriesForSelection(['Australia']);
    expect(
      canCreateGrowPuzzle(australiaPool, 'land_border', DEFAULT_RULE_SETTINGS, 6)
    ).toBe(false);
  });

  it('accepts a pick compatible with ANY member already in the group and wins at goalSize', () => {
    const config = makeGrowConfig({growGoal: 6});
    let puzzle = GROW_MODE.create(config, createSeededRng('grow-win-test'));
    expect(GROW_MODE.validate?.(puzzle)).toBe(true);

    const poolCountries = puzzle.poolCountryIds
      .map((id) => COUNTRIES_BY_ID.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const graph = getCompatibilityGraph(
      poolCountries,
      puzzle.ruleId,
      puzzle.ruleSettings
    );

    // Grow BFS frontier until reaching goalSize, preferring nodes not directly adjacent to seed when available
    while (puzzle.status === 'playing' && puzzle.group.length < puzzle.goalSize) {
      const groupSet = new Set(puzzle.group);
      const frontier = new Set<string>();
      for (const memberId of puzzle.group) {
        for (const nb of getNeighbors(graph, memberId)) {
          if (!groupSet.has(nb)) {
            frontier.add(nb);
          }
        }
      }
      const candidates = Array.from(frontier);
      expect(candidates.length).toBeGreaterThan(0);

      const seedNeighbors = new Set(getNeighbors(graph, puzzle.seedId));
      const nonSeedCandidate = candidates.find((id) => !seedNeighbors.has(id));
      const nextPick = nonSeedCandidate ?? candidates[0];

      const res = GROW_MODE.check(puzzle, {type: 'pick', countryId: nextPick});
      expect(res.valid).toBe(true);
      expect(res.mistakeMade).toBe(false);
      expect(res.scoreDelta).toBeGreaterThan(0);
      puzzle = res.puzzle;
    }

    expect(puzzle.status).toBe('won');
    expect(puzzle.group).toHaveLength(6);
    expect(puzzle.score).toBeGreaterThan(0);
    expect(puzzle.didYouKnow).toBeTruthy();
  });

  it('rewards larger goals and fewer mistakes with higher scores', () => {
    const playPerfect = (goal: 6 | 8 | 12, mistakesBeforeWin: number) => {
      let puzzle = GROW_MODE.create(
        makeGrowConfig({growGoal: goal, mistakesAllowed: 5}),
        createSeededRng(`score-${goal}`)
      );
      const poolCountries = puzzle.poolCountryIds
        .map((id) => COUNTRIES_BY_ID.get(id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c));
      const graph = getCompatibilityGraph(
        poolCountries,
        puzzle.ruleId,
        puzzle.ruleSettings
      );

      // Force requested mistakes on incompatible countries
      let forced = 0;
      for (const id of puzzle.poolCountryIds) {
        if (forced >= mistakesBeforeWin) break;
        if (puzzle.group.includes(id)) continue;
        const c = COUNTRIES_BY_ID.get(id)!;
        const matchesAny = puzzle.group.some((mId) =>
          compatible(c, COUNTRIES_BY_ID.get(mId)!, puzzle.ruleId, puzzle.ruleSettings)
        );
        if (!matchesAny) {
          puzzle = GROW_MODE.check(puzzle, {type: 'pick', countryId: id}).puzzle;
          forced++;
        }
      }

      while (puzzle.status === 'playing') {
        const groupSet = new Set(puzzle.group);
        const nextPick = puzzle.group
          .flatMap((mId) => getNeighbors(graph, mId))
          .find((id) => !groupSet.has(id));
        expect(nextPick).toBeDefined();
        puzzle = GROW_MODE.check(puzzle, {type: 'pick', countryId: nextPick!}).puzzle;
      }
      return puzzle.score;
    };

    const score6Perfect = playPerfect(6, 0);
    const score12Perfect = playPerfect(12, 0);
    const score8Perfect = playPerfect(8, 0);
    const score8WithMistakes = playPerfect(8, 2);

    expect(score12Perfect).toBeGreaterThan(score8Perfect);
    expect(score8Perfect).toBeGreaterThan(score6Perfect);
    expect(score8Perfect).toBeGreaterThan(score8WithMistakes);
  });

  it('costs a mistake on incompatible pick, ignores duplicates, and loses when out of lives', () => {
    const config = makeGrowConfig({mistakesAllowed: 1, growGoal: 6});
    let puzzle = GROW_MODE.create(config, createSeededRng('grow-lose'));

    // Duplicate pick is a no-op
    const dupRes = GROW_MODE.check(puzzle, {
      type: 'pick',
      countryId: puzzle.seedId,
    });
    expect(dupRes.valid).toBe(false);
    expect(dupRes.mistakeMade).toBe(false);
    expect(dupRes.puzzle.mistakesUsed).toBe(0);

    // Find an incompatible country
    const seedCountry = COUNTRIES_BY_ID.get(puzzle.seedId)!;
    const incompatibleId = puzzle.poolCountryIds.find((id) => {
      if (id === puzzle.seedId) return false;
      const c = COUNTRIES_BY_ID.get(id)!;
      return !compatible(seedCountry, c, puzzle.ruleId, puzzle.ruleSettings);
    });
    expect(incompatibleId).toBeDefined();

    const failRes = GROW_MODE.check(puzzle, {
      type: 'pick',
      countryId: incompatibleId!,
    });
    expect(failRes.valid).toBe(false);
    expect(failRes.mistakeMade).toBe(true);
    expect(failRes.status).toBe('lost');
    expect(failRes.puzzle.mistakesUsed).toBe(1);
    expect(failRes.summary?.result).toBe('lost');
  });

  it('caps grow goals at max component size, excludes population_tier, and enforces hint limits', () => {
    expect(getCappedGrowGoals(15)).toEqual([6, 8, 12]);
    expect(getCappedGrowGoals(10)).toEqual([6, 8, 10]);
    expect(getCappedGrowGoals(5)).toEqual([5]);
    expect(getCappedGrowGoals(1)).toEqual([]);

    const europePool = getPoolCountriesForSelection(['Europe']);
    expect(
      canCreateGrowPuzzle(europePool, 'population_tier', DEFAULT_RULE_SETTINGS, 6)
    ).toBe(false);

    const offHints = GROW_MODE.create(
      makeGrowConfig({hintLimit: 'off'}),
      createSeededRng('grow-hint-off')
    );
    expect(GROW_MODE.check(offHints, {type: 'hint'}).valid).toBe(false);

    let limitedHints = GROW_MODE.create(
      makeGrowConfig({hintLimit: 'limited'}),
      createSeededRng('grow-hint-lim')
    );
    const h1 = GROW_MODE.check(limitedHints, {type: 'hint'});
    expect(h1.valid).toBe(true);
    expect(h1.puzzle.activeHintCountryId).toBeTruthy();
    expect(h1.puzzle.hintsUsed).toBe(1);
    limitedHints = GROW_MODE.check(h1.puzzle, {
      type: 'pick',
      countryId: h1.puzzle.activeHintCountryId!,
    }).puzzle;
    const h2 = GROW_MODE.check(limitedHints, {type: 'hint'});
    expect(h2.valid).toBe(true);
    expect(h2.puzzle.hintsUsed).toBe(2);
    limitedHints = GROW_MODE.check(h2.puzzle, {
      type: 'pick',
      countryId: h2.puzzle.activeHintCountryId!,
    }).puzzle;
    const h3 = GROW_MODE.check(limitedHints, {type: 'hint'});
    expect(h3.valid).toBe(false);
  });
});
