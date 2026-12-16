const test = require('node:test');
const assert = require('node:assert/strict');
const solo = require('../solo');
const { createServer } = require('../index');

test('keeps a valid result and reports the best per name', () => {
  solo.reset();
  const now = Date.now();
  const accepted = solo.addResults([
    { id: 'a1', name: 'Mona', score: 640, correct: 6, total: 10, at: new Date(now).toISOString() },
    { id: 'a2', name: 'Mona', score: 810, correct: 8, total: 10 },
    { id: 'a3', name: 'Ali', score: 500, correct: 5, total: 10 },
  ], now);
  assert.equal(accepted, 3);
  assert.equal(solo.stats().players, 2);
  const board = solo.leaderboard();
  assert.equal(board[0].name, 'Mona');
  assert.equal(board[0].score, 810);
  assert.equal(board[1].name, 'Ali');
});

test('the same result sent twice is only counted once', () => {
  solo.reset();
  const r = { id: 'dup-1', name: 'Mona', score: 300, correct: 3, total: 5 };
  assert.equal(solo.addResults([r]), 1);
  assert.equal(solo.addResults([r]), 0);
  assert.equal(solo.stats().results, 1);
});

test('junk results are skipped, good ones still land', () => {
  solo.reset();
  const accepted = solo.addResults([
    null,
    'not an object',
    { name: 'X', score: 'lots', correct: 1, total: 2 },
    { name: 'Y', score: 100, correct: 5, total: 2 }, // more correct than questions
    { name: 'Z', score: 100, correct: 1, total: 0 },
    { name: 'Good', score: 220, correct: 2, total: 3 },
  ]);
  assert.equal(accepted, 1);
  assert.equal(solo.leaderboard()[0].name, 'Good');
});

test('names are trimmed and capped', () => {
  solo.reset();
  solo.addResults([{ id: 'n1', name: '   a   very   long   name   here   ', score: 120, correct: 1, total: 1 }]);
  const name = solo.leaderboard()[0].name;
  assert.equal(name.length, 16);
  assert.ok(!name.includes('  '));
});

test('offline results post over HTTP', async () => {
  solo.reset();
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  try {
    const res = await fetch(base + '/api/solo/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ results: [{ id: 'h1', name: 'Mona', score: 740, correct: 7, total: 10 }] }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.accepted, 1);

    const board = await (await fetch(base + '/api/solo/leaderboard')).json();
    assert.equal(board.leaderboard[0].name, 'Mona');

    const bad = await fetch(base + '/api/solo/results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ results: 'nope' }),
    });
    assert.equal(bad.status, 400);
  } finally {
    server.close();
  }
});

test('a score that the game cannot produce is refused', () => {
  solo.reset();
  const accepted = solo.addResults([
    { id: 'fake-1', name: 'Cheater', score: 99999, correct: 1, total: 10 }, // 99999 for one answer
    { id: 'fake-2', name: 'Cheater', score: 50, correct: 2, total: 10 },     // below the minimum
    { id: 'real-1', name: 'Mona', score: 300, correct: 2, total: 10 },       // 100-150 each
  ]);
  assert.equal(accepted, 1);
  assert.equal(solo.leaderboard()[0].name, 'Mona');
});

test('an empty round is still allowed', () => {
  solo.reset();
  assert.equal(solo.addResults([{ id: 'zero', name: 'Ali', score: 0, correct: 0, total: 5 }]), 1);
});
