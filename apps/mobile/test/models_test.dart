import 'dart:convert';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pundora/models.dart';
import 'package:pundora/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:pundora/wraps_store.dart';

void main() {
  test('presets match the PRD table and name themselves', () {
    expect(presets.map((p) => p.$1), ['Mild', 'Medium', 'Hot', 'Extra hot']);
    expect(presets[2].$2.values, [3, 2, 1, 3, 3]);
    expect(presetName(presets[3].$2), 'Extra hot');
    expect(presetName(presets[1].$2.withValue(0, 4)), 'Custom');
  });

  test('friendlyName strips the WhatsApp file name', () {
    expect(
      friendlyName('WhatsApp Chat with Flat 4B (fake).txt'),
      'Flat 4B (fake)',
    );
    expect(friendlyName('.txt'), 'Your chat');
  });

  test('decodeExport reads a txt and a zip', () {
    final text = utf8.encode('12/11/2026, 09:07 - A: hi');
    expect(decodeExport('Chat.txt', text)!.text, contains('A: hi'));
    final zip = ZipEncoder().encode(
      Archive()..addFile(
        ArchiveFile('WhatsApp Chat with Gang.txt', text.length, text),
      ),
    );
    final c = decodeExport('x.zip', zip as dynamic)!;
    expect(c.name, 'Gang');
    expect(c.text, contains('A: hi'));
  });

  test('decodeExport names an iPhone _chat.txt after its zip', () {
    final text = utf8.encode('[12/11/2026, 09:07:00] A: hi');
    final zip = ZipEncoder().encode(
      Archive()..addFile(ArchiveFile('_chat.txt', text.length, text)),
    );
    final c = decodeExport('WhatsApp Chat - Flat 4B.zip', zip as dynamic)!;
    expect(c.name, 'Flat 4B');
    expect(c.text, contains('A: hi'));
  });

  test('decodeExport returns null on corrupt zip bytes', () {
    final garbage = Uint8List.fromList([0x50, 0x4b, 0x03, 0x04, 0x00, 0xff]);
    expect(decodeExport('broken.zip', garbage), isNull);
    expect(decodeExport('no-ext', garbage), isNull);
    expect(
      decodeExport('not-a-zip.zip', Uint8List.fromList(utf8.encode('hello'))),
      isNull,
    );
  });

  test(
    'decodeExport reads Markdown, and a zip of Markdown as one document',
    () {
      final md = utf8.encode('# Wiki\n\nSome words here.');
      final one = decodeExport('Flat wiki.md', md)!;
      expect(one.name, 'Flat wiki');
      expect(one.text, contains('# Wiki'));
      final zip = ZipEncoder().encode(
        Archive()
          ..addFile(ArchiveFile('b/Second.md', md.length, md))
          ..addFile(ArchiveFile('a/First.md', md.length, md))
          ..addFile(ArchiveFile('__MACOSX/._First.md', 3, [1, 2, 3]))
          ..addFile(ArchiveFile('pic.png', 3, [1, 2, 3])),
      );
      final d = decodeExport('Garden docs.zip', zip as dynamic)!;
      expect(d.name, 'Garden docs');
      expect(d.text.indexOf('# First'), lessThan(d.text.indexOf('# Second')));
      expect('# '.allMatches(d.text).length, greaterThanOrEqualTo(2));
      expect(
        decodeExport('x.zip', ZipEncoder().encode(Archive()) as dynamic),
        isNull,
      );
    },
  );

  test('the wraps store keeps newest first and survives a reload', () async {
    SharedPreferences.setMockInitialValues({});
    final s = WrapsStore();
    WrapEntry w(String id, int day) => WrapEntry(
      id: id,
      url: 'https://x/$id',
      deleteToken: 't',
      chatName: 'Chat $id',
      createdAt: DateTime(2026, 11, day),
      punIds: const ['pun1'],
    );
    await s.add(w('a', 1));
    await s.add(w('b', 3));
    await s.add(w('c', 2));
    expect((await WrapsStore().load()).map((x) => x.id), ['b', 'c', 'a']);
    await s.remove('c');
    expect((await s.load()).map((x) => x.id), ['b', 'a']);
    await s.clear();
    expect(await s.load(), isEmpty);
  });
}
