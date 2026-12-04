import {describe, expect, it} from 'vitest';
import {getInfoContent} from '../InfoPopup';

describe('InfoPopup content', () => {
  it('explains that Oceania is merged into Asia in the continent rule help', () => {
    const content = getInfoContent({kind: 'rule', id: 'continent'});
    expect(content.title).toBe('Continent');
    expect(content.description).toContain('Oceania is merged into Asia');
    expect(content.description).toContain('Australia, New Zealand, and Pacific island countries');
  });

  it('explains that Neighbors follows the selected connection level', () => {
    const content = getInfoContent({kind: 'mode', id: 'neighbors'});
    expect(content.example).toContain('selected connection level');
  });

  it('moves currency-family guidance into its information popup', () => {
    const content = getInfoContent({kind: 'setting', id: 'currency_families'});
    expect(content.title).toBe('Currency families');
    expect(content.description).toContain('franc, dinar, peso, dollar, and rupee');
  });
});
