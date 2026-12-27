// Creates its own users and matches and removes only those. Never touches existing rows.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { attachWebSocket } from '../src/ws/index.js';
import { register } from '../src/services/authService.js';
import { sendMessage } from '../src/services/chatService.js';
import { moderate } from '../src/services/moderationService.js';

const A = 'chat-test-a';
const B = 'chat-test-b';
const clean = async () => {
  await prisma.match.deleteMany({ where: { id: { in: [A, B] } } });
  await prisma.user.deleteMany({ where: { username: { startsWith: 'chattest_' } } });
};
let server, hub, port, alice, bob;
let n = 0;

before(async () => {
  process.env.JWT_SECRET = 'test-only-secret-0123456789-abcdefghij';
  await clean();
  for (const id of [A, B]) await prisma.match.create({ data: { id, format: 'T20', status: 'LIVE', venue: 'Test', startTime: new Date() } });
  alice = await register({ username: 'chattest_alice', password: 'password-123' });
  bob = await register({ username: 'chattest_bob', password: 'password-123' });
  server = app.listen(0);
  hub = attachWebSocket(server);
  await hub.ready;
  port = server.address().port;
});
after(async () => { await hub.close(); server.close(); await clean(); await prisma.$disconnect(); });

const body = (message, clientId = `client-id-${n++}`) => ({ message, clientId });
async function call(match, user, data, query = '') {
  const res = await fetch(`http://localhost:${port}/api/chat/${match}/messages${query}`, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(user && { Authorization: `Bearer ${user.token}` }) },
    body: data && (typeof data === 'string' ? data : JSON.stringify(data)),
  });
  return { status: res.status, ...(await res.json()) };
}
const stored = () => prisma.chatMessage.count({ where: { matchId: A } });

test('allows cricket talk and blocks abuse and spam', async () => {
  for (const ok of ['What a shot by Kohli!', 'India will kill them in the death overs', 'That was a stupid run out', 'Sixxxxxx!!! 100000 runs', 'Bumrah is going to attack the stumps']) {
    assert.equal((await moderate(ok)).ok, true, ok);
  }
  for (const bad of ['you are an idiot', 'I will kill you', 'fuuuck this', 'b1tch', 'visit www.win-money.com', 'buy buy buy buy buy buy now', 'go back to your country']) {
    assert.equal((await moderate(bad)).ok, false, bad);
  }
});

test('rejects bad requests without saving', async () => {
  assert.equal((await call(A, null, body('hello'))).status, 401);
  for (const message of ['', '    ', 'x '.repeat(251), 42]) assert.equal((await call(A, alice, body(message))).status, 400);
  assert.equal((await call(A, alice, '{bad json')).status, 400);
  assert.equal((await call('zzz', alice, body('hi'))).status, 404);
  assert.equal((await call('zzz')).status, 404);
  assert.equal((await call(A, null, null, '?cursor=abc')).status, 400);
  assert.equal(await stored(), 0);
});

test('saves approved messages, rejects others with 422, and delivers only to that match', async () => {
  const watch = async (matchId) => {
    const socket = new WebSocket(`ws://localhost:${port}/ws`);
    const inbox = [];
    socket.on('message', (raw) => inbox.push(JSON.parse(raw)));
    await once(socket, 'open');
    socket.send(JSON.stringify({ type: 'SUBSCRIBE_MATCH', matchId }));
    for (let i = 0; i < 100 && !inbox.some((m) => m.type === 'SUBSCRIPTION_SUCCESS'); i++) await sleep(20);
    return { socket, chats: () => inbox.filter((m) => m.type === 'CHAT_MESSAGE') };
  };
  const here = await watch(A);
  const elsewhere = await watch(B);

  const first = body('  Great over!  ');
  const made = await call(A, alice, { ...first, username: 'admin', userId: 1 });
  assert.deepEqual([made.status, made.data.message, made.data.username], [201, 'Great over!', 'chattest_alice']);
  assert.equal((await call(A, alice, first)).status, 200);
  const rejected = await call(A, alice, body('you are a loser'));
  assert.equal(rejected.status, 422);
  assert.ok(rejected.error.length > 5);
  assert.equal(await stored(), 1);

  await sleep(300);
  assert.equal(here.chats().length, 1);
  assert.equal(elsewhere.chats().length, 0);
  assert.doesNotMatch(JSON.stringify(here.chats()), /userId|password|token/);
  here.socket.close();
  elsewhere.socket.close();
});

test('returns history oldest first with a cursor for older messages', async () => {
  await call(A, bob, body('second'));
  await call(A, bob, body('third'));
  const latest = await call(A, null, null, '?limit=2');
  assert.deepEqual(latest.data.map((m) => m.message), ['second', 'third']);
  const older = await call(A, null, null, `?limit=2&cursor=${latest.meta.nextCursor}`);
  assert.deepEqual([older.data.map((m) => m.message), older.meta.nextCursor], [['Great over!'], null]);
});

test('limits each user to 5 messages in 10 seconds', async () => {
  const user = await register({ username: 'chattest_fast', password: 'password-123' });
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await call(B, user, body(`message ${i}`))).status);
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
  assert.equal((await call(A, user, body('another match'))).status, 429);
});

test('does not publish when moderation fails', async () => {
  const before = await stored();
  await assert.rejects(sendMessage(bob.user.id, A, body('hello'), async () => { throw new Error('down'); }), { status: 503 });
  assert.equal(await stored(), before);
});
