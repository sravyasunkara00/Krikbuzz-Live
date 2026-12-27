// Needs a migrated and seeded database. Uses its own temporary match and users.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { register } from '../src/services/authService.js';
import { recordBall, startInnings } from '../src/realtime/publisher.js';

const ID = 'pred-test';
const clean = async () => {
  await prisma.match.deleteMany({ where: { id: ID } });
  await prisma.user.deleteMany({ where: { username: { startsWith: 'predtest_' } } });
};
let server, base, alice, bob;

before(async () => {
  process.env.JWT_SECRET = 'test-only-secret-0123456789-abcdefghij';
  await clean();
  const src = await prisma.match.findUnique({ where: { id: 'f1' }, include: { teams: true, players: true } });
  const strip = (rows) => rows.map(({ matchId, ...row }) => row);
  await prisma.match.create({ data: { id: ID, format: 'T20', status: 'LIVE', venue: 'Test', startTime: new Date(), teams: { create: strip(src.teams) }, players: { create: strip(src.players) } } });
  await startInnings(ID, 'AUS');
  alice = await register({ username: 'predtest_alice', password: 'password-123' });
  bob = await register({ username: 'predtest_bob', password: 'password-123' });
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api/predictions`;
});
after(async () => { server.close(); await clean(); await prisma.$disconnect(); });

async function call(method, path, user, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user && { Authorization: `Bearer ${user.token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}
const pick = (over, category = 'SIX_TO_TEN') => ({ matchId: ID, inningsNumber: 1, over, category });

test('requires login and valid input', async () => {
  assert.equal((await call('POST', '', null, pick(1))).status, 401);
  assert.equal((await call('GET', `/${ID}`)).status, 401);
  assert.equal((await call('POST', '', alice, pick(1, 'LOTS'))).status, 400);
  assert.equal((await call('POST', '', alice, pick('1'))).status, 400);
  assert.equal((await call('POST', '', alice, pick(2))).status, 409);
});

test('submits once, allows a change and ignores a user ID in the body', async () => {
  const made = await call('POST', '', alice, { ...pick(1), userId: bob.user.id });
  assert.deepEqual([made.status, made.data.status], [201, 'OPEN']);
  assert.equal((await call('POST', '', alice, pick(1))).status, 409);
  assert.equal((await call('PUT', '', alice, pick(1, 'SIXTEEN_PLUS'))).data.category, 'SIXTEEN_PLUS');
  assert.equal((await call('PUT', '', bob, pick(1))).status, 404);
  assert.equal((await call('GET', `/${ID}`, bob)).data.prediction, null);
});

test('locks on the first delivery, even a wide', async () => {
  await recordBall(ID, { kind: 'wide', text: 'Wide' });
  assert.equal((await call('PUT', '', alice, pick(1))).status, 409);
  assert.equal((await call('POST', '', bob, pick(1))).status, 409);
  const past = await call('GET', `/${ID}/history`, alice);
  assert.deepEqual([past.meta.total, past.data[0].status], [1, 'LOCKED']);
  assert.equal((await call('GET', `/${ID}`, alice)).data.window.over, 2);
});

test('waits for a ball that is being scored, then refuses', async () => {
  for (let i = 0; i < 6; i++) await recordBall(ID, { runs: 0, text: 'Dot' });
  const inn = await prisma.innings.findFirst({ where: { matchId: ID } });
  let pending;
  await prisma.$transaction(async (tx) => {
    await tx.match.update({ where: { id: ID }, data: { lastSequence: { increment: 1 } } });
    await tx.ballDelivery.create({ data: { inningsId: inn.id, sequence: 99, ball: '1.1', runs: 0, text: 'First ball' } });
    pending = call('POST', '', bob, pick(2));
    await sleep(300);
  });
  assert.equal((await pending).status, 409);
});

test('explains why a match cannot be predicted', async () => {
  const window = async (id) => (await call('GET', `/${id}`, alice)).data.window.reason;
  assert.match(await window('u2'), /not started/);
  assert.match(await window('r1'), /finished/);
  assert.match(await window('l2'), /T20 and ODI/);
  assert.equal((await call('GET', '/zzz', alice)).status, 404);
});
