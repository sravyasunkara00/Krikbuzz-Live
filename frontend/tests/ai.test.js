import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createAssistant, createFeed } from '../src/lib/aiStore.js';

const failing = (status, message) => async () => { throw Object.assign(new Error(message), { status }); };

test('sends a question with the token and keeps the reply', async () => {
  const calls = [];
  const ai = createAssistant('f1', async (path, options) => { calls.push([path, options]); return { data: { answer: '14 runs', source: 'ai' } }; });
  assert.equal((await ai.ask(' How many? ', 't')).ok, true);
  assert.deepEqual([calls[0][0], calls[0][1].token, calls[0][1].body], ['/ai/matches/f1/ask', 't', { question: 'How many?' }]);
  assert.deepEqual(ai.getState().messages.map((m) => m.text), ['How many?', '14 runs']);
});

test('refuses empty and duplicate questions', async () => {
  let calls = 0;
  const ai = createAssistant('f1', async () => { calls++; return { data: { answer: 'ok', source: 'ai' } }; });
  await ai.ask('   ', 't');
  assert.match(ai.getState().error, /3 to 300/);
  await Promise.all([ai.ask('Who bats?', 't'), ai.ask('Who bats?', 't')]);
  assert.equal(calls, 1);
});

test('explains 400, 401, 429 and network errors without internals', async () => {
  for (const [status, message, expected] of [[400, 'Please ask about this match', /ask about/], [401, 'x', /log in/], [429, 'x', /Too many/], [undefined, 'ECONNREFUSED stack', /unavailable/]]) {
    const ai = createAssistant('f1', failing(status, message));
    assert.deepEqual(await ai.ask('Who bats?', 't'), { ok: false, status });
    assert.match(ai.getState().error, expected);
    assert.doesNotMatch(ai.getState().error, /ECONN/);
  }
});

test('a reset drops replies that arrive late', async () => {
  let finish;
  const ai = createAssistant('f1', () => new Promise((resolve) => { finish = resolve; }));
  const pending = ai.ask('Who bats?', 't');
  ai.reset();
  finish({ data: { answer: 'old', source: 'ai' } });
  await pending;
  assert.deepEqual(ai.getState().messages, []);
});

test('groups live updates into one request and stops on unmount', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  const feed = createFeed('f1', 'insights', async () => { calls++; return { data: [] }; });
  const stop = feed.subscribe(() => {});
  for (let i = 0; i < 3; i++) feed.refresh();
  t.mock.timers.tick(800);
  await Promise.resolve();
  assert.equal(calls, 1);
  feed.refresh();
  stop();
  t.mock.timers.tick(800);
  assert.equal(calls, 1);
});

test('renders analysis, insights, commentary, empty and login states', async () => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const views = await vite.ssrLoadModule('/src/components/ai/AiViews.jsx');
    const html = (component, props) => renderToStaticMarkup(createElement(component, props));
    assert.match(html(views.Analysis, { analysis: { text: '<b>Close</b>', source: 'ai' } }), /AI interpretation[\s\S]*&lt;b&gt;Close/);
    assert.match(html(views.Insights, { state: { data: [{ title: 'Chase', text: '14 needed' }] } }), /Facts from match data[\s\S]*Chase[\s\S]*14 needed/);
    assert.match(html(views.AiCommentary, { state: { data: [{ deliveryId: 7, text: 'Lovely' }] }, balls: [{ id: 7, ball: '18.3' }] }), /AI 18\.3[\s\S]*Lovely/);
    assert.match(html(views.AiCommentary, { state: { data: [] } }), /No AI commentary/);
    assert.match(html(views.Assistant, { messages: [{ id: 1, role: 'ai', text: 'Fourteen', source: 'fallback' }], draft: '' }), /Database summary[\s\S]*Fourteen/);
    const Panel = (await vite.ssrLoadModule('/src/components/ai/AiPanel.jsx')).default;
    assert.match(html(Panel, { matchId: 'f1', assistant: createAssistant('f1') }), /Log in to use AI/);
  } finally {
    await vite.close();
  }
});
