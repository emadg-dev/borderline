import {RULES} from '../data';
import type {Country} from '../types/game';
import type {RuleEvaluation} from './types';

export function getPopulationTierIndex(popMillions: number): number {
  const params = RULES.population_tier.params as
    | {tierUpperBoundsMillions?: number[]}
    | undefined;
  const bounds = params?.tierUpperBoundsMillions ?? [1, 5, 10, 25, 60, 150];
  for (let i = 0; i < bounds.length; i++) {
    if (popMillions < bounds[i]) {
      return i;
    }
  }
  return bounds.length;
}

export function evaluatePopulationTier(
  a: Country[],
  b: Country[]
): RuleEvaluation {
  const sumA = a.reduce((sum, c) => sum + c.pop, 0);
  const sumB = b.reduce((sum, c) => sum + c.pop, 0);
  const tierA = getPopulationTierIndex(sumA);
  const tierB = getPopulationTierIndex(sumB);

  if (tierA === tierB) {
    const labels = RULES.population_tier.tierLabels ?? [
      'Under 1M',
      '1-5M',
      '5-10M',
      '10-25M',
      '25-60M',
      '60-150M',
      '150M+',
    ];
    const label = labels[tierA] ?? `Tier ${tierA + 1}`;
    return {
      valid: true,
      reason: `Both groups are in the ${label} population tier`,
    };
  }
  return {valid: false};
}
