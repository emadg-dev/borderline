import {generateSeedString, hashSeed, nextRng, randomInt} from '../game/rng';
import type {ModeId} from '../types/game';

export interface SeededRng {
  readonly seed: string;
  next(): number;
  int(maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  fork(suffix: string): SeededRng;
}

export function createSeededRng(seed: string = generateSeedString()): SeededRng {
  let state = hashSeed(seed);

  return {
    seed,
    next(): number {
      const roll = nextRng(state);
      state = roll.nextState;
      return roll.value;
    },
    int(maxExclusive: number): number {
      if (maxExclusive <= 0) {
        throw new Error(`maxExclusive must be > 0, received ${maxExclusive}`);
      }
      const roll = randomInt(state, maxExclusive);
      state = roll.nextState;
      return roll.value;
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error('Cannot pick from empty array');
      }
      const idx = this.int(items.length);
      return items[idx];
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = this.int(i + 1);
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
    fork(suffix: string): SeededRng {
      return createSeededRng(`${seed}:${suffix}`);
    },
  };
}

export function getUtcDateKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getUtcDailySeed(modeId: ModeId, date: Date = new Date()): string {
  return `daily-${getUtcDateKey(date)}-${modeId}`;
}
