import {GROUPS, getCountryDisplayName} from '../data';
import type {Country, RuleSettings} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateCurrency(
  a: Country[],
  b: Country[],
  settings: RuleSettings
): RuleEvaluation {
  for (const entry of Object.values(GROUPS.currency_exact)) {
    const memberSet = new Set(entry.members);
    const matchA = a.find((c) => memberSet.has(c.id));
    if (!matchA) continue;
    const matchB = b.find((c) => c.id !== matchA.id && memberSet.has(c.id));
    if (matchB) {
      return {
        valid: true,
        reason: `${getCountryDisplayName(matchA)} and ${getCountryDisplayName(matchB)} both use the ${entry.label}`,
      };
    }
  }

  if (settings.useCurrencyFamilies) {
    for (const entry of Object.values(GROUPS.currency_family)) {
      const memberSet = new Set(entry.members);
      const matchA = a.find((c) => memberSet.has(c.id));
      if (!matchA) continue;
      const matchB = b.find((c) => c.id !== matchA.id && memberSet.has(c.id));
      if (matchB) {
        return {
          valid: true,
          reason: `${getCountryDisplayName(matchA)} and ${getCountryDisplayName(matchB)} both use a ${entry.label.toLowerCase()} currency`,
        };
      }
    }
  }

  return {valid: false};
}
