import assert from 'node:assert/strict';

const base = process.env.API_BASE || 'http://127.0.0.1:8787';
const origin = base;
const password = 'QA-Only-Strong-Password-2026!';
const suffix = crypto.randomUUID().slice(0, 8);
const headers = {Origin: origin, 'Content-Type': 'application/json'};

async function call(path, {method='GET', body, cookie} = {}) {
  const requestHeaders = {};
  if (method !== 'GET') Object.assign(requestHeaders, headers);
  if (cookie) requestHeaders.Cookie = cookie;
  const response = await fetch(base + path, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  return {response, data};
}
function cookieFrom(response) {
  const raw = response.headers.get('set-cookie') || '';
  const match = raw.match(/__Host-borderline_session=[^;]+/);
  assert.ok(match, 'session cookie should be set');
  return match[0];
}
async function register(name) {
  const result = await call('/api/auth/register', {
    method: 'POST',
    body: {displayName: name, birthYear: 1990, password},
  });
  assert.equal(result.response.status, 200, JSON.stringify(result.data));
  return {user: result.data.user, cookie: cookieFrom(result.response)};
}

try {
  const account = await register('کاربر آزمایشی ' + suffix);
  console.log('PASS register + Unicode username:', account.user.username);

  const me = await call('/api/auth/me', {cookie: account.cookie});
  assert.equal(me.response.status, 200);
  assert.equal(me.data.user.id, account.user.id);
  assert.equal('birthYear' in me.data.user, false);
  console.log('PASS session/me + birth year private');

  const wrong = await call('/api/auth/login', {
    method: 'POST',
    body: {username: account.user.username, password: 'wrong-password'},
  });
  assert.equal(wrong.response.status, 401);
  console.log('PASS wrong password rejected');

  const login = await call('/api/auth/login', {
    method: 'POST',
    body: {username: account.user.username, password},
  });
  assert.equal(login.response.status, 200, JSON.stringify(login.data));
  const loginCookie = cookieFrom(login.response);
  console.log('PASS login');

  const runs = await call('/api/runs', {cookie: loginCookie});
  assert.equal(runs.response.status, 200);
  assert.ok(Array.isArray(runs.data.runs));
  console.log('PASS authenticated game-runs read');

  const run = {
    clientRunId: crypto.randomUUID(),
    modeId: 'merge',
    ruleId: 'land_border',
    won: true,
    score: 120,
    mistakesUsed: 0,
    correctActions: 5,
    totalActions: 5,
    completedAt: Date.now(),
  };
  const sync1 = await call('/api/runs', {method: 'POST', cookie: loginCookie, body: {runs: [run]}});
  assert.equal(sync1.response.status, 200, JSON.stringify(sync1.data));
  assert.equal(sync1.data.saved, 1);
  const sync2 = await call('/api/runs', {method: 'POST', cookie: loginCookie, body: {runs: [run]}});
  assert.equal(sync2.response.status, 200);
  assert.equal(sync2.data.saved, 0);
  console.log('PASS game-run sync + idempotency');

  const deletion = await call('/api/auth/delete', {
    method: 'POST',
    cookie: loginCookie,
    body: {password},
  });
  assert.equal(deletion.response.status, 200, JSON.stringify(deletion.data));
  const afterDelete = await call('/api/auth/me', {cookie: loginCookie});
  assert.equal(afterDelete.data.user, null);
  console.log('PASS account deletion + session invalidation');

  const logoutAccount = await register('Logout QA ' + suffix);
  const logout = await call('/api/auth/logout', {method: 'POST', cookie: logoutAccount.cookie});
  assert.equal(logout.response.status, 200);
  const afterLogout = await call('/api/auth/me', {cookie: logoutAccount.cookie});
  assert.equal(afterLogout.data.user, null);
  console.log('PASS logout invalidates session');

  const cleanupLogin = await call('/api/auth/login', {
    method: 'POST',
    body: {username: logoutAccount.user.username, password},
  });
  assert.equal(cleanupLogin.response.status, 200);
  const cleanupCookie = cookieFrom(cleanupLogin.response);
  const cleanupDelete = await call('/api/auth/' + 'delete', {
    method: 'POST',
    cookie: cleanupCookie,
    body: {password},
  });
  assert.equal(cleanupDelete.response.status, 200);
  console.log('PASS cleanup of temporary QA account');
  console.log('PASS all API integration checks');
} catch (error) {
  console.error('FAIL:', error?.stack || error);
  process.exitCode = 1;
}
