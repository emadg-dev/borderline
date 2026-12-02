import {GROUPS} from '../data';
import type {Country, RuleSettings} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateOrganization(
  a: Country[],
  b: Country[],
  settings: RuleSettings
): RuleEvaluation {
  const activeSet = new Set(settings.activeOrganizations);

  for (const [orgId, entry] of Object.entries(GROUPS.organization)) {
    if (!activeSet.has(orgId)) continue;
    const memberSet = new Set(entry.members);
    const matchA = a.find((c) => memberSet.has(c.id));
    if (!matchA) continue;
    const matchB = b.find((c) => c.id !== matchA.id && memberSet.has(c.id));
    if (matchB) {
      return {
        valid: true,
        reason: `Both are members of ${entry.label}`,
      };
    }
  }
  return {valid: false};
}
