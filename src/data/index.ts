import {LOADED_BORDERLINE_DATA} from './loadData';
import type {BorderlineData, ConnectionLevel, Continent, Country, RuleId} from '../types/game';

export const BORDERLINE_DATA: BorderlineData = LOADED_BORDERLINE_DATA;
export const CONTINENTS: Continent[] = BORDERLINE_DATA.continents;
export const COUNTRIES: Country[] = BORDERLINE_DATA.countries;
export const RULES = BORDERLINE_DATA.rules;
export const GROUPS = BORDERLINE_DATA.groups;
export const TRANSCONTINENTAL = BORDERLINE_DATA.transcontinental;
export const MODE_HINTS = BORDERLINE_DATA.modeHints;

export const COUNTRIES_BY_ID: ReadonlyMap<string, Country> = new Map(
  COUNTRIES.map((country) => [country.id, country])
);

export function getCountryDisplayName(country: Country): string {
  return country.short ?? country.n;
}

export function getCountryContinents(country: Country): Continent[] {
  const extra = TRANSCONTINENTAL[country.id] ?? [];
  return [country.cont, ...extra];
}

export function getBestScoreStorageKey(
  ruleId: RuleId,
  continents: Continent[]
): string {
  const sorted = [...continents].sort().join(',');
  return `borderline:best:${ruleId}:${sorted}`;
}

export function getModeBestScoreStorageKey(
  modeId: string,
  ruleOrRules: RuleId | readonly RuleId[] | 'none',
  continents: Continent[],
  connectionLevel?: ConnectionLevel
): string {
  if (modeId === 'merge') {
    const singleRule: RuleId = Array.isArray(ruleOrRules)
      ? (ruleOrRules[0] ?? 'land_border')
      : ruleOrRules === 'none'
        ? 'land_border'
        : (ruleOrRules as RuleId);
    const baseKey = getBestScoreStorageKey(singleRule, continents);
    return connectionLevel ? `${baseKey}:connection-${connectionLevel}` : baseKey;
  }
  const ruleKey = Array.isArray(ruleOrRules)
    ? ruleOrRules.length > 0
      ? [...ruleOrRules].sort().join(',')
      : 'none'
    : String(ruleOrRules);
  const sorted = [...continents].sort().join(',');
  const baseKey = `borderline:best:${modeId}:${ruleKey}:${sorted}`;
  return connectionLevel ? `${baseKey}:connection-${connectionLevel}` : baseKey;
}

export function getDailyBestScoreStorageKey(modeId: string): string {
  return `borderline:best:daily:${modeId}`;
}
