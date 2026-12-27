import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatchSocket } from '../src/lib/matchSocket.js';
import { applyEvent } from '../src/lib/liveUpdate.js';

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sockets = [], events = [], statuses = [];
  class Fake {
    readyState = 0;
    sent = [];
    constructor() { sockets.push(this); }
    send(m) { this.sent.push(JSON.parse(m)); }
    open() { this.readyState = 1; this.onopen(); }
    receive(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    close() { this.readyState = 3; this.onclose(); }
  }
  const client = createMatchSocket({ url: 'ws://x', matchId: 'l1', lastSequence: 5, WebSocketImpl: Fake, onEvent: (e) => events.push(e.sequence), onStatus: (s) => statuses.push(s) });
  return { client, sockets, events, statuses };
}
const event = (sequence) => ({ matchId: 'l1', sequence });

test('subscribes, ignores duplicates and resumes after backoff', (t) => {
  const { sockets, events, statuses } = setup(t);
  sockets[0].open();
  assert.deepEqual(sockets[0].sent[0], { type: 'RESUME_MATCH', matchId: 'l1', lastSequence: 5 });
  sockets[0].receive({ type: 'SUBSCRIPTION_SUCCESS', lastSequence: 6 });
  sockets[0].receive({ type: 'REPLAY_EVENTS', events: [event(6)] });
  sockets[0].receive(event(6));
  sockets[0].receive(event(7));
  assert.deepEqual(events, [6, 7]);
  assert.equal(statuses.at(-1), 'live');

  sockets[0].close();
  assert.equal(statuses.at(-1), 'reconnecting');
  t.mock.timers.tick(999);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  sockets[1].close(); // second failure waits twice as long
  t.mock.timers.tick(1999);
  assert.equal(sockets.length, 2);
  t.mock.timers.tick(1);
  sockets[2].open();
  assert.equal(sockets[2].sent[0].lastSequence, 7);
});

test('leaving unsubscribes and never reconnects', (t) => {
  const { client, sockets } = setup(t);
  sockets[0].open();
  client.close();
  assert.equal(sockets[0].sent.at(-1).type, 'UNSUBSCRIBE_MATCH');
  t.mock.timers.tick(60_000);
  assert.equal(sockets.length, 1);
});

test('applies score, commentary and status events', () => {
  let data = { match: { status: 'live', sides: [{ team: 'SA', score: '142/2' }] }, commentary: [] };
  data = applyEvent(data, { type: 'SCORE_UPDATE', payload: { team: 'SA', totalScore: 146, wickets: 2, overs: '26.1', note: 'n' } });
  const ball = { type: 'COMMENTARY_UPDATE', payload: { ball: '26.1', runs: 4, type: '', text: 'Four' } };
  data = applyEvent(applyEvent(data, ball), ball);
  data = applyEvent(data, { type: 'MATCH_STATUS_UPDATE', payload: { status: 'COMPLETED' } });
  assert.equal(data.match.sides[0].score, '146/2');
  assert.equal(data.commentary.length, 1);
  assert.equal(data.match.status, 'result');
});
