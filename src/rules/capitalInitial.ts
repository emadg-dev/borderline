import type {Country} from '../types/game';
import type {RuleEvaluation} from './types';

export function evaluateCapitalInitial(
  a: Country[],
  b: Country[]
): RuleEvaluation {
  for (const countryA of a) {
    const initialA = countryA.cap.trim().charAt(0).toUpperCase();
    if (!initialA) continue;
    for (const countryB of b) {
      if (countryA.id === countryB.id) continue;
      const initialB = countryB.cap.trim().charAt(0).toUpperCase();
      if (initialA === initialB) {
        return {
          valid: true,
          reason: `${countryA.cap} and ${countryB.cap} both start with ${initialA}`,
        };
      }
    }
  }
  return {valid: false};
}
