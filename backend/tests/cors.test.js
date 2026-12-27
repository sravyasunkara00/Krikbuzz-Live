import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('CORS allows trusted origins and rejects untrusted origins', async () => {
  const server = app.listen(0);

  try {
    const url = `http://localhost:${server.address().port}/api/health`;

    const trusted = await fetch(url, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(trusted.status, 200);
    assert.equal(trusted.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(trusted.headers.get('access-control-allow-credentials'), 'true');

    const untrusted = await fetch(url, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(untrusted.status, 403);
    assert.equal(untrusted.headers.get('access-control-allow-origin'), null);

    const noOrigin = await fetch(url);
    assert.equal(noOrigin.status, 200);

    const preflight = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve())
    );
  }
});
