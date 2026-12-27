// Needs a migrated and seeded database. Uses its own temporary match and users.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma.js';
import { recordBall, setStatus, startInnings } from '../src/realtime/publisher.js';
import { bandOf, pointsFor, settleOver } from '../src/services/evaluationService.js';
import { createPrediction, history } from '../src/services/predictionService.js';

const ID = 'eval-test';
const removeUsers = () => prisma.user.deleteMany({ where: { username: { startsWith: 'evaltest_' } } });
const removeMatch = () => prisma.match.deleteMany({ where: { id: ID } });
let users;

before(async () => {
  await removeUsers();
  users = await Promise.all(['a', 'b', 'c'].map((n) => prisma.user.create({ data: { username: `evaltest_${n}`, passwordHash: 'x' } })));
});
beforeEach(async () => {
  await removeMatch();
  const src = await prisma.match.findUnique({ where: { id: 'f1' }, include: { teams: true, players: true } });
  const strip = (rows) => rows.map(({ matchId, ...row }) => row);
  await prisma.match.create({ data: { id: ID, format: 'T20', status: 'LIVE', venue: 'Test', startTime: new Date(), teams: { create: strip(src.teams) }, players: { create: strip(src.players) } } });
  await startInnings(ID, 'AUS');
});
after(async () => { await removeMatch(); await removeUsers(); await prisma.$disconnect(); });

const ball = (runs = 0, kind = 'run') => recordBall(ID, { runs, kind, text: 'Test ball' });
const pick = (user, category, over = 1) => createPrediction(users[user].id, { matchId: ID, inningsNumber: 1, over, category });
const rows = () => prisma.prediction.findMany({ where: { matchId: ID }, orderBy: { userId: 'asc' } });
// Listed in the order of `users`: database IDs need not follow it.
const results = async () => {
  const all = await rows();
  return users.map((u) => all.find((p) => p.userId === u.id)).filter(Boolean).map((p) => [p.actualRuns, p.points]);
};

test('defines bands and points', () => {
  assert.deepEqual([0, 5, 6, 10, 11, 15, 16].map(bandOf), ['ZERO_TO_FIVE', 'ZERO_TO_FIVE', 'SIX_TO_TEN', 'SIX_TO_TEN', 'ELEVEN_TO_FIFTEEN', 'ELEVEN_TO_FIFTEEN', 'SIXTEEN_PLUS']);
  assert.deepEqual(['SIX_TO_TEN', 'ZERO_TO_FIVE', 'ELEVEN_TO_FIFTEEN', 'SIXTEEN_PLUS'].map((c) => pointsFor(c, 7)), [10, 3, 3, 0]);
});

test('scores only a completed over and counts the wide', async () => {
  await pick(0, 'SIX_TO_TEN');
  await pick(1, 'ZERO_TO_FIVE');
  await pick(2, 'SIXTEEN_PLUS');
  await ball(0, 'wide');
  for (const runs of [4, 0, 0, 0, 0]) await ball(runs);
  assert.deepEqual(await results(), [[null, null], [null, null], [null, null]]);
  await ball(1); // 4 + 1 and the wide make 6
  assert.deepEqual(await results(), [[6, 10], [6, 3], [6, 0]]);
  assert.equal((await history(users[0].id, ID, { page: 1, limit: 5 })).data[0].status, 'COMPLETED');
});

test('never scores the same over twice, even concurrently', async () => {
  await pick(0, 'ZERO_TO_FIVE');
  const counts = await Promise.all([2, 20].map((runs) =>
    prisma.$transaction((tx) => settleOver(tx, { matchId: ID, inningsNumber: 1, over: 1, runs }))));
  assert.deepEqual(counts.sort(), [0, 1]);
  const [first] = await results();
  for (let i = 0; i < 6; i++) await ball(1);
  assert.deepEqual((await results())[0], first);
});

test('voids an over cut short by the end of the innings', async () => {
  await pick(0, 'ZERO_TO_FIVE');
  await prisma.innings.updateMany({ where: { matchId: ID }, data: { wickets: 9 } });
  await ball(0, 'wicket');
  const [row] = await rows();
  assert.deepEqual([row.points, row.evaluatedAt !== null], [null, true]);
  assert.equal((await history(users[0].id, ID, { page: 1, limit: 5 })).data[0].status, 'VOID');
});

test('voids open predictions when the match is completed by hand', async () => {
  await pick(0, 'ZERO_TO_FIVE');
  await setStatus(ID, 'COMPLETED');
  assert.equal((await history(users[0].id, ID, { page: 1, limit: 5 })).data[0].status, 'VOID');
});
