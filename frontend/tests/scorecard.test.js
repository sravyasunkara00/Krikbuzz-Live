import { test } from 'node:test';
import assert from 'node:assert/strict';
import { details } from '../src/data/details.js';
import { findMatch } from '../src/lib/matches.js';
import { sum, toBalls } from '../src/lib/cricket.js';
import { matchIdFromHash } from '../src/lib/route.js';

test('scorecards add up', () => {
  for (const [id, d] of Object.entries(details)) {
    d.innings?.forEach((inn, i) => {
      const side = findMatch(id).sides[i];
      const [total, wkts = 10] = side.score.split('/').map(Number);
      const at = `${id} ${inn.team}`;
      const bat = (k) => sum(inn.batting.map((p) => p[k]));
      const bowl = (k) => sum(inn.bowling.map((p) => p[k]));
      const { w, nb } = inn.extras;
      assert.equal(side.team, inn.team, at);
      assert.equal(bat('runs') + sum(Object.values(inn.extras)), total, `${at} total`);
      assert.equal(bat('balls'), toBalls(side.overs), `${at} balls faced`);
      assert.equal(sum(inn.bowling.map((p) => toBalls(p.overs))), toBalls(side.overs), `${at} overs`);
      assert.equal(bowl('runs'), bat('runs') + w + nb, `${at} bowler runs`);
      assert.equal(inn.fow.length, wkts, `${at} fall of wickets`);
      assert.equal(inn.batting.filter((p) => p.out !== 'not out').length, wkts, `${at} dismissals`);
      assert.equal(bowl('wickets'), wkts - inn.batting.filter((p) => p.out.startsWith('run out')).length, `${at} bowler wickets`);
      assert.equal(inn.batting.length, Math.min(wkts + 2, 11), `${at} batters`);
      inn.batting.forEach((p) => assert.ok(p.runs >= p.fours * 4 + p.sixes * 6, `${at} boundaries`));
    });
  }
});

test('reads match id from the hash', () => {
  assert.equal(matchIdFromHash('#/match/f1'), 'f1');
  assert.equal(matchIdFromHash('#live'), null);
  assert.equal(findMatch('nope'), undefined);
});
