import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterMatches } from '../src/lib/filter.js';
import { teams, live } from '../src/data/matches.js';

test('empty search keeps all matches', () => {
  assert.equal(filterMatches(live, teams, '  ').length, live.length);
});

test('finds a match by team name, ignoring case', () => {
  assert.deepEqual(filterMatches(live, teams, 'pakis').map((m) => m.id), ['l2']);
});
