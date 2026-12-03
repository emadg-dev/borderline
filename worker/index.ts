import {argon2idAsync} from '@noble/hashes/argon2.js';

interface D1Result<T = unknown> {
  results?: T[];
  success?: boolean;
  meta?: {changes?: number};
}
interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
}
interface D1Database {
  prepare(query: string): D1Statement;
}
interface AssetFetcher {
  fetch(request: Request): Promise<Response>;
}
interface Env {
  DB: D1Database;
  ASSETS: AssetFetcher;
}
interface UserRow {
  id: string;
  username: string;
  display_name: string;
  created_at: number;
}
interface UserWithHash extends UserRow {
  password_hash: string;
}

const COOKIE_NAME = '__Host-borderline_session';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const ARGON_OPTIONS = {t: 2, m: 19_456, p: 1, dkLen: 32};
const encoder = new TextEncoder();

function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value: string): Uint8Array {
  return new Uint8Array(value.match(/.{2}/g)?.map((part) => Number.parseInt(part, 16)) ?? []);
}

function randomHex(length: number): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(length)));
}

async function sha256(value: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

async function hashPassword(password: string, saltHex = randomHex(16)): Promise<string> {
  const digest = await argon2idAsync(password, hexToBytes(saltHex), ARGON_OPTIONS);
  return `argon2id$v=19$m=19456,t=2,p=1$${saltHex}$${bytesToHex(digest)}`;
}

function constantTimeHexEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 5 || parts[0] !== 'argon2id' || parts[1] !== 'v=19' ||
      parts[2] !== 'm=19456,t=2,p=1' || !/^[a-f0-9]{32}$/.test(parts[3]) ||
      !/^[a-f0-9]{64}$/.test(parts[4])) return false;
  const actual = await hashPassword(password, parts[3]);
  return constantTimeHexEqual(actual.split('$')[4], parts[4]);
}

function normalizeUsername(value: string): string {
  const normalized = value.normalize('NFKC').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
  return Array.from(normalized).slice(0, 24).join('') || 'player';
}

function publicUser(row: UserRow) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    createdAt: row.created_at,
  };
}

function requestIsSameOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  return Boolean(origin) && origin === new URL(request.url).origin;
}

function sessionCookie(token: string, maxAge: number): string {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function rateLimited(db: D1Database, request: Request, action: string): Promise<boolean> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const bucketKey = await sha256(`${action}:${ip}`);
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % 900);
  await db.prepare(
    'INSERT INTO auth_rate_limits (bucket_key, window_start, attempts) VALUES (?, ?, 1) ON CONFLICT(bucket_key, window_start) DO UPDATE SET attempts = attempts + 1'
  ).bind(bucketKey, windowStart).run();
  const row = await db.prepare(
    'SELECT attempts FROM auth_rate_limits WHERE bucket_key = ? AND window_start = ?'
  ).bind(bucketKey, windowStart).first<{attempts: number}>();
  return (row?.attempts ?? 0) > 10;
}

async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomHex(32);
  const now = Math.floor(Date.now() / 1000);
  await db.prepare(
    'INSERT INTO auth_sessions (id, user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(crypto.randomUUID(), userId, await sha256(token), now, now + SESSION_SECONDS).run();
  return token;
}

async function findSessionUser(request: Request, db: D1Database): Promise<UserRow | null> {
  const cookieHeader = request.headers.get('Cookie') ?? '';
  const token = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;

  const now = Math.floor(Date.now() / 1000);
  return db.prepare(
    'SELECT u.id, u.username, u.display_name, u.created_at FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'
  ).bind(await sha256(token), now).first<UserRow>();
}

