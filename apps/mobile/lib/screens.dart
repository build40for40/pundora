import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'api.dart';
import 'controller.dart';
import 'debug_panel.dart';
import 'models.dart';
import 'tokens.dart';
import 'widgets.dart';

Widget _page(Widget child) => Scaffold(
  backgroundColor: Brand.paper,
  body: SafeArea(child: child),
);

// ---------------------------------------------------------------- 1a Home

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.c});
  final AppController c;

  void _pull(BuildContext context) => Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => GeneratingScreen(c: c, chat: c.pending!, dials: c.dials),
    ),
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: c,
    builder: (context, _) {
      final picked = c.pending != null;
      final preset = presets.indexWhere((p) => p.$2 == c.dials);
      return _page(
        Column(
          children: [
            TestClockBanner(clock: c.clock),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(
                  Brand.space5,
                  Brand.space2,
                  Brand.space5,
                  Brand.space5,
                ),
                children: [
                  Row(
                    children: [
                      SvgPicture.asset(
                        'assets/logo/wrapsody-on-white.svg',
                        width: 96,
                        semanticsLabel: 'Wrapsody',
                      ),
                      const Spacer(),
                      DebugButton(
                        clock: c.clock,
                        actions: [
                          OutlinedButton(
                            key: const Key('open-last-link'),
                            onPressed: c.lastLink == null
                                ? null
                                : () => c.platform.openLink(c.lastLink!),
                            child: const Text('Open last link'),
                          ),
                        ],
                      ),
                      IconButton(
                        key: const Key('settings'),
                        tooltip: 'Settings',
                        icon: const Icon(
                          Icons.settings_outlined,
                          color: Brand.port,
                        ),
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => SettingsScreen(c: c),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: Brand.space4),
                  if (!picked) ...[
                    const Burst(height: 260),
                    const SizedBox(height: Brand.space4),
                    Text(
                      'You said it.\nWe wrapped it.',
                      style: Brand.headline(Brand.port),
                    ),
                    const SizedBox(height: Brand.space2),
                    Text(
                      'Share something in. Chats, notes, docs.',
                      key: const Key('empty-line'),
                      style: Brand.bodyText(Brand.port),
                    ),
                    const SizedBox(height: Brand.space4),
                    Container(
                      key: const Key('share-instructions'),
                      width: double.infinity,
                      color: Brand.tissue,
                      padding: const EdgeInsets.all(Brand.space4),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Share a chat in',
                            style: Brand.label(Brand.port),
                          ),
                          const SizedBox(height: Brand.space2),
                          Text(
                            'In WhatsApp, open a group chat, tap Export chat, then pick Wrapsody.',
                            style: Brand.bodyText(Brand.port),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: Brand.space4),
                    SecondaryButton(
                      label: 'Paste it in',
                      onPressed: () async {
                        final t = await Navigator.of(context).push<ChatSource>(
                          MaterialPageRoute(
                            builder: (_) => const PasteScreen(),
                          ),
                        );
                        if (t != null) c.setPending(t);
                      },
                    ),
                  ] else ...[
                    Row52(
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              c.pending!.name,
                              key: const Key('chat-name'),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Brand.bodyText(Brand.port),
                            ),
                          ),
                          IconButton(
                            key: const Key('clear-chat'),
                            tooltip: 'Clear chat',
                            icon: const Icon(Icons.close, color: Brand.port),
                            onPressed: () => c.setPending(null),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: Brand.space4),
                    Choices(
                      labels: [for (final p in presets) p.$1],
                      selected: preset == -1 ? null : preset,
                      onSelected: (i) => c.setDials(presets[i].$2),
                      keyPrefix: 'preset',
                    ),
                    if (preset == -1)
                      Padding(
                        padding: const EdgeInsets.only(top: Brand.space2),
                        child: Text(
                          'Custom',
                          key: const Key('custom'),
                          style: Brand.note(Brand.port),
                        ),
                      ),
                    const SizedBox(height: Brand.space5),
                    PrimaryButton(
                      label: 'Unwrap it',
                      onPressed: () => _pull(context),
                    ),
                    Center(
                      child: TextLink(
                        'Fine tune',
                        onPressed: () async {
                          final d = await Navigator.of(context).push<Dials>(
                            MaterialPageRoute(
                              builder: (_) => DialsScreen(initial: c.dials),
                            ),
                          );
                          if (d != null) c.setDials(d);
                        },
                      ),
                    ),
                  ],
                  if (c.wraps.isEmpty && !picked) ...[
                    const SizedBox(height: Brand.space5),
                    Text(
                      'Nothing to groan at yet. Share something in.',
                      key: const Key('nothing-yet'),
                      style: Brand.bodyText(Brand.port),
                    ),
                  ],
                  if (c.wraps.isNotEmpty) ...[
                    const SizedBox(height: Brand.space5),
                    Text('Your wraps', style: Brand.label(Brand.port)),
                    const SizedBox(height: Brand.space2),
                    for (final w in c.wraps)
                      Padding(
                        padding: const EdgeInsets.only(bottom: Brand.space2),
                        child: Dismissible(
                          key: Key('wrap-${w.id}'),
                          direction: DismissDirection.endToStart,
                          background: Container(
                            color: Brand.port,
                            alignment: Alignment.centerRight,
                            padding: const EdgeInsets.only(right: Brand.space4),
                            child: const Icon(
                              Icons.delete_outline,
                              color: Brand.paper,
                            ),
                          ),
                          onDismissed: (_) => c.deleteWrap(w),
                          child: Row52(
                            onTap: () => Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => ShareLinkScreen(c: c, wrap: w),
                              ),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    w.chatName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: Brand.bodyText(Brand.port),
                                  ),
                                ),
                                Text(
                                  _date(w.createdAt),
                                  style: Brand.note(Brand.port),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ],
        ),
      );
    },
  );
}

String _date(DateTime d) =>
    '${d.day} ${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1]}';

class PasteScreen extends StatefulWidget {
  const PasteScreen({super.key});
  @override
  State<PasteScreen> createState() => _PasteScreenState();
}

class _PasteScreenState extends State<PasteScreen> {
  final _t = TextEditingController();

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _page(
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: Brand.space5),
      child: Column(
        children: [
          const Header(title: 'Paste it in'),
          Expanded(
            child: TextField(
              key: const Key('paste-field'),
              controller: _t,
              maxLines: null,
              expands: true,
              textAlignVertical: TextAlignVertical.top,
              style: Brand.bodyText(Brand.port),
              decoration: const InputDecoration(
                filled: true,
                fillColor: Brand.tissue,
                border: InputBorder.none,
              ),
            ),
          ),
          const SizedBox(height: Brand.space4),
          ValueListenableBuilder<TextEditingValue>(
            valueListenable: _t,
            builder: (_, value, _) => PrimaryButton(
              label: 'Done',
              onPressed: value.text.trim().isEmpty
                  ? null
                  : () => Navigator.of(context)
                        .pop(ChatSource(name: 'Pasted text', text: _t.text)),
            ),
          ),
          const SizedBox(height: Brand.space4),
        ],
      ),
    ),
  );
}

