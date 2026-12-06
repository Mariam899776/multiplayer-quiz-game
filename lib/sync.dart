import 'api.dart';
import 'store.dart';

/// Sends results that were finished while offline. Returns how many the server
/// accepted, or 0 when it could not be reached (they stay queued).
Future<int> syncPendingResults(Api api, ResultStore store) async {
  final pending = await store.pending();
  if (pending.isEmpty) return 0;
  try {
    await api.postSoloResults([for (final r in pending) r.toApi()]);
    await store.markSynced([for (final r in pending) r.id]);
    return pending.length;
  } catch (_) {
    return 0;
  }
}
