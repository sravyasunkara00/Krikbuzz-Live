import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { request } from '../src/lib/api.js';

test('sends the token and body, and reports the server error', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: false, error: 'Predictions for that over are closed' }, { status: 409 }));
  await assert.rejects(request('/predictions', { method: 'POST', token: 'abc', body: { over: 1 } }), { status: 409, message: /closed/ });
  const [, options] = fetch.mock.calls[0].arguments;
  assert.equal(options.headers.Authorization, 'Bearer abc');
  assert.equal(options.body, '{"over":1}');
});

test('renders the pick card, history, leaderboard and login', async () => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const html = async (name, props) => renderToStaticMarkup(createElement((await vite.ssrLoadModule(`/src/components/predict/${name}.jsx`)).default, props));
    const open = { open: true, inningsNumber: 2, over: 20 };
    assert.match(await html('PickCard', { window: open }), /over 20[\s\S]*0–5 runs[\s\S]*16\+ runs[\s\S]*Submit prediction/);
    assert.match(await html('PickCard', { window: open, prediction: { category: 'SIX_TO_TEN' } }), /Change prediction[\s\S]*6–10 runs/);
    assert.match(await html('PickCard', { window: { open: false, reason: 'The match has finished' } }), /finished/);
    const row = { inningsNumber: 2, over: 20, category: 'SIX_TO_TEN', actualRuns: 6, points: 10, status: 'COMPLETED' };
    assert.match(await html('History', { rows: [row] }), /Correct/);
    assert.match(await html('History', { rows: [] }), /no predictions/);
    const entry = (rank, username) => ({ rank, username, points: 1, predictions: 1, correct: 0, accuracy: null });
    assert.match(await html('Leaderboard', { top: [entry(1, 'asha')], me: entry(14, 'ravi'), username: 'ravi' }), /#14[\s\S]*ravi[\s\S]*\(you\)/);
    assert.match(await html('PredictPanel', { matchId: 'f1' }), /Log in to predict/);
    assert.match(await html('PredictPanel', { matchId: 'r1', match: { status: 'result' } }), /has finished[\s\S]*Log in to predict/);
  } finally {
    await vite.close();
  }
});
