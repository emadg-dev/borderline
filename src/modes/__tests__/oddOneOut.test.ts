import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {getPoolCountriesForSelection} from '../../game/poolValidation';
import {DEFAULT_RULE_SETTINGS, compatible} from '../../rules';
import {createValidatedPuzzle, getModeById} from '../index';
import {
  ODD_ONE_OUT_MODE,
  buildPropertyBuckets,
  getOddOneOutRuleAvailability,
} from '../odd_one_out';
import type {ModeConfig} from '../types';

const CONFIG: ModeConfig = {
  selectedContinents: ['Europe', 'Asia', 'Africa', 'North America', 'South America'],
  ruleId: 'language',
  selectedRules: ['language', 'currency', 'land_border'],
  ruleSettings: DEFAULT_RULE_SETTINGS,
  mistakesAllowed: 3,
  difficulty: 'medium',
};

describe('Odd One Out mode', () => {
  it('registers Odd One Out and generates 4-tile unique bucket rounds across all 8 rules', () => {
    expect(getModeById('odd_one_out')).toBe(ODD_ONE_OUT_MODE);

    const rules: ModeConfig['ruleId'][] = [
      'land_border',
      'language',
      'flag_colors',
      'continent',
      'capital_initial',
      'population_tier',
      'currency',
      'organization',
    ];

    const poolCountries = getPoolCountriesForSelection(CONFIG.selectedContinents);

    for (const ruleId of rules) {
      const {puzzle, valid} = createValidatedPuzzle(
        ODD_ONE_OUT_MODE,
        {...CONFIG, ruleId, selectedRules: [ruleId]},
        `ODD_${ruleId}`
      );
      expect(valid).toBe(true);
      expect(puzzle.selectedRules).toEqual([ruleId]);
      expect(puzzle.currentRound.ruleId).toBe(ruleId);
      expect(puzzle.currentRound.tileIds).toHaveLength(4);
      expect(puzzle.currentRound.memberIds).toHaveLength(3);
      expect(puzzle.currentRound.tileIds).toContain(puzzle.currentRound.oddId);
      expect(puzzle.currentRound.memberIds).not.toContain(
        puzzle.currentRound.oddId
      );
      expect(puzzle.currentRound.explanation.length).toBeGreaterThan(0);

      // Verify exact uniqueness against all buckets of selected rules
      const buckets = buildPropertyBuckets(
        poolCountries,
        ruleId,
        DEFAULT_RULE_SETTINGS
      );
      const matchingBuckets = buckets.filter((b) => {
        const set = new Set(b.memberIds);
        return puzzle.currentRound.tileIds.filter((id) => set.has(id)).length === 3;
      });
      expect(matchingBuckets).toHaveLength(1);
      expect(matchingBuckets[0].key).toBe(puzzle.currentRound.bucketKey);

      if (ruleId === 'land_border') {
        expect(puzzle.currentRound.hubId).toBeTruthy();
        const hub = COUNTRIES_BY_ID.get(puzzle.currentRound.hubId!)!;
        const odd = COUNTRIES_BY_ID.get(puzzle.currentRound.oddId)!;
        expect(odd.id).not.toBe(hub.id);
        expect(compatible(odd, hub, 'land_border', DEFAULT_RULE_SETTINGS)).toBe(false);
        for (const mId of puzzle.currentRound.memberIds) {
          const member = COUNTRIES_BY_ID.get(mId)!;
          expect(compatible(member, hub, 'land_border', DEFAULT_RULE_SETTINGS)).toBe(true);
        }
      }
    }
  });

  it('picks randomly from multi-selected rules and guarantees cross-rule uniqueness', () => {
    const selectedRules: ModeConfig['ruleId'][] = [
      'land_border',
      'language',
      'flag_colors',
      'capital_initial',
      'currency',
      'organization',
    ];
    const {puzzle, valid} = createValidatedPuzzle(
      ODD_ONE_OUT_MODE,
      {...CONFIG, selectedRules},
      'ODD_MULTI_UNIQUE'
    );
    expect(valid).toBe(true);
    expect(selectedRules).toContain(puzzle.currentRound.ruleId);

    const poolCountries = getPoolCountriesForSelection(CONFIG.selectedContinents);
    const allBuckets = selectedRules.flatMap((r) =>
      buildPropertyBuckets(poolCountries, r, DEFAULT_RULE_SETTINGS)
    );
    const matchingBuckets = allBuckets.filter((b) => {
      const set = new Set(b.memberIds);
      return puzzle.currentRound.tileIds.filter((id) => set.has(id)).length === 3;
    });
    expect(matchingBuckets).toHaveLength(1);
    expect(matchingBuckets[0].key).toBe(puzzle.currentRound.bucketKey);
  });

  it('disables continent rule when only 1 continent is selected and explains disabled rules', () => {
    const europePool = getPoolCountriesForSelection(['Europe']);
    const contAvail = getOddOneOutRuleAvailability(
      europePool,
      ['Europe'],
      'continent',
      DEFAULT_RULE_SETTINGS
    );
    expect(contAvail.enabled).toBe(false);
    expect(contAvail.reason).toBeTruthy();

    const saPool = getPoolCountriesForSelection(['South America']);
    const langAvail = getOddOneOutRuleAvailability(
      saPool,
      ['South America'],
      'language',
      DEFAULT_RULE_SETTINGS
    );
    expect(langAvail.enabled).toBe(true);
  });

  it('scores correct picks, advances rounds, and loses when lives run out', () => {
    const {puzzle} = createValidatedPuzzle(
      ODD_ONE_OUT_MODE,
      {...CONFIG, mistakesAllowed: 1},
      'ODD_PLAY'
    );

    const winRound = ODD_ONE_OUT_MODE.check(puzzle, {
      type: 'pick',
      countryId: puzzle.currentRound.oddId,
    });
    expect(winRound.valid).toBe(true);
    expect(winRound.scoreDelta).toBe(100);
    expect(winRound.puzzle.currentRound.answeredCorrectly).toBe(true);
    expect(winRound.puzzle.roundsCompleted).toBe(1);

    const next = ODD_ONE_OUT_MODE.check(winRound.puzzle, {type: 'nextRound'});
    expect(next.valid).toBe(true);
    expect(next.puzzle.currentRound.roundNumber).toBe(2);

    const wrongId = next.puzzle.currentRound.memberIds[0];
    const wrong = ODD_ONE_OUT_MODE.check(next.puzzle, {
      type: 'pick',
      countryId: wrongId,
    });
    expect(wrong.valid).toBe(false);
    expect(wrong.mistakeMade).toBe(true);
    expect(wrong.status).toBe('lost');
    expect(wrong.puzzle.didYouKnow).toBeTruthy();
  });

  it('supports finishing an endless session manually', () => {
    const {puzzle} = createValidatedPuzzle(
      ODD_ONE_OUT_MODE,
      {...CONFIG, mistakesAllowed: 'unlimited'},
      'ODD_ENDLESS'
    );
    const r1 = ODD_ONE_OUT_MODE.check(puzzle, {
      type: 'pick',
      countryId: puzzle.currentRound.oddId,
    });
    const finished = ODD_ONE_OUT_MODE.check(r1.puzzle, {type: 'finish'});
    expect(finished.status).toBe('won');
    expect(finished.puzzle.score).toBe(100);
  });
});
