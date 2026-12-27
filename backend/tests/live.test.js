// The API test needs a seeded database.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma.js';
import { getMatch, getCommentary } from '../src/services/matchService.js';
import { buildLive } from '../src/services/liveState.js';

after(() => prisma.$disconnect());

test('gives players, run rates and target for a chase', async () => {
  const { live } = await getMatch('f1');
  assert.deepEqual([live.battingTeam, live.bowlingTeam, live.target, live.runsNeeded, live.ballsRemaining], ['IND', 'AUS', 192, 14, 10]);
  assert.deepEqual([live.currentRunRate, live.requiredRunRate], [9.71, 8.4]);
  assert.ok(live.striker.name && live.nonStriker.name && live.bowler.name);
  assert.equal((await getMatch('l2')).live.target, null);
  assert.equal((await getMatch('r1')).live, null);
  assert.equal((await getCommentary('f1', { page: 1, limit: 1 })).data[0].innings, 2);
});

test('handles no balls bowled and no balls left', () => {
  const base = { status: 'LIVE', format: 'T20', teams: [] };
  const inn = (number, runs, balls) => ({ number, runs, balls, teamId: 1, team: { code: 'IND' }, batting: [], bowling: [] });
  const start = buildLive({ ...base, innings: [inn(1, 0, 0)] });
  assert.deepEqual([start.currentRunRate, start.requiredRunRate, start.striker], [0, null, null]);
  assert.equal(buildLive({ ...base, innings: [inn(1, 150, 120), inn(2, 140, 120)] }).requiredRunRate, null);
});
