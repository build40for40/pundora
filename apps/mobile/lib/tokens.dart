import 'package:flutter/material.dart';

/// The brand tokens (brand/brand.json, built into brand/tokens.css).
/// test/tokens_test.dart fails if these drift from tokens.css.
class Brand {
  static const paper = Color(0xFFFFFFFF);
  static const tissue = Color(0xFFE9ECEF);
  static const port = Color(0xFF5C0F2C);
  static const portFaded = Color(0xFF7F4A5C);
  static const baize = Color(0xFF00804D);
  static const custard = Color(0xFFFFE14D);
  static const violet = Color(0xFFC3AEFF);

  static const space1 = 4.0;
  static const space2 = 8.0;
  static const space3 = 12.0;
  static const space4 = 16.0;
  static const space5 = 24.0;
  static const space6 = 32.0;
  static const space7 = 48.0;
  static const space8 = 64.0;

  static const radiusPill = 999.0;

  static TextStyle display(double size, Color colour) => TextStyle(
    fontFamily: 'Shrikhand',
    fontSize: size,
    height: 1.06,
    color: colour,
    letterSpacing: -0.01 * size,
  );

  static TextStyle body(double size, Color colour, {double weight = 500}) =>
      TextStyle(
        fontFamily: 'Figtree',
        fontSize: size,
        height: 1.35,
        color: colour,
        fontVariations: [FontVariation('wght', weight)],
      );

  static TextStyle headline(Color c) => display(40, c);
  static TextStyle pun(Color c) => display(28, c);
  static TextStyle number(Color c) => display(104, c);
  static TextStyle label(Color c) => body(19, c, weight: 600);
  static TextStyle button(Color c) => body(17, c, weight: 600);
  static TextStyle bodyText(Color c) => body(16, c);
  static TextStyle note(Color c) => body(13, c);

  static const cardColours = <String, Color>{
    'baize': baize,
    'custard': custard,
    'violet': violet,
    'port': port,
    'paper': paper,
  };

  /// Text colour per card colour: only the pairs the brand allows.
  static Color ink(String colour) =>
      (colour == 'baize' || colour == 'port') ? paper : port;

  static const logoFor = <String, String>{
    'baize': 'green',
    'custard': 'yellow',
    'violet': 'lilac',
    'port': 'maroon',
    'paper': 'white',
  };

  static ThemeData theme() => ThemeData(
    useMaterial3: true,
    scaffoldBackgroundColor: paper,
    colorScheme: ColorScheme.fromSeed(
      seedColor: port,
      surface: paper,
      primary: port,
      onPrimary: paper,
    ),
    fontFamily: 'Figtree',
    splashFactory: NoSplash.splashFactory,
  );
}
