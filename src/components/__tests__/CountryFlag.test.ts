import {describe, expect, it} from 'vitest';
import {getCountryFlagUrl} from '../CountryFlag';

describe('getCountryFlagUrl', () => {
  it('uses the local ISO3 SVG asset for Iran', () => {
    expect(getCountryFlagUrl('IR', 'IRN')).toBe('/flags/IRN.svg');
    expect(getCountryFlagUrl('ir', 'irn')).toBe('/flags/IRN.svg');
  });

  it('uses local ISO3 SVG assets for other countries', () => {
    expect(getCountryFlagUrl('FR', 'FRA')).toBe('/flags/FRA.svg');
    expect(getCountryFlagUrl('DE', 'DEU')).toBe('/flags/DEU.svg');
  });

  it('does not construct remote flag URLs when only ISO2 is provided', () => {
    expect(getCountryFlagUrl('DE')).toBe('/flags/DEU.svg');
  });
});
