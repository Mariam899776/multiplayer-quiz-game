import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:quiz_duel/api.dart';
import 'package:quiz_duel/main.dart';
import 'package:quiz_duel/questions.dart';
import 'package:quiz_duel/store.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> tapKey(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(Key(key)));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 600));
}

void main() {
  testWidgets('a whole solo round plays with the server unreachable', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.binding.setSurfaceSize(const Size(520, 1000));

    // Every request fails, the same way a phone with no connection fails.
    final offline = MockClient((req) async => throw Exception('no network'));
    await tester.pumpWidget(QuizApp(api: Api('http://test', client: offline)));
    await tester.pump();
    await tester.pump();

    expect(find.byKey(const Key('offlineBanner')), findsOneWidget);
    expect(find.text('Play solo (works offline)'), findsOneWidget);

    await tapKey(tester, 'soloButton');
    await tapKey(tester, 'soloStartButton');

    for (var i = 0; i < 10; i++) {
      final text = tester.widget<Text>(find.byKey(const Key('soloQuestionText'))).data!;
      final question = soloQuestions.firstWhere((q) => q.text == text);
      await tester.tap(find.byKey(Key('soloChoice${question.answer}')));
      await tester.pump();
      expect(find.byKey(const Key('soloFeedback')), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('soloNextButton')));
      await tester.tap(find.byKey(const Key('soloNextButton')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));
    }

    expect(find.byKey(const Key('soloResultTitle')), findsOneWidget);
    final note = tester.widget<Text>(find.byKey(const Key('soloSyncNote'))).data!;
    expect(note, contains('Saved on this device'));
    expect(note, contains('back online'), reason: 'with no server the result must say it is waiting');

    final saved = await ResultStore().load();
    expect(saved.length, 1);
    expect(saved.first.correct, 10);
    expect(saved.first.score, greaterThan(0));
    expect(saved.first.synced, isFalse, reason: 'nothing could have reached the server');

    await tester.pumpWidget(const SizedBox());
    await tester.binding.setSurfaceSize(null);
  });

  testWidgets('XO against the computer needs no server', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.binding.setSurfaceSize(const Size(520, 1000));
    final offline = MockClient((req) async => throw Exception('no network'));
    await tester.pumpWidget(QuizApp(api: Api('http://test', client: offline)));
    await tester.pump();
    await tester.pump();

    await tapKey(tester, 'xoBotButton');

    await tester.tap(find.byKey(const Key('xoBotCell4')));
    await tester.pump(const Duration(milliseconds: 700));

    expect(
        find.descendant(of: find.byKey(const Key('xoBotCell4')), matching: find.text('X')),
        findsOneWidget);
    expect(find.text('Your turn'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.binding.setSurfaceSize(null);
  });
}
