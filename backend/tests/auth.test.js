
// Needs a migrated and seeded database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { rateLimit } from '../src/middleware/rateLimit.js';

const username = 'authtest_user';
const password = 'correct-horse-1';

const clean = () => prisma.user.deleteMany({
  where: { username: { startsWith: 'authtest_' } },
});

let server, base;

before(async () => {
  process.env.JWT_SECRET = 'test-only-secret-0123456789-abcdefghij';
  await clean();
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api/auth`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await clean();
  await prisma.$disconnect();
});

async function call(path, body, token, cookie) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(cookie && { Cookie: cookie }),
    },
    body: body && JSON.stringify(body),
  });

  return {
    status: res.status,
    cookie: res.headers.get('set-cookie')?.split(';')[0],
    ...(await res.json()),
  };
}

test('registers, logs in and identifies the user from the token', async () => {
  const made = await call('/register', {
    username: 'AuthTest_User',
    password,
  });

  assert.equal(made.status, 201);
  assert.equal(made.data.user.username, username);
  assert.ok(!JSON.stringify(made).includes('passwordHash'));

  const stored = await prisma.user.findUnique({
    where: { username },
  });

  assert.notEqual(stored.passwordHash, password);

  const session = await call('/login', { username, password });

  assert.equal(session.status, 200);
  assert.ok(session.cookie?.startsWith('krikbuzz_session='));
  assert.equal('token' in session.data, false);

  const current = await call('/me', null, null, session.cookie);

  assert.equal(current.status, 200);
  assert.equal(current.data.username, username);
  assert.equal(current.data.id, stored.id);
});

test('rejects duplicates, bad input, wrong passwords and forged tokens', async () => {
  assert.equal((await call('/register', {
    username,
    password,
  })).status, 409);

  assert.equal((await call('/register', {
    username: 'a b',
    password,
  })).status, 400);

  assert.equal((await call('/register', {
    username: 'authtest_2',
    password: 'short',
  })).status, 400);

  const wrong = await call('/login', {
    username,
    password: 'wrong-password',
  });

  const unknown = await call('/login', {
    username: 'authtest_nobody',
    password,
  });

  assert.deepEqual(
    [wrong.status, unknown.status, wrong.error],
    [401, 401, unknown.error]
  );

  assert.equal((await call('/me')).status, 401);

  assert.equal(
    (await call('/me', null, jwt.sign({ sub: '1' }, 'x'.repeat(40)))).status,
    401
  );
});

test('allows one prediction per user, match, innings and over', async () => {
  const user = await prisma.user.create({
    data: {
      username: 'authtest_predict',
      passwordHash: 'x',
    },
  });

  const data = {
    userId: user.id,
    matchId: 'l1',
    inningsNumber: 2,
    over: 27,
    category: 'SIX_TO_TEN',
  };

  await prisma.prediction.create({ data });

  await assert.rejects(
    prisma.prediction.create({ data }),
    { code: 'P2002' }
  );
});

test('limits repeated attempts', () => {
  const limit = rateLimit({
    max: 2,
    windowMs: 60_000,
  });

  const results = [1, 2, 3].map(() => {
    let error;

    limit(
      { ip: 'a' },
      {},
      (e) => {
        error = e;
      }
    );

    return error?.status ?? 200;
  });

  assert.deepEqual(results, [200, 200, 429]);
});
