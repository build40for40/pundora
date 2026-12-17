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
  Api({
    required this.base,
    http.Client? client,
    this.pollEvery = const Duration(seconds: 2),
    this.giveUpAfter = const Duration(minutes: 12),
  }) : _client = client ?? http.Client();

  final Uri base;
  final http.Client _client;

  /// How often a running recap is asked how it is getting on, and when to stop asking.
  final Duration pollEvery;
  final Duration giveUpAfter;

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

  /// Runs the story engine: starts a recap job, waits for it, then takes its cards.
  /// [onStage] hears the engine's stage names ("finding_stories" and so on) as they change.
  Future<Generated> generate(
    ChatSource chat,
    Dials dials, {
    void Function(String stage)? onStage,
  }) async {
    final start = http.MultipartRequest('POST', _u('/recap'))
      ..fields['group_name'] = chat.name
      ..fields['dials'] = jsonEncode(dials.toJson())
      ..files.add(
        http.MultipartFile.fromBytes(
          'file',
          utf8.encode(chat.text),
          filename: 'chat.txt',
        ),
      );
    final id = _ok(
      await http.Response.fromStream(await _client.send(start)),
    )['id'];
    if (id is! String) throw ApiException(502, null, 'No job id came back');

    final deadline = DateTime.now().add(giveUpAfter);
    String? lastStage;
    while (true) {
      final b = _ok(await _client.get(_u('/recap/$id')));
      final status = b['status'];
      if (status == 'done') break;
      if (status == 'failed') {
        throw ApiException(500, 'failed', (b['error'] ?? 'failed') as String);
      }
      final stage = b['stage'] as String?;
      if (stage != null && stage != lastStage) {
        lastStage = stage;
        onStage?.call(stage);
      }
      if (DateTime.now().isAfter(deadline)) {
        throw ApiException(504, 'timeout', 'That took too long');
      }
      await Future<void>.delayed(pollEvery);
    }
    return Generated.fromJson(_ok(await _client.get(_u('/recap/$id/cards'))));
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
