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

/// Turns a shared file into text: a .txt or .md as it is, a .zip of text files as
/// one document with a section per file (a WhatsApp zip has just the one chat).
ChatSource? decodeExport(String name, Uint8List bytes) {
  final lower = name.toLowerCase();
  final isZip =
      lower.endsWith('.zip') ||
      (bytes.length > 3 && bytes[0] == 0x50 && bytes[1] == 0x4b);
  if (!isZip) {
    return ChatSource(
      name: friendlyName(name),
      text: utf8.decode(bytes, allowMalformed: true),
    );
  }
  final Archive zip;
  try {
    zip = ZipDecoder().decodeBytes(bytes);
  } catch (_) {
    return null;
  }
  final files = zip.files
      .where(
        (f) =>
            f.isFile &&
            !f.name.contains('__MACOSX') &&
            RegExp(
              r'\.(txt|md|markdown)$',
              caseSensitive: false,
            ).hasMatch(f.name),
      )
      .toList();
  if (files.isEmpty) return null;
  String read(ArchiveFile f) => utf8.decode(f.content, allowMalformed: true);
  if (files.length == 1) {
    // An iPhone export names the chat _chat.txt, so the zip's own name is the group's.
    final inner = friendlyName(files.first.name);
    return ChatSource(
      name: inner == '_chat' ? friendlyName(name) : inner,
      text: read(files.first),
    );
  }
  files.sort((a, b) => a.name.compareTo(b.name));
  final text = [
    for (final f in files) '# ${friendlyName(f.name)}\n\n${read(f)}',
  ].join('\n\n');
  return ChatSource(name: friendlyName(name), text: text);
}

/// "WhatsApp Chat with Flat 4B (fake).txt" to "Flat 4B (fake)".
String friendlyName(String file) {
  var n = file.split('/').last;
  n = n.replaceAll(
    RegExp(r'\.(txt|md|markdown|zip)$', caseSensitive: false),
    '',
  );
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
