'use strict';
// Pure game logic. No I/O, so it can be tested with a fake clock.
const qbank = require('./qbank');

const QUESTION_MS = 15000; // time to answer
const REVEAL_MS = 4000; // time showing the right answer
const MAX_PLAYERS = 8;
const BASE_POINTS = 100;
const SPEED_BONUS = 50;

function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The room code people type to join. The letters I and O are left out so the code
// cannot be read as 1 and 0, and a taken code is simply rolled again.
function makeCode(existing, rnd = Math.random) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += letters[Math.floor(rnd() * letters.length)];
    if (!existing.has(c)) return c;
  }
}

function cleanName(name) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 16);
  return n;
}

function createRoom(code, hostName, now, rnd = Math.random) {
  const name = cleanName(hostName);
  if (!name) throw new GameError('Name is required');
  const host = { id: 'p' + Math.floor(rnd() * 1e9).toString(36), name, score: 0 };
  return {
    code,
    hostId: host.id,
    players: [host],
    phase: 'lobby', // lobby | question | reveal | finished
    questions: [],
    index: -1,
    phaseStart: now,
    answers: {}, // playerId -> { choice, at } for the current question
    createdAt: now,
    touchedAt: now,
  };
}

class GameError extends Error {}

function addPlayer(room, name, now, rnd = Math.random) {
  const n = cleanName(name);
  if (!n) throw new GameError('Name is required');
  if (room.phase !== 'lobby') throw new GameError('The game has already started');
  if (room.players.length >= MAX_PLAYERS) throw new GameError('The room is full');
  if (room.players.some((p) => p.name === n)) throw new GameError('That name is already used in the room');
  const p = { id: 'p' + Math.floor(rnd() * 1e9).toString(36) + room.players.length, name: n, score: 0 };
  room.players.push(p);
  room.touchedAt = now;
  return p;
}

function startGame(room, playerId, rounds, now, rnd = Math.random) {
  if (room.hostId !== playerId) throw new GameError('Only the host can start the game');
  if (room.phase !== 'lobby') throw new GameError('The game has already started');
  if (room.players.length < 2) throw new GameError('At least two players are needed');
  const bank = qbank.list();
  const n = Math.max(3, Math.min(Number(rounds) || 8, bank.length));
  room.questions = shuffle(bank, rnd).slice(0, n);
  room.index = 0;
  room.phase = 'question';
  room.phaseStart = now;
  room.answers = {};
  room.touchedAt = now;
}

// An answer is accepted only once: the player must be in the room, the question must
// still be open, and they must not have answered it already. tick() is called before
// and after so a question that ran out of time is closed first.
function submitAnswer(room, playerId, choice, now) {
  tick(room, now);
  if (room.phase !== 'question') throw new GameError('There is no open question');
  if (!room.players.some((p) => p.id === playerId)) throw new GameError('Unknown player');
  if (room.answers[playerId]) throw new GameError('You already answered');
  const c = Number(choice);
  if (!Number.isInteger(c) || c < 0 || c > 3) throw new GameError('Invalid choice');
  room.answers[playerId] = { choice: c, at: now };
  room.touchedAt = now;
  tick(room, now);
}

function pointsFor(answerAt, phaseStart) {
  const left = Math.max(0, QUESTION_MS - (answerAt - phaseStart));
  return BASE_POINTS + Math.round((left / QUESTION_MS) * SPEED_BONUS);
}

function reveal(room, now) {
  const q = room.questions[room.index];
  for (const p of room.players) {
    const a = room.answers[p.id];
    if (a && a.choice === q.a) p.score += pointsFor(a.at, room.phaseStart);
  }
  room.phase = 'reveal';
  room.phaseStart = now;
}

// Advances the room by time. Safe to call repeatedly.
// The clock. Every request calls this, so a room moves from question to reveal to the
// next question without needing a timer of its own.
function tick(room, now) {
  for (;;) {
    if (room.phase === 'question') {
      const everyone = room.players.every((p) => room.answers[p.id]);
      if (everyone || now - room.phaseStart >= QUESTION_MS) {
        reveal(room, everyone ? Math.min(now, room.phaseStart + QUESTION_MS) : room.phaseStart + QUESTION_MS);
        continue;
      }
    } else if (room.phase === 'reveal') {
      if (now - room.phaseStart >= REVEAL_MS) {
        const at = room.phaseStart + REVEAL_MS;
        if (room.index + 1 >= room.questions.length) {
          room.phase = 'finished';
          room.phaseStart = at;
        } else {
          room.index += 1;
          room.phase = 'question';
          room.phaseStart = at;
          room.answers = {};
        }
        continue;
      }
    }
    return;
  }
}

function leaderboard(room) {
  return room.players
    .map((p) => ({ id: p.id, name: p.name, score: p.score }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// What a given player is allowed to see. The right answer is hidden during the question.
// What one player is allowed to see. The right answer is only included once the room
// is in the reveal phase, so nobody can read it out of the response early.
function viewFor(room, playerId, now) {
  tick(room, now);
  const view = {
    code: room.code,
    phase: room.phase,
    isHost: room.hostId === playerId,
    total: room.questions.length,
    index: room.index,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      answered: room.phase === 'question' ? !!room.answers[p.id] : undefined,
    })),
    leaderboard: leaderboard(room),
  };
  if (room.phase === 'question' || room.phase === 'reveal') {
    const q = room.questions[room.index];
    view.question = { text: q.q, choices: q.c };
    const total = room.phase === 'question' ? QUESTION_MS : REVEAL_MS;
    view.msLeft = Math.max(0, total - (now - room.phaseStart));
    const mine = room.answers[playerId];
    view.myChoice = mine ? mine.choice : null;
    if (room.phase === 'reveal') {
      view.correct = q.a;
      view.picks = {};
      for (const p of room.players) {
        const a = room.answers[p.id];
        view.picks[p.id] = a ? a.choice : null;
      }
    }
  }
  return view;
}

module.exports = {
  QUESTION_MS, REVEAL_MS, MAX_PLAYERS, GameError,
  makeCode, createRoom, addPlayer, startGame, submitAnswer, tick, viewFor, leaderboard, pointsFor, cleanName,
};
