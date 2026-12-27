// Needs a migrated and seeded database. Uses its own temporary match and users.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { attachWebSocket } from '../src/ws/index.js';
import { register } from '../src/services/authService.js';
import { createPrediction } from '../src/services/predictionService.js';
import { recordBall, startInnings } from '../src/realtime/publisher.js';

const ID = 'lb-test';
const clean = async () => {
  await prisma.match.deleteMany({ where: { id: ID } });
  await prisma.user.deleteMany({ where: { username: { startsWith: 'lbtest_' } } });
};
let server, hub, port, last;
const users = [];

before(async () => {
  process.env.JWT_SECRET = 'test-only-secret-0123456789-abcdefghij';
  await clean();
  const src = await prisma.match.findUnique({ where: { id: 'f1' }, include: { teams: true, players: true } });
  const strip = (rows) => rows.map(({ matchId, ...row }) => row);
  await prisma.match.create({ data: { id: ID, format: 'T20', status: 'LIVE', venue: 'Test', startTime: new Date(), teams: { create: strip(src.teams) }, players: { create: strip(src.players) } } });
  await startInnings(ID, 'AUS');
  // Twelve users. 00 and 01 tie on 20; 11 has the least.
  const points = [[10, 10], [10, 10], [10, 3], [10], [3, 3], [3, 3], [3], [3], [3], [3], [3], [0]];
  for (const [i, list] of points.entries()) {
    const user = await prisma.user.create({ data: { username: `lbtest_${String(i).padStart(2, '0')}`, passwordHash: 'x' } });
    users.push(user);
    await prisma.prediction.createMany({ data: list.map((value, n) => ({ userId: user.id, matchId: ID, inningsNumber: 2, over: n + 1, category: 'SIX_TO_TEN', points: value, evaluatedAt: new Date() })) });
  }
  last = await register({ username: 'lbtest_live', password: 'password-123' });
  server = app.listen(0);
  hub = attachWebSocket(server);
  await hub.ready;
  port = server.address().port;
});
after(async () => { await hub.close(); server.close(); await clean(); await prisma.$disconnect(); });

const get = async (path, token) => {
  const res = await fetch(`http://localhost:${port}/api/leaderboard${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: res.status, ...(await res.json()) };
};

test('ranks the top 10 with shared ranks and accuracy', async () => {
  const { data } = await get(`/${ID}`);
  assert.equal(data.length, 10);
  assert.deepEqual(data.slice(0, 4).map((r) => [r.rank, r.username]), [[1, 'lbtest_00'], [1, 'lbtest_01'], [3, 'lbtest_02'], [4, 'lbtest_03']]);
  assert.deepEqual([data[2].points, data[2].predictions, data[2].correct, data[2].accuracy], [13, 2, 1, 50]);
  assert.equal(data[0].id, undefined);
  assert.equal((await get('')).status, 200);
  assert.equal((await get('/zzz')).status, 404);
});

test('gives your own rank outside the top 10', async () => {
  assert.equal((await get('/me')).status, 401);
  assert.equal((await get(`/me?matchId=${ID}`, last.token)).data, null);
  await prisma.prediction.create({ data: { userId: last.user.id, matchId: ID, inningsNumber: 2, over: 9, category: 'SIX_TO_TEN' } });
  const { data } = await get(`/me?matchId=${ID}`, last.token);
  assert.deepEqual([data.rank, data.points, data.accuracy], [12, 0, null]);
});

test('sends prediction and leaderboard events without private data', async () => {
  const socket = new WebSocket(`ws://localhost:${port}/ws`);
  const inbox = [];
  socket.on('message', (raw) => inbox.push(JSON.parse(raw)));
  await once(socket, 'open');
  socket.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId: ID }));
  const until = async (type) => {
    for (let i = 0; i < 200; i++) { const found = inbox.find((m) => m.type === type); if (found) return found; await sleep(20); }
    assert.fail(`no ${type}`);
  };
  await until('SUBSCRIPTION_SUCCESS');
  await createPrediction(last.user.id, { matchId: ID, inningsNumber: 1, over: 1, category: 'SIX_TO_TEN' });
  assert.equal((await until('PREDICTION_SUBMITTED')).payload.count, 1);
  for (let i = 0; i < 6; i++) await recordBall(ID, { runs: 1, text: 'Single' });
  await until('PREDICTIONS_LOCKED');
  assert.equal((await until('OVER_COMPLETED')).payload.runs, 6);
  assert.equal((await until('PREDICTIONS_EVALUATED')).payload.count, 1);
  const board = (await until('LEADERBOARD_UPDATED')).payload;
  assert.equal(board.match.length, 10);
  assert.ok(board.match.some((r) => r.username === 'lbtest_live'));
  assert.doesNotMatch(JSON.stringify(inbox), /userId|passwordHash|token/);
  assert.equal(inbox.filter((m) => m.type === 'LEADERBOARD_UPDATED').length, 1);
  socket.close();
});
