import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'models.dart';
import 'tokens.dart';

class PrimaryButton extends StatefulWidget {
  const PrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
  });
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  @override
  State<PrimaryButton> createState() => _PrimaryButtonState();
}

class _PrimaryButtonState extends State<PrimaryButton> {
  bool _down = false;
  @override
  Widget build(BuildContext context) {
    final enabled = widget.onPressed != null && !widget.loading;
    final bg = (widget.onPressed == null && !widget.loading)
        ? Brand.tissue
        : Brand.port;
    final fg = (widget.onPressed == null && !widget.loading)
        ? Brand.portFaded
        : Brand.paper;
    return Semantics(
      button: true,
      label: widget.label,
      child: GestureDetector(
        onTapDown: enabled ? (_) => setState(() => _down = true) : null,
        onTapCancel: () => setState(() => _down = false),
        onTapUp: (_) => setState(() => _down = false),
        onTap: enabled ? widget.onPressed : null,
        child: AnimatedScale(
          scale: _down ? 0.97 : 1,
          duration: const Duration(milliseconds: 120),
          child: Container(
            height: 52,
            width: double.infinity,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(Brand.radiusPill),
            ),
            child: widget.loading
                ? SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(strokeWidth: 3, color: fg),
                  )
                : Text(widget.label, style: Brand.button(fg)),
          ),
        ),
      ),
    );
  }
}

class SecondaryButton extends StatelessWidget {
  const SecondaryButton({
    super.key,
    required this.label,
    required this.onPressed,
  });
  final String label;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) {
    final colour = onPressed == null ? Brand.portFaded : Brand.port;
    return Semantics(
      button: true,
      label: label,
      child: GestureDetector(
        onTap: onPressed,
        child: Container(
          height: 52,
          width: double.infinity,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            border: Border.all(color: colour, width: 2),
            borderRadius: BorderRadius.circular(Brand.radiusPill),
          ),
          child: Text(label, style: Brand.button(colour)),
        ),
      ),
    );
  }
}

/// The brand has no text link, so: button type in Port with a 48px tap area.
class TextLink extends StatelessWidget {
  const TextLink(this.label, {super.key, required this.onPressed});
  final String label;
  final VoidCallback onPressed;
  @override
  Widget build(BuildContext context) => InkResponse(
    onTap: onPressed,
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 48, minWidth: 48),
      child: Center(
        widthFactor: 1,
        child: Text(label, style: Brand.button(Brand.port)),
      ),
    ),
  );
}

/// An input style row: Tissue, square, 52px.
class Row52 extends StatelessWidget {
  const Row52({super.key, required this.child, this.onTap});
  final Widget child;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => GestureDetector(
    onTap: onTap,
    child: Container(
      height: 52,
      color: Brand.tissue,
      padding: const EdgeInsets.symmetric(horizontal: Brand.space4),
      alignment: Alignment.centerLeft,
      child: child,
    ),
  );
}

/// The chilli level pattern: a row of choices, the chosen one Port on Paper text.
class Choices extends StatelessWidget {
  const Choices({
    super.key,
    required this.labels,
    required this.selected,
    required this.onSelected,
    this.keyPrefix = 'choice',
  });
  final List<String> labels;
  final int? selected;
  final ValueChanged<int> onSelected;
  final String keyPrefix;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (var i = 0; i < labels.length; i++) ...[
        if (i > 0) const SizedBox(width: Brand.space2),
        Expanded(
          child: GestureDetector(
            key: Key('$keyPrefix-$i'),
            onTap: () => onSelected(i),
            child: Container(
              constraints: const BoxConstraints(minHeight: 48),
              padding: const EdgeInsets.symmetric(horizontal: Brand.space2),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: selected == i ? Brand.port : Brand.tissue,
                borderRadius: BorderRadius.circular(Brand.radiusPill),
              ),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  labels[i],
                  maxLines: 1,
                  textAlign: TextAlign.center,
                  style: Brand.body(
                    15,
                    selected == i ? Brand.paper : Brand.port,
                    weight: 600,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    ],
  );
}

class Segments extends StatelessWidget {
  const Segments({
    super.key,
    required this.count,
    required this.seen,
    this.colour = Brand.port,
  });
  final int count, seen;
  final Color colour;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (var i = 0; i < count; i++) ...[
        if (i > 0) const SizedBox(width: 4),
        Expanded(
          child: Container(
            height: 4,
            color: colour.withValues(alpha: i < seen ? 1 : 0.35),
          ),
        ),
      ],
    ],
  );
}

class Header extends StatelessWidget {
  const Header({super.key, required this.title, this.trailing});
  final String title;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 56,
    child: Row(
      children: [
        IconButton(
          tooltip: 'Back',
          icon: const Icon(Icons.arrow_back, color: Brand.port),
          onPressed: () => Navigator.of(context).maybePop(),
        ),
        Expanded(child: Text(title, style: Brand.label(Brand.port))),
        ?trailing,
      ],
    ),
  );
}

