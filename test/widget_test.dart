import 'package:flutter/widgets.dart';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:quiz_duel/api.dart';
import 'package:quiz_duel/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('empty name shows a message, create goes to lobby', (tester) async {
    final client = MockClient((req) async {
      if (req.method == 'POST' && req.url.path == '/api/rooms') {
        return http.Response(jsonEncode({'code': 'ABCD', 'playerId': 'p1'}), 200,
            headers: {'content-type': 'application/json; charset=utf-8'});
      }
      return http.Response(
          jsonEncode({
            'code': 'ABCD', 'phase': 'lobby', 'isHost': true, 'total': 0, 'index': -1,
            'players': [{'id': 'p1', 'name': 'Mona', 'score': 0}],
            'leaderboard': [{'id': 'p1', 'name': 'Mona', 'score': 0}],
          }),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'});
    });
    await tester.pumpWidget(QuizApp(api: Api('http://test', client: client)));

    await tester.tap(find.byKey(const Key('createButton')));
    await tester.pump();
    expect(find.text('Enter your name first'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('nameField')), 'Mona');
    await tester.tap(find.byKey(const Key('createButton')));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('ABCD'), findsOneWidget);
    expect(find.byKey(const Key('startButton')), findsOneWidget);
    // Stop the polling timer.
    await tester.pumpWidget(const SizedBox());
  });
}
