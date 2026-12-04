const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../game');

const seq = () => { let i = 0; return () => ((i++ * 0.37) % 1); };

function twoPlayerRoom() {
  const room = g.createRoom('ABCD', 'Mona', 0, seq());
  const b = g.addPlayer(room, 'Ali', 0, seq());
  return { room, a: room.players[0], b };
}

test('name rules', () => {
  assert.throws(() => g.createRoom('ABCD', '   ', 0), g.GameError);
  const { room } = twoPlayerRoom();
  assert.throws(() => g.addPlayer(room, 'Ali', 0), /already used/);
});

test('host needs two players to start and only host can start', () => {
  const room = g.createRoom('ABCD', 'Mona', 0);
  assert.throws(() => g.startGame(room, room.hostId, 5, 0), /two players/);
  const b = g.addPlayer(room, 'Ali', 0);
  assert.throws(() => g.startGame(room, b.id, 5, 0), /host/);
  g.startGame(room, room.hostId, 5, 0);
  assert.equal(room.phase, 'question');
  assert.equal(room.questions.length, 5);
});

test('cannot join after start', () => {
  const { room } = twoPlayerRoom();
  g.startGame(room, room.hostId, 3, 0);
  assert.throws(() => g.addPlayer(room, 'Sara', 0), /already started/);
});

test('correct answer scores with speed bonus, wrong scores zero', () => {
  const { room, a, b } = twoPlayerRoom();
  g.startGame(room, a.id, 3, 0);
  const q = room.questions[0];
  g.submitAnswer(room, a.id, q.a, 0);
  g.submitAnswer(room, b.id, (q.a + 1) % 4, 1000);
  assert.equal(room.phase, 'reveal'); // everyone answered
  assert.equal(a.score, 150);
  assert.equal(b.score, 0);
});

test('slower correct answer earns less', () => {
  assert.equal(g.pointsFor(0, 0), 150);
  assert.equal(g.pointsFor(g.QUESTION_MS, 0), 100);
  assert.ok(g.pointsFor(7500, 0) < 150 && g.pointsFor(7500, 0) > 100);
});

test('timeout moves to reveal, then next question, then finished', () => {
  const { room, a } = twoPlayerRoom();
  g.startGame(room, a.id, 3, 0);
  g.tick(room, g.QUESTION_MS + 1);
  assert.equal(room.phase, 'reveal');
  g.tick(room, g.QUESTION_MS + g.REVEAL_MS + 1);
  assert.equal(room.phase, 'question');
  assert.equal(room.index, 1);
  g.tick(room, 1e9);
  assert.equal(room.phase, 'finished');
});

test('double answers and bad choices are rejected', () => {
  const { room, a } = twoPlayerRoom();
  g.startGame(room, a.id, 3, 0);
  assert.throws(() => g.submitAnswer(room, a.id, 9, 10), /Invalid/);
  g.submitAnswer(room, a.id, 0, 10);
  assert.throws(() => g.submitAnswer(room, a.id, 1, 20), /already answered/);
});

test('view hides the right answer during the question', () => {
  const { room, a } = twoPlayerRoom();
  g.startGame(room, a.id, 3, 0);
  const v = g.viewFor(room, a.id, 100);
  assert.equal(v.correct, undefined);
  assert.equal(v.question.choices.length, 4);
  g.tick(room, g.QUESTION_MS + 1);
  assert.notEqual(g.viewFor(room, a.id, g.QUESTION_MS + 2).correct, undefined);
});

test('every question has 4 choices and a valid answer index', () => {
  for (const q of require('../questions')) {
    assert.equal(q.c.length, 4);
    assert.ok(q.a >= 0 && q.a < 4);
  }
});
