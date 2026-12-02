import {COUNTRIES} from '../data';
import type {Continent, Country, RuleId, RuleSettings} from '../types/game';
import {getConnectedComponents} from './engine';

export interface PoolValidationResult {
  totalCount: number;
  largestComponentSize: number;
  components: Country[][];
  isolatedCountries: Country[];
  tooSmall: boolean;
  tooFragmented: boolean;
  hasWarning: boolean;
}

export function getPoolCountriesForSelection(
  selectedContinents: Continent[],
  allowedCountryIds?: string[],
  excludedCountryIds?: string[]
): Country[] {
  const contSet = new Set(selectedContinents);
  const allowedSet = allowedCountryIds ? new Set(allowedCountryIds) : null;
  const excludedSet = excludedCountryIds ? new Set(excludedCountryIds) : null;

  return COUNTRIES.filter((country) => {
    if (!contSet.has(country.cont)) return false;
    if (allowedSet && !allowedSet.has(country.id)) return false;
    if (excludedSet && excludedSet.has(country.id)) return false;
    return true;
  });
}

export function validateCountryPool(
  poolCountries: Country[],
  ruleId: RuleId,
  ruleSettings: RuleSettings
): PoolValidationResult {
  const components = getConnectedComponents(poolCountries, ruleId, ruleSettings);
  const largestComponentSize = components[0]?.length ?? 0;
  const isolatedCountries = components
    .filter((comp) => comp.length === 1)
    .flat();
  const tooSmall = poolCountries.length < 10;
  const tooFragmented = largestComponentSize < 10;

  return {
    totalCount: poolCountries.length,
    largestComponentSize,
    components,
    isolatedCountries,
    tooSmall,
    tooFragmented,
    hasWarning: tooSmall || tooFragmented || isolatedCountries.length > 0,
  };
}
