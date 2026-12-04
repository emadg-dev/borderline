import {BORDERLINE_DATA, COUNTRIES} from './index';
import type {ConnectionLevel} from '../types/game';

export const CONNECTION_LEVEL_OPTIONS: readonly {
  value: ConnectionLevel;
  label: string;
  description: string;
}[] = [
  {value: 'land', label: 'Land borders only', description: 'Countries must share a land border.'},
  {value: 'fixed', label: 'Land and fixed links', description: 'Also includes permanent bridges and causeways.'},
  {value: 'sea50', label: 'Land and sea gaps up to 50 km', description: 'Also includes nearby countries separated by up to 50 km of sea.'},
  {value: 'sea200', label: 'Land and sea gaps up to 200 km', description: 'Also includes nearby countries separated by up to 200 km of sea.'},
];

const cache = new Map<ConnectionLevel, ReadonlyMap<string, readonly string[]>>();

export function getCountryConnectionGraph(level: ConnectionLevel = 'land'): ReadonlyMap<string, readonly string[]> {
  const existing = cache.get(level);
  if (existing) return existing;
  const buckets = new Map<string, Set<string>>(
    COUNTRIES.map((country) => [country.id, new Set(country.b)])
  );
  const addEdge = (a: string, b: string) => {
    if (!buckets.has(a) || !buckets.has(b) || a === b) return;
    buckets.get(a)!.add(b);
    buckets.get(b)!.add(a);
  };
  if (level !== 'land') {
    for (const [a, b] of BORDERLINE_DATA.links?.fixed ?? []) addEdge(a, b);
  }
  if (level === 'sea50' || level === 'sea200') {
    const maxDistance = level === 'sea50' ? 50 : 200;
    for (const [a, b, distanceKm] of BORDERLINE_DATA.links?.sea ?? []) {
      if (distanceKm <= maxDistance) addEdge(a, b);
    }
  }
  const result = new Map<string, readonly string[]>();
  for (const [id, neighbors] of buckets) result.set(id, [...neighbors].sort());
  cache.set(level, result);
  return result;
}

export function getCountryConnectionNeighbors(countryId: string, level: ConnectionLevel = 'land'): readonly string[] {
  return getCountryConnectionGraph(level).get(countryId) ?? [];
}

export function filterCountriesWithConnections<T extends {id: string}>(countries: readonly T[], level: ConnectionLevel = 'land'): T[] {
  const poolIds = new Set(countries.map((country) => country.id));
  const graph = getCountryConnectionGraph(level);
  return countries.filter((country) => (graph.get(country.id) ?? []).some((id) => poolIds.has(id)));
}