// ---------------------------------------------------------------- 1c Fine tune

const _examples = <List<String>>[
  ['Hardly any', 'A few', 'Plenty', 'Lots', 'A pun at every turn'],
  [
    'Never at people',
    'Gentle teasing',
    'A proper wink',
    'Roasting',
    'No mercy',
  ],
  ['None', 'Barely there', 'A nudge', 'Seaside postcard', 'Full postcard'],
  ['A smile', 'Dad joke', 'A proper groan', 'An eye roll', 'Hall of shame'],
  [
    'Stays in the chat',
    'Close to home',
    'A stretch',
    'Far afield',
    'Anything goes',
  ],
];

class DialsScreen extends StatefulWidget {
  const DialsScreen({super.key, required this.initial});
  final Dials initial;
  @override
  State<DialsScreen> createState() => _DialsScreenState();
}

class _DialsScreenState extends State<DialsScreen> {
  late Dials d = widget.initial;
  @override
  Widget build(BuildContext context) => _page(
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: Brand.space5),
      child: Column(
        children: [
          const Header(title: 'Fine tune'),
          Expanded(
            child: ListView(
              children: [
                for (final i in [1, 2, 4]) ...[
                  Text(Dials.names[i], style: Brand.label(Brand.port)),
                  const SizedBox(height: Brand.space2),
                  Choices(
                    labels: const ['0', '1', '2', '3', '4'],
                    selected: d.values[i],
                    onSelected: (v) => setState(() => d = d.withValue(i, v)),
                    keyPrefix: 'dial$i',
                  ),
                  const SizedBox(height: Brand.space1),
                  Text(
                    _examples[i][d.values[i]],
                    style: Brand.note(Brand.port),
                  ),
                  const SizedBox(height: Brand.space4),
                ],
              ],
            ),
          ),
          PrimaryButton(
            label: 'Done',
            onPressed: () => Navigator.of(context).pop(d),
          ),
          const SizedBox(height: Brand.space4),
        ],
      ),
    ),
  );
}

