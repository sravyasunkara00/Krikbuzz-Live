// Run against the test database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { setMailer } from '../src/services/mailService.js';

const email = 'acct@example.test';
const password = 'first-password';
const clean = () => prisma.user.deleteMany({
  where: { username: { startsWith: 'acct_' } },
});
const mail = [];
let server, base;
let safeDb = false;

async function assertTestDatabase() {
  const rows = await prisma.$queryRaw`
    SELECT current_database() AS name
  `;

  const databaseName = rows[0]?.name;

  if (databaseName !== 'krikbuzz_test') {
    throw new Error(
      `SAFETY STOP: Connected to "${databaseName}". Expected "krikbuzz_test".`
    );
  }

  safeDb = true;
}

before(async () => {
  process.env.JWT_SECRET = 'test-only-secret-0123456789-abcdefghij';
  setMailer(async (m) => mail.push(m));

  // Verify the database BEFORE any deletion.
  await assertTestDatabase();

  await clean();

  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  try {
    // Never clean unless the database check succeeded.
    if (safeDb) await clean();
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await prisma.$disconnect();
  }
});

async function call(method, path, { cookie, body, csrf = true, origin = 'http://localhost:5173' } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }), ...(csrf && { 'X-CSRF': '1' }), ...(origin && { Origin: origin }) },
    body: body && JSON.stringify(body),
  });
  const set = res.headers.get('set-cookie');
  return { status: res.status, set, cookie: set?.split(';')[0], ...(await res.json()) };
}
const login = (value = password) => call('POST', '/auth/login', { body: { email, password: value } });
const linkToken = () => mail.at(-1).link.split('/').at(-1);
const account = { username: 'acct_one', name: 'Test Person', email, password, confirmPassword: password };

test('registers with a protected cookie and rejects duplicates and mismatches', async () => {
  assert.equal((await call('POST', '/auth/register', { body: { ...account, confirmPassword: 'other-password' } })).status, 400);
  const made = await call('POST', '/auth/register', { body: account });
  assert.equal(made.status, 201);
  assert.match(made.set, /HttpOnly/);
  assert.match(made.set, /SameSite=Lax/);
  assert.equal('token' in made.data, false);
  assert.equal(made.data.user.username, 'acct_one');
  assert.equal((await call('POST', '/auth/register', { body: { ...account, username: 'acct_two' } })).status, 409);
});

test('logs in, returns only safe profile fields, and logout ends the session', async () => {
  assert.equal((await login('wrong-password')).status, 401);
  const { cookie } = await login();
  const me = await call('GET', '/profile', { cookie });
  assert.deepEqual(Object.keys(me.data).sort(), ['avatar', 'createdAt', 'email', 'id', 'name', 'username']);
  assert.equal((await call('GET', '/profile')).status, 401);
  assert.equal((await call('POST', '/auth/logout', { cookie })).status, 200);
  assert.equal((await call('GET', '/profile', { cookie })).status, 401);
});

test('blocks forged cross-site changes and edits only your own profile', async () => {
  const { cookie } = await login();
  const body = { name: 'New Name', id: 1 };

  assert.equal((await call('PATCH', '/profile', {
    cookie, body, csrf: false,
  })).status, 403);

  assert.equal((await call('PATCH', '/profile', {
    cookie, body, origin: 'http://evil.test',
  })).status, 403);

  assert.equal((await call('PATCH', '/profile', {
    cookie, body, origin: null,
  })).status, 403);

  const changed = await call('PATCH', '/profile', {
    cookie, body, origin: 'http://localhost:5173',
  });

  assert.deepEqual(
    [changed.data.name, changed.data.username],
    ['New Name', 'acct_one']
  );

  assert.equal((await call('PATCH', '/profile', {
    cookie, body: { avatar: 'data:text/html;base64,AAAA' },
    origin: 'http://localhost:5173',
  })).status, 400);
});

test('email confirmation token can only be used by its owner and only once', async () => {
  const { cookie: firstCookie } = await login();

  const second = await call('POST', '/auth/register', {
    body: {
      username: 'acct_two',
      name: 'Second Person',
      email: 'second@example.test',
      password,
      confirmPassword: password,
    },
  });

  assert.equal(second.status, 201);

  const secondCookie = second.cookie;

  await call('POST', '/profile/email', {
    cookie: firstCookie,
    body: { email: 'new@example.test', password },
  });

  const token = linkToken();

  // Account B must not be able to consume Account A's token.
  assert.equal(
    (await call('POST', '/profile/email/confirm', {
      cookie: secondCookie,
      body: { token },
    })).status,
    403
  );

  // Account A must still be able to use its token.
  assert.equal(
    (await call('POST', '/profile/email/confirm', {
      cookie: firstCookie,
      body: { token },
    })).data.email,
    'new@example.test'
  );

  // The same token must not work again.
  assert.equal(
    (await call('POST', '/profile/email/confirm', {
      cookie: firstCookie,
      body: { token },
    })).status,
    400
  );

  await prisma.user.update({
    where: { username: 'acct_one' },
    data: { email },
  });
});

test('resets a password once, ends sessions and does not reveal accounts', async () => {
  const { cookie } = await login();
  const unknown = await call('POST', '/auth/forgot-password', { body: { email: 'nobody@example.test' } });
  const known = await call('POST', '/auth/forgot-password', { body: { email } });
  assert.deepEqual(unknown.data, known.data);
  const body = { token: linkToken(), password: 'second-password', confirmPassword: 'second-password' };
  assert.equal((await call('POST', '/auth/reset-password', { body })).status, 200);
  assert.equal((await call('POST', '/auth/reset-password', { body })).status, 400);
  assert.equal((await call('GET', '/profile', { cookie })).status, 401);
  assert.equal((await login()).status, 401);
  assert.equal((await login('second-password')).status, 200);
});

test('changes the password and locks after repeated failures', async () => {
  const { cookie } = await login('second-password');
  const body = { currentPassword: 'second-password', newPassword: 'third-password', confirmPassword: 'third-password' };
  assert.equal((await call('PUT', '/profile/password', { cookie, body })).status, 200);
  assert.equal((await call('GET', '/profile', { cookie })).status, 200);
  for (let i = 0; i < 5; i++) await login('bad-password');
  assert.equal((await login('third-password')).status, 429);
});
