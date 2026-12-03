import type {ModeId, RuleId} from '../types/game';

const ACTIVE_USER_KEY = 'borderline:account:active-user:v1';
const PENDING_RUNS_KEY = 'borderline:account:pending-runs:v1';

export interface CompletedRunSyncInput {
  modeId: ModeId;
  ruleId: RuleId | null;
  won: boolean;
  score: number;
  mistakesUsed: number;
  correctActions: number;
  totalActions: number;
}

interface PendingRun extends CompletedRunSyncInput {
  clientRunId: string;
  userId: string;
  completedAt: number;
}

function readPendingRuns(): PendingRun[] {
  try {
    const raw = localStorage.getItem(PENDING_RUNS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PendingRun =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof item.clientRunId === 'string' &&
      typeof item.userId === 'string' &&
      typeof item.modeId === 'string'
    );
  } catch {
    return [];
  }
}

function writePendingRuns(runs: PendingRun[]): void {
  try {
    localStorage.setItem(PENDING_RUNS_KEY, JSON.stringify(runs.slice(-500)));
  } catch {
    // Keep the game playable if local storage is full or unavailable.
  }
}

function createClientRunId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function setActiveAccount(userId: string): void {
  try {
    localStorage.setItem(ACTIVE_USER_KEY, userId);
  } catch {
    // Authentication itself does not depend on this offline sync hint.
  }
  void flushPendingRuns(userId);
}

export function clearActiveAccount(): void {
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function removePendingRunsForUser(userId: string): void {
  writePendingRuns(readPendingRuns().filter((run) => run.userId !== userId));
}

export function queueCompletedRun(input: CompletedRunSyncInput): void {
  let userId: string | null = null;
  try {
    userId = localStorage.getItem(ACTIVE_USER_KEY);
  } catch {
    return;
  }
  if (!userId) return;

  const run: PendingRun = {
    ...input,
    clientRunId: createClientRunId(),
    userId,
    completedAt: Date.now(),
  };
  writePendingRuns([...readPendingRuns(), run]);
  void flushPendingRuns(userId);
}

let activeFlush: Promise<void> | null = null;

export async function flushPendingRuns(userId: string): Promise<void> {
  if (activeFlush) {
    await activeFlush;
    return;
  }
  const pending = readPendingRuns().filter((run) => run.userId === userId);
  if (pending.length === 0) return;

  activeFlush = (async () => {
    const batch = pending.slice(0, 50);
    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          runs: batch.map(({userId: _userId, ...run}) => run),
        }),
      });
      if (!response.ok) return;
      const ids = new Set(batch.map((run) => run.clientRunId));
      writePendingRuns(readPendingRuns().filter((run) => !ids.has(run.clientRunId)));
    } catch {
      // Keep the queue for the next successful connection.
    }
  })();

  try {
    await activeFlush;
  } finally {
    activeFlush = null;
  }
}
