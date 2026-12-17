import 'dart:async';
import 'dart:convert';

import 'package:archive/archive.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'models.dart';

/// Everything that touches the OS, behind one interface so tests can fake it.
abstract class Platform {
  /// A chat shared in from WhatsApp's Export chat. Null if the app was opened normally.
  Future<ChatSource?> initialShare();

  /// Chats shared in while the app is already open.
  Stream<ChatSource> get shares;

  /// "Pick a chat": the file picker.
  Future<ChatSource?> pickChat();

  /// The OS share sheet. Completes when the user comes back from it.
  Future<void> shareLink(String url);

  Future<void> openLink(String url);
}

/// Turns a shared file (a .txt, or the .zip WhatsApp makes with media) into text.
ChatSource? decodeExport(String name, Uint8List bytes) {
  final lower = name.toLowerCase();
  String text;
  var chatName = name;
  if (lower.endsWith('.zip') ||
      (bytes.length > 3 && bytes[0] == 0x50 && bytes[1] == 0x4b)) {
    final Archive zip;
    try {
      zip = ZipDecoder().decodeBytes(bytes);
    } catch (_) {
      return null;
    }
    final txt = zip.files.where(
      (f) => f.isFile && f.name.toLowerCase().endsWith('.txt'),
    );
    if (txt.isEmpty) return null;
    final f = txt.first;
    text = utf8.decode(f.content, allowMalformed: true);
    chatName = f.name.split('/').last;
  } else {
    text = utf8.decode(bytes, allowMalformed: true);
  }
  return ChatSource(name: friendlyName(chatName), text: text);
}

/// "WhatsApp Chat with Flat 4B (fake).txt" to "Flat 4B (fake)".
String friendlyName(String file) {
  var n = file.split('/').last;
  n = n.replaceAll(RegExp(r'\.(txt|zip)$', caseSensitive: false), '');
  n = n.replaceFirst(
    RegExp(r'^WhatsApp Chat (with|-) ', caseSensitive: false),
    '',
  );
  return n.trim().isEmpty ? 'Your chat' : n.trim();
}

class AndroidPlatform implements Platform {
  AndroidPlatform() {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'share') {
        final s = _fromMap(call.arguments as Map?);
        if (s != null) _controller.add(s);
      }
    });
  }

  static const _channel = MethodChannel('pundora/intake');
  final _controller = StreamController<ChatSource>.broadcast();

  ChatSource? _fromMap(Map? m) {
    if (m == null) return null;
    final name = (m['name'] as String?) ?? 'Your chat';
    final bytes = m['bytes'] as Uint8List?;
    if (bytes != null) return decodeExport(name, bytes);
    final text = m['text'] as String?;
    return text == null
        ? null
        : ChatSource(name: friendlyName(name), text: text);
  }

  @override
  Future<ChatSource?> initialShare() async =>
      _fromMap(await _channel.invokeMethod<Map>('initial'));

  @override
  Stream<ChatSource> get shares => _controller.stream;

  @override
  Future<ChatSource?> pickChat() async {
    final f = await FilePicker.pickFile();
    if (f == null) return null;
    return decodeExport(f.name, await f.readAsBytes());
  }

  @override
  Future<void> shareLink(String url) async {
    await SharePlus.instance.share(ShareParams(text: url));
  }

  @override
  Future<void> openLink(String url) async {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }
}
