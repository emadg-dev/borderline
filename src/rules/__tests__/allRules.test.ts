import {describe, expect, it} from 'vitest';
import {COUNTRIES_BY_ID} from '../../data';
import {
  getPoolCountriesForSelection,
  validateCountryPool,
} from '../../game/poolValidation';
import {DEFAULT_RULE_SETTINGS, canMerge, explainMerge} from '../index';

function c(id: string) {
  const country = COUNTRIES_BY_ID.get(id);
  if (!country) throw new Error(`Missing country: ${id}`);
  return country;
}

describe('all modular merge rules', () => {
  it('language: merges countries sharing a language group', () => {
    expect(canMerge([c('FRA')], [c('SEN')], 'language')).toBe(true);
    expect(explainMerge([c('FRA')], [c('SEN')], 'language')).toContain(
      'French'
    );
    expect(canMerge([c('FRA')], [c('JPN' in {} ? 'JPN' : 'THA')], 'language')).toBe(false);
  });

  it('flag_colors: respects minSharedColors setting (1, 2, 3)', () => {
    // FRA = BWR, USA = RWB (3 shared), NGA = GW (1 shared: W)
    expect(
      canMerge([c('FRA')], [c('NGA')], 'flag_colors', {
        ...DEFAULT_RULE_SETTINGS,
        minSharedColors: 2,
      })
    ).toBe(false);

    expect(
      canMerge([c('FRA')], [c('NGA')], 'flag_colors', {
        ...DEFAULT_RULE_SETTINGS,
        minSharedColors: 1,
      })
    ).toBe(true);

    expect(
      canMerge([c('FRA')], [c('USA')], 'flag_colors', {
        ...DEFAULT_RULE_SETTINGS,
        minSharedColors: 3,
      })
    ).toBe(true);
  });

  it('continent: merges same continent including transcontinental extras', () => {
    // RUS is cont=Europe, transcontinental=['Asia']
    expect(canMerge([c('RUS')], [c('CHN')], 'continent')).toBe(true);
    expect(canMerge([c('RUS')], [c('FRA')], 'continent')).toBe(true);
    // EGY is cont=Africa, transcontinental=['Asia']
    expect(canMerge([c('EGY')], [c('JOR')], 'continent')).toBe(true);
    expect(canMerge([c('FRA')], [c('BRA')], 'continent')).toBe(false);
  });

  it('capital_initial: matches capitals with same starting letter', () => {
    // Paris (FRA) vs Prague (CZE) -> P
    expect(canMerge([c('FRA')], [c('CZE')], 'capital_initial')).toBe(true);
    expect(explainMerge([c('FRA')], [c('CZE')], 'capital_initial')).toBe(
      'Paris and Prague both start with P'
    );
    // Paris vs Berlin (DEU)
    expect(canMerge([c('FRA')], [c('DEU')], 'capital_initial')).toBe(false);
  });

  it('population_tier: compares summed group population tiers', () => {
    // FRA (68M -> 60-150M) vs GBR (69M -> 60-150M) -> same tier
    expect(canMerge([c('FRA')], [c('GBR')], 'population_tier')).toBe(true);
    // BEL (11.8M) + NLD (17.9M) = 29.7M (25-60M) vs POL (37.6M -> 25-60M)
    expect(
      canMerge([c('BEL'), c('NLD')], [c('POL')], 'population_tier')
    ).toBe(true);
    // FRA (68M) vs AND (0.08M) -> different tiers
    expect(canMerge([c('FRA')], [c('AND')], 'population_tier')).toBe(false);
  });

  it('currency: supports exact currency and optional currency families', () => {
    // FRA & DEU both use EUR
    expect(canMerge([c('FRA')], [c('DEU')], 'currency')).toBe(true);
    // USA & CAN both use dollar family, not exact
    expect(
      canMerge([c('USA')], [c('CAN')], 'currency', {
        ...DEFAULT_RULE_SETTINGS,
        useCurrencyFamilies: false,
      })
    ).toBe(false);
    expect(
      canMerge([c('USA')], [c('CAN')], 'currency', {
        ...DEFAULT_RULE_SETTINGS,
        useCurrencyFamilies: true,
      })
    ).toBe(true);
  });

  it('organization: respects activeOrganizations list', () => {
    // FRA & USA are both in NATO
    expect(
      canMerge([c('FRA')], [c('USA')], 'organization', {
        ...DEFAULT_RULE_SETTINGS,
        activeOrganizations: ['NATO'],
      })
    ).toBe(true);

    expect(
      canMerge([c('FRA')], [c('USA')], 'organization', {
        ...DEFAULT_RULE_SETTINGS,
        activeOrganizations: ['EU'],
      })
    ).toBe(false);
  });

  it('validates pool connectivity and identifies isolated countries', () => {
    const southAmerica = getPoolCountriesForSelection(['South America']);
    const saCurrency = validateCountryPool(
      southAmerica,
      'currency',
      {...DEFAULT_RULE_SETTINGS, useCurrencyFamilies: false}
    );
    // In South America, only ECU uses USD; most others have unique currencies in exact mode
    expect(saCurrency.tooFragmented).toBe(true);
    expect(saCurrency.isolatedCountries.length).toBeGreaterThan(0);

    const europeBorders = validateCountryPool(
      getPoolCountriesForSelection(['Europe']),
      'land_border',
      DEFAULT_RULE_SETTINGS
    );
    expect(europeBorders.tooSmall).toBe(false);
    expect(europeBorders.tooFragmented).toBe(false);
    expect(europeBorders.isolatedCountries.map((country) => country.id).sort()).toEqual([
      'CYP',
      'ISL',
      'MLT',
    ]);
  });
});
