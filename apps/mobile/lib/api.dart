import 'dart:convert';

import 'package:http/http.dart' as http;

import 'models.dart';

class ApiException implements Exception {
  ApiException(this.status, this.code, this.message);
  final int status;
  final String? code;
  final String message;
  @override
  String toString() => 'ApiException($status, $code, $message)';
}

class Api {
  Api({required this.base, http.Client? client})
    : _client = client ?? http.Client();

  final Uri base;
  final http.Client _client;

  Uri _u(String path) => Uri.parse('$base$path');

  Future<String> greeting() async {
    final response = await _client.get(_u('/greeting'));
    if (response.statusCode != 200) {
      throw http.ClientException('HTTP ${response.statusCode}');
    }
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['message'] as String;
  }

  Map<String, dynamic> _ok(http.Response r) {
    final body = r.body.isEmpty
        ? <String, dynamic>{}
        : jsonDecode(r.body) as Map<String, dynamic>;
    if (r.statusCode >= 300) {
      throw ApiException(
        r.statusCode,
        body['code'] as String?,
        (body['error'] ?? 'HTTP ${r.statusCode}') as String,
      );
    }
    return body;
  }

  Future<Generated> generate(ChatSource chat, Dials dials) async {
    final r = await _client.post(
      _u('/generate'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({
        'text': chat.text,
        'chatName': chat.name,
        'dials': dials.toJson(),
      }),
    );
    return Generated.fromJson(_ok(r));
  }

  Future<Published> publish(
    Generated g,
    Dials dials, {
    required String preset,
    required String path,
    Map<String, dynamic> signals = const {},
  }) async {
    final r = await _client.post(
      _u('/publish'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({
        'cards': [for (final c in g.cards) c.json],
        'chatName': g.chatName,
        'dials': dials.toJson(),
        'preset': preset,
        'path': path,
        'signals': signals,
        'promptVersion': g.promptVersion,
        'engine': g.engine,
      }),
    );
    final b = _ok(r);
    return Published(
      b['id'] as String,
      b['url'] as String,
      b['deleteToken'] as String,
    );
  }

  Future<void> deleteRecap(WrapEntry w) async {
    final r = await _client.delete(
      _u('/recaps/${w.id}'),
      headers: {'x-delete-token': w.deleteToken},
    );
    _ok(r);
  }

  Future<void> bestGroan(WrapEntry w, String? cardId) async {
    final r = await _client.post(
      _u('/recaps/${w.id}/feedback'),
      headers: {
        'content-type': 'application/json',
        'x-delete-token': w.deleteToken,
      },
      body: jsonEncode({'bestGroan': cardId}),
    );
    _ok(r);
  }
}
