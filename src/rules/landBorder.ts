import {getCountryDisplayName} from '../data';
import {getCountryConnectionNeighbors} from '../data/connections';
import type {ConnectionLevel, Country} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateLandBorder(
  a: Country[],
  b: Country[],
  level: ConnectionLevel = 'land'
): RuleEvaluation {
  for (const countryA of a) {
    const neighborsA = new Set(getCountryConnectionNeighbors(countryA.id, level));
    for (const countryB of b) {
      if (countryA.id === countryB.id) continue;
      if (neighborsA.has(countryB.id)) {
        const reason = level === 'land'
          ? 'share a land border'
          : level === 'fixed'
            ? 'are connected by a land border or fixed link'
            : `are connected within the ${level === 'sea50' ? '50' : '200'} km connection range`;
        return {
          valid: true,
          reason: `${getCountryDisplayName(countryA)} and ${getCountryDisplayName(countryB)} ${reason}`,
        };
      }
    }
  }
  return {valid: false};
}
