'use strict';
// Car taxi game: up to 4 players drive around a small city, pick up passengers
// and drop them at landmarks. Most deliveries in the time limit wins.
const { GameError } = require('./game');

const MAX_PLAYERS = 4;
const DURATION_S = Number(process.env.CARS_DURATION) || 150;
const WORLD = 2400;
const ROADS = [300, 900, 1500, 2100];
const ROAD_HALF = 80;
const CAR_R = 20;

const COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#fb8c00', '#8e24aa', '#ffffff', '#212121'];
const TYPES = {
  mercedes: { label: 'Mercedes', maxV: 330, acc: 260, turn: 2.6 },
  bmw: { label: 'BMW', maxV: 345, acc: 270, turn: 2.8 },
  audi: { label: 'Audi', maxV: 335, acc: 265, turn: 2.7 },
  porsche: { label: 'Porsche', maxV: 360, acc: 290, turn: 2.9 },
  lamborghini: { label: 'Lamborghini', maxV: 385, acc: 320, turn: 2.4 },
  toyota: { label: 'Toyota', maxV: 300, acc: 240, turn: 3.1 },
};

// Blocks between roads are solid buildings.
const BUILDINGS = [];
for (let i = 0; i < ROADS.length - 1; i++) {
  for (let j = 0; j < ROADS.length - 1; j++) {
    BUILDINGS.push({
      x: ROADS[i] + ROAD_HALF, y: ROADS[j] + ROAD_HALF,
      w: ROADS[i + 1] - ROADS[i] - 2 * ROAD_HALF, h: ROADS[j + 1] - ROADS[j] - 2 * ROAD_HALF,
    });
  }
}

const LANDMARKS = [
  { name: 'Airport', x: 600, y: 300 }, { name: 'Mall', x: 1200, y: 300 },
  { name: 'University', x: 1800, y: 300 }, { name: 'Hospital', x: 300, y: 1200 },
  { name: 'Hotel', x: 2100, y: 1200 }, { name: 'Station', x: 600, y: 2100 },
  { name: 'Club', x: 1200, y: 2100 }, { name: 'Waterfront', x: 1800, y: 2100 },
];

const LIMIT_LO = ROADS[0] - ROAD_HALF + CAR_R;
const LIMIT_HI = ROADS[ROADS.length - 1] + ROAD_HALF - CAR_R;

