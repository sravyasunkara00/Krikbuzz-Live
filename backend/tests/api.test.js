// Needs a migrated and seeded database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

let server, base;
before(() => { server = app.listen(0); base = `http://localhost:${server.address().port}/api`; });
after(async () => { server.close(); await prisma.$disconnect(); });
const get = async (path) => { const r = await fetch(base + path); return { status: r.status, ...(await r.json()) }; };

test('lists and filters matches', async () => {
  assert.equal((await get('/matches')).meta.total, 8);
  assert.equal((await get('/matches/live')).data.length, 3);
  assert.equal((await get('/matches/upcoming')).data[0].id, 'u1');
  assert.equal((await get('/matches/completed?limit=1')).data.length, 1);
});

test('returns match, commentary, teams and players', async () => {
  const match = (await get('/matches/f1')).data;
  assert.equal(match.players.length, 22);
  assert.equal((await get('/matches/f1/commentary')).data[0].ball, '18.2');
  const teams = (await get('/teams')).data;
  assert.equal(teams.length, 10);
  const team = (await get(`/teams/${match.sides[0].teamId}`)).data;
  assert.equal((await get(`/players/${team.players[0].id}`)).status, 200);
});

test('scorecard totals add up', async () => {
  for (const id of ['f1', 'l1', 'l2']) {
    for (const i of (await get(`/matches/${id}/scorecard`)).data) {
      const runs = i.batting.reduce((n, p) => n + p.runs, 0) + Object.values(i.extras).reduce((a, b) => a + b);
      assert.equal(runs, Number(i.score.split('/')[0]), `${id} ${i.team}`);
    }
  }
});

test('rejects bad input and missing records', async () => {
  assert.equal((await get('/matches/bad_id')).status, 400);
  assert.equal((await get('/matches?page=0')).status, 400);
  assert.equal((await get('/teams/abc')).status, 400);
  for (const path of ['/matches/zzz', '/matches/zzz/scorecard', '/teams/999999', '/players/999999']) {
    assert.equal((await get(path)).status, 404, path);
  }
});
