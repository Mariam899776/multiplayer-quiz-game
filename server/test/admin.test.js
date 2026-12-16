const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// A fresh data directory and a known setup token, set before the modules are loaded.
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-admin-'));
process.env.ADMIN_SETUP_TOKEN = 'test-setup-token';
delete process.env.ADMIN_PASSWORD;

const { createServer } = require('../index');

async function withServer(fn) {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  try { await fn(base); } finally { server.close(); }
}

function post(base, path, body) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('a caller from this machine creates the first password with no token', async () => {
  await withServer(async (base) => {
    const state = await (await fetch(base + '/api/admin/state')).json();
    assert.equal(state.passwordSet, false);

    const ok = await post(base, '/api/admin/login', { password: 'owner-password' });
    assert.equal(ok.status, 200);
    assert.ok(ok.headers.get('set-cookie').includes('qz_admin='));

    // Now that a password exists, nothing about the token is asked again.
    const login = await post(base, '/api/admin/login', { password: 'owner-password' });
    assert.equal(login.status, 200);
  });
});

test('a caller from anywhere else needs the setup token', () => {
  const { setupAllowed } = require('../admin-auth');
  assert.equal(setupAllowed('127.0.0.1', ''), true);
  assert.equal(setupAllowed('::ffff:127.0.0.1', ''), true);
  assert.equal(setupAllowed('203.0.113.9', ''), false);
  assert.equal(setupAllowed('203.0.113.9', 'wrong'), false);
  assert.equal(setupAllowed('203.0.113.9', 'test-setup-token'), true);
});

test('starting games is limited per address', async () => {
  await withServer(async (base) => {
    const codes = [];
    for (let i = 0; i < 20; i += 1) {
      const r = await post(base, '/api/rooms', { name: 'Host ' + i });
      assert.equal(r.status, 200, 'room ' + i);
      codes.push((await r.json()).code);
    }
    const over = await post(base, '/api/rooms', { name: 'One too many' });
    assert.equal(over.status, 429);
    const xoOver = await post(base, '/api/xo', { name: 'One too many' });
    assert.equal(xoOver.status, 429);
  });
});
