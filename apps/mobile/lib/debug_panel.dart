import 'package:flutter/material.dart';

import 'clock.dart';

/// `--dart-define=TEST_PANEL=false` leaves the test panel out of the build.
const testPanel = bool.fromEnvironment('TEST_PANEL', defaultValue: true);

const clockSteps = [
  ('1 min', Duration(minutes: 1)),
  ('10 min', Duration(minutes: 10)),
  ('1 hour', Duration(hours: 1)),
  ('1 day', Duration(days: 1)),
];

class DebugButton extends StatelessWidget {
  const DebugButton({super.key, required this.clock, this.actions = const []});

  final Clock clock;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    if (!testPanel) return const SizedBox.shrink();
    return IconButton(
      key: const Key('test-panel'),
      tooltip: 'Test panel',
      icon: const Icon(Icons.bug_report_outlined),
      onPressed: () => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (_) => DebugPanel(clock: clock, actions: actions),
      ),
    );
  }
}

class TestClockBanner extends StatelessWidget {
  const TestClockBanner({super.key, required this.clock});

  final Clock clock;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: clock,
      builder: (context, _) {
        if (clock.skew == Duration.zero) return const SizedBox.shrink();
        final scheme = Theme.of(context).colorScheme;
        return Container(
          key: const Key('test-clock'),
          width: double.infinity,
          color: scheme.tertiaryContainer,
          padding: const EdgeInsets.all(12),
          child: Text(
            'Test clock: ${spokenDuration(clock.skew)} ahead of the phone.',
            style: TextStyle(color: scheme.onTertiaryContainer),
          ),
        );
      },
    );
  }
}

class DebugPanel extends StatelessWidget {
  const DebugPanel({super.key, required this.clock, this.actions = const []});

  final Clock clock;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: clock,
      builder: (context, _) {
        final skew = clock.skew;
        return Padding(
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Test panel',
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 16),
              Text(
                'App ${clockTime(clock.now())} · phone ${clockTime(clock.phoneNow())} · '
                '${skew == Duration.zero ? 'in step' : '${spokenDuration(skew)} ahead'}',
                key: const Key('test-clock-readout'),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final (label, step) in clockSteps)
                    OutlinedButton(
                      onPressed: () => clock.moveAhead(step),
                      child: Text('+$label'),
                    ),
                  TextButton(
                    onPressed: skew == Duration.zero ? null : clock.reset,
                    child: const Text('Reset'),
                  ),
                  ...actions,
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}

String clockTime(DateTime time) =>
    [time.hour, time.minute, time.second].map(_twoDigits).join(':');

String spokenDuration(Duration duration) {
  final parts = [
    if (duration.inDays > 0) '${duration.inDays} d',
    if (duration.inHours % 24 > 0) '${duration.inHours % 24} h',
    if (duration.inMinutes % 60 > 0) '${duration.inMinutes % 60} min',
  ];
  return parts.isEmpty ? '${duration.inSeconds} s' : parts.join(' ');
}

String _twoDigits(int n) => n.toString().padLeft(2, '0');