/// The laughing man bursting through wrapping paper: behind it at the bottom,
/// in front of it at the top.
class Burst extends StatelessWidget {
  const Burst({super.key, required this.height});
  final double height;
  @override
  Widget build(BuildContext context) => Container(
    height: height,
    decoration: const BoxDecoration(color: Brand.baize),
    clipBehavior: Clip.hardEdge,
    child: LayoutBuilder(
      builder: (_, box) {
        final side = box.maxWidth;
        final man = Image.asset('assets/imagery/man.webp', width: side * 0.77);
        return OverflowBox(
          minWidth: side,
          maxWidth: side,
          minHeight: side,
          maxHeight: side,
          alignment: const Alignment(0, -0.6),
          child: Stack(
            children: [
              Positioned(left: side * 0.115, top: side * 0.085, child: man),
              Positioned.fill(child: Image.asset('assets/imagery/torn.webp')),
              Positioned(
                left: side * 0.115,
                top: side * 0.085,
                child: ClipRect(
                  child: Align(
                    alignment: Alignment.topCenter,
                    heightFactor: 0.474,
                    child: man,
                  ),
                ),
              ),
            ],
          ),
        );
      },
    ),
  );
}

/// Screen 6: a Custard block with the ginger cut-out, a headline, one button.
class ErrorPanel extends StatelessWidget {
  const ErrorPanel({
    super.key,
    required this.headline,
    required this.button,
    required this.onPressed,
    this.onCancel,
  });
  final String headline, button;
  final VoidCallback onPressed;
  final VoidCallback? onCancel;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(Brand.space5),
    child: Column(
      children: [
        Expanded(
          child: Container(
            color: Brand.custard,
            width: double.infinity,
            padding: const EdgeInsets.all(Brand.space5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Image.asset(
                    'assets/imagery/ginger.webp',
                    alignment: Alignment.centerRight,
                  ),
                ),
                Text(headline, style: Brand.pun(Brand.port)),
              ],
            ),
          ),
        ),
        const SizedBox(height: Brand.space4),
        PrimaryButton(label: button, onPressed: onPressed),
        if (onCancel != null) TextLink('Cancel', onPressed: onCancel!),
      ],
    ),
  );
}

/// A recap card on a 360 x 640 canvas, scaled to whatever room it is given.
class RecapCardView extends StatelessWidget {
  const RecapCardView(this.card, {super.key});
  final RecapCard card;

  @override
  Widget build(BuildContext context) => AspectRatio(
    aspectRatio: 9 / 16,
    child: FittedBox(
      fit: BoxFit.contain,
      child: Semantics(
        label: card.alt,
        child: SizedBox(width: 360, height: 640, child: _Canvas(card)),
      ),
    ),
  );
}

/// The biggest font size, from [max] down to [min], at which [text] fits in [height] on a
/// 312 wide card. The same sums as the shared story page, so a card looks the same in both.
double fitSize(
  String text, {
  required double max,
  required double min,
  required double height,
  required double k,
  required double lh,
}) {
  final len = text.isEmpty ? 1 : text.length;
  for (var s = max; s > min; s -= 2) {
    final lines = (len * k * s * 1.12 / 312).ceil();
    if (lines * s * lh <= height) return s;
  }
  return min;
}

const _displayWidth = 0.62; // average character width of Shrikhand, in ems
const _bodyWidth = 0.5; // and of Figtree

class _Canvas extends StatelessWidget {
  const _Canvas(this.card);
  final RecapCard card;

