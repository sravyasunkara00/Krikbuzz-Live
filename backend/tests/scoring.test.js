// Needs a migrated and seeded database. Uses its own temporary match.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma.js';
import { recordBall, setStatus, startInnings } from '../src/realtime/publisher.js';

const ID = 'score-test';
const remove = () => prisma.match.deleteMany({ where: { id: ID } });
beforeEach(async () => {
  await remove();
  const src = await prisma.match.findUnique({ where: { id: 'f1' }, include: { teams: true, players: true } });
  const strip = (rows) => rows.map(({ matchId, ...row }) => row);
  await prisma.match.create({ data: { id: ID, format: 'T20', status: 'LIVE', venue: 'Test', startTime: new Date(), teams: { create: strip(src.teams) }, players: { create: strip(src.players) } } });
  await startInnings(ID, 'AUS');
});
after(async () => { await remove(); await prisma.$disconnect(); });

const ball = (runs = 0, kind = 'run') => recordBall(ID, { runs, kind, text: 'Test ball' });
const innings = async () => (await prisma.innings.findMany({ where: { matchId: ID }, orderBy: { number: 'asc' }, include: { batting: { orderBy: { position: 'asc' } }, bowling: { orderBy: { position: 'asc' } } } })).at(-1);
const jump = async (data) => prisma.innings.update({ where: { id: (await innings()).id }, data });
const match = () => prisma.match.findUnique({ where: { id: ID }, include: { result: { include: { winner: true } } } });
async function chase(firstRuns) {
  await jump({ runs: firstRuns, balls: 119 });
  await ball();
  await assert.rejects(ball(), /Innings is over/);
  await startInnings(ID);
}

test('rotates strike, counts maidens and changes bowler', async () => {
  const { strikerId: a, nonStrikerId: b } = await innings();
  for (let i = 0; i < 6; i++) await ball();
  let inn = await innings();
  assert.equal(inn.bowling[0].maidens, 1);
  assert.deepEqual([inn.strikerId, inn.nonStrikerId, inn.bowlerId], [b, a, null]);
  assert.equal((await ball(1)).strikerId, a);
  assert.equal((await ball(0, 'wide')).strikerId, a);
  inn = await innings();
  assert.equal(inn.bowling.length, 2);
  assert.deepEqual([inn.runs, inn.balls, inn.wides], [2, 7, 1]);
});

test('brings in a new batter after a wicket', async () => {
  const before = await innings();
  const after = await ball(0, 'wicket');
  const inn = await innings();
  assert.equal(inn.batting.length, 3);
  assert.equal(after.strikerId, inn.batting[2].playerId);
  assert.equal(after.nonStrikerId, before.nonStrikerId);
});

test('ends the match when the target is reached', async () => {
  await chase(3);
  await ball(4);
  const m = await match();
  assert.equal(m.status, 'COMPLETED');
  assert.equal(m.result.summary, 'India won by 10 wickets');
  assert.equal(m.result.winner.code, 'IND');
  await assert.rejects(ball(), /not live/);
});

test('decides a win by runs, a tie and an abandoned match', async () => {
  await chase(5);
  await jump({ runs: 4, balls: 119 });
  await ball();
  assert.equal((await match()).result.summary, 'Australia won by 1 run');
  await setStatus(ID, 'LIVE');
  await jump({ runs: 5, balls: 119 });
  await ball();
  assert.equal((await match()).result.summary, 'Match tied');
  await setStatus(ID, 'LIVE');
  await jump({ balls: 10 });
  await setStatus(ID, 'COMPLETED');
  assert.equal((await match()).result.summary, 'No result');
});

test('sends current players and rates with each score event', async () => {
  const result = await ball(4);
  const event = await prisma.matchEvent.findFirst({ where: { matchId: ID, type: 'SCORE_UPDATE' }, orderBy: { sequence: 'desc' } });
  assert.equal(event.payload.live.striker.id, result.strikerId);
  assert.equal(event.payload.live.striker.runs, 4);
  assert.equal(event.payload.live.bowler.runs, 4);
  assert.equal(event.payload.live.currentRunRate, 24);
});

test('keeps the same bowler when an over starts with a wide', async () => {
  const { bowlerId } = await ball(0, 'wide');
  assert.equal((await ball(1)).bowlerId, bowlerId);
});
