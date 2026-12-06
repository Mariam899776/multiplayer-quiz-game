import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

/// One finished solo game, kept on the device so the game keeps a history with
/// no connection. [synced] is false until the server has accepted it.
class SoloResult {
  final String id;
  final String name;
  final int score;
  final int correct;
  final int total;
  final DateTime playedAt;
  final bool synced;

  SoloResult({
    required this.id,
    required this.name,
    required this.score,
    required this.correct,
    required this.total,
    required this.playedAt,
    this.synced = false,
  });

  factory SoloResult.fresh({
    required String name,
    required int score,
    required int correct,
    required int total,
    DateTime? at,
    Random? rnd,
  }) {
    final when = at ?? DateTime.now();
    final r = rnd ?? Random();
    return SoloResult(
      id: 'r${when.microsecondsSinceEpoch}-${r.nextInt(100000)}',
      name: name,
      score: score,
      correct: correct,
      total: total,
      playedAt: when,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'score': score,
        'correct': correct,
        'total': total,
        'at': playedAt.toIso8601String(),
        'synced': synced,
      };

  factory SoloResult.fromJson(Map<String, dynamic> j) => SoloResult(
        id: (j['id'] ?? '').toString(),
        name: (j['name'] ?? '').toString(),
        score: (j['score'] as num?)?.toInt() ?? 0,
        correct: (j['correct'] as num?)?.toInt() ?? 0,
        total: (j['total'] as num?)?.toInt() ?? 0,
        playedAt: DateTime.tryParse((j['at'] ?? '').toString()) ?? DateTime.fromMillisecondsSinceEpoch(0),
        synced: j['synced'] == true,
      );

  SoloResult copyWith({bool? synced}) => SoloResult(
        id: id,
        name: name,
        score: score,
        correct: correct,
        total: total,
        playedAt: playedAt,
        synced: synced ?? this.synced,
      );

  /// The shape the server accepts.
  Map<String, dynamic> toApi() => {
        'id': id,
        'name': name,
        'score': score,
        'correct': correct,
        'total': total,
        'at': playedAt.toUtc().toIso8601String(),
      };
}

/// Device-side storage for solo results and the player's name.
///
/// Everything here is best effort: if the platform store is missing or holds
/// junk, the game still plays, it just forgets. That is why every method
/// swallows failures instead of throwing.
class ResultStore {
  static const resultsKey = 'solo_results_v1';
  static const nameKey = 'solo_name_v1';
  static const keep = 50;

  Future<SharedPreferences?> _prefs() async {
    try {
      return await SharedPreferences.getInstance();
    } catch (_) {
      return null;
    }
  }

  Future<List<SoloResult>> load() async {
    final p = await _prefs();
    if (p == null) return [];
    final raw = p.getString(resultsKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List;
      return [
        for (final e in list)
          if (e is Map<String, dynamic>) SoloResult.fromJson(e),
      ];
    } catch (_) {
      return [];
    }
  }

  Future<void> _write(List<SoloResult> all) async {
    final p = await _prefs();
    if (p == null) return;
    try {
      await p.setString(resultsKey, jsonEncode([for (final r in all) r.toJson()]));
    } catch (_) {}
  }

  Future<void> add(SoloResult result) async {
    final all = await load();
    all.insert(0, result);
    await _write(all.take(keep).toList());
  }

  Future<List<SoloResult>> pending() async =>
      [for (final r in await load()) if (!r.synced) r];

  Future<void> markSynced(Iterable<String> ids) async {
    final set = ids.toSet();
    if (set.isEmpty) return;
    final all = await load();
    await _write([
      for (final r in all) set.contains(r.id) ? r.copyWith(synced: true) : r,
    ]);
  }

  Future<SoloResult?> best() async {
    SoloResult? top;
    for (final r in await load()) {
      if (top == null || r.score > top.score) top = r;
    }
    return top;
  }

  Future<String> lastName() async {
    final p = await _prefs();
    if (p == null) return '';
    try {
      return p.getString(nameKey) ?? '';
    } catch (_) {
      return '';
    }
  }

  Future<void> saveName(String name) async {
    final p = await _prefs();
    if (p == null) return;
    try {
      await p.setString(nameKey, name.trim());
    } catch (_) {}
  }
}
