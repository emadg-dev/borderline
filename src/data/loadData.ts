import baseData from '../../borderline_data.json';
import extensionData from '../../borderline_data.extension.json';
import appData from '../../public/assets/aistudio/borderline_data_85bf8817.json';
import type {BorderlineData, Continent, Country, GeoContinent} from '../types/game';

type GroupPatch = Record<string, string[] | {label: string; members: string[]}>;
type Extension = {
  continentPolicy?: {oceania?: 'merge_into_asia' | 'separate'};
  countries?: Country[];
  countryOverrides?: Record<string, Partial<Country> & {status?: Country['status']; geoCont?: GeoContinent}>;
  transcontinental?: Record<string, Continent[]>;
  groupAdditions?: Record<string, GroupPatch>;
  mapHints?: Record<string, unknown>;
  modeHints?: Record<string, unknown>;
  links?: {fixed?: [string, string, string][]; sea?: [string, string, number][]};
};

const base = baseData as unknown as BorderlineData;
const extension = extensionData as unknown as Extension;

function mergeHintObjects<T>(baseValue: T, patchValue: unknown): T {
  if (Array.isArray(baseValue) && Array.isArray(patchValue)) {
    return [...new Set([...baseValue, ...patchValue])] as T;
  }
  if (
    baseValue && patchValue &&
    typeof baseValue === 'object' && typeof patchValue === 'object' &&
    !Array.isArray(baseValue) && !Array.isArray(patchValue)
  ) {
    const result: Record<string, unknown> = {...(baseValue as Record<string, unknown>)};
    for (const [key, value] of Object.entries(patchValue)) {
      result[key] = key in result
        ? mergeHintObjects(result[key], value)
        : value;
    }
    return result as T;
  }
  return (patchValue ?? baseValue) as T;
}

function mergeGroups(baseGroups: BorderlineData['groups'], additions: Extension['groupAdditions']): BorderlineData['groups'] {
  const groups = structuredClone(baseGroups) as BorderlineData['groups'];
  if (!additions) return groups;

  for (const [category, patches] of Object.entries(additions)) {
    const target = groups[category as keyof BorderlineData['groups']] as Record<string, {label: string; members: string[]}>;
    for (const [groupId, patch] of Object.entries(patches)) {
      const existing = target[groupId];
      if (Array.isArray(patch)) {
        if (!existing) throw new Error(`Cannot add members to missing ${category}.${groupId}`);
        existing.members = [...new Set([...existing.members, ...patch])];
      } else if (existing) {
        existing.label = patch.label || existing.label;
        existing.members = [...new Set([...existing.members, ...patch.members])];
      } else {
        target[groupId] = {label: patch.label, members: [...new Set(patch.members)]};
      }
    }
  }
  return groups;
}

export function loadBorderlineData(
  baseInput: BorderlineData = base,
  extensionInput: Extension = extension,
): BorderlineData {
  const policy = extensionInput.continentPolicy?.oceania ?? 'separate';
  const overrides = extensionInput.countryOverrides ?? {};
  const normalizeCountry = (country: Country): Country => {
    const override = overrides[country.id] ?? {};
    const geoCont: GeoContinent = override.geoCont ?? country.geoCont ?? (country.cont as GeoContinent);
    const cont: Continent = geoCont === 'Oceania'
      ? policy === 'merge_into_asia' ? 'Asia' : 'Australia'
      : geoCont;
    return {
      ...country,
      ...override,
      geoCont,
      cont,
      status: override.status ?? country.status ?? (country.id === 'VAT' ? 'observer' : 'un_member'),
      b: Array.isArray(country.b) ? country.b : [],
    };
  };

  const countries = [
    ...baseInput.countries.map(normalizeCountry),
    ...(extensionInput.countries ?? []).map(normalizeCountry),
  ];
  const transcontinental = {
    ...baseInput.transcontinental,
    ...(extensionInput.transcontinental ?? {}),
  };
  const continents = (baseInput.continents as Array<Continent | 'Oceania'>)
    .map((continent): Continent | null => continent === 'Oceania'
      ? policy === 'merge_into_asia' ? null : 'Australia'
      : continent)
    .filter((continent): continent is Continent => continent !== null)
    .filter((continent) => countries.some((country) => country.cont === continent));

  return {
    ...baseInput,
    continents,
    countries,
    transcontinental,
    continentPolicy: extensionInput.continentPolicy ?? {oceania: 'separate'},
    groups: mergeGroups(baseInput.groups, extensionInput.groupAdditions),
    mapHints: mergeHintObjects(baseInput.mapHints ?? {}, extensionInput.mapHints ?? {}),
    modeHints: mergeHintObjects(
      baseInput.modeHints ?? (appData as unknown as BorderlineData).modeHints,
      extensionInput.modeHints ?? {},
    ),
    links: {
      fixed: extensionInput.links?.fixed ?? [],
      sea: extensionInput.links?.sea ?? [],
    },
  } as BorderlineData;
}

export const LOADED_BORDERLINE_DATA = loadBorderlineData();
