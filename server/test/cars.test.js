const test = require('node:test');
const assert = require('node:assert/strict');
const cars = require('../cars');
const { createServer } = require('../index');

function room() {
  const r = cars.createCars('ABCD', 'Mona', 0);
  const b = cars.joinCars(r, 'Ali', 0);
  const c = cars.joinCars(r, 'Sara', 0);
  return { r, a: r.hostId, b, c };
}

test('max 4 players, only host starts', () => {
  const { r, b } = room();
  cars.joinCars(r, 'Fourth', 0);
  assert.throws(() => cars.joinCars(r, 'Fifth', 0), /full/);
  assert.throws(() => cars.startCars(r, b, 0), /Only the host/);
  cars.startCars(r, r.hostId, 0);
  assert.equal(r.phase, 'playing');
  assert.throws(() => cars.joinCars(r, 'Late', 0), /already started/);
});

test('color and car type can change, bad values rejected', () => {
  const { r, a } = room();
  cars.configCars(r, a, { color: '#1e88e5', type: 'porsche' });
  assert.equal(cars.viewCars(r, a).players[0].label, 'Porsche');
  assert.throws(() => cars.configCars(r, a, { type: 'ufo' }), /model/);
  assert.throws(() => cars.configCars(r, a, { color: 'pink' }), /color/);
});

test('real brands exist', () => {
  for (const k of ['mercedes', 'bmw', 'audi', 'porsche']) assert.ok(cars.TYPES[k]);
});

test('car accelerates and drives forward', () => {
  const { r, a } = room();
  cars.startCars(r, a, 0);
  const p = r.players[0]; const x0 = p.x;
  cars.inputCars(r, a, 0, 1);
  for (let i = 0; i < 30; i++) cars.stepCars(r, 1 / 30);
  assert.ok(p.x > x0 + 50);
});

test('buildings block cars', () => {
  const { r, a } = room();
  cars.startCars(r, a, 0);
  const p = r.players[0];
  p.x = 900; p.y = 480; p.a = Math.PI / 2; p.v = 300; // road between, heading south into a block
  p.x = 700; p.y = 330; p.a = Math.PI / 2; p.v = 300; // inside first block column, heading into building 1
  cars.inputCars(r, a, 0, 1);
  for (let i = 0; i < 60; i++) cars.stepCars(r, 1 / 30);
  const b = cars.BUILDINGS[0];
  assert.ok(!(p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h));
});

test('pickup then delivery scores a point', () => {
  const { r, a } = room();
  cars.startCars(r, a, 0);
  const p = r.players[0];
  r.passengers = [{ id: 'p1', x: p.x, y: p.y, dest: 0 }];
  cars.stepCars(r, 1 / 30);
  assert.equal(p.pax.dest, 0);
  const L = cars.LANDMARKS[0]; p.x = L.x; p.y = L.y;
  cars.stepCars(r, 1 / 30);
  assert.equal(p.score, 1); assert.equal(p.pax, null);
});

test('game ends and picks the winner', () => {
  const { r, a } = room();
  cars.startCars(r, a, 0);
  r.players[1].score = 3;
  r.timeLeft = 0.01;
  cars.stepCars(r, 0.05);
  assert.equal(r.phase, 'finished');
  assert.deepEqual(r.winnerIds, [r.players[1].id]);
});

test('HTTP: create, join, config, start, stream', async () => {
  const srv = createServer().listen(0);
  const base = 'http://localhost:' + srv.address().port + '/api/cars';
  const post = (u, b) => fetch(base + u, { method: 'POST', body: JSON.stringify(b) }).then((x) => x.json());
  const c = await post('', { name: 'Mona' });
  const j = await post('/' + c.code + '/join', { name: 'Ali' });
  await post('/' + c.code + '/config', { playerId: j.playerId, color: '#43a047', type: 'audi' });
  await post('/' + c.code + '/start', { playerId: c.playerId });
  const ac = new AbortController();
  const res = await fetch(base + '/' + c.code + '/stream?playerId=' + j.playerId, { signal: ac.signal });
  const reader = res.body.getReader();
  let txt = '';
  while (!txt.includes('"phase":"playing"')) txt += new TextDecoder().decode((await reader.read()).value);
  assert.ok(txt.includes('Audi'));
  ac.abort(); srv.closeAllConnections(); srv.close();
});

test('client-reported position is kept and drives pickup', () => {
  const { r, a } = room();
  cars.startCars(r, a, 0);
  const p = r.players[0];
  r.passengers = [{ id: 'p1', x: 700, y: 300, dest: 1 }];
  cars.posCars(r, a, 700, 300, 0, 200, 1000);
  cars.stepCars(r, 1 / 30, 1100);
  assert.equal(Math.round(p.x), 700);
  assert.equal(p.pax.dest, 1);
  cars.posCars(r, a, 99999, 0, 0, 0, 1200); // out of bounds is clamped
  assert.ok(p.x < 2300);
  cars.posCars(r, a, NaN, 0, 0, 0, 1300); // junk ignored
  assert.ok(Number.isFinite(p.x));
});

test('WebSocket: handshake, state frame, position message', async () => {
  const net = require('node:net');
  const srv = createServer().listen(0);
  const port = srv.address().port;
  const base = 'http://localhost:' + port + '/api/cars';
  const post = (u, b) => fetch(base + u, { method: 'POST', body: JSON.stringify(b) }).then((x) => x.json());
  const c = await post('', { name: 'Mona' });
  await post('/' + c.code + '/start', { playerId: c.playerId });
  const sock = net.connect(port, 'localhost');
  let got = Buffer.alloc(0);
  sock.on('data', (d) => { got = Buffer.concat([got, d]); });
  sock.write('GET /api/cars/' + c.code + '/ws?playerId=' + c.playerId + ' HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(got.toString().includes('101 Switching Protocols'));
  assert.ok(got.toString().includes('s3pPLMBiTxaQ9kYGzzhZRbK+xOo='));
  assert.ok(got.toString().includes('"phase":"playing"'));
  // masked text frame with a pos message
  const payload = Buffer.from(JSON.stringify({ t: 'pos', x: 800, y: 300, a: 0, v: 100 }));
  const mask = Buffer.from([1, 2, 3, 4]);
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  sock.write(Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, masked]));
  await new Promise((r) => setTimeout(r, 200));
  const view = await fetch(base + '/' + c.code + '?playerId=' + c.playerId).then((x) => x.json());
  assert.equal(Math.round(view.players[0].x), 800);
  sock.destroy(); srv.closeAllConnections(); srv.close();
});
