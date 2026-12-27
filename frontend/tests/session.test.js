import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/auth/sessionStore.js';
import { screenFor, validate } from '../src/auth/rules.js';
import { request, setUnauthorizedHandler } from '../src/lib/api.js';

const fail = (status) => Object.assign(new Error('x'), { status });

test('sends the cookie and CSRF header, and reports expiry but not a wrong password', async (t) => {
  const calls = [];
  let expired = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => { calls.push(options); return Response.json({ success: false }, { status: 401 }); });
  setUnauthorizedHandler(() => expired++);
  await assert.rejects(request('/auth/login', { method: 'POST', body: {} }));
  await assert.rejects(request('/predictions/f1'));
  assert.deepEqual([calls[0].credentials, calls[0].headers['X-CSRF'], calls[1].headers['X-CSRF'], calls[0].headers.Authorization, expired], ['include', '1', undefined, undefined, 1]);
});

test('restores, locks on 401 and stays logged in when the server is unreachable', async () => {
  let result = () => ({ data: { username: 'asha' } });
  const session = createSession(async () => result());
  await session.refresh();
  assert.equal(session.getState().status, 'in');
  result = () => { throw fail(503); };
  await session.refresh();
  await assert.rejects(session.logout());
  assert.equal(session.getState().status, 'in');
  result = () => { throw fail(401); };
  await session.refresh();
  assert.deepEqual(session.getState(), { status: 'out', user: null });
  const fresh = createSession(async () => { throw new TypeError('network'); });
  await fresh.refresh();
  assert.equal(fresh.getState().status, 'offline');
});

test('logs in once, loads the profile and logs out', async () => {
  const paths = [];
  const session = createSession(async (path) => { paths.push(path); return { data: { username: 'asha' } }; });
  await Promise.all([session.login({}), session.login({})]);
  await session.logout();
  assert.deepEqual(paths, ['/auth/login', '/auth/me', '/auth/logout']);
  assert.equal(session.getState().status, 'out');
});

test('never shows a protected screen to a visitor', () => {
  for (const hash of ['', '#home', '#/match/f1', '#/profile', '#live']) assert.equal(screenFor('out', hash).screen, 'login', hash);
  assert.equal(screenFor('loading', '#/match/f1').screen, 'loading');
  assert.deepEqual(screenFor('out', '#/reset-password/abc'), { screen: 'reset', token: 'abc' });
  assert.equal(screenFor('in', '#/login').screen, 'redirect');
  assert.equal(screenFor('in', '#/match/f1').screen, 'app');
});

test('checks fields like the backend does', () => {
  assert.match(validate({ password: 'short', confirmPassword: 'short' }), /8 to 72/);
  assert.match(validate({ password: 'long-enough', confirmPassword: 'different-1' }), /match/);
  assert.match(validate({ email: 'nope' }), /email/);
  assert.equal(validate({ name: 'Asha', username: 'asha_1', email: 'a@b.co', password: 'long-enough', confirmPassword: 'long-enough' }), null);
});