// ---------------------------------------------------------------- 2 Generating

class GeneratingScreen extends StatefulWidget {
  const GeneratingScreen({
    super.key,
    required this.c,
    required this.chat,
    required this.dials,
    this.dialsChanged = false,
  });
  final AppController c;
  final ChatSource chat;
  final Dials dials;
  final bool dialsChanged;
  @override
  State<GeneratingScreen> createState() => _GeneratingScreenState();
}

class _GeneratingScreenState extends State<GeneratingScreen> {
  Object? _error;
  bool _cancelled = false;
  int _stage = 1;

  @override
  void initState() {
    super.initState();
    _run();
  }

  Future<void> _run() async {
    setState(() => _error = null);
    try {
      final g = await widget.c.api.generate(
        widget.chat,
        widget.dials,
        onStage: (s) {
          // Three segments: reading, finding stories, putting it together.
          final n = switch (s) {
            'finding_stories' || 'writing_puns' => 2,
            'composing' || 'checking' => 3,
            _ => 1,
          };
          if (mounted && n > _stage) setState(() => _stage = n);
        },
      );
      if (!mounted || _cancelled) return;
      widget.c.setDials(widget.dials);
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) => PreviewScreen(
            c: widget.c,
            chat: widget.chat,
            g: g,
            dialsChanged: widget.dialsChanged,
          ),
        ),
      );
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = _error;
    if (e is ApiException &&
        const {'too_short', 'too_long', 'empty'}.contains(e.code)) {
      return _page(
        _ImportError(code: e.code!, onBack: () => Navigator.of(context).pop()),
      );
    }
    if (e != null) {
      return _page(
        ErrorPanel(
          headline: 'That one came undone. Try wrapping it again.',
          button: 'Wrap it again',
          onPressed: _run,
          onCancel: () => Navigator.of(context).pop(),
        ),
      );
    }
    return _page(
      Padding(
        padding: const EdgeInsets.all(Brand.space5),
        child: Column(
          children: [
            Expanded(
              child: Container(
                color: Brand.violet,
                width: double.infinity,
                padding: const EdgeInsets.all(Brand.space5),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Stack(
                        alignment: Alignment.center,
                        children: [
                          Container(
                            width: 200,
                            height: 200,
                            decoration: const BoxDecoration(
                              color: Brand.paper,
                              shape: BoxShape.circle,
                            ),
                          ),
                          Image.asset(
                            'assets/imagery/unwrap.webp',
                            fit: BoxFit.contain,
                          ),
                        ],
                      ),
                    ),
                    Text('Finding the good bits', style: Brand.pun(Brand.port)),
                  ],
                ),
              ),
            ),
            const SizedBox(height: Brand.space4),
            Segments(count: 3, seen: _stage),
            TextLink(
              'Cancel',
              onPressed: () {
                _cancelled = true;
                Navigator.of(context).pop();
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _ImportError extends StatelessWidget {
  const _ImportError({required this.code, required this.onBack});
  final String code;
  final VoidCallback onBack;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(Brand.space5),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Spacer(),
        Container(
          key: const Key('import-error'),
          width: double.infinity,
          color: Brand.custard,
          padding: const EdgeInsets.all(Brand.space4),
          child: Text(
            code == 'empty' ? "That one's empty." : 'Not enough to work with.',
            style: Brand.bodyText(Brand.port),
          ),
        ),
        const SizedBox(height: Brand.space4),
        PrimaryButton(label: 'Back', onPressed: onBack),
      ],
    ),
  );
}