function rid(p) { return p + Math.random().toString(36).slice(2, 8); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function createCars(code, name, now) {
  const room = { code, hostId: null, players: [], phase: 'lobby', timeLeft: DURATION_S, passengers: [], touchedAt: now, winnerIds: [] };
  room.hostId = joinCars(room, name, now);
  return room;
}

function cleanName(name) {
  const n = String(name || '').trim().slice(0, 16);
  if (!n) throw new GameError('Enter your name');
  return n;
}

function joinCars(room, name, now) {
  if (room.phase === 'playing') throw new GameError('The game has already started');
  if (room.players.length >= MAX_PLAYERS) throw new GameError('The room is full (4 players max)');
  const id = rid('c');
  const i = room.players.length;
  room.players.push({
    id, name: cleanName(name), color: COLORS[i % COLORS.length], type: Object.keys(TYPES)[i % 4],
    x: 380 + i * 80, y: 300 + (i % 2 ? 25 : -25), a: 0, v: 0, steer: 0, throttle: 0, score: 0, pax: null,
  });
  room.touchedAt = now || Date.now();
  return id;
}

function player(room, id) {
  const p = room.players.find((q) => q.id === id);
  if (!p) throw new GameError('Unknown player');
  return p;
}

function configCars(room, id, { color, type }) {
  const p = player(room, id);
  if (color !== undefined) {
    if (!COLORS.includes(color)) throw new GameError('Unsupported color');
    p.color = color;
  }
  if (type !== undefined) {
    if (!TYPES[type]) throw new GameError('Unsupported car model');
    p.type = type;
  }
}

function inputCars(room, id, steer, throttle) {
  const p = player(room, id);
  p.steer = clamp(Number(steer) || 0, -1, 1);
  p.throttle = clamp(Number(throttle) || 0, -1, 1);
}

// Each player's device drives its own car (instant controls) and reports where it is.
function posCars(room, id, x, y, a, v, now = Date.now()) {
  const p = player(room, id);
  if (room.phase !== 'playing') return;
  if (![x, y, a, v].every((n) => typeof n === 'number' && Number.isFinite(n))) return;
  p.x = clamp(x, LIMIT_LO, LIMIT_HI); p.y = clamp(y, LIMIT_LO, LIMIT_HI);
  p.a = a; p.v = clamp(v, -TYPES[p.type].maxV, TYPES[p.type].maxV + 20);
  p.authAt = now;
}

function randomPassenger(room) {
  const horizontal = Math.random() < 0.5;
  const road = ROADS[Math.floor(Math.random() * ROADS.length)];
  const along = 300 + Math.random() * 1800;
  const off = (Math.random() < 0.5 ? -1 : 1) * 50;
  const x = horizontal ? along : road + off;
  const y = horizontal ? road + off : along;
  let dest = Math.floor(Math.random() * LANDMARKS.length);
  for (let k = 0; k < 8; k++) {
    const L = LANDMARKS[dest];
    if (Math.hypot(L.x - x, L.y - y) > 500) break;
    dest = (dest + 1) % LANDMARKS.length;
  }
  return { id: rid('p'), x: Math.round(x), y: Math.round(y), dest };
}

function fillPassengers(room) {
  while (room.passengers.length < 5) room.passengers.push(randomPassenger(room));
}

function startCars(room, id, now) {
  if (id !== room.hostId) throw new GameError('Only the host can start');
  if (room.phase === 'playing') throw new GameError('The game is already running');
  room.phase = 'playing';
  room.timeLeft = DURATION_S;
  room.winnerIds = [];
  room.passengers = [];
  room.players.forEach((p, i) => {
    Object.assign(p, { x: 380 + i * 80, y: 300 + (i % 2 ? 25 : -25), a: 0, v: 0, steer: 0, throttle: 0, score: 0, pax: null, authAt: 0 });
  });
  fillPassengers(room);
  room.touchedAt = now || Date.now();
}

function hitsBuilding(x, y) {
  for (const b of BUILDINGS) {
    if (x > b.x - CAR_R && x < b.x + b.w + CAR_R && y > b.y - CAR_R && y < b.y + b.h + CAR_R) return true;
  }
  return false;
}

function stepCars(room, dt, now = Date.now()) {
  if (room.phase !== 'playing') return;
  room.timeLeft = Math.max(0, room.timeLeft - dt);
  for (const p of room.players) {
    if (p.authAt && now - p.authAt < 1500) continue; // position comes from the player's own device
    const t = TYPES[p.type];
    if (p.throttle !== 0) p.v += p.throttle * t.acc * dt * (p.throttle < 0 && p.v > 0 ? 1.8 : 1);
    else p.v -= p.v * Math.min(1, 1.8 * dt);
    p.v = clamp(p.v, -t.maxV * 0.4, t.maxV);
    p.a += p.steer * t.turn * dt * clamp(p.v / 70, -1, 1);
    const nx = p.x + Math.cos(p.a) * p.v * dt;
    const ny = p.y + Math.sin(p.a) * p.v * dt;
    const cx = clamp(nx, LIMIT_LO, LIMIT_HI);
    const cy = clamp(ny, LIMIT_LO, LIMIT_HI);
    if (hitsBuilding(cx, cy)) {
      // slide along walls: try each axis alone
      if (!hitsBuilding(cx, p.y)) p.x = cx;
      else if (!hitsBuilding(p.x, cy)) p.y = cy;
      p.v *= -0.25;
    } else { p.x = cx; p.y = cy; }
  }
  // car to car bumps (server-driven cars only)
  for (let i = 0; i < room.players.length; i++) {
    for (let j = i + 1; j < room.players.length; j++) {
      const a = room.players[i], b = room.players[j];
      if ((a.authAt && now - a.authAt < 1500) || (b.authAt && now - b.authAt < 1500)) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0 && d < CAR_R * 2) {
        const push = (CAR_R * 2 - d) / 2, ux = (a.x - b.x) / d, uy = (a.y - b.y) / d;
        for (const [q, s] of [[a, 1], [b, -1]]) {
          const px = q.x + ux * push * s, py = q.y + uy * push * s;
          if (!hitsBuilding(px, py)) { q.x = clamp(px, LIMIT_LO, LIMIT_HI); q.y = clamp(py, LIMIT_LO, LIMIT_HI); }
        }
      }
    }
  }
  for (const p of room.players) {
    if (!p.pax) {
      const k = room.passengers.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 55);
      if (k >= 0) { p.pax = room.passengers.splice(k, 1)[0]; }
    } else {
      const L = LANDMARKS[p.pax.dest];
      if (Math.hypot(L.x - p.x, L.y - p.y) < 85) { p.score += 1; p.pax = null; }
    }
  }
  fillPassengers(room);
  if (room.timeLeft <= 0) {
    room.phase = 'finished';
    const best = Math.max(...room.players.map((p) => p.score));
    room.winnerIds = room.players.filter((p) => p.score === best).map((p) => p.id);
    room.players.forEach((p) => { p.v = 0; p.throttle = 0; p.steer = 0; });
  }
}

const r1 = (n) => Math.round(n * 10) / 10;
function viewCars(room, id) {
  return {
    code: room.code, phase: room.phase, you: id, isHost: id === room.hostId, hostId: room.hostId,
    timeLeft: Math.ceil(room.timeLeft), winnerIds: room.winnerIds,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, color: p.color, type: p.type, label: TYPES[p.type].label,
      x: r1(p.x), y: r1(p.y), a: Math.round(p.a * 100) / 100, v: Math.round(p.v), score: p.score,
      pax: p.pax ? p.pax.dest : null,
    })),
    passengers: room.passengers.map((q) => ({ id: q.id, x: q.x, y: q.y, dest: q.dest })),
  };
}

module.exports = {
  createCars, joinCars, configCars, inputCars, posCars, startCars, stepCars, viewCars,
  COLORS, TYPES, BUILDINGS, LANDMARKS, ROADS, ROAD_HALF, WORLD, MAX_PLAYERS, DURATION_S,
};
