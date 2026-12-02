import {getCountryContinents, getCountryDisplayName} from '../data';
import type {Country} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateContinent(a: Country[], b: Country[]): RuleEvaluation {
  for (const countryA of a) {
    const continentsA = new Set(getCountryContinents(countryA));
    for (const countryB of b) {
      if (countryA.id === countryB.id) continue;
      const continentsB = getCountryContinents(countryB);
      const shared = continentsB.find((cont) => continentsA.has(cont));
      if (shared) {
        return {
          valid: true,
          reason: `${getCountryDisplayName(countryA)} and ${getCountryDisplayName(countryB)} are both in ${shared}`,
        };
      }
    }
  }
  return {valid: false};
}
