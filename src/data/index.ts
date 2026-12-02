import rawData from '../../public/assets/aistudio/borderline_data_85bf8817.json';
import type {BorderlineData, Continent, Country, RuleId} from '../types/game';

const sourceData = rawData as unknown as BorderlineData;
const playableSourceCountries = sourceData.countries.filter(
  (country) => country.cont !== 'Oceania'
);
const playableCountryIds = new Set(playableSourceCountries.map((country) => country.id));
const playableCountries: Country[] = playableSourceCountries.map((country) => ({
  ...country,
  b: country.b.filter((neighborId) => playableCountryIds.has(neighborId)),
}));

export const BORDERLINE_DATA: BorderlineData = {
  ...sourceData,
  continents: sourceData.continents.filter(
    (continent) =>
      continent !== 'Oceania' &&
      playableCountries.some((country) => country.cont === continent)
  ),
  countries: playableCountries,
};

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
  continents: Continent[]
): string {
  if (modeId === 'merge') {
    const singleRule: RuleId = Array.isArray(ruleOrRules)
      ? (ruleOrRules[0] ?? 'land_border')
      : ruleOrRules === 'none'
        ? 'land_border'
        : (ruleOrRules as RuleId);
    return getBestScoreStorageKey(singleRule, continents);
  }
  const ruleKey = Array.isArray(ruleOrRules)
    ? ruleOrRules.length > 0
      ? [...ruleOrRules].sort().join(',')
      : 'none'
    : String(ruleOrRules);
  const sorted = [...continents].sort().join(',');
  return `borderline:best:${modeId}:${ruleKey}:${sorted}`;
}

export function getDailyBestScoreStorageKey(modeId: string): string {
  return `borderline:best:daily:${modeId}`;
}
