import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { groupOvers } from '../src/lib/overs.js';
import { applyEvent } from '../src/lib/liveUpdate.js';

const ball = (id, type = '', runs = 0, over = 3) => ({ id, innings: 1, ball: `${over}.1`, type, runs, text: 'x' });

test('summarises overs and keeps identical wides apart', () => {
  const [a, b] = groupOvers([ball(1, 'wide'), ball(2, 'wicket'), ball(3, '', 4), ball(4, '', 1, 4)]);
  assert.deepEqual([a.number, a.runs, a.wickets, a.legal, b.runs], [4, 5, 1, 2, 1]);
  let data = { match: {}, commentary: [] };
  for (const id of [1, 2, 2]) data = applyEvent(data, { type: 'COMMENTARY_UPDATE', payload: ball(id, 'wide') });
  assert.equal(data.commentary.length, 2);
});

test('shows the live panel, correct batting label and the result', async () => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const { MatchView } = await vite.ssrLoadModule('/src/pages/MatchCentre.jsx');
    const html = (match) => renderToStaticMarkup(createElement(MatchView, { match }));
    const player = { id: 1, name: 'A Rao', runs: 10, balls: 5, fours: 1, sixes: 0 };
    const live = { battingTeam: 'IND', striker: player, nonStriker: null, bowler: null, currentRunRate: 12, target: 50, runsNeeded: 40, ballsRemaining: 115, requiredRunRate: 2.09 };
    const match = { status: 'live', format: 'T20I', sides: [{ team: 'IND', score: '10/0', overs: '0.5' }, { team: 'AUS' }], live };
    assert.match(html(match), /India[\s\S]*?>Batting<[\s\S]*Required RR[\s\S]*2\.09[\s\S]*A Rao \*[\s\S]*not confirmed/);
    const done = applyEvent({ match, commentary: [] }, { type: 'MATCH_STATUS_UPDATE', payload: { status: 'COMPLETED', result: 'India won by 9 wickets' } });
    assert.match(html(done.match), /India won by 9 wickets/);
    assert.doesNotMatch(html(done.match), /Current RR/);
  } finally {
    await vite.close();
  }
});
