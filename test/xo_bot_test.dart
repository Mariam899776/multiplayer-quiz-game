import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:quiz_duel/xo_bot.dart';

List<String> boardOf(String marks) => [for (final c in marks.split('')) c == '.' ? '' : c];

void main() {
  test('spots a winner and a full board', () {
    expect(xoWinner(boardOf('XXX......')), 'X');
    expect(xoWinner(boardOf('O..O..O..')), 'O');
    expect(xoWinner(boardOf('X........')), isNull);
    expect(xoWinningLine(boardOf('..X..X..X')), [2, 5, 8]);
    expect(xoBoardFull(boardOf('XOXOXOOXO')), isTrue);
    expect(xoBoardFull(boardOf('XOX......')), isFalse);
  });

  test('the computer takes a win when it has one', () {
    final move = xoBotMove(boardOf('OO.......'), 'O', level: 'normal', rnd: Random(1));
    expect(move, 2);
  });

  test('the computer blocks a line about to complete', () {
    final move = xoBotMove(boardOf('XX.......'), 'O', level: 'normal', rnd: Random(1));
    expect(move, 2);
  });

  test('hard never loses, even against a perfect opponent', () {
    // Two hard players should draw every game: that is the proof it cannot be beaten.
    final board = List.filled(9, '');
    var turn = 'X';
    while (xoWinner(board) == null && !xoBoardFull(board)) {
      final move = xoBotMove(board, turn, level: 'hard', rnd: Random(7));
      expect(move, isNotNull);
      expect(board[move!], isEmpty);
      board[move] = turn;
      turn = turn == 'X' ? 'O' : 'X';
    }
    expect(xoWinner(board), isNull, reason: 'a perfect player must not lose or win here');
    expect(xoBoardFull(board), isTrue);
  });

  test('hard holds a draw from every opening a player can try', () {
    for (var first = 0; first < 9; first++) {
      final board = List.filled(9, '');
      board[first] = 'X';
      var turn = 'O';
      while (xoWinner(board) == null && !xoBoardFull(board)) {
        final move = xoBotMove(board, turn, level: 'hard', rnd: Random(first));
        expect(move, isNotNull);
        board[move!] = turn;
        turn = turn == 'X' ? 'O' : 'X';
      }
      expect(xoWinner(board), isNot('X'), reason: 'X opened at $first and beat the hard computer');
    }
  });

  test('a full board has no move', () {
    expect(xoBotMove(boardOf('XOXOXOOXO'), 'O', level: 'hard'), isNull);
  });
}
