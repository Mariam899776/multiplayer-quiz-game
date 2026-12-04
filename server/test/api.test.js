const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../index');

async function call(base, method, path, body) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
}

test('full flow over HTTP', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  try {
    const created = await call(base, 'POST', '/api/rooms', { name: 'Mona' });
    assert.equal(created.status, 200);
    const { code, playerId: host } = created.json;
    assert.match(code, /^[A-Z]{4}$/);

    const joined = await call(base, 'POST', `/api/rooms/${code.toLowerCase()}/join`, { name: 'Ali' });
    assert.equal(joined.status, 200);
    const guest = joined.json.playerId;

    const dup = await call(base, 'POST', `/api/rooms/${code}/join`, { name: 'Ali' });
    assert.equal(dup.status, 400);

    const early = await call(base, 'POST', `/api/rooms/${code}/start`, { playerId: guest });
    assert.equal(early.status, 400);

    assert.equal((await call(base, 'POST', `/api/rooms/${code}/start`, { playerId: host, rounds: 3 })).status, 200);
    const view = await call(base, 'GET', `/api/rooms/${code}?playerId=${host}`);
    assert.equal(view.json.phase, 'question');
    assert.equal(view.json.correct, undefined);

    await call(base, 'POST', `/api/rooms/${code}/answer`, { playerId: host, choice: 0 });
    await call(base, 'POST', `/api/rooms/${code}/answer`, { playerId: guest, choice: 1 });
    const after = await call(base, 'GET', `/api/rooms/${code}?playerId=${host}`);
    assert.equal(after.json.phase, 'reveal');
    assert.ok(after.json.correct >= 0);

    assert.equal((await call(base, 'GET', '/api/rooms/ZZZZ')).status, 404);
    assert.equal((await call(base, 'GET', '/api/health')).status, 200);
  } finally {
    server.close();
  }
});
