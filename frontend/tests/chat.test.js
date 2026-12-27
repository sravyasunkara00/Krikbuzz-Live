import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createChat } from '../src/lib/chatStore.js';
import { createMatchSocket } from '../src/lib/matchSocket.js';

const msg = (id, message = `m${id}`) => ({ id, username: 'asha', message, createdAt: '2026-12-26T10:00:00Z' });
const page = (data, nextCursor = null) => ({ data, meta: { nextCursor } });
const texts = (chat) => chat.getState().messages.map((m) => m.message);

test('loads history, pages back and never duplicates', async () => {
  const paths = [];
  const chat = createChat('f1', async (path) => { paths.push(path); return path.includes('cursor') ? page([msg(1)]) : page([msg(2), msg(3)], 2); });
  await chat.load();
  chat.receive([msg(3), msg(4)]);
  await chat.load(true);
  chat.receive([msg(4)]);
  assert.deepEqual(texts(chat), ['m1', 'm2', 'm3', 'm4']);
  assert.equal(chat.getState().nextCursor, null);
  assert.match(paths[1], /cursor=2/);
});

test('sends once while busy and keeps the same client ID on retry', async () => {
  const calls = [];
  let fail = true;
  const chat = createChat('f1', async (path, options) => {
    calls.push(options);
    if (fail) throw Object.assign(new Error('boom'), { status: 500 });
    return { data: msg(5, 'hi') };
  });
  assert.equal((await chat.send('   ', 't')).ok, false);
  assert.equal((await chat.send('x'.repeat(501), 't')).ok, false);
  await Promise.all([chat.send(' hi ', 't'), chat.send(' hi ', 't')]);
  assert.equal(calls.length, 1);
  assert.doesNotMatch(chat.getState().error, /boom/);
  fail = false;
  assert.equal((await chat.send('hi', 't')).ok, true);
  assert.equal(calls[0].body.clientId, calls[1].body.clientId);
  assert.deepEqual([calls[1].body.message, calls[1].token, texts(chat)], ['hi', 't', ['hi']]);
});

test('explains 401, 422 and 429', async () => {
  for (const [status, expected] of [[401, /log in again/], [422, /insult/], [429, /too quickly/]]) {
    const reason = status === 429 ? 'Sending too quickly' : 'Please do not insult other fans';
    const chat = createChat('f1', async () => { throw Object.assign(new Error(status === 429 ? 'You are sending messages too quickly' : reason), { status }); });
    assert.deepEqual(await chat.send('hello', 't'), { ok: false, status });
    assert.match(chat.getState().error, expected);
  }
});

test('a closed chat ignores late replies, so matches never mix', async () => {
  let finish;
  const old = createChat('f1', () => new Promise((resolve) => { finish = resolve; }));
  const unsubscribe = old.subscribe(() => assert.fail('listener should be gone'));
  unsubscribe();
  const loading = old.load();
  finish(page([msg(1)]));
  await loading;
  assert.deepEqual(texts(old), []);
  const next = createChat('l1', async () => page([]));
  await next.load();
  assert.deepEqual([next.getState().loaded, texts(next)], [true, []]);
});

test('takes chat events from the match socket until it is closed', () => {
  const got = [];
  let socket;
  class Fake {
    readyState = 1;
    constructor() { socket = this; }
    send() {}
    close() {}
  }
  const client = createMatchSocket({ url: 'ws://x', matchId: 'f1', lastSequence: 0, WebSocketImpl: Fake, onEvent: (e) => got.push(e.payload.id), onStatus() {} });
  const event = (sequence, matchId = 'f1') => ({ data: JSON.stringify({ type: 'CHAT_MESSAGE', matchId, sequence, payload: msg(sequence) }) });
  for (const e of [event(1), event(1), event(2, 'l1')]) socket.onmessage(e);
  client.close();
  assert.equal(socket.onmessage, null);
  assert.deepEqual(got, [1]);
});

test('renders the tab, empty state, login prompt and plain text', async () => {
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  try {
    const View = (await vite.ssrLoadModule('/src/components/chat/ChatView.jsx')).default;
    const { MatchView } = await vite.ssrLoadModule('/src/pages/MatchCentre.jsx');
    const state = { messages: [], loaded: true, nextCursor: null, error: null };
    const html = (props) => renderToStaticMarkup(createElement(View, { state, draft: '', connection: 'live', ...props }));
    assert.match(html({}), /No messages yet[\s\S]*Log in to join the chat/);
    const full = html({ user: { username: 'asha' }, state: { ...state, nextCursor: 3, messages: [msg(3, '<img src=x>')] } });
    assert.match(full, /Load older[\s\S]*asha[\s\S]*&lt;img src=x&gt;[\s\S]*Send/);
    assert.match(html({ connection: 'reconnecting' }), /Disconnected/);
    const match = { id: 'f1', status: 'live', format: 'T20I', sides: [{ team: 'IND' }, { team: 'AUS' }] };
    assert.match(renderToStaticMarkup(createElement(MatchView, { match })), /Scorecard[\s\S]*Commentary[\s\S]*Predict[\s\S]*>Chat</);
  } finally {
    await vite.close();
  }
});
