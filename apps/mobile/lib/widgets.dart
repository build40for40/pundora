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
          if (card.image != null)
            Positioned(
              top: 40,
              right: -24,
              width: 250,
              height: 250,
              child: Image.asset(
                'assets/imagery/${card.image}.webp',
                fit: BoxFit.contain,
                alignment: Alignment.topRight,
                errorBuilder: (_, _, _) => const SizedBox(),
              ),
            ),
          Align(alignment: Alignment.bottomLeft, child: _body(ink)),
        ],
      ),
    );
  }

  Widget _body(Color ink) {
    switch (card.kind) {
      case 'cover':
        final t = card.title ?? '';
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(card.number ?? '', style: Brand.number(Brand.custard)),
            Text(card.label ?? '', style: Brand.label(ink)),
            const SizedBox(height: Brand.space3),
            Text(
              t,
              maxLines: 4,
              style: Brand.display(t.length > 18 ? 32 : 40, ink),
            ),
          ],
        );
      case 'pun':
        final q = card.quote;
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(card.kicker ?? '', style: Brand.label(ink)),
            const SizedBox(height: Brand.space2),
            if (q != null)
              Text(
                (q['speaker'] as String).isEmpty
                    ? '${q['text']}'
                    : '${q['speaker']}: ${q['text']}',
                maxLines: 4,
                overflow: TextOverflow.ellipsis,
                style: Brand.note(ink),
              ),
            const SizedBox(height: Brand.space4),
            Text(card.punchline ?? '', maxLines: 4, style: Brand.pun(ink)),
          ],
        );
      case 'persona':
        final p = card.persona ?? {};
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${p['archetype']}',
              maxLines: 3,
              style: Brand.headline(Brand.custard),
            ),
            Text('${p['person']}', style: Brand.label(Brand.paper)),
            const SizedBox(height: Brand.space3),
            Text('${p['story']}', maxLines: 4, style: Brand.pun(Brand.paper)),
            const SizedBox(height: Brand.space3),
            Text('${p['toast']}', style: Brand.label(Brand.violet)),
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
