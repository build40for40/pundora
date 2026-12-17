import 'package:flutter_test/flutter_test.dart';
import 'package:pundora/clock.dart';

void main() {
  final phone = DateTime(2026, 11, 30, 9);

  test('moving ahead moves the app, and alarms move back onto the phone', () {
    final clock = Clock(phone: () => phone);
    var changes = 0;
    clock.addListener(() => changes++);

    clock.moveAhead(const Duration(hours: 2));

    expect(clock.now(), DateTime(2026, 11, 30, 11));
    expect(
      clock.onPhone(DateTime(2026, 11, 30, 11, 30)),
      DateTime(2026, 11, 30, 9, 30),
    );
    expect(changes, 1);

    clock.reset();

    expect(clock.now(), phone);
    expect(changes, 2);
  });
}
