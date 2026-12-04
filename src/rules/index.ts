import {GROUPS} from '../data';

import type {Country, RuleId, RuleSettings} from '../types/game';
import {evaluateCapitalInitial} from './capitalInitial';
import {evaluateContinent} from './continent';
import {evaluateCurrency} from './currency';
import {evaluateFlagColors} from './flagColors';
import {evaluateLandBorder} from './landBorder';
import {evaluateLanguage} from './language';
import {evaluateOrganization} from './organization';
import {evaluatePopulationTier} from './populationTier';
import type {RuleEvaluation, RuleEvaluator} from './types';

export const DEFAULT_RULE_SETTINGS: RuleSettings = {
  minSharedColors: 2,
  useCurrencyFamilies: false,
  activeOrganizations: Object.keys(GROUPS.organization),
  connectionLevel: 'land',
};

const RULE_EVALUATORS: Record<RuleId, RuleEvaluator> = {
  land_border: (a, b, settings) => evaluateLandBorder(a, b, settings.connectionLevel ?? 'land'),
  language: (a, b) => evaluateLanguage(a, b),
  flag_colors: (a, b, settings) => evaluateFlagColors(a, b, settings),
  continent: (a, b) => evaluateContinent(a, b),
  capital_initial: (a, b) => evaluateCapitalInitial(a, b),
  population_tier: (a, b) => evaluatePopulationTier(a, b),
  currency: (a, b, settings) => evaluateCurrency(a, b, settings),
  organization: (a, b, settings) => evaluateOrganization(a, b, settings),
};

export function evaluateMerge(
  a: Country[],
  b: Country[],
  ruleId: RuleId,
  settings: RuleSettings = DEFAULT_RULE_SETTINGS
): RuleEvaluation {
  if (a.length === 0 || b.length === 0) {
    return {valid: false};
  }
  const evaluator = RULE_EVALUATORS[ruleId];
  if (!evaluator) {
    return {valid: false};
  }
  return evaluator(a, b, settings);
}

export function canMerge(
  a: Country[],
  b: Country[],
  ruleId: RuleId,
  settings: RuleSettings = DEFAULT_RULE_SETTINGS
): boolean {
  return evaluateMerge(a, b, ruleId, settings).valid;
}

export function explainMerge(
  a: Country[],
  b: Country[],
  ruleId: RuleId,
  settings: RuleSettings = DEFAULT_RULE_SETTINGS
): string | null {
  const result = evaluateMerge(a, b, ruleId, settings);
  return result.valid ? (result.reason ?? null) : null;
}

export function compatible(
  countryA: Country,
  countryB: Country,
  ruleId: RuleId,
  settings: RuleSettings = DEFAULT_RULE_SETTINGS
): boolean {
  if (countryA.id === countryB.id) {
    return false;
  }
  return canMerge([countryA], [countryB], ruleId, settings);
}

export function explainCompatibility(
  countryA: Country,
  countryB: Country,
  ruleId: RuleId,
  settings: RuleSettings = DEFAULT_RULE_SETTINGS
): string | null {
  if (countryA.id === countryB.id) {
    return null;
  }
  return explainMerge([countryA], [countryB], ruleId, settings);
}
