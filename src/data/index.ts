import rawData from '../../public/assets/aistudio/borderline_data_85bf8817.json';
import type {BorderlineData, Continent, Country, RuleId} from '../types/game';

export const BORDERLINE_DATA = rawData as unknown as BorderlineData;

export const CONTINENTS: Continent[] = BORDERLINE_DATA.continents;
export const COUNTRIES: Country[] = BORDERLINE_DATA.countries;
export const RULES = BORDERLINE_DATA.rules;
export const GROUPS = BORDERLINE_DATA.groups;
export const TRANSCONTINENTAL = BORDERLINE_DATA.transcontinental;
export const MAP_HINTS = BORDERLINE_DATA.mapHints;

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
  ruleId: RuleId,
  continents: Continent[]
): string {
  if (modeId === 'merge') {
    return getBestScoreStorageKey(ruleId, continents);
  }
  const sorted = [...continents].sort().join(',');
  return `borderline:best:${modeId}:${ruleId}:${sorted}`;
}
