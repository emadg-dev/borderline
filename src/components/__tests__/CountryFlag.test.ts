import {describe, expect, it} from 'vitest';
import {getCountryFlagUrl} from '../CountryFlag';

describe('getCountryFlagUrl', () => {
  it('uses the local ISO3 WebP asset for Iran', () => {
    expect(getCountryFlagUrl('IR', 'IRN')).toBe('/flags/IRN.webp');
    expect(getCountryFlagUrl('ir', 'irn')).toBe('/flags/IRN.webp');
  });

  it('uses local ISO3 WebP assets for other countries', () => {
    expect(getCountryFlagUrl('FR', 'FRA')).toBe('/flags/FRA.webp');
    expect(getCountryFlagUrl('DE', 'DEU')).toBe('/flags/DEU.webp');
  });

  it('does not construct remote flag URLs when only ISO2 is provided', () => {
    expect(getCountryFlagUrl('DE')).toBe('/flags/DEU.webp');
  });
});
