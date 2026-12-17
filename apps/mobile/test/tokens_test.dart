import 'dart:ui';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pundora/tokens.dart';

void main() {
  test('the Dart tokens match brand/tokens.css', () {
    final css = File('../../brand/tokens.css').readAsStringSync();
    String hex(String token) =>
        RegExp('--$token: #([0-9a-f]{6});').firstMatch(css)!.group(1)!;
    int rgb(Color c) => c.toARGB32() & 0xFFFFFF;
    expect(rgb(Brand.paper), int.parse(hex('paper'), radix: 16));
    expect(rgb(Brand.tissue), int.parse(hex('tissue'), radix: 16));
    expect(rgb(Brand.port), int.parse(hex('port'), radix: 16));
    expect(rgb(Brand.portFaded), int.parse(hex('port-faded'), radix: 16));
    expect(rgb(Brand.baize), int.parse(hex('baize'), radix: 16));
    expect(rgb(Brand.custard), int.parse(hex('custard'), radix: 16));
    expect(rgb(Brand.violet), int.parse(hex('violet'), radix: 16));
  });
}
