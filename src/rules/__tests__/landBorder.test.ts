import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {canMerge, explainMerge} from '../index';

function getCountry(id: string) {
  const country = COUNTRIES_BY_ID.get(id);
  if (!country) throw new Error(`Missing country ${id}`);
  return country;
}

describe('land_border rule', () => {
  it('allows merging two countries that share a land border', () => {
    const fra = getCountry('FRA');
    const esp = getCountry('ESP');
    expect(canMerge([fra], [esp], 'land_border')).toBe(true);
    expect(explainMerge([fra], [esp], 'land_border')).toBe(
      'France and Spain share a land border'
    );
  });

  it('rejects two countries that do not share a land border', () => {
    const fra = getCountry('FRA');
    const gbr = getCountry('GBR');
    expect(canMerge([fra], [gbr], 'land_border')).toBe(false);
    expect(explainMerge([fra], [gbr], 'land_border')).toBeNull();
  });

  it('allows merging groups if any member in A borders any member in B', () => {
    const gbr = getCountry('GBR');
    const irl = getCountry('IRL');
    const fra = getCountry('FRA');
    const deu = getCountry('DEU');

    expect(canMerge([gbr, irl], [fra, deu], 'land_border')).toBe(false);

    const esp = getCountry('ESP');
    expect(canMerge([fra, deu], [esp], 'land_border')).toBe(true);
  });

  it('returns false for empty groups', () => {
    const fra = getCountry('FRA');
    expect(canMerge([], [fra], 'land_border')).toBe(false);
  });
});
