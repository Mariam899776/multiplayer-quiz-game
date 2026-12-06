import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:quiz_duel/api.dart';
import 'package:quiz_duel/xo.dart';

void main() {
  testWidgets('board shows marks and my tap sends a move', (tester) async {
    int? moved;
    final client = MockClient((req) async {
      if (req.method == 'POST' && req.url.path.endsWith('/move')) {
        moved = jsonDecode(req.body)['cell'];
        return http.Response('{"ok":true}', 200);
      }
      return http.Response(
          jsonEncode({
            'code': 'ABCD',
            'board': ['X', '', '', '', 'O', '', '', '', ''],
            'turn': 'X',
            'status': 'playing',
            'winner': null,
            'line': null,
            'me': 'X',
            'players': {
              'X': {'name': 'منى', 'wins': 0},
              'O': {'name': 'علي', 'wins': 0}
            },
          }),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'});
    });
    await tester.pumpWidget(MaterialApp(
        home: XoRoomScreen(api: Api('http://t', client: client), code: 'ABCD', playerId: 'x1')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Your turn'), findsOneWidget);
    await tester.tap(find.byKey(const Key('cell2')));
    await tester.pump();
    expect(moved, 2);
    await tester.pumpWidget(const SizedBox());
  });
}
