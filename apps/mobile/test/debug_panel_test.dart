import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pundora/clock.dart';
import 'package:pundora/debug_panel.dart';

void main() {
  testWidgets('the test panel moves the clock and the banner says so', (
    tester,
  ) async {
    final clock = Clock(phone: () => DateTime(2026, 11, 30, 9));
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          appBar: AppBar(actions: [DebugButton(clock: clock)]),
          body: TestClockBanner(clock: clock),
        ),
      ),
    );
    expect(find.byKey(const Key('test-clock')), findsNothing);

    await tester.tap(find.byKey(const Key('test-panel')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('+1 hour'));
    await tester.pump();

    expect(clock.skew, const Duration(hours: 1));
    expect(find.textContaining('App 10:00:00'), findsOneWidget);
    expect(find.text('Test clock: 1 h ahead of the phone.'), findsOneWidget);

    await tester.tap(find.text('Reset'));
    await tester.pump();

    expect(clock.skew, Duration.zero);
    expect(find.byKey(const Key('test-clock')), findsNothing);
  });
}
