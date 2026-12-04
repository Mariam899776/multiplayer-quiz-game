const test = require('node:test');
const assert = require('node:assert/strict');
const xo = require('../xo');
const { createServer } = require('../index');

function room() {
  const g = xo.createXo('ABCD', 'Mona', 0);
  const o = xo.joinXo(g, 'Ali', 0);
  return { g, x: g.players.X.id, o };
}

test('X moves first, turns alternate, occupied cells rejected', () => {
  const { g, x, o } = room();
  assert.throws(() => xo.moveXo(g, o, 0, 1), /Not your turn/);
  xo.moveXo(g, x, 0, 1);
  assert.throws(() => xo.moveXo(g, o, 0, 2), /taken/);
  xo.moveXo(g, o, 4, 2);
  assert.deepEqual(g.board.slice(0, 5), ['X', '', '', '', 'O']);
});

test('cannot move before an opponent joins', () => {
  const g = xo.createXo('ABCD', 'Mona', 0);
  assert.throws(() => xo.moveXo(g, g.players.X.id, 0, 1), /not in progress/);
});

test('row win, win counter, rematch lets loser open', () => {
  const { g, x, o } = room();
  for (const [p, c] of [[x, 0], [o, 3], [x, 1], [o, 4], [x, 2]]) xo.moveXo(g, p, c, 1);
  assert.equal(g.status, 'won');
  assert.equal(g.winner, 'X');
  assert.deepEqual(g.line, [0, 1, 2]);
  assert.equal(g.players.X.wins, 1);
  assert.throws(() => xo.moveXo(g, o, 5, 2), /not in progress/);
  xo.rematchXo(g, o, 3);
  assert.equal(g.turn, 'O');
  assert.equal(g.board.every((c) => c === ''), true);
});

test('draw detected', () => {
  const { g, x, o } = room();
  const order = [[x,0],[o,1],[x,2],[o,4],[x,3],[o,5],[x,7],[o,6],[x,8]];
  for (const [p, c] of order) xo.moveXo(g, p, c, 1);
  assert.equal(g.status, 'draw');
});

test('diagonal and column wins', () => {
  assert.equal(xo.winnerOf(['X','','','','X','','','','X']).mark, 'X');
  assert.equal(xo.winnerOf(['','O','','','O','','','O','']).mark, 'O');
  assert.equal(xo.winnerOf(Array(9).fill('')), null);
});

test('xo over HTTP', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json() }; };
  try {
    const c = await call('POST', '/api/xo', { name: 'Mona' });
    const code = c.j.code;
    const j = await call('POST', `/api/xo/${code}/join`, { name: 'Ali' });
    assert.equal(j.s, 200);
    assert.equal((await call('POST', `/api/xo/${code}/join`, { name: 'Sara' })).s, 400);
    assert.equal((await call('POST', `/api/xo/${code}/move`, { playerId: j.j.playerId, cell: 0 })).s, 400);
    assert.equal((await call('POST', `/api/xo/${code}/move`, { playerId: c.j.playerId, cell: 0 })).s, 200);
    const v = await call('GET', `/api/xo/${code}?playerId=${j.j.playerId}`);
    assert.equal(v.j.me, 'O');
    assert.equal(v.j.board[0], 'X');
    assert.equal((await call('GET', '/api/xo/ZZZZ')).s, 404);
  } finally { server.close(); }
});
