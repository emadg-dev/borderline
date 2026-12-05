import {describe, expect, it} from 'vitest';
import {BORDERLINE_DATA, CONTINENTS, COUNTRIES} from '../index';
import quartetsData from '../../../public/assets/aistudio/quartets_data.json';
import quartetsPatch from '../../../quartets_data.patch.json';

const EXPECTED_ADDITIONS = [
  'CYP','ISL','MLT','BHR','JPN','MDV','PHL','SGP','LKA','CPV','COM','MDG','MUS','STP','SYC',
  'ATG','BHS','BRB','CUB','DMA','GRD','JAM','KNA','LCA','VCT','TTO',
  'AUS','FJI','KIR','MHL','FSM','NRU','NZL','PLW','WSM','SLB','TON','TUV','VUT',
];

describe('country extension and merged dataset', () => {
  it('loads exactly 194 countries with unique ISO identifiers and correct status counts', () => {
    expect(COUNTRIES).toHaveLength(194);
    expect(new Set(COUNTRIES.map((country) => country.id)).size).toBe(194);
    expect(new Set(COUNTRIES.map((country) => country.a2)).size).toBe(194);
    expect(COUNTRIES.filter((country) => country.status === 'un_member')).toHaveLength(193);
    expect(COUNTRIES.filter((country) => country.status === 'observer').map((country) => country.id)).toEqual(['VAT']);
    const baseIds = new Set(COUNTRIES.map((country) => country.id));
    expect(EXPECTED_ADDITIONS.filter((id) => baseIds.has(id))).toHaveLength(39);
  });

  it('derives displayed continents from geoCont and the active continent policy', () => {
    expect(BORDERLINE_DATA.continentPolicy?.oceania).toBe('separate');
    expect(CONTINENTS).toContain('Australia');
    expect(CONTINENTS).toEqual(['Africa','Asia','Europe','North America','South America','Australia']);
    const australiaContinentIds = ['PNG','AUS','FJI','KIR','MHL','FSM','NRU','NZL','PLW','WSM','SLB','TON','TUV','VUT'];
    expect(COUNTRIES.filter((country) => country.geoCont === 'Oceania')).toHaveLength(14);
    expect(COUNTRIES.filter((country) => country.cont === 'Australia').map((country) => country.id))
      .toEqual(expect.arrayContaining(australiaContinentIds));
    expect(COUNTRIES.filter((country) => country.cont === 'Asia').map((country) => country.id))
      .toEqual(expect.arrayContaining(['JPN']));
    expect(COUNTRIES.filter((country) => country.cont === 'Asia' && country.geoCont === 'Oceania')).toHaveLength(0);
    const counts = Object.fromEntries(CONTINENTS.map((continent) => [continent, COUNTRIES.filter((country) => country.cont === continent).length]));
    expect(Object.keys(counts)).toEqual(CONTINENTS);
    expect(counts.Australia).toBe(14);
    expect(COUNTRIES.find((country) => country.id === 'CYP')?.cont).toBe('Europe');
    expect(BORDERLINE_DATA.transcontinental.CYP).toEqual(['Asia']);
  });

  it('preserves empty island border arrays and symmetric base land borders', () => {
    for (const country of COUNTRIES) {
      expect(Array.isArray(country.b)).toBe(true);
      for (const neighborId of country.b) {
        expect(COUNTRIES.find((neighbor) => neighbor.id === neighborId)?.b).toContain(country.id);
      }
    }
    for (const id of EXPECTED_ADDITIONS) {
      expect(COUNTRIES.find((country) => country.id === id)?.b).toEqual([]);
    }
  });

  it('unions group additions without duplicate, empty, or unknown members', () => {
    const countryIds = new Set(COUNTRIES.map((country) => country.id));
    for (const [category, groups] of Object.entries(BORDERLINE_DATA.groups)) {
      for (const [groupId, group] of Object.entries(groups)) {
        expect(group.members.length, `${category}.${groupId} must not be empty`).toBeGreaterThan(0);
        expect(new Set(group.members).size, `${category}.${groupId} has duplicate members`).toBe(group.members.length);
        for (const member of group.members) expect(countryIds.has(member), `${category}.${groupId}: ${member}`).toBe(true);
      }
    }
    expect(BORDERLINE_DATA.groups.currency_exact.AUD.members).toEqual(['AUS','KIR','NRU','TUV']);
    expect(BORDERLINE_DATA.groups.currency_exact.XCD.members).toEqual(['ATG','DMA','GRD','KNA','LCA','VCT']);
    expect(BORDERLINE_DATA.groups.organization.PACIFIC_ISLANDS_FORUM.members).toContain('FJI');
    expect(BORDERLINE_DATA.groups.organization.CARICOM.members).toContain('TTO');
  });

  it('keeps current Quartets buckets valid against the expanded country pool', () => {
    const countryIds = new Set(COUNTRIES.map((country) => country.id));
    for (const bucket of quartetsData.buckets) {
      expect(bucket.members.length, bucket.id).toBeGreaterThanOrEqual(4);
      expect(bucket.members.every((id) => countryIds.has(id)), bucket.id).toBe(true);
      expect(bucket.avoid.every((id) => countryIds.has(id)), `${bucket.id} avoid`).toBe(true);
    }
    for (const id of Object.keys(quartetsData.fame)) expect(countryIds.has(id), `fame:${id}`).toBe(true);
    expect(Object.keys(quartetsPatch.fame).sort()).toEqual([...EXPECTED_ADDITIONS].sort());
    for (const [bucketId, ids] of Object.entries(quartetsPatch.bucketAdditions)) {
      expect(quartetsData.buckets.some((bucket) => bucket.id === bucketId), bucketId).toBe(true);
      expect(ids.every((id) => countryIds.has(id)), `${bucketId} additions`).toBe(true);
    }
    for (const [bucketId, ids] of Object.entries(quartetsPatch.avoidAdditions)) {
      expect(quartetsData.buckets.some((bucket) => bucket.id === bucketId), bucketId).toBe(true);
      expect(ids.every((id) => countryIds.has(id)), `${bucketId} avoids`).toBe(true);
    }
  });
});