  @override
  Widget build(BuildContext context) {
    final bg = Brand.cardColours[card.colour] ?? Brand.paper;
    final ink = Brand.ink(card.colour);
    return Container(
      color: bg,
      padding: const EdgeInsets.all(Brand.space5),
      child: Stack(
        children: [
          Positioned(
            top: 0,
            left: 0,
            child: SvgPicture.asset(
              'assets/logo/wrapsody-on-${Brand.logoFor[card.colour]}.svg',
              width: 96,
              excludeFromSemantics: true,
            ),
          ),
          if (const {'story', 'toast', 'poem'}.contains(card.kind))
            Positioned.fill(top: 51, child: _storyDeck(ink))
          else
            // The picture has its own zone above the words, so the two never overlap.
            Positioned.fill(
              child: Column(
                children: [
                  const SizedBox(height: 40),
                  Expanded(
                    child: Align(
                      alignment: Alignment.topRight,
                      child: card.image == null
                          ? const SizedBox()
                          : Image.asset(
                              'assets/imagery/${card.image}.webp',
                              fit: BoxFit.contain,
                              alignment: Alignment.topRight,
                              errorBuilder: (_, _, _) => const SizedBox(),
                            ),
                    ),
                  ),
                  const SizedBox(height: Brand.space3),
                  Align(alignment: Alignment.bottomLeft, child: _body(ink)),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _storyDeck(Color ink) {
    final number = card.number ?? '';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (number.isNotEmpty || card.image != null)
          SizedBox(
            height: 134,
            child: Row(
              children: [
                if (number.isNotEmpty)
                  Expanded(
                    flex: 3,
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          number,
                          style: Brand.display(
                            number.length > 8 ? 33 : 52,
                            ink,
                          ),
                        ),
                        if (card.label case final label?)
                          Text(label, style: Brand.label(ink)),
                      ],
                    ),
                  ),
                if (card.image case final image?)
                  Expanded(
                    flex: 2,
                    child: Image.asset(
                      'assets/imagery/$image.webp',
                      alignment: Alignment.centerRight,
                      fit: BoxFit.contain,
                      excludeFromSemantics: true,
                    ),
                  ),
              ],
            ),
          ),
        Expanded(
          child: SingleChildScrollView(
            primary: false,
            padding: const EdgeInsets.symmetric(vertical: Brand.space3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (card.kind != 'toast')
                  Text(card.title ?? '', style: Brand.display(31, ink)),
                if (card.kind == 'story') ...[
                  const SizedBox(height: Brand.space3),
                  Text(card.body, style: Brand.body(19, ink)),
                ],
                for (final toast in card.toasts) ...[
                  Text(toast['title'] as String, style: Brand.display(28, ink)),
                  const SizedBox(height: Brand.space2),
                  Text(toast['body'] as String, style: Brand.body(18, ink)),
                  const SizedBox(height: Brand.space4),
                ],
                for (final verse in card.verses) ...[
                  const SizedBox(height: Brand.space3),
                  Text(verse, style: Brand.body(19, ink)),
                ],
                if (card.people.isNotEmpty) ...[
                  const SizedBox(height: Brand.space3),
                  Text(card.people.join(', '), style: Brand.note(ink)),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _body(Color ink) {
    switch (card.kind) {
      case 'cover':
        final t = card.title ?? '';
        final n = card.number ?? '';
        final numSize = (312 / ((n.isEmpty ? 1 : n.length) * 0.66))
            .floorToDouble()
            .clamp(40.0, 104.0);
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              n,
              maxLines: 1,
              softWrap: false,
              style: Brand.display(numSize, Brand.custard),
            ),
            Text(card.label ?? '', style: Brand.label(ink)),
            const SizedBox(height: Brand.space3),
            Text(
              t,
              style: Brand.display(
                fitSize(
                  t,
                  max: 40,
                  min: 22,
                  height: 150,
                  k: _displayWidth,
                  lh: 1.06,
                ),
                ink,
              ),
            ),
          ],
        );
      case 'pun':
        final line = card.punchline ?? '';
        final tag = card.kicker ?? '';
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (tag.isNotEmpty)
              Text(
                tag,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: Brand.label(ink),
              ),
            const SizedBox(height: Brand.space2),
            Text(
              line,
              style: Brand.display(
                fitSize(
                  line,
                  max: 44,
                  min: 22,
                  height: 250,
                  k: _displayWidth,
                  lh: 1.06,
                ),
                ink,
              ),
            ),
          ],
        );
      case 'persona':
        final p = card.persona ?? {};
        final text = [
          '${p['story'] ?? ''}',
          '${p['toast'] ?? ''}',
        ].where((x) => x.isNotEmpty).join(' ');
        final who = '${p['archetype']}';
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              who,
              maxLines: 1,
              style: Brand.display(
                fitSize(
                  who,
                  max: 40,
                  min: 24,
                  height: 50,
                  k: _displayWidth,
                  lh: 1.06,
                ),
                Brand.custard,
              ),
            ),
            Text('${p['person']}', style: Brand.label(ink)),
            const SizedBox(height: Brand.space3),
            Text(
              text,
              style: Brand.body(
                fitSize(
                  text,
                  max: 24,
                  min: 15,
                  height: 230,
                  k: _bodyWidth,
                  lh: 1.3,
                ),
                ink,
                weight: 600,
              ).copyWith(height: 1.3),
            ),
          ],
        );
      default:
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(card.title ?? '', style: Brand.headline(ink)),
            const SizedBox(height: Brand.space4),
            for (final t in card.tiles) ...[
              Container(
                width: double.infinity,
                color: Brand.tissue,
                padding: const EdgeInsets.all(Brand.space3),
                child: Text(
                  '${t['value']} ${t['label']}',
                  style: Brand.label(Brand.port),
                ),
              ),
              const SizedBox(height: Brand.space2),
            ],
            const SizedBox(height: Brand.space2),
            Center(
              child: Text('build40for40.com/wrapsody', style: Brand.note(ink)),
            ),
          ],
        );
    }
  }
}
