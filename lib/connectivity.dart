import 'dart:async';

import 'package:flutter/foundation.dart';

import 'api.dart';

/// Whether the app can reach the server right now.
///
/// The app is usable offline, so this only decides what the screens say and
/// which results are waiting to sync. It asks the server itself instead of
/// trusting the browser's idea of "online", because a phone can be on wifi with
/// no route to the server.
class Connectivity extends ChangeNotifier {
  final Api api;
  Connectivity(this.api);

  bool _online = true;
  bool _known = false;
  Timer? _timer;

  bool get online => _online;
  bool get known => _known;

  Future<void> refresh() async {
    var reachable = true;
    try {
      await api.health();
    } catch (_) {
      reachable = false;
    }
    final changed = !_known || reachable != _online;
    _known = true;
    _online = reachable;
    if (changed) notifyListeners();
  }

  /// Called when a request failed, so the banner appears without waiting for
  /// the next poll.
  void markOffline() {
    final changed = !_known || _online;
    _known = true;
    _online = false;
    if (changed) notifyListeners();
  }

  void start() {
    refresh();
    _timer ??= Timer.periodic(const Duration(seconds: 20), (_) => refresh());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }
}
