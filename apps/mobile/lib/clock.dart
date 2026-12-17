import 'package:flutter/foundation.dart';

/// The app's time: the phone's, moved ahead by the test panel. Read the time
/// from here rather than `DateTime.now()`, so moving the clock moves the
/// whole app.
class Clock extends ChangeNotifier {
  Clock({this._phone = DateTime.now});

  final DateTime Function() _phone;
  Duration _skew = Duration.zero;

  Duration get skew => _skew;

  DateTime now() => _phone().add(_skew);

  DateTime phoneNow() => _phone();

  /// When the phone's own clock reaches [appTime]. Book alarms with the
  /// system at this time, so a moved clock makes them fire sooner.
  DateTime onPhone(DateTime appTime) => appTime.subtract(_skew);

  void moveAhead(Duration by) => _setSkew(_skew + by);

  void reset() => _setSkew(Duration.zero);

  void _setSkew(Duration skew) {
    if (skew == _skew) return;
    _skew = skew;
    notifyListeners();
  }
}
