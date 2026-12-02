import {describe, expect, it} from 'vitest';
import {DEFAULT_RULE_SETTINGS} from '../../rules';
import {createValidatedPuzzle, getModeById} from '../index';
import {ODD_ONE_OUT_MODE} from '../odd_one_out';
import type {ModeConfig} from '../types';

const CONFIG: ModeConfig = {
  selectedContinents: ['Europe', 'Asia', 'Africa', 'North America', 'South America'],
  ruleId: 'language',
  ruleSettings: DEFAULT_RULE_SETTINGS,
  mistakesAllowed: 3,
  difficulty: 'medium',
};

describe('Odd One Out mode', () => {
  it('registers Odd One Out and generates 4-tile rounds with 3 members + 1 non-member across all rules', () => {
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

    for (const ruleId of rules) {
      const {puzzle, valid} = createValidatedPuzzle(
        ODD_ONE_OUT_MODE,
        {...CONFIG, ruleId},
        `ODD_${ruleId}`
      );
      expect(valid).toBe(true);
      expect(puzzle.currentRound.tileIds).toHaveLength(4);
      expect(puzzle.currentRound.memberIds).toHaveLength(3);
      expect(puzzle.currentRound.tileIds).toContain(puzzle.currentRound.oddId);
      expect(puzzle.currentRound.memberIds).not.toContain(
        puzzle.currentRound.oddId
      );
      expect(puzzle.currentRound.explanation.length).toBeGreaterThan(0);
    }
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
