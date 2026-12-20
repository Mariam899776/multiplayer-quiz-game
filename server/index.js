'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const game = require('./game');
const xo = require('./xo');
const cars = require('./cars');
const solo = require('./solo');
const qbank = require('./qbank');
const adminAuth = require('./admin-auth');

const PUBLIC_DIR = path.join(__dirname, 'public');

// The web bundle is stored in the repo as small parts (part0, part1, ...).
// Join them into main.dart.js when the server starts.
(function joinBundleParts() {
  try {
    const parts = fs.readdirSync(PUBLIC_DIR)
      .filter((f) => /^main\.dart\.js\.part\d+$/.test(f))
      .sort((a, b) => parseInt(a.split('part')[1], 10) - parseInt(b.split('part')[1], 10));
    if (!parts.length) return;
    const bufs = parts.map((f) => fs.readFileSync(path.join(PUBLIC_DIR, f)));
    fs.writeFileSync(path.join(PUBLIC_DIR, 'main.dart.js'), Buffer.concat(bufs));
  } catch (e) { console.error('bundle join failed', e.message); }
})();
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const rooms = new Map();
const xoRooms = new Map();
const carRooms = new Map();
const carClients = new Map(); // code -> Set of {res, playerId}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.txt': 'text/plain',
};

// This server also serves the Flutter build, so the normal case is same origin and no
// CORS header is needed. ALLOWED_ORIGINS is only for a separate dev origin.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return '';
  if (ALLOWED_ORIGINS.includes(origin)) return origin;
  try {
    if (req.headers.host && new URL(origin).host === req.headers.host) return origin;
  } catch (e) {
    return '';
  }
  return '';
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 10000) { reject(new game.GameError('Request too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new game.GameError('Invalid JSON')); } });
  });
}

// The address the proxy appended. A caller can type anything into x-forwarded-for, and
// the proxy puts the real address at the end, so only the last entry is used.
function clientIp(req) {
  const parts = String(req.headers['x-forwarded-for'] || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length) return parts[parts.length - 1];
  return req.socket.remoteAddress || '';
}

// Creating a room is cheap for a player and costs the server memory, so it is limited
// per address: enough for a group playing together, not enough to fill the process.
const createHits = new Map();
function allowCreate(ip, limit = 20, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const list = (createHits.get(ip) || []).filter((t) => now - t < windowMs);
  if (list.length >= limit) { createHits.set(ip, list); return false; }
  list.push(now);
  createHits.set(ip, list);
  if (createHits.size > 5000) {
    for (const [key, times] of createHits) if (!times.length || now - times[times.length - 1] > windowMs) createHits.delete(key);
  }
  return true;
}

function cleanup(now) {
  for (const [code, room] of rooms) if (now - room.touchedAt > ROOM_TTL_MS) rooms.delete(code);
  for (const [code, g] of carRooms) if (now - g.touchedAt > ROOM_TTL_MS) { carRooms.delete(code); carClients.delete(code); }
  for (const [code, g] of xoRooms) if (now - g.touchedAt > ROOM_TTL_MS) xoRooms.delete(code);
}

// ---- owner admin: questions ----
async function handleAdmin(req, res, url) {
  const p = url.pathname;
  if (p === '/api/admin/state') return send(res, 200, { passwordSet: adminAuth.isSet(), authed: adminAuth.authed(req) });
  if (p === '/api/admin/login') {
    const ip = clientIp(req);
    if (adminAuth.tooMany(ip)) return send(res, 429, { error: 'Too many attempts. Wait 10 minutes.' });
    const b = await readBody(req);
    if (!adminAuth.isSet()) {
      // A fresh deployment: the first password only counts with ADMIN_SETUP_TOKEN.
      if (!adminAuth.setupAllowed(clientIp(req), b.setup_token)) {
        return send(res, 403, { error: 'This deployment has no admin yet. Set ADMIN_SETUP_TOKEN and enter it to create one.' });
      }
      const err = await adminAuth.setPassword(String(b.password || ''));
      if (err) return send(res, 400, { error: err });
    } else if (!adminAuth.passwordOk(b.password)) {
      return send(res, 401, { error: 'Wrong password.' });
    }
    res.setHeader('Set-Cookie', adminAuth.cookie(req, adminAuth.issue(), 43200));
    return send(res, 200, { ok: true });
  }
  if (p === '/api/admin/logout') {
    adminAuth.logout(req);
    res.setHeader('Set-Cookie', adminAuth.cookie(req, '', 0));
    return send(res, 200, { ok: true });
  }
  if (!adminAuth.authed(req)) return send(res, 401, { error: 'Please sign in.' });
  if (p === '/api/admin/questions' && req.method === 'GET') return send(res, 200, { questions: qbank.list() });
  if (p === '/api/admin/questions' && req.method === 'PUT') {
    const b = await readBody(req);
    const { errors, rows } = qbank.validate(b.questions);
    if (errors.length) return send(res, 400, { errors });
    return send(res, 200, { questions: await qbank.save(rows) });
  }
  return send(res, 404, { error: 'Not found.' });
}

