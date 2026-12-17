import 'package:flutter_test/flutter_test.dart';
import 'package:pundora/widgets.dart';

void main() {
  test('long text gets a smaller size and never goes under the minimum', () {
    const line = 'Quite the racket.';
    const long =
        "Samira budgeted Lawrence's edit time, so he finally gets his cut.";
    double f(String t) =>
        fitSize(t, max: 44, min: 22, height: 250, k: 0.62, lh: 1.06);
    expect(f(line), greaterThan(f(long)));
    expect(f('x' * 400), 22);
  });
}