async function handleAuth(request: Request, env: Env): Promise<Response> {
  const db = env.DB;
  const route = new URL(request.url).pathname;

  if (request.method === 'GET' && route === '/api/auth/me') {
    const user = await findSessionUser(request, db);
    return user ? json({user: publicUser(user)}) : json({user: null});
  }

  if (request.method !== 'POST') return json({error: 'Not found.'}, 404);
  if (!requestIsSameOrigin(request)) return json({error: 'Request origin rejected.'}, 403);

  if (route === '/api/auth/logout') {
    const cookieHeader = request.headers.get('Cookie') ?? '';
    const token = cookieHeader.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME}=`))
      ?.slice(COOKIE_NAME.length + 1);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      await db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?')
        .bind(await sha256(token)).run();
    }
    return json({ok: true}, 200, {'Set-Cookie': sessionCookie('', 0)});
  }

  if (route !== '/api/auth/register' && route !== '/api/auth/login' &&
      route !== '/api/auth/delete') {
    return json({error: 'Not found.'}, 404);
  }
  if (!request.headers.get('Content-Type')?.toLowerCase().includes('application/json')) {
    return json({error: 'JSON body required.'}, 415);
  }
  if (await rateLimited(db, request, route)) {
    return json({error: 'Too many attempts. Please try again later.'}, 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return json({error: 'Invalid request.'}, 400);
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (route === '/api/auth/delete') {
    const sessionUser = await findSessionUser(request, db);
    if (!sessionUser) return json({error: 'Your session has expired. Sign in again.'}, 401);
    const account = await db.prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(sessionUser.id).first<{password_hash: string}>();
    if (!account || !await verifyPassword(password, account.password_hash)) {
      return json({error: 'Password is incorrect.'}, 401);
    }
    await db.prepare('DELETE FROM users WHERE id = ?').bind(sessionUser.id).run();
    return json({ok: true}, 200, {'Set-Cookie': sessionCookie('', 0)});
  }

  if (password.length < (route.endsWith('/register') ? 12 : 1) || password.length > 256) {
    return json({error: route.endsWith('/register')
      ? 'Password must contain at least 12 characters.'
      : 'Invalid username or password.'}, 400);
  }

  let user: UserRow;
  if (route.endsWith('/register')) {
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const birthYear = Number(body.birthYear);
    const currentYear = new Date().getUTCFullYear();
    if (!displayName || displayName.length > 60 || !Number.isInteger(birthYear) ||
        birthYear < 1900 || birthYear > currentYear) {
      return json({error: 'Enter a valid name and birth year.'}, 400);
    }

    const base = normalizeUsername(displayName);
    let username = base;
    let available = false;
    for (let suffix = 1; suffix <= 10_000; suffix++) {
      username = suffix === 1 ? base : `${Array.from(base).slice(0, 19).join('')}${suffix}`;
      const existing = await db.prepare('SELECT id FROM users WHERE username = ?')
        .bind(username).first<{id: string}>();
      if (!existing) {
        available = true;
        break;
      }
    }
    if (!available) return json({error: 'Could not allocate a username. Try a different name.'}, 409);

    const id = crypto.randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const passwordHash = await hashPassword(password);
    try {
      await db.prepare(
        'INSERT INTO users (id, username, display_name, birth_year, password_hash, created_at, password_updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).bind(id, username, displayName, birthYear, passwordHash, now, now).run();
    } catch {
      return json({error: 'Could not create the account. Please try again.'}, 409);
    }
    user = {id, username, display_name: displayName, created_at: now};
  } else {
    const loginName = typeof body.username === 'string' ? normalizeUsername(body.username) : '';
    const row = loginName
      ? await db.prepare(
          'SELECT id, username, display_name, created_at, password_hash FROM users WHERE username = ?'
        ).bind(loginName).first<UserWithHash>()
      : null;
    const valid = row
      ? await verifyPassword(password, row.password_hash)
      : await verifyPassword(password, await hashPassword('not-a-real-password'));
    if (!row || !valid) return json({error: 'Invalid username or password.'}, 401);
    user = row;
  }

  const token = await createSession(db, user.id);
  return json({user: publicUser(user)}, 200, {
    'Set-Cookie': sessionCookie(token, SESSION_SECONDS),
  });
}


const ALLOWED_MODES = new Set([
  'merge', 'chain', 'odd_one_out', 'neighbors', 'grow', 'locate', 'pairs', 'quartets',
]);

async function handleRuns(request: Request, env: Env): Promise<Response> {
  const db = env.DB;
  const user = await findSessionUser(request, db);
  if (!user) return json({error: 'Authentication required.'}, 401);

  if (request.method === 'GET') {
    const requestedLimit = Number(new URL(request.url).searchParams.get('limit') ?? 50);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(100, Math.max(1, Math.floor(requestedLimit)))
      : 50;
    const result = await db.prepare(
      'SELECT client_run_id AS clientRunId, mode_id AS modeId, rule_id AS ruleId, won, score, mistakes_used AS mistakesUsed, correct_actions AS correctActions, total_actions AS totalActions, completed_at AS completedAt FROM game_runs WHERE user_id = ? ORDER BY completed_at DESC LIMIT ?'
    ).bind(user.id, limit).run<Record<string, unknown>>();
    return json({runs: result.results ?? []});
  }

  if (request.method !== 'POST') return json({error: 'Method not allowed.'}, 405);
  if (!requestIsSameOrigin(request)) return json({error: 'Request origin rejected.'}, 403);
  if (!request.headers.get('Content-Type')?.toLowerCase().includes('application/json')) {
    return json({error: 'JSON body required.'}, 415);
  }
  if (await rateLimited(db, request, '/api/runs')) {
    return json({error: 'Too many attempts. Please try again later.'}, 429);
  }

  let body: {runs?: unknown};
  try {
    body = await request.json() as {runs?: unknown};
  } catch {
    return json({error: 'Invalid request.'}, 400);
  }
  if (!Array.isArray(body.runs) || body.runs.length < 1 || body.runs.length > 50) {
    return json({error: 'Submit between 1 and 50 game results.'}, 400);
  }

  const now = Math.floor(Date.now() / 1000);
  const validated: Array<{
    clientRunId: string; modeId: string; ruleId: string | null;
    won: number; score: number; mistakesUsed: number;
    correctActions: number; totalActions: number; completedAt: number;
  }> = [];

  for (const candidate of body.runs) {
    if (!candidate || typeof candidate !== 'object') {
      return json({error: 'A game result has an invalid shape.'}, 400);
    }
    const run = candidate as Record<string, unknown>;
    const clientRunId = typeof run.clientRunId === 'string' ? run.clientRunId : '';
    const modeId = typeof run.modeId === 'string' ? run.modeId : '';
    const ruleId = run.ruleId === null || run.ruleId === undefined
      ? null
      : typeof run.ruleId === 'string' && run.ruleId.length <= 64
        ? run.ruleId
        : undefined;
    const score = run.score;
    const mistakesUsed = run.mistakesUsed;
    const correctActions = run.correctActions;
    const totalActions = run.totalActions;
    const completedAt = run.completedAt;
    if (!clientRunId || clientRunId.length > 100 || !ALLOWED_MODES.has(modeId) ||
        ruleId === undefined || typeof run.won !== 'boolean' ||
        !Number.isSafeInteger(score) || (score as number) < 0 || (score as number) > 1_000_000_000 ||
        !Number.isSafeInteger(mistakesUsed) || (mistakesUsed as number) < 0 ||
        !Number.isSafeInteger(correctActions) || (correctActions as number) < 0 ||
        !Number.isSafeInteger(totalActions) || (totalActions as number) < (correctActions as number) ||
        !Number.isSafeInteger(completedAt) || (completedAt as number) > (now + 300) * 1000) {
      return json({error: 'A game result contains invalid values.'}, 400);
    }
    validated.push({
      clientRunId, modeId, ruleId, won: run.won ? 1 : 0,
      score: score as number, mistakesUsed: mistakesUsed as number,
      correctActions: correctActions as number, totalActions: totalActions as number,
      completedAt: Math.floor((completedAt as number) / 1000),
    });
  }

  const writes = await Promise.all(validated.map((run) => db.prepare(
    'INSERT OR IGNORE INTO game_runs (id, user_id, client_run_id, mode_id, rule_id, won, score, mistakes_used, correct_actions, total_actions, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(
    crypto.randomUUID(), user.id, run.clientRunId, run.modeId, run.ruleId,
    run.won, run.score, run.mistakesUsed, run.correctActions, run.totalActions,
    run.completedAt, now,
  ).run()));
  const saved = writes.reduce((total, result) => total + (result.meta?.changes ?? 0), 0);
  return json({processed: validated.length, saved});
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith('/api/auth/')) {
      try {
        return await handleAuth(request, env);
      } catch {
        return json({error: 'The account service is temporarily unavailable.'}, 500);
      }
    }
    if (pathname === '/api/runs') {
      try {
        return await handleRuns(request, env);
      } catch {
        return json({error: 'The game sync service is temporarily unavailable.'}, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
