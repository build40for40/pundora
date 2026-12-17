import 'dart:async';

import 'package:flutter/foundation.dart';

import 'api.dart';
import 'clock.dart';
import 'models.dart';
import 'services.dart';
import 'wraps_store.dart';

/// The app's state: the chat waiting on Home, the dials, and Your wraps.
class AppController extends ChangeNotifier {
  AppController({
    required this.api,
    required this.platform,
    required this.store,
    required this.clock,
  });

  final Api api;
  final Platform platform;
  final WrapsStore store;
  final Clock clock;

  ChatSource? pending;
  Dials dials = presets[1].$2;
  List<WrapEntry> wraps = [];
  String? lastLink;
  final _asked = <String>{};
  StreamSubscription<ChatSource>? _sub;

  Future<void> start() async {
    // A ping on launch: it warms the Worker, and the rig's smoke test looks for it.
    unawaited(api.greeting().then((_) {}, onError: (Object _) {}));
    wraps = await store.load();
    pending = await platform.initialShare();
    _sub = platform.shares.listen(setPending);
    notifyListeners();
  }

  void setPending(ChatSource? c) {
    pending = c;
    notifyListeners();
  }

  void setDials(Dials d) {
    dials = d;
    notifyListeners();
  }

  Future<void> pickChat() async {
    final c = await platform.pickChat();
    if (c != null) setPending(c);
  }

  /// Publishes and remembers the wrap on this phone.
  Future<WrapEntry> publish(
    Generated g, {
    required String path,
    Map<String, dynamic> signals = const {},
  }) async {
    final p = await api.publish(
      g,
      dials,
      preset: presetName(dials),
      path: path,
      signals: signals,
    );
    final w = WrapEntry(
      id: p.id,
      url: p.url,
      deleteToken: p.deleteToken,
      chatName: g.chatName,
      createdAt: clock.phoneNow(),
      punIds: [
        for (final c in g.cards)
          if (c.kind == 'pun') c.id,
      ],
    );
    await store.add(w);
    wraps = await store.load();
    lastLink = w.url;
    notifyListeners();
    return w;
  }

  /// "Best groan?" shows once per recap.
  bool takeBestGroan(String id) => _asked.add(id);

  Future<void> deleteWrap(WrapEntry w) async {
    try {
      await api.deleteRecap(w);
    } catch (_) {
      // The link may already be gone. The row goes either way.
    }
    await store.remove(w.id);
    wraps = await store.load();
    notifyListeners();
  }

  Future<void> deleteAll() async {
    for (final w in [...wraps]) {
      try {
        await api.deleteRecap(w);
      } catch (_) {}
    }
    await store.clear();
    wraps = [];
    notifyListeners();
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }
}
