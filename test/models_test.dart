import 'package:flutter_test/flutter_test.dart';
import 'package:quiz_duel/models.dart';

void main() {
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
