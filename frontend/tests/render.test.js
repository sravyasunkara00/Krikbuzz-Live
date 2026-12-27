import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const match = {
  id: 'x1', format: 'T20I', status: 'live', venue: 'Demo Ground', when: 'Today',
  sides: [{ team: 'IND', score: '10/0', overs: '1' }, { team: 'AUS' }],
  players: [{ id: 1, name: 'A Rao', team: 'IND', role: 'Batter', captain: true }],
};

test('cards link to matches and the Match Centre shows each state', async () => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const Card = (await vite.ssrLoadModule('/src/components/MatchCard.jsx')).default;
    const { MatchView } = await vite.ssrLoadModule('/src/pages/MatchCentre.jsx');
    const html = (props) => renderToStaticMarkup(createElement(MatchView, props));
    assert.match(renderToStaticMarkup(createElement(Card, { match })), /href="#\/match\/x1"/);
    assert.match(html({ loading: true }), /Loading/);
    assert.match(html({ error: new Error('x') }), /Try again/);
    assert.match(html({}), /Match not found/);
    assert.match(html({ match }), /No data available/);
    assert.match(html({ match, initialTab: 'Playing XI' }), /A Rao \(C\)/);
    assert.match(html({ match, connection: 'reconnecting' }), /Reconnecting/);
    assert.match(html({ match, connection: 'live' }), /Updates connected[\s\S]*10\/0/);
    assert.match(html({ match, initialTab: 'Commentary', commentary: [{ ball: '1.1', runs: 4, type: '', text: 'Lovely drive' }] }), /Lovely drive/);
  } finally {
    await vite.close();
  }
});