async function handleApi(req, res, url) {
  if (url.pathname.startsWith('/api/admin')) return handleAdmin(req, res, url);
  const now = Date.now();
  cleanup(now);
  const parts = url.pathname.split('/').filter(Boolean); // api rooms [code] [action]
  if (req.method === 'OPTIONS') {
    const origin = allowedOrigin(req);
    const headers = { 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Vary': 'Origin' };
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    res.writeHead(204, headers);
    return res.end();
  }
  if (parts[1] === 'health') return send(res, 200, { ok: true, rooms: rooms.size, solo: solo.stats() });
  if (parts[1] === 'solo') return handleSolo(req, res, parts, now);
  if (parts[1] === 'cars') return handleCars(req, res, url, parts, now);
  if (parts[1] === 'xo') return handleXo(req, res, url, parts, now);
  if (parts[1] !== 'rooms') return send(res, 404, { error: 'Not found' });

  if (parts.length === 2 && req.method === 'POST') {
    if (!allowCreate(clientIp(req))) return send(res, 429, { error: 'Too many games started. Try again later.' });
    const body = await readBody(req);
    const code = game.makeCode(rooms);
    const room = game.createRoom(code, body.name, now);
    rooms.set(code, room);
    return send(res, 200, { code, playerId: room.hostId });
  }

  const code = (parts[2] || '').toUpperCase();
  const room = rooms.get(code);
  if (!room) return send(res, 404, { error: 'Room not found' });
  const action = parts[3];

  if (!action && req.method === 'GET') {
    return send(res, 200, game.viewFor(room, url.searchParams.get('playerId'), now));
  }
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (action === 'join') {
      const p = game.addPlayer(room, body.name, now);
      return send(res, 200, { code, playerId: p.id });
    }
    if (action === 'start') {
      game.startGame(room, body.playerId, body.rounds, now);
      return send(res, 200, { ok: true });
    }
    if (action === 'answer') {
      game.submitAnswer(room, body.playerId, body.choice, now);
      return send(res, 200, { ok: true });
    }
  }
  return send(res, 404, { error: 'Not found' });
}


// Results from solo games played offline. The app posts them here when the
// connection comes back.
async function handleSolo(req, res, parts, now) {
  if (parts[2] === 'results' && req.method === 'POST') {
    if (!allowCreate('solo:' + clientIp(req), 60, 10 * 60 * 1000)) {
      return send(res, 429, { error: 'Too many results sent. Try again later.' });
    }
    const body = await readBody(req);
    if (!Array.isArray(body.results)) throw new game.GameError('results must be a list');
    const accepted = solo.addResults(body.results, now);
    return send(res, 200, { accepted, stats: solo.stats() });
  }
  if (parts[2] === 'leaderboard' && req.method === 'GET') {
    return send(res, 200, { leaderboard: solo.leaderboard(10), stats: solo.stats() });
  }
  return send(res, 404, { error: 'Not found' });
}

async function handleCars(req, res, url, parts, now) {
  if (parts.length === 2 && req.method === 'POST') {
    if (!allowCreate(clientIp(req))) return send(res, 429, { error: 'Too many games started. Try again later.' });
    const body = await readBody(req);
    const code = game.makeCode(carRooms);
    const r = cars.createCars(code, body.name, now);
    carRooms.set(code, r);
    return send(res, 200, { code, playerId: r.hostId });
  }
  const code = (parts[2] || '').toUpperCase();
  const r = carRooms.get(code);
  if (!r) return send(res, 404, { error: 'Room not found' });
  const action = parts[3];
  r.touchedAt = now;
  if (action === 'stream' && req.method === 'GET') {
    const playerId = url.searchParams.get('playerId');
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'Vary': 'Origin',
    });
    const client = { playerId, push: (str) => res.write('data: ' + str + '\n\n') };
    if (!carClients.has(code)) carClients.set(code, new Set());
    carClients.get(code).add(client);
    res.write('retry: 1000\n\n');
    res.write('data: ' + JSON.stringify(cars.viewCars(r, playerId)) + '\n\n');
    req.on('close', () => { const set = carClients.get(code); if (set) set.delete(client); });
    return;
  }
  if (!action && req.method === 'GET') return send(res, 200, cars.viewCars(r, url.searchParams.get('playerId')));
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (action === 'join') return send(res, 200, { code, playerId: cars.joinCars(r, body.name, now) });
    if (action === 'config') { cars.configCars(r, body.playerId, body); return send(res, 200, { ok: true }); }
    if (action === 'pos') { cars.posCars(r, body.playerId, body.x, body.y, body.a, body.v, now); return send(res, 200, { ok: true }); }
    if (action === 'input') { cars.inputCars(r, body.playerId, body.steer, body.throttle); return send(res, 200, { ok: true }); }
    if (action === 'start') { cars.startCars(r, body.playerId, now); return send(res, 200, { ok: true }); }
  }
  return send(res, 404, { error: 'Not found' });
}

