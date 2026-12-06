import 'package:flutter_test/flutter_test.dart';
import 'package:quiz_duel/store.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  SoloResult make(int score, {String id = '', bool synced = false}) => SoloResult(
        id: id.isEmpty ? 'id-$score' : id,
        name: 'Mona',
        score: score,
        correct: 5,
        total: 10,
        playedAt: DateTime(2026, 12, 6, 2, 30),
        synced: synced,
      );

  test('a saved result comes back after a restart', () async {
    final store = ResultStore();
    await store.add(make(320));
    final again = ResultStore();
    final all = await again.load();
    expect(all.length, 1);
    expect(all.first.score, 320);
    expect(all.first.correct, 5);
    expect(all.first.total, 10);
    expect(all.first.synced, isFalse);
  });

  test('newest result comes first and the list is capped', () async {
    final store = ResultStore();
    for (var i = 0; i < ResultStore.keep + 5; i++) {
      await store.add(make(i));
    }
    final all = await store.load();
    expect(all.length, ResultStore.keep);
    expect(all.first.score, ResultStore.keep + 4);
  });

  test('unsynced results are the queue and marking clears it', () async {
    final store = ResultStore();
    await store.add(make(100, id: 'a'));
    await store.add(make(200, id: 'b', synced: true));
    await store.add(make(300, id: 'c'));

    final pending = await store.pending();
    expect(pending.map((r) => r.id).toList(), ['c', 'a']);

    await store.markSynced(['a', 'c']);
    expect(await store.pending(), isEmpty);
    expect((await store.load()).length, 3, reason: 'syncing must not delete history');
  });

  test('the best score survives syncing', () async {
    final store = ResultStore();
    await store.add(make(120, id: 'a'));
    await store.add(make(640, id: 'b'));
    await store.add(make(300, id: 'c'));
    expect((await store.best())!.score, 640);
    await store.markSynced(['a', 'b', 'c']);
    expect((await store.best())!.score, 640);
  });

  test('the player name is remembered', () async {
    final store = ResultStore();
    expect(await store.lastName(), '');
    await store.saveName('  Mariam  ');
    expect(await ResultStore().lastName(), 'Mariam');
  });

  test('a damaged store reads as empty instead of crashing', () async {
    SharedPreferences.setMockInitialValues({ResultStore.resultsKey: 'not json at all'});
    final store = ResultStore();
    expect(await store.load(), isEmpty);
    expect(await store.best(), isNull);
    await store.add(make(50));
    expect((await store.load()).length, 1);
  });

  test('the payload sent to the server has the fields it needs', () {
    final api = make(410).toApi();
    expect(api['id'], isA<String>());
    expect(api['score'], 410);
    expect(api['correct'], 5);
    expect(api['total'], 10);
    expect(DateTime.parse(api['at'] as String).isUtc, isTrue);
    expect(api.containsKey('synced'), isFalse);
  });
}
