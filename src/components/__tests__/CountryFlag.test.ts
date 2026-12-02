import {describe, expect, it} from 'vitest';
import {getCountryFlagUrl} from '../CountryFlag';

describe('getCountryFlagUrl', () => {
  it('uses the Lion and Sun flag override for Iran (IRN / IR)', () => {
    const expected =
      'https://commons.wikimedia.org/wiki/Special:FilePath/State_flag_of_Iran_(1964–1980).svg';
    expect(getCountryFlagUrl('IR')).toBe(expected);
    expect(getCountryFlagUrl('ir')).toBe(expected);
    expect(getCountryFlagUrl('IR', 'IRN')).toBe(expected);
    expect(getCountryFlagUrl('XX', 'irn')).toBe(expected);
  });

  it('uses flag-icons 4x3 SVG for other countries', () => {
    expect(getCountryFlagUrl('FR')).toBe(
      'https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/4x3/fr.svg'
    );
    expect(getCountryFlagUrl('DE', 'DEU')).toBe(
      'https://cdn.jsdelivr.net/gh/lipis/flag-icons/flags/4x3/de.svg'
    );
  });
});