let tickCount = 0;
let ticker = null;
function startTicker() {
  if (ticker) return;
  let last = Date.now();
  ticker = setInterval(() => {
    const t = Date.now();
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    tickCount += 1;
    for (const [code, r] of carRooms) {
      cars.stepCars(r, dt, t);
      const set = carClients.get(code);
      if (!set || !set.size) continue;
      if (r.phase !== 'playing' && tickCount % 6 !== 0) continue;
      for (const c of set) {
        try { c.push(JSON.stringify(cars.viewCars(r, c.playerId))); } catch (e) { set.delete(c); }
      }
    }
  }, 33);
  ticker.unref();
}

async function handleXo(req, res, url, parts, now) {
  if (parts.length === 2 && req.method === 'POST') {
    if (!allowCreate(clientIp(req))) return send(res, 429, { error: 'Too many games started. Try again later.' });
    const body = await readBody(req);
    const code = game.makeCode(xoRooms);
    const g = xo.createXo(code, body.name, now);
    xoRooms.set(code, g);
    return send(res, 200, { code, playerId: g.players.X.id });
  }
  const code = (parts[2] || '').toUpperCase();
  const g = xoRooms.get(code);
  if (!g) return send(res, 404, { error: 'Room not found' });
  const action = parts[3];
  if (!action && req.method === 'GET') return send(res, 200, xo.viewXo(g, url.searchParams.get('playerId')));
  if (req.method === 'POST') {
    const body = await readBody(req);
    if (action === 'join') return send(res, 200, { code, playerId: xo.joinXo(g, body.name, now) });
    if (action === 'move') { xo.moveXo(g, body.playerId, body.cell, now); return send(res, 200, { ok: true }); }
    if (action === 'rematch') { xo.rematchXo(g, body.playerId, now); return send(res, 200, { ok: true }); }
  }
  return send(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/hub.html';
  if (rel === '/cars' || rel === '/cars/') rel = '/cars/index.html';
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const headers = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' };
    // The service worker must be re-checked on every load so a new build's
    // offline copy replaces the old one.
    if (rel === '/sw.js') headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    res.end(data);
  });
}


// ---- minimal WebSocket (no dependencies) for the car game ----
function wsFrame(str) {
  const payload = Buffer.from(str);
  const n = payload.length;
  let head;
  if (n < 126) head = Buffer.from([0x81, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, payload]);
}

function handleUpgrade(req, socket) {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean); // api cars CODE ws
  const key = req.headers['sec-websocket-key'];
  const r = parts[0] === 'api' && parts[1] === 'cars' && parts[3] === 'ws' ? carRooms.get((parts[2] || '').toUpperCase()) : null;
  const playerId = url.searchParams.get('playerId');
  if (!key || !r || !r.players.some((p) => p.id === playerId)) { socket.write('HTTP/1.1 404 Not Found\r\n\r\n'); return socket.destroy(); }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  const code = r.code;
  const client = { playerId, push: (str) => socket.write(wsFrame(str)) };
  if (!carClients.has(code)) carClients.set(code, new Set());
  carClients.get(code).add(client);
  client.push(JSON.stringify(cars.viewCars(r, playerId)));
  let buf = Buffer.alloc(0);
  const drop = () => { const set = carClients.get(code); if (set) set.delete(client); };
  socket.on('close', drop);
  socket.on('error', () => { drop(); socket.destroy(); });
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = (buf[1] & 0x80) !== 0;
      if (len > 4096) { socket.destroy(); return; }
      if (buf.length < off + (masked ? 4 : 0) + len) return;
      let payload = buf.subarray(off + (masked ? 4 : 0), off + (masked ? 4 : 0) + len);
      if (masked) { const m = buf.subarray(off, off + 4); payload = Buffer.from(payload.map((b, i) => b ^ m[i % 4])); }
      buf = buf.subarray(off + (masked ? 4 : 0) + len);
      if (op === 8) { socket.end(); return; }
      if (op === 9) { socket.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); continue; }
      if (op !== 1) continue;
      try {
        const m = JSON.parse(payload.toString());
        r.touchedAt = Date.now();
        if (m.t === 'pos') cars.posCars(r, playerId, m.x, m.y, m.a, m.v, Date.now());
      } catch (e) { /* ignore bad frames */ }
    }
  });
}

function createServer() {
  startTicker();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const origin = allowedOrigin(req);
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      return serveStatic(req, res, url);
    } catch (e) {
      if (e instanceof game.GameError) return send(res, 400, { error: e.message });
      console.error(e);
      return send(res, 500, { error: 'Server error' });
    }
  });
  server.on('upgrade', handleUpgrade);
  return server;
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  // Fill the caches from the database (or the files) before the first request.
  Promise.all([qbank.warm(), adminAuth.warm()])
    .catch((e) => console.error('could not load saved data:', e.message))
    .finally(() => createServer().listen(port, () => console.log('Quiz Duel server on :' + port)));
}

module.exports = { createServer };
