import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pundora/api.dart';
import 'package:pundora/clock.dart';
import 'package:pundora/controller.dart';
import 'package:pundora/main.dart';
import 'package:pundora/models.dart';
import 'package:pundora/screens.dart';
import 'package:pundora/services.dart';
import 'package:pundora/wraps_store.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakePlatform implements Platform {
  FakePlatform({this.initial});
  ChatSource? initial;
  final shared = <String>[];
  final opened = <String>[];
  @override
  Future<ChatSource?> initialShare() async => initial;
  @override
  Stream<ChatSource> get shares => const Stream.empty();
  @override
  Future<ChatSource?> pickChat() async => initial;
  @override
  Future<void> shareLink(String url) async => shared.add(url);
  @override
  Future<void> openLink(String url) async => opened.add(url);
}

Map<String, dynamic> card(
  String id,
  String kind,
  String colour, {
  String? pun,
}) => {
  'id': id,
  'kind': kind,
  'colour': colour,
  'alt': 'alt $id',
  if (kind == 'cover') ...{
    'title': 'Flat 4B (fake)',
    'number': '26',
    'label': 'messages',
  },
  if (kind == 'pun') ...{
    'kicker': 'Story 1',
    'punchline': pun,
    'quote': {
      'speaker': 'Dougal',
      'text': 'Nobody wants the rubbish',
      'when': '16/11/2026',
    },
  },
  if (kind == 'share') ...{
    'title': 'Wrap your own chat',
    'tiles': [
      {'label': 'messages', 'value': '26'},
    ],
  },
};

class Rig {
  final calls = <String>[];
  final bodies = <String, Map<String, dynamic>>{};
  int generateStatus = 200;
  int polls = 0;
  String generateCode = '';
  int publishStatus = 200;
  bool includePuns = true;

  Api get api => Api(
    base: Uri.parse('http://10.0.2.2:8787/pundora/api/v1'),
    pollEvery: const Duration(milliseconds: 10),
    client: MockClient((r) async {
      final path = r.url.path.replaceFirst('/pundora/api/v1', '');
      calls.add('${r.method} $path');
      if (r.body.isNotEmpty &&
          (r.headers['content-type'] ?? '').contains('json')) {
        bodies['${r.method} $path'] =
            jsonDecode(r.body) as Map<String, dynamic>;
      }
      if (path == '/recap') {
        // The multipart upload: pull the dials field out of the body.
        final m = RegExp(r'name="dials"\r\n\r\n(\{.*?\})\r\n')
            .firstMatch(r.body);
        if (m != null) {
          bodies['POST /recap'] = {
            'dials': jsonDecode(m.group(1)!) as Map<String, dynamic>,
          };
        }
        if (generateStatus != 200) {
          return http.Response(
            jsonEncode({'error': 'x', 'code': generateCode}),
            generateStatus,
          );
        }
        return http.Response(jsonEncode({'id': 'job1'}), 202);
      }
      if (path == '/recap/job1') {
        polls++;
        return http.Response(
          jsonEncode(
            polls < 2
                ? {'status': 'working', 'stage': 'writing_puns'}
                : {'status': 'done'},
          ),
          200,
        );
      }
      if (path == '/recap/job1/cards') {
        return http.Response(
          jsonEncode({
            'chatName': 'Flat 4B (fake)',
            'promptVersion': 'mock',
            'engine': 'mock',
            'cards': [
              card('cover', 'cover', 'baize'),
              if (includePuns) ...[
                card(
                  'pun1',
                  'pun',
                  'custard',
                  pun: 'Nobody wants to take out the rubbish, but someone has to refuse.',
                ),
                card(
                  'pun2',
                  'pun',
                  'violet',
                  pun: 'The quiz team lost by one point, but we had a ball.',
                ),
              ],
              card('share', 'share', 'paper'),
            ],
          }),
          200,
        );
      }
      if (path == '/publish') {
        if (publishStatus != 200) {
          return http.Response(
            jsonEncode({'error': 'publish failed'}),
            publishStatus,
          );
        }
        return http.Response(
          jsonEncode({
            'id': 'id${calls.length}abcdefghijklmn',
            'url': 'http://10.0.2.2:8787/pundora/api/v1/r/abc',
            'deleteToken': 'tok',
          }),
          200,
        );
      }
      return http.Response('{"ok":true}', 200);
    }),
  );
}

