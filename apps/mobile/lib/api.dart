import 'dart:convert';

import 'package:http/http.dart' as http;

class Api {
  Api({required this.base, http.Client? client})
    : _client = client ?? http.Client();

  final Uri base;
  final http.Client _client;

  Future<String> greeting() async {
    final response = await _client.get(Uri.parse('$base/greeting'));
    if (response.statusCode != 200) {
      throw http.ClientException('HTTP ${response.statusCode}');
    }
    final body = jsonDecode(response.body) as Map<String, dynamic>;
    return body['message'] as String;
  }
}
