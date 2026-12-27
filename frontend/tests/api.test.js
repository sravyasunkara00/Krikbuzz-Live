import { test } from 'node:test';
import assert from 'node:assert/strict';
import { get } from '../src/lib/api.js';
import { toMatch } from '../src/lib/adapt.js';

test('returns data and throws with the status on failure', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, data: [1] }));
  assert.deepEqual(await get('/x'), [1]);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: false, error: 'Match not found' }, { status: 404 }));
  await assert.rejects(get('/x'), { status: 404 });
});

test('converts API matches to the UI shape', () => {
  const m = toMatch({ format: 'TEST', status: 'COMPLETED', startTime: '2026-12-22T04:30:00Z' });
  assert.equal(`${m.format} ${m.status}`, 'Test result');
  assert.match(m.when, /22 Dec.*IST/);
});