Future<(AppController, FakePlatform, Rig)> boot(
  WidgetTester tester, {
  ChatSource? chat,
}) async {
  SharedPreferences.setMockInitialValues({});
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final rig = Rig();
  final platform = FakePlatform(initial: chat);
  final c = AppController(
    api: rig.api,
    platform: platform,
    store: WrapsStore(),
    clock: Clock(),
  );
  await tester.pumpWidget(PundoraApp(controller: c));
  await tester.pump(const Duration(milliseconds: 100));
  return (c, platform, rig);
}

const chat = ChatSource(
  name: 'Flat 4B (fake)',
  text: '12/11/2026, 09:07 - A: hi',
);

void main() {
  testWidgets('first open shows share instructions and no wraps section', (
    tester,
  ) async {
    await boot(tester);
    expect(find.byKey(const Key('share-instructions')), findsOneWidget);
    expect(find.text('Share a chat in'), findsOneWidget);
    expect(find.textContaining('Export chat'), findsOneWidget);
    expect(find.text('Pick a chat'), findsNothing);
    expect(find.text('Pick a file'), findsNothing);
    expect(find.text('Paste it in'), findsOneWidget);
    expect(find.text('Your wraps'), findsNothing);
    expect(
      find.text('Share something in. Chats, notes, docs.'),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.text('Nothing to groan at yet. Share something in.'),
      200,
    );
    expect(
      find.text('Nothing to groan at yet. Share something in.'),
      findsOneWidget,
    );
  });

  testWidgets(
    'a note or doc is taken in like a chat, and empty gets its line',
    (tester) async {
      final (c, _, rig) = await boot(
        tester,
        chat: const ChatSource(
          name: 'Flat wiki',
          text: '# Bins\n\nThe bins go out on Tuesday night.',
        ),
      );
      expect(find.byKey(const Key('chat-name')), findsOneWidget);
      expect(find.text('Flat wiki'), findsOneWidget);
      expect(
        find.text('Nothing to groan at yet. Share something in.'),
        findsNothing,
      );
      rig.generateStatus = 400;
      rig.generateCode = 'empty';
      await tester.tap(find.text('Unwrap it'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(find.text("That one's empty."), findsOneWidget);
      expect(c.pending, isNotNull);
    },
  );

  testWidgets(
    'the whole loop: share in, lucky, share sheet, best groan, Your wraps, delete',
    (tester) async {
      final (c, platform, rig) = await boot(tester, chat: chat);
      expect(find.text('Flat 4B (fake)'), findsOneWidget);

      await tester.tap(find.byKey(const Key('preset-2')));
      await tester.pump();
      await tester.tap(find.text('Unwrap it'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(rig.bodies['POST /recap']!['dials']['cheek'], 2);
      expect(find.text('4 stories ready'), findsOneWidget);
      expect(find.text('Hot'), findsOneWidget);
      expect(find.text("I'm feeling lucky"), findsOneWidget);

      await tester.tap(find.text("I'm feeling lucky"));
      await tester.pumpAndSettle();
      expect(platform.shared, ['http://10.0.2.2:8787/pundora/api/v1/r/abc']);
      expect(rig.bodies['POST /publish']!['path'], 'lucky');
      expect(find.text('Best bit?'), findsOneWidget);

      await tester.tap(find.byKey(const Key('groan-pun2')));
      await tester.pumpAndSettle();
      expect(
        rig.bodies['POST /recaps/${c.wraps.first.id}/feedback']!['bestGroan'],
        'pun2',
      );

      expect(find.text('Your wraps'), findsOneWidget);
      expect(find.text('Flat 4B (fake)'), findsWidgets);
      expect(c.wraps, hasLength(1));

      await tester.drag(
        find.byKey(Key('wrap-${c.wraps.first.id}')),
        const Offset(-500, 0),
      );
      await tester.pumpAndSettle();
      expect(c.wraps, isEmpty);
      expect(rig.calls.any((x) => x.startsWith('DELETE /recaps/')), isTrue);
      expect(find.text('Your wraps'), findsNothing);
    },
  );

  testWidgets('None and back both record a skip', (tester) async {
    final (c, _, rig) = await boot(tester, chat: chat);
    await tester.tap(find.text('Unwrap it'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    await tester.tap(find.text("I'm feeling lucky"));
    await tester.pumpAndSettle();
    await tester.tap(find.text('None'));
    await tester.pumpAndSettle();
    expect(
      rig.bodies['POST /recaps/${c.wraps.first.id}/feedback']!['bestGroan'],
      isNull,
    );
  });

  testWidgets('Review and edit removes a card, then Share shows the link', (
    tester,
  ) async {
    final (_, _, rig) = await boot(tester, chat: chat);
    await tester.tap(find.text('Unwrap it'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    await tester.tap(find.text('Review and edit'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('remove-pun2')));
    await tester.pump();
    await tester.tap(find.text('Share'));
    await tester.pumpAndSettle();
    final sent = rig.bodies['POST /publish']!;
    expect(sent['path'], 'edit');
    expect((sent['cards'] as List).map((c) => c['id']), [
      'cover',
      'pun1',
      'share',
    ]);
    expect(sent['signals']['removed'], 1);
    expect(find.text('Share to WhatsApp'), findsOneWidget);
    expect(find.text('Copy link'), findsOneWidget);
  });

  testWidgets(
    'a bad import shows the inline error and a dud shows Pull again',
    (tester) async {
      final (_, _, rig) = await boot(tester, chat: chat);
      rig.generateStatus = 400;
      rig.generateCode = 'too_short';
      await tester.tap(find.text('Unwrap it'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(find.byKey(const Key('import-error')), findsOneWidget);
      expect(find.text('Not enough to work with.'), findsOneWidget);

      await tester.tap(find.text('Back'));
      await tester.pumpAndSettle();
      rig.generateStatus = 503;
      rig.generateCode = 'upstream';
      await tester.tap(find.text('Unwrap it'));
      await tester.pumpAndSettle(const Duration(seconds: 1));
      expect(find.text('Wrap it again'), findsOneWidget);
      expect(find.textContaining('That one came undone'), findsOneWidget);
    },
  );

  testWidgets('Fine tune shows Custom and Settings deletes every recap', (
    tester,
  ) async {
    final (c, _, _) = await boot(tester, chat: chat);
    await tester.tap(find.text('Fine tune'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('dial1-4')));
    await tester.pump();
    await tester.tap(find.text('Done'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('custom')), findsOneWidget);

    await c.store.add(
      WrapEntry(
        id: 'zzzzzzzzzzzz',
        url: 'u',
        deleteToken: 't',
        chatName: 'Old',
        createdAt: DateTime(2026, 11, 1),
        punIds: const [],
      ),
    );
    await c.start();
    await tester.pump();
    expect(find.text('Old'), findsOneWidget);
    await tester.tap(find.byKey(const Key('settings')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete my recaps'));
    await tester.pumpAndSettle();
    expect(find.text('Delete all recaps?'), findsOneWidget);

    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(c.wraps, hasLength(1));

    await tester.tap(find.text('Delete my recaps'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('confirm-delete-recaps')));
    await tester.pumpAndSettle();
    expect(c.wraps, isEmpty);
    expect(find.text('Recaps deleted.'), findsOneWidget);

    await tester.tap(find.text('Delete my recaps'));
    await tester.pumpAndSettle();
    expect(find.text('Delete all recaps?'), findsNothing);
    expect(find.text('No recaps to delete.'), findsOneWidget);
  });

  testWidgets('Home lets the user clear a picked chat', (tester) async {
    final (c, _, _) = await boot(tester, chat: chat);
    expect(find.byKey(const Key('chat-name')), findsOneWidget);
    await tester.tap(find.byKey(const Key('clear-chat')));
    await tester.pumpAndSettle();
    expect(c.pending, isNull);
    expect(find.byKey(const Key('share-instructions')), findsOneWidget);
    expect(find.text('Pick a chat'), findsNothing);
    expect(find.text('Paste it in'), findsOneWidget);
  });

  testWidgets('PasteScreen disables Done until non-empty text is entered', (
    tester,
  ) async {
    final (c, _, _) = await boot(tester);
    await tester.tap(find.text('Paste it in'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Done'));
    await tester.pump();
    expect(find.byKey(const Key('paste-field')), findsOneWidget);

    await tester.enterText(find.byKey(const Key('paste-field')), '   ');
    await tester.pump();
    await tester.tap(find.text('Done'));
    await tester.pump();
    expect(find.byKey(const Key('paste-field')), findsOneWidget);

    await tester.enterText(
      find.byKey(const Key('paste-field')),
      '12/11/2026, 09:07 - A: hi',
    );
    await tester.pump();
    await tester.tap(find.text('Done'));
    await tester.pumpAndSettle();
    expect(c.pending?.name, 'Pasted text');
    expect(find.text('Unwrap it'), findsOneWidget);
  });

  testWidgets('0 pun cards skips BestGroanScreen on lucky and share link', (
    tester,
  ) async {
    final (c, platform, rig) = await boot(tester, chat: chat);
    rig.includePuns = false;

    await tester.tap(find.text('Unwrap it'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    await tester.tap(find.text("I'm feeling lucky"));
    await tester.pumpAndSettle();
    expect(platform.shared, hasLength(1));
    expect(find.text('Best bit?'), findsNothing);
    expect(find.text('Your wraps'), findsOneWidget);

    await tester.tap(find.text('Unwrap it'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    await tester.tap(find.text('Review and edit'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Share'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Share to WhatsApp'));
    await tester.pumpAndSettle();
    expect(find.text('Best bit?'), findsNothing);
    expect(find.text('Share to WhatsApp'), findsOneWidget);
    expect(c.wraps, hasLength(2));
  });

  testWidgets('BestGroanScreen handles empty puns defensively', (tester) async {
    final (c, _, _) = await boot(tester);
    final emptyGen = Generated(
      chatName: 'Flat 4B',
      promptVersion: 'mock',
      engine: 'mock',
      cards: [RecapCard(card('cover', 'cover', 'baize'))],
    );
    final wrap = WrapEntry(
      id: 'w1',
      url: 'https://example.com/r/w1',
      deleteToken: 't',
      chatName: 'Flat 4B',
      createdAt: DateTime(2026, 11, 1),
      punIds: const [],
    );
    await tester.pumpWidget(
      MaterialApp(
        home: BestGroanScreen(c: c, g: emptyGen, wrap: wrap),
      ),
    );
    expect(find.text('No puns in this one.'), findsOneWidget);
    expect(find.text('Done'), findsOneWidget);
  });

  testWidgets('ShareLinkScreen Copy link shows Copied feedback', (
    tester,
  ) async {
    final (_, _, _) = await boot(tester, chat: chat);
    await tester.tap(find.text('Unwrap it'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    await tester.tap(find.text('Review and edit'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Share'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Copy link'));
    await tester.pump();
    expect(find.text('Copied'), findsOneWidget);

    await tester.pump(const Duration(seconds: 2));
    expect(find.text('Copy link'), findsOneWidget);
  });

  testWidgets('ReviewScreen shows ErrorPanel when publish fails and retries', (
    tester,
  ) async {
    final (_, _, rig) = await boot(tester, chat: chat);
    rig.publishStatus = 503;

    await tester.tap(find.text('Unwrap it'));
    await tester.pumpAndSettle(const Duration(seconds: 1));
    await tester.tap(find.text('Review and edit'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Share'));
    await tester.pumpAndSettle();

    expect(find.text('Wrap it again'), findsOneWidget);
    expect(find.textContaining('That one came undone'), findsOneWidget);

    rig.publishStatus = 200;
    await tester.tap(find.text('Wrap it again'));
    await tester.pumpAndSettle();
    expect(find.text('Share to WhatsApp'), findsOneWidget);
  });
}
