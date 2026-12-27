// Needs a migrated and seeded database. Uses its own temporary match.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { prisma } from '../src/lib/prisma.js';
import { attachWebSocket } from '../src/ws/index.js';
import { recordBall } from '../src/realtime/publisher.js';

const ID = 'ws-test';
let server, hub, url;

before(async () => {
  await prisma.match.deleteMany({ where: { id: ID } });
  const src = await prisma.match.findUnique({ where: { id: 'f1' }, include: { teams: true, players: true, innings: { orderBy: { number: 'asc' }, include: { batting: true, bowling: true } } } });
  const strip = (rows, key) => rows.map(({ [key]: _, ...row }) => row);
  await prisma.match.create({ data: {
    id: ID, format: 'ODI', status: 'LIVE', venue: 'Test', startTime: new Date(),
    teams: { create: strip(src.teams, 'matchId') },
    players: { create: strip(src.players, 'matchId') },
    innings: { create: src.innings.map(({ id, matchId, batting, bowling, ...i }) => ({ ...i, batting: { create: strip(batting, 'inningsId') }, bowling: { create: strip(bowling, 'inningsId') } })) },
  } });
  server = createServer();
  hub = attachWebSocket(server);
  await hub.ready;
  server.listen(0);
  await once(server, 'listening');
  url = `ws://localhost:${server.address().port}/ws`;
});

after(async () => {
  await hub.close();
  server.close();
  await prisma.match.deleteMany({ where: { id: ID } });
  await prisma.$disconnect();
});

async function client(message) {
  const socket = new WebSocket(url);
  const inbox = [];
  socket.on('message', (raw) => inbox.push(JSON.parse(raw)));
  await once(socket, 'open');
  const until = async (check) => {
    for (let i = 0; i < 200; i++) { if (check(inbox)) return; await sleep(20); }
    assert.fail(`timed out: ${JSON.stringify(inbox).slice(0, 300)}`);
  };
  if (message) {
    socket.send(JSON.stringify(message));
    await until((m) => m.some((x) => x.type.startsWith('SUBSCRIPTION')));
  }
  return { socket, inbox, until, events: () => inbox.filter((m) => m.sequence) };
}
const subscribe = { type: 'SUBSCRIBE_MATCH', matchId: ID };
const ball = (extra) => recordBall(ID, { runs: 1, text: 'Test ball', ...extra });

test('connects and rejects invalid messages', async () => {
  const c = await client();
  await c.until((m) => m[0]?.type === 'CONNECTION_STATUS');
  for (const bad of ['nonsense', '{"type":"SCORE_UPDATE","matchId":"ws-test"}', '{"type":"RESUME_MATCH","matchId":"ws-test","lastSequence":-1}']) c.socket.send(bad);
  await c.until((m) => m.filter((x) => x.type === 'SUBSCRIPTION_ERROR').length === 3);
  c.socket.close();
});

test('concurrent publishes reach subscribers once, in order', async () => {
  const a = await client(subscribe), b = await client(subscribe), other = await client({ type: 'SUBSCRIBE_MATCH', matchId: 'l1' });
  await Promise.all([ball(), ball(), ball()]);
  await a.until(() => a.events().length === 9);
  await b.until(() => b.events().length === 9);
  assert.deepEqual(a.events().map((e) => e.sequence), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(a.events(), b.events());
  assert.equal(other.events().length, 0);

  b.socket.send(JSON.stringify({ type: 'UNSUBSCRIBE_MATCH', matchId: ID }));
  await sleep(100);
  assert.equal(hub.viewers(ID), 1);
  await ball({ requestId: 'same' });
  assert.equal((await ball({ requestId: 'same' })).duplicate, true);
  await a.until(() => a.events().length === 12);
  assert.equal(b.events().length, 9);

  for (const c of [a, b, other]) c.socket.close();
  await sleep(100);
  assert.equal(hub.viewers(ID), 0);
});

test('a reconnecting client gets only the events it missed', async () => {
  await ball({ kind: 'wicket' });
  const c = await client({ type: 'RESUME_MATCH', matchId: ID, lastSequence: 12 });
  await c.until((m) => m.some((x) => x.type === 'REPLAY_EVENTS'));
  assert.deepEqual(c.inbox.find((x) => x.type === 'REPLAY_EVENTS').events.map((e) => e.sequence), [13, 14, 15]);
  c.socket.close();
});

test('accepts trusted and missing origins, rejects untrusted origins', async () => {
  const trusted = new WebSocket(url, {
    origin: 'http://localhost:5173',
  });

  await once(trusted, 'open');
  trusted.close();

  const missing = new WebSocket(url);
  await once(missing, 'open');
  missing.close();

  const untrusted = new WebSocket(url, {
    origin: 'https://evil.example',
  });

  const rejected = new Promise((resolve, reject) => {
    untrusted.once('unexpected-response', (_request, response) => {
      response.resume();
      resolve(response.statusCode);
    });

    untrusted.once('open', () => {
      untrusted.close();
      reject(new Error('Untrusted origin was incorrectly accepted'));
    });

    untrusted.once('error', () => {});
  });

  assert.equal(await rejected, 401);
});
  
test('limits each connection to 10 match subscriptions', async () => {
  const extraIds = ['ws-limit-a', 'ws-limit-b'];
  const matchIds = [
    'f1', 'l1', 'l2', 'r1', 'r2',
    'u1', 'u2', 'u3', ID,
    ...extraIds,
  ];

  await prisma.match.deleteMany({
    where: { id: { in: extraIds } },
  });

  await prisma.match.createMany({
    data: extraIds.map((id) => ({
      id,
      format: 'ODI',
      status: 'LIVE',
      venue: 'WebSocket limit test',
      startTime: new Date(),
    })),
  });

  const c = await client();

  try {
    for (const matchId of matchIds.slice(0, 10)) {
      c.socket.send(JSON.stringify({
        type: 'SUBSCRIBE_MATCH',
        matchId,
      }));
    }

    await c.until((messages) =>
      messages.filter((m) => m.type === 'SUBSCRIPTION_SUCCESS').length === 10
    );

    c.socket.send(JSON.stringify({
      type: 'SUBSCRIBE_MATCH',
      matchId: extraIds[1],
    }));

    await c.until((messages) =>
      messages.some((m) =>
        m.type === 'SUBSCRIPTION_ERROR' &&
        m.error === 'Too many subscriptions'
      )
    );
  } finally {
    c.socket.close();
    await prisma.match.deleteMany({
      where: { id: { in: extraIds } },
    });
  }
});
test('closes clients that exceed 20 messages within 10 seconds', async () => {
  const socket = new WebSocket(url);

  await once(socket, 'open');

  const closed = once(socket, 'close');

  for (let i = 0; i < 21; i++) {
    socket.send(JSON.stringify({
      type: 'INVALID',
      matchId: ID,
    }));
  }

  const [code, reason] = await closed;

  assert.equal(code, 1008);
  assert.equal(reason.toString(), 'Rate limit');
});