import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'models.dart';

/// "Your wraps": stored on the phone only, newest first.
class WrapsStore {
  static const _key = 'wraps';

  Future<List<WrapEntry>> load() async {
    final p = await SharedPreferences.getInstance();
    final raw = p.getString(_key);
    if (raw == null) return [];
    final list = [
      for (final j in jsonDecode(raw) as List)
        WrapEntry.fromJson(j as Map<String, dynamic>),
    ];
    list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return list;
  }

  Future<void> _save(List<WrapEntry> wraps) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_key, jsonEncode([for (final w in wraps) w.toJson()]));
  }

  Future<void> add(WrapEntry w) async => _save([w, ...await load()]);

  Future<void> remove(String id) async =>
      _save((await load()).where((w) => w.id != id).toList());

  Future<void> clear() async => _save([]);
}
