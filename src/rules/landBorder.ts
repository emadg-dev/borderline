import {getCountryDisplayName} from '../data';
import type {Country} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateLandBorder(a: Country[], b: Country[]): RuleEvaluation {
  for (const countryA of a) {
    const bordersA = new Set(countryA.b);
    for (const countryB of b) {
      if (countryA.id === countryB.id) {
        continue;
      }
      if (bordersA.has(countryB.id) || countryB.b.includes(countryA.id)) {
        return {
          valid: true,
          reason: `${getCountryDisplayName(countryA)} and ${getCountryDisplayName(countryB)} share a land border`,
        };
      }
    }
  }
  return {valid: false};
}
