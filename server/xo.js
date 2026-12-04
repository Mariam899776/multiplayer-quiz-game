'use strict';
// Tic-tac-toe rooms. The host plays X, the guest plays O. Pure logic, no I/O.
const { GameError, makeCode, cleanName } = require('./game');

const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function winnerOf(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { mark: board[a], line: [a, b, c] };
  }
  return null;
}

function createXo(code, name, now, rnd = Math.random) {
  const n = cleanName(name);
  if (!n) throw new GameError('Name is required');
  const id = 'x' + Math.floor(rnd() * 1e9).toString(36);
  return {
    code, board: Array(9).fill(''), turn: 'X', status: 'waiting', // waiting | playing | won | draw
    players: { X: { id, name: n, wins: 0 }, O: null },
    winner: null, line: null, touchedAt: now,
  };
}

function joinXo(g, name, now, rnd = Math.random) {
  const n = cleanName(name);
  if (!n) throw new GameError('Name is required');
  if (g.players.O) throw new GameError('The room is full');
  if (g.players.X.name === n) throw new GameError('That name is already used in the room');
  g.players.O = { id: 'x' + Math.floor(rnd() * 1e9).toString(36) + 'o', name: n, wins: 0 };
  g.status = 'playing';
  g.touchedAt = now;
  return g.players.O.id;
}

function markOf(g, playerId) {
  if (g.players.X.id === playerId) return 'X';
  if (g.players.O && g.players.O.id === playerId) return 'O';
  return null;
}

function moveXo(g, playerId, cell, now) {
  const mark = markOf(g, playerId);
  if (!mark) throw new GameError('Unknown player');
  if (g.status !== 'playing') throw new GameError('The game is not in progress');
  if (g.turn !== mark) throw new GameError('Not your turn');
  const c = Number(cell);
  if (!Number.isInteger(c) || c < 0 || c > 8) throw new GameError('Invalid square');
  if (g.board[c]) throw new GameError('That square is taken');
  g.board[c] = mark;
  const w = winnerOf(g.board);
  if (w) {
    g.status = 'won'; g.winner = w.mark; g.line = w.line; g.players[w.mark].wins += 1;
  } else if (g.board.every(Boolean)) {
    g.status = 'draw';
  } else {
    g.turn = mark === 'X' ? 'O' : 'X';
  }
  g.touchedAt = now;
}

// Either player can start another round; the loser (or O after a draw) opens, to keep it fair.
function rematchXo(g, playerId, now) {
  if (!markOf(g, playerId)) throw new GameError('Unknown player');
  if (g.status !== 'won' && g.status !== 'draw') throw new GameError('The round is still in progress');
  const next = g.status === 'won' ? (g.winner === 'X' ? 'O' : 'X') : (g.turn === 'X' ? 'O' : 'X');
  g.board = Array(9).fill('');
  g.turn = next; g.status = 'playing'; g.winner = null; g.line = null;
  g.touchedAt = now;
}

function viewXo(g, playerId) {
  return {
    code: g.code, board: g.board, turn: g.turn, status: g.status,
    winner: g.winner, line: g.line,
    me: markOf(g, playerId),
    players: {
      X: { name: g.players.X.name, wins: g.players.X.wins },
      O: g.players.O ? { name: g.players.O.name, wins: g.players.O.wins } : null,
    },
  };
}

module.exports = { winnerOf, createXo, joinXo, moveXo, rematchXo, viewXo, makeCode };
