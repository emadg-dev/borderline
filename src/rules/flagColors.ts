import {getCountryDisplayName} from '../data';
import type {Country, RuleSettings} from '../types/game';
import type {RuleEvaluation} from './types';

const FLAG_COLOR_NAMES: Record<string, string> = {
  R: 'red',
  W: 'white',
  G: 'green',
  B: 'blue',
  Y: 'yellow',
  K: 'black',
  O: 'orange',
};

export function evaluateFlagColors(
  a: Country[],
  b: Country[],
  settings: RuleSettings
): RuleEvaluation {
  const minShared = Math.max(1, settings.minSharedColors || 2);

  for (const countryA of a) {
    const colorsA = new Set(countryA.flag.split(''));
    for (const countryB of b) {
      if (countryA.id === countryB.id) continue;
      const colorsB = new Set(countryB.flag.split(''));
      const shared: string[] = [];
      for (const code of colorsA) {
        if (colorsB.has(code)) {
          shared.push(FLAG_COLOR_NAMES[code] ?? code);
        }
      }
      if (shared.length >= minShared) {
        return {
          valid: true,
          reason: `${getCountryDisplayName(countryA)} and ${getCountryDisplayName(countryB)} share ${shared.length} flag ${shared.length === 1 ? 'color' : 'colors'} (${shared.join(', ')})`,
        };
      }
    }
  }
  return {valid: false};
}
