import 'package:flutter_test/flutter_test.dart';
import 'package:quiz_duel/models.dart';

void main() {
  xoTests();
  test('parses a question-phase room view', () {
    final v = RoomView.fromJson({
      'code': 'ABCD',
      'phase': 'question',
      'isHost': true,
      'total': 5,
      'index': 1,
      'players': [
        {'id': 'p1', 'name': 'منى', 'score': 0, 'answered': false}
      ],
      'leaderboard': [
        {'id': 'p1', 'name': 'منى', 'score': 0}
      ],
      'question': {'text': 'سؤال؟', 'choices': ['أ', 'ب', 'ج', 'د']},
      'msLeft': 9000,
      'myChoice': null,
    });
    expect(v.choices.length, 4);
    expect(v.correct, isNull);
    expect(v.isHost, isTrue);
    expect(v.players.first.answered, isFalse);
  });
}

void xoTests() {
  test('parses an XO room view', () {
    final v = XoView.fromJson({
      'code': 'ABCD',
      'board': ['X', '', '', '', 'O', '', '', '', ''],
      'turn': 'X',
      'status': 'playing',
      'winner': null,
      'line': null,
      'me': 'X',
      'players': {
        'X': {'name': 'منى', 'wins': 1},
        'O': {'name': 'علي', 'wins': 0}
      },
    });
    expect(v.myTurn, isTrue);
    expect(v.board[4], 'O');
    expect(v.oName, 'علي');
    expect(v.line, isEmpty);
  });
}
