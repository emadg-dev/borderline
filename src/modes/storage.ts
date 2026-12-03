import type {MistakesLimit, ModeId, RuleId} from '../types/game';
import {getUtcDateKey} from './rng';

export const STATS_STORAGE_KEY = 'borderline:stats:v1';
export const DAILY_STORAGE_PREFIX = 'borderline:daily:v1:';
const BEST_STORAGE_PREFIX = 'borderline:best:';

export interface DailyResult {
  dateKey: string;
  modeId: ModeId;
  modeTitle: string;
  ruleLabel?: string;
  result: 'won' | 'lost';
  score: number;
  mistakesUsed: number;
  mistakesAllowed: MistakesLimit;
  didYouKnow: string;
  detailLine?: string;
  shareText?: string;
  completedAt: number;
}

export interface StatsBucket {
  plays: number;
  wins: number;
  bestScore: number;
  totalMistakes: number;
  correctActions: number;
  totalActions: number;
}

export interface BorderlineStats {
  byMode: Partial<Record<ModeId, StatsBucket>>;
  byRule: Partial<Record<RuleId, StatsBucket>>;
}

export interface RunStatsInput {
  modeId: ModeId;
  ruleId: RuleId | null;
  won: boolean;
  score: number;
  mistakesUsed: number;
  correctActions: number;
  totalActions: number;
}

export function createEmptyStatsBucket(): StatsBucket {
  return {
    plays: 0,
    wins: 0,
    bestScore: 0,
    totalMistakes: 0,
    correctActions: 0,
    totalActions: 0,
  };
}

export function createEmptyStats(): BorderlineStats {
  return {
    byMode: {},
    byRule: {},
  };
}

function mergeBucket(
  prev: StatsBucket | undefined,
  input: RunStatsInput
): StatsBucket {
  const base = prev ?? createEmptyStatsBucket();
  const safeCorrect = Math.max(0, input.correctActions);
  const safeTotal = Math.max(safeCorrect, input.totalActions);
  return {
    plays: base.plays + 1,
    wins: base.wins + (input.won ? 1 : 0),
    bestScore: Math.max(base.bestScore, input.score),
    totalMistakes: base.totalMistakes + Math.max(0, input.mistakesUsed),
    correctActions: base.correctActions + safeCorrect,
    totalActions: base.totalActions + safeTotal,
  };
}

export function recordStatsRun(
  stats: BorderlineStats,
  input: RunStatsInput
): BorderlineStats {
  const nextByMode: Partial<Record<ModeId, StatsBucket>> = {
    ...stats.byMode,
    [input.modeId]: mergeBucket(stats.byMode[input.modeId], input),
  };

  const nextByRule: Partial<Record<RuleId, StatsBucket>> = {...stats.byRule};
  if (input.ruleId) {
    nextByRule[input.ruleId] = mergeBucket(stats.byRule[input.ruleId], input);
  }

  return {
    byMode: nextByMode,
    byRule: nextByRule,
  };
}

export function getAccuracyPercent(bucket: StatsBucket | undefined): number {
  if (!bucket || bucket.totalActions <= 0) return 0;
  return Math.round((bucket.correctActions / bucket.totalActions) * 100);
}

export function getAverageMistakes(bucket: StatsBucket | undefined): number {
  if (!bucket || bucket.plays <= 0) return 0;
  return Number((bucket.totalMistakes / bucket.plays).toFixed(1));
}

export function readStats(): BorderlineStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as Partial<BorderlineStats>;
    return {
      byMode: parsed.byMode ?? {},
      byRule: parsed.byRule ?? {},
    };
  } catch {
    return createEmptyStats();
  }
}

export function saveStatsRun(input: RunStatsInput): BorderlineStats {
  const current = readStats();
  const next = recordStatsRun(current, input);
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function getDailyResultStorageKey(
  modeId: ModeId,
  dateKey: string = getUtcDateKey()
): string {
  return `${DAILY_STORAGE_PREFIX}${dateKey}:${modeId}`;
}

export function readDailyResult(
  modeId: ModeId,
  dateKey: string = getUtcDateKey()
): DailyResult | null {
  try {
    const raw = localStorage.getItem(getDailyResultStorageKey(modeId, dateKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyResult>;
    if (
      !parsed ||
      typeof parsed.score !== 'number' ||
      (parsed.result !== 'won' && parsed.result !== 'lost')
    ) {
      return null;
    }
    return parsed as DailyResult;
  } catch {
    return null;
  }
}

export function writeDailyResult(entry: DailyResult): void {
  try {
    localStorage.setItem(
      getDailyResultStorageKey(entry.modeId, entry.dateKey),
      JSON.stringify(entry)
    );
  } catch {
    // Ignore storage errors
  }
}

export function buildDailyShareText(entry: DailyResult): string {
  if (entry.shareText) return entry.shareText;
  const mistakesLabel =
    entry.mistakesAllowed === 'unlimited'
      ? `${entry.mistakesUsed}`
      : `${entry.mistakesUsed}/${entry.mistakesAllowed}`;
  const header = `Borderline Daily (${entry.dateKey})`;
  const modeLine = entry.ruleLabel
    ? `${entry.modeTitle} · ${entry.ruleLabel}`
    : entry.modeTitle;
  const resultLabel = entry.result === 'won' ? 'Solved' : 'Out of lives';
  const statsParts = [
    resultLabel,
    `Score ${entry.score}`,
    `Mistakes ${mistakesLabel}`,
  ];
  if (entry.detailLine) {
    statsParts.push(entry.detailLine);
  }
  return `${header}\n${modeLine}\n${statsParts.join(' · ')}`;
}

export function eraseAllUserData(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key === STATS_STORAGE_KEY ||
        key.startsWith(DAILY_STORAGE_PREFIX) ||
        key.startsWith(BEST_STORAGE_PREFIX)
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
