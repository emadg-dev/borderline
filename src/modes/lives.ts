import type {MistakesLimit} from '../types/game';

export interface MistakeOutcome {
  mistakesUsed: number;
  remainingLives: number | 'unlimited';
  outOfLives: boolean;
}

export function getRemainingLives(
  mistakesUsed: number,
  mistakesAllowed: MistakesLimit
): number | 'unlimited' {
  if (mistakesAllowed === 'unlimited') {
    return 'unlimited';
  }
  return Math.max(0, mistakesAllowed - mistakesUsed);
}

export function isOutOfLives(
  mistakesUsed: number,
  mistakesAllowed: MistakesLimit
): boolean {
  if (mistakesAllowed === 'unlimited') {
    return false;
  }
  return mistakesUsed >= mistakesAllowed;
}

export function recordMistake(
  mistakesUsed: number,
  mistakesAllowed: MistakesLimit
): MistakeOutcome {
  const nextUsed = mistakesUsed + 1;
  return {
    mistakesUsed: nextUsed,
    remainingLives: getRemainingLives(nextUsed, mistakesAllowed),
    outOfLives: isOutOfLives(nextUsed, mistakesAllowed),
  };
}
