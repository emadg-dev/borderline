import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {
  DEFAULT_RULE_SETTINGS,
  compatible,
  explainCompatibility,
} from '../index';

function c(id: string) {
  const country = COUNTRIES_BY_ID.get(id);
  if (!country) throw new Error(`Missing country: ${id}`);
  return country;
}

describe('compatible() helper', () => {
  it('never treats a country as compatible with itself', () => {
    expect(compatible(c('FRA'), c('FRA'), 'land_border', DEFAULT_RULE_SETTINGS)).toBe(false);
    expect(compatible(c('FRA'), c('FRA'), 'population_tier', DEFAULT_RULE_SETTINGS)).toBe(false);
    expect(compatible(c('FRA'), c('FRA'), 'continent', DEFAULT_RULE_SETTINGS)).toBe(false);
    expect(explainCompatibility(c('FRA'), c('FRA'), 'land_border')).toBeNull();
  });

  it('delegates correctly across rule types and settings', () => {
    expect(compatible(c('FRA'), c('ESP'), 'land_border', DEFAULT_RULE_SETTINGS)).toBe(true);
    expect(compatible(c('FRA'), c('BRA'), 'land_border', DEFAULT_RULE_SETTINGS)).toBe(false);

    expect(compatible(c('FRA'), c('SEN'), 'language', DEFAULT_RULE_SETTINGS)).toBe(true);
    expect(explainCompatibility(c('FRA'), c('SEN'), 'language')).toContain('French');

    expect(
      compatible(c('FRA'), c('USA'), 'organization', {
        ...DEFAULT_RULE_SETTINGS,
        activeOrganizations: ['NATO'],
      })
    ).toBe(true);
    expect(
      compatible(c('FRA'), c('USA'), 'organization', {
        ...DEFAULT_RULE_SETTINGS,
        activeOrganizations: ['EU'],
      })
    ).toBe(false);

    expect(
      compatible(c('USA'), c('CAN'), 'currency', {
        ...DEFAULT_RULE_SETTINGS,
        useCurrencyFamilies: false,
      })
    ).toBe(false);
    expect(
      compatible(c('USA'), c('CAN'), 'currency', {
        ...DEFAULT_RULE_SETTINGS,
        useCurrencyFamilies: true,
      })
    ).toBe(true);
  });
});
