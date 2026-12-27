import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { WebSocketServer } from 'ws';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';

const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
const envelope = (e) => ({ eventId: e.id, matchId: e.matchId, type: e.type, sequence: e.sequence, timestamp: e.createdAt, payload: e.payload });

export function attachWebSocket(server) {
  const wss = new WebSocketServer({
    server, path: '/ws', maxPayload: 1024,
    verifyClient: ({ origin }) => !origin || origin === allowedOrigin,
  });
  const rooms = new Map(); // matchId -> Set of sockets
  const chains = new Map(); // matchId -> promise, keeps each match's work in order
  let listener, closed = false;

  const send = (socket, message) => {
    if (socket.readyState !== 1) return;
    if (socket.bufferedAmount > 1_000_000) return socket.terminate(); // too slow: it can reconnect and resume
    socket.send(JSON.stringify(message));
  };
  const queue = (matchId, task) => {
    const next = (chains.get(matchId) ?? Promise.resolve()).then(task).catch((e) => console.error('ws:', e.message));
    chains.set(matchId, next);
  };
  const leave = (socket, matchId) => {
    socket.subs.delete(matchId);
    const room = rooms.get(matchId);
    room?.delete(socket);
    if (!room?.size) rooms.delete(matchId);
  };

  // One query per match, however many viewers. Each socket gets only what it has not seen.
  async function pump(matchId, resumer) {
    let events;
    do {
      const room = rooms.get(matchId);
      if (!room) return;
      const after = Math.min(...[...room].map((s) => s.subs.get(matchId)));
      events = await prisma.matchEvent.findMany({ where: { matchId, sequence: { gt: after } }, orderBy: { sequence: 'asc' }, take: 500 });
      for (const socket of room) {
        const fresh = events.filter((e) => e.sequence > socket.subs.get(matchId)).map(envelope);
        if (!fresh.length) continue;
        if (socket === resumer) send(socket, { type: 'REPLAY_EVENTS', matchId, events: fresh });
        else fresh.forEach((e) => send(socket, e));
        socket.subs.set(matchId, fresh.at(-1).sequence);
      }
    } while (events.length === 500);
  }

  function join(socket, matchId, lastSequence, resume) {
    queue(matchId, async () => {
      const match = await prisma.match.findUnique({ where: { id: matchId }, select: { lastSequence: true } });
      if (socket.readyState !== 1) return;
      if (!match) return send(socket, { type: 'SUBSCRIPTION_ERROR', matchId, error: 'Match not found' });
      if (!socket.subs.has(matchId) && socket.subs.size >= 10) return send(socket, { type: 'SUBSCRIPTION_ERROR', matchId, error: 'Too many subscriptions' });
      socket.subs.set(matchId, Math.min(lastSequence ?? match.lastSequence, match.lastSequence));
      if (!rooms.has(matchId)) rooms.set(matchId, new Set());
      rooms.get(matchId).add(socket);
      send(socket, { type: 'SUBSCRIPTION_SUCCESS', matchId, lastSequence: match.lastSequence });
      if (resume) await pump(matchId, socket);
    });
  }

  function handle(socket, raw) {
    const now = Date.now();
    if (now - socket.windowStart > 10_000) Object.assign(socket, { windowStart: now, count: 0 });
    if (++socket.count > 20) return socket.close(1008, 'Rate limit');
    let msg;
    try { msg = JSON.parse(raw); } catch { msg = null; }
    const fail = (error) => send(socket, { type: 'SUBSCRIPTION_ERROR', error });
    const { type, matchId, lastSequence } = msg ?? {};
    if (typeof matchId !== 'string' || !/^[a-z0-9-]{1,30}$/i.test(matchId)) return fail('Invalid message');
    if (type === 'SUBSCRIBE_MATCH') return join(socket, matchId);
    if (type === 'RESUME_MATCH') {
      return Number.isInteger(lastSequence) && lastSequence >= 0 ? join(socket, matchId, lastSequence, true) : fail('Invalid lastSequence');
    }
    if (type === 'UNSUBSCRIBE_MATCH') return queue(matchId, () => leave(socket, matchId));
    fail('Unknown message type');
  }

  wss.on('connection', (socket) => {
    Object.assign(socket, { id: randomUUID(), subs: new Map(), alive: true, windowStart: 0, count: 0 });
    socket.on('pong', () => { socket.alive = true; });
    socket.on('message', (raw) => handle(socket, raw));
    socket.on('error', (e) => console.error('ws:', e.message));
    socket.on('close', () => [...socket.subs.keys()].forEach((id) => leave(socket, id)));
    send(socket, { type: 'CONNECTION_STATUS', status: 'connected', connectionId: socket.id });
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.alive) { socket.terminate(); continue; }
      socket.alive = false;
      socket.ping();
    }
  }, 30_000);

  async function listen() {
    if (closed) return;
    const client = new pg.Client({ connectionString: env.databaseUrl, connectionTimeoutMillis: 3000 });
    let retried = false;
    const retry = () => {
      if (retried || closed) return;
      retried = true;
      client.end().catch(() => {});
      setTimeout(listen, 3000).unref();
    };
    client.on('error', retry);
    client.on('end', retry);
    client.on('notification', ({ payload }) => queue(payload, () => pump(payload)));
    try {
      await client.connect();
      await client.query('LISTEN match_events');
      listener = client;
      for (const id of rooms.keys()) queue(id, () => pump(id)); // catch up after an outage
    } catch {
      retry();
    }
  }

  return {
    ready: listen(),
    viewers: (matchId) => rooms.get(matchId)?.size ?? 0,
    async close() {
      closed = true;
      clearInterval(heartbeat);
      for (const socket of wss.clients) socket.close(1001, 'Server shutting down');
      wss.close();
      await listener?.end().catch(() => {});
    },
  };
}
