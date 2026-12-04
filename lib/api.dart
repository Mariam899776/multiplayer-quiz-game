import 'dart:convert';
import 'package:http/http.dart' as http;
import 'models.dart';

class ApiException implements Exception {
  final String message;
  ApiException(this.message);
  @override
  String toString() => message;
}

/// Talks to the Node server. On the web build the server also hosts the app,
/// so [baseUrl] is simply the page origin.
class Api {
  final String baseUrl;
  final http.Client _client;
  Api(this.baseUrl, {http.Client? client}) : _client = client ?? http.Client();

  Future<Map<String, dynamic>> _send(String method, String path,
      [Map<String, dynamic>? body]) async {
    final uri = Uri.parse('$baseUrl$path');
    final headers = {'Content-Type': 'application/json'};
    http.Response r;
    try {
      r = method == 'GET'
          ? await _client.get(uri)
          : await _client.post(uri, headers: headers, body: jsonEncode(body ?? {}));
    } catch (_) {
      throw ApiException('Could not reach the server');
    }
    final data = jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
    if (r.statusCode >= 400) throw ApiException(data['error'] ?? 'Something went wrong');
    return data;
  }

  Future<({String code, String playerId})> createRoom(String name) async {
    final d = await _send('POST', '/api/rooms', {'name': name});
    return (code: d['code'] as String, playerId: d['playerId'] as String);
  }

  Future<({String code, String playerId})> joinRoom(String code, String name) async {
    final c = code.trim().toUpperCase();
    final d = await _send('POST', '/api/rooms/$c/join', {'name': name});
    return (code: c, playerId: d['playerId'] as String);
  }

  Future<RoomView> getRoom(String code, String playerId) async =>
      RoomView.fromJson(await _send('GET', '/api/rooms/$code?playerId=$playerId'));

  Future<void> start(String code, String playerId, int rounds) =>
      _send('POST', '/api/rooms/$code/start', {'playerId': playerId, 'rounds': rounds});

  Future<void> answer(String code, String playerId, int choice) =>
      _send('POST', '/api/rooms/$code/answer', {'playerId': playerId, 'choice': choice});

  // Tic-tac-toe (XO)
  Future<({String code, String playerId})> createXo(String name) async {
    final d = await _send('POST', '/api/xo', {'name': name});
    return (code: d['code'] as String, playerId: d['playerId'] as String);
  }

  Future<({String code, String playerId})> joinXo(String code, String name) async {
    final c = code.trim().toUpperCase();
    final d = await _send('POST', '/api/xo/$c/join', {'name': name});
    return (code: c, playerId: d['playerId'] as String);
  }

  Future<XoView> getXo(String code, String playerId) async =>
      XoView.fromJson(await _send('GET', '/api/xo/$code?playerId=$playerId'));

  Future<void> xoMove(String code, String playerId, int cell) =>
      _send('POST', '/api/xo/$code/move', {'playerId': playerId, 'cell': cell});

  Future<void> xoRematch(String code, String playerId) =>
      _send('POST', '/api/xo/$code/rematch', {'playerId': playerId});
}