// ---------------------------------------------------------------- 3 Preview

class PreviewScreen extends StatefulWidget {
  const PreviewScreen({
    super.key,
    required this.c,
    required this.chat,
    required this.g,
    this.dialsChanged = false,
  });
  final AppController c;
  final ChatSource chat;
  final Generated g;
  final bool dialsChanged;
  @override
  State<PreviewScreen> createState() => _PreviewScreenState();
}

class _PreviewScreenState extends State<PreviewScreen>
    with WidgetsBindingObserver {
  static const _music = MethodChannel('pundora/music');
  bool _muted = false;
  bool _visible = false;
  bool _foreground = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _visible = ModalRoute.isCurrentOf(context) ?? true;
    _syncMusic();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    _syncMusic();
  }

  void _syncMusic() => _music
      .invokeMethod<void>('enabled', _visible && _foreground && !_muted)
      .ignore();

  void _toggleMusic() {
    setState(() => _muted = !_muted);
    _syncMusic();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _music.invokeMethod<void>('stop').ignore();
    _page_.dispose();
    super.dispose();
  }

  final _page_ = PageController(viewportFraction: 0.82);
  int _i = 0;
  bool _busy = false, _failed = false;

  Map<String, dynamic> get _signals => {'dialsChanged': widget.dialsChanged};

  Future<void> _lucky() async {
    setState(() {
      _busy = true;
      _failed = false;
    });
    try {
      final w = await widget.c.publish(
        widget.g,
        path: 'lucky',
        signals: _signals,
      );
      if (!mounted) return;
      setState(() => _busy = false);
      await widget.c.platform.shareLink(w.url);
      if (!mounted) return;
      if (widget.g.cards.any((c) => c.kind == 'pun')) {
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => BestGroanScreen(c: widget.c, g: widget.g, wrap: w),
          ),
        );
      } else {
        Navigator.of(context).popUntil((r) => r.isFirst);
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _failed = true;
        });
      }
    }
  }

  void _redo(Dials d, {bool changed = false}) =>
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) => GeneratingScreen(
            c: widget.c,
            chat: widget.chat,
            dials: d,
            dialsChanged: changed,
          ),
        ),
      );

  Future<void> _dials() async {
    final d = await Navigator.of(context).push<Dials>(
      MaterialPageRoute(builder: (_) => DialsScreen(initial: widget.c.dials)),
    );
    if (d != null && d != widget.c.dials) _redo(d, changed: true);
  }

  @override
  Widget build(BuildContext context) {
    if (_failed) {
      return _page(
        ErrorPanel(
          headline: 'That one came undone. Try wrapping it again.',
          button: 'Wrap it again',
          onPressed: _lucky,
          onCancel: () => setState(() => _failed = false),
        ),
      );
    }
    final cards = widget.g.cards;
    return _page(
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: Brand.space5),
        child: Column(
          children: [
            Header(
              title: '${cards.length} stories ready',
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  IconButton(
                    tooltip: _muted ? 'Unmute music' : 'Mute music',
                    icon: Icon(_muted ? Icons.volume_off : Icons.volume_up),
                    onPressed: _toggleMusic,
                  ),
                  GestureDetector(
                    key: const Key('preset-chip'),
                    onTap: _dials,
                    child: Container(
                      constraints: const BoxConstraints(minHeight: 48),
                      padding: const EdgeInsets.symmetric(
                        horizontal: Brand.space4,
                      ),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: Brand.tissue,
                        borderRadius: BorderRadius.circular(Brand.radiusPill),
                      ),
                      child: Text(
                        presetName(widget.c.dials),
                        style: Brand.note(Brand.port),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: Brand.space2),
            Segments(count: cards.length, seen: _i + 1),
            const SizedBox(height: Brand.space3),
            Expanded(
              child: PageView.builder(
                key: const Key('carousel'),
                controller: _page_,
                padEnds: false,
                itemCount: cards.length,
                onPageChanged: (i) => setState(() => _i = i),
                itemBuilder: (_, i) => Padding(
                  padding: const EdgeInsets.only(right: Brand.space3),
                  child: Align(
                    alignment: Alignment.topLeft,
                    child: RecapCardView(cards[i]),
                  ),
                ),
              ),
            ),
            const SizedBox(height: Brand.space3),
            PrimaryButton(
              label: "I'm feeling lucky",
              loading: _busy,
              onPressed: _lucky,
            ),
            const SizedBox(height: Brand.space3),
            SecondaryButton(
              label: 'Review and edit',
              onPressed: _busy
                  ? null
                  : () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => ReviewScreen(
                          c: widget.c,
                          g: widget.g,
                          dialsChanged: widget.dialsChanged,
                        ),
                      ),
                    ),
            ),
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: Brand.space6,
              children: [
                TextLink(
                  'Regenerate all',
                  onPressed: () => _redo(widget.c.dials),
                ),
                TextLink('Change dials', onPressed: _dials),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- 3c Review and edit

class ReviewScreen extends StatefulWidget {
  const ReviewScreen({
    super.key,
    required this.c,
    required this.g,
    this.dialsChanged = false,
  });
  final AppController c;
  final Generated g;
  final bool dialsChanged;
  @override
  State<ReviewScreen> createState() => _ReviewScreenState();
}

class _ReviewScreenState extends State<ReviewScreen> {
  int _removed = 0;
  bool _reordered = false, _busy = false, _failed = false;

  Future<void> _share() async {
    setState(() {
      _busy = true;
      _failed = false;
    });
    try {
      final w = await widget.c.publish(
        widget.g,
        path: 'edit',
        signals: {
          'removed': _removed,
          'reordered': _reordered,
          'dialsChanged': widget.dialsChanged,
        },
      );
      if (!mounted) return;
      setState(() => _busy = false);
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => ShareLinkScreen(c: widget.c, wrap: w, g: widget.g),
        ),
      );
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _failed = true;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_failed) {
      return _page(
        ErrorPanel(
          headline: 'That one came undone. Try wrapping it again.',
          button: 'Wrap it again',
          onPressed: _share,
          onCancel: () => setState(() => _failed = false),
        ),
      );
    }
    final cards = widget.g.cards;
    final opening = cards.firstOrNull?.id;
    // Keep the opening and closing cards in place.
    bool fixed(RecapCard c) =>
        c.id == opening || const {'cover', 'share', 'poem'}.contains(c.kind);
    return _page(
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: Brand.space5),
        child: Column(
          children: [
            const Header(title: 'Review and edit'),
            Expanded(
              child: ReorderableListView.builder(
                key: const Key('review-list'),
                buildDefaultDragHandles: false,
                itemCount: cards.length,
                onReorderItem: (a, b) {
                  if (fixed(cards[a]) || b >= cards.length || fixed(cards[b])) {
                    return;
                  }
                  setState(() {
                    cards.insert(b, cards.removeAt(a));
                    _reordered = true;
                  });
                },
                itemBuilder: (_, i) {
                  final c = cards[i];
                  return Padding(
                    key: ValueKey(c.id),
                    padding: const EdgeInsets.only(bottom: Brand.space3),
                    child: Row(
                      children: [
                        SizedBox(width: 90, child: RecapCardView(c)),
                        const SizedBox(width: Brand.space3),
                        Expanded(
                          child: Text(
                            c.kind == 'pun'
                                ? (c.punchline ?? '')
                                : (c.title ??
                                      c.persona?['archetype']?.toString() ??
                                      ''),
                            maxLines: 3,
                            overflow: TextOverflow.ellipsis,
                            style: Brand.bodyText(Brand.port),
                          ),
                        ),
                        if (!fixed(c)) ...[
                          IconButton(
                            key: Key('remove-${c.id}'),
                            tooltip: 'Remove',
                            icon: const Icon(
                              Icons.delete_outline,
                              color: Brand.port,
                            ),
                            onPressed: () => setState(() {
                              cards.removeAt(i);
                              _removed++;
                            }),
                          ),
                          ReorderableDragStartListener(
                            index: i,
                            child: const Padding(
                              padding: EdgeInsets.all(12),
                              child: Icon(
                                Icons.drag_indicator,
                                color: Brand.port,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  );
                },
              ),
            ),
            PrimaryButton(label: 'Share', loading: _busy, onPressed: _share),
            const SizedBox(height: Brand.space4),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- 4 Share link

class ShareLinkScreen extends StatefulWidget {
  const ShareLinkScreen({
    super.key,
    required this.c,
    required this.wrap,
    this.g,
  });
  final AppController c;
  final WrapEntry wrap;
  final Generated? g;

  @override
  State<ShareLinkScreen> createState() => _ShareLinkScreenState();
}

class _ShareLinkScreenState extends State<ShareLinkScreen> {
  bool _copied = false;
  Timer? _copyTimer;

  @override
  void dispose() {
    _copyTimer?.cancel();
    super.dispose();
  }

  Future<void> _share(BuildContext context) async {
    await widget.c.platform.shareLink(widget.wrap.url);
    final g = widget.g;
    if (g != null &&
        g.cards.any((c) => c.kind == 'pun') &&
        widget.c.takeBestGroan(widget.wrap.id) &&
        context.mounted) {
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => BestGroanScreen(
            c: widget.c,
            g: g,
            wrap: widget.wrap,
            asked: true,
          ),
        ),
      );
    }
  }

  void _copy() {
    Clipboard.setData(ClipboardData(text: widget.wrap.url));
    _copyTimer?.cancel();
    setState(() => _copied = true);
    _copyTimer = Timer(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copied = false);
    });
  }

  @override
  Widget build(BuildContext context) => _page(
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: Brand.space5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Header(title: widget.wrap.chatName),
          const SizedBox(height: Brand.space4),
          Row52(
            child: Text(
              widget.wrap.url,
              key: const Key('link'),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Brand.bodyText(Brand.port),
            ),
          ),
          const SizedBox(height: Brand.space5),
          PrimaryButton(
            label: 'Share to WhatsApp',
            onPressed: () => _share(context),
          ),
          const SizedBox(height: Brand.space3),
          SecondaryButton(
            label: _copied ? 'Copied' : 'Copy link',
            onPressed: _copy,
          ),
          Center(
            child: TextLink('More apps', onPressed: () => _share(context)),
          ),
        ],
      ),
    ),
  );
}

// ---------------------------------------------------------------- 4b Best groan

class BestGroanScreen extends StatefulWidget {
  const BestGroanScreen({
    super.key,
    required this.c,
    required this.g,
    required this.wrap,
    this.asked = false,
  });
  final AppController c;
  final Generated g;
  final WrapEntry wrap;
  final bool asked;
  @override
  State<BestGroanScreen> createState() => _BestGroanScreenState();
}

class _BestGroanScreenState extends State<BestGroanScreen> {
  bool _answered = false;

  @override
  void initState() {
    super.initState();
    widget.c.takeBestGroan(widget.wrap.id);
  }

  void _answer(String? id) {
    if (_answered) return;
    _answered = true;
    widget.c.api.bestGroan(widget.wrap, id).catchError((_) {});
    Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  void dispose() {
    // Back, swipe away and doing nothing all write the same skipped record.
    if (!_answered) {
      widget.c.api.bestGroan(widget.wrap, null).catchError((_) {});
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final puns = widget.g.cards.where((c) => c.kind == 'pun').take(3).toList();
    if (puns.isEmpty) {
      return _page(
        Padding(
          padding: const EdgeInsets.all(Brand.space5),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('All wrapped up.', style: Brand.headline(Brand.port)),
              const SizedBox(height: Brand.space3),
              Text('No puns in this one.', style: Brand.bodyText(Brand.port)),
              const Spacer(),
              PrimaryButton(label: 'Done', onPressed: () => _answer(null)),
            ],
          ),
        ),
      );
    }
    return _page(
      Padding(
        padding: const EdgeInsets.all(Brand.space5),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Best bit?', style: Brand.headline(Brand.port)),
            const SizedBox(height: Brand.space5),
            Row(
              children: [
                for (final p in puns)
                  Expanded(
                    child: GestureDetector(
                      key: Key('groan-${p.id}'),
                      onTap: () => _answer(p.id),
                      child: Padding(
                        padding: const EdgeInsets.only(right: Brand.space2),
                        child: RecapCardView(p),
                      ),
                    ),
                  ),
              ],
            ),
            const Spacer(),
            Center(child: TextLink('None', onPressed: () => _answer(null))),
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- 5 Settings

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key, required this.c});
  final AppController c;

  void _showSnack(BuildContext context, String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          backgroundColor: Brand.port,
          elevation: 0,
          shape: const RoundedRectangleBorder(),
          content: Text(message, style: Brand.bodyText(Brand.paper)),
        ),
      );
  }

  Future<void> _deleteAll(BuildContext context) async {
    if (c.wraps.isEmpty) {
      _showSnack(context, 'No recaps to delete.');
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Brand.paper,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: const RoundedRectangleBorder(),
        title: Text('Delete all recaps?', style: Brand.label(Brand.port)),
        content: Text(
          'This removes your saved wraps from this phone and their shared links.',
          style: Brand.bodyText(Brand.port),
        ),
        actions: [
          TextLink('Cancel', onPressed: () => Navigator.of(ctx).pop(false)),
          TextButton(
            key: const Key('confirm-delete-recaps'),
            style: TextButton.styleFrom(
              backgroundColor: Brand.port,
              foregroundColor: Brand.paper,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(Brand.radiusPill),
              ),
              padding: const EdgeInsets.symmetric(
                horizontal: Brand.space4,
                vertical: Brand.space3,
              ),
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text('Delete', style: Brand.button(Brand.paper)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await c.deleteAll();
    if (context.mounted) _showSnack(context, 'Recaps deleted.');
  }

  @override
  Widget build(BuildContext context) => _page(
    Padding(
      padding: const EdgeInsets.symmetric(horizontal: Brand.space5),
      child: Column(
        children: [
          const Header(title: 'Settings'),
          Row52(
            onTap: () => _deleteAll(context),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Delete my recaps',
                    style: Brand.bodyText(Brand.port),
                  ),
                ),
                const Icon(Icons.delete_outline, color: Brand.port),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
