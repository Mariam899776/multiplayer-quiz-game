import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:quiz_duel/questions.dart';
import 'package:quiz_duel/solo.dart';

void main() {
  test('the question bank is big enough for a full game', () {
    expect(soloQuestions.length, greaterThanOrEqualTo(50));
    for (final q in soloQuestions) {
      expect(q.choices.length, 4, reason: q.text);
      expect(q.answer, inInclusiveRange(0, 3), reason: q.text);
      expect(q.text.trim().isEmpty, isFalse);
    }
  });

  test('a fast correct answer scores more than a slow one', () {
    expect(soloPoints(15000), 150);
    expect(soloPoints(0), 100);
    expect(soloPoints(7500), 125);
    expect(soloPoints(15000), greaterThan(soloPoints(2000)));
  });

  test('correct answers add points and wrong ones do not', () {
    final q = soloQuestions.first;
    final s = SoloSession([q]);
    s.answer(q.answer, 15000);
    expect(s.correct, 1);
    expect(s.score, 150);
    expect(s.picked, q.answer);

    final s2 = SoloSession([q]);
    final wrong = (q.answer + 1) % 4;
    s2.answer(wrong, 15000);
    expect(s2.correct, 0);
    expect(s2.score, 0);
    expect(s2.lastPoints, 0);
  });

  test('a second tap does not score twice', () {
    final q = soloQuestions.first;
    final s = SoloSession([q]);
    s.answer(q.answer, 15000);
    s.answer(q.answer, 15000);
    expect(s.score, 150);
    expect(s.correct, 1);
  });

  test('running out of time counts as a miss and can still move on', () {
    final q = soloQuestions.first;
    final s = SoloSession([q]);
    s.timeout();
    expect(s.answered, isTrue);
    expect(s.picked, -1);
    expect(s.score, 0);
    s.next();
    expect(s.done, isTrue);
    expect(s.finished, isTrue);
  });

  test('the session walks through every question and ends', () {
    final s = SoloSession(soloQuestions.take(3).toList());
    for (var i = 0; i < 3; i++) {
      expect(s.done, isFalse);
      s.answer(s.current.answer, 10000);
      s.next();
    }
    expect(s.done, isTrue);
    expect(s.correct, 3);
    expect(s.score, 3 * soloPoints(10000));
  });

  test('picking questions respects the count and the category', () {
    final all = pickQuestions(count: 12, rnd: Random(1));
    expect(all.length, 12);

    final flags = pickQuestions(count: 5, category: 'flags', rnd: Random(2));
    expect(flags.length, 5);
    expect(flags.every((q) => q.category == 'flags'), isTrue);

    final general = pickQuestions(count: 5, category: 'general', rnd: Random(3));
    expect(general.every((q) => q.category == 'general'), isTrue);

    // Asking for more than exist gives what there is, not a crash.
    final tooMany = pickQuestions(count: 999, category: 'flags', rnd: Random(4));
    expect(tooMany.length, soloQuestions.where((q) => q.category == 'flags').length);
  });

  test('two rounds do not always ask the same questions', () {
    final a = pickQuestions(count: 10, rnd: Random(11)).map((q) => q.text).toList();
    final b = pickQuestions(count: 10, rnd: Random(12)).map((q) => q.text).toList();
    expect(a, isNot(equals(b)));
  });
}
