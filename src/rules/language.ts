import {GROUPS, getCountryDisplayName} from '../data';
import type {Country} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateLanguage(a: Country[], b: Country[]): RuleEvaluation {
  for (const entry of Object.values(GROUPS.language)) {
    const memberSet = new Set(entry.members);
    const matchA = a.find((c) => memberSet.has(c.id));
    if (!matchA) continue;
    const matchB = b.find((c) => c.id !== matchA.id && memberSet.has(c.id));
    if (matchB) {
      return {
        valid: true,
        reason: `${getCountryDisplayName(matchA)} and ${getCountryDisplayName(matchB)} share ${entry.label}`,
      };
    }
  }
  return {valid: false};
}
